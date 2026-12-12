"""
Segnali e discovery. Endpoint feature-gated per tier.

/discovery  → Crypto Discovery Engine (CoinGecko + score composito)
/whales     → Whale Intelligence (stub, da implementare)

Disclaimer obbligatorio su ogni risposta: score e probabilità stimate,
nessuna garanzia di rendimento.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from app.api.deps import require_feature
from app.core.limiter import limiter
from app.core.tiers import Feature
from app.services import crypto_discovery, whale_intelligence

logger = logging.getLogger("aurumguard.signals")
router = APIRouter()

_DISCLAIMER = (
    "Ranking basato su dati di mercato pubblici (CoinGecko). "
    "Lo score è un indicatore quantitativo, non un consiglio di investimento. "
    "Nessuna garanzia di rendimento."
)


@router.get("/discovery")
@limiter.limit("30/minute")
async def crypto_discovery_endpoint(
    request: Request,
    vs_currency: str = Query(default="usd", description="Valuta di riferimento (es. usd, eur, btc)"),
    limit: int = Query(default=20, ge=1, le=100, description="Numero massimo di candidati"),
    min_volume_usd: float = Query(default=1_000_000.0, ge=0, description="Volume minimo 24h in USD"),
    _: object = Depends(require_feature(Feature.CRYPTO_DISCOVERY)),
):
    try:
        candidates = await crypto_discovery.fetch_candidates(
            vs_currency=vs_currency,
            limit=limit,
            min_volume_usd=min_volume_usd,
        )
    except RuntimeError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc))

    logger.info("Discovery: %d candidati (currency=%s limit=%d)", len(candidates), vs_currency, limit)

    return {
        "disclaimer": _DISCLAIMER,
        "currency": vs_currency,
        "count": len(candidates),
        "candidates": [
            {
                "id": c.id,
                "symbol": c.symbol,
                "name": c.name,
                "current_price": c.current_price,
                "market_cap": c.market_cap,
                "market_cap_rank": c.market_cap_rank,
                "price_change_pct_24h": c.price_change_pct_24h,
                "volume_24h": c.volume_24h,
                "score": c.score,
                "score_breakdown": c.score_breakdown,
            }
            for c in candidates
        ],
    }


@router.get("/whales")
@limiter.limit("30/minute")
async def whale_intelligence_endpoint(
    request: Request,
    vs_currency: str = Query(default="usd"),
    limit: int = Query(default=10, ge=1, le=50),
    scan_top: int = Query(default=200, ge=50, le=500, description="Quanti coin scansionare per trovare anomalie"),
    _: object = Depends(require_feature(Feature.WHALE_INTELLIGENCE)),
):
    try:
        signals = await whale_intelligence.fetch_signals(
            vs_currency=vs_currency,
            scan_top=scan_top,
            limit=limit,
        )
    except RuntimeError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc))

    logger.info("Whale scan: %d segnali trovati (scan_top=%d)", len(signals), scan_top)

    return {
        "disclaimer": (
            "Segnali basati su volume anomalo vs mediana di mercato (CoinGecko). "
            "Un whale signal da solo non è un consiglio operativo. "
            "Nessuna garanzia di rendimento."
        ),
        "currency": vs_currency,
        "scanned": scan_top,
        "count": len(signals),
        "signals": [
            {
                "id": s.id,
                "symbol": s.symbol,
                "name": s.name,
                "signal_type": s.signal_type,
                "price_change_pct_24h": s.price_change_pct_24h,
                "volume_24h": s.volume_24h,
                "market_cap": s.market_cap,
                "turnover_ratio": s.turnover_ratio,
                "anomaly_score": s.anomaly_score,
                "estimated_price": s.estimated_price,
                "notes": s.notes,
                "market_cap_rank": s.raw_rank,
            }
            for s in signals
        ],
    }
