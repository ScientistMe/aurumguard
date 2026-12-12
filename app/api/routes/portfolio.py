"""Portfolio endpoints — aggregate balances from all connected exchanges."""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.security import decrypt_secret
from app.models.db import ExchangeKey, User
from app.services.portfolio_service import PortfolioSummary, get_portfolio_summary
from app.services.demo_service import DEMO_EMAIL, DEMO_PORTFOLIO

router = APIRouter()
logger = logging.getLogger("aurumguard.portfolio")


# ── Response schemas ──────────────────────────────────────────────────────────

class AssetOut(BaseModel):
    asset: str
    quantity: float
    usd_value: float
    usd_price: float
    allocation_pct: float
    exchanges: list[str]


class ExchangeHoldingOut(BaseModel):
    exchange: str
    status: str
    error: Optional[str]
    total_usd: float
    assets: list[AssetOut]


class PortfolioOut(BaseModel):
    total_usd: float
    assets: list[AssetOut]
    by_exchange: list[ExchangeHoldingOut]
    prices_usd: dict[str, float]
    is_demo: bool = False


def _summary_to_out(summary: PortfolioSummary, is_demo: bool = False) -> PortfolioOut:
    return PortfolioOut(
        total_usd=summary.total_usd,
        assets=[
            AssetOut(
                asset=a.asset,
                quantity=a.quantity,
                usd_value=a.usd_value,
                usd_price=a.usd_price,
                allocation_pct=a.allocation_pct,
                exchanges=a.exchanges,
            )
            for a in summary.assets
        ],
        by_exchange=[
            ExchangeHoldingOut(
                exchange=h.exchange,
                status=h.status,
                error=h.error,
                total_usd=h.total_usd,
                assets=[
                    AssetOut(
                        asset=a.asset,
                        quantity=a.quantity,
                        usd_value=a.usd_value,
                        usd_price=a.usd_price,
                        allocation_pct=a.allocation_pct,
                        exchanges=a.exchanges,
                    )
                    for a in h.assets
                ],
            )
            for h in summary.by_exchange
        ],
        prices_usd=summary.prices_usd,
        is_demo=is_demo,
    )


# ── Routes ────────────────────────────────────────────────────────────────────

@router.get("/summary", response_model=PortfolioOut)
async def portfolio_summary(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PortfolioOut:
    # Demo user: return pre-seeded mock data without calling real exchanges
    if user.email == DEMO_EMAIL:
        return _summary_to_out(DEMO_PORTFOLIO, is_demo=True)

    # Real user: fetch and decrypt all exchange keys
    rows = await db.scalars(
        select(ExchangeKey).where(ExchangeKey.user_id == user.id)
    )
    keys_data = [
        (k.exchange, decrypt_secret(k.encrypted_api_key), decrypt_secret(k.encrypted_api_secret))
        for k in rows
    ]

    if not keys_data:
        from app.services.portfolio_service import PortfolioSummary as PS
        return _summary_to_out(PS(total_usd=0.0, assets=[], by_exchange=[], prices_usd={}))

    summary = await get_portfolio_summary(keys_data)
    return _summary_to_out(summary)
