"""
Admin — gestione prezzi piani, wallet/provider, pagamenti e libro mastro.

GET  /api/admin/billing/plans                — lista prezzi per tier
PUT  /api/admin/billing/plans/{tier}         — aggiorna prezzo
GET  /api/admin/billing/wallets              — lista wallet/provider
PUT  /api/admin/billing/wallets/{provider}   — aggiorna wallet
GET  /api/admin/billing/payments             — lista pagamenti
PATCH /api/admin/billing/payments/{id}/confirm — conferma pagamento crypto manuale
GET  /api/admin/billing/ledger               — libro mastro
GET  /api/admin/billing/ledger/verify        — verifica integrità hash chain
GET  /api/admin/billing/ledger/export        — esporta CSV
"""
from __future__ import annotations

import csv
import io
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_admin
from app.core.database import get_db
from app.core.tiers import TIER_PRICES, Tier
from app.models.db import LedgerEntry, Notification, Payment, PlanPrice, Subscription, User, WalletConfig
from app.schemas import (
    LedgerEntryOut,
    LedgerVerifyOut,
    PaymentOut,
    PlanPriceOut,
    PlanPriceUpdate,
    WalletConfigOut,
    WalletConfigUpdate,
)
from app.services import ledger_service, notification_service

router = APIRouter()

_ALLOWED_PROVIDERS = {"stripe", "paypal", "btc", "eth", "usdt"}


# ─── Plan Prices ──────────────────────────────────────────────────────────────

