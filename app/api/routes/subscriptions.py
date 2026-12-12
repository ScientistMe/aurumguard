"""Stato abbonamento e catalogo piani."""
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_active_tier, get_current_user
from app.core.database import get_db
from app.core.tiers import TIER_FEATURES, TIER_LIMITS, Tier
from app.models.db import Subscription, User
from app.schemas import SubscriptionOut

router = APIRouter()


@router.get("/me", response_model=SubscriptionOut)
async def my_subscription(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    sub = await db.scalar(select(Subscription).where(Subscription.user_id == user.id))
    if sub is None:
        return SubscriptionOut(tier=Tier.FREE, status="active", current_period_end=None)
    return sub


@router.get("/plans")
async def list_plans():
    """Catalogo pubblico dei piani con feature e limiti."""
    return {
        tier.value: {
            "features": sorted(f.value for f in TIER_FEATURES[tier]),
            "limits": TIER_LIMITS[tier],
        }
        for tier in Tier
    }


@router.get("/current-tier")
async def current_tier(tier: Tier = Depends(get_active_tier)):
    return {"tier": tier.value}
