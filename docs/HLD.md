# AurumGuard AI Trading Platform — High-Level Design (HLD)

> **Version:** 1.0  
> **Date:** 2026-06-10  
> **Status:** Draft

---

## Sommario Esecutivo (Executive Summary)

AurumGuard is a SaaS AI-powered crypto trading analysis and signals platform built for retail and professional traders. It surfaces market signals, risk-managed order previews, and agentic analysis while remaining fully compliant with EU MiCA (Markets in Crypto-Assets) regulation.

The central legal and architectural guarantee is the **two-phase order flow**: every potential trade is first *prepared* (validated by the Risk Engine, no exchange contact) and only then *confirmed* by an explicit user action. AurumGuard never sends orders autonomously. This keeps the product firmly in the "analysis and signals" category and outside the "portfolio management" category that would require a separate MiFID II / MiCA license.

The platform follows a three-tier SaaS model (Free / Pro / Premium) with Bring-Your-Own-Keys (BYOK) for both exchange credentials and LLM providers. All exchange keys are encrypted at rest with Fernet symmetric encryption; LLM keys follow the same pattern.

**Technology summary:**
- **Backend:** Python 3.11+, FastAPI, async SQLAlchemy 2.0, aiosqlite (SQLite dev) / PostgreSQL (prod), Alembic migrations
- **Frontend:** React 18, TypeScript, Vite, TailwindCSS, react-query, react-i18next (8 languages)
- **External services:** Stripe (payments), CoinGecko (crypto rates), Anthropic Claude / OpenAI (LLM), exchange adapters (Binance, Kraken, Coinbase, Alpaca — currently stubs)

---

## Contesto di Sistema (System Context) — C4 Level 1

The diagram below shows AurumGuard as a black box and its relationships with external actors and systems.

```mermaid
C4Context
  title AurumGuard — System Context (C4 L1)

  Person(user, "Trader / User", "Retail or professional crypto trader using the web interface.")
  Person(admin, "Platform Admin", "Manages users, plans, revenue, and ledger via admin panel.")

  System(aurumguard, "AurumGuard Platform", "SaaS AI crypto analysis and signals. Two-phase order prep. BYOK exchange keys and LLM keys.")

  System_Ext(stripe, "Stripe", "Subscription billing, checkout sessions, and webhook events.")
  System_Ext(exchanges, "Crypto Exchanges", "Binance, Kraken, Coinbase, Alpaca. Receive orders only after explicit user confirmation.")
  System_Ext(llm, "LLM Providers", "Anthropic Claude and OpenAI. Called for AI market analysis and agentic dry-run or live suggestions.")
  System_Ext(coingecko, "CoinGecko API", "Real-time BTC, ETH, and altcoin market rates used for spread checks and crypto invoicing.")
  System_Ext(smtp, "SMTP / Email", "Transactional emails: invoices, confirmations, notifications.")

  Rel(user, aurumguard, "Uses", "HTTPS / REST + React SPA")
  Rel(admin, aurumguard, "Administers", "HTTPS / Admin REST API")
  Rel(aurumguard, stripe, "Creates checkout sessions, processes webhooks", "HTTPS")
  Rel(aurumguard, exchanges, "Sends confirmed orders only", "Exchange REST APIs")
  Rel(aurumguard, llm, "Requests market analysis", "HTTPS / SDK (user BYOK key)")
  Rel(aurumguard, coingecko, "Fetches live crypto rates", "HTTPS")
  Rel(aurumguard, smtp, "Sends transactional email", "SMTP/TLS")
```

---

## Architettura dei Container (Container Architecture) — C4 Level 2

```mermaid
C4Container
  title AurumGuard — Container Diagram (C4 L2)

  Person(user, "User / Admin")

  Container(spa, "React SPA", "React 18, TypeScript, Vite, TailwindCSS", "Web interface served as static assets. Communicates exclusively via REST API. Supports 8 languages via react-i18next.")
  Container(api, "FastAPI Backend", "Python 3.11, FastAPI, async SQLAlchemy 2.0", "All business logic, auth, risk engine, services. Exposes 15 route groups under /api/.")
  ContainerDb(db, "Database", "SQLite (dev) / PostgreSQL (prod)", "16 tables. Managed by Alembic migrations. Accessed via async SQLAlchemy sessions.")

  System_Ext(stripe, "Stripe")
  System_Ext(exchanges, "Exchange APIs")
  System_Ext(llm, "LLM APIs")
  System_Ext(coingecko, "CoinGecko")
  System_Ext(smtp, "SMTP")

  Rel(user, spa, "Browses", "HTTPS")
  Rel(spa, api, "API calls", "HTTPS / JSON REST")
  Rel(api, db, "Reads and writes", "async SQLAlchemy / SQL")
  Rel(api, stripe, "Checkout, webhook", "HTTPS / stripe-python")
  Rel(api, exchanges, "Confirmed orders only", "Exchange SDKs / REST")
  Rel(api, llm, "Analysis requests", "anthropic / openai SDKs")
  Rel(api, coingecko, "Rate lookups", "HTTPS")
  Rel(api, smtp, "Email dispatch", "SMTP")
```

