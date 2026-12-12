"""Engine e sessione async SQLAlchemy."""
from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.models.db import Base

# asyncpg non gestisce SSL sulla rete interna di Fly — disabilitarlo esplicitamente
_connect_args = {"ssl": False} if settings.DATABASE_URL.startswith("postgresql+asyncpg://") else {}
engine = create_async_engine(settings.DATABASE_URL, echo=False, connect_args=_connect_args)
SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
AsyncSessionLocal = SessionLocal  # alias usato dal background task di cleanup


async def init_db() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with SessionLocal() as session:
        yield session
