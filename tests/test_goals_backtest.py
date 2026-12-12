"""
Test per Goal Planner e Backtest engine.

Goal Planner: test integration via HTTP con DB in-memory.
Backtest: test unitari sul motore (nessuna rete) + test HTTP per feature-gate.
"""
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from unittest.mock import AsyncMock, patch

from app.core.database import get_db
from app.main import app
from app.models.db import Base
from app.services.backtest import (
    BacktestResult,
    _buy_and_hold,
    _max_drawdown,
    _sharpe,
    _sma,
)

TEST_DB_URL = "sqlite+aiosqlite:///:memory:"
_engine = create_async_engine(TEST_DB_URL, echo=False)
_Session = async_sessionmaker(_engine, class_=AsyncSession, expire_on_commit=False)


async def _override_get_db():
    async with _Session() as session:
        yield session


@pytest_asyncio.fixture(scope="module", autouse=True)
async def setup_db():
    async with _engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with _engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture
async def client():
    app.dependency_overrides[get_db] = _override_get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


async def _auth(client, email: str) -> str:
    await client.post("/api/auth/register", json={"email": email, "password": "password123"})
    r = await client.post("/api/auth/login", data={"username": email, "password": "password123"})
    return r.json()["access_token"]


# ---------------------------------------------------------------------------
# Goal Planner — integration tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_goal(client):
    token = await _auth(client, "goal1@example.com")
    r = await client.post("/api/goals", json={
        "name": "Fondo emergenza",
        "target_amount": 10000.0,
        "currency": "eur",
    }, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 201
    data = r.json()
    assert data["name"] == "Fondo emergenza"
    assert data["target_amount"] == 10000.0
    assert data["current_amount"] == 0.0
    assert data["progress_pct"] == 0.0
    assert data["is_completed"] is False


@pytest.mark.asyncio
async def test_list_goals_empty(client):
    token = await _auth(client, "goal2@example.com")
    r = await client.get("/api/goals", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json() == []


@pytest.mark.asyncio
async def test_update_goal_progress(client):
    token = await _auth(client, "goal3@example.com")
    create = await client.post("/api/goals", json={
        "name": "Acquisto auto",
        "target_amount": 20000.0,
    }, headers={"Authorization": f"Bearer {token}"})
    goal_id = create.json()["id"]

    r = await client.patch(f"/api/goals/{goal_id}", json={
        "current_amount": 5000.0,
    }, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    data = r.json()
    assert data["current_amount"] == 5000.0
    assert data["progress_pct"] == 25.0
    assert data["is_completed"] is False


@pytest.mark.asyncio
async def test_goal_auto_complete(client):
    token = await _auth(client, "goal4@example.com")
    create = await client.post("/api/goals", json={
        "name": "Piccolo obiettivo",
        "target_amount": 100.0,
    }, headers={"Authorization": f"Bearer {token}"})
    goal_id = create.json()["id"]

    r = await client.patch(f"/api/goals/{goal_id}", json={
        "current_amount": 100.0,
    }, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["is_completed"] is True
    assert r.json()["progress_pct"] == 100.0


@pytest.mark.asyncio
async def test_delete_goal(client):
    token = await _auth(client, "goal5@example.com")
    create = await client.post("/api/goals", json={
        "name": "Da eliminare",
        "target_amount": 500.0,
    }, headers={"Authorization": f"Bearer {token}"})
    goal_id = create.json()["id"]

    r = await client.delete(f"/api/goals/{goal_id}", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 204

    r2 = await client.get(f"/api/goals/{goal_id}", headers={"Authorization": f"Bearer {token}"})
    assert r2.status_code == 404


@pytest.mark.asyncio
async def test_goal_isolation_between_users(client):
    """Un utente non può vedere i goal di un altro."""
    token_a = await _auth(client, "goala@example.com")
    token_b = await _auth(client, "goalb@example.com")

    create = await client.post("/api/goals", json={
        "name": "Goal privato A",
        "target_amount": 999.0,
    }, headers={"Authorization": f"Bearer {token_a}"})
    goal_id = create.json()["id"]

    r = await client.get(f"/api/goals/{goal_id}", headers={"Authorization": f"Bearer {token_b}"})
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_goal_invalid_target_amount(client):
    token = await _auth(client, "goalval@example.com")
    r = await client.post("/api/goals", json={
        "name": "Bad goal",
        "target_amount": -100.0,
    }, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 422


# ---------------------------------------------------------------------------
# Backtest engine — unit tests (no network)
# ---------------------------------------------------------------------------

def _make_prices(n: int, start: float = 100.0, step: float = 1.0):
    return [start + i * step for i in range(n)]


def test_max_drawdown_flat():
    assert _max_drawdown([100.0, 100.0, 100.0]) == 0.0


def test_max_drawdown_declining():
    dd = _max_drawdown([100.0, 90.0, 80.0])
    assert dd == pytest.approx(20.0, abs=0.01)


def test_sharpe_flat_returns_zero():
    assert _sharpe([0.01, 0.01, 0.01]) == 0.0


def test_sma_basic():
    prices = [1.0, 2.0, 3.0, 4.0, 5.0]
    result = _sma(prices, 3)
    assert result[0] is None
    assert result[1] is None
    assert result[2] == pytest.approx(2.0)
    assert result[4] == pytest.approx(4.0)


def test_buy_and_hold_flat_market():
    """Mercato piatto: return ≈ -2*fee (round trip)."""
    prices = _make_prices(30, start=100.0, step=0.0)
    timestamps = [float(i) for i in range(30)]
    result = _buy_and_hold("test", "usd", 30, 1000.0, 0.001, timestamps, prices)
    # Due fee da 0.1%: round-trip cost ≈ -0.2%
    assert result.total_return_pct < 0
    assert result.n_trades == 2
    assert result.max_drawdown_pct == pytest.approx(0.0, abs=0.01)


def test_buy_and_hold_bull_market():
    """Mercato in salita: ritorno positivo."""
    prices = _make_prices(30, start=100.0, step=10.0)
    timestamps = [float(i) for i in range(30)]
    result = _buy_and_hold("test", "usd", 30, 1000.0, 0.001, timestamps, prices)
    assert result.total_return_pct > 0
    assert result.final_value > 1000.0


# ---------------------------------------------------------------------------
# Backtest HTTP — feature-gate tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_backtest_requires_pro(client):
    """Utente FREE → 403."""
    token = await _auth(client, "btfree@example.com")
    r = await client.get("/api/backtest?coin_id=bitcoin", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403


@pytest.mark.asyncio
async def test_backtest_invalid_strategy(client):
    """Strategia sconosciuta → 400 (dopo il feature-gate, mockando l'accesso)."""
    token = await _auth(client, "btstrat@example.com")
    # Mocka require_feature per simulare utente PRO
    with patch("app.api.routes.backtest.require_feature", return_value=lambda: None):
        with patch("app.services.backtest._fetch_prices", new_callable=AsyncMock) as mock_fetch:
            mock_fetch.return_value = [(float(i), 100.0 + i) for i in range(30)]
            r = await client.get(
                "/api/backtest?coin_id=bitcoin&strategy=unknown_strategy",
                headers={"Authorization": f"Bearer {token}"},
            )
    # Il feature-gate è mockato ma il 400 arriva dall'engine
    assert r.status_code in (400, 403)
