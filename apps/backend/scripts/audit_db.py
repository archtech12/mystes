"""Quick audit script for STES 2.0 production readiness check."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine, text

DB_PATH = Path(__file__).resolve().parents[1] / "data" / "stes.db"
engine = create_engine(f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False})

with engine.connect() as db:
    print("=== TABLE INVENTORY ===")
    tables = db.execute(text("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")).fetchall()
    for t in tables:
        cnt = db.execute(text(f'SELECT COUNT(*) FROM "{t[0]}"')).scalar()
        print(f"  {t[0]:38s}: {cnt:5d} rows")

    print()
    print("=== CASHBOOK BREAKDOWN ===")
    rows = db.execute(text("""
        SELECT entry_type, category, payment_method, COUNT(*) cnt,
               printf('%.2f', SUM(amount)) total
        FROM cashbook_entries
        GROUP BY entry_type, category, payment_method
        ORDER BY entry_type, total DESC
    """)).fetchall()
    for r in rows:
        print(f"  {r[0]:8s} | {r[1]:22s} | {r[2]:12s} | cnt={r[3]:3d} | {r[4]:>14s}")

    tin = db.execute(text("SELECT printf('%.2f', COALESCE(SUM(amount),0)) FROM cashbook_entries WHERE entry_type='INFLOW'")).scalar()
    tout = db.execute(text("SELECT printf('%.2f', COALESCE(SUM(amount),0)) FROM cashbook_entries WHERE entry_type='OUTFLOW'")).scalar()
    print(f"  TOTAL INFLOW:  {tin}")
    print(f"  TOTAL OUTFLOW: {tout}")

    print()
    print("=== REAL vs TEST PRODUCTS (sample) ===")
    # Products without UUID hex suffix in SKU or name are likely real
    real = db.execute(text("""
        SELECT id, name, sku, unit_of_measure, is_active
        FROM products
        WHERE sku NOT LIKE '%-%' OR sku IN ('Taya ornate 28','Tube 26 senior')
        ORDER BY id LIMIT 20
    """)).fetchall()
    for p in real:
        print(f"  [{p[0]:4d}] {p[1]!r:35s} sku={p[2]:20s} uom={p[3]} active={p[4]}")

    print()
    print("=== UNIT TABLES ===")
    uom_tables = [t[0] for t in tables if 'unit' in t[0].lower()]
    print("  UOM tables:", uom_tables)
    for tn in uom_tables:
        rows2 = db.execute(text(f'SELECT * FROM "{tn}" LIMIT 10')).fetchall()
        print(f"  --- {tn} ---")
        for r in rows2:
            print(f"    {list(r)}")

    print()
    print("=== USER / AUTH TABLES ===")
    auth_tables = [t[0] for t in tables if any(x in t[0] for x in ['user','role','auth','session','permission','employee','staff'])]
    print("  Auth-related tables:", auth_tables if auth_tables else "NONE FOUND")

    print()
    print("=== DEPLOYMENT MODE ===")
    try:
        dep = db.execute(text("SELECT * FROM app_metadata LIMIT 5")).fetchall()
        for d in dep:
            print(f"  {list(d)}")
    except Exception as e:
        print(f"  Error: {e}")
