from app.adapters.base import ExchangeAdapter, ExchangeError, PlacedOrder, PriceQuote
from app.adapters.alpaca import AlpacaAdapter
from app.adapters.binance import BinanceAdapter
from app.adapters.bitfinex import BitfinexAdapter
from app.adapters.bybit import BybitAdapter
from app.adapters.coinbase import CoinbaseAdapter
from app.adapters.ibkr import IBKRAdapter
from app.adapters.kraken import KrakenAdapter
from app.adapters.kucoin import KuCoinAdapter
from app.adapters.okx import OKXAdapter

_REGISTRY: dict[str, type[ExchangeAdapter]] = {
    "alpaca": AlpacaAdapter,
    "binance": BinanceAdapter,
    "bitfinex": BitfinexAdapter,
    "bybit": BybitAdapter,
    "coinbase": CoinbaseAdapter,
    "ibkr": IBKRAdapter,
    "kraken": KrakenAdapter,
    "kucoin": KuCoinAdapter,
    "okx": OKXAdapter,
}


def get_adapter(exchange: str, api_key: str, api_secret: str) -> ExchangeAdapter:
    cls = _REGISTRY.get(exchange)
    if cls is None:
        raise ValueError(f"Nessun adapter per exchange: {exchange}")
    return cls(api_key, api_secret)


__all__ = [
    "AlpacaAdapter",
    "BinanceAdapter",
    "BitfinexAdapter",
    "BybitAdapter",
    "CoinbaseAdapter",
    "ExchangeAdapter",
    "ExchangeError",
    "IBKRAdapter",
    "KrakenAdapter",
    "KuCoinAdapter",
    "OKXAdapter",
    "PlacedOrder",
    "PriceQuote",
    "get_adapter",
]
