"""
Servizio demo — crea e mantiene l'account demo con dati realistici precaricati.

L'account demo (demo@aurumguard.com) viene ricreato automaticamente all'avvio
se non esiste. Ha piano Premium e dati di esempio: ordini, obiettivi, segnali.
"""
from __future__ import annotations

import uuid
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.core.tiers import Tier
from app.models.db import (
    ExchangeKey, Goal, Order, Referral, Subscription,
    SubscriptionEvent, User, WatchlistItem, PriceAlert,
)
from app.core.security import encrypt_secret
from app.services.portfolio_service import (
    PortfolioAsset, PortfolioSummary, ExchangeHolding,
)

logger = logging.getLogger("aurumguard.demo")

DEMO_EMAIL    = "demo@aurumguard.com"
DEMO_PASSWORD = "Demo1234!"  # not sensitive — demo account only

# ── Demo portfolio (static, realistic mock — no real exchange calls) ──────────
_DEMO_PRICES = {
    "BTC": 64_200.0, "ETH": 3_420.0, "SOL": 185.0,
    "BNB": 412.0,    "USDT": 1.0,    "LINK": 14.50,
}

def _pa(asset: str, qty: float, exchanges: list[str]) -> PortfolioAsset:
    price = _DEMO_PRICES.get(asset, 0.0)
    usd = round(qty * price, 2)
    return PortfolioAsset(asset=asset, quantity=qty, usd_value=usd,
                          usd_price=price, allocation_pct=0.0, exchanges=exchanges)

_raw_assets = [
    _pa("BTC",  0.643, ["binance", "kraken"]),
    _pa("ETH",  5.2,   ["binance"]),
    _pa("SOL",  48.0,  ["kraken"]),
    _pa("BNB",  12.5,  ["binance"]),
    _pa("LINK", 210.0, ["coinbase"]),
    _pa("USDT", 3_250.0, ["binance", "coinbase"]),
]
_total_usd = sum(a.usd_value for a in _raw_assets)
for _a in _raw_assets:
    _a.allocation_pct = round(_a.usd_value / _total_usd * 100, 2) if _total_usd else 0.0

DEMO_PORTFOLIO = PortfolioSummary(
    total_usd=round(_total_usd, 2),
    assets=sorted(_raw_assets, key=lambda x: x.usd_value, reverse=True),
    by_exchange=[
        ExchangeHolding(
            exchange="binance", status="ok", error=None,
            total_usd=round(sum(a.usd_value for a in _raw_assets if "binance" in a.exchanges), 2),
            assets=[a for a in _raw_assets if "binance" in a.exchanges],
        ),
        ExchangeHolding(
            exchange="kraken", status="ok", error=None,
            total_usd=round(sum(a.usd_value for a in _raw_assets if "kraken" in a.exchanges), 2),
            assets=[a for a in _raw_assets if "kraken" in a.exchanges],
        ),
        ExchangeHolding(
            exchange="coinbase", status="ok", error=None,
            total_usd=round(sum(a.usd_value for a in _raw_assets if "coinbase" in a.exchanges), 2),
            assets=[a for a in _raw_assets if "coinbase" in a.exchanges],
        ),
    ],
    prices_usd=_DEMO_PRICES,
)


async def ensure_demo_account(db: AsyncSession) -> User:
    """Crea l'account demo se non esiste, poi aggiorna i dati di esempio."""
    user = await db.scalar(select(User).where(User.email == DEMO_EMAIL))
    if not user:
        user = User(
            id=str(uuid.uuid4()),
            email=DEMO_EMAIL,
            hashed_password=hash_password(DEMO_PASSWORD),
            is_active=True,
            is_admin=False,
            risk_profile="moderate",
            referral_code="DEMO0000",
        )
        db.add(user)
        await db.flush()
        logger.info("🟢 Account demo creato: %s", DEMO_EMAIL)
    else:
        logger.info("🟢 Account demo già esistente: %s", DEMO_EMAIL)

    await _ensure_subscription(db, user)
    await _ensure_exchange_keys(db, user)
    await _ensure_goals(db, user)
    await _ensure_orders(db, user)
    await _ensure_subscription_events(db, user)
    await _ensure_watchlist(db, user)
    await db.commit()
    return user


