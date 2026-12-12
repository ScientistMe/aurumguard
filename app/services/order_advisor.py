"""
Order Advisor — analisi AI sugli ordini submitted dell'utente.

Per ogni ordine in stato 'submitted' calcola:
  • P&L stimato vs prezzo attuale (CoinGecko)
  • Segnali correnti per il simbolo (discovery + whale)
  • Azione raccomandata: TAKE_PROFIT | STOP_LOSS | SCALE_IN | CLOSE | WATCH | HOLD
  • Confidenza [0–92] e urgency: critical | high | medium | low

Non invia ordini. Non accede al database. Restituisce solo dati analitici.
Disclaimer: nessuna garanzia, l'utente decide sempre.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from app.models.db import Order
from app.services import crypto_discovery, whale_intelligence


@dataclass
class OrderAdvice:
    order_id: str
    symbol: str
    side: str
    action: str          # TAKE_PROFIT | STOP_LOSS | SCALE_IN | CLOSE | WATCH | HOLD | UNKNOWN
    confidence: int      # 0–92
    urgency: str         # critical | high | medium | low
    rationale: str
    entry_price: float
    current_price: float
    pnl_pct: float       # positivo = guadagno
    pnl_usd: float


def _base_symbol(raw: str) -> str:
    """Estrae il simbolo base da 'BTC/USDT', 'BTCUSDT', 'BTC-USD' ecc."""
    return raw.split('/')[0].split('-')[0].split('_')[0].upper()


def _signals_tone(coin, whale) -> tuple[bool, bool]:
    """Restituisce (is_bullish, is_bearish) dai segnali correnti."""
    bullish = (
        (whale is not None and whale.signal_type == "accumulation" and whale.anomaly_score > 0.6) or
        (coin is not None and coin.score > 68) or
        (coin is not None and coin.price_change_pct_24h > 2.5)
    )
    bearish = (
        (whale is not None and whale.signal_type == "distribution" and whale.anomaly_score > 0.65) or
        (coin is not None and coin.score < 40) or
        (coin is not None and coin.price_change_pct_24h < -3.0)
    )
    return bullish, bearish


def _advise_buy(
    pnl: float, current: float, entry: float,
    coin, whale, symbol: str,
) -> tuple[str, int, str, str]:
    """action, confidence, urgency, rationale — per ordini BUY."""
    bullish, bearish = _signals_tone(coin, whale)
    disc_score = round(coin.score, 1) if coin else None
    whale_str = f", whale {whale.signal_type} (score {whale.anomaly_score:.2f})" if whale else ""

    if pnl >= 20:
        return (
            "TAKE_PROFIT", 88, "high",
            f"{symbol} is up {pnl:.1f}% from your entry of ${entry:.4f}. "
            f"You're in strong profit territory. Unless signals indicate strong further upside, "
            f"securing gains here is prudent.{whale_str}"
        )
    if pnl >= 10 and bearish:
        return (
            "TAKE_PROFIT", 83, "high",
            f"Up {pnl:.1f}% — but current signals are turning bearish "
            f"(discovery score {disc_score}/100{whale_str}). "
            f"Consider booking profits before the reversal deepens."
        )
    if pnl >= 10:
        if bullish:
            return (
                "SCALE_IN", 72, "medium",
                f"Strong position: {pnl:.1f}% gain with bullish signals intact "
                f"(score {disc_score}/100{whale_str}). "
                f"If your risk appetite allows, adding to the position could amplify returns."
            )
        return (
            "WATCH", 67, "medium",
            f"Up {pnl:.1f}% — consider setting a trailing stop to protect gains. "
            f"No clear continuation or reversal signal at this time."
        )
    if pnl >= 4 and bullish:
        return (
            "HOLD", 74, "low",
            f"Position up {pnl:.1f}%, momentum remains positive "
            f"(score {disc_score}/100{whale_str}). Let the trade run."
        )
    if pnl >= 4:
        return (
            "HOLD", 64, "low",
            f"Position up {pnl:.1f}%. No strong reversal signal — hold and monitor."
        )
    if -3 <= pnl < 4:
        if bearish:
            return (
                "CLOSE", 73, "medium",
                f"Position near breakeven ({pnl:+.1f}%) while signals turn bearish "
                f"(score {disc_score}/100{whale_str}). "
                f"Closing now avoids a larger loss if the trend continues down."
            )
        if bullish:
            return (
                "HOLD", 69, "low",
                f"Position flat ({pnl:+.1f}%) but signals are supportive "
                f"(score {disc_score}/100{whale_str}). "
                f"Hold and give the trade room to develop."
            )
        return (
            "WATCH", 58, "low",
            f"Position flat ({pnl:+.1f}%), no clear directional signal. "
            f"Monitor for a break above entry price before adding risk."
        )
    if pnl < -15:
        return (
            "STOP_LOSS", 91, "critical",
            f"Critical drawdown: {abs(pnl):.1f}% below entry. "
            f"This exceeds standard risk thresholds. Exiting now limits further damage "
            f"and frees capital for better opportunities{whale_str}."
        )
    if pnl < -8:
        return (
            "STOP_LOSS", 84, "high",
            f"Position down {abs(pnl):.1f}% from entry ${entry:.4f}. "
            f"Risk management suggests exiting. "
            f"Signals: {f'score {disc_score}/100' if disc_score else 'no discovery data'}{whale_str}."
        )
    # -8 to -3
    if bearish:
        return (
            "STOP_LOSS", 76, "high",
            f"Down {abs(pnl):.1f}% with bearish signals compounding the pressure "
            f"(score {disc_score}/100{whale_str}). "
            f"Consider exiting to protect remaining capital."
        )
    return (
        "WATCH", 62, "medium",
        f"Position down {abs(pnl):.1f}%. No panic yet — monitor whether the entry level "
        f"acts as support. Set an alert at -8% as your stop trigger."
    )


def _advise_sell(
    pnl: float, current: float, entry: float,
    coin, whale, symbol: str,
) -> tuple[str, int, str, str]:
    """action, confidence, urgency, rationale — per ordini SELL (short)."""
    # Stessa struttura, segnali invertiti
    bullish, bearish = _signals_tone(coin, whale)
    # Per uno short: bullish del mercato = negativo per noi, bearish = positivo
    is_good_for_short = bearish
    is_bad_for_short = bullish
    disc_score = round(coin.score, 1) if coin else None

    if pnl >= 15:
        return (
            "TAKE_PROFIT", 86, "high",
            f"Short position up {pnl:.1f}% — strong profit for a sell. "
            f"Consider covering before a potential reversal squeeze."
        )
    if pnl >= 6 and is_bad_for_short:
        return (
            "TAKE_PROFIT", 80, "high",
            f"Profit {pnl:.1f}% but market showing bullish signals "
            f"(score {disc_score}/100). Cover now to protect the gain."
        )
    if pnl >= 6 and is_good_for_short:
        return ("HOLD", 72, "low", f"Short gaining {pnl:.1f}%, bearish signals continuing. Hold.")
    if -3 <= pnl < 4:
        if is_bad_for_short:
            return (
                "CLOSE", 74, "medium",
                f"Short at breakeven ({pnl:+.1f}%) while market shows bullish pressure. "
                f"Cover to avoid a squeeze loss."
            )
        return ("WATCH", 58, "low", f"Short flat ({pnl:+.1f}%), no clear signal.")
    if pnl < -8:
        return (
            "STOP_LOSS", 85, "high",
            f"Short losing {abs(pnl):.1f}%: market moved against you. "
            f"Cut the position to prevent further damage."
        )
    return ("WATCH", 60, "medium", f"Short {pnl:+.1f}% — monitor and reassess.")


async def advise_orders(orders: list[Order]) -> list[OrderAdvice]:
    """Genera advice per tutti gli ordini passati (deve essere status=submitted)."""
    if not orders:
        return []

    # Estrai simboli base
    symbols = list({_base_symbol(o.symbol) for o in orders})

    # Fetch prezzi e segnali in parallelo
    import asyncio
    prices_task = asyncio.create_task(crypto_discovery.get_prices_map(symbols))
    try:
        coins_list = await crypto_discovery.fetch_candidates(limit=50, min_volume_usd=1_000_000)
        coin_map = {c.symbol.upper(): c for c in coins_list}
    except Exception:
        coin_map = {}
    try:
        whales_list = await whale_intelligence.fetch_signals(scan_top=200, limit=20)
        whale_map = {w.symbol.upper(): w for w in whales_list}
    except Exception:
        whale_map = {}

    prices = await prices_task

    result: list[OrderAdvice] = []
    for order in orders:
        base = _base_symbol(order.symbol)
        current = prices.get(base)
        entry = order.estimated_price

        if not current or not entry:
            result.append(OrderAdvice(
                order_id=order.id,
                symbol=order.symbol,
                side=order.side,
                action="UNKNOWN",
                confidence=0,
                urgency="low",
                rationale="Unable to retrieve current market price for this symbol.",
                entry_price=entry or 0.0,
                current_price=current or 0.0,
                pnl_pct=0.0,
                pnl_usd=0.0,
            ))
            continue

        coin = coin_map.get(base)
        whale = whale_map.get(base)

        if order.side == "buy":
            pnl_pct = (current - entry) / entry * 100
        else:
            pnl_pct = (entry - current) / entry * 100
        pnl_usd = pnl_pct / 100 * entry * order.quantity

        if order.side == "buy":
            action, confidence, urgency, rationale = _advise_buy(
                pnl_pct, current, entry, coin, whale, base
            )
        else:
            action, confidence, urgency, rationale = _advise_sell(
                pnl_pct, current, entry, coin, whale, base
            )

        result.append(OrderAdvice(
            order_id=order.id,
            symbol=order.symbol,
            side=order.side,
            action=action,
            confidence=confidence,
            urgency=urgency,
            rationale=rationale,
            entry_price=round(entry, 6),
            current_price=round(current, 6),
            pnl_pct=round(pnl_pct, 2),
            pnl_usd=round(pnl_usd, 4),
        ))

    # Ordina per urgency: critical → high → medium → low
    urgency_order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    result.sort(key=lambda a: urgency_order.get(a.urgency, 4))
    return result
