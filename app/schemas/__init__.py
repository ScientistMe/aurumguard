"""Schemi Pydantic per request/response."""
from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.core.tiers import Tier

SUPPORTED_EXCHANGES = {
    "binance", "kraken", "coinbase", "alpaca",
    "bybit", "okx", "kucoin", "ibkr", "bitfinex",
}
SUPPORTED_ORDER_TYPES = {"market", "limit"}
SUPPORTED_RISK_PROFILES = {"conservative", "moderate", "aggressive"}


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    risk_profile: str = "conservative"
    referral_code: Optional[str] = None  # codice referral usato al signup

    @field_validator("risk_profile")
    @classmethod
    def validate_risk_profile(cls, v: str) -> str:
        v = v.lower()
        if v not in SUPPORTED_RISK_PROFILES:
            raise ValueError(f"risk_profile deve essere uno di: {sorted(SUPPORTED_RISK_PROFILES)}")
        return v


class UserOut(BaseModel):
    id: str
    email: EmailStr
    risk_profile: str
    is_admin: bool = False
    referral_code: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AdminUserOut(BaseModel):
    id: str
    email: EmailStr
    risk_profile: str
    is_active: bool
    is_admin: bool
    referral_code: Optional[str]
    referred_by_code: Optional[str]
    created_at: datetime
    tier: str = "free"
    subscription_status: str = "active"

    model_config = {"from_attributes": True}


class AdminUserPatch(BaseModel):
    tier: Optional[str] = None
    is_active: Optional[bool] = None
    is_admin: Optional[bool] = None


class AdminStats(BaseModel):
    users: dict
    orders: dict
    referrals: dict
    goals: dict


class SubscriptionEventOut(BaseModel):
    id: str
    user_id: str
    user_email: str
    event_type: str
    from_tier: Optional[str]
    to_tier: str
    amount: float
    currency: str
    created_at: datetime


class RevenueStats(BaseModel):
    mrr: float
    arr: float
    total_revenue: float
    arpu: float
    paying_users: int
    by_tier: dict
    monthly: list[dict]
    recent_events: list[SubscriptionEventOut]
    growth: dict


class ReferralOut(BaseModel):
    referral_code: str
    referral_link: str
    level1_count: int
    level2_count: int
    converted_count: int
    referrals: list[dict]


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class SubscriptionOut(BaseModel):
    tier: Tier
    status: str
    current_period_end: Optional[datetime]

    model_config = {"from_attributes": True}


class CheckoutRequest(BaseModel):
    tier: Tier

    @field_validator("tier")
    @classmethod
    def validate_tier(cls, v: Tier) -> Tier:
        if v == Tier.FREE:
            raise ValueError("Non puoi fare il checkout sul tier FREE")
        return v


class CheckoutResponse(BaseModel):
    checkout_url: str


class ExchangeKeyCreate(BaseModel):
    exchange: str
    label: str = Field(default="", max_length=80)
    api_key: str = Field(min_length=1, max_length=512)
    api_secret: str = Field(min_length=1, max_length=512)

    @field_validator("exchange")
    @classmethod
    def validate_exchange(cls, v: str) -> str:
        v = v.lower()
        if v not in SUPPORTED_EXCHANGES:
            raise ValueError(f"Exchange non supportato. Valori ammessi: {sorted(SUPPORTED_EXCHANGES)}")
        return v


class ExchangeKeyOut(BaseModel):
    id: str
    exchange: str
    label: str
    created_at: datetime

    model_config = {"from_attributes": True}


class OrderPrepareRequest(BaseModel):
    """Prepara un ordine. NON viene inviato finché l'utente non conferma."""
    exchange_key_id: str = Field(min_length=36, max_length=36)
    symbol: str = Field(min_length=2, max_length=20)
    side: Literal["buy", "sell"]
    quantity: float = Field(gt=0)
    order_type: str = "market"

    @field_validator("symbol")
    @classmethod
    def validate_symbol(cls, v: str) -> str:
        v = v.upper().strip()
        if not v.replace("-", "").replace("/", "").isalnum():
            raise ValueError("Symbol non valido: usa solo lettere, numeri, '-' o '/'")
        return v

    @field_validator("order_type")
    @classmethod
    def validate_order_type(cls, v: str) -> str:
        v = v.lower()
        if v not in SUPPORTED_ORDER_TYPES:
            raise ValueError(f"order_type deve essere uno di: {sorted(SUPPORTED_ORDER_TYPES)}")
        return v


class OrderPreview(BaseModel):
    order_id: str
    symbol: str
    side: str
    quantity: float
    estimated_price: Optional[float]
    risk_status: str
    risk_reason: str
    requires_confirmation: bool = True


class OrderConfirmRequest(BaseModel):
    order_id: str = Field(min_length=36, max_length=36)
    confirmed: bool


# --- Goal Planner ---

class GoalCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=512)
    target_amount: float = Field(gt=0)
    current_amount: float = Field(default=0.0, ge=0)
    currency: str = Field(default="usd", max_length=10)
    target_date: Optional[datetime] = None


class GoalUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=512)
    target_amount: Optional[float] = Field(default=None, gt=0)
    current_amount: Optional[float] = Field(default=None, ge=0)
    currency: Optional[str] = Field(default=None, max_length=10)
    target_date: Optional[datetime] = None
    is_completed: Optional[bool] = None


class GoalOut(BaseModel):
    id: str
    name: str
    description: Optional[str]
    target_amount: float
    current_amount: float
    currency: str
    target_date: Optional[datetime]
    is_completed: bool
    progress_pct: float
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}

    @classmethod
    def from_orm_with_progress(cls, goal: "Goal") -> "GoalOut":  # type: ignore[name-defined]
        pct = min((goal.current_amount / goal.target_amount) * 100, 100.0) if goal.target_amount > 0 else 0.0
        return cls(
            id=goal.id,
            name=goal.name,
            description=goal.description,
            target_amount=goal.target_amount,
            current_amount=goal.current_amount,
            currency=goal.currency,
            target_date=goal.target_date,
            is_completed=goal.is_completed,
            progress_pct=round(pct, 2),
            created_at=goal.created_at,
            updated_at=goal.updated_at,
        )


class OrderOut(BaseModel):
    id: str
    symbol: str
    side: str
    quantity: float
    order_type: str
    estimated_price: Optional[float]
    risk_status: str
    risk_reason: str
    status: str
    exchange: str
    exchange_order_id: Optional[str]
    exchange_status: Optional[str]
    executed_qty: Optional[float]
    expires_at: datetime
    created_at: datetime

    model_config = {"from_attributes": True}


# ─── Agent Policies ────────────────────────────────────────────────────────────

SUPPORTED_SIDES = {"buy", "sell", "both"}
SUPPORTED_MODES = {"dry_run", "live"}
SUPPORTED_TRIGGERS = {"manual", "hourly", "daily"}


class AgentPolicyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    symbols: list[str] = Field(default_factory=list)
    side: str = "both"
    max_per_trade_usd: float = Field(default=100.0, gt=0)
    max_daily_trades: int = Field(default=5, ge=1, le=50)
    max_daily_loss_pct: float = Field(default=2.0, gt=0, le=100)
    mode: str = "dry_run"
    trigger_type: str = "manual"
    exchange_key_id: Optional[str] = None

    @field_validator("side")
    @classmethod
    def validate_side(cls, v: str) -> str:
        if v not in SUPPORTED_SIDES:
            raise ValueError(f"side must be one of: {sorted(SUPPORTED_SIDES)}")
        return v

    @field_validator("mode")
    @classmethod
    def validate_mode(cls, v: str) -> str:
        if v not in SUPPORTED_MODES:
            raise ValueError(f"mode must be one of: {sorted(SUPPORTED_MODES)}")
        return v

    @field_validator("trigger_type")
    @classmethod
    def validate_trigger(cls, v: str) -> str:
        if v not in SUPPORTED_TRIGGERS:
            raise ValueError(f"trigger_type must be one of: {sorted(SUPPORTED_TRIGGERS)}")
        return v


class AgentPolicyUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    symbols: Optional[list[str]] = None
    side: Optional[str] = None
    max_per_trade_usd: Optional[float] = Field(default=None, gt=0)
    max_daily_trades: Optional[int] = Field(default=None, ge=1, le=50)
    max_daily_loss_pct: Optional[float] = Field(default=None, gt=0, le=100)
    is_active: Optional[bool] = None
    mode: Optional[str] = None
    trigger_type: Optional[str] = None
    exchange_key_id: Optional[str] = None


class AgentPolicyOut(BaseModel):
    id: str
    name: str
    symbols: list[str]
    side: str
    max_per_trade_usd: float
    max_daily_trades: int
    max_daily_loss_pct: float
    is_active: bool
    mode: str
    trigger_type: str
    exchange_key_id: Optional[str]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}

    @classmethod
    def from_orm_with_symbols(cls, policy: "AgentPolicy") -> "AgentPolicyOut":  # type: ignore[name-defined]
        import json as _json
        try:
            syms = _json.loads(policy.symbols_json)
        except Exception:
            syms = []
        return cls(
            id=policy.id,
            name=policy.name,
            symbols=syms,
            side=policy.side,
            max_per_trade_usd=policy.max_per_trade_usd,
            max_daily_trades=policy.max_daily_trades,
            max_daily_loss_pct=policy.max_daily_loss_pct,
            is_active=policy.is_active,
            mode=policy.mode,
            trigger_type=policy.trigger_type,
            exchange_key_id=policy.exchange_key_id,
            created_at=policy.created_at,
            updated_at=policy.updated_at,
        )


