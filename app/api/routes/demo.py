"""
Demo endpoint — restituisce un JWT valido per l'account demo.

GET /api/demo/token → { access_token, token_type, is_demo: true }

Nessuna autenticazione richiesta. Il token scade dopo 2 ore.
L'account demo ha piano Premium con dati precaricati.
"""
from __future__ import annotations

import logging
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import create_access_token
from app.models.db import User
from app.services.demo_service import DEMO_EMAIL

logger = logging.getLogger("aurumguard.demo")
router = APIRouter()


@router.get("/token")
async def get_demo_token(db: AsyncSession = Depends(get_db)):
    """Restituisce un JWT breve per l'account demo. Nessun login richiesto."""
    user = await db.scalar(select(User).where(User.email == DEMO_EMAIL))
    if not user or not user.is_active:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Account demo non disponibile — riprovare tra qualche istante",
        )

    token = create_access_token(user.id, expires_delta=timedelta(hours=2))
    logger.info("🟢 Demo token generato per sessione anonima")
    return {
        "access_token": token,
        "token_type": "bearer",
        "is_demo": True,
        "expires_in_minutes": 120,
    }
