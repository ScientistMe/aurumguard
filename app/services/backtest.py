"""
Backtest Engine.

Scarica i prezzi storici da CoinGecko e simula due strategie:

  BuyAndHold  — acquisto al primo candle, vendita all'ultimo.
  SmaCrossover — segnale long quando SMA_short > SMA_long, flat altrimenti.

Output: metriche di performance (return %, max drawdown, Sharpe semplificato,
numero di trade) e lista delle operazioni simulate.

Limitazioni note (documentate nel disclaimer):
  - Nessun slippage o commissioni simulate (puoi passare fee_pct).
  - Prezzi giornalieri da CoinGecko (no intraday).
  - Sharpe calcolato con rf=0 su rendimenti giornalieri.
"""
from __future__ import annotations

import math
import statistics
import time
from dataclasses import dataclass, field
from typing import List, Optional

import httpx

_COINGECKO_BASE = "https://api.coingecko.com/api/v3"
CACHE_TTL_SECONDS = 300   # 5 min — i dati storici non cambiano spesso

_price_cache: dict[str, tuple[float, list[tuple[float, float]]]] = {}


# ---------------------------------------------------------------------------
# Data fetching
# ---------------------------------------------------------------------------

async def _fetch_prices(
    coin_id: str,
    vs_currency: str,
    days: int,
) -> list[tuple[float, float]]:
    """Restituisce lista di (timestamp_ms, price) da CoinGecko."""
    cache_key = f"{coin_id}:{vs_currency}:{days}"
    now = time.monotonic()
    if cache_key in _price_cache:
        ts, cached = _price_cache[cache_key]
        if now - ts < CACHE_TTL_SECONDS:
            return cached

    async with httpx.AsyncClient(timeout=20.0) as client:
        r = await client.get(
            f"{_COINGECKO_BASE}/coins/{coin_id}/market_chart",
            params={"vs_currency": vs_currency, "days": days, "interval": "daily"},
            headers={"Accept": "application/json"},
        )

    if r.status_code == 429:
        if cache_key in _price_cache:
            return _price_cache[cache_key][1]
        raise RuntimeError("CoinGecko rate limit raggiunto, riprova tra qualche secondo")
    if r.status_code == 404:
        raise ValueError(f"Coin '{coin_id}' non trovato su CoinGecko")
    if r.status_code != 200:
        raise RuntimeError(f"CoinGecko error HTTP {r.status_code}: {r.text[:200]}")

    prices = r.json().get("prices", [])
    result: list[tuple[float, float]] = [(p[0], p[1]) for p in prices]
    _price_cache[cache_key] = (now, result)
    return result


# ---------------------------------------------------------------------------
# Metriche
# ---------------------------------------------------------------------------

def _max_drawdown(equity_curve: list[float]) -> float:
    """Massimo drawdown percentuale sulla equity curve."""
    if not equity_curve:
        return 0.0
    peak = equity_curve[0]
    max_dd = 0.0
    for v in equity_curve:
        if v > peak:
            peak = v
        dd = (peak - v) / peak if peak > 0 else 0.0
        if dd > max_dd:
            max_dd = dd
    return round(max_dd * 100, 4)


def _sharpe(daily_returns: list[float]) -> float:
    """Sharpe annualizzato (rf=0) su rendimenti giornalieri."""
    if len(daily_returns) < 2:
        return 0.0
    mean = statistics.mean(daily_returns)
    std = statistics.stdev(daily_returns)
    if std == 0:
        return 0.0
    return round((mean / std) * math.sqrt(252), 4)


# ---------------------------------------------------------------------------
# Dataclasses output
# ---------------------------------------------------------------------------

@dataclass
class Trade:
    action: str          # buy | sell
    timestamp_ms: float
    price: float
    quantity: float
    value: float


@dataclass
class BacktestResult:
    strategy: str
    coin_id: str
    vs_currency: str
    days: int
    initial_investment: float
    final_value: float
    total_return_pct: float
    max_drawdown_pct: float
    sharpe: float
    n_trades: int
    fee_pct: float
    trades: List[Trade] = field(default_factory=list)
    disclaimer: str = (
        "Risultati ipotetici basati su prezzi storici giornalieri (CoinGecko). "
        "Nessuna garanzia che le performance passate si ripetano. "
        "Nessun costo di transazione simulato salvo fee_pct indicato."
    )


# ---------------------------------------------------------------------------
# Strategie
# ---------------------------------------------------------------------------

def _sma(prices: list[float], period: int) -> list[Optional[float]]:
    result: list[Optional[float]] = [None] * len(prices)
    for i in range(period - 1, len(prices)):
        result[i] = sum(prices[i - period + 1: i + 1]) / period
    return result