class AgentRunOut(BaseModel):
    id: str
    policy_id: str
    mode: str
    trades_attempted: int
    trades_executed: int
    total_pnl_usd: float
    status: str
    log: list[dict]
    started_at: datetime
    completed_at: Optional[datetime]

    model_config = {"from_attributes": True}

    @classmethod
    def from_orm_with_log(cls, run: "AgentRun") -> "AgentRunOut":  # type: ignore[name-defined]
        import json as _json
        try:
            log = _json.loads(run.log_json or "[]")
        except Exception:
            log = []
        return cls(
            id=run.id,
            policy_id=run.policy_id,
            mode=run.mode,
            trades_attempted=run.trades_attempted,
            trades_executed=run.trades_executed,
            total_pnl_usd=run.total_pnl_usd,
            status=run.status,
            log=log,
            started_at=run.started_at,
            completed_at=run.completed_at,
        )


# ─── LLM Keys ──────────────────────────────────────────────────────────────────

SUPPORTED_LLM_PROVIDERS = {"anthropic", "openai"}


class UserLLMKeyCreate(BaseModel):
    provider: str
    label: str = Field(default="", max_length=80)
    api_key: str = Field(min_length=1, max_length=512)
    model_preference: str = Field(default="", max_length=80)

    @field_validator("provider")
    @classmethod
    def validate_provider(cls, v: str) -> str:
        v = v.lower()
        if v not in SUPPORTED_LLM_PROVIDERS:
            raise ValueError(f"Provider not supported. Allowed: {sorted(SUPPORTED_LLM_PROVIDERS)}")
        return v


class UserLLMKeyOut(BaseModel):
    id: str
    provider: str
    label: str
    model_preference: str
    created_at: datetime

    model_config = {"from_attributes": True}


# ─── AI Analysis ───────────────────────────────────────────────────────────────

class AIAnalysisRequest(BaseModel):
    symbols: Optional[list[str]] = None
    include_whales: bool = True
    lang: str = "en"


class AIAnalysisOut(BaseModel):
    provider: str
    model: str
    analysis: str
    signals: list[dict]
    generated_at: datetime


# ─── Payments & Billing ───────────────────────────────────────────────────────

class PayPalCheckoutRequest(BaseModel):
    tier: Tier

    @field_validator("tier")
    @classmethod
    def validate_tier(cls, v: Tier) -> Tier:
        if v == Tier.FREE:
            raise ValueError("Non puoi fare il checkout sul tier FREE")
        return v


class PayPalCheckoutResponse(BaseModel):
    approval_url: str


class CryptoCheckoutRequest(BaseModel):
    tier: Tier
    provider: str  # btc | eth | usdt

    @field_validator("tier")
    @classmethod
    def validate_tier(cls, v: Tier) -> Tier:
        if v == Tier.FREE:
            raise ValueError("Non puoi fare il checkout sul tier FREE")
        return v


class CryptoCheckoutResponse(BaseModel):
    payment_id: str
    provider: str
    wallet_address: str
    amount_usd: float
    amount_native: float
    currency: str
    tier: str
    note: str


class PaymentOut(BaseModel):
    id: str
    user_id: str
    provider: str
    provider_payment_id: Optional[str]
    amount_usd: float
    amount_native: Optional[float]
    currency: str
    tier: str
    status: str
    created_at: datetime
    completed_at: Optional[datetime]

    model_config = {"from_attributes": True}


# ─── Ledger ───────────────────────────────────────────────────────────────────

class LedgerEntryOut(BaseModel):
    id: str
    entry_number: int
    entry_date: datetime
    account_type: str
    debit_usd: float
    credit_usd: float
    currency: str
    description: str
    user_id: Optional[str]
    payment_id: Optional[str]
    provider: str
    provider_reference: str
    previous_hash: str
    entry_hash: str
    created_at: datetime

    model_config = {"from_attributes": True}


class LedgerVerifyOut(BaseModel):
    total_entries: int
    violations: list[dict]
    is_valid: bool


# ─── Plan Prices ──────────────────────────────────────────────────────────────

class PlanPriceOut(BaseModel):
    id: str
    tier: str
    monthly_usd: float
    yearly_usd: Optional[float]
    stripe_monthly_price_id: Optional[str]
    stripe_yearly_price_id: Optional[str]
    updated_at: datetime

    model_config = {"from_attributes": True}


class PlanPriceUpdate(BaseModel):
    monthly_usd: Optional[float] = Field(default=None, ge=0)
    yearly_usd: Optional[float] = Field(default=None, ge=0)
    stripe_monthly_price_id: Optional[str] = None
    stripe_yearly_price_id: Optional[str] = None


# ─── Wallet Config ────────────────────────────────────────────────────────────

class WalletConfigOut(BaseModel):
    id: str
    provider: str
    is_enabled: bool
    wallet_address: Optional[str]
    label: str
    updated_at: datetime

    model_config = {"from_attributes": True}


class WalletConfigUpdate(BaseModel):
    is_enabled: Optional[bool] = None
    wallet_address: Optional[str] = None
    label: Optional[str] = None


# ─── Notifications ────────────────────────────────────────────────────────────

class NotificationOut(BaseModel):
    id: str
    user_id: str
    type: str
    title: str
    body: str
    is_read: bool
    action_url: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}
