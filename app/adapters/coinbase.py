"""Coinbase Advanced Trade adapter — sandbox endpoint."""
from __future__ import annotations

import hashlib
import hmac
import time

import httpx

from app.adapters.base import Balance, ExchangeAdapter, ExchangeError, PlacedOrder, PriceQuote

_BASE = "https://api-public.sandbox.exchange.coinbase.com"


class CoinbaseAdapter(ExchangeAdapter):
    def __init__(self, api_key: str, api_secret: str) -> None:
        self._api_key = api_key
        self._api_secret = api_secret

    # --- auth helpers ---

    def _sign(self, timestamp: str, method: str, path: str, body: str = "") -> str:
        message = timestamp + method.upper() + path + body
        return hmac.new(
            self._api_secret.encode(),
            message.encode(),
            hashlib.sha256,
        ).hexdigest()

    def _auth_headers(self, method: str, path: str, body: str = "") -> dict:
        ts = str(int(time.time()))
        return {
            "CB-ACCESS-KEY": self._api_key,
            "CB-ACCESS-SIGN": self._sign(ts, method, path, body),
            "CB-ACCESS-TIMESTAMP": ts,
            "Content-Type": "application/json",
        }

    @staticmethod
    def _check(response: httpx.Response, context: str) -> dict:
        if response.status_code not in (200, 201):
            raise ExchangeError(
                f"Coinbase {context} — HTTP {response.status_code}: {response.text}"
            )
        return response.json()

    # --- public interface ---

    async def get_quote(self, symbol: str) -> PriceQuote:
        # Coinbase usa formato "BTC-USD", non "BTCUSDT"
        path = f"/products/{symbol}/ticker"
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                f"{_BASE}{path}",
                headers=self._auth_headers("GET", path),
            )
        data = self._check(r, "Ticker")
        bid = float(data["bid"])
        ask = float(data["ask"])
        mid = (bid + ask) / 2
        spread_pct = (ask - bid) / mid * 100 if mid else 0.0
        return PriceQuote(mid=mid, bid=bid, ask=ask, spread_pct=spread_pct)

    async def get_balances(self) -> list[Balance]:
        path = "/accounts"
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                f"{_BASE}{path}",
                headers=self._auth_headers("GET", path),
            )
        data = self._check(r, "Accounts")
        balances = []
        for acc in data:
            qty = float(acc.get("balance", "0"))
            if qty > 0:
                balances.append(Balance(
                    asset=acc["currency"],
                    free=qty,
                    locked=float(acc.get("hold", "0")),
                    total=qty + float(acc.get("hold", "0")),
                ))
        return balances

    async def place_order(
        self,
        symbol: str,
        side: str,
        quantity: float,
        order_type: str = "market",
    ) -> PlacedOrder:
        path = "/orders"
        import json
        body_dict = {
            "product_id": symbol,
            "side": side.upper(),
            "type": order_type.lower(),
            "size": str(quantity),
        }
        body = json.dumps(body_dict)
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(
                f"{_BASE}{path}",
                content=body,
                headers=self._auth_headers("POST", path, body),
            )
        data = self._check(r, "Orders")
        return PlacedOrder(
            exchange_order_id=data["id"],
            symbol=data["product_id"],
            side=data["side"].lower(),
            executed_qty=float(data.get("filled_size") or quantity),
            status=data["status"],
            raw=data,
        )
