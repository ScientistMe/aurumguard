"""Dependency injection: current user, active tier, feature-gating."""
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional

from app.core.database import get_db
from app.core.security import decode_token
from app.core.tiers import Feature, Tier, has_feature
from app.i18n import t, get_lang_from_request
from app.models.db import Subscription, User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    user_id = decode_token(token)
    if not user_id:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")
    user = await db.get(User, user_id)
    if not user or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid user")
    return user


async def get_active_tier(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Tier:
    sub = await db.scalar(select(Subscription).where(Subscription.user_id == user.id))
    if not sub or sub.status not in ("active",):
        return Tier.FREE
    return Tier(sub.tier)


async def require_admin(user: User = Depends(get_current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin access required")
    return user


def require_feature(feature: Feature):
    """Dependency factory: returns 403 with localized message if tier lacks the feature."""
    async def _check(
        tier: Tier = Depends(get_active_tier),
        accept_language: Optional[str] = Header(None),
    ) -> Tier:
        if not has_feature(tier, feature):
            lang = get_lang_from_request(accept_language)
            msg = t("errors.tier_gate", lang, tier=tier.value.upper())
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail=msg)
        return tier
    return _check
