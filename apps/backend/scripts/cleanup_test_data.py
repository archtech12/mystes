"""
STES 2.0 — Safe Test Data Cleanup Script

Usage:
  cd apps/backend
  python -m scripts.cleanup_test_data --dry-run    # preview only
  python -m scripts.cleanup_test_data --execute    # apply changes

Removes test-generated records (UUID-suffixed names from pytest fixtures).
Preserves all records that appear to be real business data.
"""
import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

# Patterns that identify test-generated records
UUID_PATTERN = re.compile(r'[0-9a-f]{6}$', re.IGNORECASE)
TEST_SKU_PREFIXES = [
    'CEMENT-', 'MILK-', 'SOAP-', 'BISCUIT-', 'SUGAR-', 'OVERPAY-',
    'PAY-', 'WAC-', 'RPT-', 'VAL-', 'GRN-RPT-', 'CB-', 'UPD-',
    'IND-', 'NEST-',
]

# Records known to be real business data (never delete these)
REAL_PRODUCT_SKUS = {'Taya ornate 28', 'Tube 26 senior'}
REAL_SUPPLIER_NAMES = {'garba', 'GADDAFI', 'DataCloud Nigeria', 'ALH NAZIFI'}
REAL_CUSTOMER_NAMES = {'Bello'}

DB_PATH = Path(__file__).resolve().parents[1] / 'data' / 'stes.db'
DATABASE_URL = f'sqlite:///{DB_PATH}'


def is_test_sku(sku: str) -> bool:
    for prefix in TEST_SKU_PREFIXES:
        if sku.upper().startswith(prefix.upper()):
            return True
    return False


def is_test_product(name: str, sku: str) -> bool:
    if sku in REAL_PRODUCT_SKUS:
        return False
    if is_test_sku(sku):
        return True
    if UUID_PATTERN.search(name):
        return True
    return False


def is_test_supplier(name: str) -> bool:
    if name in REAL_SUPPLIER_NAMES:
        return False
    return bool(UUID_PATTERN.search(name))


def is_test_customer(name: str) -> bool:
    if name in REAL_CUSTOMER_NAMES:
        return False
    return bool(UUID_PATTERN.search(name))


def run(dry_run: bool) -> None:
    if not DB_PATH.exists():
        print(f"ERROR: Database not found at {DB_PATH}")
        sys.exit(1)

    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
    Session = sessionmaker(bind=engine)
    db = Session()
    action = "DRY-RUN (no changes)" if dry_run else "EXECUTING (changes will be committed)"

    print(f"\n{'='*65}")
    print(f"STES 2.0 Test Data Cleanup — {action}")
    print(f"Database: {DB_PATH}")
    print(f"{'='*65}\n")

    # ── Products ──────────────────────────────────────────────────────
    products = db.execute(
        text("SELECT id, name, sku, is_active FROM products ORDER BY id")
    ).fetchall()
    test_pids = [p.id for p in products if is_test_product(p.name, p.sku)]
    real_prods = [p for p in products if not is_test_product(p.name, p.sku)]
    print(f"PRODUCTS  — Total: {len(products):3d}  |  Test: {len(test_pids):3d}  |  Real: {len(real_prods):3d}")
    for p in real_prods:
        status = "active" if p.is_active else "inactive"
        print(f"  KEEP [{p.id:4d}] {p.name!r}  sku={p.sku}  ({status})")
    if not dry_run and test_pids:
        db.execute(
            text(f"UPDATE products SET is_active = 0 WHERE id IN ({','.join(map(str, test_pids))})")
        )
        print(f"  → Deactivated {len(test_pids)} test products (is_active = 0, data preserved)")

    # ── Suppliers ─────────────────────────────────────────────────────
    suppliers = db.execute(
        text("SELECT id, name, outstanding_balance FROM suppliers ORDER BY id")
    ).fetchall()
    test_sids = [s.id for s in suppliers if is_test_supplier(s.name)]
    real_sups = [s for s in suppliers if not is_test_supplier(s.name)]
    print(f"\nSUPPLIERS — Total: {len(suppliers):3d}  |  Test: {len(test_sids):3d}  |  Real: {len(real_sups):3d}")
    for s in real_sups:
        print(f"  KEEP [{s.id:4d}] {s.name!r}  outstanding={s.outstanding_balance}")
    if not dry_run and test_sids:
        zero_ids = [s.id for s in suppliers if is_test_supplier(s.name) and float(s.outstanding_balance) == 0]
        nonzero_ids = [s.id for s in suppliers if is_test_supplier(s.name) and float(s.outstanding_balance) != 0]
        if zero_ids:
            id_list = ','.join(map(str, zero_ids))
            db.execute(text(f"DELETE FROM grn_items WHERE grn_id IN (SELECT id FROM goods_received_notes WHERE supplier_id IN ({id_list}))"))
            db.execute(text(f"DELETE FROM goods_received_notes WHERE supplier_id IN ({id_list})"))
            db.execute(text(f"DELETE FROM supplier_payments WHERE supplier_id IN ({id_list})"))
            db.execute(text(f"DELETE FROM suppliers WHERE id IN ({id_list})"))
            print(f"  → Deleted {len(zero_ids)} test suppliers with zero balance")
        if nonzero_ids:
            print(f"  → KEPT {len(nonzero_ids)} test suppliers with non-zero balance (manual review needed)")

    # ── Customers ─────────────────────────────────────────────────────
    try:
        customers = db.execute(
            text("SELECT id, name, outstanding_balance FROM customers ORDER BY id")
        ).fetchall()
        test_cids = [c.id for c in customers if is_test_customer(c.name)]
        real_custs = [c for c in customers if not is_test_customer(c.name)]
        print(f"\nCUSTOMERS — Total: {len(customers):3d}  |  Test: {len(test_cids):3d}  |  Real: {len(real_custs):3d}")
        for c in real_custs:
            print(f"  KEEP [{c.id:4d}] {c.name!r}  outstanding={c.outstanding_balance}")
        if not dry_run and test_cids:
            db.execute(
                text(f"UPDATE customers SET status = 'INACTIVE' WHERE id IN ({','.join(map(str, test_cids))})")
            )
            print(f"  → Set {len(test_cids)} test customers to INACTIVE")
    except Exception:
        print("\nCUSTOMERS — table not found (skipped)")

    if not dry_run:
        db.commit()
        print(f"\n✅  Cleanup committed successfully.")
    else:
        print(f"\n[DRY-RUN] No changes were made. Run with --execute to apply.")

    db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="STES 2.0 test data cleanup")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--dry-run", action="store_true")
    group.add_argument("--execute", action="store_true")
    args = parser.parse_args()
    run(dry_run=args.dry_run)
