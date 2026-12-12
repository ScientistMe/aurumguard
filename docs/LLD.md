# Low-Level Design — AurumGuard AI Trading Platform

**Version:** 1.0  
**Date:** 2026-06-10  
**Stack:** Python 3.11 · FastAPI · SQLAlchemy 2.0 (async) · aiosqlite · PyJWT · Fernet  

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Database Schema](#2-database-schema)
3. [Entity-Relationship Diagram](#3-entity-relationship-diagram)
4. [API Endpoint Catalog](#4-api-endpoint-catalog)
5. [Service Layer](#5-service-layer)
6. [Key Algorithms](#6-key-algorithms)
7. [Authentication and Authorization](#7-authentication-and-authorization)
8. [Encryption at Rest](#8-encryption-at-rest)
9. [Tier Feature Matrix](#9-tier-feature-matrix)
10. [Logging and Observability](#10-logging-and-observability)
11. [Compliance Boundaries](#11-compliance-boundaries)

---

## 1. System Overview

AurumGuard is a SaaS crypto analysis and signals platform organized into three subscription tiers (Free / Pro / Premium). Users bring their own exchange API keys (BYOK) and optionally their own LLM API keys for AI-powered market analysis. Every order goes through a mandatory two-phase flow (`/prepare` → `/confirm`) that keeps the human operator in the loop before any exchange call is made. This design is the core legal boundary of the product and must never be bypassed.

### High-Level Component Map

```
Frontend (React/Vite)
        │
        ▼
FastAPI application  (app/main.py)
   ├── Auth middleware  (JWT Bearer)
   ├── Rate limiter     (SlowAPI)
   ├── i18n             (en / it)
   │
   ├── API Routes       (app/api/routes/)
   │      ├── auth, subscriptions, billing
   │      ├── exchange_keys, orders
   │      ├── signals, goals, backtest
   │      ├── suggestions, agent, ai_analysis
   │      ├── referral, notifications
   │      └── admin, admin_billing, public
   │
   ├── Service Layer    (app/services/)
   │      ├── risk_engine, ledger_service, stripe_service
   │      ├── email_service, notification_service
   │      ├── crypto_rate_service, crypto_discovery
   │      ├── whale_intelligence, agent_executor
   │      └── ai_analyst, suggestion_engine, backtest
   │
   ├── Adapters         (app/adapters/)
   │      └── binance, bybit, okx, kucoin, kraken, coinbase, bitfinex, alpaca, ibkr
   │
   └── Database         (aiosqlite / SQLAlchemy async)
              └── 16 tables (see Section 2)
```

---

## 2. Database Schema

All primary keys are UUID strings (`String(36)`). All timestamps are timezone-aware UTC (`DateTime(timezone=True)`). Schema is managed via `Base.metadata.create_all` — no Alembic migrations yet.

### 2.1 users

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| email | String(255) | UNIQUE, INDEX, NOT NULL | Login identifier |
| hashed_password | String(255) | NOT NULL | bcrypt hash |
| is_active | Boolean | NOT NULL, DEFAULT true | Soft-disable |
| is_admin | Boolean | NOT NULL, DEFAULT false | Admin gate |
| risk_profile | String(20) | NOT NULL, DEFAULT 'conservative' | conservative / moderate / aggressive |
| stripe_customer_id | String(255) | NULLABLE | Lazily created on first Stripe checkout |
| referral_code | String(12) | UNIQUE, NULLABLE, INDEX | Auto-generated on registration |
| referred_by_code | String(12) | NULLABLE | Code used at sign-up |
| created_at | DateTime | NOT NULL, DEFAULT utcnow | |

**Relationships:** one-to-one → `subscriptions`; one-to-many → `exchange_keys`

---

### 2.2 subscriptions

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| user_id | String(36) | FK → users.id, UNIQUE | One subscription per user |
| tier | String(20) | NOT NULL, DEFAULT 'free' | free / pro / premium |
| status | String(20) | NOT NULL, DEFAULT 'active' | active / past_due / canceled / incomplete |
| stripe_subscription_id | String(255) | NULLABLE | Null for manual/crypto payments |
| current_period_end | DateTime | NULLABLE | For renewal reminder logic |
| updated_at | DateTime | NOT NULL, onupdate=utcnow | |

---

### 2.3 exchange_keys

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| user_id | String(36) | FK → users.id, NOT NULL | |
| exchange | String(40) | NOT NULL | binance / bybit / okx / kucoin / kraken / coinbase / bitfinex / alpaca / ibkr |
| label | String(80) | NOT NULL, DEFAULT '' | User-facing label |
| encrypted_api_key | String(512) | NOT NULL | Fernet-encrypted |
| encrypted_api_secret | String(512) | NOT NULL | Fernet-encrypted |
| created_at | DateTime | NOT NULL, DEFAULT utcnow | |

**Constraint:** keys must never carry withdrawal permissions — enforced by convention and documented in onboarding.

---

### 2.4 orders

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| user_id | String(36) | FK → users.id, INDEX | |
| exchange_key_id | String(36) | NOT NULL | Denormalized; no FK for resilience |
| exchange | String(40) | NOT NULL | Snapshot at prepare time |
| symbol | String(20) | NOT NULL | e.g. BTCUSDT |
| side | String(4) | NOT NULL | buy / sell |
| quantity | Float | NOT NULL | |
| order_type | String(20) | NOT NULL, DEFAULT 'market' | market / limit |
| estimated_price | Float | NULLABLE | Mid-price at prepare time |
| risk_status | String(20) | NOT NULL | approved / rejected |
| risk_reason | String(255) | NOT NULL, DEFAULT '' | Human-readable reason |
| status | String(30) | NOT NULL, DEFAULT 'pending_confirmation' | pending_confirmation / submitted / canceled / expired |
| exchange_order_id | String(255) | NULLABLE | Filled after confirm → submitted |
| exchange_status | String(50) | NULLABLE | Status returned by exchange |
| executed_qty | Float | NULLABLE | Actual filled quantity |
| expires_at | DateTime | NOT NULL | prepare time + 5 minutes TTL |
| created_at | DateTime | NOT NULL, DEFAULT utcnow | |
| updated_at | DateTime | NOT NULL, onupdate=utcnow | |

---

### 2.5 goals

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| user_id | String(36) | FK → users.id, INDEX | |
| name | String(120) | NOT NULL | |
| description | String(512) | NULLABLE | |
| target_amount | Float | NOT NULL | |
| current_amount | Float | NOT NULL, DEFAULT 0.0 | Updated via PATCH |
| currency | String(10) | NOT NULL, DEFAULT 'usd' | |
| target_date | DateTime | NULLABLE | |
| is_completed | Boolean | NOT NULL, DEFAULT false | |
| created_at | DateTime | NOT NULL, DEFAULT utcnow | |
| updated_at | DateTime | NOT NULL, onupdate=utcnow | |

---

### 2.6 subscription_events

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| user_id | String(36) | FK → users.id, INDEX | |
| event_type | String(30) | NOT NULL | new_subscription / renewal / upgrade / downgrade / cancel / reactivate |
| from_tier | String(20) | NULLABLE | Previous tier (null for new_subscription) |
| to_tier | String(20) | NOT NULL | Target tier |
| amount | Float | NOT NULL, DEFAULT 0.0 | USD amount paid |
| currency | String(10) | NOT NULL, DEFAULT 'usd' | |
| stripe_payment_intent_id | String(255) | NULLABLE | |
| created_at | DateTime | NOT NULL, DEFAULT utcnow | Immutable audit log |

---

### 2.7 referrals

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| referrer_id | String(36) | FK → users.id, INDEX | User who shared the code |
| referee_id | String(36) | FK → users.id, INDEX | User who signed up with the code |
| level | Integer | NOT NULL | 1 = direct, 2 = indirect |
| status | String(20) | NOT NULL, DEFAULT 'signed_up' | signed_up / converted |
| created_at | DateTime | NOT NULL, DEFAULT utcnow | |
| converted_at | DateTime | NULLABLE | Set when referee upgrades to paid tier |

---

### 2.8 agent_policies

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| user_id | String(36) | FK → users.id, INDEX | |
| name | String(120) | NOT NULL | User-facing policy name |
| symbols_json | Text | NOT NULL, DEFAULT '[]' | JSON array of ticker symbols |
| side | String(10) | NOT NULL, DEFAULT 'both' | buy / sell / both |
| max_per_trade_usd | Float | NOT NULL, DEFAULT 100.0 | Per-trade budget cap |
| max_daily_trades | Integer | NOT NULL, DEFAULT 5 | Circuit breaker |
| max_daily_loss_pct | Float | NOT NULL, DEFAULT 2.0 | % of portfolio as daily stop-loss |
| is_active | Boolean | NOT NULL, DEFAULT false | Policy must be explicitly activated |
| mode | String(10) | NOT NULL, DEFAULT 'dry_run' | dry_run / live |
| trigger_type | String(20) | NOT NULL, DEFAULT 'manual' | manual / hourly / daily |
| exchange_key_id | String(36) | NULLABLE | Required for live mode |
| created_at | DateTime | NOT NULL, DEFAULT utcnow | |
| updated_at | DateTime | NOT NULL, onupdate=utcnow | |

---

### 2.9 agent_runs

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| policy_id | String(36) | FK → agent_policies.id, INDEX | |
| user_id | String(36) | FK → users.id, INDEX | Denormalized for fast admin queries |
| mode | String(10) | NOT NULL | dry_run / live (snapshot from policy) |
| trades_attempted | Integer | NOT NULL, DEFAULT 0 | |
| trades_executed | Integer | NOT NULL, DEFAULT 0 | |
| total_pnl_usd | Float | NOT NULL, DEFAULT 0.0 | |
| status | String(20) | NOT NULL, DEFAULT 'running' | running / completed / failed |
| log_json | Text | NULLABLE | JSON array of timestamped log entries |
| started_at | DateTime | NOT NULL, DEFAULT utcnow | |
| completed_at | DateTime | NULLABLE | |

---

### 2.10 user_llm_keys

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| user_id | String(36) | FK → users.id, INDEX | |
| provider | String(40) | NOT NULL | anthropic / openai |
| label | String(80) | NOT NULL, DEFAULT '' | User-facing label |
| encrypted_api_key | String(512) | NOT NULL | Fernet-encrypted |
| model_preference | String(80) | NOT NULL, DEFAULT '' | e.g. claude-sonnet-4-6, gpt-4o-mini |
| created_at | DateTime | NOT NULL, DEFAULT utcnow | |

---

### 2.11 payments

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| user_id | String(36) | FK → users.id, INDEX | |
| provider | String(30) | NOT NULL | stripe / paypal / btc / eth / usdt |
| provider_payment_id | String(255) | NULLABLE | Stripe/PayPal transaction ID |
| amount_usd | Float | NOT NULL | Normalized to USD |
| amount_native | Float | NULLABLE | BTC/ETH native amount |
| currency | String(10) | NOT NULL, DEFAULT 'usd' | |
| tier | String(20) | NOT NULL | Plan being purchased |
| status | String(20) | NOT NULL, DEFAULT 'pending' | pending / completed / failed / refunded |
| metadata_json | Text | NULLABLE | Provider-specific metadata |
| created_at | DateTime | NOT NULL, DEFAULT utcnow | |
| completed_at | DateTime | NULLABLE | |

---

### 2.12 ledger_entries

**IMPORTANT: rows in this table must NEVER be updated or deleted.** Only INSERT operations are permitted. Tampering is detectable via the SHA-256 hash chain.

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| entry_number | Integer | NOT NULL, INDEX | Sequential, managed by `ledger_service` |
| entry_date | DateTime | NOT NULL | |
| account_type | String(30) | NOT NULL | revenue / refund / fee / tax_provision / chargeback / adjustment |
| debit_usd | Float | NOT NULL, DEFAULT 0.0 | |
| credit_usd | Float | NOT NULL, DEFAULT 0.0 | |
| currency | String(10) | NOT NULL, DEFAULT 'usd' | |
| description | Text | NOT NULL, DEFAULT '' | |
| user_id | String(36) | FK → users.id, NULLABLE, INDEX | Null for platform-level entries |
| payment_id | String(36) | FK → payments.id, NULLABLE | Source payment |
| provider | String(30) | NOT NULL, DEFAULT '' | |
| provider_reference | String(255) | NOT NULL, DEFAULT '' | External transaction ID |
| previous_hash | String(64) | NOT NULL | SHA-256 of preceding entry; genesis = 64×'0' |
| entry_hash | String(64) | NOT NULL | SHA-256 of this entry's content + previous_hash |
| created_at | DateTime | NOT NULL, DEFAULT utcnow | |

---

### 2.13 plan_prices

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| tier | String(20) | UNIQUE, NOT NULL | free / pro / premium |
| monthly_usd | Float | NOT NULL | |
| yearly_usd | Float | NULLABLE | Annual billing option |
| stripe_monthly_price_id | String(255) | NULLABLE | Stripe Price object ID |
| stripe_yearly_price_id | String(255) | NULLABLE | Stripe Price object ID |
| updated_at | DateTime | NOT NULL, onupdate=utcnow | |
| updated_by | String(36) | FK → users.id, NULLABLE | Admin who last changed prices |

---

### 2.14 wallet_configs

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| provider | String(30) | UNIQUE, NOT NULL | stripe / paypal / btc / eth / usdt |
| is_enabled | Boolean | NOT NULL, DEFAULT false | Admin toggle |
| wallet_address | String(255) | NULLABLE | Crypto deposit address |
| label | String(80) | NOT NULL, DEFAULT '' | Display label |
| updated_at | DateTime | NOT NULL, onupdate=utcnow | |
| updated_by | String(36) | FK → users.id, NULLABLE | Admin who last changed config |

---

### 2.15 notifications

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | String(36) | PK | UUID |
| user_id | String(36) | FK → users.id, INDEX | |
| type | String(40) | NOT NULL | subscription_activated / payment_failed / renewal_reminder / btc_pending / subscription_canceled / upgrade |
| title | String(255) | NOT NULL | |
| body | Text | NOT NULL, DEFAULT '' | |
| is_read | Boolean | NOT NULL, DEFAULT false | Mutable (mark-read only) |
| action_url | String(255) | NULLABLE | Deep-link into the app |
| created_at | DateTime | NOT NULL, DEFAULT utcnow | |

---

## 3. Entity-Relationship Diagram

```mermaid
erDiagram
    users {
        string id PK
        string email
        string hashed_password
        bool is_active
        bool is_admin
        string risk_profile
        string stripe_customer_id
        string referral_code
        string referred_by_code
        datetime created_at
    }

    subscriptions {
        string id PK
        string user_id FK
        string tier
        string status
        string stripe_subscription_id
        datetime current_period_end
        datetime updated_at
    }

    exchange_keys {
        string id PK
        string user_id FK
        string exchange
        string label
        string encrypted_api_key
        string encrypted_api_secret
        datetime created_at
    }

    orders {
        string id PK
        string user_id FK
        string exchange_key_id
        string exchange
        string symbol
        string side
        float quantity
        string order_type
        float estimated_price
        string risk_status
        string risk_reason
        string status
        string exchange_order_id
        string exchange_status
        float executed_qty
        datetime expires_at
        datetime created_at
        datetime updated_at
    }

    goals {
        string id PK
        string user_id FK
        string name
        string description
        float target_amount
        float current_amount
        string currency
        datetime target_date
        bool is_completed
        datetime created_at
        datetime updated_at
    }

    subscription_events {
        string id PK
        string user_id FK
        string event_type
        string from_tier
        string to_tier
        float amount
        string currency
        string stripe_payment_intent_id
        datetime created_at
    }

    referrals {
        string id PK
        string referrer_id FK
        string referee_id FK
        int level
        string status
        datetime created_at
        datetime converted_at
    }

    agent_policies {
        string id PK
        string user_id FK
        string name
        text symbols_json
        string side
        float max_per_trade_usd
        int max_daily_trades
        float max_daily_loss_pct
        bool is_active
        string mode
        string trigger_type
        string exchange_key_id
        datetime created_at
        datetime updated_at
    }

    agent_runs {
        string id PK
        string policy_id FK
        string user_id FK
        string mode
        int trades_attempted
        int trades_executed
        float total_pnl_usd
        string status
        text log_json
        datetime started_at
        datetime completed_at
    }

    user_llm_keys {
        string id PK
        string user_id FK
        string provider
        string label
        string encrypted_api_key
        string model_preference
        datetime created_at
    }

    payments {
        string id PK
        string user_id FK
        string provider
        string provider_payment_id
        float amount_usd
        float amount_native
        string currency
        string tier
        string status
        text metadata_json
        datetime created_at
        datetime completed_at
    }

    ledger_entries {
        string id PK
        int entry_number
        datetime entry_date
        string account_type
        float debit_usd
        float credit_usd
        string currency
        text description
        string user_id FK
        string payment_id FK
        string provider
        string provider_reference
        string previous_hash
        string entry_hash
        datetime created_at
    }

    plan_prices {
        string id PK
        string tier
        float monthly_usd
        float yearly_usd
        string stripe_monthly_price_id
        string stripe_yearly_price_id
        datetime updated_at
        string updated_by FK
    }

    wallet_configs {
        string id PK
        string provider
        bool is_enabled
        string wallet_address
        string label
        datetime updated_at
        string updated_by FK
    }

    notifications {
        string id PK
        string user_id FK
        string type
        string title
        text body
        bool is_read
        string action_url
        datetime created_at
    }

    users ||--o| subscriptions : "has"
    users ||--o{ exchange_keys : "owns"
    users ||--o{ orders : "places"
    users ||--o{ goals : "sets"
    users ||--o{ subscription_events : "generates"
    users ||--o{ user_llm_keys : "configures"
    users ||--o{ payments : "makes"
    users ||--o{ notifications : "receives"
    users ||--o{ agent_policies : "defines"
    users ||--o{ agent_runs : "triggers"
    users ||--o{ ledger_entries : "referenced in"
    users }o--o{ referrals : "referrer"
    users }o--o{ referrals : "referee"
    agent_policies ||--o{ agent_runs : "produces"
    payments ||--o{ ledger_entries : "recorded as"
    users ||--o{ plan_prices : "updated_by"
    users ||--o{ wallet_configs : "updated_by"
```

---

## 4. API Endpoint Catalog

| Method | Path | Auth | Tier Gate | Description |
|--------|------|------|-----------|-------------|
| **AUTH** | | | | |
| POST | `/api/auth/register` | No | None | Create account; sends welcome email; creates FREE subscription row |
| POST | `/api/auth/login` | No | None | Password login; returns JWT access token |
| GET | `/api/auth/me` | Yes | None | Returns current user profile |
| **SUBSCRIPTIONS** | | | | |
| GET | `/api/subscriptions/me` | Yes | None | Returns user's Subscription row |
| GET | `/api/subscriptions/plans` | No | None | Returns plan features and prices for all tiers |
| GET | `/api/subscriptions/current-tier` | Yes | None | Returns resolved active tier string |
| **BILLING** | | | | |
| POST | `/api/billing/checkout` | Yes | None | Creates Stripe Checkout Session; returns redirect URL |
| POST | `/api/billing/checkout/crypto` | Yes | None | Creates a pending Payment row with crypto invoice; sends BTC/ETH/USDT instructions via email |
| POST | `/api/billing/webhook` | No (Stripe sig) | None | Handles Stripe webhook events: invoice paid, subscription updated/deleted |
| GET | `/api/billing/providers` | No | None | Returns enabled payment providers from `wallet_configs` |
| GET | `/api/billing/plans` | No | None | Returns current plan prices from `plan_prices` (public, used by checkout page) |
| **PORTFOLIO** | | | | |
| GET | `/api/portfolio/summary` | Yes | None | Aggregates live balances from all connected exchanges; enriches with CoinGecko USD prices; demo users receive pre-seeded mock data |
| **WATCHLIST** | | | | |
| GET | `/api/watchlist` | Yes | None | Returns all watchlist items with live prices and alerts |
| POST | `/api/watchlist` | Yes | None | Adds coin to watchlist; enforces tier limit (`watchlist_size`) |
| DELETE | `/api/watchlist/{id}` | Yes | None | Removes item and cascade-deletes its alerts |
| POST | `/api/watchlist/{id}/alerts` | Yes | None | Creates a new price alert (above/below target) for a watchlist item |
| PATCH | `/api/watchlist/{id}/alerts/{aid}` | Yes | None | Enables/disables or adds note to an alert; re-enabling resets triggered state |
| DELETE | `/api/watchlist/{id}/alerts/{aid}` | Yes | None | Deletes an alert |
| **EXCHANGE KEYS** | | | | |
| GET | `/api/exchange-keys` | Yes | None | Lists all exchange keys for the authenticated user (secrets never returned) |
| POST | `/api/exchange-keys` | Yes | None | Encrypts and stores a new exchange key; enforces per-tier limit |
| DELETE | `/api/exchange-keys/{id}` | Yes | None | Deletes the key; validates ownership |
| **ORDERS** | | | | |
| POST | `/api/orders/prepare` | Yes | LIVE_ORDER_PREP (Premium) | Fetches live quote, runs Risk Engine, persists order as `pending_confirmation`; returns `OrderPreview`. No exchange send. |
| POST | `/api/orders/confirm` | Yes | LIVE_ORDER_PREP (Premium) | If `risk_status=approved`, `confirmed=true`, and TTL not expired: sends order to exchange via adapter; transitions to `submitted` |
| GET | `/api/orders` | Yes | None | Paginated order history for the user |
| GET | `/api/orders/{id}` | Yes | None | Single order detail |
| DELETE | `/api/orders/{id}` | Yes | None | Cancels a `pending_confirmation` order |
| **SIGNALS** | | | | |
| GET | `/api/signals/crypto-discovery` | Yes | CRYPTO_DISCOVERY (Free+) | Returns top-ranked crypto candidates by scoring algorithm |
| GET | `/api/signals/whale-intelligence` | Yes | WHALE_INTELLIGENCE (Pro+) | Returns anomalous large-wallet movement signals |
| **GOALS** | | | | |
| GET | `/api/goals` | Yes | GOAL_PLANNER (Free+) | Lists all goals for the user |
| POST | `/api/goals` | Yes | GOAL_PLANNER (Free+) | Creates a new financial goal |
| GET | `/api/goals/{id}` | Yes | GOAL_PLANNER (Free+) | Single goal detail |
| PATCH | `/api/goals/{id}` | Yes | GOAL_PLANNER (Free+) | Updates goal progress or metadata |
| DELETE | `/api/goals/{id}` | Yes | GOAL_PLANNER (Free+) | Deletes goal; validates ownership |
| **BACKTEST** | | | | |
| GET | `/api/backtest` | Yes | BACKTEST (Pro+) | Simulates buy_and_hold or sma_crossover on CoinGecko OHLCV data; returns return%, drawdown, Sharpe, trades list; rate-limited 20/min |
| **NEWS** | | | | |
| GET | `/api/news` | Yes | NEWS (Free+) | Returns market intelligence items derived from CoinGecko price/trend data; supports category and sentiment filters; rate-limited 30/min; per-tier limit: 10 (Free), 50 (Pro), unlimited (Premium) |
| **TAX** | | | | |
| GET | `/api/tax` | Yes | TAX_REPORT (Pro+) | FIFO P&L calculation from all submitted orders for a given tax year; returns events, net gain/loss, short/long-term split |
| GET | `/api/tax/export` | Yes | TAX_REPORT (Pro+) | Streams a CSV file of all disposal events for the requested tax year |
| **SUGGESTIONS** | | | | |
| GET | `/api/suggestions` | Yes | TRADE_SUGGESTIONS (Pro+) | Returns AI-generated trade candidates based on current market data |
| **AGENT** | | | | |
| GET | `/api/agent/policies` | Yes | AGENTIC_DRY_RUN (Pro+) | Lists all agent policies for the user |
| POST | `/api/agent/policies` | Yes | AGENTIC_DRY_RUN (Pro+) | Creates a new agent policy |
| GET | `/api/agent/policies/{id}` | Yes | AGENTIC_DRY_RUN (Pro+) | Policy detail with last run summary |
| PATCH | `/api/agent/policies/{id}` | Yes | AGENTIC_DRY_RUN (Pro+) | Updates policy parameters |
| DELETE | `/api/agent/policies/{id}` | Yes | AGENTIC_DRY_RUN (Pro+) | Deletes policy and associated runs |
| POST | `/api/agent/policies/{id}/run` | Yes | AGENTIC_DRY_RUN / AGENTIC_LIVE | Triggers an immediate policy execution; live mode requires Premium |
| GET | `/api/agent/policies/{id}/runs` | Yes | AGENTIC_DRY_RUN (Pro+) | Paginated run history for a policy |
| **AI ANALYSIS** | | | | |
| GET | `/api/ai-analysis/keys` | Yes | AI_ANALYSIS (Pro+) | Lists configured LLM keys (encrypted key never returned) |
| POST | `/api/ai-analysis/keys` | Yes | AI_ANALYSIS (Pro+) | Stores a new LLM key (Fernet-encrypted) |
| DELETE | `/api/ai-analysis/keys/{id}` | Yes | AI_ANALYSIS (Pro+) | Deletes LLM key |
| POST | `/api/ai-analysis/analyze` | Yes | AI_ANALYSIS (Pro+) | Fetches market data, builds prompt, calls user's LLM (BYOK), returns analysis + JSON signals block |
| **REFERRAL** | | | | |
| GET | `/api/referral` | Yes | None | Returns user's referral code, referral stats, and network summary |
| **NOTIFICATIONS** | | | | |
| GET | `/api/notifications` | Yes | None | Returns last 50 notifications, newest first |
| GET | `/api/notifications/unread-count` | Yes | None | Returns count of unread notifications |
| PATCH | `/api/notifications/read-all` | Yes | None | Marks all notifications as read |
| PATCH | `/api/notifications/{id}/read` | Yes | None | Marks a single notification as read |
| **ADMIN** | | | | |
| GET | `/api/admin/stats` | Yes (admin) | is_admin | Platform KPIs: user counts, MRR, active subs |
| GET | `/api/admin/users` | Yes (admin) | is_admin | Paginated user list with subscription info |
| PATCH | `/api/admin/users/{id}` | Yes (admin) | is_admin | Update user flags (is_active, is_admin, risk_profile) |
| GET | `/api/admin/orders` | Yes (admin) | is_admin | Platform-wide order list with filters |
| GET | `/api/admin/revenue` | Yes (admin) | is_admin | Revenue summary by provider and tier |
| **ADMIN BILLING** | | | | |
| GET | `/api/admin/billing/plans` | Yes (admin) | is_admin | Returns `plan_prices` rows |
| PUT | `/api/admin/billing/plans/{tier}` | Yes (admin) | is_admin | Updates monthly/yearly price and Stripe price IDs for a tier |
| GET | `/api/admin/billing/wallets` | Yes (admin) | is_admin | Returns `wallet_configs` rows |
| PUT | `/api/admin/billing/wallets/{provider}` | Yes (admin) | is_admin | Enables/disables a payment provider; sets wallet address |
| GET | `/api/admin/billing/payments` | Yes (admin) | is_admin | Paginated payment list with status filter |
| PATCH | `/api/admin/billing/payments/{id}/confirm` | Yes (admin) | is_admin | Manually confirms a pending crypto payment; activates subscription |
| GET | `/api/admin/billing/ledger` | Yes (admin) | is_admin | Paginated ledger entries |
| GET | `/api/admin/billing/ledger/verify` | Yes (admin) | is_admin | Runs `verify_chain()`; returns violation list and `is_valid` boolean |
| GET | `/api/admin/billing/ledger/export` | Yes (admin) | is_admin | Exports full ledger as CSV for accounting |
| **PUBLIC** | | | | |
| GET | `/api/public/...` | No | None | Public market data endpoints (no auth) |
| **SYSTEM** | | | | |
| GET | `/health` | No | None | Liveness probe; returns `{"status": "ok"}` |

---

## 5. Service Layer

### 5.1 risk_engine.py

The risk engine is a **pure, synchronous, stateless** function with no I/O. It is called from both the manual order flow (`/orders/prepare`) and the automated agent executor.

**Public interface:**

```python
@dataclass
class OrderCandidate:
    symbol: str
    side: str
    quantity: float
    estimated_price: Optional[float]
    spread_pct: Optional[float] = None
    expected_edge_pct: Optional[float] = None
    fee_pct: float = 0.1        # % of trade value
    slippage_pct: float = 0.05  # % slippage estimate
    data_is_fresh: bool = True

@dataclass
class RiskResult:
    status: str   # "approved" | "rejected"
    reason: str   # localized human-readable message

def evaluate(c: OrderCandidate, lang: str = "en") -> RiskResult
```

**Module-level constants (intended to become per-user config):**

| Constant | Value | Purpose |
|----------|-------|---------|
| `MAX_SPREAD_PCT` | 1.0 | Maximum allowed bid/ask spread |

---

### 5.2 ledger_service.py

Manages the immutable accounting ledger. Only `INSERT` operations. See Section 6.1 for the hash chain algorithm.

| Function | Signature | Description |
|----------|-----------|-------------|
| `add_entry` | `(db, *, account_type, debit_usd, credit_usd, currency, description, user_id, payment_id, provider, provider_reference, entry_date) → LedgerEntry` | Computes next `entry_number`, fetches `previous_hash` from the last row, computes `entry_hash`, persists and returns the new entry. |
| `verify_chain` | `(db) → dict` | Iterates all entries in `entry_number` order, recomputes each hash, and returns `{total_entries, violations, is_valid}`. |

---

### 5.3 stripe_service.py

Thin wrapper around the Stripe SDK. Keeps route handlers free of SDK calls.

| Function | Signature | Description |
|----------|-----------|-------------|
| `ensure_customer` | `(user_email, existing_id) → str` | Returns `existing_id` if set; otherwise creates a Stripe Customer and returns its ID. |
| `create_checkout_session` | `(customer_id, tier, success_url, cancel_url) → str` | Creates a Stripe Checkout Session in `subscription` mode and returns the hosted URL. |
| `verify_webhook` | `(payload, sig_header) → stripe.Event` | Validates the Stripe-Signature header and parses the event payload. Raises `SignatureVerificationError` on tampering. |
| `price_for_tier` | `(tier) → str` | Returns the Stripe Price ID for the given tier. Raises `ValueError` if not configured. |
| `tier_for_price` | `(price_id) → Tier \| None` | Reverse lookup: maps a Stripe Price ID back to a `Tier` enum value. Returns `None` for unknown IDs. |

---

### 5.4 email_service.py

SMTP email dispatch. If `SMTP_HOST` is not configured, calls are no-ops that log at INFO level (mock mode), making the service safe in development.

| Function | Description |
|----------|-------------|
| `send_welcome(email)` | Sent on successful registration |
| `send_subscription_activated(email, tier, amount_usd, provider)` | Sent after payment confirmation |
| `send_payment_failed(email, tier)` | Sent when Stripe webhook reports payment failure |
| `send_renewal_reminder(email, tier, days)` | Sent N days before `current_period_end` |
| `send_btc_invoice(email, tier, amount_usd, btc_amount, wallet_address, payment_id)` | Sends crypto payment instructions with wallet address and payment reference |
| `send_cancellation(email, tier)` | Sent when subscription is canceled |

---

### 5.5 notification_service.py

In-app notification persistence. All operations are async. Notifications are INSERT-only except for the `is_read` flag.

| Function | Signature | Description |
|----------|-----------|-------------|
| `create` | `(db, *, user_id, type, title, body, action_url) → Notification` | Inserts a new notification row. |
| `get_for_user` | `(db, user_id, *, unread_only, limit) → list[Notification]` | Returns notifications ordered newest-first, with optional unread filter. |
| `unread_count` | `(db, user_id) → int` | Returns count of unread notifications (up to 200). |
| `mark_read` | `(db, notification_id, user_id) → bool` | Sets `is_read=True` for a single notification; validates ownership. |
| `mark_all_read` | `(db, user_id) → None` | Batch-marks all unread notifications as read for a user. |

---

### 5.6 crypto_rate_service.py

Fetches live crypto/USD exchange rates from CoinGecko (no API key required). Used by the billing module to compute crypto invoice amounts.

| Function | Signature | Description |
|----------|-----------|-------------|
| `get_rate_usd` | `(symbol) → Optional[float]` | Queries the CoinGecko `/simple/price` endpoint. Returns `None` on network failure or unknown symbol. |
| `usd_to_crypto` | `(amount_usd, rate_usd) → float` | Converts a USD amount to crypto quantity, rounded to 8 decimal places. Raises `ValueError` if `rate_usd <= 0`. |

**Supported symbols:** `btc` → `bitcoin`, `eth` → `ethereum`, `usdt` → `tether`

---

### 5.7 agent_executor.py

Executes an `AgentPolicy` within user-defined risk limits. The entire execution is event-sourced into `AgentRun.log_json`.

| Function | Signature | Description |
|----------|-----------|-------------|
| `run_policy` | `(policy, db, lang) → AgentRun` | Main entry point. Fetches market prices, iterates symbols, evaluates each trade candidate through the Risk Engine, and either simulates (dry_run) or executes (live) approved trades. Returns the completed `AgentRun`. |

**Execution flow:**

```
run_policy(policy)
  ├── Create AgentRun with status="running"
  ├── Parse policy.symbols_json → list of symbols
  ├── Fetch live prices via crypto_discovery.get_prices_map()
  ├── For each symbol × side in policy:
  │     ├── Compute quantity = max_per_trade_usd / price
  │     ├── Build OrderCandidate (spread_pct=0.15, edge=0.5)
  │     ├── risk_engine.evaluate(candidate)
  │     ├── If approved AND dry_run: log simulated trade
  │     └── If approved AND live:
  │           ├── Load ExchangeKey, validate ownership
  │           ├── Decrypt key via Fernet
  │           ├── adapter.place_market_order()
  │           └── Log exchange_order_id + DISCLAIMER
  └── Update AgentRun: trades_attempted, trades_executed, status="completed"
```

---

### 5.8 ai_analyst.py

Market analysis via BYOK LLM. Supports Anthropic Claude and OpenAI GPT. Returns informational analysis only — never makes trading decisions.

| Function | Signature | Description |
|----------|-----------|-------------|
| `analyze` | `(user_id, db, symbols, include_whales, lang) → dict` | Orchestrates market data collection, prompt construction, LLM call, and signal extraction. Returns `{provider, model, analysis, signals, generated_at}`. Raises `ValueError` if no LLM key is configured. |

**Internal flow:**

```
analyze(user_id, ...)
  ├── Load UserLLMKey from DB → decrypt api_key
  ├── _fetch_market_data()
  │     ├── crypto_discovery.fetch_candidates(limit=20)
  │     └── whale_intelligence.fetch_signals(limit=10) [if include_whales]
  ├── _build_prompt(market_data, lang) → structured markdown prompt
  ├── _call_llm(provider, model, api_key, prompt)
  │     ├── Anthropic: anthropic.AsyncAnthropic.messages.create()
  │     └── OpenAI: openai.AsyncOpenAI.chat.completions.create()
  └── _extract_signals(raw_response)
        └── regex extract ```json [...]``` block → list[dict]
```

**Default models:** `claude-sonnet-4-6` (Anthropic), `gpt-4o-mini` (OpenAI)

---

## 6. Key Algorithms

### 6.1 Ledger Hash Chain

The `ledger_entries` table forms a cryptographically linked list. Any retroactive modification to a row — or insertion out of sequence — is detectable by re-running the verification procedure.

**Entry data canonical form** (sorted-key JSON, used for hashing):

```python
entry_data = json.dumps({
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
}, sort_keys=True)
```

**Hash computation:**

```
content       = f"{previous_hash}|{entry_data}"
entry_hash    = SHA256(content.encode("utf-8")).hexdigest()
```

**Genesis entry:** `previous_hash = "0" * 64`

**Verification algorithm (`verify_chain`):**

```
previous_hash = "0" * 64
violations = []

for entry in entries ordered by entry_number ASC:
    if entry.previous_hash != previous_hash:
        violations.append({entry_number, id, reason="chain_break"})
    
    expected_hash = SHA256(f"{previous_hash}|{entry_data(entry)}")
    if entry.entry_hash != expected_hash:
        violations.append({entry_number, id, reason="hash_mismatch"})
    
    previous_hash = entry.entry_hash

return {total_entries, violations, is_valid: len(violations) == 0}
```

---

### 6.2 Risk Engine Gates

Applied in strict order; the first failing gate returns `rejected`:

| Gate | Condition | Rejection Reason |
|------|-----------|-----------------|
| 1. Quantity | `quantity <= 0` | `risk.qty_invalid` |
| 2. Side | `side not in {"buy", "sell"}` | `risk.side_invalid` |
| 3. Data freshness | `data_is_fresh == False` | `risk.data_stale` |
| 4. Spread | `spread_pct > MAX_SPREAD_PCT (1.0%)` | `risk.spread_high` |
| 5. Edge | `expected_edge_pct <= fee_pct + slippage_pct` | `risk.edge_low` |

All gates pass → `RiskResult(status="approved", reason="risk.approved")`

Gates 4 and 5 are optional: if `spread_pct` or `expected_edge_pct` is `None`, the corresponding check is skipped.

---

### 6.3 Tier Feature Resolution

```
get_active_tier(user, db):
    sub = SELECT * FROM subscriptions WHERE user_id = user.id
    if sub is None OR sub.status != "active":
        return Tier.FREE
    return Tier(sub.tier)

has_feature(tier, feature):
    return feature in TIER_FEATURES[tier]

require_feature(feature):   # FastAPI dependency factory
    tier = await get_active_tier(...)
    if not has_feature(tier, feature):
        raise HTTP 403 with localized tier-gate message
    return tier
```

`TIER_FEATURES` in `app/core/tiers.py` is the single source of truth. Adding a new feature to a tier is a one-line change in that file.

---

## 7. Authentication and Authorization

### JWT Flow

1. `POST /api/auth/login` validates credentials via `bcrypt.checkpw`, then calls `create_access_token(user.id)`.
2. Token payload: `{"sub": user_id, "exp": utcnow + ACCESS_TOKEN_EXPIRE_MINUTES}`.
3. Algorithm: `HS256`. Secret: `SECRET_KEY` env var.
4. All protected routes declare `Depends(get_current_user)` which extracts and decodes the Bearer token, then loads the `User` row.

### Feature Gating

The `require_feature(Feature.X)` dependency is composed with `get_current_user` and `get_active_tier`. It returns `HTTP 403` with a localized message (`errors.tier_gate`) if the resolved tier lacks the feature. Because it is a FastAPI dependency, it participates in OpenAPI documentation automatically.

### Admin Gate

`require_admin` checks `user.is_admin`. Returns `HTTP 403` for non-admin users.

---

## 8. Encryption at Rest

**Library:** `cryptography.Fernet` (AES-128-CBC + HMAC-SHA256)  
**Secret:** `KEY_ENCRYPTION_SECRET` environment variable (base64-urlsafe Fernet key)

Encrypted fields:
- `exchange_keys.encrypted_api_key`
- `exchange_keys.encrypted_api_secret`
- `user_llm_keys.encrypted_api_key`

Utility functions in `app/core/security.py`:

```python
def encrypt_secret(value: str) -> str:
    return Fernet(KEY_ENCRYPTION_SECRET).encrypt(value.encode()).decode()

def decrypt_secret(token: str) -> str:
    return Fernet(KEY_ENCRYPTION_SECRET).decrypt(token.encode()).decode()
```

Encrypted values are only decrypted in-process at the moment the exchange/LLM adapter needs them. They are never serialized to API responses.

---

## 9. Tier Feature Matrix

| Feature | Free | Pro | Premium |
|---------|------|-----|---------|
| Crypto Discovery | Yes | Yes | Yes |
| Goal Planner | Yes | Yes | Yes |
| Whale Intelligence | No | Yes | Yes |
| Backtest | No | Yes (20/day) | Yes (unlimited) |
| Dry-run trading | No | Yes | Yes |
| Live Order Prep (BYOK) | No | No | Yes |
| Priority Signals | No | No | Yes |
| Trade Suggestions | No | Yes | Yes |
| Agentic Dry-Run | No | Yes | Yes |
| Agentic Live | No | No | Yes |
| AI Analysis (BYOK LLM) | No | Yes | Yes |
| Exchange Keys | 1 | 3 | Unlimited |
| Watchlist Size | 5 | 50 | Unlimited |
| Backtests/day | 0 | 20 | Unlimited |

---

## 10. Logging and Observability

`app/core/logging.py` configures two handlers:

- **File handler:** `logs/Output_YYYYMMDD_HHmmss.log` (new file per process start)
- **Console handler:** stdout

Key log events:

| Event | Level | Logger | Indicator |
|-------|-------|--------|-----------|
| Order prepared | INFO | `aurumguard.orders` | `🟢` |
| Order confirmed + sent | INFO | `aurumguard.orders` | `🟢` |
| Order canceled | INFO | `aurumguard.orders` | `🔴` |
| Email sent | INFO | `aurumguard.email` | `🟢` |
| Email failed | ERROR | `aurumguard.email` | `🔴` |
| Agent run step | INFO/WARN | `aurumguard.agent` | — |
| Agent run exception | ERROR | `aurumguard.agent` | — |
| Crypto rate fetch failure | WARNING | `aurumguard.crypto_rate` | — |

---

## 11. Compliance Boundaries

### Two-Phase Order Flow

The `/prepare` → `/confirm` boundary is the product's core legal design. `/prepare` runs the Risk Engine and stores the candidate order but **never calls any exchange**. `/confirm` sends to the exchange **only if** all three conditions hold simultaneously:

1. `risk_status == "approved"`
2. `payload.confirmed == true` (explicit human action)
3. `expires_at > utcnow()` (TTL not exceeded, default 5 minutes)

This sequence ensures that the user — not the software — makes the final trading decision.

### BYOK Exchange Keys

Exchange API keys are never used for withdrawal operations. This is enforced by convention (documented in onboarding and in the model docstring) and by limiting key permissions at the exchange account level. The platform never requests or stores keys with `withdraw` scope.

### Agentic Live Mode and MiCA/MiFID

`agent_executor.py` includes an explicit legal disclaimer appended to every live-mode log entry:

> "DISCLAIMER: This trade was executed automatically within the user-defined policy parameters. AurumGuard is an analysis tool — automated execution is performed strictly within limits set by the account holder."

`AGENTIC_LIVE` is gated to Premium only. Any future expansion of automated execution scope requires legal review under EU MiCA and MiFID II investment services rules.

### Ledger Immutability

`ledger_entries` rows are INSERT-only at the application layer. The SHA-256 hash chain provides cryptographic evidence of tampering if rows are modified or deleted at the database layer. The `/admin/billing/ledger/verify` endpoint exposes chain integrity checks to administrators.
