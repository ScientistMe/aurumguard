"""PayPal Orders API v2 service.

Flusso:
  1. create_order() → (order_id, approval_url)  — il frontend redirige l'utente su approval_url
  2. L'utente approva su PayPal → PayPal redirige su BACKEND_URL/api/billing/paypal/capture?token=ORDER_ID
  3. capture_order(order_id) → dict con status "COMPLETED"

Credenziali richieste (tutti opzionali, errore esplicito se mancanti):
  PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_BASE_URL
"""
from __future__ import annotations

import time

import httpx

from app.core.config import settings

_token_cache: dict[str, object] = {"access_token": "", "expires_at": 0.0}


class PayPalError(Exception):
    """Raised on PayPal API errors."""


def _require_credentials() -> None:
    if not settings.PAYPAL_CLIENT_ID or not settings.PAYPAL_CLIENT_SECRET:
        raise PayPalError(
            "PayPal non configurato — imposta PAYPAL_CLIENT_ID e PAYPAL_CLIENT_SECRET in .env"
        )


async def _get_access_token() -> str:
    _require_credentials()
    if time.time() < float(_token_cache["expires_at"]) - 30:
        return str(_token_cache["access_token"])
    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.post(
            f"{settings.PAYPAL_BASE_URL}/v1/oauth2/token",
            data={"grant_type": "client_credentials"},
            auth=(settings.PAYPAL_CLIENT_ID, settings.PAYPAL_CLIENT_SECRET),
        )
    if r.status_code != 200:
        raise PayPalError(f"PayPal token error — HTTP {r.status_code}: {r.text}")
    data = r.json()
    _token_cache["access_token"] = data["access_token"]
    _token_cache["expires_at"] = time.time() + data["expires_in"]
    return str(_token_cache["access_token"])


async def create_order(
    amount_usd: float,
    tier: str,
    return_url: str,
    cancel_url: str,
) -> tuple[str, str]:
    """Create a PayPal order. Returns (order_id, approval_url)."""
    token = await _get_access_token()
    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.post(
            f"{settings.PAYPAL_BASE_URL}/v2/checkout/orders",
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
            json={
                "intent": "CAPTURE",
                "purchase_units": [{
                    "amount": {"currency_code": "USD", "value": f"{amount_usd:.2f}"},
                    "description": f"AurumGuard {tier.capitalize()} Plan — monthly",
                }],
                "application_context": {
                    "return_url": return_url,
                    "cancel_url": cancel_url,
                    "brand_name": "AurumGuard",
                    "user_action": "PAY_NOW",
                    "shipping_preference": "NO_SHIPPING",
                },
            },
        )
    if r.status_code not in (200, 201):
        raise PayPalError(f"PayPal create order — HTTP {r.status_code}: {r.text}")
    data = r.json()
    order_id: str = data["id"]
    approval_url = next(
        (link["href"] for link in data.get("links", []) if link["rel"] == "approve"),
        None,
    )
    if not approval_url:
        raise PayPalError("PayPal: approval URL not found in response")
    return order_id, approval_url


async def capture_order(order_id: str) -> dict:
    """Capture an approved PayPal order. Returns the capture response dict."""
    token = await _get_access_token()
    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.post(
            f"{settings.PAYPAL_BASE_URL}/v2/checkout/orders/{order_id}/capture",
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
            json={},
        )
    if r.status_code not in (200, 201):
        raise PayPalError(f"PayPal capture — HTTP {r.status_code}: {r.text}")
    return r.json()
