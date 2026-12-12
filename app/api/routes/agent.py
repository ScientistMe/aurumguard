"""
Agent Routes — gestione policy agentiche e trigger manuale.

GET    /api/agent/policies          — lista policy dell'utente
POST   /api/agent/policies          — crea policy
GET    /api/agent/policies/{id}     — dettaglio
PATCH  /api/agent/policies/{id}     — aggiorna
DELETE /api/agent/policies/{id}     — elimina
POST   /api/agent/policies/{id}/run — trigger manuale
GET    /api/agent/policies/{id}/runs — storico esecuzioni
"""
from __future__ import annotations

import json
import uuid
import logging
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_active_tier, get_current_user, require_feature
from app.core.database import get_db
from app.core.tiers import Feature, Tier
from app.i18n import get_lang_from_request, t
from app.models.db import AgentPolicy, AgentRun, User
from app.schemas import AgentPolicyCreate, AgentPolicyOut, AgentPolicyUpdate, AgentRunOut
from app.services import agent_executor

logger = logging.getLogger("aurumguard.routes.agent")
router = APIRouter()

_MAX_POLICIES = 10  # limite globale per utente


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _policy_out(p: AgentPolicy) -> AgentPolicyOut:
    return AgentPolicyOut.from_orm_with_symbols(p)


async def _get_own_policy(policy_id: str, user: User, db: AsyncSession) -> AgentPolicy:
    policy = await db.get(AgentPolicy, policy_id)
    if not policy or policy.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Policy not found")
    return policy


# ─── List ──────────────────────────────────────────────────────────────────────

@router.get("/policies", response_model=list[AgentPolicyOut])
async def list_policies(
    user: User = Depends(get_current_user),
    _tier: Tier = Depends(require_feature(Feature.AGENTIC_DRY_RUN)),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AgentPolicy).where(AgentPolicy.user_id == user.id).order_by(AgentPolicy.created_at.desc())
    )
    return [_policy_out(p) for p in result.scalars()]


# ─── Create ───────────────────────────────────────────────────────────────────

@router.post("/policies", response_model=AgentPolicyOut, status_code=201)
async def create_policy(
    payload: AgentPolicyCreate,
    user: User = Depends(get_current_user),
    tier: Tier = Depends(get_active_tier),
    accept_language: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    lang = get_lang_from_request(accept_language)

    # Verifica feature tier
    if not _check_feature(tier, payload.mode, lang):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            t("errors.tier_gate", lang, tier="PREMIUM"),
        )

    # Limite policy per utente
    existing = await db.execute(select(AgentPolicy).where(AgentPolicy.user_id == user.id))
    policy_count = len(existing.scalars().all())
    if policy_count >= _MAX_POLICIES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Maximum {_MAX_POLICIES} policies allowed")

    policy = AgentPolicy(
        id=str(uuid.uuid4()),
        user_id=user.id,
        name=payload.name,
        symbols_json=json.dumps([s.upper() for s in payload.symbols]),
        side=payload.side,
        max_per_trade_usd=payload.max_per_trade_usd,
        max_daily_trades=payload.max_daily_trades,
        max_daily_loss_pct=payload.max_daily_loss_pct,
        mode=payload.mode,
        trigger_type=payload.trigger_type,
        exchange_key_id=payload.exchange_key_id,
    )
    db.add(policy)
    await db.commit()
    await db.refresh(policy)
    return _policy_out(policy)


# ─── Get ───────────────────────────────────────────────────────────────────────

@router.get("/policies/{policy_id}", response_model=AgentPolicyOut)
async def get_policy(
    policy_id: str,
    user: User = Depends(get_current_user),
    _tier: Tier = Depends(require_feature(Feature.AGENTIC_DRY_RUN)),
    db: AsyncSession = Depends(get_db),
):
    policy = await _get_own_policy(policy_id, user, db)
    return _policy_out(policy)


# ─── Update ───────────────────────────────────────────────────────────────────

@router.patch("/policies/{policy_id}", response_model=AgentPolicyOut)
async def update_policy(
    policy_id: str,
    payload: AgentPolicyUpdate,
    user: User = Depends(get_current_user),
    tier: Tier = Depends(get_active_tier),
    accept_language: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    lang = get_lang_from_request(accept_language)
    policy = await _get_own_policy(policy_id, user, db)

    if payload.name is not None:
        policy.name = payload.name
    if payload.symbols is not None:
        policy.symbols_json = json.dumps([s.upper() for s in payload.symbols])
    if payload.side is not None:
        policy.side = payload.side
    if payload.max_per_trade_usd is not None:
        policy.max_per_trade_usd = payload.max_per_trade_usd
    if payload.max_daily_trades is not None:
        policy.max_daily_trades = payload.max_daily_trades
    if payload.max_daily_loss_pct is not None:
        policy.max_daily_loss_pct = payload.max_daily_loss_pct
    if payload.is_active is not None:
        policy.is_active = payload.is_active
    if payload.mode is not None:
        if not _check_feature(tier, payload.mode, lang):
            raise HTTPException(
                status.HTTP_403_FORBIDDEN,
                t("errors.tier_gate", lang, tier="PREMIUM"),
            )
        policy.mode = payload.mode
    if payload.trigger_type is not None:
        policy.trigger_type = payload.trigger_type
    if payload.exchange_key_id is not None:
        policy.exchange_key_id = payload.exchange_key_id

    await db.commit()
    await db.refresh(policy)
    return _policy_out(policy)


# ─── Delete ───────────────────────────────────────────────────────────────────

@router.delete("/policies/{policy_id}", status_code=204)
async def delete_policy(
    policy_id: str,
    user: User = Depends(get_current_user),
    _tier: Tier = Depends(require_feature(Feature.AGENTIC_DRY_RUN)),
    db: AsyncSession = Depends(get_db),
):
    policy = await _get_own_policy(policy_id, user, db)
    await db.delete(policy)
    await db.commit()


# ─── Manual Run ───────────────────────────────────────────────────────────────

@router.post("/policies/{policy_id}/run", response_model=AgentRunOut)
async def trigger_run(
    policy_id: str,
    user: User = Depends(get_current_user),
    tier: Tier = Depends(get_active_tier),
    accept_language: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    lang = get_lang_from_request(accept_language)
    policy = await _get_own_policy(policy_id, user, db)

    if not _check_feature(tier, policy.mode, lang):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            t("errors.tier_gate", lang, tier="PREMIUM"),
        )

    run = await agent_executor.run_policy(policy, db, lang)
    return AgentRunOut.from_orm_with_log(run)


# ─── Run History ──────────────────────────────────────────────────────────────

@router.get("/policies/{policy_id}/runs", response_model=list[AgentRunOut])
async def list_runs(
    policy_id: str,
    user: User = Depends(get_current_user),
    _tier: Tier = Depends(require_feature(Feature.AGENTIC_DRY_RUN)),
    db: AsyncSession = Depends(get_db),
):
    # Verifica ownership
    await _get_own_policy(policy_id, user, db)

    result = await db.execute(
        select(AgentRun)
        .where(AgentRun.policy_id == policy_id)
        .order_by(AgentRun.started_at.desc())
        .limit(50)
    )
    return [AgentRunOut.from_orm_with_log(r) for r in result.scalars()]


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _check_feature(tier: Tier, mode: str, lang: str) -> bool:
    from app.core.tiers import has_feature
    if mode == "live":
        return has_feature(tier, Feature.AGENTIC_LIVE)
    return has_feature(tier, Feature.AGENTIC_DRY_RUN)
