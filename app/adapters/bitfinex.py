"""Bitfinex adapter — Bitfinex REST API v2."""
from __future__ import annotations

import hashlib
import hmac
import json
import time

import httpx

from app.adapters.base import Balance, ExchangeAdapter, ExchangeError, PlacedOrder, PriceQuote

_BASE = "https://api.bitfinex.com"


class BitfinexAdapter(ExchangeAdapter):
    def __init__(self, api_key: str, api_secret: str) -> None:
        self._api_key = api_key
        self._api_secret = api_secret

    def _sign(self, path: str, nonce: str, body: str) -> str:
        """HMAC-SHA384 of '/api/'+path+nonce+body."""
        msg = f"/api/{path}{nonce}{body}"
        return hmac.new(self._api_secret.encode(), msg.encode(), hashlib.sha384).hexdigest()

    def _auth_headers(self, path: str, body: str = "{}") -> dict:
        nonce = str(int(time.time() * 1_000_000))
        return {
            "bfx-nonce": nonce,
            "bfx-apikey": self._api_key,
            "bfx-signature": self._sign(path, nonce, body),
            "Content-Type": "application/json",
        }

    @staticmethod
    def _check(r: httpx.Response, context: str) -> dict | list:
        if r.status_code not in (200, 201):
            raise ExchangeError(f"Bitfinex {context} — HTTP {r.status_code}: {r.text}")
        data = r.json()
        if isinstance(data, list) and data and data[0] == "error":
            raise ExchangeError(f"Bitfinex {context} — {data}")
        return data

    async def get_quote(self, symbol: str) -> PriceQuote:
        # Bitfinex ticker: tBTCUSD format (prefix 't' for trading)
        bfx_sym = f"t{symbol}" if not symbol.startswith("t") else symbol
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(f"{_BASE}/v2/ticker/{bfx_sym}")
        data = self._check(r, "ticker")
        # v2 ticker array: [BID, BID_SIZE, ASK, ASK_SIZE, ...]
        if not isinstance(data, list) or len(data) < 3:
            raise ExchangeError(f"Bitfinex: formato ticker inatteso per {symbol}")
        bid = float(data[0])
        ask = float(data[2])
        mid = (bid + ask) / 2
        spread_pct = (ask - bid) / mid * 100 if mid else 0.0
        return PriceQuote(mid=mid, bid=bid, ask=ask, spread_pct=spread_pct)

    async def get_balances(self) -> list[Balance]:
        path = "v2/auth/r/wallets"
        body = "{}"
        headers = self._auth_headers(path, body)
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(f"{_BASE}/{path}", content=body, headers=headers)
        rows = self._check(r, "wallets")
        balances: dict[str, Balance] = {}
        for row in rows if isinstance(rows, list) else []:
            # row: [WALLET_TYPE, CURRENCY, BALANCE, UNSETTLED_INTEREST, AVAILABLE_BALANCE, ...]
            if len(row) < 5:
                continue
            asset = row[1].upper()
            total = float(row[2] or 0)
            available = float(row[4] or total)
            locked = max(0.0, total - available)
            if total > 0:
                if asset in balances:
                    balances[asset].free += available
                    balances[asset].locked += locked
                    balances[asset].total += total
                else:
                    balances[asset] = Balance(asset=asset, free=available, locked=locked, total=total)
        return list(balances.values())

    async def place_order(
        self,
        symbol: str,
        side: str,
        quantity: float,
        order_type: str = "market",
    ) -> PlacedOrder:
        bfx_sym = f"t{symbol}" if not symbol.startswith("t") else symbol
        bfx_type = "EXCHANGE MARKET" if order_type.lower() == "market" else "EXCHANGE LIMIT"
        amount = quantity if side.lower() == "buy" else -quantity
        path = "v2/auth/w/order/submit"
        body = json.dumps({
            "type": bfx_type,
            "symbol": bfx_sym,
            "amount": str(amount),
        })
        headers = self._auth_headers(path, body)
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(f"{_BASE}/{path}", content=body, headers=headers)
        data = self._check(r, "place_order")
        # v2 order submit: [MTS, TYPE, MSG_ID, null, ORDER_ARRAY, CODE, STATUS, TEXT]
        if not isinstance(data, list):
            raise ExchangeError(f"Bitfinex: risposta order inattesa: {data}")
        order = data[4][0] if data[4] else {}
        return PlacedOrder(
            exchange_order_id=str(order[0]) if order else "unknown",
            symbol=symbol,
            side=side.lower(),
            executed_qty=abs(float(order[7])) if order and len(order) > 7 else quantity,
            status=str(data[6]) if len(data) > 6 else "ACTIVE",
            raw={"raw": data},
        )