---

## Architettura dei Componenti (Component Architecture)

### Backend Module Map

| Layer | Module / File | Responsibility |
|---|---|---|
| Entry point | `app/main.py` | FastAPI app factory, CORS, rate limiting (slowapi), lifespan |
| Config | `app/core/config.py` | Pydantic Settings, env vars |
| Database | `app/core/database.py` | Async engine, session factory, `init_db()` |
| Security | `app/core/security.py` | Password hashing (bcrypt), JWT encode/decode, Fernet key encryption |
| Tiers | `app/core/tiers.py` | `TIER_FEATURES`, `TIER_LIMITS` — single source of truth |
| Dependencies | `app/api/deps.py` | `get_current_user`, `get_active_tier`, `require_feature()` factory |
| Logging | `app/core/logging.py` | Structured file + console logging with emoji indicators |
| Risk Engine | `app/services/risk_engine.py` | Pure sync validation of `OrderCandidate` |
| Ledger | `app/services/ledger_service.py` | SHA-256 hash-chain ledger entries |
| Stripe | `app/services/stripe_service.py` | Checkout session creation, webhook handling |
| Crypto Rate | `app/services/crypto_rate_service.py` | CoinGecko rate fetching |
| Agent Executor | `app/services/agent_executor.py` | Runs `AgentPolicy` (dry-run or live) |
| AI Analyst | `app/services/ai_analyst.py` | Calls LLM APIs with market context |
| Email | `app/services/email_service.py` | SMTP dispatch (mock if unconfigured) |
| Notifications | `app/services/notification_service.py` | In-app notification creation and delivery |
| Routes | `app/api/routes/` | 15 route modules (see API section below) |
| Adapters | `app/adapters/` | Exchange adapter stubs (Binance, Kraken, Coinbase, Alpaca) |

### API Route Groups

| Prefix | Key Endpoints |
|---|---|
| `/api/auth` | `POST /login`, `POST /register`, `GET /me` |
| `/api/subscriptions` | `GET /me`, `GET /plans`, `GET /current-tier` |
| `/api/billing` | `POST /checkout`, `POST /checkout/crypto`, `POST /webhook`, `GET /providers` |
| `/api/exchange-keys` | CRUD for BYOK exchange credentials |
| `/api/orders` | `POST /prepare`, `POST /confirm`, `GET /` |
| `/api/signals` | `GET /crypto-discovery`, `GET /whale-intelligence` |
| `/api/goals` | CRUD for trading goals |
| `/api/backtest` | `POST /run` |
| `/api/suggestions` | `GET /` AI trade suggestions |
| `/api/agent` | Policy CRUD + `POST /run` |
| `/api/ai-analysis` | LLM key CRUD + `POST /analyze` |
| `/api/referral` | `GET /stats` |
| `/api/notifications` | CRUD + `GET /unread-count` |
| `/api/admin` | Stats, users, orders, revenue |
| `/api/admin/billing` | Plans, wallets, payments, ledger (verify, export) |
| `/api/public` | Public landing page data |

---

## Flusso degli Ordini (Order Flow)

This sequence diagram captures the critical two-phase flow that is the core legal boundary of the product. No exchange contact occurs during `/prepare`.

```mermaid
sequenceDiagram
  actor User
  participant FE as React SPA
  participant API as FastAPI Backend
  participant RE as Risk Engine
  participant PD as _PENDING dict (in-memory)
  participant EA as Exchange Adapter

  User->>FE: Fills order form (symbol, side, qty)
  FE->>API: POST /api/orders/prepare
  API->>RE: validate(OrderCandidate)
  RE-->>API: RiskResult {status, reason}
  API->>PD: Store pending order with UUID
  API-->>FE: OrderPreview {id, risk_status, estimated_price, reason}
  FE-->>User: Shows preview and risk verdict

  alt risk_status == "approved"
    User->>FE: Clicks "Confirm Order"
    FE->>API: POST /api/orders/confirm {order_id, confirmed: true}
    API->>PD: Retrieve pending order
    API->>EA: send_order(OrderCandidate)
    EA-->>API: ExchangeResponse {exchange_order_id, status}
    API-->>FE: Order result
    FE-->>User: Success / failure notification
  else risk_status == "rejected"
    FE-->>User: Shows rejection reason, no confirm button
  end
```

