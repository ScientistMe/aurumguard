"""
Crypto Discovery Service.

Recupera i top coin da CoinGecko Markets, calcola uno score composito e
restituisce una lista ordinata di candidati. I risultati vengono tenuti in
cache in-process per CACHE_TTL_SECONDS per rispettare i rate limit del piano
free di CoinGecko (30 req/min).

Score composito (0–100):
  - momentum_24h  (40 %): price_change_24h normalizzato su [-10%, +10%]
  - volume_score  (30 %): volume_24h / market_cap (turnover proxy), cap a 20%
  - liquidity     (20 %): presenza del bid/ask spread come proxy (stimata dal rank)
  - rank_score    (10 %): favorisce coin con market_cap_rank basso

Il disclaimer è sempre incluso nella risposta.
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import List, Optional

import httpx

_COINGECKO_BASE = "https://api.coingecko.com/api/v3"
CACHE_TTL_SECONDS = 120  # 2 minuti
_DEFAULT_LIMIT = 20
_DEFAULT_CURRENCY = "usd"

_cache: dict[str, tuple[float, list]] = {}  # key → (timestamp, data)


@dataclass
class CoinCandidate:
    id: str
    symbol: str
    name: str
    current_price: float
    market_cap: float
    market_cap_rank: Optional[int]
    price_change_24h: float
    price_change_pct_24h: float
    volume_24h: float
    score: float = field(default=0.0)
    score_breakdown: dict = field(default_factory=dict)


def _momentum_score(pct_change: float) -> float:
    """Normalizza la variazione % su [-10, +10] → [0, 100]."""
    clamped = max(-10.0, min(10.0, pct_change))
    return (clamped + 10.0) / 20.0 * 100.0


def _volume_score(volume: float, market_cap: float) -> float:
    """Turnover ratio (volume/mktcap), cappato al 20% → normalizzato 0–100."""
    if market_cap <= 0:
        return 0.0
    ratio = volume / market_cap
    return min(ratio / 0.20, 1.0) * 100.0


def _rank_score(rank: Optional[int], total: int) -> float:
    """Coin al rank 1 → 100, coin all'ultimo posto → 0."""
    if rank is None or rank <= 0:
        return 50.0
    return max(0.0, (1.0 - (rank - 1) / max(total, 1)) * 100.0)


def _compute_score(coin: dict, total: int) -> tuple[float, dict]:
    mom = _momentum_score(coin.get("price_change_percentage_24h") or 0.0)
    vol = _volume_score(
        coin.get("total_volume") or 0.0,
        coin.get("market_cap") or 0.0,
    )
    rank = _rank_score(coin.get("market_cap_rank"), total)
    composite = mom * 0.40 + vol * 0.30 + rank * 0.30
    return round(composite, 2), {
        "momentum_24h": round(mom, 2),
        "volume_score": round(vol, 2),
        "rank_score": round(rank, 2),
    }


async def get_prices_map(symbols: list[str]) -> dict[str, float]:
    """Restituisce {SYMBOL_UPPER: current_price} per i simboli richiesti."""
    sym_set = {s.upper() for s in symbols}
    try:
        candidates = await fetch_candidates(limit=125, min_volume_usd=0)
        return {c.symbol.upper(): c.current_price for c in candidates if c.symbol.upper() in sym_set}
    except Exception:
        return {}


async def fetch_candidates(
    vs_currency: str = _DEFAULT_CURRENCY,
    limit: int = _DEFAULT_LIMIT,
    min_volume_usd: float = 1_000_000.0,
    page: int = 1,
) -> List[CoinCandidate]:
    """Chiama CoinGecko, calcola score e restituisce candidati filtrati."""
    cache_key = f"{vs_currency}:{limit}:{min_volume_usd}:{page}"
    now = time.monotonic()
    if cache_key in _cache:
        ts, cached = _cache[cache_key]
        if now - ts < CACHE_TTL_SECONDS:
            return cached

    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.get(
            f"{_COINGECKO_BASE}/coins/markets",
            params={
                "vs_currency": vs_currency,
                "order": "market_cap_desc",
                "per_page": min(limit * 2, 250),  # fetch di più per poi filtrare
                "page": page,
                "sparkline": "false",
                "price_change_percentage": "24h",
            },
            headers={"Accept": "application/json"},
        )

    if r.status_code == 429:
        # Rate limit: restituisce cache stale se disponibile
        if cache_key in _cache:
            return _cache[cache_key][1]
        raise RuntimeError("CoinGecko rate limit raggiunto, riprova tra qualche secondo")
    if r.status_code != 200:
        raise RuntimeError(f"CoinGecko error HTTP {r.status_code}: {r.text[:200]}")

    raw: list[dict] = r.json()
    total = len(raw)

    candidates: list[CoinCandidate] = []
    for coin in raw:
        volume = coin.get("total_volume") or 0.0
        if volume < min_volume_usd:
            continue
        score, breakdown = _compute_score(coin, total)
        candidates.append(
            CoinCandidate(
                id=coin["id"],
                symbol=coin["symbol"].upper(),
                name=coin["name"],
                current_price=coin.get("current_price") or 0.0,
                market_cap=coin.get("market_cap") or 0.0,
                market_cap_rank=coin.get("market_cap_rank"),
                price_change_24h=coin.get("price_change_24h") or 0.0,
                price_change_pct_24h=coin.get("price_change_percentage_24h") or 0.0,
                volume_24h=volume,
                score=score,
                score_breakdown=breakdown,
            )
        )

    candidates.sort(key=lambda c: c.score, reverse=True)
    result = candidates[:limit]
    _cache[cache_key] = (now, result)
    return result
