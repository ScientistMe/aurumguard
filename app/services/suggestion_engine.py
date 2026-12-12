"""
Suggestion Engine — genera raccomandazioni operative da signal discovery + whale.

Logica:
  1. Recupera candidati discovery (top per score composito) e segnali whale.
  2. Fonde i due dataset per symbol: un coin presente in entrambi riceve un
     boost "combined" nel punteggio.
  3. Determina il side (buy/sell) dalla direzione del momentum.
  4. Calcola confidenza [0-100], livello di rischio, quantità suggerita ($100 equiv.)
     e un rationale testuale leggibile.
  5. Non invia alcun ordine — restituisce solo la struttura dati per la UI.

Disclaimer: ogni suggestion è un indicatore quantitativo basato su dati pubblici,
non un consiglio di investimento. L'utente deve sempre confermare esplicitamente.
"""
from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from typing import List, Optional

from app.services import crypto_discovery, whale_intelligence

_cache: dict[str, tuple[float, list]] = {}
CACHE_TTL_SECONDS = 90


@dataclass
class TradeSuggestion:
    id: str
    symbol: str
    name: str
    side: str                        # "buy" | "sell"
    signal_source: str               # "discovery" | "whale" | "combined"
    confidence: int                  # 0–100
    risk_level: str                  # "low" | "medium" | "high"
    current_price: float
    suggested_qty: float             # unità del coin (~$100 equiv.)
    suggested_value_usd: float       # valore USD suggerito
    rationale: str
    score_breakdown: dict = field(default_factory=dict)
    market_cap_rank: Optional[int] = None
    price_change_pct_24h: float = 0.0


def _risk_level(rank: Optional[int], confidence: int, volatility_pct: float) -> str:
    """Classifica il livello di rischio in base a cap rank + confidenza + volatilità."""
    if rank and rank <= 20 and confidence >= 70:
        return "low"
    if rank and rank <= 100 and abs(volatility_pct) < 8:
        return "medium"
    return "high"


def _confidence_from_discovery(score: float, price_change_pct: float) -> int:
    """Score discovery [0-100] + momentum → confidenza 40–88."""
    base = score * 0.70                     # peso score composito
    momentum_bonus = min(abs(price_change_pct) * 1.5, 15.0)
    raw = base + momentum_bonus
    return int(min(max(raw, 40), 88))


def _confidence_from_whale(anomaly_score: float, signal_type: str) -> int:
    """Anomaly score whale → confidenza 50–90."""
    base = anomaly_score * 80.0
    if signal_type == "accumulation":
        base += 8
    raw = min(base, 90)
    return int(max(raw, 50))


def _combined_confidence(disc_conf: int, whale_conf: int) -> int:
    return int(min(disc_conf * 0.6 + whale_conf * 0.4 + 5, 93))


def _rationale_discovery(symbol: str, score: float, pct: float, vol_score: float) -> str:
    trend = f"{pct:+.1f}% in 24h"
    volume = "high" if vol_score > 65 else "moderate"
    return (
        f"{symbol} discovery score {score:.0f}/100 — {trend} with {volume} volume activity. "
        f"Composite momentum and liquidity metrics align with a short-term upside setup."
    )


def _rationale_whale(symbol: str, anomaly: float, signal_type: str, pct: float) -> str:
    type_desc = {
        "accumulation": "unusual accumulation pressure",
        "distribution": "large distribution event",
        "unusual_volume": "abnormal volume spike",
    }.get(signal_type, "anomalous activity")
    return (
        f"{symbol} shows {type_desc} — volume {anomaly:.1f}x above market median. "
        f"Price moved {pct:+.1f}% in 24h. Historically, this pattern precedes directional continuation."
    )


def _rationale_combined(symbol: str, score: float, anomaly: float, pct: float) -> str:
    return (
        f"Double signal: {symbol} ranks high in discovery (score {score:.0f}/100) AND shows "
        f"whale-level volume anomaly ({anomaly:.1f}x median). {pct:+.1f}% in 24h. "
        f"Convergence of two independent indicators strengthens the setup."
    )


