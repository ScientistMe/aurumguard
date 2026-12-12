"""
Checkout multi-provider + webhook Stripe.

POST /api/billing/checkout         — Stripe (carta)
POST /api/billing/checkout/crypto  — BTC / ETH / USDT (invoice manuale)
POST /api/billing/checkout/paypal  — PayPal Orders API v2
GET  /api/billing/paypal/capture   — redirect PayPal post-approvazione
POST /api/billing/webhook          — Stripe webhook
GET  /api/billing/providers        — provider di pagamento abilitati
GET  /api/billing/plans            — prezzi piani (pubblico)
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.tiers import Tier
from app.models.db import Payment, Subscription, SubscriptionEvent, User, WalletConfig
from app.schemas import (
    CheckoutRequest,
    CheckoutResponse,
    CryptoCheckoutRequest,
    CryptoCheckoutResponse,
    PayPalCheckoutRequest,
    PayPalCheckoutResponse,
)
from app.services import crypto_rate_service, email_service, ledger_service, notification_service, paypal_service, stripe_service

logger = logging.getLogger("aurumguard.billing")
router = APIRouter()

_CRYPTO_PROVIDERS = {"btc", "eth", "usdt"}


# ─── Provider attivi ──────────────────────────────────────────────────────────

@router.get("/providers")
async def list_providers(db: AsyncSession = Depends(get_db)):
    """Restituisce i provider di pagamento abilitati dall'admin."""
    rows = (await db.execute(select(WalletConfig).where(WalletConfig.is_enabled == True))).scalars().all()  # noqa: E712
    return [{"provider": r.provider, "label": r.label} for r in rows]


@router.get("/plans")
async def list_public_plans(db: AsyncSession = Depends(get_db)):
    """Prezzi correnti dei piani (pubblico — usato dalla pagina di checkout)."""
    from app.models.db import PlanPrice
    from sqlalchemy import select as sa_select
    rows = (await db.execute(sa_select(PlanPrice).order_by(PlanPrice.tier))).scalars().all()
    if not rows:
        # fallback ai prezzi di default se il DB non è ancora stato seed-ato
        from app.core.tiers import TIER_PRICES
        return [
            {"tier": t.value, "monthly_usd": price, "yearly_usd": round(price * 10, 2)}
            for t, price in TIER_PRICES.items()
        ]
    return [{"tier": r.tier, "monthly_usd": r.monthly_usd, "yearly_usd": r.yearly_usd} for r in rows]


# ─── Stripe Checkout ──────────────────────────────────────────────────────────

@router.post("/checkout", response_model=CheckoutResponse)
async def create_checkout(
    payload: CheckoutRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if payload.tier == Tier.FREE:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Il tier FREE non richiede checkout")

    # Verifica che Stripe sia abilitato
    stripe_cfg = await db.scalar(select(WalletConfig).where(WalletConfig.provider == "stripe"))
    if stripe_cfg and not stripe_cfg.is_enabled:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Stripe non è attualmente abilitato")

    customer_id = stripe_service.ensure_customer(user.email, user.stripe_customer_id)
    if customer_id != user.stripe_customer_id:
        user.stripe_customer_id = customer_id
        await db.commit()

    url = stripe_service.create_checkout_session(
        customer_id=customer_id,
        tier=payload.tier,
        success_url=f"{settings.CORS_ORIGINS[0]}/billing/success",
        cancel_url=f"{settings.CORS_ORIGINS[0]}/billing/cancel",
    )
    logger.info("🟢 Checkout Stripe creato per %s tier=%s", user.email, payload.tier.value)
    return CheckoutResponse(checkout_url=url)


# ─── Crypto Invoice ───────────────────────────────────────────────────────────

@router.post("/checkout/crypto", response_model=CryptoCheckoutResponse)
async def create_crypto_checkout(
    payload: CryptoCheckoutRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if payload.provider not in _CRYPTO_PROVIDERS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Provider crypto non valido: {payload.provider}")

    # Verifica che il provider sia abilitato e abbia un wallet configurato
    wallet = await db.scalar(
        select(WalletConfig).where(WalletConfig.provider == payload.provider)
    )
    if not wallet or not wallet.is_enabled:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Pagamento {payload.provider.upper()} non disponibile al momento",
        )
    if not wallet.wallet_address:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Indirizzo wallet non configurato — contattare il supporto",
        )

    # Ottieni il prezzo del piano
    from app.core.tiers import TIER_PRICES
    amount_usd = TIER_PRICES.get(payload.tier, 0.0)
    if amount_usd <= 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Importo non valido per il tier selezionato")

    # Recupera il tasso di cambio
    rate = await crypto_rate_service.get_rate_usd(payload.provider)
    if not rate:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Impossibile recuperare il tasso di cambio — riprovare tra qualche minuto",
        )
    amount_native = crypto_rate_service.usd_to_crypto(amount_usd, rate)

    # Crea il record di pagamento
    payment = Payment(
        id=str(uuid.uuid4()),
        user_id=user.id,
        provider=payload.provider,
        amount_usd=amount_usd,
        amount_native=amount_native,
        currency=payload.provider,
        tier=payload.tier.value,
        status="pending",
    )
    db.add(payment)
    await db.commit()

    # Invia email con le istruzioni
    email_service.send_btc_invoice(
        email=user.email,
        tier=payload.tier.value,
        amount_usd=amount_usd,
        btc_amount=amount_native,
        wallet_address=wallet.wallet_address,
        payment_id=payment.id,
    )

    # Notifica in-app
    await notification_service.create(
        db,
        user_id=user.id,
        type="btc_pending",
        title=f"Pagamento {payload.provider.upper()} in attesa",
        body=f"Invia {amount_native} {payload.provider.upper()} a {wallet.wallet_address[:20]}… L'abbonamento sarà attivato alla conferma.",
        action_url="/settings",
    )

    logger.info(
        "🟢 Invoice crypto creata per %s: %s %s → piano %s",
        user.email, amount_native, payload.provider.upper(), payload.tier.value,
    )

    return CryptoCheckoutResponse(
        payment_id=payment.id,
        provider=payload.provider,
        wallet_address=wallet.wallet_address,
        amount_usd=amount_usd,
        amount_native=amount_native,
        currency=payload.provider.upper(),
        tier=payload.tier.value,
        note=f"Includi il Payment ID {payment.id} nel memo della transazione.",
    )


