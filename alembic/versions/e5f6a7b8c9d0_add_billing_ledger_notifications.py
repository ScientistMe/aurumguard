"""add_billing_ledger_notifications

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-06-10
"""
from alembic import op
import sqlalchemy as sa

revision = "e5f6a7b8c9d0"
down_revision = "d4e5f6a7b8c9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # payments
    op.create_table(
        "payments",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("provider", sa.String(30), nullable=False),
        sa.Column("provider_payment_id", sa.String(255), nullable=True),
        sa.Column("amount_usd", sa.Float(), nullable=False),
        sa.Column("amount_native", sa.Float(), nullable=True),
        sa.Column("currency", sa.String(10), default="usd"),
        sa.Column("tier", sa.String(20), nullable=False),
        sa.Column("status", sa.String(20), default="pending"),
        sa.Column("metadata_json", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True)),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )

    # ledger_entries
    op.create_table(
        "ledger_entries",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("entry_number", sa.Integer(), nullable=False, index=True),
        sa.Column("entry_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("account_type", sa.String(30), nullable=False),
        sa.Column("debit_usd", sa.Float(), default=0.0),
        sa.Column("credit_usd", sa.Float(), default=0.0),
        sa.Column("currency", sa.String(10), default="usd"),
        sa.Column("description", sa.Text(), default=""),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=True, index=True),
        sa.Column("payment_id", sa.String(36), sa.ForeignKey("payments.id"), nullable=True),
        sa.Column("provider", sa.String(30), default=""),
        sa.Column("provider_reference", sa.String(255), default=""),
        sa.Column("previous_hash", sa.String(64), default=""),
        sa.Column("entry_hash", sa.String(64), default=""),
        sa.Column("created_at", sa.DateTime(timezone=True)),
    )

    # plan_prices
    op.create_table(
        "plan_prices",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("tier", sa.String(20), nullable=False, unique=True),
        sa.Column("monthly_usd", sa.Float(), nullable=False),
        sa.Column("yearly_usd", sa.Float(), nullable=True),
        sa.Column("stripe_monthly_price_id", sa.String(255), nullable=True),
        sa.Column("stripe_yearly_price_id", sa.String(255), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True)),
        sa.Column("updated_by", sa.String(36), sa.ForeignKey("users.id"), nullable=True),
    )

    # wallet_configs
    op.create_table(
        "wallet_configs",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("provider", sa.String(30), nullable=False, unique=True),
        sa.Column("is_enabled", sa.Boolean(), default=False),
        sa.Column("wallet_address", sa.String(255), nullable=True),
        sa.Column("label", sa.String(80), default=""),
        sa.Column("updated_at", sa.DateTime(timezone=True)),
        sa.Column("updated_by", sa.String(36), sa.ForeignKey("users.id"), nullable=True),
    )

    # notifications
    op.create_table(
        "notifications",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("type", sa.String(40), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("body", sa.Text(), default=""),
        sa.Column("is_read", sa.Boolean(), default=False),
        sa.Column("action_url", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True)),
    )


def downgrade() -> None:
    op.drop_table("notifications")
    op.drop_table("wallet_configs")
    op.drop_table("plan_prices")
    op.drop_table("ledger_entries")
    op.drop_table("payments")
