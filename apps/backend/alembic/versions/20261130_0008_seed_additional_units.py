"""seed additional standard packaging and measurement units

Revision ID: 20261130_0008
Revises: 20261129_0007
Create Date: 2026-11-30
"""

import sqlalchemy as sa

from alembic import op

revision = "20261130_0008"
down_revision = "20261129_0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    units = sa.table(
        "units", sa.column("code", sa.String), sa.column("name", sa.String),
        sa.column("dimension", sa.String), sa.column("allows_fractional", sa.Boolean),
        sa.column("is_active", sa.Boolean),
    )
    op.bulk_insert(units, [
        {"code": "CRATE", "name": "Crate", "dimension": "COUNT", "allows_fractional": False, "is_active": True},
        {"code": "BUNDLE", "name": "Bundle", "dimension": "COUNT", "allows_fractional": False, "is_active": True},
        {"code": "PAIR", "name": "Pair", "dimension": "COUNT", "allows_fractional": False, "is_active": True},
        {"code": "M", "name": "Metre", "dimension": "LENGTH", "allows_fractional": True, "is_active": True},
        {"code": "CM", "name": "Centimetre", "dimension": "LENGTH", "allows_fractional": True, "is_active": True},
    ])


def downgrade() -> None:
    op.execute("DELETE FROM units WHERE code IN ('CRATE', 'BUNDLE', 'PAIR', 'M', 'CM') AND id NOT IN (SELECT unit_id FROM product_units)")
