"""create users, sessions, activity logs and seed initial business owner

Revision ID: 20261130_0009
Revises: 20261130_0008
Create Date: 2026-11-30
"""

import sqlalchemy as sa
from alembic import op

# Revision identifiers
revision = "20261130_0009"
down_revision = "20261130_0008"
branch_labels = None
depends_on = None

# Pre-computed PBKDF2-HMAC-SHA256 hashes
# password: "owner123"
DEFAULT_OWNER_PW = (
    "pbkdf2_sha256$f599baec92d733d1795d02f519f513f0$4c7106fda8923bb3f3f0021248d10787da1327da0e16c59728188172bf1af3da"
)
# pin: "1234"
DEFAULT_OWNER_PIN = (
    "pbkdf2_sha256$c5d4a56874013b16ed284c27ef05e6d6$3acb383f8572f6e62b8ee42cbb7bb61533cc571ce5ca7e77cc95bffa2df211f8"
)


def upgrade() -> None:
    # 1. users table
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("username", sa.String(length=50), nullable=False),
        sa.Column("full_name", sa.String(length=100), nullable=False),
        sa.Column("role", sa.String(length=30), nullable=False, server_default="CASHIER"),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("pin_hash", sa.String(length=255), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="1"),
        sa.Column("is_owner", sa.Boolean(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("username"),
    )
    op.create_index("ix_users_username", "users", ["username"], unique=True)

    # 2. user_sessions table
    op.create_table(
        "user_sessions",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("token", sa.String(length=64), nullable=False),
        sa.Column("device_id", sa.String(length=100), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("is_revoked", sa.Boolean(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token"),
    )
    op.create_index("ix_user_sessions_token", "user_sessions", ["token"], unique=True)
    op.create_index("ix_user_sessions_user_id", "user_sessions", ["user_id"])

    # 3. user_activity_logs table
    op.create_table(
        "user_activity_logs",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("action", sa.String(length=100), nullable=False),
        sa.Column("resource_type", sa.String(length=50), nullable=True),
        sa.Column("resource_id", sa.String(length=50), nullable=True),
        sa.Column("details", sa.String(length=500), nullable=True),
        sa.Column("ip_address", sa.String(length=50), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_user_activity_logs_user_id", "user_activity_logs", ["user_id"])

    # 4. Seed default business owner
    users_table = sa.table(
        "users",
        sa.column("username", sa.String),
        sa.column("full_name", sa.String),
        sa.column("role", sa.String),
        sa.column("password_hash", sa.String),
        sa.column("pin_hash", sa.String),
        sa.column("is_active", sa.Boolean),
        sa.column("is_owner", sa.Boolean),
    )
    op.bulk_insert(
        users_table,
        [
            {
                "username": "owner",
                "full_name": "Business Owner",
                "role": "OWNER",
                "password_hash": DEFAULT_OWNER_PW,
                "pin_hash": DEFAULT_OWNER_PIN,
                "is_active": True,
                "is_owner": True,
            }
        ],
    )


def downgrade() -> None:
    op.drop_table("user_activity_logs")
    op.drop_table("user_sessions")
    op.drop_table("users")
