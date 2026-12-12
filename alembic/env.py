"""Alembic env — psycopg2 sync per Postgres, aiosqlite async per SQLite locale."""
import re
from logging.config import fileConfig

from sqlalchemy import engine_from_config, pool
from alembic import context

from app.core.config import settings

config = context.config


def _sync_url(url: str) -> str:
    """Converte l'URL async dell'app in un URL sync per Alembic.

    postgresql+asyncpg://...  →  postgresql+psycopg2://...?sslmode=disable
    sqlite+aiosqlite://...    →  sqlite://...
    """
    if url.startswith("postgresql+asyncpg://"):
        url = url.replace("postgresql+asyncpg://", "postgresql+psycopg2://", 1)
        # Rimuovi parametri SSL incompatibili con psycopg2
        url = re.sub(r"[?&]ssl=[^&]*", "", url)
        url = re.sub(r"[?&]sslmode=[^&]*", "", url)
        # Aggiungi sslmode=disable: rete interna Fly non richiede SSL
        sep = "&" if "?" in url else "?"
        url = f"{url}{sep}sslmode=disable"
    elif url.startswith("sqlite+aiosqlite://"):
        url = url.replace("sqlite+aiosqlite://", "sqlite://", 1)
    return url


config.set_main_option("sqlalchemy.url", _sync_url(settings.DATABASE_URL))

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

from app.models.db import Base  # noqa: E402
target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()
    connectable.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
