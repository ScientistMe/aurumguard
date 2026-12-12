"""
Market Intelligence Service.

Generates news-like market intelligence items from CoinGecko's free API
(no API key required). Combines trending coins, significant price movements,
volume anomalies and new ATH events.

Sentiment is derived from actual price/volume data, not editorial analysis.
Cache TTL: 5 minutes.
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional

import httpx

_CG_BASE = "https://api.coingecko.com/api/v3"
_CACHE_TTL = 300  # 5 minutes

_cache: Optional[tuple[float, list["NewsItem"]]] = None


@dataclass
class NewsItem:
    id: str
    title: str
    snippet: str
    category: str            # "trending" | "surge" | "correction" | "volume" | "ath" | "new_listing"
    symbol: str
    coin_name: str
    image_url: Optional[str]
    price_usd: float
    change_24h: float        # percent
    sentiment_label: str     # "positive" | "negative" | "neutral"
    sentiment_score: float   # -1.0 to 1.0
    published_at: datetime
    source: str = "CoinGecko Market Data"
    url: str = ""


# ---------------------------------------------------------------------------
# Headline generators
# ---------------------------------------------------------------------------

def _make_headline(coin: str, symbol: str, change_24h: float, price: float, category: str) -> tuple[str, str]:
    """Returns (title, snippet)."""
    price_fmt = f"${price:,.2f}" if price >= 1 else f"${price:.6f}"
    pct_fmt = f"{change_24h:+.1f}%"

    if category == "surge":
        title = f"{coin} ({symbol}) surges {pct_fmt} — now at {price_fmt}"
        snippet = (
            f"{coin} posted a strong {pct_fmt} gain in the last 24 hours, "
            f"reaching {price_fmt}. Increased buying pressure and positive market "
            f"sentiment appear to be driving the move."
        )
    elif category == "correction":
        title = f"{coin} ({symbol}) drops {pct_fmt} amid market pressure"
        snippet = (
            f"{coin} fell {pct_fmt} in the last 24 hours to {price_fmt}. "
            f"Broader market headwinds and profit-taking activity are contributing "
            f"to the decline."
        )
    elif category == "trending":
        title = f"{coin} ({symbol}) trending — among top searches today"
        snippet = (
            f"{coin} is trending across crypto platforms today. "
            f"The asset is currently trading at {price_fmt} "
            f"({pct_fmt} in 24h), attracting significant community attention."
        )
    elif category == "ath":
        title = f"{coin} ({symbol}) near all-time high — trading at {price_fmt}"
        snippet = (
            f"{coin} is trading near or at record levels at {price_fmt}, "
            f"up {pct_fmt} over the past 24 hours. Strong fundamentals and "
            f"institutional interest may be fueling the rally."
        )
    elif category == "volume":
        title = f"Unusual volume spike detected for {coin} ({symbol})"
        snippet = (
            f"{coin} is experiencing abnormally high trading volume today. "
            f"The asset is currently at {price_fmt} ({pct_fmt} in 24h). "
            f"Volume spikes often precede significant price movements."
        )
    else:
        title = f"{coin} ({symbol}) market update — {price_fmt}"
        snippet = f"{coin} is currently trading at {price_fmt}, {pct_fmt} over the last 24 hours."

    return title, snippet


def _sentiment(change_24h: float, category: str) -> tuple[str, float]:
    if category in ("surge", "ath") or change_24h > 3:
        score = min(1.0, change_24h / 20)
        return "positive", round(score, 3)
    if category == "correction" or change_24h < -3:
        score = max(-1.0, change_24h / 20)
        return "negative", round(score, 3)
    return "neutral", round(change_24h / 20, 3)


# ---------------------------------------------------------------------------
# Main fetcher
# ---------------------------------------------------------------------------

async def fetch_news(
    categories: Optional[str] = None,
    limit: int = 20,
) -> list[NewsItem]:
    """
    Returns market intelligence items. `categories` is ignored for now
    (CoinGecko-based data is already filtered by relevance/trending).
    """
    global _cache
    now = time.monotonic()
    if _cache and now - _cache[0] < _CACHE_TTL:
        return _cache[1][:limit]

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            markets_r, trending_r = await _fetch_concurrent(client)

        items = _build_items(markets_r, trending_r)
        _cache = (now, items)
        return items[:limit]

    except Exception:
        if _cache:
            return _cache[1][:limit]
        return []


async def _fetch_concurrent(client: httpx.AsyncClient):
    import asyncio

    async def markets():
        r = await client.get(
            f"{_CG_BASE}/coins/markets",
            params={
                "vs_currency": "usd",
                "order": "market_cap_desc",
                "per_page": 50,
                "page": 1,
                "sparkline": "false",
                "price_change_percentage": "24h",
            },
        )
        return r.json() if r.status_code == 200 else []

    async def trending():
        r = await client.get(f"{_CG_BASE}/search/trending")
        return r.json() if r.status_code == 200 else {}

    return await asyncio.gather(markets(), trending())


def _build_items(markets: list, trending_data: dict) -> list[NewsItem]:
    now = datetime.now(tz=timezone.utc)
    items: list[NewsItem] = []
    seen: set[str] = set()

    # Trending coin IDs
    trending_ids = {
        c["item"]["id"]
        for c in trending_data.get("coins", [])
        if "item" in c
    }

    _STABLECOINS = {
        "usdt", "usdc", "busd", "dai", "frax", "tusd", "usdp", "usdd",
        "gusd", "usdn", "ustc", "lusd", "susd", "cusd", "xusd", "husd",
        "usd1", "usyc", "buidl", "figr_heloc", "pyusd", "fdusd",
    }

    for coin in markets:
        cid = coin.get("id", "")
        symbol = (coin.get("symbol") or "").upper()
        name = coin.get("name", "")
        price = coin.get("current_price") or 0
        change_24h = coin.get("price_change_percentage_24h") or 0.0
        ath = coin.get("ath") or 0
        image = coin.get("image")
        vol = coin.get("total_volume") or 0
        market_cap = coin.get("market_cap") or 1
        vol_ratio = vol / market_cap if market_cap else 0

        if cid in seen:
            continue

        # Skip stablecoins — they're always "near ATH" and not newsworthy
        if symbol.lower() in _STABLECOINS or cid in _STABLECOINS:
            continue
        if ath > 0 and ath < 1.10 and abs(change_24h) < 0.5:
            continue

        # Assign category based on market conditions
        category = None

        # ATH only newsworthy for coins with significant market cap
        if price > 0 and ath > 0 and price >= ath * 0.97 and market_cap >= 500_000_000:
            category = "ath"
        elif change_24h >= 8:
            category = "surge"
        elif change_24h <= -8:
            category = "correction"
        elif cid in trending_ids:
            category = "trending"
        elif vol_ratio > 0.3 and abs(change_24h) >= 3:
            category = "volume"
        elif abs(change_24h) >= 4:
            category = "surge" if change_24h > 0 else "correction"

        if category is None:
            continue

        seen.add(cid)
        title, snippet = _make_headline(name, symbol, change_24h, price, category)
        sentiment_label, sentiment_score = _sentiment(change_24h, category)

        items.append(NewsItem(
            id=f"{cid}-{category}",
            title=title,
            snippet=snippet,
            category=category,
            symbol=symbol,
            coin_name=name,
            image_url=image,
            price_usd=price,
            change_24h=change_24h,
            sentiment_label=sentiment_label,
            sentiment_score=sentiment_score,
            published_at=now,
            url=f"https://www.coingecko.com/en/coins/{cid}",
        ))

    # Sort: ath > surge > trending > volume > correction (positives first)
    order = {"ath": 0, "surge": 1, "trending": 2, "volume": 3, "correction": 4}
    items.sort(key=lambda x: (order.get(x.category, 5), -abs(x.change_24h)))
    return items