> **Design note:** `_PENDING` is currently an in-memory dict. A future migration to Redis with TTL is tracked in the README TODO list. The interface contract does not change.

---

## Flusso di Pagamento Crypto (Crypto Payment Flow)

AurumGuard supports on-chain crypto payments (BTC, ETH, USDT) as an alternative to Stripe. The admin manually confirms receipt before the subscription is activated.

```mermaid
sequenceDiagram
  actor User
  participant FE as React SPA
  participant API as FastAPI Backend
  participant CG as CoinGecko API
  participant DB as Database
  participant Email as Email Service
  actor Admin

  User->>FE: Selects "Pay with BTC" for Pro plan
  FE->>API: POST /api/billing/checkout/crypto {plan, currency: "BTC"}
  API->>CG: GET /simple/price?ids=bitcoin&vs_currencies=usd
  CG-->>API: {bitcoin: {usd: 67000}}
  API->>DB: INSERT Payment {amount_usd, amount_crypto, wallet_address, status: "pending"}
  API-->>FE: {wallet_address, amount_btc, expires_at}
  FE-->>User: Show payment instructions and QR code
  User->>User: Sends BTC to wallet address

  Admin->>API: POST /api/admin/billing/payments/{id}/confirm
  API->>DB: UPDATE Payment {status: "confirmed"}
  API->>DB: INSERT/UPDATE Subscription {tier: PRO, active: true}
  API->>DB: INSERT LedgerEntry (chained SHA-256 hash)
  API->>Email: Send invoice and activation confirmation
  Email-->>User: Invoice email
  API-->>Admin: Confirmation response
```

---

## Catena di Hash del Ledger (Ledger Hash Chain)

The ledger provides an immutable, tamper-evident audit trail of all financial events. Each entry's hash is derived from the content of that entry plus the hash of the preceding entry, forming a cryptographic chain.

```mermaid
flowchart LR
  subgraph Entry 0 ["LedgerEntry #0 (genesis)"]
    direction TB
    E0D["event_type: subscription_created\namount: 29.00\nuser_id: 1\nprevious_hash: 0000..."]
    E0H["entry_hash: SHA256(prev_hash + entry_data)\n= a3f7..."]
    E0D --> E0H
  end

  subgraph Entry 1 ["LedgerEntry #1"]
    direction TB
    E1D["event_type: payment_confirmed\namount: 29.00\nuser_id: 1\nprevious_hash: a3f7..."]
    E1H["entry_hash: SHA256(a3f7... + entry_data)\n= b91c..."]
    E1D --> E1H
  end

  subgraph Entry 2 ["LedgerEntry #2"]
    direction TB
    E2D["event_type: subscription_renewed\namount: 29.00\nuser_id: 1\nprevious_hash: b91c..."]
    E2H["entry_hash: SHA256(b91c... + entry_data)\n= d44e..."]
    E2D --> E2H
  end

  E0H -- "previous_hash" --> E1D
  E1H -- "previous_hash" --> E2D

  style E0H fill:#2d6a4f,color:#fff
  style E1H fill:#2d6a4f,color:#fff
  style E2H fill:#2d6a4f,color:#fff
```

Any modification to a past entry invalidates all subsequent hashes. The `/api/admin/billing/ledger/verify` endpoint walks the chain and reports the first broken link.

---

## Feature Gating (Tier Resolution)

Every protected route depends on `require_feature()` — a FastAPI dependency factory defined in `app/api/deps.py`. `TIER_FEATURES` and `TIER_LIMITS` in `app/core/tiers.py` are the single source of truth.

```mermaid
flowchart TD
  REQ["Incoming API Request"]
  AUTH["get_current_user()\nJWT → User row"]
  TIER["get_active_tier()\nQuery Subscription table\nFallback → FREE if none"]
  CHECK{"Feature in\nTIER_FEATURES[tier]?"}
  PASS["Inject tier into route handler\nContinue request"]
  FAIL["Return HTTP 403\n{detail: 'Upgrade to PRO/PREMIUM\nto access this feature'}"]

  REQ --> AUTH --> TIER --> CHECK
  CHECK -- "Yes" --> PASS
  CHECK -- "No" --> FAIL

  subgraph TIER_FEATURES
    F["FREE: CryptoDiscovery, GoalPlanner"]
    P["PRO: + WhaleIntelligence, Backtest,\nDryRun, TradeSuggestions,\nAgenticDryRun, AIAnalysis"]
    PR["PREMIUM: + LiveOrderPrep,\nPrioritySignals, AgenticLive"]
  end

  TIER -.->|"resolved tier"| CHECK
  TIER_FEATURES -.->|"lookup"| CHECK
```

