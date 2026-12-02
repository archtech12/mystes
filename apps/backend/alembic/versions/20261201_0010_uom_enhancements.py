"""enhance UOM with wholesale prices, fractional overrides, decimal stock precision, and standard Nigerian trade units

Revision ID: 20261201_0010
Revises: 20261130_0009
Create Date: 2026-12-01
"""

import sqlalchemy as sa
from alembic import op

revision = "20261201_0010"
down_revision = "20261130_0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Seed additional standard Nigerian wholesale/retail units safely
    conn = op.get_bind()
    extra_units = [
        ("QUALITY", "Quality", "COUNT", False),
        ("ROLL", "Roll", "COUNT", False),
        ("TRAY", "Tray", "COUNT", False),
        ("SACHET", "Sachet", "COUNT", False),
        ("BALE", "Bale", "COUNT", False),
        ("SET", "Set", "COUNT", False),
    ]
    for code, name, dimension, allows_fractional in extra_units:
        exists = conn.execute(
            sa.text("SELECT id FROM units WHERE code = :code OR LOWER(name) = LOWER(:name)"),
            {"code": code, "name": name},
        ).first()
        if not exists:
            conn.execute(
                sa.text(
                    "INSERT INTO units (code, name, dimension, allows_fractional, is_active) "
                    "VALUES (:code, :name, :dimension, :allows_fractional, 1)"
                ),
                {
                    "code": code,
                    "name": name,
                    "dimension": dimension,
                    "allows_fractional": 1 if allows_fractional else 0,
                },
            )

    # 2. Extend product_units with wholesale_price and optional product-level fractional override
    with op.batch_alter_table("product_units") as batch_op:
        batch_op.add_column(sa.Column("wholesale_price", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("allows_fractional", sa.Boolean(), nullable=True))

    # 3. Support decimal quantities in stock levels, movements, orders, and GRNs
    with op.batch_alter_table("products") as batch_op:
        batch_op.alter_column(
            "reorder_level",
            existing_type=sa.Integer(),
            type_=sa.Numeric(18, 6),
            existing_nullable=False,
        )

    with op.batch_alter_table("stock_levels") as batch_op:
        batch_op.alter_column(
            "quantity_on_hand",
            existing_type=sa.Integer(),
            type_=sa.Numeric(18, 6),
            existing_nullable=False,
        )

    with op.batch_alter_table("stock_movements") as batch_op:
        batch_op.alter_column(
            "quantity_delta",
            existing_type=sa.Integer(),
            type_=sa.Numeric(18, 6),
            existing_nullable=False,
        )
        batch_op.alter_column(
            "quantity_before",
            existing_type=sa.Integer(),
            type_=sa.Numeric(18, 6),
            existing_nullable=False,
        )
        batch_op.alter_column(
            "quantity_after",
            existing_type=sa.Integer(),
            type_=sa.Numeric(18, 6),
            existing_nullable=False,
        )

    with op.batch_alter_table("order_items") as batch_op:
        batch_op.alter_column(
            "quantity",
            existing_type=sa.Integer(),
            type_=sa.Numeric(18, 6),
            existing_nullable=False,
        )

    with op.batch_alter_table("grn_items") as batch_op:
        batch_op.alter_column(
            "quantity_received",
            existing_type=sa.Integer(),
            type_=sa.Numeric(18, 6),
            existing_nullable=False,
        )


def downgrade() -> None:
    with op.batch_alter_table("grn_items") as batch_op:
        batch_op.alter_column(
            "quantity_received",
            existing_type=sa.Numeric(18, 6),
            type_=sa.Integer(),
            existing_nullable=False,
        )

    with op.batch_alter_table("order_items") as batch_op:
        batch_op.alter_column(
            "quantity",
            existing_type=sa.Numeric(18, 6),
            type_=sa.Integer(),
            existing_nullable=False,
        )

    with op.batch_alter_table("stock_movements") as batch_op:
        batch_op.alter_column(
            "quantity_after",
            existing_type=sa.Numeric(18, 6),
            type_=sa.Integer(),
            existing_nullable=False,
        )
        batch_op.alter_column(
            "quantity_before",
            existing_type=sa.Numeric(18, 6),
            type_=sa.Integer(),
            existing_nullable=False,
        )
        batch_op.alter_column(
            "quantity_delta",
            existing_type=sa.Numeric(18, 6),
            type_=sa.Integer(),
            existing_nullable=False,
        )

    with op.batch_alter_table("stock_levels") as batch_op:
        batch_op.alter_column(
            "quantity_on_hand",
            existing_type=sa.Numeric(18, 6),
            type_=sa.Integer(),
            existing_nullable=False,
        )

    with op.batch_alter_table("products") as batch_op:
        batch_op.alter_column(
            "reorder_level",
            existing_type=sa.Numeric(18, 6),
            type_=sa.Integer(),
            existing_nullable=False,
        )

    with op.batch_alter_table("product_units") as batch_op:
        batch_op.drop_column("allows_fractional")
        batch_op.drop_column("wholesale_price")
