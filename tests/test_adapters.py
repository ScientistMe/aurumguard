"""Unit tests for exchange adapters (no network calls)."""
import hashlib
import hmac

from app.adapters.binance import BinanceAdapter


def test_sign_is_deterministic():
    adapter = BinanceAdapter("key", "secret")
    params = {"symbol": "BTCUSDT", "side": "BUY", "type": "MARKET", "quantity": "0.001", "timestamp": "1699000000000"}
    assert adapter._sign(params) == adapter._sign(params)


def test_sign_output_is_64_char_hex():
    adapter = BinanceAdapter("key", "secret")
    sig = adapter._sign({"a": "1"})
    assert len(sig) == 64
    assert all(c in "0123456789abcdef" for c in sig)


def test_sign_matches_stdlib_hmac():
    secret = "test_secret"
    adapter = BinanceAdapter("key", secret)
    params = {"symbol": "BTCUSDT", "quantity": "1", "timestamp": "1000"}
    qs = "symbol=BTCUSDT&quantity=1&timestamp=1000"
    expected = hmac.new(secret.encode(), qs.encode(), hashlib.sha256).hexdigest()
    assert adapter._sign(params) == expected


def test_sign_changes_with_different_secret():
    params = {"symbol": "BTCUSDT", "timestamp": "1000"}
    assert BinanceAdapter("k", "secret_a")._sign(params) != BinanceAdapter("k", "secret_b")._sign(params)


def test_sign_changes_with_different_params():
    adapter = BinanceAdapter("k", "secret")
    assert adapter._sign({"qty": "1"}) != adapter._sign({"qty": "2"})
