"""add_missing_columns_and_tables

Revision ID: c3f1a2b4d8e5
Revises: a5ed411a9867
Create Date: 2026-06-10 00:00:00.000000

Aggiunge colonne mancanti su users e le tabelle subscription_events e referrals.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c3f1a2b4d8e5"
down_revision: Union[str, Sequence[str], None] = "a5ed411a9867"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ── users: colonne aggiunte dopo la migration iniziale ──────────
    op.add_column("users", sa.Column("is_admin", sa.Boolean(), nullable=False, server_default="false"))
    op.add_column("users", sa.Column("referral_code", sa.String(12), nullable=True))
    op.add_column("users", sa.Column("referred_by_code", sa.String(12), nullable=True))
    op.create_index("ix_users_referral_code", "users", ["referral_code"], unique=True)

    # ── subscription_events ─────────────────────────────────────────
    op.create_table(
        "subscription_events",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("event_type", sa.String(30), nullable=False),
        sa.Column("from_tier", sa.String(20), nullable=True),
        sa.Column("to_tier", sa.String(20), nullable=False),
        sa.Column("amount", sa.Float(), nullable=False, server_default="0"),
        sa.Column("currency", sa.String(10), nullable=False, server_default="usd"),
        sa.Column("stripe_payment_intent_id", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_subscription_events_user_id", "subscription_events", ["user_id"])

    # ── referrals ───────────────────────────────────────────────────
    op.create_table(
        "referrals",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("referrer_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("referee_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("level", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="signed_up"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("converted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_referrals_referrer_id", "referrals", ["referrer_id"])
    op.create_index("ix_referrals_referee_id", "referrals", ["referee_id"])


def downgrade() -> None:
    op.drop_table("referrals")
    op.drop_table("subscription_events")
    op.drop_index("ix_users_referral_code", table_name="users")
    op.drop_column("users", "referred_by_code")
    op.drop_column("users", "referral_code")
    op.drop_column("users", "is_admin")