async def _ensure_subscription(db: AsyncSession, user: User) -> None:
    sub = await db.scalar(select(Subscription).where(Subscription.user_id == user.id))
    if not sub:
        sub = Subscription(
            id=str(uuid.uuid4()),
            user_id=user.id,
            tier=Tier.PREMIUM,
            status="active",
            current_period_end=datetime.now(timezone.utc) + timedelta(days=30),
        )
        db.add(sub)
    else:
        sub.tier = Tier.PREMIUM
        sub.status = "active"


async def _ensure_exchange_keys(db: AsyncSession, user: User) -> None:
    existing = (await db.execute(
        select(ExchangeKey).where(ExchangeKey.user_id == user.id)
    )).scalars().all()
    if existing:
        return

    # Chiavi demo cifrate (valori fake, non funzionali)
    fake_key = encrypt_secret("DEMO_KEY_PLACEHOLDER_NOT_REAL_12345")
    fake_secret = encrypt_secret("DEMO_SECRET_PLACEHOLDER_NOT_REAL_12345")

    for exchange, label in [("binance", "Binance Main"), ("kraken", "Kraken Spot"), ("coinbase", "Coinbase Pro")]:
        db.add(ExchangeKey(
            id=str(uuid.uuid4()),
            user_id=user.id,
            exchange=exchange,
            label=label,
            encrypted_api_key=fake_key,
            encrypted_api_secret=fake_secret,
        ))


async def _ensure_goals(db: AsyncSession, user: User) -> None:
    existing = (await db.execute(
        select(Goal).where(Goal.user_id == user.id)
    )).scalars().all()
    if existing:
        return

    now = datetime.now(timezone.utc)
    goals_data = [
        {
            "name": "Accumula 1 BTC",
            "description": "Obiettivo di lungo periodo: raggiungere 1 BTC in portafoglio",
            "target_amount": 65000.0,
            "current_amount": 41230.0,
            "currency": "usd",
            "target_date": now + timedelta(days=365),
        },
        {
            "name": "ETH per DeFi",
            "description": "Riserva di ETH per interagire con protocolli DeFi",
            "target_amount": 10000.0,
            "current_amount": 7850.0,
            "currency": "usd",
            "target_date": now + timedelta(days=180),
        },
        {
            "name": "Portafoglio diversificato $50K",
            "description": "Diversificare su BTC, ETH, SOL e stablecoin",
            "target_amount": 50000.0,
            "current_amount": 32100.0,
            "currency": "usd",
            "target_date": now + timedelta(days=540),
        },
    ]
    for g in goals_data:
        db.add(Goal(id=str(uuid.uuid4()), user_id=user.id, **g))


