"""Notifiche in-app — solo INSERT, mai update (eccetto is_read)."""
from __future__ import annotations

import uuid
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.db import Notification


async def create(
    db: AsyncSession,
    *,
    user_id: str,
    type: str,
    title: str,
    body: str = "",
    action_url: Optional[str] = None,
) -> Notification:
    n = Notification(
        id=str(uuid.uuid4()),
        user_id=user_id,
        type=type,
        title=title,
        body=body,
        action_url=action_url,
    )
    db.add(n)
    await db.commit()
    return n


async def get_for_user(
    db: AsyncSession, user_id: str, *, unread_only: bool = False, limit: int = 50
) -> list[Notification]:
    q = select(Notification).where(Notification.user_id == user_id)
    if unread_only:
        q = q.where(Notification.is_read == False)  # noqa: E712
    q = q.order_by(Notification.created_at.desc()).limit(limit)
    return (await db.execute(q)).scalars().all()


async def unread_count(db: AsyncSession, user_id: str) -> int:
    result = await get_for_user(db, user_id, unread_only=True, limit=200)
    return len(result)


async def mark_read(db: AsyncSession, notification_id: str, user_id: str) -> bool:
    n = await db.scalar(
        select(Notification).where(
            Notification.id == notification_id, Notification.user_id == user_id
        )
    )
    if n:
        n.is_read = True
        await db.commit()
        return True
    return False


async def mark_all_read(db: AsyncSession, user_id: str) -> None:
    notifications = (
        await db.execute(
            select(Notification).where(
                Notification.user_id == user_id, Notification.is_read == False  # noqa: E712
            )
        )
    ).scalars().all()
    for n in notifications:
        n.is_read = True
    if notifications:
        await db.commit()