# ─── PayPal ───────────────────────────────────────────────────────────────────

@router.post("/checkout/paypal", response_model=PayPalCheckoutResponse)
async def create_paypal_checkout(
    payload: PayPalCheckoutRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    paypal_cfg = await db.scalar(select(WalletConfig).where(WalletConfig.provider == "paypal"))
    if not paypal_cfg or not paypal_cfg.is_enabled:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "PayPal non è attualmente abilitato")

    from app.core.tiers import TIER_PRICES
    amount_usd = TIER_PRICES.get(payload.tier, 0.0)
    if amount_usd <= 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Importo non valido per il tier selezionato")

    frontend_origin = settings.CORS_ORIGINS[0]
    return_url = f"{settings.BACKEND_URL}/api/billing/paypal/capture?tier={payload.tier.value}"
    cancel_url = f"{frontend_origin}/billing/cancel"

    try:
        order_id, approval_url = await paypal_service.create_order(
            amount_usd=amount_usd,
            tier=payload.tier.value,
            return_url=return_url,
            cancel_url=cancel_url,
        )
    except paypal_service.PayPalError as exc:
        logger.error("🔴 PayPal create_order: %s", exc)
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc))

    payment = Payment(
        id=str(uuid.uuid4()),
        user_id=user.id,
        provider="paypal",
        amount_usd=amount_usd,
        amount_native=amount_usd,
        currency="USD",
        tier=payload.tier.value,
        status="pending",
        provider_payment_id=order_id,
    )
    db.add(payment)
    await db.commit()

    logger.info("🟢 PayPal order %s creato per %s tier=%s", order_id, user.id, payload.tier.value)
    return PayPalCheckoutResponse(approval_url=approval_url)


