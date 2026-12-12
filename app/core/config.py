"""Configurazione centralizzata via variabili d'ambiente (pydantic-settings)."""
from functools import lru_cache
from typing import Optional

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    ENVIRONMENT: str = "development"
    SECRET_KEY: str = "change-me-in-production"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24

    DATABASE_URL: str = "sqlite+aiosqlite:///./aurumguard.db"
    CORS_ORIGINS: list[str] = ["http://localhost:3000"]

    # Stripe
    STRIPE_SECRET_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""
    STRIPE_PRICE_PRO: str = ""
    STRIPE_PRICE_PREMIUM: str = ""

    # Chiave per cifrare le API key degli exchange (Fernet, base64 32 byte)
    KEY_ENCRYPTION_SECRET: str = ""

    # SMTP — opzionale, se vuoto le email vengono solo loggiate
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASS: str = ""
    SMTP_FROM: str = "noreply@aurumguard.com"
    SMTP_TLS: bool = True

    # PayPal — opzionale
    PAYPAL_CLIENT_ID: str = ""
    PAYPAL_CLIENT_SECRET: str = ""
    PAYPAL_BASE_URL: str = "https://api-m.sandbox.paypal.com"

    # URL pubblico del backend (usato per i redirect OAuth/PayPal)
    BACKEND_URL: str = "http://localhost:8000"

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def fix_postgres_url(cls, v: str) -> str:
        # Fly.io / Heroku iniettano "postgres://" — asyncpg vuole "postgresql+asyncpg://"
        if v.startswith("postgres://"):
            v = "postgresql+asyncpg://" + v[len("postgres://"):]
        elif v.startswith("postgresql://"):
            v = "postgresql+asyncpg://" + v[len("postgresql://"):]

        # asyncpg non accetta sslmode= come query param (usa ssl= nativo).
        # Sulla rete interna di Fly il postgres è raggiungibile senza SSL.
        if "postgresql+asyncpg://" in v:
            from urllib.parse import urlparse, urlencode, parse_qs, urlunparse
            parsed = urlparse(v)
            params = parse_qs(parsed.query, keep_blank_values=True)
            params.pop("sslmode", None)   # rimuove sslmode=disable / require
            new_query = urlencode({k: vv[0] for k, vv in params.items()})
            v = urlunparse(parsed._replace(query=new_query))

        return v


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
