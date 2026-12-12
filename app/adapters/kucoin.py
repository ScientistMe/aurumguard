"""KuCoin Spot adapter — KuCoin REST API v1 (sandbox).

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

# Switch to https://api.kucoin.com for production
_BASE = "https://openapi-sandbox.kucoin.com"


def _split_secret(api_secret: str) -> tuple[str, str]:
    """Split '<secret>||<passphrase>' into (secret, passphrase)."""
    parts = api_secret.split("||", 1)
    if len(parts) != 2:
        raise ExchangeError(
            "KuCoin: api_secret deve essere '<secret>||<passphrase>' separato da '||'"
        )
    return parts[0], parts[1]


class KuCoinAdapter(ExchangeAdapter):
    def __init__(self, api_key: str, api_secret: str) -> None:
        self._api_key = api_key
        self._secret, self._passphrase = _split_secret(api_secret)

    def _sign(self, timestamp: str, method: str, path: str, body: str = "") -> str:
        """HMAC-SHA256(timestamp+method+path+body), base64-encoded."""
        msg = f"{timestamp}{method.upper()}{path}{body}"
        mac = hmac.new(self._secret.encode(), msg.encode(), hashlib.sha256)
        return base64.b64encode(mac.digest()).decode()

    def _sign_passphrase(self) -> str:
        """KuCoin API v2: passphrase is HMAC-SHA256 signed with secret, base64."""
        mac = hmac.new(self._secret.encode(), self._passphrase.encode(), hashlib.sha256)
        return base64.b64encode(mac.digest()).decode()

    def _auth_headers(self, method: str, path: str, body: str = "") -> dict:
        ts = str(int(time.time() * 1000))
        return {
            "KC-API-KEY": self._api_key,
            "KC-API-SIGN": self._sign(ts, method, path, body),
            "KC-API-TIMESTAMP": ts,
            "KC-API-PASSPHRASE": self._sign_passphrase(),
            "KC-API-KEY-VERSION": "2",
            "Content-Type": "application/json",
        }

    @staticmethod
    def _check(data: dict, context: str) -> dict:
        if data.get("code") != "200000":
            raise ExchangeError(f"KuCoin {context} — code={data.get('code')}: {data.get('msg')}")
        return data.get("data", {})

    async def get_quote(self, symbol: str) -> PriceQuote:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                f"{_BASE}/api/v1/market/orderbook/level1",
                params={"symbol": symbol},
            )
        if r.status_code != 200:
            raise ExchangeError(f"KuCoin orderbook — HTTP {r.status_code}: {r.text}")
        data = self._check(r.json(), "orderbook")
        bid = float(data.get("bestBid", 0))
        ask = float(data.get("bestAsk", 0))
        mid = (bid + ask) / 2
        spread_pct = (ask - bid) / mid * 100 if mid else 0.0
        return PriceQuote(mid=mid, bid=bid, ask=ask, spread_pct=spread_pct)

    async def get_balances(self) -> list[Balance]:
        path = "/api/v1/accounts"
        headers = self._auth_headers("GET", path)
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(f"{_BASE}{path}", headers=headers)
        if r.status_code != 200:
            raise ExchangeError(f"KuCoin accounts — HTTP {r.status_code}: {r.text}")
        rows = self._check(r.json(), "accounts")
        seen: dict[str, Balance] = {}
        for row in rows if isinstance(rows, list) else []:
            asset = row["currency"]
            available = float(row.get("available", 0))
            holds = float(row.get("holds", 0))
            total = available + holds
            if total > 0:
                if asset in seen:
                    seen[asset].free += available
                    seen[asset].locked += holds
                    seen[asset].total += total
                else:
                    seen[asset] = Balance(asset=asset, free=available, locked=holds, total=total)
        return list(seen.values())

    async def place_order(
        self,
        symbol: str,
        side: str,
        quantity: float,
        order_type: str = "market",
    ) -> PlacedOrder:
        path = "/api/v1/orders"
        body = json.dumps({
            "clientOid": str(int(time.time() * 1000)),
            "symbol": symbol,
            "side": side.lower(),
            "type": order_type.lower(),
            "size": str(quantity),
        })
        headers = self._auth_headers("POST", path, body)
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(f"{_BASE}{path}", content=body, headers=headers)
        if r.status_code != 200:
            raise ExchangeError(f"KuCoin place_order — HTTP {r.status_code}: {r.text}")
        data = self._check(r.json(), "place_order")
        return PlacedOrder(
            exchange_order_id=data.get("orderId", "unknown"),
            symbol=symbol,
            side=side.lower(),
            executed_qty=quantity,
            status="active",
            raw=data,
        )
