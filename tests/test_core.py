"""Test unitari su feature-gating e risk engine (nessuna rete, nessun Stripe)."""
from app.core.tiers import Feature, Tier, has_feature, get_limit
from app.services import risk_engine


# --- Tier / feature-gating ---
def test_free_non_ha_whale():
    assert not has_feature(Tier.FREE, Feature.WHALE_INTELLIGENCE)


def test_pro_ha_backtest_ma_non_live():
    assert has_feature(Tier.PRO, Feature.BACKTEST)
    assert not has_feature(Tier.PRO, Feature.LIVE_ORDER_PREP)


def test_premium_ha_tutto():
    for f in Feature:
        assert has_feature(Tier.PREMIUM, f)


def test_limiti_free():
    assert get_limit(Tier.FREE, "exchange_keys") == 1
    assert get_limit(Tier.PREMIUM, "exchange_keys") is None


# --- Risk engine ---
def test_reject_quantita_zero():
    c = risk_engine.OrderCandidate("BTCUSDT", "buy", 0, 100.0)
    assert risk_engine.evaluate(c).status == "rejected"


def test_reject_dati_stale():
    c = risk_engine.OrderCandidate("BTCUSDT", "buy", 1, 100.0, data_is_fresh=False)
    assert risk_engine.evaluate(c).status == "rejected"


def test_reject_spread_alto():
    c = risk_engine.OrderCandidate("BTCUSDT", "buy", 1, 100.0, spread_pct=5.0)
    assert risk_engine.evaluate(c).status == "rejected"


def test_reject_edge_sotto_costi():
    c = risk_engine.OrderCandidate("BTCUSDT", "buy", 1, 100.0, expected_edge_pct=0.1)
    assert risk_engine.evaluate(c).status == "rejected"


def test_approve_valido():
    c = risk_engine.OrderCandidate("BTCUSDT", "buy", 1, 100.0, spread_pct=0.1, expected_edge_pct=1.0)
    assert risk_engine.evaluate(c).status == "approved"
