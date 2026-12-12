"""
AurumGuard AI — Backend FastAPI
Entry point dell'applicazione.

Modello: SaaS a 3 tier (Free/Pro/Premium) + Bring-Your-Own-Keys con conferma utente.
Il software è uno strumento di analisi e segnali. Nessun ordine viene mai
inviato senza una conferma esplicita dell'utente.
"""
import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from sqlalchemy import update

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.core.limiter import limiter
from app.core.logging import setup_logging
from app.api.routes import auth, backtest, goals, subscriptions, billing, signals, exchange_keys, orders, admin, referral, suggestions, public, agent, ai_analysis, admin_billing, notifications, demo as demo_routes, portfolio, watchlist, news, tax
from app.models.db import Order
from app.services.demo_service import ensure_demo_account
from app.services.watchlist_service import run_alert_checker

logger = setup_logging()
_bg_logger = logging.getLogger("aurumguard.cleanup")

CLEANUP_INTERVAL_SECONDS = 60


async def _expire_pending_orders() -> None:
    """Marca come 'expired' tutti gli ordini pending_confirmation con TTL scaduto."""
    while True:
        await asyncio.sleep(CLEANUP_INTERVAL_SECONDS)
        try:
            async with AsyncSessionLocal() as db:
                result = await db.execute(
                    update(Order)
                    .where(
                        Order.status == "pending_confirmation",
                        Order.expires_at < datetime.now(timezone.utc),
                    )
                    .values(status="expired")
                )
                if result.rowcount:
                    await db.commit()
                    _bg_logger.info("Scaduti %d ordini pending", result.rowcount)
        except Exception as exc:  # noqa: BLE001
            _bg_logger.warning("Cleanup ordini fallito: %s", exc)


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(_expire_pending_orders())
    alert_task = asyncio.create_task(run_alert_checker())
    # Crea / aggiorna account demo con dati precaricati
    try:
        async with AsyncSessionLocal() as db:
            await ensure_demo_account(db)
    except Exception as exc:
        logger.warning("Setup account demo fallito: %s", exc)
    logger.info("🟢 AurumGuard backend avviato (env=%s)", settings.ENVIRONMENT)
    yield
    task.cancel()
    alert_task.cancel()
    logger.info("🔴 AurumGuard backend arrestato")


app = FastAPI(
    title="AurumGuard AI",
    version="0.1.0",
    description="Autonomous trading tooling. Risk first. Analysis & signals only.",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Routers ---
app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(subscriptions.router, prefix="/api/subscriptions", tags=["subscriptions"])
app.include_router(billing.router, prefix="/api/billing", tags=["billing"])
app.include_router(exchange_keys.router, prefix="/api/exchange-keys", tags=["exchange-keys"])
app.include_router(signals.router, prefix="/api/signals", tags=["signals"])
app.include_router(orders.router, prefix="/api/orders", tags=["orders"])
app.include_router(goals.router, prefix="/api/goals", tags=["goals"])
app.include_router(backtest.router, prefix="/api/backtest", tags=["backtest"])
app.include_router(admin.router,       prefix="/api/admin",       tags=["admin"])
app.include_router(referral.router,    prefix="/api/referral",    tags=["referral"])
app.include_router(suggestions.router, prefix="/api/suggestions", tags=["suggestions"])
app.include_router(public.router,      prefix="/api/public",      tags=["public"])
app.include_router(agent.router,         prefix="/api/agent",         tags=["agent"])
app.include_router(ai_analysis.router,  prefix="/api/ai-analysis",  tags=["ai-analysis"])
app.include_router(admin_billing.router,  prefix="/api/admin/billing", tags=["admin-billing"])
app.include_router(notifications.router,  prefix="/api/notifications", tags=["notifications"])
app.include_router(demo_routes.router,    prefix="/api/demo",          tags=["demo"])
app.include_router(portfolio.router,      prefix="/api/portfolio",      tags=["portfolio"])
app.include_router(watchlist.router,      prefix="/api/watchlist",      tags=["watchlist"])
app.include_router(news.router,           prefix="/api/news",           tags=["news"])
app.include_router(tax.router,            prefix="/api/tax",            tags=["tax"])


@app.get("/health", tags=["system"])
async def health():
    return {"status": "ok", "service": "aurumguard", "version": "0.1.0"}


# Serve built frontend (must be last — catch-all)
import os as _os
_static_dir = _os.path.join(_os.path.dirname(__file__), "static")
if _os.path.isdir(_static_dir):
    app.mount("/assets", StaticFiles(directory=_os.path.join(_static_dir, "assets")), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa_fallback(full_path: str):
        index = _os.path.join(_static_dir, "index.html")
        return FileResponse(index)
