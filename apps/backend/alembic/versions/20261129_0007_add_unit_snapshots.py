"""add immutable unit snapshots to transaction lines

Revision ID: 20261129_0007
Revises: 20261129_0006
Create Date: 2026-11-29
"""

import sqlalchemy as sa

from alembic import op

revision = "20261129_0007"
down_revision = "20261129_0006"
branch_labels = None
depends_on = None


def _add_snapshot_columns(table: str) -> None:
    with op.batch_alter_table(table) as batch_op:
        batch_op.add_column(sa.Column("product_unit_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("transaction_unit_code", sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column("transaction_quantity", sa.Numeric(18, 6), nullable=True))
        batch_op.add_column(sa.Column("conversion_factor", sa.Numeric(18, 6), nullable=True))
        batch_op.add_column(sa.Column("base_quantity", sa.Numeric(18, 6), nullable=True))
        batch_op.create_foreign_key(f"fk_{table}_product_unit", "product_units", ["product_unit_id"], ["id"])


def upgrade() -> None:
    _add_snapshot_columns("stock_movements")
    _add_snapshot_columns("order_items")
    _add_snapshot_columns("grn_items")


def _drop_snapshot_columns(table: str) -> None:
    with op.batch_alter_table(table) as batch_op:
        batch_op.drop_constraint(f"fk_{table}_product_unit", type_="foreignkey")
        batch_op.drop_column("base_quantity")
        batch_op.drop_column("conversion_factor")
        batch_op.drop_column("transaction_quantity")
        batch_op.drop_column("transaction_unit_code")
        batch_op.drop_column("product_unit_id")


def downgrade() -> None:
    _drop_snapshot_columns("grn_items")
    _drop_snapshot_columns("order_items")
    _drop_snapshot_columns("stock_movements")