async def generate(
    limit: int = 10,
    min_confidence: int = 45,
) -> List[TradeSuggestion]:
    cache_key = f"sugg:{limit}:{min_confidence}"
    now = time.monotonic()
    if cache_key in _cache:
        ts, cached = _cache[cache_key]
        if now - ts < CACHE_TTL_SECONDS:
            return cached

    # ── Fetch raw signals ────────────────────────────────────────────
    try:
        coins = await crypto_discovery.fetch_candidates(limit=50, min_volume_usd=2_000_000)
    except RuntimeError:
        coins = []

    try:
        whales = await whale_intelligence.fetch_signals(scan_top=200, limit=20)
    except RuntimeError:
        whales = []

    whale_by_symbol: dict[str, whale_intelligence.WhaleSignal] = {
        w.symbol.upper(): w for w in whales
    }

    suggestions: list[TradeSuggestion] = []

    # ── Discovery-based suggestions ──────────────────────────────────
    seen_symbols: set[str] = set()
    for coin in coins:
        sym = coin.symbol.upper()
        if coin.score < 45:
            continue

        whale = whale_by_symbol.get(sym)

        # Determine side from momentum
        side = "buy" if coin.price_change_pct_24h >= 0 else "sell"

        if whale:
            # Combined signal
            disc_conf = _confidence_from_discovery(coin.score, coin.price_change_pct_24h)
            whale_conf = _confidence_from_whale(whale.anomaly_score, whale.signal_type)
            confidence = _combined_confidence(disc_conf, whale_conf)
            # Override side from whale type
            if whale.signal_type == "accumulation":
                side = "buy"
            elif whale.signal_type == "distribution":
                side = "sell"
            rationale = _rationale_combined(sym, coin.score, whale.anomaly_score, coin.price_change_pct_24h)
            source = "combined"
        else:
            confidence = _confidence_from_discovery(coin.score, coin.price_change_pct_24h)
            rationale = _rationale_discovery(
                sym, coin.score, coin.price_change_pct_24h,
                coin.score_breakdown.get("volume_score", 50),
            )
            source = "discovery"

        if confidence < min_confidence:
            continue

        risk = _risk_level(coin.market_cap_rank, confidence, coin.price_change_pct_24h)
        suggested_value = 100.0
        suggested_qty = round(suggested_value / coin.current_price, 8) if coin.current_price > 0 else 0.0

        suggestions.append(TradeSuggestion(
            id=str(uuid.uuid4()),
            symbol=sym,
            name=coin.name,
            side=side,
            signal_source=source,
            confidence=confidence,
            risk_level=risk,
            current_price=coin.current_price,
            suggested_qty=suggested_qty,
            suggested_value_usd=suggested_value,
            rationale=rationale,
            score_breakdown=coin.score_breakdown,
            market_cap_rank=coin.market_cap_rank,
            price_change_pct_24h=coin.price_change_pct_24h,
        ))
        seen_symbols.add(sym)

    # ── Pure whale suggestions (not already in discovery) ───────────
    for whale in whales:
        sym = whale.symbol.upper()
        if sym in seen_symbols:
            continue
        if whale.anomaly_score < 0.60:
            continue

        side = "buy" if whale.signal_type == "accumulation" else (
            "sell" if whale.signal_type == "distribution" else "buy"
        )
        confidence = _confidence_from_whale(whale.anomaly_score, whale.signal_type)
        if confidence < min_confidence:
            continue

        risk = _risk_level(whale.raw_rank, confidence, whale.price_change_pct_24h)
        price = whale.estimated_price or 1.0
        suggested_qty = round(100.0 / price, 8) if price > 0 else 0.0

        suggestions.append(TradeSuggestion(
            id=str(uuid.uuid4()),
            symbol=sym,
            name=whale.name,
            side=side,
            signal_source="whale",
            confidence=confidence,
            risk_level=risk,
            current_price=price,
            suggested_qty=suggested_qty,
            suggested_value_usd=100.0,
            rationale=_rationale_whale(sym, whale.anomaly_score, whale.signal_type, whale.price_change_pct_24h),
            market_cap_rank=whale.raw_rank,
            price_change_pct_24h=whale.price_change_pct_24h,
        ))
        seen_symbols.add(sym)

    # Sort by confidence desc, then risk (low first)
    risk_order = {"low": 0, "medium": 1, "high": 2}
    suggestions.sort(key=lambda s: (-s.confidence, risk_order.get(s.risk_level, 1)))
    result = suggestions[:limit]

    _cache[cache_key] = (now, result)
    return result
