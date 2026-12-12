"""
Referral system — 2 livelli.

GET /api/referral/me    — codice personale + statistiche + albero referral
"""
from __future__ import annotations

import logging
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.db import Referral, User
from app.schemas import ReferralOut

logger = logging.getLogger("aurumguard.referral")
router = APIRouter()


@router.get("/me", response_model=ReferralOut)
async def my_referrals(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    code = user.referral_code or ""
    link = f"https://aurumguard.app/register?ref={code}"

    # Tutti i referral dove sono il referrer
    result = await db.execute(
        select(Referral).where(Referral.referrer_id == user.id).order_by(Referral.created_at.desc())
    )
    referrals = result.scalars().all()

    l1 = [r for r in referrals if r.level == 1]
    l2 = [r for r in referrals if r.level == 2]
    converted = [r for r in referrals if r.status == "converted"]

    # Carica email dei referee
    referee_ids = [r.referee_id for r in referrals]
    if referee_ids:
        users_res = await db.execute(select(User.id, User.email, User.created_at).where(User.id.in_(referee_ids)))
        referee_map = {row[0]: {"email": row[1], "created_at": row[2]} for row in users_res}
    else:
        referee_map = {}

    referral_list = [
        {
            "id": r.id,
            "level": r.level,
            "status": r.status,
            "email": _mask_email(referee_map.get(r.referee_id, {}).get("email", "—")),
            "created_at": r.created_at.isoformat(),
        }
        for r in referrals
    ]

    return ReferralOut(
        referral_code=code,
        referral_link=link,
        level1_count=len(l1),
        level2_count=len(l2),
        converted_count=len(converted),
        referrals=referral_list,
    )


def _mask_email(email: str) -> str:
    """Mostra solo i primi 2 caratteri + dominio per privacy."""
    if "@" not in email:
        return email
    local, domain = email.split("@", 1)
    masked = local[:2] + "***"
    return f"{masked}@{domain}"
