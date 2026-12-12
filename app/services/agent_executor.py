"""
Agent Executor — esegue una AgentPolicy entro i parametri definiti dall'utente.

Modalità:
  dry_run  → simula l'ordine attraverso il Risk Engine, nessuna chiamata all'exchange.
  live     → esegue l'ordine sull'exchange via adapter (solo PREMIUM, richiede chiave BYOK).

Il flusso rispetta il vincolo architetturale: ogni trade viene comunque valutato
dal Risk Engine prima di qualsiasi azione.

NOTA LEGALE: la modalità live rientra nell'area grigia MiCA/MiFID per i servizi
di gestione automatizzata. La policy è impostata dall'utente stesso ed eseguita
nel perimetro da lui definito. Non costituisce gestione di portafoglio per conto terzi.
"""
from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.db import AgentPolicy, AgentRun, ExchangeKey
from app.services import crypto_discovery
from app.services.risk_engine import OrderCandidate, RiskResult, evaluate

logger = logging.getLogger("aurumguard.agent")

_LIVE_DISCLAIMER = (
    "DISCLAIMER: This trade was executed automatically within the user-defined policy "
    "parameters. AurumGuard is an analysis tool — automated execution is performed "
    "strictly within limits set by the account holder."
)


async def run_policy(
    policy: AgentPolicy,
    db: AsyncSession,
    lang: str = "en",
) -> AgentRun:
    """
    Esegue la policy e persiste il risultato in un AgentRun.
    Restituisce l'AgentRun aggiornato.
    """
    run = AgentRun(
        id=str(uuid.uuid4()),
        policy_id=policy.id,
        user_id=policy.user_id,
        mode=policy.mode,
        status="running",
        started_at=datetime.now(timezone.utc),
    )
    db.add(run)
    await db.flush()

    log_entries: list[dict] = []

    try:
        symbols = json.loads(policy.symbols_json or "[]")
        if not symbols:
            _log(log_entries, "warn", "No symbols configured in policy")
            await _finish(run, db, log_entries, "completed")
            return run

        # Ottieni prezzi correnti da CoinGecko
        prices = await crypto_discovery.get_prices_map(symbols)
        _log(log_entries, "info", f"Market data fetched for {len(prices)} symbols")

        trades_attempted = 0
        trades_executed = 0

        for sym in symbols:
            price = prices.get(sym.upper())
            if price is None or price <= 0:
                _log(log_entries, "warn", f"{sym}: no market data, skipped")
                continue

            sides = ["buy", "sell"] if policy.side == "both" else [policy.side]

            for side in sides:
                if trades_attempted >= policy.max_daily_trades:
                    _log(log_entries, "info", "Max daily trades reached, stopping")
                    break

                quantity = _calc_quantity(policy.max_per_trade_usd, price)
                if quantity <= 0:
                    _log(log_entries, "warn", f"{sym}: computed quantity is 0, skipped")
                    continue

                candidate = OrderCandidate(
                    symbol=sym.upper(),
                    side=side,
                    quantity=quantity,
                    estimated_price=price,
                    spread_pct=0.15,
                    expected_edge_pct=0.5,
                    data_is_fresh=True,
                )

                result: RiskResult = evaluate(candidate, lang)
                trades_attempted += 1

                _log(log_entries, "info", f"{sym} {side.upper()} qty={quantity:.6f} @ {price:.4f} → risk={result.status}: {result.reason}")

                if result.status != "approved":
                    continue

                if policy.mode == "dry_run":
                    trades_executed += 1
                    _log(log_entries, "info", f"[DRY-RUN] Simulated {side.upper()} {quantity:.6f} {sym} @ {price:.4f}")
                else:
                    # modalità live
                    executed = await _execute_live(policy, sym, side, quantity, price, db, log_entries)
                    if executed:
                        trades_executed += 1

        run.trades_attempted = trades_attempted
        run.trades_executed = trades_executed
        await _finish(run, db, log_entries, "completed")

    except Exception as exc:
        logger.exception("Agent run %s failed: %s", run.id, exc)
        _log(log_entries, "error", f"Unexpected error: {exc}")
        await _finish(run, db, log_entries, "failed")

    return run


async def _execute_live(
    policy: AgentPolicy,
    symbol: str,
    side: str,
    quantity: float,
    price: float,
    db: AsyncSession,
    log_entries: list[dict],
) -> bool:
    """
    Tenta l'esecuzione live sull'exchange. Restituisce True se l'ordine è stato inviato.
    Richiede che la policy abbia una exchange_key_id valida.
    """
    if not policy.exchange_key_id:
        _log(log_entries, "warn", f"{symbol}: live mode but no exchange key configured, skipped")
        return False

    key: Optional[ExchangeKey] = await db.get(ExchangeKey, policy.exchange_key_id)
    if not key or key.user_id != policy.user_id:
        _log(log_entries, "warn", f"{symbol}: exchange key not found or not owned by user, skipped")
        return False

    try:
        from app.adapters import get_adapter
        from app.core.security import decrypt_secret

        api_key = decrypt_secret(key.encrypted_api_key)
        api_secret = decrypt_secret(key.encrypted_api_secret)
        adapter = get_adapter(key.exchange, api_key, api_secret)

        order_id = await adapter.place_market_order(symbol=symbol, side=side, quantity=quantity)
        _log(log_entries, "info", f"[LIVE] {side.upper()} {quantity:.6f} {symbol} @ ~{price:.4f} — exchange_order_id={order_id}. {_LIVE_DISCLAIMER}")
        return True
    except Exception as exc:
        _log(log_entries, "error", f"[LIVE] {symbol} execution failed: {exc}")
        return False


def _calc_quantity(budget_usd: float, price: float) -> float:
    if price <= 0:
        return 0.0
    qty = budget_usd / price
    # arrotonda a 6 decimali (sufficiente per la maggior parte degli exchange)
    return round(qty, 6)


def _log(entries: list[dict], level: str, msg: str) -> None:
    entries.append({
        "ts": datetime.now(timezone.utc).isoformat(),
        "level": level,
        "msg": msg,
    })
    getattr(logger, level if level != "warn" else "warning")(msg)


async def _finish(
    run: AgentRun,
    db: AsyncSession,
    log_entries: list[dict],
    status: str,
) -> None:
    run.status = status
    run.completed_at = datetime.now(timezone.utc)
    run.log_json = json.dumps(log_entries)
    await db.commit()
    await db.refresh(run)
