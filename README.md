<div align="center">

<img src="docs/assets/banner.svg" alt="AurumGuard: AI crypto trading intelligence, you stay in control" width="100%"/>

# AurumGuard

### The self-hosted AI copilot for crypto traders that never trades behind your back.

Whale tracking · AI market analysis · backtesting · risk engine · 9 exchanges · 8 languages.<br/>
**You approve every order, or the exact rules an agent must follow.** No black box. No withdrawal keys. Ever.

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
[![Commercial license](https://img.shields.io/badge/Commercial-license_available-e0a82e.svg)](COMMERCIAL-LICENSE.md)
[![Tests](https://github.com/ScientistMe/aurumguard/actions/workflows/tests.yml/badge.svg)](https://github.com/ScientistMe/aurumguard/actions/workflows/tests.yml)
![Python](https://img.shields.io/badge/Python-3.9%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_18-61DAFB?logo=react&logoColor=black)
[![GitHub stars](https://img.shields.io/github/stars/ScientistMe/aurumguard?style=social)](https://github.com/ScientistMe/aurumguard/stargazers)

[**Quick start**](#-quick-start) · [**Features**](#-features) · [**How it works**](#-how-it-works) · [**Docs**](docs/) · [**Commercial license**](COMMERCIAL-LICENSE.md)

</div>

---

## 🤔 Why AurumGuard?

Most crypto bots ask you to hand over the keys and trust a black box. When a trade goes wrong,
you can't see why it happened.

AurumGuard does it differently:

| Typical trading bot | **AurumGuard** |
|---|---|
| Executes trades automatically | **Prepares** orders. **You** confirm them, or set the exact policy an agent follows |
| Opaque strategy | Every signal and risk decision comes with a plain-language reason |
| Your keys on their servers | **Self-hosted**, keys **encrypted at rest** (Fernet) |
| Often wants broad API permissions | Trade-only keys. **Withdrawals are never requested** |
| You pay for their AI usage | **Bring your own LLM key** (Claude or OpenAI) |
| Can't audit what happened | **Tamper-evident ledger** with a SHA-256 hash chain |

> Built with the EU **MiCA** era in mind: AurumGuard is an *analysis and signals* tool, and the human always makes the final call.

## ✨ Features

- 🐋 **Whale Intelligence**: spot whale-like accumulation and distribution through volume and price anomalies
- 🔭 **Crypto Discovery**: surface trending and emerging assets early
- 🤖 **AI Market Analyst**: LLM-powered analysis with your own Claude or OpenAI key
- 🛡️ **Risk Engine**: every order is gated on spread, data freshness, fees and slippage vs. expected edge
- ✅ **Two-phase orders**: `prepare` → review → `confirm`. Nothing reaches the exchange without your click
- 📈 **Backtesting & dry-run**: test strategies before you risk a cent
- 🧠 **Agent mode**: dry-run an agent inside limits *you* define. Live mode is opt-in and every trade still passes the Risk Engine
- 🎯 **Goal planner**, **watchlist alerts**, **news with sentiment**, **portfolio view**
- 🧾 **Tax report**: P&L export for your accountant
- 🔌 **9 exchanges / brokers**: Binance, Coinbase, Kraken, OKX, Bybit, KuCoin, Bitfinex, Alpaca, Interactive Brokers
- 🌍 **8 languages**: EN, IT, DE, FR, ES, RU, JA, ZH
- 💳 **SaaS-ready**: Free / Pro / Premium tiers, Stripe, PayPal and crypto (BTC/ETH/USDT) payments, admin panel, referrals, notifications

## 🚀 Quick start

```bash
git clone https://github.com/ScientistMe/aurumguard.git && cd aurumguard

# Backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
# ↑ paste the output into KEY_ENCRYPTION_SECRET in .env

alembic upgrade head
python scripts/seed_demo.py           # demo users: free@test.com / pro@test.com / premium@test.com, password123
uvicorn app.main:app --reload         # API docs → http://localhost:8000/docs

# Frontend (in a second terminal)
cd frontend && npm install && npm run dev   # → http://localhost:5173
```

**Docker** (builds the frontend too):

```bash
docker build -t aurumguard .
docker run -p 8080:8080 --env-file .env aurumguard   # → http://localhost:8080
```

## 🧭 How it works

```mermaid
flowchart LR
    U([You]) -->|1. ask for a trade| P[POST /orders/prepare]
    P --> R{Risk Engine}
    R -->|rejected + reason| U
    R -->|approved| V[Order preview]
    V -->|2. you review & confirm| C[POST /orders/confirm]
    C --> X[(Exchange<br/>your own API key)]
```

The `prepare` step never touches an exchange. Only `confirm`, after your explicit approval,
calls the exchange adapter. This two-phase boundary is the core design of the product.

**Stack:** FastAPI · async SQLAlchemy 2.0 · Alembic · SQLite / PostgreSQL · React 18 · TypeScript · Vite · Tailwind · Stripe

Deep dives: [High-level design](docs/HLD.md) · [Low-level design](docs/LLD.md) · [Functional spec](docs/FUNCTIONAL.md) · [User guide (IT)](docs/USER_GUIDE.md)

## 🗺️ Roadmap

- [ ] Live market data providers for Discovery & Whale engines
- [ ] Testnet/paper trading for every adapter
- [ ] Automated on-chain payment verification
- [ ] Redis-backed pending orders with TTL
- [ ] Per-user risk profiles
- [ ] Mobile-friendly PWA

Got an idea? [Open a feature request](https://github.com/ScientistMe/aurumguard/issues/new?template=feature_request.yml).

## 🤝 Contributing

PRs are welcome, especially **new exchange adapters**, **translations** and **tests**.
Read [CONTRIBUTING.md](CONTRIBUTING.md) first: a few product boundaries are non-negotiable.

If AurumGuard is useful to you, **a ⭐ helps a lot**: it's how other traders find the project.

## ⚖️ License

AurumGuard is **dual-licensed**:

- **[GNU AGPL-3.0](LICENSE)**: free and open source. If you run a modified version as a network
  service, you must publish your source code under the same license.
- **[Commercial license](COMMERCIAL-LICENSE.md)**: for companies that want to use AurumGuard in
  closed-source products or SaaS without the AGPL obligations.
  [Request one here](https://github.com/ScientistMe/aurumguard/issues/new?template=commercial-license.yml).

## ⚠️ Disclaimer

AurumGuard is software for **analysis and information only**. It is **not financial advice** and makes
no promise of returns. Crypto trading carries a high risk of loss. You alone are responsible for your
trades and for complying with the laws of your jurisdiction (for example EU MiCA / MiFID II).
If you run AurumGuard as a service for others, get legal advice first.
