"""initial_schema

Revision ID: 2b6d03e3b4d4
Revises:
Create Date: 2026-06-09 21:33:20.148626

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = '2b6d03e3b4d4'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("email", sa.String(255), nullable=False, unique=True, index=True),
        sa.Column("hashed_password", sa.String(255), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, default=True),
        sa.Column("risk_profile", sa.String(20), nullable=False, default="conservative"),
        sa.Column("stripe_customer_id", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "subscriptions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False, unique=True),
        sa.Column("tier", sa.String(20), nullable=False, default="free"),
        sa.Column("status", sa.String(20), nullable=False, default="active"),
        sa.Column("stripe_subscription_id", sa.String(255), nullable=True),
        sa.Column("current_period_end", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "exchange_keys",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("exchange", sa.String(40), nullable=False),
        sa.Column("label", sa.String(80), nullable=False, default=""),
        sa.Column("encrypted_api_key", sa.String(512), nullable=False),
        sa.Column("encrypted_api_secret", sa.String(512), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "orders",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("exchange_key_id", sa.String(36), nullable=False),
        sa.Column("exchange", sa.String(40), nullable=False),
        sa.Column("symbol", sa.String(20), nullable=False),
        sa.Column("side", sa.String(4), nullable=False),
        sa.Column("quantity", sa.Float(), nullable=False),
        sa.Column("order_type", sa.String(20), nullable=False, default="market"),
        sa.Column("estimated_price", sa.Float(), nullable=True),
        sa.Column("risk_status", sa.String(20), nullable=False),
        sa.Column("risk_reason", sa.String(255), nullable=False, default=""),
        sa.Column("status", sa.String(30), nullable=False, default="pending_confirmation"),
        sa.Column("exchange_order_id", sa.String(255), nullable=True),
        sa.Column("exchange_status", sa.String(50), nullable=True),
        sa.Column("executed_qty", sa.Float(), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("orders")
    op.drop_table("exchange_keys")
    op.drop_table("subscriptions")
    op.drop_table("users")
