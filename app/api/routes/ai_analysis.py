"""
AI Analysis Routes — chiavi LLM BYOK e analisi di mercato assistita dall'IA.

GET    /api/ai-analysis/keys          — chiavi LLM configurate
POST   /api/ai-analysis/keys          — aggiunge chiave LLM
DELETE /api/ai-analysis/keys/{id}     — elimina chiave LLM
POST   /api/ai-analysis/analyze       — esegue analisi di mercato
"""
from __future__ import annotations

import logging
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_feature
from app.core.database import get_db
from app.core.security import encrypt_secret
from app.core.tiers import Feature, Tier
from app.i18n import get_lang_from_request
from app.models.db import User, UserLLMKey
from app.schemas import AIAnalysisOut, AIAnalysisRequest, UserLLMKeyCreate, UserLLMKeyOut
from app.services import ai_analyst

logger = logging.getLogger("aurumguard.routes.ai_analysis")
router = APIRouter()


# ─── LLM Keys ──────────────────────────────────────────────────────────────────

@router.get("/keys", response_model=list[UserLLMKeyOut])
async def list_llm_keys(
    user: User = Depends(get_current_user),
    _tier: Tier = Depends(require_feature(Feature.AI_ANALYSIS)),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(UserLLMKey).where(UserLLMKey.user_id == user.id).order_by(UserLLMKey.created_at.desc())
    )
    return result.scalars().all()


@router.post("/keys", response_model=UserLLMKeyOut, status_code=201)
async def add_llm_key(
    payload: UserLLMKeyCreate,
    user: User = Depends(get_current_user),
    _tier: Tier = Depends(require_feature(Feature.AI_ANALYSIS)),
    db: AsyncSession = Depends(get_db),
):
    # Un solo provider per tipo per utente (upsert)
    existing = await db.scalar(
        select(UserLLMKey).where(
            UserLLMKey.user_id == user.id,
            UserLLMKey.provider == payload.provider,
        )
    )
    encrypted = encrypt_secret(payload.api_key)

    if existing:
        existing.encrypted_api_key = encrypted
        existing.label = payload.label
        existing.model_preference = payload.model_preference
        await db.commit()
        await db.refresh(existing)
        return existing

    key = UserLLMKey(
        id=str(uuid.uuid4()),
        user_id=user.id,
        provider=payload.provider,
        label=payload.label,
        encrypted_api_key=encrypted,
        model_preference=payload.model_preference,
    )
    db.add(key)
    await db.commit()
    await db.refresh(key)
    return key


@router.delete("/keys/{key_id}", status_code=204)
async def delete_llm_key(
    key_id: str,
    user: User = Depends(get_current_user),
    _tier: Tier = Depends(require_feature(Feature.AI_ANALYSIS)),
    db: AsyncSession = Depends(get_db),
):
    key = await db.get(UserLLMKey, key_id)
    if not key or key.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "LLM key not found")
    await db.delete(key)
    await db.commit()


# ─── Analysis ──────────────────────────────────────────────────────────────────

@router.post("/analyze", response_model=AIAnalysisOut)
async def analyze_market(
    payload: AIAnalysisRequest,
    user: User = Depends(get_current_user),
    _tier: Tier = Depends(require_feature(Feature.AI_ANALYSIS)),
    accept_language: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    lang = get_lang_from_request(accept_language)
    if payload.lang:
        lang = payload.lang[:2].lower()

    try:
        result = await ai_analyst.analyze(
            user_id=user.id,
            db=db,
            symbols=payload.symbols,
            include_whales=payload.include_whales,
            lang=lang,
        )
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc))
    except RuntimeError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc))

    return AIAnalysisOut(**result)
