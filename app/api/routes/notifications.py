"""Notifiche in-app per l'utente autenticato."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Path
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.db import User
from app.schemas import NotificationOut
from app.services import notification_service

router = APIRouter()


@router.get("", response_model=list[NotificationOut])
async def get_notifications(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await notification_service.get_for_user(db, user.id)


@router.get("/unread-count")
async def get_unread_count(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    count = await notification_service.unread_count(db, user.id)
    return {"count": count}


@router.patch("/read-all")
async def mark_all_read(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await notification_service.mark_all_read(db, user.id)
    return {"ok": True}


@router.patch("/{notification_id}/read")
async def mark_read(
    notification_id: str = Path(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await notification_service.mark_read(db, notification_id, user.id)
    return {"ok": True}
