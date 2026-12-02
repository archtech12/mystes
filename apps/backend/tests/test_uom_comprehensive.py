"""Comprehensive UOM tests covering all scenarios from unit,md Section 11."""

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


def test_uom_validation_rejects_zero_factor_and_incompatible_dimensions(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]
    units = {u["code"]: u for u in client.get("/api/v1/inventory/units").json()}

    # Product with base Piece (COUNT)
    piece_prod = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"PCS-{uid}",
            "name": f"Piece Item {uid}",
            "base_unit_id": units["PCS"]["id"],
            "cost_price": "100.00",
            "selling_price": "150.00",
        },
    ).json()

    # Zero / negative conversion factor rejected
    zero_res = client.post(
        f"/api/v1/inventory/products/{piece_prod['id']}/units",
        json={"unit_id": units["PACK"]["id"], "base_quantity_per_unit": "0"},
    )
    assert zero_res.status_code in (400, 422)

    # Incompatible dimension (KG on PCS product) rejected
    bad_dim = client.post(
        f"/api/v1/inventory/products/{piece_prod['id']}/units",
        json={"unit_id": units["KG"]["id"], "base_quantity_per_unit": "1"},
    )
    assert bad_dim.status_code == 400
    assert "Incompatible unit dimensions" in bad_dim.json()["detail"]

    # Product with base KG (MASS): BAG (COUNT packaging) allowed, Litre (VOLUME) rejected
    rice = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"RICE-{uid}",
            "name": f"Rice {uid}",
            "base_unit_id": units["KG"]["id"],
            "cost_price": "1200.00",
            "selling_price": "1500.00",
            "initial_quantity": 100,
        },
    ).json()
    bag_res = client.post(
        f"/api/v1/inventory/products/{rice['id']}/units",
        json={
            "unit_id": units["BAG"]["id"],
            "base_quantity_per_unit": "50",
            "selling_price": "70000.00",
            "is_sales_unit": True,
            "is_purchase_unit": True,
        },
    )
    assert bag_res.status_code == 201

    litre_res = client.post(
        f"/api/v1/inventory/products/{rice['id']}/units",
        json={"unit_id": units["L"]["id"], "base_quantity_per_unit": "1"},
    )
    assert litre_res.status_code == 400
    assert "Incompatible unit dimensions" in litre_res.json()["detail"]


def test_default_selling_unit_wholesale_pricing_and_multiline_stock(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]
    units = {u["code"]: u for u in client.get("/api/v1/inventory/units").json()}

    water = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"BW-{uid}",
            "name": f"Bottled Water {uid}",
            "base_unit_id": units["PCS"]["id"],
            "cost_price": "100.00",
            "selling_price": "150.00",
            "initial_quantity": 48,
        },
    ).json()

    pack = client.post(
        f"/api/v1/inventory/products/{water['id']}/units",
        json={
            "unit_id": units["PACK"]["id"],
            "base_quantity_per_unit": "12",
            "selling_price": "1700.00",
            "wholesale_price": "1550.00",
            "is_sales_unit": True,
        },
    ).json()

    carton = client.post(
        f"/api/v1/inventory/products/{water['id']}/units",
        json={
            "unit_id": units["CARTON"]["id"],
            "base_quantity_per_unit": "24",
            "selling_price": "3200.00",
            "wholesale_price": "3000.00",
            "is_sales_unit": True,
            "is_default_sale": True,
        },
    ).json()

    # Product summary exposes default_sale_unit_id = carton
    prod_info = client.get(f"/api/v1/inventory/products/{water['id']}").json()
    assert prod_info["default_sale_unit_id"] == carton["id"]
    assert prod_info["stock_display"] == "2 Cartons"

    # Checkout omitting product_unit_id uses default selling unit (Carton) + wholesale tier
    sale = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [{"product_id": water["id"], "quantity": 1}],
            "price_tier": "WHOLESALE",
            "payment_method": "CASH",
            "amount_paid": "3000.00",
        },
    )
    assert sale.status_code == 200, sale.text
    item = sale.json()["items"][0]
    assert item["transaction_unit_code"] == "CARTON"
    assert item["unit_price"] == "3000.00"
    assert client.get(f"/api/v1/inventory/products/{water['id']}").json()["total_quantity_on_hand"] == 24

    # Aggregate multi-line stock check: remaining 24 PCS; requesting 1 Carton (24) + 1 Pack (12) = 36 must fail
    over_sale = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [
                {"product_id": water["id"], "product_unit_id": carton["id"], "quantity": 1},
                {"product_id": water["id"], "product_unit_id": pack["id"], "quantity": 1},
            ],
            "payment_method": "CASH",
            "amount_paid": "5000.00",
        },
    )
    assert over_sale.status_code == 400
    assert "Insufficient stock" in over_sale.json()["detail"]