---

## Esecuzione dell'Agente (Agent Execution Flow)

The agent executor allows Pro/Premium users to define an `AgentPolicy` — a set of rules (symbol, thresholds, action) that the executor evaluates against live market data. Dry-run policies log intent; live policies submit to the confirm flow.

```mermaid
flowchart TD
  TRIG["POST /api/agent/run\n{policy_id}"]
  AUTH2["require_feature(AgenticDryRun\nor AgenticLive)"]
  LOAD["Load AgentPolicy from DB\n{symbol, side, qty, thresholds, mode}"]
  PRICE["crypto_rate_service.py\nFetch live price from CoinGecko"]
  BUILD["Build OrderCandidate\nfrom policy + live price"]
  RISK["risk_engine.validate(OrderCandidate)\n→ RiskResult"]

  RISK --> DECISION{"RiskResult.status?"}

  DECISION -- "rejected" --> LOGREJ["Log rejection reason\nINSERT AgentRun {status: rejected}"]
  DECISION -- "approved + dry_run" --> LOGDR["Log simulated order\nINSERT AgentRun {status: dry_run_ok}"]
  DECISION -- "approved + live" --> CONFIRM["ExchangeAdapter.send_order()\nRequires BYOK key present"]
  CONFIRM --> LOGLN["INSERT AgentRun {status: live_sent}\nINSERT Order record"]

  TRIG --> AUTH2 --> LOAD --> PRICE --> BUILD --> RISK

  style LOGREJ fill:#c1121f,color:#fff
  style LOGDR fill:#e9c46a,color:#333
  style LOGLN fill:#2d6a4f,color:#fff
```

---

## Architettura dei Dati (Data Architecture)

### Database Tables (16 tables)

| Table | Purpose |
|---|---|
| `users` | Core identity, email, hashed password, referral code |
| `subscriptions` | Active tier, billing period, Stripe subscription ID |
| `exchange_keys` | BYOK exchange credentials (Fernet-encrypted) |
| `orders` | Historical order records (prepared and confirmed) |
| `goals` | User-defined trading goals |
| `subscription_events` | Audit log of subscription lifecycle events |
| `referrals` | Referral links, referrer/referee mapping, reward state |
| `agent_policies` | Named agentic trading rules per user |
| `agent_runs` | Execution log for every agent policy run |
| `user_llm_keys` | BYOK LLM API keys (Fernet-encrypted) |
| `payments` | Payment records (Stripe and crypto channels) |
| `ledger_entries` | Immutable hash-chain financial audit ledger |
| `plan_prices` | Admin-configurable plan pricing |
| `wallet_configs` | Platform crypto wallet addresses per currency |
| `notifications` | In-app notification records |
| `alembic_version` | Schema migration version tracking |

### Entity Relationships (abbreviated)

```
users 1──* subscriptions
users 1──* exchange_keys
users 1──* orders
users 1──* goals
users 1──* agent_policies
users 1──* user_llm_keys
users 1──* payments
users 1──* notifications
agent_policies 1──* agent_runs
subscriptions *──1 plan_prices
payments *──1 wallet_configs
payments 1──1 ledger_entries (financial events)
```

---

## Architettura della Sicurezza (Security Architecture)

### Authentication and Authorization

- **JWT tokens** (pyjwt): short-lived access tokens, signed with `SECRET_KEY`. `get_current_user` dependency validates signature and expiry on every protected request.
- **Password hashing**: bcrypt via `passlib`. Passwords are never stored in plaintext.
- **Tier-based authorization**: `require_feature()` dependency runs on every feature-gated route. Tier resolution is always live from the database — no caching of tier in the JWT.

### Secrets and Key Management

- **Exchange API keys**: Fernet symmetric encryption using `KEY_ENCRYPTION_SECRET` from environment. Keys are decrypted in memory only when an order is being confirmed.
- **LLM API keys**: Same Fernet pattern as exchange keys. Keys belong to the user (`user_llm_keys` table); the platform never stores or transmits them to third parties beyond the intended LLM call.
- **Withdrawal permissions**: Exchange keys must never be granted withdrawal permissions. This is a compliance boundary enforced by convention and documented in onboarding flows.

### Transport and Infrastructure