async def _ensure_orders(db: AsyncSession, user: User) -> None:
    existing = (await db.execute(
        select(Order).where(Order.user_id == user.id)
    )).scalars().all()
    if existing:
        return

    now = datetime.now(timezone.utc)
    demo_key_id = str(uuid.uuid4())  # fake exchange key ref

    orders_data = [
        {
            "symbol": "BTCUSDT", "side": "buy", "quantity": 0.05,
            "estimated_price": 64200.0, "risk_status": "approved",
            "risk_reason": "Edge positivo, spread nella norma",
            "status": "submitted", "exchange": "binance",
            "executed_qty": 0.05, "exchange_status": "FILLED",
            "created_at": now - timedelta(hours=2),
        },
        {
            "symbol": "ETHUSDT", "side": "buy", "quantity": 1.5,
            "estimated_price": 3420.0, "risk_status": "approved",
            "risk_reason": "Edge positivo, volatilità bassa",
            "status": "submitted", "exchange": "binance",
            "executed_qty": 1.5, "exchange_status": "FILLED",
            "created_at": now - timedelta(days=1),
        },
        {
            "symbol": "SOLUSDT", "side": "sell", "quantity": 10.0,
            "estimated_price": 185.0, "risk_status": "approved",
            "risk_reason": "Segnale di uscita whale intelligence",
            "status": "submitted", "exchange": "kraken",
            "executed_qty": 10.0, "exchange_status": "FILLED",
            "created_at": now - timedelta(days=3),
        },
        {
            "symbol": "BNBUSDT", "side": "buy", "quantity": 5.0,
            "estimated_price": 412.0, "risk_status": "rejected",
            "risk_reason": "Spread troppo alto (1.8%) — supera limite 1%",
            "status": "canceled", "exchange": "binance",
            "executed_qty": None, "exchange_status": None,
            "created_at": now - timedelta(days=4),
        },
        {
            "symbol": "BTCUSDT", "side": "buy", "quantity": 0.02,
            "estimated_price": 63100.0, "risk_status": "approved",
            "risk_reason": "Segnale forte CryptoDiscovery",
            "status": "submitted", "exchange": "binance",
            "executed_qty": 0.02, "exchange_status": "FILLED",
            "created_at": now - timedelta(days=7),
        },
    ]
    for o in orders_data:
        db.add(Order(
            id=str(uuid.uuid4()),
            user_id=user.id,
            exchange_key_id=demo_key_id,
            order_type="market",
            expires_at=now + timedelta(minutes=5),
            updated_at=o["created_at"],
            **o,
        ))


async def _ensure_watchlist(db: AsyncSession, user: User) -> None:
    existing = (await db.execute(
        select(WatchlistItem).where(WatchlistItem.user_id == user.id)
    )).scalars().all()
    if existing:
        return

    now = datetime.now(timezone.utc)
    watchlist_data = [
        ("BTC",  "Bitcoin",         64_200.0, [("above", 70_000.0, "Target ATH"), ("below", 58_000.0, "Stop loss")]),
        ("ETH",  "Ethereum",        3_420.0,  [("above", 4_000.0,  "Resistenza chiave")]),
        ("SOL",  "Solana",          185.0,    [("below", 150.0,    "Supporto forte")]),
        ("LINK", "Chainlink",       14.50,    [("above", 20.0,     "Breakout target")]),
        ("DOGE", "Dogecoin",        0.18,     []),
    ]
    for symbol, nickname, _price, alerts in watchlist_data:
        item_id = str(uuid.uuid4())
        db.add(WatchlistItem(
            id=item_id,
            user_id=user.id,
            symbol=symbol,
            nickname=nickname,
            added_at=now - timedelta(days=len(watchlist_data)),
        ))
        for condition, target, note in alerts:
            db.add(PriceAlert(
                id=str(uuid.uuid4()),
                user_id=user.id,
                watchlist_item_id=item_id,
                symbol=symbol,
                condition=condition,
                target_price=target,
                note=note,
                created_at=now - timedelta(days=len(watchlist_data)),
            ))


async def _ensure_subscription_events(db: AsyncSession, user: User) -> None:
    existing = (await db.execute(
        select(SubscriptionEvent).where(SubscriptionEvent.user_id == user.id)
    )).scalars().all()
    if existing:
        return

    now = datetime.now(timezone.utc)
    events_data = [
        {"event_type": "new_subscription", "from_tier": None,  "to_tier": "pro",     "amount": 29.0,  "months_ago": 6},
        {"event_type": "upgrade",          "from_tier": "pro", "to_tier": "premium", "amount": 99.0,  "months_ago": 4},
        {"event_type": "renewal",          "from_tier": None,  "to_tier": "premium", "amount": 99.0,  "months_ago": 3},
        {"event_type": "renewal",          "from_tier": None,  "to_tier": "premium", "amount": 99.0,  "months_ago": 2},
        {"event_type": "renewal",          "from_tier": None,  "to_tier": "premium", "amount": 99.0,  "months_ago": 1},
    ]
    for e in events_data:
        months = e.pop("months_ago")
        db.add(SubscriptionEvent(
            id=str(uuid.uuid4()),
            user_id=user.id,
            currency="usd",
            created_at=now - timedelta(days=months * 30),
            **e,
        ))
