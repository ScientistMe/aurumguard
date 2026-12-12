"""
Ordini in due fasi — confine giuridico BYOK.

1) /prepare : costruisce un preview, lo fa passare dal Risk Engine, salva
   l'ordine in DB con stato 'pending_confirmation' e TTL di 5 minuti.
   NON invia nulla all'exchange.
2) /confirm : SOLO su conferma esplicita dell'utente l'ordine può essere
   inviato. Senza conferma, scade.
3) GET /     : storico ordini dell'utente autenticato (paginato).

Questo design tiene l'utente al centro della decisione: il software prepara
e valida, ma è l'utente che esegue.
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters import ExchangeError, get_adapter
from app.api.deps import get_current_user, require_feature
from app.core.database import get_db
from app.core.limiter import limiter
from app.core.security import decrypt_secret
from app.core.tiers import Feature
from app.i18n import get_lang_from_request, t
from app.models.db import ExchangeKey, Order, User
from app.schemas import OrderConfirmRequest, OrderOut, OrderPrepareRequest, OrderPreview
from app.services import risk_engine, order_advisor

logger = logging.getLogger("aurumguard.orders")
router = APIRouter()

PENDING_TTL_MINUTES = 5


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


@router.post("/prepare", response_model=OrderPreview)
@limiter.limit("20/minute")
async def prepare_order(
    request: Request,
    payload: OrderPrepareRequest,
    user: User = Depends(get_current_user),
    _: object = Depends(require_feature(Feature.LIVE_ORDER_PREP)),
    db: AsyncSession = Depends(get_db),
):
    lang = get_lang_from_request(request.headers.get("accept-language"))
    key_row = await db.get(ExchangeKey, payload.exchange_key_id)
    if not key_row or key_row.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, t("errors.key_not_found", lang))

    adapter = get_adapter(
        key_row.exchange,
        decrypt_secret(key_row.encrypted_api_key),
        decrypt_secret(key_row.encrypted_api_secret),
    )

    try:
        quote = await adapter.get_quote(payload.symbol)
    except ExchangeError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Exchange error: {exc}")

    candidate = risk_engine.OrderCandidate(
        symbol=payload.symbol,
        side=payload.side,
        quantity=payload.quantity,
        estimated_price=quote.mid,
        spread_pct=quote.spread_pct,
    )
    decision = risk_engine.evaluate(candidate, lang=lang)

    order = Order(
        id=str(uuid.uuid4()),
        user_id=user.id,
        exchange_key_id=payload.exchange_key_id,
        exchange=key_row.exchange,
        symbol=payload.symbol,
        side=payload.side,
        quantity=payload.quantity,
        order_type=payload.order_type,
        estimated_price=quote.mid,
        risk_status=decision.status,
        risk_reason=decision.reason,
        status="pending_confirmation",
        expires_at=_utcnow() + timedelta(minutes=PENDING_TTL_MINUTES),
    )
    db.add(order)
    await db.commit()

    logger.info(
        "🟢 Ordine preparato %s risk=%s price=%.4f spread=%.3f%%",
        order.id, decision.status, quote.mid, quote.spread_pct,
    )

    return OrderPreview(
        order_id=order.id,
        symbol=order.symbol,
        side=order.side,
        quantity=order.quantity,
        estimated_price=order.estimated_price,
        risk_status=decision.status,
        risk_reason=decision.reason,
        requires_confirmation=True,
    )


@router.post("/confirm")
async def confirm_order(
    payload: OrderConfirmRequest,
    user: User = Depends(get_current_user),
    _: object = Depends(require_feature(Feature.LIVE_ORDER_PREP)),
    db: AsyncSession = Depends(get_db),
):
    order = await db.get(Order, payload.order_id)
    if not order or order.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ordine non trovato")
    if order.status != "pending_confirmation":
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Ordine non confermabile (stato attuale: {order.status})",
        )
    if order.expires_at < _utcnow():
        order.status = "expired"
        await db.commit()
        raise HTTPException(status.HTTP_410_GONE, "Ordine scaduto (TTL superato)")
    if order.risk_status != "approved":
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Ordine rifiutato dal Risk Engine: non confermabile",
        )

    if not payload.confirmed:
        order.status = "canceled"
        await db.commit()
        logger.info("🔴 Ordine %s annullato dall'utente", order.id)
        return {"status": "canceled"}

    key_row = await db.get(ExchangeKey, order.exchange_key_id)
    if not key_row or key_row.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Chiave exchange non trovata")

    adapter = get_adapter(
        key_row.exchange,
        decrypt_secret(key_row.encrypted_api_key),
        decrypt_secret(key_row.encrypted_api_secret),
    )

    try:
        placed = await adapter.place_order(
            order.symbol,
            order.side,
            order.quantity,
            order.order_type,
        )
    except ExchangeError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Errore invio ordine exchange: {exc}")

    order.status = "submitted"
    order.exchange_order_id = placed.exchange_order_id
    order.exchange_status = placed.status
    order.executed_qty = placed.executed_qty
    await db.commit()

    logger.info(
        "🟢 Ordine %s inviato: exchange_id=%s status=%s",
        order.id, placed.exchange_order_id, placed.status,
    )

    return {
        "status": "submitted",
        "order_id": order.id,
        "exchange_order_id": placed.exchange_order_id,
        "exchange_status": placed.status,
        "executed_qty": placed.executed_qty,
    }


@router.get("/advice")
@limiter.limit("10/minute")
async def get_order_advice(
    request: Request,
    user: User = Depends(get_current_user),
    _: object = Depends(require_feature(Feature.TRADE_SUGGESTIONS)),
    db: AsyncSession = Depends(get_db),
):
    """
    Analisi AI su tutti gli ordini submitted dell'utente.
    Restituisce P&L attuale + raccomandazione per ogni posizione aperta.
    """
    result = await db.execute(
        select(Order)
        .where(Order.user_id == user.id, Order.status == "submitted")
        .order_by(Order.created_at.desc())
        .limit(50)
    )
    submitted = list(result.scalars().all())

    advice_list = await order_advisor.advise_orders(submitted)

    return {
        "disclaimer": (
            "L'analisi è basata su dati di mercato pubblici (CoinGecko) e indicatori quantitativi. "
            "Non costituisce consulenza finanziaria. Tutte le decisioni operative sono esclusivamente "
            "responsabilità dell'utente."
        ),
        "count": len(advice_list),
        "advice": [
            {
                "order_id": a.order_id,
                "symbol": a.symbol,
                "side": a.side,
                "action": a.action,
                "confidence": a.confidence,
                "urgency": a.urgency,
                "rationale": a.rationale,
                "entry_price": a.entry_price,
                "current_price": a.current_price,
                "pnl_pct": a.pnl_pct,
                "pnl_usd": a.pnl_usd,
            }
            for a in advice_list
        ],
    }


@router.get("/", response_model=List[OrderOut])
async def list_orders(
    limit: int = Query(default=20, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Storico ordini dell'utente, dal più recente."""
    result = await db.execute(
        select(Order)
        .where(Order.user_id == user.id)
        .order_by(Order.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return result.scalars().all()
