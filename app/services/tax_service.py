"""
Tax Report Service — FIFO capital-gains calculator for submitted orders.

Computes realised P&L per taxable disposal event using the FIFO (First-In
First-Out) method.  Only orders with status='submitted' and a non-null
estimated_price are included.

Limitations (disclosed in disclaimer):
- Uses estimated_price at order-prepare time, not confirmed fill price.
- Gains/losses are denominated in the quote currency of the pair (USDT, BTC,
  etc.).  USD-equivalent pairs (USDT/USDC/BUSD/USD/EUR) are flagged as USD.
- Short-term vs long-term split uses a 365-day holding threshold.  Actual
  tax rules vary by jurisdiction.
- This output is for informational purposes only — consult a tax advisor.
"""
from __future__ import annotations

import csv
import io
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone, timedelta
from typing import Optional

_QUOTE_CURRENCIES = ["USDT", "USDC", "BUSD", "TUSD", "FDUSD", "DAI",
                     "USD", "EUR", "GBP", "BTC", "ETH", "BNB"]
_USD_QUOTES = {"USDT", "USDC", "BUSD", "TUSD", "FDUSD", "DAI", "USD"}


def _split_symbol(symbol: str) -> tuple[str, str]:
    """Returns (base_asset, quote_currency) for a trading pair."""
    s = symbol.upper()
    for q in sorted(_QUOTE_CURRENCIES, key=len, reverse=True):
        if s.endswith(q):
            base = s[: -len(q)]
            if base:
                return base, q
    # Fallback: assume last 3-4 chars are quote
    return s[:-3], s[-3:]


@dataclass
class TaxLot:
    """A batch of an asset acquired at a specific price (cost basis)."""
    acquired_at: datetime
    quantity: float
    cost_per_unit: float   # in quote currency
    symbol: str
    exchange: str


@dataclass
class TaxEvent:
    """A single disposal event (sell) with computed gain/loss."""
    asset: str
    symbol: str
    quote_currency: str
    is_usd_quote: bool
    trade_date: datetime
    disposed_qty: float
    proceeds: float        # disposed_qty * sell_price
    cost_basis: float      # FIFO-matched acquisition cost
    gain_loss: float       # proceeds - cost_basis
    is_long_term: bool     # oldest matched lot acquired >365 days ago
    exchange: str


@dataclass
class TaxSummary:
    tax_year: int
    total_proceeds_usd: float      # USD-quoted pairs only
    total_cost_basis_usd: float
    net_gain_loss_usd: float
    short_term_usd: float
    long_term_usd: float
    total_events: int
    events: list[TaxEvent] = field(default_factory=list)
    disclaimer: str = (
        "Calcolato con metodo FIFO sui prezzi stimati al momento della preparazione "
        "dell'ordine, non al prezzo di esecuzione reale. Solo coppie con valuta di "
        "quotazione USD-equivalente (USDT/USDC/…) contribuiscono ai totali USD. "
        "Output solo informativo — consultare un consulente fiscale."
    )


# ---------------------------------------------------------------------------
# Core FIFO engine
# ---------------------------------------------------------------------------

def compute_tax_report(orders: list, tax_year: int) -> TaxSummary:
    """
    `orders` is a list of ORM Order objects with at minimum:
    symbol, side, quantity, estimated_price, status, created_at, exchange.
    """
    # Filter to submitted orders with a price
    submitted = [
        o for o in orders
        if o.status == "submitted" and o.estimated_price is not None and o.estimated_price > 0
    ]
    submitted.sort(key=lambda o: o.created_at)

    # FIFO lot queues per (asset, quote) pair
    lots: dict[tuple[str, str], list[TaxLot]] = defaultdict(list)
    events: list[TaxEvent] = []

    for order in submitted:
        base, quote = _split_symbol(order.symbol)
        price = order.estimated_price
        qty = order.quantity

        if order.side.lower() == "buy":
            lots[(base, quote)].append(TaxLot(
                acquired_at=order.created_at,
                quantity=qty,
                cost_per_unit=price,
                symbol=order.symbol,
                exchange=order.exchange,
            ))

        elif order.side.lower() == "sell":
            # FIFO matching
            remaining = qty
            cost_basis = 0.0
            oldest_acquired: Optional[datetime] = None
            key = (base, quote)

            while remaining > 1e-10 and lots[key]:
                lot = lots[key][0]
                take = min(lot.quantity, remaining)
                cost_basis += take * lot.cost_per_unit
                if oldest_acquired is None:
                    oldest_acquired = lot.acquired_at
                lot.quantity -= take
                remaining -= take
                if lot.quantity < 1e-10:
                    lots[key].pop(0)

            # Any remaining qty sold with no matching buy → cost basis = 0
            if remaining > 1e-10:
                cost_basis += 0.0  # unmatched — zero cost basis
                if oldest_acquired is None:
                    oldest_acquired = order.created_at

            proceeds = qty * price
            gain_loss = proceeds - cost_basis
            holding_days = (order.created_at - (oldest_acquired or order.created_at)).days
            is_long_term = holding_days >= 365

            events.append(TaxEvent(
                asset=base,
                symbol=order.symbol,
                quote_currency=quote,
                is_usd_quote=quote in _USD_QUOTES,
                trade_date=order.created_at,
                disposed_qty=qty,
                proceeds=proceeds,
                cost_basis=cost_basis,
                gain_loss=gain_loss,
                is_long_term=is_long_term,
                exchange=order.exchange,
            ))

    # Filter events to the requested tax year
    year_events = [
        e for e in events
        if e.trade_date.year == tax_year
    ]

    # Aggregate USD totals (only USD-quoted pairs)
    usd_events = [e for e in year_events if e.is_usd_quote]
    total_proceeds   = sum(e.proceeds   for e in usd_events)
    total_cost       = sum(e.cost_basis for e in usd_events)
    net              = sum(e.gain_loss  for e in usd_events)
    short_term       = sum(e.gain_loss  for e in usd_events if not e.is_long_term)
    long_term        = sum(e.gain_loss  for e in usd_events if e.is_long_term)

    return TaxSummary(
        tax_year=tax_year,
        total_proceeds_usd=round(total_proceeds, 4),
        total_cost_basis_usd=round(total_cost, 4),
        net_gain_loss_usd=round(net, 4),
        short_term_usd=round(short_term, 4),
        long_term_usd=round(long_term, 4),
        total_events=len(year_events),
        events=sorted(year_events, key=lambda e: e.trade_date),
    )


# ---------------------------------------------------------------------------
# CSV export
# ---------------------------------------------------------------------------

def to_csv(summary: TaxSummary) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "trade_date", "asset", "symbol", "quote_currency",
        "disposed_qty", "proceeds", "cost_basis", "gain_loss",
        "is_long_term", "exchange",
    ])
    for e in summary.events:
        writer.writerow([
            e.trade_date.strftime("%Y-%m-%d"),
            e.asset,
            e.symbol,
            e.quote_currency,
            round(e.disposed_qty, 8),
            round(e.proceeds, 4),
            round(e.cost_basis, 4),
            round(e.gain_loss, 4),
            "long" if e.is_long_term else "short",
            e.exchange,
        ])
    return buf.getvalue()
