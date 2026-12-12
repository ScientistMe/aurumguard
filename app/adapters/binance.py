"""Binance Spot adapter — testnet only."""
import hashlib
import hmac
import time

import httpx

from app.adapters.base import Balance, ExchangeAdapter, ExchangeError, PlacedOrder, PriceQuote

_BASE = "https://testnet.binance.vision"


class BinanceAdapter(ExchangeAdapter):
    def __init__(self, api_key: str, api_secret: str) -> None:
        self._api_key = api_key
        self._api_secret = api_secret

    # --- internal ---

    def _sign(self, params: dict) -> str:
        """HMAC-SHA256 of the query string formed by params (insertion order)."""
        qs = "&".join(f"{k}={v}" for k, v in params.items())
        return hmac.new(self._api_secret.encode(), qs.encode(), hashlib.sha256).hexdigest()

    def _auth_headers(self) -> dict:
        return {"X-MBX-APIKEY": self._api_key}

    @staticmethod
    def _check(response: httpx.Response, context: str) -> dict:
        if response.status_code != 200:
            raise ExchangeError(f"Binance {context} — HTTP {response.status_code}: {response.text}")
        return response.json()

    # --- public interface ---

    async def get_quote(self, symbol: str) -> PriceQuote:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(f"{_BASE}/api/v3/ticker/bookTicker", params={"symbol": symbol})
        data = self._check(r, "bookTicker")
        bid = float(data["bidPrice"])
        ask = float(data["askPrice"])
        mid = (bid + ask) / 2
        spread_pct = (ask - bid) / mid * 100 if mid else 0.0
        return PriceQuote(mid=mid, bid=bid, ask=ask, spread_pct=spread_pct)

    async def get_balances(self) -> list[Balance]:
        params: dict = {"timestamp": str(int(time.time() * 1000))}
        params["signature"] = self._sign(params)
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                f"{_BASE}/api/v3/account",
                params=params,
                headers=self._auth_headers(),
            )
        data = self._check(r, "account")
        result = []
        for b in data.get("balances", []):
            free = float(b["free"])
            locked = float(b["locked"])
            if free + locked > 0:
                result.append(Balance(asset=b["asset"], free=free, locked=locked, total=free + locked))
        return result

    async def place_order(
        self,
        symbol: str,
        side: str,
        quantity: float,
        order_type: str = "market",
    ) -> PlacedOrder:
        params: dict = {
            "symbol": symbol,
            "side": side.upper(),
            "type": order_type.upper(),
            "quantity": str(quantity),
            "timestamp": str(int(time.time() * 1000)),
        }
        params["signature"] = self._sign(params)
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(
                f"{_BASE}/api/v3/order",
                params=params,
                headers=self._auth_headers(),
            )
        data = self._check(r, "order")
        return PlacedOrder(
            exchange_order_id=str(data["orderId"]),
            symbol=data["symbol"],
            side=data["side"].lower(),
            executed_qty=float(data.get("executedQty", quantity)),
            status=data["status"],
            raw=data,
        )