async def run_backtest(
    coin_id: str,
    vs_currency: str = "usd",
    days: int = 90,
    strategy: str = "buy_and_hold",
    initial_investment: float = 1000.0,
    fee_pct: float = 0.1,
    sma_short: int = 7,
    sma_long: int = 25,
) -> BacktestResult:
    if days < 2:
        raise ValueError("days deve essere >= 2")
    if initial_investment <= 0:
        raise ValueError("initial_investment deve essere > 0")

    raw = await _fetch_prices(coin_id, vs_currency, days)
    if len(raw) < 2:
        raise ValueError("Dati insufficienti per eseguire il backtest")

    timestamps = [p[0] for p in raw]
    prices = [p[1] for p in raw]
    fee = fee_pct / 100.0

    if strategy == "buy_and_hold":
        return _buy_and_hold(coin_id, vs_currency, days, initial_investment, fee, timestamps, prices)
    elif strategy == "sma_crossover":
        return _sma_crossover(
            coin_id, vs_currency, days, initial_investment, fee,
            timestamps, prices, sma_short, sma_long,
        )
    else:
        raise ValueError(f"Strategia non supportata: {strategy}. Usa 'buy_and_hold' o 'sma_crossover'")


def _buy_and_hold(
    coin_id: str, vs_currency: str, days: int,
    investment: float, fee: float,
    timestamps: list[float], prices: list[float],
) -> BacktestResult:
    buy_price = prices[0]
    sell_price = prices[-1]
    qty = (investment * (1 - fee)) / buy_price
    final_value = qty * sell_price * (1 - fee)

    equity = [((investment * (1 - fee)) / buy_price) * p for p in prices]
    daily_returns = [(equity[i] - equity[i - 1]) / equity[i - 1] for i in range(1, len(equity))]

    trades = [
        Trade("buy", timestamps[0], buy_price, qty, investment),
        Trade("sell", timestamps[-1], sell_price, qty, final_value),
    ]

    ret_pct = round((final_value - investment) / investment * 100, 4)
    return BacktestResult(
        strategy="buy_and_hold",
        coin_id=coin_id,
        vs_currency=vs_currency,
        days=days,
        initial_investment=investment,
        final_value=round(final_value, 4),
        total_return_pct=ret_pct,
        max_drawdown_pct=_max_drawdown(equity),
        sharpe=_sharpe(daily_returns),
        n_trades=2,
        fee_pct=round(fee * 100, 4),
        trades=trades,
    )


def _sma_crossover(
    coin_id: str, vs_currency: str, days: int,
    investment: float, fee: float,
    timestamps: list[float], prices: list[float],
    short: int, long: int,
) -> BacktestResult:
    if short >= long:
        raise ValueError("sma_short deve essere < sma_long")
    if long >= len(prices):
        raise ValueError(f"Dati insufficienti per SMA long={long} con {len(prices)} prezzi")

    sma_s = _sma(prices, short)
    sma_l = _sma(prices, long)

    cash = investment
    qty = 0.0
    in_position = False
    trades: list[Trade] = []
    equity: list[float] = []

    for i, price in enumerate(prices):
        if sma_s[i] is None or sma_l[i] is None:
            equity.append(cash)
            continue

        # Segnale di acquisto: short SMA incrocia sopra long SMA
        if not in_position and sma_s[i] > sma_l[i]:  # type: ignore[operator]
            qty = (cash * (1 - fee)) / price
            trades.append(Trade("buy", timestamps[i], price, qty, cash))
            cash = 0.0
            in_position = True

        # Segnale di vendita: short SMA incrocia sotto long SMA
        elif in_position and sma_s[i] < sma_l[i]:  # type: ignore[operator]
            proceeds = qty * price * (1 - fee)
            trades.append(Trade("sell", timestamps[i], price, qty, proceeds))
            cash = proceeds
            qty = 0.0
            in_position = False

        equity.append(cash + qty * price)

    # Chiude posizione aperta all'ultimo prezzo
    if in_position and qty > 0:
        proceeds = qty * prices[-1] * (1 - fee)
        trades.append(Trade("sell", timestamps[-1], prices[-1], qty, proceeds))
        cash = proceeds
        equity[-1] = cash

    final_value = cash
    daily_returns = [
        (equity[i] - equity[i - 1]) / equity[i - 1]
        for i in range(1, len(equity))
        if equity[i - 1] > 0
    ]

    ret_pct = round((final_value - investment) / investment * 100, 4)
    return BacktestResult(
        strategy="sma_crossover",
        coin_id=coin_id,
        vs_currency=vs_currency,
        days=days,
        initial_investment=investment,
        final_value=round(final_value, 4),
        total_return_pct=ret_pct,
        max_drawdown_pct=_max_drawdown(equity),
        sharpe=_sharpe(daily_returns),
        n_trades=len(trades),
        fee_pct=round(fee * 100, 4),
        trades=trades,
    )
