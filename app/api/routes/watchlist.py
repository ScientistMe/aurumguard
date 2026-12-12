"""Watchlist & Price Alert endpoints."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_active_tier, get_current_user
from app.core.database import get_db
from app.core.tiers import TIER_LIMITS, Tier
from app.models.db import PriceAlert, User, WatchlistItem
from app.services.watchlist_service import get_live_prices

router = APIRouter()

# ── Schemas ───────────────────────────────────────────────────────────────────

class AlertOut(BaseModel):
    id: str
    symbol: str
    condition: str
    target_price: float
    is_active: bool
    is_triggered: bool
    triggered_at: Optional[datetime]
    triggered_price: Optional[float]
    note: Optional[str]
    created_at: datetime

class WatchlistItemOut(BaseModel):
    id: str
    symbol: str
    nickname: Optional[str]
    added_at: datetime
    current_price: Optional[float] = None
    alerts: list[AlertOut] = []

class AddWatchlistItem(BaseModel):
    symbol: str
    nickname: Optional[str] = None

    @field_validator("symbol")
    @classmethod
    def upper(cls, v: str) -> str:
        return v.strip().upper()

class CreateAlert(BaseModel):
    condition: str          # "above" | "below"
    target_price: float
    note: Optional[str] = None

    @field_validator("condition")
    @classmethod
    def validate_condition(cls, v: str) -> str:
        if v not in ("above", "below"):
            raise ValueError("condition must be 'above' or 'below'")
        return v

    @field_validator("target_price")
    @classmethod
    def positive(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("target_price must be positive")
        return v

class AlertUpdateIn(BaseModel):
    is_active: Optional[bool] = None
    note: Optional[str] = None


# ── Helpers ───────────────────────────────────────────────────────────────────

def _watchlist_limit(tier: Tier) -> Optional[int]:
    return TIER_LIMITS.get(tier, {}).get("watchlist_size", 5)


# ── Watchlist CRUD ────────────────────────────────────────────────────────────

@router.get("", response_model=list[WatchlistItemOut])
async def list_watchlist(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[WatchlistItemOut]:
    rows = (await db.scalars(
        select(WatchlistItem)
        .where(WatchlistItem.user_id == user.id)
        .order_by(WatchlistItem.added_at.desc())
    )).all()

    symbols = [r.symbol for r in rows]
    prices = await get_live_prices(symbols) if symbols else {}

    # Eagerly load alerts
    result = []
    for item in rows:
        alerts_rows = (await db.scalars(
            select(PriceAlert)
            .where(PriceAlert.watchlist_item_id == item.id)
            .order_by(PriceAlert.created_at.desc())
        )).all()
        result.append(WatchlistItemOut(
            id=item.id,
            symbol=item.symbol,
            nickname=item.nickname,
            added_at=item.added_at,
            current_price=prices.get(item.symbol.upper()),
            alerts=[
                AlertOut(
                    id=a.id, symbol=a.symbol, condition=a.condition,
                    target_price=a.target_price, is_active=a.is_active,
                    is_triggered=a.is_triggered, triggered_at=a.triggered_at,
                    triggered_price=a.triggered_price, note=a.note,
                    created_at=a.created_at,
                )
                for a in alerts_rows
            ],
        ))
    return result


@router.post("", response_model=WatchlistItemOut, status_code=201)
async def add_to_watchlist(
    body: AddWatchlistItem,
    user: User = Depends(get_current_user),
    tier: Tier = Depends(get_active_tier),
    db: AsyncSession = Depends(get_db),
) -> WatchlistItemOut:
    limit = _watchlist_limit(tier)
    if limit is not None:
        count = await db.scalar(
            select(func.count()).select_from(WatchlistItem)
            .where(WatchlistItem.user_id == user.id)
        )
        if count >= limit:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN,
                f"Watchlist limit reached ({limit} items). Upgrade your plan.",
            )

    # Prevent duplicates
    existing = await db.scalar(
        select(WatchlistItem)
        .where(WatchlistItem.user_id == user.id, WatchlistItem.symbol == body.symbol)
    )
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, f"{body.symbol} already in watchlist")

    item = WatchlistItem(
        id=str(uuid.uuid4()),
        user_id=user.id,
        symbol=body.symbol,
        nickname=body.nickname,
        added_at=datetime.now(timezone.utc),
    )
    db.add(item)
    await db.commit()
    prices = await get_live_prices([body.symbol])
    return WatchlistItemOut(
        id=item.id, symbol=item.symbol, nickname=item.nickname,
        added_at=item.added_at, current_price=prices.get(body.symbol),
        alerts=[],
    )


@router.delete("/{item_id}", status_code=204)
async def remove_from_watchlist(
    item_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    item = await db.get(WatchlistItem, item_id)
    if not item or item.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Item not found")
    await db.delete(item)
    await db.commit()


# ── Price Alerts CRUD ─────────────────────────────────────────────────────────

@router.post("/{item_id}/alerts", response_model=AlertOut, status_code=201)
async def create_alert(
    item_id: str,
    body: CreateAlert,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AlertOut:
    item = await db.get(WatchlistItem, item_id)
    if not item or item.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Watchlist item not found")

    alert = PriceAlert(
        id=str(uuid.uuid4()),
        user_id=user.id,
        watchlist_item_id=item_id,
        symbol=item.symbol,
        condition=body.condition,
        target_price=body.target_price,
        note=body.note,
        created_at=datetime.now(timezone.utc),
    )
    db.add(alert)
    await db.commit()
    return AlertOut(
        id=alert.id, symbol=alert.symbol, condition=alert.condition,
        target_price=alert.target_price, is_active=alert.is_active,
        is_triggered=alert.is_triggered, triggered_at=alert.triggered_at,
        triggered_price=alert.triggered_price, note=alert.note,
        created_at=alert.created_at,
    )


@router.patch("/{item_id}/alerts/{alert_id}", response_model=AlertOut)
async def update_alert(
    item_id: str,
    alert_id: str,
    body: AlertUpdateIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AlertOut:
    alert = await db.get(PriceAlert, alert_id)
    if not alert or alert.user_id != user.id or alert.watchlist_item_id != item_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Alert not found")
    if body.is_active is not None:
        alert.is_active = body.is_active
        if body.is_active:   # re-enabling resets triggered state
            alert.is_triggered = False
            alert.triggered_at = None
            alert.triggered_price = None
    if body.note is not None:
        alert.note = body.note
    await db.commit()
    return AlertOut(
        id=alert.id, symbol=alert.symbol, condition=alert.condition,
        target_price=alert.target_price, is_active=alert.is_active,
        is_triggered=alert.is_triggered, triggered_at=alert.triggered_at,
        triggered_price=alert.triggered_price, note=alert.note,
        created_at=alert.created_at,
    )


@router.delete("/{item_id}/alerts/{alert_id}", status_code=204)
async def delete_alert(
    item_id: str,
    alert_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    alert = await db.get(PriceAlert, alert_id)
    if not alert or alert.user_id != user.id or alert.watchlist_item_id != item_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Alert not found")
    await db.delete(alert)
    await db.commit()
