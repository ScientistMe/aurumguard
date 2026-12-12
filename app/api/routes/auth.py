"""Registrazione e login."""
import secrets
import string
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.limiter import limiter
from app.core.security import create_access_token, hash_password, verify_password
from app.core.tiers import Tier
from app.models.db import Referral, Subscription, User
from app.schemas import Token, UserCreate, UserOut

router = APIRouter()

_CODE_CHARS = string.ascii_uppercase + string.digits


def _gen_referral_code() -> str:
    return "".join(secrets.choice(_CODE_CHARS) for _ in range(8))


async def _unique_referral_code(db: AsyncSession) -> str:
    for _ in range(10):
        code = _gen_referral_code()
        existing = await db.scalar(select(User).where(User.referral_code == code))
        if not existing:
            return code
    raise RuntimeError("Impossibile generare un codice referral univoco")


@router.post("/register", response_model=UserOut, status_code=201)
@limiter.limit("10/hour")
async def register(request: Request, payload: UserCreate, db: AsyncSession = Depends(get_db)):
    existing = await db.scalar(select(User).where(User.email == payload.email))
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email già registrata")

    # Valida il codice referral se fornito
    referrer: User | None = None
    if payload.referral_code:
        referrer = await db.scalar(select(User).where(User.referral_code == payload.referral_code))
        if not referrer:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Codice referral non valido")

    referral_code = await _unique_referral_code(db)

    user = User(
        id=str(uuid.uuid4()),
        email=payload.email,
        hashed_password=hash_password(payload.password),
        risk_profile=payload.risk_profile,
        referral_code=referral_code,
        referred_by_code=payload.referral_code,
    )
    db.add(user)
    db.add(Subscription(id=str(uuid.uuid4()), user_id=user.id, tier=Tier.FREE, status="active"))

    # Crea referral di livello 1 (chi ha invitato direttamente)
    if referrer:
        db.add(Referral(
            id=str(uuid.uuid4()),
            referrer_id=referrer.id,
            referee_id=user.id,
            level=1,
            status="signed_up",
        ))
        # Crea referral di livello 2 se il referrer era a sua volta stato invitato
        if referrer.referred_by_code:
            l2_referrer = await db.scalar(
                select(User).where(User.referral_code == referrer.referred_by_code)
            )
            if l2_referrer:
                db.add(Referral(
                    id=str(uuid.uuid4()),
                    referrer_id=l2_referrer.id,
                    referee_id=user.id,
                    level=2,
                    status="signed_up",
                ))

    await db.commit()
    await db.refresh(user)
    return user


@router.post("/login", response_model=Token)
@limiter.limit("20/minute")
async def login(request: Request, form: OAuth2PasswordRequestForm = Depends(), db: AsyncSession = Depends(get_db)):
    user = await db.scalar(select(User).where(User.email == form.username))
    if not user or not verify_password(form.password, user.hashed_password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Credenziali non valide")
    return Token(access_token=create_access_token(user.id))


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)):
    return user
