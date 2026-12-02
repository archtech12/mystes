"""add order_charges table and additional_charges_total on orders

Revision ID: 20261202_0012
Revises: 20261201_0011
Create Date: 2026-12-02
"""

import sqlalchemy as sa
from alembic import op

revision = "20261202_0012"
down_revision = "20261201_0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("orders") as batch_op:
        batch_op.add_column(
            sa.Column(
                "additional_charges_total",
                sa.Numeric(12, 2),
                server_default="0.00",
                nullable=False,
            )
        )

    op.create_table(
        "order_charges",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("order_id", sa.Integer(), nullable=False),
        sa.Column("label", sa.String(length=100), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("notes", sa.String(length=255), nullable=True),
        sa.ForeignKeyConstraint(["order_id"], ["orders.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_order_charges_order_id", "order_charges", ["order_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_order_charges_order_id", table_name="order_charges")
    op.drop_table("order_charges")
    with op.batch_alter_table("orders") as batch_op:
        batch_op.drop_column("additional_charges_total")
