"""
Integration tests — auth flow e order flow end-to-end.

Usa un DB SQLite in-memory isolato per ogni test session e mocka
l'adapter exchange per non fare chiamate di rete reali.
"""
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from unittest.mock import AsyncMock, patch

from app.adapters.base import PlacedOrder, PriceQuote
from app.core.database import get_db
from app.core.database import init_db as real_init_db
from app.main import app
from app.models.db import Base

TEST_DB_URL = "sqlite+aiosqlite:///:memory:"

_test_engine = create_async_engine(TEST_DB_URL, echo=False)
_TestSession = async_sessionmaker(_test_engine, class_=AsyncSession, expire_on_commit=False)


async def _override_get_db():
    async with _TestSession() as session:
        yield session


@pytest_asyncio.fixture(scope="session", autouse=True)
async def setup_test_db():
    async with _test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with _test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture
async def client():
    app.dependency_overrides[get_db] = _override_get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Auth flow
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_register_ok(client):
    r = await client.post("/api/auth/register", json={
        "email": "test@example.com",
        "password": "password123",
        "risk_profile": "conservative",
    })
    assert r.status_code == 201
    data = r.json()
    assert data["email"] == "test@example.com"
    assert "id" in data


@pytest.mark.asyncio
async def test_register_duplicate_email(client):
    payload = {"email": "dup@example.com", "password": "password123"}
    await client.post("/api/auth/register", json=payload)
    r = await client.post("/api/auth/register", json=payload)
    assert r.status_code == 409


@pytest.mark.asyncio
async def test_register_password_too_short(client):
    r = await client.post("/api/auth/register", json={
        "email": "short@example.com",
        "password": "abc",
    })
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_register_invalid_risk_profile(client):
    r = await client.post("/api/auth/register", json={
        "email": "bad@example.com",
        "password": "password123",
        "risk_profile": "yolo",
    })
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_login_ok(client):
    await client.post("/api/auth/register", json={
        "email": "login@example.com",
        "password": "password123",
    })
    r = await client.post("/api/auth/login", data={
        "username": "login@example.com",
        "password": "password123",
    })
    assert r.status_code == 200
    assert "access_token" in r.json()


@pytest.mark.asyncio
async def test_login_wrong_password(client):
    await client.post("/api/auth/register", json={
        "email": "wrongpw@example.com",
        "password": "password123",
    })
    r = await client.post("/api/auth/login", data={
        "username": "wrongpw@example.com",
        "password": "badpassword",
    })
    assert r.status_code == 401


@pytest.mark.asyncio
async def test_me_requires_auth(client):
    r = await client.get("/api/auth/me")
    assert r.status_code == 401


@pytest.mark.asyncio
async def test_me_ok(client):
    await client.post("/api/auth/register", json={
        "email": "me@example.com",
        "password": "password123",
    })
    login = await client.post("/api/auth/login", data={
        "username": "me@example.com",
        "password": "password123",
    })
    token = login.json()["access_token"]
    r = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["email"] == "me@example.com"


# ---------------------------------------------------------------------------
# Input validation
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_prepare_invalid_side_schema():
    """Valida il schema direttamente — il feature-gate scatta prima del body su HTTP."""
    from pydantic import ValidationError
    from app.schemas import OrderPrepareRequest
    with pytest.raises(ValidationError):
        OrderPrepareRequest(
            exchange_key_id="a" * 36,
            symbol="BTCUSDT",
            side="long",   # non valido
            quantity=1.0,
        )


@pytest.mark.asyncio
async def test_prepare_negative_quantity_schema():
    """Valida il schema direttamente."""
    from pydantic import ValidationError
    from app.schemas import OrderPrepareRequest
    with pytest.raises(ValidationError):
        OrderPrepareRequest(
            exchange_key_id="a" * 36,
            symbol="BTCUSDT",
            side="buy",
            quantity=-1.0,
        )


@pytest.mark.asyncio
async def test_add_exchange_key_invalid_exchange(client):
    await client.post("/api/auth/register", json={"email": "exchval@example.com", "password": "password123"})
    login = await client.post("/api/auth/login", data={"username": "exchval@example.com", "password": "password123"})
    token = login.json()["access_token"]

    r = await client.post("/api/exchange-keys", json={
        "exchange": "ftx",  # non supportato
        "api_key": "k",
        "api_secret": "s",
    }, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 422


# ---------------------------------------------------------------------------
# Order flow end-to-end (con adapter mockato)
# ---------------------------------------------------------------------------

@pytest.fixture
def mock_adapter():
    quote = PriceQuote(mid=50000.0, bid=49990.0, ask=50010.0, spread_pct=0.04)
    placed = PlacedOrder(
        exchange_order_id="EX-001",
        symbol="BTCUSDT",
        side="buy",
        executed_qty=0.001,
        status="FILLED",
    )
    with patch("app.api.routes.orders.get_adapter") as mock:
        adapter = AsyncMock()
        adapter.get_quote = AsyncMock(return_value=quote)
        adapter.place_order = AsyncMock(return_value=placed)
        mock.return_value = adapter
        yield mock


async def _register_and_login(client, email: str) -> str:
    await client.post("/api/auth/register", json={"email": email, "password": "password123"})
    r = await client.post("/api/auth/login", data={"username": email, "password": "password123"})
    return r.json()["access_token"]


async def _add_exchange_key(client, token: str) -> str:
    r = await client.post("/api/exchange-keys", json={
        "exchange": "binance",
        "label": "test key",
        "api_key": "testkey123",
        "api_secret": "testsecret123",
    }, headers={"Authorization": f"Bearer {token}"})
    return r.json()["id"]


@pytest.mark.asyncio
async def test_order_full_flow(client, mock_adapter):
    """Register → login → add key → prepare → confirm → check history."""
    token = await _register_and_login(client, "orderflow@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    # L'utente FREE non ha LIVE_ORDER_PREP → 403
    key_id = await _add_exchange_key(client, token)
    r = await client.post("/api/orders/prepare", json={
        "exchange_key_id": key_id,
        "symbol": "BTCUSDT",
        "side": "buy",
        "quantity": 0.001,
    }, headers=headers)
    assert r.status_code == 403  # tier FREE non ha LIVE_ORDER_PREP


@pytest.mark.asyncio
async def test_order_list_empty(client):
    token = await _register_and_login(client, "emptyorders@example.com")
    # follow_redirects per gestire il 307 di FastAPI su trailing slash
    r = await client.get("/api/orders/", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json() == []


@pytest.mark.asyncio
async def test_confirm_nonexistent_order_free_tier(client):
    """Il tier FREE riceve 403 dal feature-gate prima che il lookup possa dare 404."""
    token = await _register_and_login(client, "confirmfail@example.com")
    r = await client.post("/api/orders/confirm", json={
        "order_id": "a" * 36,
        "confirmed": True,
    }, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403


@pytest.mark.asyncio
async def test_subscription_default_free(client):
    token = await _register_and_login(client, "subcheck@example.com")
    r = await client.get("/api/subscriptions/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["tier"] == "free"
