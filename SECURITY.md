# Security Policy

AurumGuard handles exchange API keys and payment flows, so security reports matter a lot to us.

## Reporting a vulnerability

**Please don't open a public issue.** Use GitHub's private reporting instead:
**Security → Report a vulnerability** on this repository
(https://github.com/ScientistMe/aurumguard/security/advisories/new).

Include steps to reproduce, the affected version or commit, and the impact. You'll get a response
within 7 days.

## Scope highlights

- Encryption at rest of exchange and LLM API keys (Fernet)
- Any path that sends an order without going through `prepare` → `confirm`
- Integrity of the ledger hash chain (`app/services/ledger_service.py`)
- Auth / JWT handling and tier-gating bypasses

## Operator reminders

- Never commit `.env`. Generate a fresh `SECRET_KEY` and `KEY_ENCRYPTION_SECRET` for every deployment.
- Create exchange API keys with **trade-only** permissions, never withdrawals.
