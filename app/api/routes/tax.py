"""
Tax report endpoints — Pro+ feature.
Computes FIFO P&L from submitted orders for a given tax year.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse

from app.api.deps import get_current_user, require_feature
from app.core.tiers import Feature
from app.models.db import Order, User
from app.services.tax_service import compute_tax_report, to_csv
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db

logger = logging.getLogger("aurumguard.tax")
router = APIRouter()

_current_year = datetime.now(tz=timezone.utc).year


@router.get("")
async def get_tax_report(
    year: int = Query(default=_current_year, ge=2020, le=2030),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    _: object = Depends(require_feature(Feature.TAX_REPORT)),
):
    result = await db.execute(
        select(Order)
        .where(Order.user_id == current_user.id)
        .order_by(Order.created_at)
    )
    orders = result.scalars().all()

    summary = compute_tax_report(orders, year)

    available_years = sorted({
        o.created_at.year for o in orders
        if o.status == "submitted" and o.estimated_price
    }, reverse=True) or [_current_year]

    return {
        "tax_year": summary.tax_year,
        "available_years": available_years,
        "total_proceeds_usd": summary.total_proceeds_usd,
        "total_cost_basis_usd": summary.total_cost_basis_usd,
        "net_gain_loss_usd": summary.net_gain_loss_usd,
        "short_term_usd": summary.short_term_usd,
        "long_term_usd": summary.long_term_usd,
        "total_events": summary.total_events,
        "disclaimer": summary.disclaimer,
        "events": [
            {
                "asset": e.asset,
                "symbol": e.symbol,
                "quote_currency": e.quote_currency,
                "is_usd_quote": e.is_usd_quote,
                "trade_date": e.trade_date.isoformat(),
                "disposed_qty": e.disposed_qty,
                "proceeds": e.proceeds,
                "cost_basis": e.cost_basis,
                "gain_loss": e.gain_loss,
                "is_long_term": e.is_long_term,
                "exchange": e.exchange,
            }
            for e in summary.events
        ],
    }


@router.get("/export")
async def export_csv(
    year: int = Query(default=_current_year, ge=2020, le=2030),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    _: object = Depends(require_feature(Feature.TAX_REPORT)),
):
    result = await db.execute(
        select(Order)
        .where(Order.user_id == current_user.id)
        .order_by(Order.created_at)
    )
    orders = result.scalars().all()
    summary = compute_tax_report(orders, year)
    csv_content = to_csv(summary)

    logger.info("Tax CSV export year=%d user=%s events=%d", year, current_user.id, summary.total_events)

    return StreamingResponse(
        iter([csv_content]),
        media_type="text/csv",
        headers={
            "Content-Disposition": f"attachment; filename=aurumguard_tax_{year}.csv",
        },
    )
