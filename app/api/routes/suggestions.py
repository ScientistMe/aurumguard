"""
Trade Suggestions API — feature-gated a Pro+.

GET /api/suggestions  →  lista di TradeSuggestion ordinate per confidenza.

IMPORTANTE: ogni suggestion è un indicatore quantitativo, NON un consiglio
di investimento. L'utente deve sempre confermare esplicitamente ogni ordine
attraverso il flusso /prepare → /confirm.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from app.api.deps import require_feature
from app.core.tiers import Feature
from app.core.limiter import limiter
from app.services import suggestion_engine

logger = logging.getLogger("aurumguard.suggestions")
router = APIRouter()

_DISCLAIMER = (
    "Le suggestion sono generate automaticamente da indicatori quantitativi "
    "(momentum, volume anomaly, market rank). NON costituiscono consulenza "
    "finanziaria. Nessuna garanzia di rendimento. Ogni operazione richiede "
    "conferma esplicita dell'utente."
)


@router.get("")
@limiter.limit("20/minute")
async def get_suggestions(
    request: Request,
    limit: int = Query(default=10, ge=1, le=30),
    min_confidence: int = Query(default=45, ge=0, le=100),
    side_filter: str = Query(default="", description="buy | sell | '' (all)"),
    _: object = Depends(require_feature(Feature.TRADE_SUGGESTIONS)),
):
    try:
        suggestions = await suggestion_engine.generate(
            limit=limit + 5,   # fetch un po' di più per il filtro side
            min_confidence=min_confidence,
        )
    except RuntimeError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc))

    if side_filter in ("buy", "sell"):
        suggestions = [s for s in suggestions if s.side == side_filter]

    suggestions = suggestions[:limit]
    logger.info("Suggestions: %d generati (min_conf=%d)", len(suggestions), min_confidence)

    return {
        "disclaimer": _DISCLAIMER,
        "count": len(suggestions),
        "suggestions": [
            {
                "id": s.id,
                "symbol": s.symbol,
                "name": s.name,
                "side": s.side,
                "signal_source": s.signal_source,
                "confidence": s.confidence,
                "risk_level": s.risk_level,
                "current_price": s.current_price,
                "suggested_qty": s.suggested_qty,
                "suggested_value_usd": s.suggested_value_usd,
                "rationale": s.rationale,
                "score_breakdown": s.score_breakdown,
                "market_cap_rank": s.market_cap_rank,
                "price_change_pct_24h": s.price_change_pct_24h,
            }
            for s in suggestions
        ],
    }