@router.get("/plans", response_model=list[PlanPriceOut])
async def list_plan_prices(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    rows = (await db.execute(select(PlanPrice).order_by(PlanPrice.tier))).scalars().all()
    if not rows:
        rows = await _seed_plan_prices(db)
    return rows


@router.put("/plans/{tier}", response_model=PlanPriceOut)
async def update_plan_price(
    tier: str,
    payload: PlanPriceUpdate,
    user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    if tier not in [t.value for t in Tier]:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Tier sconosciuto: {tier}")
    if tier == Tier.FREE.value and payload.monthly_usd and payload.monthly_usd > 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Il tier FREE deve essere sempre gratuito")

    row = await db.scalar(select(PlanPrice).where(PlanPrice.tier == tier))
    if not row:
        row = PlanPrice(id=str(uuid.uuid4()), tier=tier, monthly_usd=0.0)
        db.add(row)

    if payload.monthly_usd is not None:
        row.monthly_usd = payload.monthly_usd
    if payload.yearly_usd is not None:
        row.yearly_usd = payload.yearly_usd
    if payload.stripe_monthly_price_id is not None:
        row.stripe_monthly_price_id = payload.stripe_monthly_price_id
    if payload.stripe_yearly_price_id is not None:
        row.stripe_yearly_price_id = payload.stripe_yearly_price_id
    row.updated_by = user.id

    await db.commit()
    await db.refresh(row)
    return row


# ─── Wallets / Payment Providers ─────────────────────────────────────────────

@router.get("/wallets", response_model=list[WalletConfigOut])
async def list_wallets(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    rows = (await db.execute(select(WalletConfig).order_by(WalletConfig.provider))).scalars().all()
    if not rows:
        rows = await _seed_wallets(db)
    return rows


@router.put("/wallets/{provider}", response_model=WalletConfigOut)
async def update_wallet(
    provider: str,
    payload: WalletConfigUpdate,
    user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    if provider not in _ALLOWED_PROVIDERS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Provider sconosciuto: {provider}")

    row = await db.scalar(select(WalletConfig).where(WalletConfig.provider == provider))
    if not row:
        row = WalletConfig(id=str(uuid.uuid4()), provider=provider)
        db.add(row)

    if payload.is_enabled is not None:
        row.is_enabled = payload.is_enabled
    if payload.wallet_address is not None:
        row.wallet_address = payload.wallet_address
    if payload.label is not None:
        row.label = payload.label
    row.updated_by = user.id

    await db.commit()
    await db.refresh(row)
    return row


# ─── Payments ─────────────────────────────────────────────────────────────────

@router.get("/payments", response_model=list[PaymentOut])
async def list_payments(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
    provider: Optional[str] = Query(None),
    pstatus: Optional[str] = Query(None, alias="status"),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, le=500),
):
    q = select(Payment)
    if provider:
        q = q.where(Payment.provider == provider)
    if pstatus:
        q = q.where(Payment.status == pstatus)
    q = q.order_by(Payment.created_at.desc()).offset(skip).limit(limit)
    return (await db.execute(q)).scalars().all()


@router.patch("/payments/{payment_id}/confirm", response_model=PaymentOut)
async def confirm_payment(
    payment_id: str,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Conferma manuale di un pagamento crypto (es. BTC ricevuto)."""
    payment = await db.get(Payment, payment_id)
    if not payment:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pagamento non trovato")
    if payment.status == "completed":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Pagamento già confermato")

    payment.status = "completed"
    payment.completed_at = datetime.now(timezone.utc)
    await db.commit()

    # Attiva/aggiorna abbonamento
    sub = await db.scalar(select(Subscription).where(Subscription.user_id == payment.user_id))
    if sub:
        sub.tier = payment.tier
        sub.status = "active"
    else:
        sub = Subscription(
            id=str(uuid.uuid4()),
            user_id=payment.user_id,
            tier=payment.tier,
            status="active",
        )
        db.add(sub)
    await db.commit()

    # Inserisci nel libro mastro
    await ledger_service.add_entry(
        db,
        account_type="revenue",
        credit_usd=payment.amount_usd,
        currency=payment.currency,
        description=f"Pagamento {payment.provider.upper()} piano {payment.tier.upper()} — conferma manuale admin",
        user_id=payment.user_id,
        payment_id=payment.id,
        provider=payment.provider,
        provider_reference=payment.provider_payment_id or payment.id,
    )

    # Notifica utente
    await notification_service.create(
        db,
        user_id=payment.user_id,
        type="subscription_activated",
        title=f"Piano {payment.tier.upper()} attivato",
        body=f"Il tuo pagamento {payment.provider.upper()} è stato confermato. Abbonamento attivo.",
        action_url="/dashboard",
    )

    await db.refresh(payment)
    return payment


# ─── Ledger ───────────────────────────────────────────────────────────────────

@router.get("/ledger", response_model=list[LedgerEntryOut])
async def get_ledger(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
    account_type: Optional[str] = Query(None),
    provider: Optional[str] = Query(None),
    from_date: Optional[datetime] = Query(None),
    to_date: Optional[datetime] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, le=500),
):
    q = select(LedgerEntry)
    if account_type:
        q = q.where(LedgerEntry.account_type == account_type)
    if provider:
        q = q.where(LedgerEntry.provider == provider)
    if from_date:
        q = q.where(LedgerEntry.entry_date >= from_date)
    if to_date:
        q = q.where(LedgerEntry.entry_date <= to_date)
    q = q.order_by(LedgerEntry.entry_number.desc()).offset(skip).limit(limit)
    return (await db.execute(q)).scalars().all()


@router.get("/ledger/verify", response_model=LedgerVerifyOut)
async def verify_ledger_integrity(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    return await ledger_service.verify_chain(db)


@router.get("/ledger/export")
async def export_ledger_csv(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
    from_date: Optional[datetime] = Query(None),
    to_date: Optional[datetime] = Query(None),
):
    """Esporta il libro mastro in formato CSV."""
    q = select(LedgerEntry).order_by(LedgerEntry.entry_number.asc())
    if from_date:
        q = q.where(LedgerEntry.entry_date >= from_date)
    if to_date:
        q = q.where(LedgerEntry.entry_date <= to_date)
    entries = (await db.execute(q)).scalars().all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "n", "data", "tipo_conto", "dare_usd", "avere_usd", "valuta",
        "descrizione", "provider", "riferimento", "hash_voce",
    ])
    for e in entries:
        writer.writerow([
            e.entry_number,
            e.entry_date.strftime("%Y-%m-%d %H:%M:%S"),
            e.account_type,
            f"{e.debit_usd:.2f}",
            f"{e.credit_usd:.2f}",
            e.currency,
            e.description,
            e.provider,
            e.provider_reference,
            e.entry_hash,
        ])

    output.seek(0)
    filename = f"libro_mastro_{datetime.now(timezone.utc).strftime('%Y%m%d')}.csv"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


# ─── Seed helpers ─────────────────────────────────────────────────────────────

async def _seed_plan_prices(db: AsyncSession) -> list[PlanPrice]:
    rows: list[PlanPrice] = []
    for t in Tier:
        row = PlanPrice(
            id=str(uuid.uuid4()),
            tier=t.value,
            monthly_usd=TIER_PRICES.get(t, 0.0),
        )
        db.add(row)
        rows.append(row)
    await db.commit()
    return rows


async def _seed_wallets(db: AsyncSession) -> list[WalletConfig]:
    defaults = [
        {"provider": "stripe",  "is_enabled": True,  "label": "Stripe (Carte di credito/debito)"},
        {"provider": "paypal",  "is_enabled": False,  "label": "PayPal"},
        {"provider": "btc",     "is_enabled": False,  "label": "Bitcoin (BTC)"},
        {"provider": "eth",     "is_enabled": False,  "label": "Ethereum (ETH)"},
        {"provider": "usdt",    "is_enabled": False,  "label": "Tether (USDT — TRC20/ERC20)"},
    ]
    rows: list[WalletConfig] = []
    for d in defaults:
        row = WalletConfig(id=str(uuid.uuid4()), **d)
        db.add(row)
        rows.append(row)
    await db.commit()
    return rows