@router.get("/paypal/capture")
async def capture_paypal_payment(
    token: str,           # PayPal usa il param 'token' per l'order_id
    tier: str,
    db: AsyncSession = Depends(get_db),
):
    """Endpoint di ritorno dopo l'approvazione PayPal. Cattura il pagamento e attiva la subscription."""
    frontend_origin = settings.CORS_ORIGINS[0]

    # Recupera il payment pendente tramite order_id
    payment = await db.scalar(
        select(Payment).where(
            Payment.provider == "paypal",
            Payment.provider_payment_id == token,
            Payment.status == "pending",
        )
    )
    if not payment:
        logger.warning("🔴 PayPal capture: nessun payment pendente per order %s", token)
        return RedirectResponse(f"{frontend_origin}/billing/cancel")

    try:
        capture_data = await paypal_service.capture_order(token)
    except paypal_service.PayPalError as exc:
        logger.error("🔴 PayPal capture error per order %s: %s", token, exc)
        payment.status = "failed"
        await db.commit()
        return RedirectResponse(f"{frontend_origin}/billing/cancel")

    if capture_data.get("status") != "COMPLETED":
        logger.warning("🔴 PayPal capture non COMPLETED per order %s: %s", token, capture_data.get("status"))
        payment.status = "failed"
        await db.commit()
        return RedirectResponse(f"{frontend_origin}/billing/cancel")

    # Aggiorna payment
    payment.status = "completed"
    captured_amount = float(
        capture_data.get("purchase_units", [{}])[0]
        .get("payments", {})
        .get("captures", [{}])[0]
        .get("amount", {})
        .get("value", payment.amount_usd)
    )
    payment.amount_usd = captured_amount

    # Attiva / aggiorna subscription
    user = await db.get(User, payment.user_id)
    if not user:
        return RedirectResponse(f"{frontend_origin}/billing/cancel")

    sub = await db.scalar(select(Subscription).where(Subscription.user_id == user.id))
    old_tier = sub.tier if sub else Tier.FREE.value
    tier_enum = Tier(tier)

    if sub:
        sub.tier = tier_enum
        sub.status = "active"
    else:
        sub = Subscription(
            id=str(uuid.uuid4()),
            user_id=user.id,
            tier=tier_enum,
            status="active",
        )
        db.add(sub)

    ev_type = "new_subscription" if old_tier == Tier.FREE.value else (
        "upgrade" if tier > old_tier else "downgrade"
    )
    db.add(SubscriptionEvent(
        id=str(uuid.uuid4()),
        user_id=user.id,
        event_type=ev_type,
        from_tier=old_tier if old_tier != tier else None,
        to_tier=tier,
        amount=captured_amount,
    ))

    await db.commit()

    # Ledger + email + notifica
    await ledger_service.add_entry(
        db,
        account_type="revenue",
        credit_usd=captured_amount,
        currency="USD",
        description=f"PayPal — piano {tier.upper()} — {user.email}",
        user_id=user.id,
        provider="paypal",
        provider_reference=token,
    )
    email_service.send_subscription_activated(user.email, tier, captured_amount, "PayPal")
    await notification_service.create(
        db,
        user_id=user.id,
        type="subscription_activated",
        title=f"Piano {tier.upper()} attivo",
        body=f"Il tuo abbonamento {tier.upper()} è stato attivato tramite PayPal.",
        action_url="/dashboard",
    )

    logger.info("🟢 PayPal order %s completato — %s → %s", token, user.email, tier)
    return RedirectResponse(f"{frontend_origin}/billing/success")


# ─── Stripe Webhook ───────────────────────────────────────────────────────────

@router.post("/webhook")
async def stripe_webhook(
    request: Request,
    stripe_signature: str = Header(default=""),
    db: AsyncSession = Depends(get_db),
):
    payload = await request.body()
    try:
        event = stripe_service.verify_webhook(payload, stripe_signature)
    except Exception as exc:
        logger.warning("🔴 Webhook Stripe non valido: %s", exc)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Firma webhook non valida")

    etype = event["type"]
    obj = event["data"]["object"]

    if etype in ("customer.subscription.created", "customer.subscription.updated"):
        await _sync_subscription(db, obj, etype)
    elif etype == "customer.subscription.deleted":
        await _downgrade_to_free(db, obj.get("customer"))
    elif etype == "invoice.payment_succeeded":
        await _record_payment_success(db, obj)
    elif etype == "invoice.payment_failed":
        await _handle_payment_failed(db, obj)

    logger.info("🟢 Webhook Stripe processato: %s", etype)
    return {"received": True}


