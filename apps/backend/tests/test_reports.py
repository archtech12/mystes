"""Phase 8 — Business Intelligence report aggregation tests."""

import uuid

from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.core.config import get_settings
from app.core.date_utils import date_range_for_period
from app.database.session import Base
from app.main import app


def setup_module() -> None:
    engine = create_engine(get_settings().database_url)
    Base.metadata.create_all(bind=engine)


# ─────────────────────────── date_utils unit tests ───────────────────────────


def test_date_range_today() -> None:
    start, end = date_range_for_period("today")
    assert start.hour == 0 and start.minute == 0
    assert end.hour == 23 and end.minute == 59
    assert start.date() == end.date()


def test_date_range_yesterday() -> None:
    from datetime import date, timedelta

    start, end = date_range_for_period("yesterday")
    yesterday = date.today() - timedelta(days=1)
    assert start.date() == yesterday
    assert end.date() == yesterday


def test_date_range_custom() -> None:
    start, end = date_range_for_period("custom", "2024-01-01", "2024-01-31")
    assert start.year == 2024 and start.month == 1 and start.day == 1
    assert end.year == 2024 and end.month == 1 and end.day == 31


# ─────────────────────────── sales summary ───────────────────────────────────


def test_sales_summary_returns_metrics(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)
    client.put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "standalone",
            "server_host": "127.0.0.1",
            "server_port": 8765,
        },
    )

    uid = uuid.uuid4().hex[:6]
    # Create a product
    product = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"RPT-{uid}",
            "name": f"Report Product {uid}",
            "cost_price": "100.00",
            "selling_price": "200.00",
            "initial_quantity": 50,
        },
    ).json()

    # Checkout one order
    client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [{"product_id": product["id"], "quantity": 2, "unit_price": 200.00}],
            "payment_method": "CASH",
            "amount_paid": 400.00,
        },
    )

    # Query today's sales summary
    res = client.get("/api/v1/reports/sales-summary?period=today")
    assert res.status_code == 200
    body = res.json()
    assert body["period"] == "today"
    assert body["transaction_count"] >= 1
    assert float(body["total_sales"]) >= 400.0
    assert float(body["avg_order_value"]) > 0
    assert isinstance(body["top_products"], list)
    assert isinstance(body["by_payment_method"], list)


def test_sales_summary_empty_period(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)
    client.put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "standalone",
            "server_host": "127.0.0.1",
            "server_port": 8765,
        },
    )
    # A historical period should have 0 sales (no test data for it)
    res = client.get(
        "/api/v1/reports/sales-summary?period=custom&from_date=2000-01-01&to_date=2000-01-01"
    )
    assert res.status_code == 200
    body = res.json()
    assert body["period"] == "custom"
    assert float(body["total_sales"]) == 0.0
    assert body["transaction_count"] == 0
    assert body["top_products"] == []


# ─────────────────────────── inventory value ─────────────────────────────────


def test_inventory_value_aggregation(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)
    client.put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "standalone",
            "server_host": "127.0.0.1",
            "server_port": 8765,
        },
    )

    uid = uuid.uuid4().hex[:6]
    # Create product: 10 units @ ₦500 cost → value = ₦5000
    client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"VAL-{uid}",
            "name": f"Valuation item {uid}",
            "cost_price": "500.00",
            "selling_price": "800.00",
            "initial_quantity": 10,
        },
    )

    res = client.get("/api/v1/reports/inventory-value")
    assert res.status_code == 200
    body = res.json()
    assert float(body["total_inventory_value"]) >= 5000.0
    assert body["total_products"] >= 1
    assert isinstance(body["by_category"], list)


# ─────────────────────────── purchasing summary ──────────────────────────────


def test_purchasing_summary_period(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)
    client.put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "standalone",
            "server_host": "127.0.0.1",
            "server_port": 8765,
        },
    )

    uid = uuid.uuid4().hex[:6]
    prod = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"GRN-RPT-{uid}",
            "name": f"GRN Rpt {uid}",
            "cost_price": "1000.00",
            "selling_price": "1500.00",
        },
    ).json()
    sup = client.post("/api/v1/finance/suppliers", json={"name": f"Rpt Supplier {uid}"}).json()

    client.post(
        "/api/v1/finance/grn",
        json={
            "supplier_id": sup["id"],
            "items": [{"product_id": prod["id"], "quantity_received": 5, "unit_cost": "1000.00"}],
        },
    )

    res = client.get("/api/v1/reports/purchasing-summary?period=today")
    assert res.status_code == 200
    body = res.json()
    assert float(body["total_grn_value"]) >= 5000.0
    assert body["total_grn_count"] >= 1
    assert isinstance(body["top_suppliers"], list)


# ─────────────────────────── cashbook period filter ──────────────────────────


def test_cashbook_period_filter(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)
    client.put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "standalone",
            "server_host": "127.0.0.1",
            "server_port": 8765,
        },
    )

    uid = uuid.uuid4().hex[:6]
    prod = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"CB-{uid}",
            "name": f"Cashbook Test {uid}",
            "cost_price": "200.00",
            "selling_price": "300.00",
            "initial_quantity": 20,
        },
    ).json()
    # Checkout to generate cashbook INFLOW
    client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [{"product_id": prod["id"], "quantity": 1, "unit_price": 300.00}],
            "payment_method": "CASH",
            "amount_paid": 300.00,
        },
    )

    res = client.get("/api/v1/reports/cashbook-summary?period=today")
    assert res.status_code == 200
    body = res.json()
    assert float(body["total_inflow"]) >= 300.0
    assert isinstance(body["inflow_by_category"], dict)
    assert isinstance(body["outflow_by_category"], dict)
