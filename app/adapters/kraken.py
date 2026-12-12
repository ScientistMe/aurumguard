"""Kraken Spot adapter — usa le API pubbliche/private v2 (demo key su Beta)."""
from __future__ import annotations

import base64
import hashlib
import hmac
import time
import urllib.parse

import httpx

from app.adapters.base import Balance, ExchangeAdapter, ExchangeError, PlacedOrder, PriceQuote

_BASE = "https://api.kraken.com"


class KrakenAdapter(ExchangeAdapter):
    def __init__(self, api_key: str, api_secret: str) -> None:
        self._api_key = api_key
        self._api_secret = api_secret

    # --- auth helpers ---

    def _sign(self, path: str, data: dict) -> str:
        """Kraken signature: HMAC-SHA512 of (nonce + POST body) keyed on base64-decoded secret."""
        post_data = urllib.parse.urlencode(data)
        encoded = (str(data["nonce"]) + post_data).encode()
        message = path.encode() + hashlib.sha256(encoded).digest()
        mac = hmac.new(base64.b64decode(self._api_secret), message, hashlib.sha512)
        return base64.b64encode(mac.digest()).decode()

    def _auth_headers(self, path: str, data: dict) -> dict:
        return {
            "API-Key": self._api_key,
            "API-Sign": self._sign(path, data),
        }

    @staticmethod
    def _check(data: dict, context: str) -> dict:
        errors = data.get("error", [])
        if errors:
            raise ExchangeError(f"Kraken {context}: {errors}")
        return data.get("result", {})

    # --- public interface ---

    async def get_quote(self, symbol: str) -> PriceQuote:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                f"{_BASE}/0/public/Ticker",
                params={"pair": symbol},
            )
        if r.status_code != 200:
            raise ExchangeError(f"Kraken Ticker — HTTP {r.status_code}: {r.text}")
        result = self._check(r.json(), "Ticker")
        # Kraken restituisce la coppia con il suo nome canonico
        ticker = next(iter(result.values()))
        bid = float(ticker["b"][0])
        ask = float(ticker["a"][0])
        mid = (bid + ask) / 2
        spread_pct = (ask - bid) / mid * 100 if mid else 0.0
        return PriceQuote(mid=mid, bid=bid, ask=ask, spread_pct=spread_pct)

    async def get_balances(self) -> list[Balance]:
        path = "/0/private/Balance"
        data: dict = {"nonce": str(int(time.time() * 1000))}
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(
                f"{_BASE}{path}",
                data=data,
                headers=self._auth_headers(path, data),
            )
        if r.status_code != 200:
            raise ExchangeError(f"Kraken Balance — HTTP {r.status_code}: {r.text}")
        result = self._check(r.json(), "Balance")
        balances = []
        for asset, qty_str in result.items():
            qty = float(qty_str)
            if qty > 0:
                # Kraken prefixes: XXBT → BTC, XETH → ETH, ZUSD → USD
                clean = asset.lstrip("XZ")
                clean = "BTC" if clean == "XBT" else clean
                balances.append(Balance(asset=clean, free=qty, locked=0.0, total=qty))
        return balances

    async def place_order(
        self,
        symbol: str,
        side: str,
        quantity: float,
        order_type: str = "market",
    ) -> PlacedOrder:
        path = "/0/private/AddOrder"
        data: dict = {
            "nonce": str(int(time.time() * 1000)),
            "ordertype": order_type.lower(),
            "type": side.lower(),
            "volume": str(quantity),
            "pair": symbol,
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(
                f"{_BASE}{path}",
                data=data,
                headers=self._auth_headers(path, data),
            )
        if r.status_code != 200:
            raise ExchangeError(f"Kraken AddOrder — HTTP {r.status_code}: {r.text}")
        result = self._check(r.json(), "AddOrder")
        txids = result.get("txid", [])
        order_id = txids[0] if txids else "unknown"
        return PlacedOrder(
            exchange_order_id=order_id,
            symbol=symbol,
            side=side.lower(),
            executed_qty=quantity,
            status=result.get("descr", {}).get("order", "submitted"),
            raw=result,
        )
