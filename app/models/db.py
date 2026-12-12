"""Modelli ORM (SQLAlchemy 2.0, async)."""
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import String, DateTime, ForeignKey, Boolean, Float, Integer, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from app.core.tiers import Tier


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    risk_profile: Mapped[str] = mapped_column(String(20), default="conservative")
    stripe_customer_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    referral_code: Mapped[Optional[str]] = mapped_column(String(12), unique=True, nullable=True, index=True)
    referred_by_code: Mapped[Optional[str]] = mapped_column(String(12), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    subscription: Mapped["Subscription"] = relationship(back_populates="user", uselist=False)
    exchange_keys: Mapped[list["ExchangeKey"]] = relationship(back_populates="user")


class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), unique=True)
    tier: Mapped[Tier] = mapped_column(String(20), default=Tier.FREE)
    # 'active' | 'past_due' | 'canceled' | 'incomplete'
    status: Mapped[str] = mapped_column(String(20), default="active")
    stripe_subscription_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    current_period_end: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user: Mapped["User"] = relationship(back_populates="subscription")


class ExchangeKey(Base):
    """API key dell'utente verso un exchange. CIFRATA a riposo. Mai withdrawal."""
    __tablename__ = "exchange_keys"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    exchange: Mapped[str] = mapped_column(String(40))  # binance | kraken | coinbase | alpaca
    label: Mapped[str] = mapped_column(String(80), default="")
    encrypted_api_key: Mapped[str] = mapped_column(String(512))
    encrypted_api_secret: Mapped[str] = mapped_column(String(512))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped["User"] = relationship(back_populates="exchange_keys")


class Order(Base):
    """Ordine a due fasi. Stato: pending_confirmation → submitted | canceled | expired."""
    __tablename__ = "orders"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    exchange_key_id: Mapped[str] = mapped_column(String(36))
    exchange: Mapped[str] = mapped_column(String(40))
    symbol: Mapped[str] = mapped_column(String(20))
    side: Mapped[str] = mapped_column(String(4))       # buy | sell
    quantity: Mapped[float] = mapped_column(Float)
    order_type: Mapped[str] = mapped_column(String(20), default="market")
    estimated_price: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    risk_status: Mapped[str] = mapped_column(String(20))   # approved | rejected
    risk_reason: Mapped[str] = mapped_column(String(255), default="")
    # pending_confirmation | submitted | canceled | expired
    status: Mapped[str] = mapped_column(String(30), default="pending_confirmation")
    exchange_order_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    exchange_status: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    executed_qty: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user: Mapped["User"] = relationship()


class Goal(Base):
    """Obiettivo finanziario dell'utente con tracking del progresso."""
    __tablename__ = "goals"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    target_amount: Mapped[float] = mapped_column(Float)
    current_amount: Mapped[float] = mapped_column(Float, default=0.0)
    currency: Mapped[str] = mapped_column(String(10), default="usd")
    target_date: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user: Mapped["User"] = relationship()


class SubscriptionEvent(Base):
    """Ogni acquisto, rinnovo, upgrade, downgrade o cancellazione di piano."""
    __tablename__ = "subscription_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    # new_subscription | renewal | upgrade | downgrade | cancel | reactivate
    event_type: Mapped[str] = mapped_column(String(30))
    from_tier: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    to_tier: Mapped[str] = mapped_column(String(20))
    amount: Mapped[float] = mapped_column(Float, default=0.0)
    currency: Mapped[str] = mapped_column(String(10), default="usd")
    stripe_payment_intent_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped["User"] = relationship()


class Referral(Base):
    """Traccia i referral a 2 livelli. level=1 diretto, level=2 indiretto."""
    __tablename__ = "referrals"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    referrer_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    referee_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    level: Mapped[int] = mapped_column(Integer)           # 1 | 2
    status: Mapped[str] = mapped_column(String(20), default="signed_up")  # signed_up | converted
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    converted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    referrer: Mapped["User"] = relationship(foreign_keys=[referrer_id])
    referee: Mapped["User"] = relationship(foreign_keys=[referee_id])


