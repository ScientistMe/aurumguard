"""Configurazione pytest condivisa tra tutti i test."""
import pytest
from app.core.limiter import limiter


@pytest.fixture(autouse=True)
def disable_rate_limiter():
    """Disabilita slowapi nei test per evitare falsi rate-limit errors."""
    limiter.enabled = False
    yield
    limiter.enabled = True
