# Contributing to AurumGuard

Thanks for helping! Bug reports, docs fixes, new exchange adapters and translations are all welcome.

## Quick start

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # then set SECRET_KEY and KEY_ENCRYPTION_SECRET
pytest -q                       # all tests must pass
```

Frontend: `cd frontend && npm install && npm run dev`.

## Ground rules (please read: they are product boundaries, not style preferences)

1. **Never bypass the `prepare` → `confirm` order flow.** Exchange sends belong only inside the
   `confirm` handler, after an explicit user confirmation.
2. **Never request withdrawal permissions** on exchange API keys.
3. **Never UPDATE or DELETE rows in `ledger_entries`.** The ledger is an append-only hash chain.
4. AurumGuard is an **analysis and signals tool**, not a portfolio manager. Features that automate
   trading on the user's behalf need a design discussion first: open an issue before you write code.
5. Tier gating lives in `app/core/tiers.py`. Don't scatter feature flags elsewhere.

## Good first contributions

- New exchange adapters in `app/adapters/` (follow `base.py`)
- Translations in `frontend/src/i18n/locales/` and `app/i18n/locales/`
- Tests for the services in `app/services/`
- Docs in `docs/`

Look for issues labelled `good first issue`.

## Pull requests

- One logical change per PR, with tests where it makes sense
- Update the relevant file in `docs/` in the same PR
- Run `pytest -q` before you push

## Licensing of contributions (required)

AurumGuard is dual-licensed under the AGPL-3.0 and a commercial license
(see [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md)). Commercial licenses fund the project's development.

By submitting a contribution, you agree that:

1. You wrote it, or otherwise have the right to submit it.
2. It is licensed to the public under the **GNU AGPL-3.0**, and
3. You grant the project maintainer a perpetual, worldwide, non-exclusive, royalty-free, irrevocable
   license to use, modify, sublicense and distribute your contribution under **any license**,
   including the commercial license.

You keep the copyright to your contribution. Add a `Signed-off-by` line to your commits
(`git commit -s`) to confirm.