class AgentPolicy(Base):
    """Policy di esecuzione autonoma dell'agente entro i parametri definiti dall'utente."""
    __tablename__ = "agent_policies"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    # JSON list of symbols, e.g. '["BTC","ETH"]'
    symbols_json: Mapped[str] = mapped_column(Text, default="[]")
    side: Mapped[str] = mapped_column(String(10), default="both")       # buy | sell | both
    max_per_trade_usd: Mapped[float] = mapped_column(Float, default=100.0)
    max_daily_trades: Mapped[int] = mapped_column(Integer, default=5)
    max_daily_loss_pct: Mapped[float] = mapped_column(Float, default=2.0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    mode: Mapped[str] = mapped_column(String(10), default="dry_run")    # dry_run | live
    trigger_type: Mapped[str] = mapped_column(String(20), default="manual")  # manual | hourly | daily
    exchange_key_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user: Mapped["User"] = relationship()
    runs: Mapped[list["AgentRun"]] = relationship(back_populates="policy")


class AgentRun(Base):
    """Log di ogni esecuzione di una AgentPolicy."""
    __tablename__ = "agent_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    policy_id: Mapped[str] = mapped_column(ForeignKey("agent_policies.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    mode: Mapped[str] = mapped_column(String(10))
    trades_attempted: Mapped[int] = mapped_column(Integer, default=0)
    trades_executed: Mapped[int] = mapped_column(Integer, default=0)
    total_pnl_usd: Mapped[float] = mapped_column(Float, default=0.0)
    # running | completed | failed
    status: Mapped[str] = mapped_column(String(20), default="running")
    log_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    policy: Mapped["AgentPolicy"] = relationship(back_populates="runs")


class UserLLMKey(Base):
    """Chiave API verso un provider LLM (Anthropic, OpenAI…). Cifrata a riposo."""
    __tablename__ = "user_llm_keys"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    provider: Mapped[str] = mapped_column(String(40))          # anthropic | openai
    label: Mapped[str] = mapped_column(String(80), default="")
    encrypted_api_key: Mapped[str] = mapped_column(String(512))
    model_preference: Mapped[str] = mapped_column(String(80), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped["User"] = relationship()


# ─── Billing & Accounting ─────────────────────────────────────────────────────

class Payment(Base):
    """Traccia ogni tentativo di pagamento attraverso tutti i provider."""
    __tablename__ = "payments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    provider: Mapped[str] = mapped_column(String(30))           # stripe | paypal | btc | eth | usdt
    provider_payment_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    amount_usd: Mapped[float] = mapped_column(Float)
    amount_native: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # es. BTC amount
    currency: Mapped[str] = mapped_column(String(10), default="usd")
    tier: Mapped[str] = mapped_column(String(20))               # piano acquistato
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending | completed | failed | refunded
    metadata_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped["User"] = relationship()


class LedgerEntry(Base):
    """
    Registro contabile immutabile (libro mastro).
    Ogni voce è concatenata alla precedente via SHA-256.
    Non aggiornare mai queste righe — solo INSERT.
    """
    __tablename__ = "ledger_entries"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    entry_number: Mapped[int] = mapped_column(Integer, index=True)  # sequenziale gestito dal service
    entry_date: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # revenue | refund | fee | tax_provision | chargeback | adjustment
    account_type: Mapped[str] = mapped_column(String(30))
    debit_usd: Mapped[float] = mapped_column(Float, default=0.0)
    credit_usd: Mapped[float] = mapped_column(Float, default=0.0)
    currency: Mapped[str] = mapped_column(String(10), default="usd")
    description: Mapped[str] = mapped_column(Text, default="")
    user_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True, index=True)
    payment_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("payments.id"), nullable=True)
    provider: Mapped[str] = mapped_column(String(30), default="")
    provider_reference: Mapped[str] = mapped_column(String(255), default="")
    previous_hash: Mapped[str] = mapped_column(String(64), default="")  # hash della voce precedente
    entry_hash: Mapped[str] = mapped_column(String(64), default="")     # SHA-256 di questa voce
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class PlanPrice(Base):
    """Prezzi dei piani configurabili dall'admin. Sostituisce i valori hardcoded in tiers.py."""
    __tablename__ = "plan_prices"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    tier: Mapped[str] = mapped_column(String(20), unique=True)
    monthly_usd: Mapped[float] = mapped_column(Float)
    yearly_usd: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    stripe_monthly_price_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    stripe_yearly_price_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    updated_by: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)


class WalletConfig(Base):
    """Configurazione portafogli e provider di pagamento, gestita dall'admin."""
    __tablename__ = "wallet_configs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    provider: Mapped[str] = mapped_column(String(30), unique=True)  # stripe | paypal | btc | eth | usdt
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    wallet_address: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)  # per crypto
    label: Mapped[str] = mapped_column(String(80), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    updated_by: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)


class Notification(Base):
    """Notifiche in-app per gli utenti."""
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    # subscription_activated | payment_failed | renewal_reminder | upgrade | cancel | btc_pending
    type: Mapped[str] = mapped_column(String(40))
    title: Mapped[str] = mapped_column(String(255))
    body: Mapped[str] = mapped_column(Text, default="")
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    action_url: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped["User"] = relationship()


class WatchlistItem(Base):
    """Coin aggiunte alla watchlist dell'utente."""
    __tablename__ = "watchlist_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    symbol: Mapped[str] = mapped_column(String(20))   # e.g. "BTC", "ETH"
    nickname: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped["User"] = relationship()
    alerts: Mapped[list["PriceAlert"]] = relationship(back_populates="watchlist_item", cascade="all, delete-orphan")


class PriceAlert(Base):
    """Alert di prezzo configurati dall'utente su un asset in watchlist."""
    __tablename__ = "price_alerts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    watchlist_item_id: Mapped[str] = mapped_column(ForeignKey("watchlist_items.id"), index=True)
    symbol: Mapped[str] = mapped_column(String(20))
    # condition: "above" | "below"
    condition: Mapped[str] = mapped_column(String(10))
    target_price: Mapped[float] = mapped_column(Float)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_triggered: Mapped[bool] = mapped_column(Boolean, default=False)
    triggered_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    triggered_price: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    note: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped["User"] = relationship()
    watchlist_item: Mapped["WatchlistItem"] = relationship(back_populates="alerts")
