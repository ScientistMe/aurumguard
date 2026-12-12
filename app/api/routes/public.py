"""Public endpoints — no authentication required."""
from fastapi import APIRouter
from app.core.tiers import TIER_FEATURES, TIER_LIMITS, TIER_PRICES, Tier

router = APIRouter()

_FEATURE_LABELS: dict[str, dict[str, str]] = {
    "crypto_discovery": {
        "en": "Crypto Discovery Engine",
        "fr": "Moteur de découverte crypto",
        "es": "Motor de descubrimiento cripto",
        "it": "Motore discovery crypto",
        "de": "Krypto-Entdeckungs-Engine",
        "ru": "Движок обнаружения крипто",
        "ja": "暗号発見エンジン",
        "zh": "加密货币发现引擎",
    },
    "goal_planner": {
        "en": "Financial Goal Planner",
        "fr": "Planificateur d'objectifs financiers",
        "es": "Planificador de objetivos financieros",
        "it": "Pianificatore obiettivi finanziari",
        "de": "Finanzziel-Planer",
        "ru": "Планировщик финансовых целей",
        "ja": "財務目標プランナー",
        "zh": "财务目标规划器",
    },
    "whale_intelligence": {
        "en": "Whale Intelligence",
        "fr": "Intelligence des baleines",
        "es": "Inteligencia de ballenas",
        "it": "Whale Intelligence",
        "de": "Wal-Intelligenz",
        "ru": "Аналитика китов",
        "ja": "クジラインテリジェンス",
        "zh": "巨鲸情报",
    },
    "backtest": {
        "en": "Strategy Backtesting",
        "fr": "Backtesting de stratégies",
        "es": "Backtesting de estrategias",
        "it": "Backtesting strategie",
        "de": "Strategie-Backtesting",
        "ru": "Бэктестинг стратегий",
        "ja": "戦略バックテスト",
        "zh": "策略回测",
    },
    "trade_suggestions": {
        "en": "AI Trade Suggestions",
        "fr": "Suggestions de trading IA",
        "es": "Sugerencias de trading IA",
        "it": "Suggerimenti trading IA",
        "de": "KI-Handelsvorschläge",
        "ru": "ИИ рекомендации",
        "ja": "AI取引提案",
        "zh": "AI交易建议",
    },
    "dry_run": {
        "en": "Paper Trading Mode",
        "fr": "Mode trading simulé",
        "es": "Modo trading simulado",
        "it": "Modalità paper trading",
        "de": "Paper-Trading-Modus",
        "ru": "Бумажная торговля",
        "ja": "ペーパートレードモード",
        "zh": "模拟交易模式",
    },
    "live_order_prep": {
        "en": "Live BYOK Orders",
        "fr": "Ordres BYOK en direct",
        "es": "Órdenes BYOK en vivo",
        "it": "Ordini BYOK live",
        "de": "Live BYOK Aufträge",
        "ru": "Живые ордера BYOK",
        "ja": "ライブBYOKオーダー",
        "zh": "实时BYOK订单",
    },
    "priority_signals": {
        "en": "Priority Market Signals",
        "fr": "Signaux de marché prioritaires",
        "es": "Señales de mercado prioritarias",
        "it": "Segnali di mercato prioritari",
        "de": "Prioritäts-Marktsignale",
        "ru": "Приоритетные рыночные сигналы",
        "ja": "優先市場シグナル",
        "zh": "优先市场信号",
    },
}


@router.get("/plans")
async def get_public_plans(lang: str = "en"):
    """Return plan catalog — no auth. Prices come from TIER_PRICES (single source of truth)."""
    lang = lang[:2].lower()
    if lang not in {"en", "fr", "es", "it", "de", "ru", "ja", "zh"}:
        lang = "en"

    plans = []
    for tier in (Tier.FREE, Tier.PRO, Tier.PREMIUM):
        features = TIER_FEATURES[tier]
        limits = TIER_LIMITS[tier]
        plans.append({
            "id": tier.value,
            "price_monthly": TIER_PRICES[tier],
            "price_annual": round(TIER_PRICES[tier] * 10, 2),  # 2 months free
            "features": [
                _FEATURE_LABELS.get(f.value, {}).get(lang, f.value)
                for f in features
            ],
            "limits": {
                "exchange_keys": limits["exchange_keys"],
                "watchlist_size": limits["watchlist_size"],
                "backtests_per_day": limits["backtests_per_day"],
            },
        })
    return {"plans": plans}
