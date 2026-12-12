"""
Gestione API key exchange (Bring-Your-Own-Keys).

Le chiavi sono cifrate a riposo. L'app NON deve mai richiedere/usare il
permesso di prelievo (withdrawal): solo trading e lettura saldi.
Il numero di chiavi è limitato dal tier.
"""
import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_active_tier, get_current_user
from app.core.database import get_db
from app.core.security import encrypt_secret
from app.core.tiers import Tier, get_limit
from app.models.db import ExchangeKey, User
from app.schemas import ExchangeKeyCreate, ExchangeKeyOut

logger = logging.getLogger("aurumguard.exchange_keys")
router = APIRouter()

@router.post("", response_model=ExchangeKeyOut, status_code=201)
async def add_key(
    payload: ExchangeKeyCreate,
    user: User = Depends(get_current_user),
    tier: Tier = Depends(get_active_tier),
    db: AsyncSession = Depends(get_db),
):

    limit = get_limit(tier, "exchange_keys")
    if limit is not None:
        count = await db.scalar(select(func.count()).select_from(ExchangeKey).where(ExchangeKey.user_id == user.id))
        if count >= limit:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN,
                f"Limite chiavi raggiunto per il tier {tier.value} ({limit}). Esegui l'upgrade.",
            )

    key = ExchangeKey(
        id=str(uuid.uuid4()),
        user_id=user.id,
        exchange=payload.exchange,
        label=payload.label,
        encrypted_api_key=encrypt_secret(payload.api_key),
        encrypted_api_secret=encrypt_secret(payload.api_secret),
    )
    db.add(key)
    await db.commit()
    await db.refresh(key)
    logger.info("🟢 Chiave %s aggiunta per utente %s", payload.exchange, user.id)
    return key


@router.get("", response_model=list[ExchangeKeyOut])
async def list_keys(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = await db.scalars(select(ExchangeKey).where(ExchangeKey.user_id == user.id))
    return list(rows)


@router.delete("/{key_id}", status_code=204)
async def delete_key(key_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    key = await db.get(ExchangeKey, key_id)
    if not key or key.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Chiave non trovata")
    await db.delete(key)
    await db.commit()
    logger.info("🟢 Chiave %s rimossa", key_id)
