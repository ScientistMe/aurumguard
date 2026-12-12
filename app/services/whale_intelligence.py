"""
Whale Intelligence Service.

Identifica movimenti "whale-like" usando CoinGecko Markets come proxy:
  - Volume anomaly: turnover ratio (volume_24h / market_cap) molto sopra
    la mediana del campione → suggerisce accumulo/distribuzione insolito.
  - Price impact: variazione % 24h significativa (> PRICE_MOVE_THRESHOLD).
  - Filtro per dimensione: solo coin con market_cap > MIN_MARKET_CAP_USD
    (evita pump & dump su micro-cap).

Ogni segnale riporta un tipo ('accumulation' | 'distribution' | 'unusual_volume'),
la forza relativa del volume anomalo e il disclaimer obbligatorio.

Cache 3 minuti (più lunga di discovery perché le whale activity
sono fenomeni lenti, non tick-by-tick).
"""
from __future__ import annotations

import statistics
import time
from dataclasses import dataclass, field
from typing import List, Optional

import httpx

_COINGECKO_BASE = "https://api.coingecko.com/api/v3"
CACHE_TTL_SECONDS = 180

MIN_MARKET_CAP_USD = 50_000_000   # 50 M$  — filtra micro-cap
PRICE_MOVE_THRESHOLD = 3.0        # % variazione minima per classificare il segnale
VOLUME_ANOMALY_MULTIPLIER = 2.5   # turnover deve essere X volte la mediana del campione

_cache: dict[str, tuple[float, list]] = {}


@dataclass
class WhaleSignal:
    id: str
    symbol: str
    name: str
    signal_type: str          # accumulation | distribution | unusual_volume
    price_change_pct_24h: float
    volume_24h: float
    market_cap: float
    turnover_ratio: float     # volume / market_cap
    anomaly_score: float      # turnover / mediana campione
    estimated_price: float
    notes: str = ""
    raw_rank: Optional[int] = field(default=None)


def _classify(price_change_pct: float) -> str:
    if price_change_pct >= PRICE_MOVE_THRESHOLD:
        return "accumulation"
    if price_change_pct <= -PRICE_MOVE_THRESHOLD:
        return "distribution"
    return "unusual_volume"


async def fetch_signals(
    vs_currency: str = "usd",
    scan_top: int = 200,
    limit: int = 10,
) -> List[WhaleSignal]:
    """Scansiona i top `scan_top` coin e restituisce i `limit` segnali più anomali."""
    cache_key = f"{vs_currency}:{scan_top}:{limit}"
    now = time.monotonic()
    if cache_key in _cache:
        ts, cached = _cache[cache_key]
        if now - ts < CACHE_TTL_SECONDS:
            return cached

    per_page = min(scan_top, 250)
    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.get(
            f"{_COINGECKO_BASE}/coins/markets",
            params={
                "vs_currency": vs_currency,
                "order": "market_cap_desc",
                "per_page": per_page,
                "page": 1,
                "sparkline": "false",
                "price_change_percentage": "24h",
            },
            headers={"Accept": "application/json"},
        )

    if r.status_code == 429:
        if cache_key in _cache:
            return _cache[cache_key][1]
        raise RuntimeError("CoinGecko rate limit raggiunto, riprova tra qualche secondo")
    if r.status_code != 200:
        raise RuntimeError(f"CoinGecko error HTTP {r.status_code}: {r.text[:200]}")

    raw: list[dict] = r.json()

    # Calcola la mediana del turnover ratio sull'intero campione (baseline)
    turnover_ratios = []
    for c in raw:
        mc = c.get("market_cap") or 0
        vol = c.get("total_volume") or 0
        if mc > 0:
            turnover_ratios.append(vol / mc)

    if not turnover_ratios:
        return []

    median_turnover = statistics.median(turnover_ratios)
    if median_turnover == 0:
        return []

    signals: list[WhaleSignal] = []
    for coin in raw:
        mc = coin.get("market_cap") or 0
        vol = coin.get("total_volume") or 0
        price_chg = coin.get("price_change_percentage_24h") or 0.0

        if mc < MIN_MARKET_CAP_USD or mc == 0:
            continue

        turnover = vol / mc
        anomaly_score = turnover / median_turnover

        if anomaly_score < VOLUME_ANOMALY_MULTIPLIER:
            continue

        sig_type = _classify(price_chg)
        notes_parts = [f"Turnover {anomaly_score:.1f}x la mediana del mercato"]
        if sig_type == "accumulation":
            notes_parts.append(f"prezzo +{price_chg:.1f}% 24h")
        elif sig_type == "distribution":
            notes_parts.append(f"prezzo {price_chg:.1f}% 24h")

        signals.append(
            WhaleSignal(
                id=coin["id"],
                symbol=coin["symbol"].upper(),
                name=coin["name"],
                signal_type=sig_type,
                price_change_pct_24h=round(price_chg, 2),
                volume_24h=vol,
                market_cap=mc,
                turnover_ratio=round(turnover, 4),
                anomaly_score=round(anomaly_score, 2),
                estimated_price=coin.get("current_price") or 0.0,
                notes="; ".join(notes_parts),
                raw_rank=coin.get("market_cap_rank"),
            )
        )

    signals.sort(key=lambda s: s.anomaly_score, reverse=True)
    result = signals[:limit]
    _cache[cache_key] = (now, result)
    return result
