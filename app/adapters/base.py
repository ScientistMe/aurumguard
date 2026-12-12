"""Abstract base for exchange adapters."""
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Optional


class ExchangeError(Exception):
    """Raised when the exchange API returns an error or is unreachable."""


@dataclass
class PriceQuote:
    mid: float
    bid: float
    ask: float
    spread_pct: float


@dataclass
class PlacedOrder:
    exchange_order_id: str
    symbol: str
    side: str          # buy | sell
    executed_qty: float
    status: str        # exchange-native status string
    raw: dict = field(default_factory=dict)


@dataclass
class Balance:
    asset: str          # e.g. "BTC", "ETH", "USDT"
    free: float         # available quantity
    locked: float       # quantity in open orders
    total: float        # free + locked


class ExchangeAdapter(ABC):
    @abstractmethod
    async def get_quote(self, symbol: str) -> PriceQuote: ...

    @abstractmethod
    async def place_order(
        self,
        symbol: str,
        side: str,
        quantity: float,
        order_type: str = "market",
    ) -> PlacedOrder: ...

    @abstractmethod
    async def get_balances(self) -> list[Balance]:
        """Return all non-zero balances for the connected account."""
        ...
