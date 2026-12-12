"""
News feed endpoint — available to all tiers with per-tier item limits.
"""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request

from app.api.deps import get_active_tier, get_current_user
from app.core.limiter import limiter
from app.core.tiers import TIER_LIMITS, Tier
from app.services.news_service import fetch_news

logger = logging.getLogger("aurumguard.news")
router = APIRouter()


@router.get("")
@limiter.limit("30/minute")
async def get_news(
    request: Request,
    categories: Optional[str] = Query(
        default=None,
        description="Category filter (not used in CoinGecko mode)",
    ),
    sentiment: Optional[str] = Query(
        default=None,
        description="Filter by sentiment: positive | negative | neutral",
    ),
    limit: int = Query(default=20, ge=1, le=100),
    _user=Depends(get_current_user),
    tier: Tier = Depends(get_active_tier),
):
    max_items = TIER_LIMITS[tier].get("news_items") or 100
    effective_limit = min(limit, max_items)

    items = await fetch_news(categories=categories, limit=effective_limit)

    # Optional sentiment filter (applied after fetch)
    if sentiment and sentiment in ("positive", "negative", "neutral"):
        items = [i for i in items if i.sentiment_label == sentiment]

    return {
        "tier_limit": max_items,
        "count": len(items),
        "items": [
            {
                "id": item.id,
                "title": item.title,
                "url": item.url,
                "source": item.source,
                "image_url": item.image_url,
                "published_at": item.published_at.isoformat(),
                "category": item.category,
                "symbol": item.symbol,
                "coin_name": item.coin_name,
                "snippet": item.snippet,
                "price_usd": item.price_usd,
                "change_24h": item.change_24h,
                "sentiment_score": item.sentiment_score,
                "sentiment_label": item.sentiment_label,
            }
            for item in items
        ],
    }
