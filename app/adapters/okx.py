"""OKX Spot adapter — OKX REST API v5.

Credenziali: api_key normale, api_secret come "<secret>||<passphrase>".
La passphrase è separata da "||" nell'api_secret field.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time

import httpx

from app.adapters.base import Balance, ExchangeAdapter, ExchangeError, PlacedOrder, PriceQuote

_BASE = "https://www.okx.com"


def _split_secret(api_secret: str) -> tuple[str, str]:
    """Split '<secret>||<passphrase>' into (secret, passphrase)."""
    parts = api_secret.split("||", 1)
    if len(parts) != 2:
        raise ExchangeError(
            "OKX: api_secret deve essere '<secret>||<passphrase>' separato da '||'"
        )
    return parts[0], parts[1]


class OKXAdapter(ExchangeAdapter):
    def __init__(self, api_key: str, api_secret: str) -> None:
        self._api_key = api_key
        self._secret, self._passphrase = _split_secret(api_secret)

    def _sign(self, timestamp: str, method: str, path: str, body: str = "") -> str:
        """HMAC-SHA256(timestamp+METHOD+path+body), base64-encoded."""
        msg = f"{timestamp}{method.upper()}{path}{body}"
        mac = hmac.new(self._secret.encode(), msg.encode(), hashlib.sha256)
        return base64.b64encode(mac.digest()).decode()

    def _auth_headers(self, method: str, path: str, body: str = "") -> dict:
        ts = str(time.time())  # OKX uses float timestamp (ISO-8601 also accepted)
        # OKX expects ISO-8601 but also accepts UNIX decimal
        return {
            "OK-ACCESS-KEY": self._api_key,
            "OK-ACCESS-SIGN": self._sign(ts, method, path, body),
            "OK-ACCESS-TIMESTAMP": ts,
            "OK-ACCESS-PASSPHRASE": self._passphrase,
            "Content-Type": "application/json",
        }

    @staticmethod
    def _check(data: dict, context: str) -> dict:
        if data.get("code", "0") != "0":
            raise ExchangeError(f"OKX {context} — code={data.get('code')}: {data.get('msg')}")
        return data.get("data", {})

    async def get_quote(self, symbol: str) -> PriceQuote:
        path = f"/api/v5/market/ticker?instId={symbol}"
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(f"{_BASE}{path}")
        if r.status_code != 200:
            raise ExchangeError(f"OKX ticker — HTTP {r.status_code}: {r.text}")
        items = self._check(r.json(), "ticker")
        if not items:
            raise ExchangeError(f"OKX: no ticker for {symbol}")
        t = items[0]
        bid = float(t.get("bidPx", 0))
        ask = float(t.get("askPx", 0))
        mid = (bid + ask) / 2
        spread_pct = (ask - bid) / mid * 100 if mid else 0.0
        return PriceQuote(mid=mid, bid=bid, ask=ask, spread_pct=spread_pct)

    async def get_balances(self) -> list[Balance]:
        path = "/api/v5/account/balance"
        headers = self._auth_headers("GET", path)
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(f"{_BASE}{path}", headers=headers)
        if r.status_code != 200:
            raise ExchangeError(f"OKX balance — HTTP {r.status_code}: {r.text}")
        data = self._check(r.json(), "balance")
        balances = []
        for account in data if isinstance(data, list) else [data]:
            for detail in account.get("details", []):
                total = float(detail.get("eq", 0))
                frozen = float(detail.get("frozenBal", 0))
                if total > 0:
                    balances.append(Balance(
                        asset=detail["ccy"],
                        free=total - frozen,
                        locked=frozen,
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
        path = "/api/v5/trade/order"
        body = json.dumps({
            "instId": symbol,
            "tdMode": "cash",
            "side": side.lower(),
            "ordType": order_type.lower(),
            "sz": str(quantity),
        })
        headers = self._auth_headers("POST", path, body)
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(f"{_BASE}{path}", content=body, headers=headers)
        if r.status_code != 200:
            raise ExchangeError(f"OKX place_order — HTTP {r.status_code}: {r.text}")
        items = self._check(r.json(), "place_order")
        item = items[0] if items else {}
        if item.get("sCode", "0") != "0":
            raise ExchangeError(f"OKX order rejected: {item.get('sMsg')}")
        return PlacedOrder(
            exchange_order_id=item.get("ordId", "unknown"),
            symbol=symbol,
            side=side.lower(),
            executed_qty=quantity,
            status="live",
            raw=item,
        )
