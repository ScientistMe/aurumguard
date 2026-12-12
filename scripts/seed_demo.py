"""Crea (o ripristina) gli account demo usati per screenshot e video.

Idempotente: se l'utente esiste, ne reimposta password, tier e risk profile.

    python scripts/seed_demo.py
"""
import asyncio
import secrets
import string
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.core.tiers import Tier
from app.models.db import Subscription, User

PASSWORD = "password123"

# Solo account @test.com: mai toccare account reali (admin@aurumguard.com,
# demo@aurumguard.com o utenti veri) — questo script gira in produzione.
DEMO_USERS = [
    ("free@test.com", Tier.FREE, "conservative", False),
    ("pro@test.com", Tier.PRO, "moderate", False),
    ("premium@test.com", Tier.PREMIUM, "aggressive", False),
]

_CODE_CHARS = string.ascii_uppercase + string.digits


async def _unique_referral_code(db) -> str:
    for _ in range(20):
        code = "".join(secrets.choice(_CODE_CHARS) for _ in range(8))
        if not await db.scalar(select(User).where(User.referral_code == code)):
            return code
    raise RuntimeError("Impossibile generare un codice referral univoco")


async def main() -> None:
    for email, *_ in DEMO_USERS:
        if not email.endswith("@test.com"):
            raise SystemExit(f"Rifiuto di seedare un account non-demo: {email}")

    async with SessionLocal() as db:
        for email, tier, risk_profile, is_admin in DEMO_USERS:
            user = await db.scalar(select(User).where(User.email == email))
            if user is None:
                user = User(
                    id=str(uuid.uuid4()),
                    email=email,
                    hashed_password=hash_password(PASSWORD),
                    risk_profile=risk_profile,
                    is_admin=is_admin,
                    referral_code=await _unique_referral_code(db),
                )
                db.add(user)
                action = "creato"
            else:
                user.hashed_password = hash_password(PASSWORD)
                user.risk_profile = risk_profile
                user.is_admin = is_admin
                user.is_active = True
                action = "aggiornato"

            sub = await db.scalar(select(Subscription).where(Subscription.user_id == user.id))
            if sub is None:
                db.add(Subscription(
                    id=str(uuid.uuid4()), user_id=user.id, tier=tier, status="active",
                ))
            else:
                sub.tier = tier
                sub.status = "active"

            print(f"  {action}: {email} → {tier.value}")

        await db.commit()
    print("Seed demo completato.")


if __name__ == "__main__":
    asyncio.run(main())
