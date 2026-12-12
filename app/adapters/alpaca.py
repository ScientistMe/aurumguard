"""Alpaca Markets adapter — paper trading endpoint (crypto + stocks)."""
from __future__ import annotations

import json

import httpx

from app.adapters.base import Balance, ExchangeAdapter, ExchangeError, PlacedOrder, PriceQuote

# Paper trading base URLs
_TRADE_BASE = "https://paper-api.alpaca.markets"
_DATA_BASE = "https://data.alpaca.markets"


class AlpacaAdapter(ExchangeAdapter):
    def __init__(self, api_key: str, api_secret: str) -> None:
        self._api_key = api_key
        self._api_secret = api_secret

    def _auth_headers(self) -> dict:
        return {
            "APCA-API-KEY-ID": self._api_key,
            "APCA-API-SECRET-KEY": self._api_secret,
            "Content-Type": "application/json",
        }

    @staticmethod
    def _check(response: httpx.Response, context: str) -> dict:
        if response.status_code not in (200, 201):
            raise ExchangeError(
                f"Alpaca {context} — HTTP {response.status_code}: {response.text}"
            )
        return response.json()

    # --- public interface ---

    async def get_quote(self, symbol: str) -> PriceQuote:
        # Prova prima il feed crypto, poi equity
        headers = self._auth_headers()
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                f"{_DATA_BASE}/v1beta3/crypto/us/latest/quotes",
                params={"symbols": symbol},
                headers=headers,
            )
            if r.status_code == 200:
                data = r.json()
                quote = data.get("quotes", {}).get(symbol, {})
                if quote:
                    bid = float(quote.get("bp", 0))
                    ask = float(quote.get("ap", 0))
                    mid = (bid + ask) / 2 if bid and ask else 0.0
                    spread_pct = (ask - bid) / mid * 100 if mid else 0.0
                    return PriceQuote(mid=mid, bid=bid, ask=ask, spread_pct=spread_pct)

            # Fallback: latest trade per equity
            r2 = await client.get(
                f"{_DATA_BASE}/v2/stocks/{symbol}/quotes/latest",
                headers=headers,
            )
        data2 = self._check(r2, "Quote")
        q = data2.get("quote", {})
        bid = float(q.get("bp", 0))
        ask = float(q.get("ap", 0))
        mid = (bid + ask) / 2 if bid and ask else 0.0
        spread_pct = (ask - bid) / mid * 100 if mid else 0.0
        return PriceQuote(mid=mid, bid=bid, ask=ask, spread_pct=spread_pct)

    async def get_balances(self) -> list[Balance]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            # Crypto positions
            r_pos = await client.get(
                f"{_TRADE_BASE}/v2/positions",
                headers=self._auth_headers(),
            )
            # Cash balance from account
            r_acc = await client.get(
                f"{_TRADE_BASE}/v2/account",
                headers=self._auth_headers(),
            )
        balances = []
        if r_pos.status_code == 200:
            for pos in r_pos.json():
                qty = float(pos.get("qty", 0))
                if qty > 0:
                    balances.append(Balance(
                        asset=pos["symbol"].replace("/USD", "").replace("USD", ""),
                        free=qty,
                        locked=0.0,
                        total=qty,
                    ))
        if r_acc.status_code == 200:
            acc = r_acc.json()
            cash = float(acc.get("cash", 0))
            if cash > 0:
                balances.append(Balance(asset="USD", free=cash, locked=0.0, total=cash))
        return balances

    async def place_order(
        self,
        symbol: str,
        side: str,
        quantity: float,
        order_type: str = "market",
    ) -> PlacedOrder:
        body = json.dumps({
            "symbol": symbol,
            "qty": str(quantity),
            "side": side.lower(),
            "type": order_type.lower(),
            "time_in_force": "gtc",
        })
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(
                f"{_TRADE_BASE}/v2/orders",
                content=body,
                headers=self._auth_headers(),
            )
        data = self._check(r, "Orders")
        return PlacedOrder(
            exchange_order_id=data["id"],
            symbol=data["symbol"],
            side=data["side"].lower(),
            executed_qty=float(data.get("filled_qty") or quantity),
            status=data["status"],
            raw=data,
        )
