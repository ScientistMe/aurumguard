"""add watchlist and price alerts tables

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
Create Date: 2026-06-11
"""
from alembic import op
import sqlalchemy as sa

revision = "f6a7b8c9d0e1"
down_revision = "e5f6a7b8c9d0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "watchlist_items",
        sa.Column("id",       sa.String(36), primary_key=True),
        sa.Column("user_id",  sa.String(36), sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("symbol",   sa.String(20), nullable=False),
        sa.Column("nickname", sa.String(80), nullable=True),
        sa.Column("added_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "price_alerts",
        sa.Column("id",                 sa.String(36), primary_key=True),
        sa.Column("user_id",            sa.String(36), sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("watchlist_item_id",  sa.String(36), sa.ForeignKey("watchlist_items.id"), nullable=False, index=True),
        sa.Column("symbol",             sa.String(20), nullable=False),
        sa.Column("condition",          sa.String(10), nullable=False),   # above | below
        sa.Column("target_price",       sa.Float,      nullable=False),
        sa.Column("is_active",          sa.Boolean,    nullable=False, default=True),
        sa.Column("is_triggered",       sa.Boolean,    nullable=False, default=False),
        sa.Column("triggered_at",       sa.DateTime(timezone=True), nullable=True),
        sa.Column("triggered_price",    sa.Float,      nullable=True),
        sa.Column("note",               sa.String(255), nullable=True),
        sa.Column("created_at",         sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("price_alerts")
    op.drop_table("watchlist_items")
