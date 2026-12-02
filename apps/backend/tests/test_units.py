"""Unit and packaging API tests."""

import uuid

from fastapi.testclient import TestClient

from app.main import app


def _client(tmp_path, monkeypatch) -> TestClient:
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
    return client


def test_product_packaging_unit_keeps_base_stock_contract(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]
    product = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"DRINK-{uid}",
            "name": f"Bottled drink {uid}",
            "cost_price": "200.00",
            "selling_price": "300.00",
            "initial_quantity": 24,
        },
    ).json()

    units = client.get("/api/v1/inventory/units").json()
    carton = next(unit for unit in units if unit["code"] == "CARTON")
    response = client.post(
        f"/api/v1/inventory/products/{product['id']}/units",
        json={
            "unit_id": carton["id"],
            "base_quantity_per_unit": "24",
            "selling_price": "6500.00",
            "purchase_price": "4800.00",
            "is_purchase_unit": True,
            "is_sales_unit": True,
        },
    )
    assert response.status_code == 201
    assert response.json()["base_quantity_per_unit"] == "24.000000"
    assert response.json()["selling_price"] == "6500.00"

    product_units = client.get(f"/api/v1/inventory/products/{product['id']}/units")
    assert product_units.status_code == 200
    assert len(product_units.json()) == 2  # legacy base unit + carton packaging level

    duplicate = client.post(
        f"/api/v1/inventory/products/{product['id']}/units",
        json={"unit_id": carton["id"], "base_quantity_per_unit": "24"},
    )
    assert duplicate.status_code == 400


def test_units_can_be_deactivated_without_deleting_history(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]
    created = client.post(
        "/api/v1/inventory/units",
        json={"code": f"CRT{uid}", "name": f"Crate {uid}", "dimension": "COUNT"},
    )
    assert created.status_code == 201
    unit = created.json()

    disabled = client.patch(
        f"/api/v1/inventory/units/{unit['id']}/status", json={"is_active": False}
    )
    assert disabled.status_code == 200
    assert disabled.json()["is_active"] is False
    assert all(item["id"] != unit["id"] for item in client.get("/api/v1/inventory/units").json())
    assert any(
        item["id"] == unit["id"]
        for item in client.get("/api/v1/inventory/units?include_inactive=true").json()
    )


def test_pos_sale_by_carton_deducts_normalized_base_stock(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]
    product = client.post(
        "/api/v1/inventory/products",
        json={"sku": f"CASE-{uid}", "name": "Case item", "cost_price": "10", "selling_price": "20", "initial_quantity": 48},
    ).json()
    carton = next(unit for unit in client.get("/api/v1/inventory/units").json() if unit["code"] == "CARTON")
    packaging = client.post(
        f"/api/v1/inventory/products/{product['id']}/units",
        json={"unit_id": carton["id"], "base_quantity_per_unit": "24", "selling_price": "400", "is_sales_unit": True},
    ).json()
    sale = client.post(
        "/api/v1/pos/checkout",
        json={"items": [{"product_id": product["id"], "product_unit_id": packaging["id"], "quantity": 2}], "payment_method": "CASH", "amount_paid": "800"},
    )
    assert sale.status_code == 200
    line = sale.json()["items"][0]
    assert line["line_total"] == "800.00"
    remaining = client.get(f"/api/v1/inventory/products?search=CASE-{uid}").json()[0]
    assert remaining["total_quantity_on_hand"] == 0


def test_grn_by_carton_increases_normalized_base_stock(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]
    product = client.post(
        "/api/v1/inventory/products",
        json={"sku": f"GRN-UOM-{uid}", "name": "Purchase case", "cost_price": "10", "selling_price": "20"},
    ).json()
    supplier = client.post("/api/v1/finance/suppliers", json={"name": f"Supplier UOM {uid}"}).json()
    carton = next(unit for unit in client.get("/api/v1/inventory/units").json() if unit["code"] == "CARTON")
    packaging = client.post(
        f"/api/v1/inventory/products/{product['id']}/units",
        json={"unit_id": carton["id"], "base_quantity_per_unit": "24", "purchase_price": "240", "is_purchase_unit": True},
    ).json()
    grn = client.post(
        "/api/v1/finance/grn",
        json={"supplier_id": supplier["id"], "items": [{"product_id": product["id"], "product_unit_id": packaging["id"], "quantity_received": 2, "unit_cost": "240"}]},
    )
    assert grn.status_code == 200
    item = grn.json()["items"][0]
    assert item["transaction_unit_code"] == "CARTON"
    assert item["base_quantity"] == "48.000000"
    product_after = client.get(f"/api/v1/inventory/products?search=GRN-UOM-{uid}").json()[0]
    assert product_after["total_quantity_on_hand"] == 48
    assert product_after["cost_price"] == "10.00"
