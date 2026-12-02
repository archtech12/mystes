"""create customers, customer_payments, customer_ledger_entries and extend orders

Revision ID: 20261129_0005
Revises: 20261128_0004
Create Date: 2026-11-29
"""

import sqlalchemy as sa

from alembic import op

revision = "20261129_0005"
down_revision = "20261128_0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "customers",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("code", sa.String(length=30), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("phone", sa.String(length=50), nullable=True),
        sa.Column("alt_phone", sa.String(length=50), nullable=True),
        sa.Column("address", sa.String(length=255), nullable=True),
        sa.Column("email", sa.String(length=120), nullable=True),
        sa.Column("category", sa.String(length=30), server_default="RETAIL", nullable=False),
        sa.Column(
            "credit_limit",
            sa.Numeric(precision=12, scale=2),
            server_default="0.00",
            nullable=False,
        ),
        sa.Column(
            "outstanding_balance",
            sa.Numeric(precision=12, scale=2),
            server_default="0.00",
            nullable=False,
        ),
        sa.Column("status", sa.String(length=20), server_default="ACTIVE", nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
    )
    op.create_index(op.f("ix_customers_code"), "customers", ["code"], unique=True)
    op.create_index(op.f("ix_customers_name"), "customers", ["name"], unique=False)
    op.create_index(op.f("ix_customers_phone"), "customers", ["phone"], unique=False)

    op.create_table(
        "customer_payments",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("reference", sa.String(length=60), nullable=False),
        sa.Column("customer_id", sa.Integer(), nullable=False),
        sa.Column("amount", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("payment_method", sa.String(length=30), server_default="CASH", nullable=False),
        sa.Column("bank_details", sa.String(length=150), nullable=True),
        sa.Column("notes", sa.String(length=255), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="COMPLETED", nullable=False),
        sa.Column("reversed_by_id", sa.Integer(), nullable=True),
        sa.Column("created_by", sa.String(length=100), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("reference"),
    )
    op.create_index(
        op.f("ix_customer_payments_reference"), "customer_payments", ["reference"], unique=True
    )
    op.create_index(
        op.f("ix_customer_payments_customer_id"),
        "customer_payments",
        ["customer_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_customer_payments_created_at"),
        "customer_payments",
        ["created_at"],
        unique=False,
    )

    op.create_table(
        "customer_ledger_entries",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("customer_id", sa.Integer(), nullable=False),
        sa.Column("entry_type", sa.String(length=30), nullable=False),
        sa.Column("reference", sa.String(length=80), nullable=False),
        sa.Column("description", sa.String(length=255), nullable=False),
        sa.Column(
            "debit",
            sa.Numeric(precision=12, scale=2),
            server_default="0.00",
            nullable=False,
        ),
        sa.Column(
            "credit",
            sa.Numeric(precision=12, scale=2),
            server_default="0.00",
            nullable=False,
        ),
        sa.Column("running_balance", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("related_order_id", sa.Integer(), nullable=True),
        sa.Column("related_payment_id", sa.Integer(), nullable=True),
        sa.Column("created_by", sa.String(length=100), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"]),
        sa.ForeignKeyConstraint(["related_order_id"], ["orders.id"]),
        sa.ForeignKeyConstraint(["related_payment_id"], ["customer_payments.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_customer_ledger_entries_customer_id"),
        "customer_ledger_entries",
        ["customer_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_customer_ledger_entries_reference"),
        "customer_ledger_entries",
        ["reference"],
        unique=False,
    )
    op.create_index(
        op.f("ix_customer_ledger_entries_created_at"),
        "customer_ledger_entries",
        ["created_at"],
        unique=False,
    )

    with op.batch_alter_table("orders") as batch_op:
        batch_op.add_column(sa.Column("customer_id", sa.Integer(), nullable=True))
        batch_op.add_column(
            sa.Column(
                "balance_due",
                sa.Numeric(precision=12, scale=2),
                server_default="0.00",
                nullable=False,
            )
        )
        batch_op.add_column(
            sa.Column("payment_status", sa.String(length=20), server_default="PAID", nullable=False)
        )
        batch_op.create_index(op.f("ix_orders_customer_id"), ["customer_id"], unique=False)
        batch_op.create_foreign_key(
            "fk_orders_customer_id", "customers", ["customer_id"], ["id"]
        )


def downgrade() -> None:
    with op.batch_alter_table("orders") as batch_op:
        batch_op.drop_constraint("fk_orders_customer_id", type_="foreignkey")
        batch_op.drop_index(op.f("ix_orders_customer_id"))
        batch_op.drop_column("payment_status")
        batch_op.drop_column("balance_due")
        batch_op.drop_column("customer_id")

    op.drop_index(op.f("ix_customer_ledger_entries_created_at"), table_name="customer_ledger_entries")
    op.drop_index(op.f("ix_customer_ledger_entries_reference"), table_name="customer_ledger_entries")
    op.drop_index(
        op.f("ix_customer_ledger_entries_customer_id"), table_name="customer_ledger_entries"
    )
    op.drop_table("customer_ledger_entries")

    op.drop_index(op.f("ix_customer_payments_created_at"), table_name="customer_payments")
    op.drop_index(op.f("ix_customer_payments_customer_id"), table_name="customer_payments")
    op.drop_index(op.f("ix_customer_payments_reference"), table_name="customer_payments")
    op.drop_table("customer_payments")

    op.drop_index(op.f("ix_customers_phone"), table_name="customers")
    op.drop_index(op.f("ix_customers_name"), table_name="customers")
    op.drop_index(op.f("ix_customers_code"), table_name="customers")
    op.drop_table("customers")
