"""Recupera il tasso di cambio crypto/USD da CoinGecko (nessuna API key necessaria)."""
from __future__ import annotations

import logging
from typing import Optional

import httpx

logger = logging.getLogger("aurumguard.crypto_rate")

_COINGECKO_URL = "https://api.coingecko.com/api/v3/simple/price"
_SYMBOL_TO_ID = {
    "btc": "bitcoin",
    "eth": "ethereum",
    "usdt": "tether",
}


async def get_rate_usd(symbol: str) -> Optional[float]:
    """Ritorna il prezzo in USD di un asset crypto. None se non disponibile."""
    coin_id = _SYMBOL_TO_ID.get(symbol.lower())
    if not coin_id:
        return None
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                _COINGECKO_URL,
                params={"ids": coin_id, "vs_currencies": "usd"},
            )
            resp.raise_for_status()
            data = resp.json()
            return data.get(coin_id, {}).get("usd")
    except Exception as exc:
        logger.warning("Impossibile recuperare tasso %s: %s", symbol, exc)
        return None


def usd_to_crypto(amount_usd: float, rate_usd: float) -> float:
    """Converte USD in quantità crypto con 8 decimali di precisione."""
    if rate_usd <= 0:
        raise ValueError("Tasso non valido")
    return round(amount_usd / rate_usd, 8)
