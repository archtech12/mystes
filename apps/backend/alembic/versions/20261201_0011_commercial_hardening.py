"""add checkout idempotency key and staff attribution to orders

Revision ID: 20261201_0011
Revises: 20261201_0010
Create Date: 2026-12-01
"""

import sqlalchemy as sa
from alembic import op

revision = "20261201_0011"
down_revision = "20261201_0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("orders") as batch_op:
        batch_op.add_column(sa.Column("client_request_id", sa.String(length=80), nullable=True))
        batch_op.add_column(sa.Column("created_by_user_id", sa.Integer(), nullable=True))
        batch_op.create_index("ix_orders_client_request_id", ["client_request_id"], unique=True)
        batch_op.create_foreign_key(
            "fk_orders_created_by_user_id", "users", ["created_by_user_id"], ["id"]
        )


def downgrade() -> None:
    with op.batch_alter_table("orders") as batch_op:
        batch_op.drop_constraint("fk_orders_created_by_user_id", type_="foreignkey")
        batch_op.drop_index("ix_orders_client_request_id")
        batch_op.drop_column("created_by_user_id")
        batch_op.drop_column("client_request_id")
