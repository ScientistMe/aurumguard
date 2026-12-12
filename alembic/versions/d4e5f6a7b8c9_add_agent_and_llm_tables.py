"""add_agent_and_llm_tables

Revision ID: d4e5f6a7b8c9
Revises: c3f1a2b4d8e5
Create Date: 2026-06-10 12:00:00.000000

Aggiunge: agent_policies, agent_runs, user_llm_keys
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "d4e5f6a7b8c9"
down_revision: Union[str, Sequence[str], None] = "c3f1a2b4d8e5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "agent_policies",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("symbols_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("side", sa.String(10), nullable=False, server_default="both"),
        sa.Column("max_per_trade_usd", sa.Float(), nullable=False, server_default="100.0"),
        sa.Column("max_daily_trades", sa.Integer(), nullable=False, server_default="5"),
        sa.Column("max_daily_loss_pct", sa.Float(), nullable=False, server_default="2.0"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("mode", sa.String(10), nullable=False, server_default="dry_run"),
        sa.Column("trigger_type", sa.String(20), nullable=False, server_default="manual"),
        sa.Column("exchange_key_id", sa.String(36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_agent_policies_user_id", "agent_policies", ["user_id"])

    op.create_table(
        "agent_runs",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("policy_id", sa.String(36), sa.ForeignKey("agent_policies.id"), nullable=False),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("mode", sa.String(10), nullable=False),
        sa.Column("trades_attempted", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("trades_executed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total_pnl_usd", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("status", sa.String(20), nullable=False, server_default="running"),
        sa.Column("log_json", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_agent_runs_policy_id", "agent_runs", ["policy_id"])
    op.create_index("ix_agent_runs_user_id", "agent_runs", ["user_id"])

    op.create_table(
        "user_llm_keys",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("provider", sa.String(40), nullable=False),
        sa.Column("label", sa.String(80), nullable=False, server_default=""),
        sa.Column("encrypted_api_key", sa.String(512), nullable=False),
        sa.Column("model_preference", sa.String(80), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_user_llm_keys_user_id", "user_llm_keys", ["user_id"])


def downgrade() -> None:
    op.drop_table("user_llm_keys")
    op.drop_table("agent_runs")
    op.drop_table("agent_policies")
