"""
Backtest endpoint — feature-gated PRO+.

Simula una strategia di trading su dati storici CoinGecko.
Nessun ordine reale viene mai creato da questo endpoint.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from app.api.deps import require_feature
from app.core.limiter import limiter
from app.core.tiers import Feature
from app.services import backtest as bt

logger = logging.getLogger("aurumguard.backtest")
router = APIRouter()


@router.get("")
@limiter.limit("20/minute")
async def run_backtest(
    request: Request,
    coin_id: str = Query(description="ID CoinGecko del coin (es. bitcoin, ethereum)"),
    strategy: str = Query(default="buy_and_hold", description="buy_and_hold | sma_crossover"),
    days: int = Query(default=90, ge=7, le=365, description="Finestra storica in giorni"),
    vs_currency: str = Query(default="usd"),
    initial_investment: float = Query(default=1000.0, gt=0),
    fee_pct: float = Query(default=0.1, ge=0, le=5.0, description="Fee per trade in %"),
    sma_short: int = Query(default=7, ge=2, description="Periodo SMA corta (solo per sma_crossover)"),
    sma_long: int = Query(default=25, ge=3, description="Periodo SMA lunga (solo per sma_crossover)"),
    _: object = Depends(require_feature(Feature.BACKTEST)),
):
    try:
        result = await bt.run_backtest(
            coin_id=coin_id,
            vs_currency=vs_currency,
            days=days,
            strategy=strategy,
            initial_investment=initial_investment,
            fee_pct=fee_pct,
            sma_short=sma_short,
            sma_long=sma_long,
        )
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc))
    except RuntimeError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc))

    logger.info(
        "Backtest %s/%s strategy=%s days=%d return=%.2f%%",
        coin_id, vs_currency, strategy, days, result.total_return_pct,
    )

    return {
        "disclaimer": result.disclaimer,
        "strategy": result.strategy,
        "coin_id": result.coin_id,
        "vs_currency": result.vs_currency,
        "days": result.days,
        "initial_investment": result.initial_investment,
        "final_value": result.final_value,
        "total_return_pct": result.total_return_pct,
        "max_drawdown_pct": result.max_drawdown_pct,
        "sharpe": result.sharpe,
        "n_trades": result.n_trades,
        "fee_pct": result.fee_pct,
        "trades": [
            {
                "action": t.action,
                "timestamp_ms": t.timestamp_ms,
                "price": t.price,
                "quantity": t.quantity,
                "value": t.value,
            }
            for t in result.trades
        ],
    }
