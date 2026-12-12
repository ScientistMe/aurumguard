"""
Goal Planner — CRUD obiettivi finanziari dell'utente.

Disponibile dal tier FREE. Ogni goal traccia un target monetario con
progresso percentuale calcolato automaticamente.
"""
from __future__ import annotations

import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.db import Goal, User
from app.schemas import GoalCreate, GoalOut, GoalUpdate

logger = logging.getLogger("aurumguard.goals")
router = APIRouter()


def _to_out(goal: Goal) -> GoalOut:
    return GoalOut.from_orm_with_progress(goal)


@router.post("", response_model=GoalOut, status_code=201)
async def create_goal(
    payload: GoalCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    goal = Goal(
        id=str(uuid.uuid4()),
        user_id=user.id,
        name=payload.name,
        description=payload.description,
        target_amount=payload.target_amount,
        current_amount=payload.current_amount,
        currency=payload.currency.lower(),
        target_date=payload.target_date,
    )
    db.add(goal)
    await db.commit()
    await db.refresh(goal)
    logger.info("Goal '%s' creato per utente %s", goal.name, user.id)
    return _to_out(goal)


@router.get("", response_model=list[GoalOut])
async def list_goals(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = await db.scalars(
        select(Goal)
        .where(Goal.user_id == user.id)
        .order_by(Goal.created_at.desc())
    )
    return [_to_out(g) for g in rows]


@router.get("/{goal_id}", response_model=GoalOut)
async def get_goal(
    goal_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    goal = await db.get(Goal, goal_id)
    if not goal or goal.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Goal non trovato")
    return _to_out(goal)


@router.patch("/{goal_id}", response_model=GoalOut)
async def update_goal(
    goal_id: str,
    payload: GoalUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    goal = await db.get(Goal, goal_id)
    if not goal or goal.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Goal non trovato")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(goal, field, value)

    # Se current_amount >= target_amount, marca automaticamente completato
    if goal.current_amount >= goal.target_amount:
        goal.is_completed = True

    await db.commit()
    await db.refresh(goal)
    return _to_out(goal)


@router.delete("/{goal_id}", status_code=204)
async def delete_goal(
    goal_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    goal = await db.get(Goal, goal_id)
    if not goal or goal.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Goal non trovato")
    await db.delete(goal)
    await db.commit()
    logger.info("Goal %s eliminato", goal_id)