async def _sync_subscription(db: AsyncSession, obj: dict, event_type: str) -> None:
    customer_id = obj.get("customer")
    user = await db.scalar(select(User).where(User.stripe_customer_id == customer_id))
    if not user:
        logger.warning("🔴 Webhook: nessun utente per customer %s", customer_id)
        return

    price_id = obj["items"]["data"][0]["price"]["id"]
    tier = stripe_service.tier_for_price(price_id) or Tier.FREE
    period_end = obj.get("current_period_end")

    sub = await db.scalar(select(Subscription).where(Subscription.user_id == user.id))
    old_tier = sub.tier if sub else Tier.FREE.value

    if sub:
        sub.tier = tier
        sub.status = obj.get("status", "active")
        sub.stripe_subscription_id = obj.get("id")
        sub.current_period_end = (
            datetime.fromtimestamp(period_end, tz=timezone.utc) if period_end else None
        )
    else:
        sub = Subscription(
            id=str(uuid.uuid4()),
            user_id=user.id,
            tier=tier,
            status=obj.get("status", "active"),
            stripe_subscription_id=obj.get("id"),
            current_period_end=(
                datetime.fromtimestamp(period_end, tz=timezone.utc) if period_end else None
            ),
        )
        db.add(sub)

    # Registra evento abbonamento
    ev_type = "new_subscription" if event_type.endswith("created") else (
        "upgrade" if str(tier.value) > str(old_tier) else
        "downgrade" if str(tier.value) < str(old_tier) else "renewal"
    )
    db.add(SubscriptionEvent(
        id=str(uuid.uuid4()),
        user_id=user.id,
        event_type=ev_type,
        from_tier=old_tier if old_tier != tier.value else None,
        to_tier=tier.value,
        amount=0.0,  # aggiornato da invoice.payment_succeeded
    ))

    await db.commit()

    # Notifica in-app
    await notification_service.create(
        db,
        user_id=user.id,
        type="subscription_activated",
        title=f"Piano {tier.value.upper()} attivo",
        body=f"Il tuo abbonamento {tier.value.upper()} è ora attivo.",
        action_url="/dashboard",
    )


async def _downgrade_to_free(db: AsyncSession, customer_id: Optional[str]) -> None:
    if not customer_id:
        return
    user = await db.scalar(select(User).where(User.stripe_customer_id == customer_id))
    if not user:
        return

    sub = await db.scalar(select(Subscription).where(Subscription.user_id == user.id))
    if sub:
        old_tier = sub.tier
        sub.tier = Tier.FREE
        sub.status = "canceled"
        db.add(SubscriptionEvent(
            id=str(uuid.uuid4()),
            user_id=user.id,
            event_type="cancel",
            from_tier=str(old_tier),
            to_tier=Tier.FREE.value,
            amount=0.0,
        ))
        await db.commit()

    await notification_service.create(
        db,
        user_id=user.id,
        type="subscription_canceled",
        title="Abbonamento annullato",
        body="Il tuo abbonamento è stato annullato. Sei tornato al piano FREE.",
        action_url="/settings",
    )
    email_service.send_cancellation(user.email, str(sub.tier) if sub else "premium")


async def _record_payment_success(db: AsyncSession, invoice: dict) -> None:
    customer_id = invoice.get("customer")
    user = await db.scalar(select(User).where(User.stripe_customer_id == customer_id))
    if not user:
        return

    amount_paid = (invoice.get("amount_paid", 0) or 0) / 100  # cents → USD
    sub = await db.scalar(select(Subscription).where(Subscription.user_id == user.id))
    tier_val = str(sub.tier) if sub else "unknown"

    # Aggiorna l'ultimo SubscriptionEvent con l'importo
    last_event = await db.scalar(
        select(SubscriptionEvent)
        .where(SubscriptionEvent.user_id == user.id)
        .order_by(SubscriptionEvent.created_at.desc())
        .limit(1)
    )
    if last_event and last_event.amount == 0:
        last_event.amount = amount_paid
        await db.commit()

    # Registro nel libro mastro
    payment_intent = invoice.get("payment_intent", "")
    await ledger_service.add_entry(
        db,
        account_type="revenue",
        credit_usd=amount_paid,
        currency=invoice.get("currency", "usd"),
        description=f"Stripe — piano {tier_val.upper()} — {user.email}",
        user_id=user.id,
        provider="stripe",
        provider_reference=payment_intent or invoice.get("id", ""),
    )

    email_service.send_subscription_activated(user.email, tier_val, amount_paid, "Stripe")


async def _handle_payment_failed(db: AsyncSession, invoice: dict) -> None:
    customer_id = invoice.get("customer")
    user = await db.scalar(select(User).where(User.stripe_customer_id == customer_id))
    if not user:
        return

    sub = await db.scalar(select(Subscription).where(Subscription.user_id == user.id))
    tier_val = str(sub.tier) if sub else "premium"

    email_service.send_payment_failed(user.email, tier_val)
    await notification_service.create(
        db,
        user_id=user.id,
        type="payment_failed",
        title="Pagamento non riuscito",
        body="Non è stato possibile addebitare il tuo metodo di pagamento. Aggiorna i dati di pagamento.",
        action_url="/settings",
    )


# typing import needed for _downgrade_to_free signature
from typing import Optional  # noqa: E402