- All external communication over HTTPS/TLS.
- Stripe webhook payloads verified using the `STRIPE_WEBHOOK_SECRET` (Stripe signature header check).
- **Rate limiting**: slowapi applied globally at the FastAPI application level to mitigate brute-force and abuse.
- Admin routes require both valid JWT and an admin flag on the `users` row.

### Financial Audit Trail

The SHA-256 hash-chain ledger ensures that all financial events (subscription activations, payments, renewals) are tamper-evident. The verify endpoint allows compliance officers to confirm chain integrity at any time.

---

## Decisioni Architetturali Chiave (Key Design Decisions)

| Decision | Rationale |
|---|---|
| Two-phase `prepare` / `confirm` order flow | EU MiCA compliance: keeps AurumGuard as an analysis tool, not a portfolio manager. Exchange calls are only ever made after explicit user confirmation in the `confirm` handler. |
| BYOK for exchange and LLM keys | Reduces platform liability. AurumGuard never holds active exchange credentials for automated use; keys are user-owned and user-controlled. |
| Pure synchronous Risk Engine | Simplifies testing (no mocks required), ensures deterministic validation, and prevents I/O side effects from creeping into risk calculations. |
| `TIER_FEATURES` / `TIER_LIMITS` as single source of truth | One-line changes to tier configuration propagate everywhere via the dependency injection system. No scattered feature flags. |
| Fernet encryption for credentials at rest | Industry-standard symmetric encryption with built-in key rotation support. `KEY_ENCRYPTION_SECRET` can be rotated by re-encrypting stored values. |
| In-memory `_PENDING` dict (current) | Acceptable for MVP; acknowledged technical debt. Future: Redis with TTL eliminates memory leakage and supports horizontal scaling without sticky sessions. |
| Alembic for schema migrations | Replaces the initial `create_all` approach. Enables safe zero-downtime schema changes in production PostgreSQL. |
| Async SQLAlchemy 2.0 throughout | Enables non-blocking I/O for all database operations, critical for FastAPI's event loop model under concurrent request load. |

---

## Considerazioni sulla Scalabilità (Scalability Considerations)

### Current State (MVP / Single Instance)

- SQLite + aiosqlite for local development.
- `_PENDING` dict is process-local — works correctly on a single-process server.
- Email service mocks gracefully when SMTP is not configured.
- Exchange adapters are stubs — no real exchange traffic.

### Path to Production Scale

| Concern | Current | Target |
|---|---|---|
| Database | SQLite | PostgreSQL (async asyncpg driver), connection pooling |
| Pending orders | In-memory dict | Redis with key TTL (e.g. 5 minutes) |
| Background jobs (agent runs, email) | Synchronous in-request | Celery or ARQ task queue with Redis broker |
| Horizontal scaling | Single uvicorn process | Multiple uvicorn workers behind Nginx; stateless once Redis handles session state |
| Exchange adapters | Stubs returning mock data | Real SDK integrations per exchange, circuit breakers |
| LLM calls | Direct HTTP in-request | Async background task with result callback / webhook |
| Rate limiting | slowapi (in-process) | Shared Redis-backed rate limit store for multi-instance deployments |
| Monitoring | File logs | Structured JSON logs + APM (e.g., Sentry, Datadog) |

### Deployment (Current)

The repository includes a `Dockerfile` and `fly.toml` for deployment on [Fly.io](https://fly.io), with a `docker-entrypoint.sh` that runs Alembic migrations before starting the uvicorn server. This provides zero-downtime schema migrations on each deploy.

---

## Glossario (Glossary)

| Term | Definition |
|---|---|
| BYOK | Bring Your Own Keys — users supply their own exchange API credentials and LLM API keys |
| MiCA | EU Markets in Crypto-Assets Regulation — defines legal categories for crypto services |
| OrderCandidate | Dataclass carrying all parameters of a prospective trade, passed to the Risk Engine |
| RiskResult | Return value of the Risk Engine: `{status: approved|rejected, reason: str}` |
| OrderPreview | API response from `/prepare`: includes `risk_status`, estimated price, and a pending order UUID |
| AgentPolicy | User-configured set of rules (symbol, thresholds, mode) that the agent executor evaluates |
| AgentRun | Execution record of a single agent policy evaluation |
| LedgerEntry | Single immutable record in the hash-chain financial audit trail |
| Fernet | Symmetric authenticated encryption from the Python `cryptography` library |
| Tier | Subscription level: FREE, PRO ($29/mo), or PREMIUM ($99/mo) |

---

*Document maintained by the AurumGuard maintainers. For questions, open an issue at https://github.com/ScientistMe/aurumguard/issues.*
