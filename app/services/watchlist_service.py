"""Watchlist & Price Alert service.

Background job che gira ogni 60 secondi:
  1. Recupera tutti i simboli distinti in watchlist con alert attivi.
  2. Fetch batch prezzi da CoinGecko.
  3. Per ogni PriceAlert attivo e non ancora scattato:
     - se condition="above" e prezzo >= target → trigger
     - se condition="below" e prezzo <= target → trigger
  4. Al trigger: marca is_triggered=True, crea Notification in-app.
"""
from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal
from app.models.db import Notification, PriceAlert, WatchlistItem

logger = logging.getLogger("aurumguard.watchlist")

CHECK_INTERVAL = 60   # seconds

_SYMBOL_TO_CG_ID: dict[str, str] = {
    "BTC": "bitcoin", "ETH": "ethereum", "BNB": "binancecoin",
    "SOL": "solana", "ADA": "cardano", "XRP": "ripple",
    "DOT": "polkadot", "AVAX": "avalanche-2", "MATIC": "matic-network",
    "LINK": "chainlink", "UNI": "uniswap", "ATOM": "cosmos",
    "LTC": "litecoin", "BCH": "bitcoin-cash", "DOGE": "dogecoin",
    "SHIB": "shiba-inu", "NEAR": "near", "APT": "aptos",
    "ARB": "arbitrum", "OP": "optimism", "TRX": "tron",
}


async def fetch_prices(symbols: list[str]) -> dict[str, float]:
    """Batch-fetch USD prices from CoinGecko for a list of symbols."""
    ids = [_SYMBOL_TO_CG_ID[s] for s in symbols if s in _SYMBOL_TO_CG_ID]
    if not ids:
        return {}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                "https://api.coingecko.com/api/v3/simple/price",
                params={"ids": ",".join(set(ids)), "vs_currencies": "usd"},
            )
            r.raise_for_status()
            data = r.json()
        id_to_price = {cg_id: v.get("usd", 0.0) for cg_id, v in data.items()}
        return {sym: id_to_price[_SYMBOL_TO_CG_ID[sym]]
                for sym in symbols
                if sym in _SYMBOL_TO_CG_ID and _SYMBOL_TO_CG_ID[sym] in id_to_price}
    except Exception as exc:
        logger.warning("CoinGecko watchlist fetch failed: %s", exc)
        return {}


async def _check_alerts_once() -> None:
    async with AsyncSessionLocal() as db:
        # Load all active, untriggered alerts
        alerts = (await db.scalars(
            select(PriceAlert)
            .where(PriceAlert.is_active == True, PriceAlert.is_triggered == False)
        )).all()

        if not alerts:
            return

        symbols = list({a.symbol.upper() for a in alerts})
        prices = await fetch_prices(symbols)
        if not prices:
            return

        triggered = 0
        for alert in alerts:
            sym = alert.symbol.upper()
            price = prices.get(sym)
            if price is None:
                continue

            hit = (alert.condition == "above" and price >= alert.target_price) or \
                  (alert.condition == "below" and price <= alert.target_price)

            if hit:
                alert.is_triggered = True
                alert.triggered_at = datetime.now(timezone.utc)
                alert.triggered_price = price

                cond_label = "≥" if alert.condition == "above" else "≤"
                db.add(Notification(
                    id=str(uuid.uuid4()),
                    user_id=alert.user_id,
                    type="price_alert",
                    title=f"🔔 Alert {sym}: {cond_label} ${alert.target_price:,.2f}",
                    body=f"{sym} ha raggiunto ${price:,.2f} (target: {cond_label} ${alert.target_price:,.2f})",
                    action_url="/watchlist",
                ))
                triggered += 1

        if triggered:
            await db.commit()
            logger.info("🔔 %d price alert(s) triggered", triggered)


async def run_alert_checker() -> None:
    """Infinite loop — runs every CHECK_INTERVAL seconds."""
    while True:
        await asyncio.sleep(CHECK_INTERVAL)
        try:
            await _check_alerts_once()
        except Exception as exc:
            logger.warning("Alert checker error: %s", exc)


async def get_live_prices(symbols: list[str]) -> dict[str, float]:
    """Public helper used by the API route to enrich watchlist items."""
    return await fetch_prices([s.upper() for s in symbols])
