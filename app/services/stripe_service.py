"""
Wrapper Stripe per checkout e gestione abbonamenti.

Isolato in un service così le route restano thin e in test si può
sostituire con un fake. Le chiamate reali a Stripe richiedono le chiavi
in configurazione; in assenza, solleva un errore esplicito.
"""
from __future__ import annotations
import stripe

from app.core.config import settings
from app.core.tiers import Tier

stripe.api_key = settings.STRIPE_SECRET_KEY

_PRICE_BY_TIER = {
    Tier.PRO: settings.STRIPE_PRICE_PRO,
    Tier.PREMIUM: settings.STRIPE_PRICE_PREMIUM,
}

# Mappa inversa price_id -> tier, per interpretare i webhook
_TIER_BY_PRICE = {v: k for k, v in _PRICE_BY_TIER.items() if v}


def price_for_tier(tier: Tier) -> str:
    price = _PRICE_BY_TIER.get(tier)
    if not price:
        raise ValueError(f"Nessun price Stripe configurato per il tier {tier.value}")
    return price


def tier_for_price(price_id: str) -> Tier | None:
    return _TIER_BY_PRICE.get(price_id)


def ensure_customer(user_email: str, existing_id: str | None) -> str:
    if existing_id:
        return existing_id
    customer = stripe.Customer.create(email=user_email)
    return customer.id


def create_checkout_session(customer_id: str, tier: Tier, success_url: str, cancel_url: str) -> str:
    session = stripe.checkout.Session.create(
        customer=customer_id,
        mode="subscription",
        line_items=[{"price": price_for_tier(tier), "quantity": 1}],
        success_url=success_url,
        cancel_url=cancel_url,
    )
    return session.url


def verify_webhook(payload: bytes, sig_header: str) -> stripe.Event:
    return stripe.Webhook.construct_event(payload, sig_header, settings.STRIPE_WEBHOOK_SECRET)