def test_fractional_quantities_sales_return_and_historical_factor_immutability(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]
    units = {u["code"]: u for u in client.get("/api/v1/inventory/units").json()}

    # 1. Fractional weight product (KG)
    sugar = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"SUGAR-{uid}",
            "name": f"Sugar {uid}",
            "base_unit_id": units["KG"]["id"],
            "cost_price": "1000.00",
            "selling_price": "1400.00",
            "initial_quantity": 10,
        },
    ).json()

    kg_sale = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [{"product_id": sugar["id"], "quantity": "0.5"}],
            "payment_method": "CASH",
            "amount_paid": "700.00",
        },
    )
    assert kg_sale.status_code == 200, kg_sale.text
    assert kg_sale.json()["total_amount"] == "700.00"
    assert client.get(f"/api/v1/inventory/products/{sugar['id']}").json()["total_quantity_on_hand"] == 9.5

    # 2. Sales return in smaller unit + conversion factor change immutability
    drinks = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"DRK-{uid}",
            "name": f"Malt {uid}",
            "base_unit_id": units["PCS"]["id"],
            "cost_price": "200.00",
            "selling_price": "300.00",
            "initial_quantity": 48,
        },
    ).json()
    pack = client.post(
        f"/api/v1/inventory/products/{drinks['id']}/units",
        json={"unit_id": units["PACK"]["id"], "base_quantity_per_unit": "6", "selling_price": "1700.00", "is_sales_unit": True},
    ).json()
    carton = client.post(
        f"/api/v1/inventory/products/{drinks['id']}/units",
        json={"unit_id": units["CARTON"]["id"], "base_quantity_per_unit": "24", "selling_price": "6000.00", "is_sales_unit": True},
    ).json()

    # Sell 1 Carton (24 PCS)
    order = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [{"product_id": drinks["id"], "product_unit_id": carton["id"], "quantity": 1}],
            "payment_method": "CASH",
            "amount_paid": "6000.00",
        },
    ).json()
    assert client.get(f"/api/v1/inventory/products/{drinks['id']}").json()["total_quantity_on_hand"] == 24

    # Return 1 Pack (6 PCS) against that receipt
    ret = client.post(
        f"/api/v1/pos/orders/{order['receipt_number']}/return",
        json={"items": [{"product_id": drinks["id"], "product_unit_id": pack["id"], "quantity": 1}], "reason": "Partial return"},
    )
    assert ret.status_code == 200, ret.text
    assert client.get(f"/api/v1/inventory/products/{drinks['id']}").json()["total_quantity_on_hand"] == 30

    # Change Carton conversion factor from 24 to 12; past order & movements must keep 24!
    upd = client.put(
        f"/api/v1/inventory/products/{drinks['id']}/units/{carton['id']}",
        json={"base_quantity_per_unit": "12", "selling_price": "3200.00"},
    )
    assert upd.status_code == 200

    past_order = client.get(f"/api/v1/pos/orders/{order['receipt_number']}").json()
    assert past_order["items"][0]["conversion_factor"] == "24.000000"
    assert past_order["items"][0]["unit_price"] == "6000.00"

    movements = client.get(f"/api/v1/inventory/movements?product_id={drinks['id']}").json()
    sale_mv = next(m for m in movements if m["movement_type"] == "SALE")
    assert sale_mv["conversion_factor"] == "24.000000"
    assert sale_mv["base_quantity"] == "24.000000"
