"""Risk Engine — validates order candidates and returns approved/rejected + reason."""
from dataclasses import dataclass
from typing import Optional

from app.i18n import t


@dataclass
class OrderCandidate:
    symbol: str
    side: str
    quantity: float
    estimated_price: Optional[float]
    spread_pct: Optional[float] = None
    expected_edge_pct: Optional[float] = None
    fee_pct: float = 0.1
    slippage_pct: float = 0.05
    data_is_fresh: bool = True


@dataclass
class RiskResult:
    status: str   # approved | rejected
    reason: str


MAX_SPREAD_PCT = 1.0


def evaluate(c: OrderCandidate, lang: str = "en") -> RiskResult:
    if c.quantity <= 0:
        return RiskResult("rejected", t("risk.qty_invalid", lang))
    if c.side not in ("buy", "sell"):
        return RiskResult("rejected", t("risk.side_invalid", lang))
    if not c.data_is_fresh:
        return RiskResult("rejected", t("risk.data_stale", lang))
    if c.spread_pct is not None and c.spread_pct > MAX_SPREAD_PCT:
        return RiskResult("rejected", t("risk.spread_high", lang, spread=c.spread_pct))
    if c.expected_edge_pct is not None:
        cost = c.fee_pct + c.slippage_pct
        if c.expected_edge_pct <= cost:
            return RiskResult(
                "rejected",
                t("risk.edge_low", lang, edge=c.expected_edge_pct, cost=cost),
            )
    return RiskResult("approved", t("risk.approved", lang))
