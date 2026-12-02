"""create units and product packaging configurations

Revision ID: 20261129_0006
Revises: 20261129_0005
Create Date: 2026-11-29
"""

import sqlalchemy as sa

from alembic import op

revision = "20261129_0006"
down_revision = "20261129_0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "units",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("code", sa.String(length=20), nullable=False),
        sa.Column("name", sa.String(length=60), nullable=False),
        sa.Column("dimension", sa.String(length=20), server_default="COUNT", nullable=False),
        sa.Column("allows_fractional", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
        sa.UniqueConstraint("name"),
    )
    op.create_index(op.f("ix_units_code"), "units", ["code"], unique=True)
    op.bulk_insert(
        sa.table(
            "units",
            sa.column("code", sa.String), sa.column("name", sa.String),
            sa.column("dimension", sa.String), sa.column("allows_fractional", sa.Boolean),
            sa.column("is_active", sa.Boolean),
        ),
        [
            {"code": "PCS", "name": "Piece", "dimension": "COUNT", "allows_fractional": False, "is_active": True},
            {"code": "PACK", "name": "Pack", "dimension": "COUNT", "allows_fractional": False, "is_active": True},
            {"code": "CARTON", "name": "Carton", "dimension": "COUNT", "allows_fractional": False, "is_active": True},
            {"code": "BOX", "name": "Box", "dimension": "COUNT", "allows_fractional": False, "is_active": True},
            {"code": "DOZEN", "name": "Dozen", "dimension": "COUNT", "allows_fractional": False, "is_active": True},
            {"code": "BAG", "name": "Bag", "dimension": "COUNT", "allows_fractional": False, "is_active": True},
            {"code": "KG", "name": "Kilogram", "dimension": "MASS", "allows_fractional": True, "is_active": True},
            {"code": "G", "name": "Gram", "dimension": "MASS", "allows_fractional": True, "is_active": True},
            {"code": "L", "name": "Litre", "dimension": "VOLUME", "allows_fractional": True, "is_active": True},
            {"code": "ML", "name": "Millilitre", "dimension": "VOLUME", "allows_fractional": True, "is_active": True},
        ],
    )
    with op.batch_alter_table("products") as batch_op:
        batch_op.add_column(sa.Column("base_unit_id", sa.Integer(), nullable=True))
        batch_op.create_foreign_key("fk_products_base_unit_id", "units", ["base_unit_id"], ["id"])
    op.execute("UPDATE products SET base_unit_id = (SELECT id FROM units WHERE code = 'PCS') WHERE base_unit_id IS NULL")
    op.create_table(
        "product_units",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("unit_id", sa.Integer(), nullable=False),
        sa.Column("base_quantity_per_unit", sa.Numeric(18, 6), nullable=False),
        sa.Column("selling_price", sa.Numeric(12, 2), nullable=True),
        sa.Column("purchase_price", sa.Numeric(12, 2), nullable=True),
        sa.Column("barcode", sa.String(length=100), nullable=True),
        sa.Column("is_purchase_unit", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("is_sales_unit", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("is_default_purchase", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("is_default_sale", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"]),
        sa.ForeignKeyConstraint(["unit_id"], ["units.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("product_id", "unit_id", name="uq_product_unit"),
    )
    op.create_index(op.f("ix_product_units_product_id"), "product_units", ["product_id"], unique=False)
    op.create_index(op.f("ix_product_units_unit_id"), "product_units", ["unit_id"], unique=False)
    op.create_index(op.f("ix_product_units_barcode"), "product_units", ["barcode"], unique=True)
    op.execute(
        "INSERT INTO product_units (product_id, unit_id, base_quantity_per_unit, selling_price, purchase_price, is_purchase_unit, is_sales_unit, is_default_purchase, is_default_sale, is_active) "
        "SELECT id, base_unit_id, 1, selling_price, cost_price, 1, 1, 1, 1, 1 FROM products"
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_product_units_barcode"), table_name="product_units")
    op.drop_index(op.f("ix_product_units_unit_id"), table_name="product_units")
    op.drop_index(op.f("ix_product_units_product_id"), table_name="product_units")
    op.drop_table("product_units")
    with op.batch_alter_table("products") as batch_op:
        batch_op.drop_constraint("fk_products_base_unit_id", type_="foreignkey")
        batch_op.drop_column("base_unit_id")
    op.drop_index(op.f("ix_units_code"), table_name="units")
    op.drop_table("units")
