# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Setup (Python 3.11+)
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
# → paste output into KEY_ENCRYPTION_SECRET in .env

# Create DB tables (run once)
python -c "import asyncio; from app.core.database import init_db; asyncio.run(init_db())"

# Run dev server
uvicorn app.main:app --reload

# Seed account demo (free/pro/premium @test.com, password123) — idempotente
python scripts/seed_demo.py

# Tests
pytest -q
pytest -q tests/test_core.py::test_approve_valido   # single test
```

Interactive API docs: http://localhost:8000/docs

## Architecture

**SaaS 3-tier (Free / Pro / Premium) + Bring-Your-Own-Keys.** Users connect their own exchange API keys and must explicitly confirm every order before anything is sent to an exchange. This two-phase boundary (`/prepare` → `/confirm`) is the core legal design of the product — preserve it.

### Feature gating

`app/core/tiers.py` is the **single source of truth** for which features each tier unlocks (`TIER_FEATURES`) and quantitative limits (`TIER_LIMITS`). Adding or changing a limit is one line here. Routes consume this via the `require_feature(Feature.X)` dependency factory in `app/api/deps.py`, which returns `403` with a tier upgrade message if the user's active tier lacks the feature.

Active tier resolution (`get_active_tier` in `deps.py`): looks up the `Subscription` row; falls back to `Tier.FREE` if no active subscription exists.

### Order flow

`app/api/routes/orders.py`:
1. `POST /api/orders/prepare` — builds an `OrderCandidate`, runs it through the Risk Engine, stores the result in the in-memory `_PENDING` dict, returns an `OrderPreview`. **No exchange call.**
2. `POST /api/orders/confirm` — only if `risk_status == "approved"` and the user sends `confirmed: true` does the adapter call happen. **The adapter stub is the only place exchange sends should ever be added.**

`_PENDING` is an in-memory dict — a known placeholder for DB/Redis with TTL (tracked in README TODO list).

### Risk Engine

`app/services/risk_engine.py` — pure, synchronous, no I/O. Takes an `OrderCandidate` dataclass, returns `RiskResult(status, reason)`. Gates: quantity > 0, valid side, fresh data, spread ≤ `MAX_SPREAD_PCT` (1%), edge > fee+slippage. All thresholds are module-level constants, intended to become per-user risk-profile config later.

### Exchange keys (BYOK)

`app/api/routes/exchange_keys.py` — keys are encrypted at rest using Fernet (`KEY_ENCRYPTION_SECRET` env var). Supported exchanges: `binance`, `kraken`, `coinbase`, `alpaca`. Per-tier limit enforced at creation via `TIER_LIMITS["exchange_keys"]`. Keys must never have withdrawal permissions (enforced by convention, not code).

### Auth

JWT via `pyjwt`. `app/core/security.py` handles hashing and token encode/decode. `app/api/deps.py` exposes `get_current_user` and `get_active_tier` as injectable FastAPI dependencies.

### Database

Async SQLAlchemy 2.0 + aiosqlite. Schema managed via `Base.metadata.create_all` — **no Alembic yet**. Three tables: `users`, `subscriptions`, `exchange_keys`. `app/core/database.py` exposes `get_db` as a FastAPI dependency and `init_db()` for one-shot table creation.

### Signals

`app/api/routes/signals.py` — endpoints are feature-gated stubs. Real crypto discovery and whale intelligence engines are not implemented; they are marked with `TODO` comments and belong in `app/adapters/`.

### Logging

`app/core/logging.py` — writes to `logs/Output_YYYYMMDD_HHmmss.log` and console. Uses 🟢/🔴 indicators for start/stop and key order events.

### Billing & Ledger (added 2026-06-10)

`app/api/routes/admin_billing.py` — admin-only endpoints for plan pricing, wallet/provider config, payment management, and ledger export.

`app/services/ledger_service.py` — **immutable ledger with SHA-256 hash chain**. Every revenue/refund event is inserted as a `LedgerEntry`; the `verify_chain()` function detects any tampering. Never UPDATE or DELETE rows in `ledger_entries`.

`app/services/email_service.py` — SMTP email; mocked (log-only) when `SMTP_HOST` is not set in `.env`.

`app/services/notification_service.py` — in-app notifications; only `is_read` is ever updated.

`app/services/crypto_rate_service.py` — fetches BTC/ETH rates from CoinGecko (no API key needed).

### Notifications

`app/api/routes/notifications.py` — authenticated user endpoints for in-app notifications. The `NotificationBell` component in the frontend polls `GET /api/notifications/unread-count` every 30 seconds.

## Key constraints

- The `prepare` → `confirm` two-phase order flow must never be bypassed. Exchange sends belong only inside the `confirm` handler, after explicit user confirmation.
- Exchange keys must never include withdrawal permissions — this is a legal/compliance boundary, not just a best practice.
- This product is an **analysis and signals tool**, not a portfolio manager. Any feature that could be interpreted as automated trading on behalf of the user requires legal review (EU MiCA / investment services rules).
- **Never UPDATE or DELETE rows in `ledger_entries`**. The immutability of the ledger is a legal requirement for tax and audit purposes.
- Crypto payments (BTC/ETH/USDT) are confirmed manually by an admin via `PATCH /api/admin/billing/payments/{id}/confirm`. No automated on-chain monitoring is implemented yet.

## Documentation maintenance (MANDATORY)

**Every time code is added or changed, the relevant documentation files in `docs/` must be updated in the same session.** Do not defer documentation to a later task.

| Document | Update when… |
|---|---|
| `docs/HLD.md` | Architecture changes, new services, new integrations, infrastructure changes |
| `docs/LLD.md` | New DB tables/columns, new API endpoints, new services, algorithm changes |
| `docs/FUNCTIONAL.md` | New features, changed business rules, tier feature changes, new user flows |
| `docs/USER_GUIDE.md` | Any change that affects what the user sees or does |
| `docs/PITCH.md` | New features that strengthen the investment case, pricing changes, market changes (private: git-ignored, never publish) |

Rules:
- Update **only the affected sections** — do not rewrite the entire document.
- Keep Mermaid diagrams in `HLD.md` in sync with the actual architecture.
- After adding a new API endpoint, add it to the endpoint table in `LLD.md`.
- After adding a new DB table or column, update the ER diagram and schema table in `LLD.md`.
- After adding a new tier feature, update the feature matrix in `FUNCTIONAL.md`.
