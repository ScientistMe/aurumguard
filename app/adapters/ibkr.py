"""Interactive Brokers adapter — IBKR Client Portal Web API.

Autenticazione: IBKR usa OAuth 1.0a (Consumer Key + PKCS#8 RSA private key).
Questo adapter implementa l'interfaccia standard; l'autenticazione OAuth
completa è un TODO — richiede un flusso fuori banda (SSO via browser).

Per ora:
- api_key = Consumer Key (ottenuto dal portale IBKR sviluppatori)
- api_secret = access_token (ottenuto dopo il flusso OAuth)

Il gateway locale (Client Portal Gateway) deve girare in locale sulla porta
5000 dell'utente; qui usiamo il paper-trading gateway IBKR.
"""
from __future__ import annotations

import json

import httpx

from app.adapters.base import Balance, ExchangeAdapter, ExchangeError, PlacedOrder, PriceQuote

# IBKR paper trading gateway — deve essere avviato localmente dall'utente
# In produzione sostituire con https://api.ibkr.com/v1/api (OAuth completo)
_BASE = "https://localhost:5000/v1/api"


class IBKRAdapter(ExchangeAdapter):
    """
    Stub per Interactive Brokers Client Portal API.

    Limitazioni attuali:
    - Richiede che il Client Portal Gateway sia in esecuzione in locale.
    - L'autenticazione OAuth completa non è ancora implementata.
    - get_quote usa il conId IBKR (non il simbolo stringa diretto).
    """

    def __init__(self, api_key: str, api_secret: str) -> None:
        # api_key = consumer key, api_secret = access token / session token
        self._api_key = api_key
        self._access_token = api_secret

    def _headers(self) -> dict:
        return {
            "Authorization": f"Bearer {self._access_token}",
            "Content-Type": "application/json",
        }

    @staticmethod
    def _check(r: httpx.Response, context: str) -> dict:
        if r.status_code not in (200, 201):
            raise ExchangeError(f"IBKR {context} — HTTP {r.status_code}: {r.text}")
        return r.json()

    async def get_quote(self, symbol: str) -> PriceQuote:
        # IBKR richiede conId per il market data, non il simbolo testuale.
        # Prima cerca il conId tramite iserver/secdef/search.
        async with httpx.AsyncClient(timeout=10.0, verify=False) as client:
            search = await client.get(
                f"{_BASE}/iserver/secdef/search",
                params={"symbol": symbol, "secType": "STK"},
                headers=self._headers(),
            )
        if search.status_code != 200:
            raise ExchangeError(f"IBKR secdef search — HTTP {search.status_code}: {search.text}")
        results = search.json()
        if not results:
            raise ExchangeError(f"IBKR: simbolo non trovato: {symbol}")
        con_id = results[0].get("conid")
        if not con_id:
            raise ExchangeError(f"IBKR: conId non disponibile per {symbol}")

        async with httpx.AsyncClient(timeout=10.0, verify=False) as client:
            r = await client.get(
                f"{_BASE}/iserver/marketdata/snapshot",
                params={"conids": con_id, "fields": "84,86"},  # 84=bid, 86=ask
                headers=self._headers(),
            )
        data = self._check(r, "snapshot")[0]
        bid = float(data.get("84", 0))
        ask = float(data.get("86", 0))
        mid = (bid + ask) / 2
        spread_pct = (ask - bid) / mid * 100 if mid else 0.0
        return PriceQuote(mid=mid, bid=bid, ask=ask, spread_pct=spread_pct)

    async def get_balances(self) -> list[Balance]:
        async with httpx.AsyncClient(timeout=10.0, verify=False) as client:
            accounts_r = await client.get(
                f"{_BASE}/portfolio/accounts",
                headers=self._headers(),
            )
        data = self._check(accounts_r, "accounts")
        accounts = data if isinstance(data, list) else [data]
        if not accounts:
            return []
        account_id = accounts[0].get("accountId", "")

        async with httpx.AsyncClient(timeout=10.0, verify=False) as client:
            pos_r = await client.get(
                f"{_BASE}/portfolio/{account_id}/positions/0",
                headers=self._headers(),
            )
        positions = self._check(pos_r, "positions")
        balances = []
        for pos in positions if isinstance(positions, list) else []:
            qty = float(pos.get("position", 0))
            if qty != 0:
                balances.append(Balance(
                    asset=pos.get("ticker", pos.get("contractDesc", "?")),
                    free=qty if qty > 0 else 0.0,
                    locked=0.0,
                    total=abs(qty),
                ))
        return balances

    async def place_order(
        self,
        symbol: str,
        side: str,
        quantity: float,
        order_type: str = "market",
    ) -> PlacedOrder:
        async with httpx.AsyncClient(timeout=10.0, verify=False) as client:
            accounts_r = await client.get(
                f"{_BASE}/portfolio/accounts",
                headers=self._headers(),
            )
        accounts = self._check(accounts_r, "accounts")
        account_id = (accounts[0] if isinstance(accounts, list) else accounts).get("accountId", "")

        body = json.dumps({"orders": [{
            "conid": 0,          # TODO: risolvi conId da symbol prima del trade
            "secType": "STK",
            "orderType": "MKT" if order_type.lower() == "market" else "LMT",
            "side": side.upper(),
            "quantity": quantity,
            "tif": "DAY",
        }]})
        async with httpx.AsyncClient(timeout=10.0, verify=False) as client:
            r = await client.post(
                f"{_BASE}/iserver/account/{account_id}/orders",
                content=body,
                headers=self._headers(),
            )
        data = self._check(r, "place_order")
        result = data[0] if isinstance(data, list) else data
        return PlacedOrder(
            exchange_order_id=str(result.get("order_id", result.get("orderId", "unknown"))),
            symbol=symbol,
            side=side.lower(),
            executed_qty=quantity,
            status=result.get("order_status", "Submitted"),
            raw=result,
        )
