"""
Libro mastro immutabile con catena SHA-256.

Ogni voce include l'hash SHA-256 della voce precedente, formando una catena
crittografica che rende rilevabile qualsiasi manomissione retroattiva.
Non modificare mai le righe di ledger_entries — solo INSERT.
"""
from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.db import LedgerEntry

_GENESIS_HASH = "0" * 64


def _compute_hash(data: str, previous_hash: str) -> str:
    content = f"{previous_hash}|{data}"
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def _entry_data_str(
    account_type: str,
    debit_usd: float,
    credit_usd: float,
    currency: str,
    description: str,
    user_id: Optional[str],
    payment_id: Optional[str],
    provider: str,
    provider_reference: str,
    entry_date: datetime,
) -> str:
    return json.dumps(
        {
            "account_type": account_type,
            "credit_usd": round(credit_usd, 6),
            "currency": currency,
            "debit_usd": round(debit_usd, 6),
            "description": description,
            "entry_date": entry_date.isoformat(),
            "payment_id": payment_id,
            "provider": provider,
            "provider_reference": provider_reference,
            "user_id": user_id,
        },
        sort_keys=True,
    )


async def add_entry(
    db: AsyncSession,
    *,
    account_type: str,
    debit_usd: float = 0.0,
    credit_usd: float = 0.0,
    currency: str = "usd",
    description: str,
    user_id: Optional[str] = None,
    payment_id: Optional[str] = None,
    provider: str = "",
    provider_reference: str = "",
    entry_date: Optional[datetime] = None,
) -> LedgerEntry:
    """Inserisce una voce immutabile nel libro mastro."""
    last = await db.scalar(
        select(LedgerEntry).order_by(LedgerEntry.entry_number.desc()).limit(1)
    )
    previous_hash = last.entry_hash if last else _GENESIS_HASH
    next_number = (last.entry_number + 1) if last else 1

    now = entry_date or datetime.now(timezone.utc)
    data_str = _entry_data_str(
        account_type, debit_usd, credit_usd, currency, description,
        user_id, payment_id, provider, provider_reference, now,
    )
    entry_hash = _compute_hash(data_str, previous_hash)

    entry = LedgerEntry(
        id=str(uuid.uuid4()),
        entry_number=next_number,
        entry_date=now,
        account_type=account_type,
        debit_usd=debit_usd,
        credit_usd=credit_usd,
        currency=currency,
        description=description,
        user_id=user_id,
        payment_id=payment_id,
        provider=provider,
        provider_reference=provider_reference,
        previous_hash=previous_hash,
        entry_hash=entry_hash,
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return entry


async def verify_chain(db: AsyncSession) -> dict:
    """Verifica l'integrità della catena degli hash. Ritorna violations se trova manomissioni."""
    entries = (
        await db.execute(select(LedgerEntry).order_by(LedgerEntry.entry_number.asc()))
    ).scalars().all()

    violations: list[dict] = []
    previous_hash = _GENESIS_HASH

    for entry in entries:
        if entry.previous_hash != previous_hash:
            violations.append(
                {"entry_number": entry.entry_number, "id": entry.id, "reason": "chain_break"}
            )

        data_str = _entry_data_str(
            entry.account_type, entry.debit_usd, entry.credit_usd, entry.currency,
            entry.description, entry.user_id, entry.payment_id, entry.provider,
            entry.provider_reference, entry.entry_date,
        )
        expected_hash = _compute_hash(data_str, previous_hash)
        if entry.entry_hash != expected_hash:
            violations.append(
                {"entry_number": entry.entry_number, "id": entry.id, "reason": "hash_mismatch"}
            )

        previous_hash = entry.entry_hash

    total = (await db.scalar(func.count(LedgerEntry.id))) or 0
    return {
        "total_entries": total,
        "violations": violations,
        "is_valid": len(violations) == 0,
    }
