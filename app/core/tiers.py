"""
Definizione dei tier di abbonamento e mappatura feature.

Single source of truth per cosa ogni piano sblocca. Il middleware di
autorizzazione legge da qui, così aggiungere/modificare un limite è una
sola riga e non sparpaglia logica di business nell'app.
"""
from __future__ import annotations
from enum import Enum


class Tier(str, Enum):
    FREE = "free"
    PRO = "pro"
    PREMIUM = "premium"


class Feature(str, Enum):
    CRYPTO_DISCOVERY = "crypto_discovery"
    WHALE_INTELLIGENCE = "whale_intelligence"
    GOAL_PLANNER = "goal_planner"
    BACKTEST = "backtest"
    DRY_RUN = "dry_run"
    LIVE_ORDER_PREP = "live_order_prep"   # prepara ordini BYOK (conferma utente a parte)
    PRIORITY_SIGNALS = "priority_signals"
    TRADE_SUGGESTIONS = "trade_suggestions"
    AGENTIC_DRY_RUN = "agentic_dry_run"  # agente simulato entro parametri utente
    AGENTIC_LIVE = "agentic_live"        # agente live (solo PREMIUM, con disclaimer MiCA)
    AI_ANALYSIS = "ai_analysis"          # analisi di mercato via LLM (BYOK)
    NEWS = "news"                        # news feed con sentiment (disponibile per tutti i tier)
    TAX_REPORT = "tax_report"            # report fiscale P&L (Pro+)


# Quali feature sblocca ogni tier
TIER_FEATURES: dict[Tier, set[Feature]] = {
    Tier.FREE: {
        Feature.CRYPTO_DISCOVERY,
        Feature.GOAL_PLANNER,
        Feature.NEWS,
    },
    Tier.PRO: {
        Feature.CRYPTO_DISCOVERY,
        Feature.GOAL_PLANNER,
        Feature.WHALE_INTELLIGENCE,
        Feature.BACKTEST,
        Feature.DRY_RUN,
        Feature.TRADE_SUGGESTIONS,
        Feature.AGENTIC_DRY_RUN,
        Feature.AI_ANALYSIS,
        Feature.NEWS,
        Feature.TAX_REPORT,
    },
    Tier.PREMIUM: {
        Feature.CRYPTO_DISCOVERY,
        Feature.GOAL_PLANNER,
        Feature.WHALE_INTELLIGENCE,
        Feature.BACKTEST,
        Feature.DRY_RUN,
        Feature.LIVE_ORDER_PREP,
        Feature.PRIORITY_SIGNALS,
        Feature.TRADE_SUGGESTIONS,
        Feature.AGENTIC_DRY_RUN,
        Feature.AGENTIC_LIVE,
        Feature.AI_ANALYSIS,
        Feature.NEWS,
        Feature.TAX_REPORT,
    },
}


# Limiti quantitativi per tier (None = illimitato)
TIER_LIMITS: dict[Tier, dict[str, int | None]] = {
    Tier.FREE:    {"watchlist_size": 5,    "exchange_keys": 1,    "backtests_per_day": 0,    "news_items": 10},
    Tier.PRO:     {"watchlist_size": 50,   "exchange_keys": 3,    "backtests_per_day": 20,   "news_items": 50},
    Tier.PREMIUM: {"watchlist_size": None, "exchange_keys": None, "backtests_per_day": None, "news_items": None},
}


# Prezzi mensili per tier (USD)
TIER_PRICES: dict[Tier, float] = {
    Tier.FREE: 0.0,
    Tier.PRO: 29.0,
    Tier.PREMIUM: 99.0,
}


def has_feature(tier: Tier, feature: Feature) -> bool:
    return feature in TIER_FEATURES.get(tier, set())


def get_limit(tier: Tier, key: str) -> int | None:
    return TIER_LIMITS.get(tier, {}).get(key, 0)
