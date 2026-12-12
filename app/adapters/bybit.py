"""Bybit Spot/Unified adapter — Bybit REST API v5 (testnet)."""
from __future__ import annotations

import hashlib
import hmac
import time

import httpx

from app.adapters.base import Balance, ExchangeAdapter, ExchangeError, PlacedOrder, PriceQuote

_BASE = "https://api-testnet.bybit.com"
_RECV_WINDOW = "5000"


class BybitAdapter(ExchangeAdapter):
    def __init__(self, api_key: str, api_secret: str) -> None:
        self._api_key = api_key
        self._api_secret = api_secret

    def _sign(self, timestamp: str, payload: str) -> str:
        """HMAC-SHA256 of timestamp+api_key+recv_window+payload."""
        raw = f"{timestamp}{self._api_key}{_RECV_WINDOW}{payload}"
        return hmac.new(self._api_secret.encode(), raw.encode(), hashlib.sha256).hexdigest()

    def _auth_headers(self, timestamp: str, payload: str = "") -> dict:
        return {
            "X-BAPI-API-KEY": self._api_key,
            "X-BAPI-SIGN": self._sign(timestamp, payload),
            "X-BAPI-TIMESTAMP": timestamp,
            "X-BAPI-RECV-WINDOW": _RECV_WINDOW,
        }

    @staticmethod
    def _check(data: dict, context: str) -> dict:
        if data.get("retCode", 0) != 0:
            raise ExchangeError(f"Bybit {context} — {data.get('retMsg', 'unknown error')}")
        return data.get("result", {})

    async def get_quote(self, symbol: str) -> PriceQuote:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                f"{_BASE}/v5/market/tickers",
                params={"category": "spot", "symbol": symbol},
            )
        if r.status_code != 200:
            raise ExchangeError(f"Bybit tickers — HTTP {r.status_code}: {r.text}")
        result = self._check(r.json(), "tickers")
        items = result.get("list", [])
        if not items:
            raise ExchangeError(f"Bybit: no ticker data for {symbol}")
        t = items[0]
        bid = float(t.get("bid1Price", 0))
        ask = float(t.get("ask1Price", 0))
        mid = (bid + ask) / 2
        spread_pct = (ask - bid) / mid * 100 if mid else 0.0
        return PriceQuote(mid=mid, bid=bid, ask=ask, spread_pct=spread_pct)

    async def get_balances(self) -> list[Balance]:
        ts = str(int(time.time() * 1000))
        params_str = "accountType=UNIFIED"
        headers = self._auth_headers(ts, params_str)
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                f"{_BASE}/v5/account/wallet-balance",
                params={"accountType": "UNIFIED"},
                headers=headers,
            )
        if r.status_code != 200:
            raise ExchangeError(f"Bybit wallet-balance — HTTP {r.status_code}: {r.text}")
        result = self._check(r.json(), "wallet-balance")
        balances = []
        for account in result.get("list", []):
            for coin in account.get("coin", []):
                total = float(coin.get("walletBalance", 0))
                locked = float(coin.get("locked", 0))
                if total > 0:
                    balances.append(Balance(
                        asset=coin["coin"],
                        free=total - locked,
                        locked=locked,
                        total=total,
                    ))
        return balances

    async def place_order(
        self,
        symbol: str,
        side: str,
        quantity: float,
        order_type: str = "market",
    ) -> PlacedOrder:
        ts = str(int(time.time() * 1000))
        body = {
            "category": "spot",
            "symbol": symbol,
            "side": side.capitalize(),
            "orderType": order_type.capitalize(),
            "qty": str(quantity),
        }
        import json
        body_str = json.dumps(body)
        headers = {**self._auth_headers(ts, body_str), "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(f"{_BASE}/v5/order/create", content=body_str, headers=headers)
        if r.status_code != 200:
            raise ExchangeError(f"Bybit place_order — HTTP {r.status_code}: {r.text}")
        result = self._check(r.json(), "place_order")
        return PlacedOrder(
            exchange_order_id=result.get("orderId", "unknown"),
            symbol=symbol,
            side=side.lower(),
            executed_qty=quantity,
            status=result.get("orderStatus", "Created"),
            raw=result,
        )
