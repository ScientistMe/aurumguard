"""Portfolio aggregation service.

Fetches balances from all connected exchanges, enriches with USD prices
from CoinGecko, and returns a unified portfolio summary.
"""
from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass, field
from typing import Optional

import httpx

from app.adapters.base import Balance, ExchangeError
from app.adapters.binance import BinanceAdapter
from app.adapters.kraken import KrakenAdapter
from app.adapters.coinbase import CoinbaseAdapter
from app.adapters.alpaca import AlpacaAdapter

logger = logging.getLogger("aurumguard.portfolio")

# Stablecoins treated as $1 (avoids unnecessary CoinGecko calls)
_STABLECOINS = {"USDT", "USDC", "BUSD", "DAI", "TUSD", "USDP", "FRAX", "USD"}

# CoinGecko coin IDs for common assets
_SYMBOL_TO_CG_ID: dict[str, str] = {
    "BTC": "bitcoin",
    "ETH": "ethereum",
    "BNB": "binancecoin",
    "SOL": "solana",
    "ADA": "cardano",
    "XRP": "ripple",
    "DOT": "polkadot",
    "AVAX": "avalanche-2",
    "MATIC": "matic-network",
    "LINK": "chainlink",
    "UNI": "uniswap",
    "ATOM": "cosmos",
    "LTC": "litecoin",
    "BCH": "bitcoin-cash",
    "ALGO": "algorand",
    "XLM": "stellar",
    "VET": "vechain",
    "FIL": "filecoin",
    "TRX": "tron",
    "NEAR": "near",
    "DOGE": "dogecoin",
    "SHIB": "shiba-inu",
    "APT": "aptos",
    "ARB": "arbitrum",
    "OP": "optimism",
}


@dataclass
class PortfolioAsset:
    asset: str
    quantity: float
    usd_value: float
    usd_price: float
    allocation_pct: float
    exchanges: list[str] = field(default_factory=list)


@dataclass
class ExchangeHolding:
    exchange: str
    status: str           # "ok" | "error"
    error: Optional[str]
    total_usd: float
    assets: list[PortfolioAsset] = field(default_factory=list)


@dataclass
class PortfolioSummary:
    total_usd: float
    assets: list[PortfolioAsset]
    by_exchange: list[ExchangeHolding]
    prices_usd: dict[str, float]   # asset → usd price snapshot


def _make_adapter(exchange: str, api_key: str, api_secret: str):
    mapping = {
        "binance": BinanceAdapter,
        "kraken": KrakenAdapter,
        "coinbase": CoinbaseAdapter,
        "alpaca": AlpacaAdapter,
    }
    cls = mapping.get(exchange.lower())
    if cls is None:
        raise ValueError(f"Unknown exchange: {exchange}")
    return cls(api_key, api_secret)


async def _fetch_prices_coingecko(assets: list[str]) -> dict[str, float]:
    """Batch-fetch USD prices from CoinGecko for a list of asset symbols."""
    prices: dict[str, float] = {}

    # Stablecoins = 1 USD
    for a in assets:
        if a.upper() in _STABLECOINS:
            prices[a.upper()] = 1.0

    # Build CoinGecko IDs for non-stable assets
    ids_needed = []
    symbol_to_id: dict[str, str] = {}
    for a in assets:
        sym = a.upper()
        if sym not in prices and sym in _SYMBOL_TO_CG_ID:
            cg_id = _SYMBOL_TO_CG_ID[sym]
            ids_needed.append(cg_id)
            symbol_to_id[sym] = cg_id

    if ids_needed:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get(
                    "https://api.coingecko.com/api/v3/simple/price",
                    params={"ids": ",".join(set(ids_needed)), "vs_currencies": "usd"},
                )
                r.raise_for_status()
                data = r.json()
            id_to_price = {cg_id: v.get("usd", 0.0) for cg_id, v in data.items()}
            for sym, cg_id in symbol_to_id.items():
                if cg_id in id_to_price:
                    prices[sym] = id_to_price[cg_id]
        except Exception as exc:
            logger.warning("CoinGecko price fetch failed: %s", exc)

    return prices


async def _fetch_exchange_balances(
    exchange: str, api_key: str, api_secret: str
) -> tuple[str, list[Balance], Optional[str]]:
    """Try to fetch balances from one exchange. Returns (exchange, balances, error)."""
    try:
        adapter = _make_adapter(exchange, api_key, api_secret)
        balances = await adapter.get_balances()
        return exchange, balances, None
    except (ExchangeError, Exception) as exc:
        logger.warning("Balance fetch failed for %s: %s", exchange, exc)
        return exchange, [], str(exc)


async def get_portfolio_summary(
    keys: list[tuple[str, str, str]],   # [(exchange, api_key, api_secret), ...]
) -> PortfolioSummary:
    """Aggregate portfolio across all provided exchange keys."""

    # Fetch all exchange balances concurrently
    results = await asyncio.gather(
        *[_fetch_exchange_balances(ex, k, s) for ex, k, s in keys],
        return_exceptions=False,
    )

    # Collect all unique asset symbols
    all_assets: set[str] = set()
    for _, balances, _ in results:
        for b in balances:
            all_assets.add(b.asset.upper())

    # Fetch prices
    prices = await _fetch_prices_coingecko(list(all_assets)) if all_assets else {}

    # Build per-exchange holdings
    by_exchange: list[ExchangeHolding] = []
    global_asset_qty: dict[str, float] = {}
    global_asset_exchanges: dict[str, list[str]] = {}

    for exchange, balances, error in results:
        exc_assets: list[PortfolioAsset] = []
        exc_total = 0.0

        for b in balances:
            sym = b.asset.upper()
            price = prices.get(sym, 0.0)
            usd_val = b.total * price
            exc_total += usd_val
            exc_assets.append(PortfolioAsset(
                asset=sym,
                quantity=b.total,
                usd_value=usd_val,
                usd_price=price,
                allocation_pct=0.0,  # filled below
                exchanges=[exchange],
            ))
            global_asset_qty[sym] = global_asset_qty.get(sym, 0.0) + b.total
            global_asset_exchanges.setdefault(sym, []).append(exchange)

        by_exchange.append(ExchangeHolding(
            exchange=exchange,
            status="error" if error else "ok",
            error=error,
            total_usd=exc_total,
            assets=exc_assets,
        ))

    # Aggregate global assets
    total_usd = sum(
        qty * prices.get(sym, 0.0)
        for sym, qty in global_asset_qty.items()
    )

    global_assets: list[PortfolioAsset] = []
    for sym, qty in sorted(global_asset_qty.items(), key=lambda x: x[1] * prices.get(x[0], 0.0), reverse=True):
        price = prices.get(sym, 0.0)
        usd_val = qty * price
        alloc = (usd_val / total_usd * 100) if total_usd > 0 else 0.0
        global_assets.append(PortfolioAsset(
            asset=sym,
            quantity=qty,
            usd_value=usd_val,
            usd_price=price,
            allocation_pct=round(alloc, 2),
            exchanges=global_asset_exchanges.get(sym, []),
        ))

    # Fill allocation_pct in per-exchange assets too
    for holding in by_exchange:
        for a in holding.assets:
            a.allocation_pct = round((a.usd_value / total_usd * 100) if total_usd > 0 else 0.0, 2)

    return PortfolioSummary(
        total_usd=round(total_usd, 2),
        assets=global_assets,
        by_exchange=by_exchange,
        prices_usd=prices,
    )
