"""End-to-end UOM verification for wholesale carton/pack workflows."""

import uuid

from fastapi.testclient import TestClient

from app.main import app


def test_carton_pack_and_return_stock_lifecycle(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)
    client.put("/api/v1/deployment", json={"configured": True, "mode": "standalone", "server_host": "127.0.0.1", "server_port": 8765})
    uid = uuid.uuid4().hex[:6]
    product = client.post("/api/v1/inventory/products", json={"sku": f"E2E-{uid}", "name": "E2E bottled drink", "cost_price": "5", "selling_price": "10"}).json()
    supplier = client.post("/api/v1/finance/suppliers", json={"name": f"E2E Supplier {uid}"}).json()
    units = client.get("/api/v1/inventory/units").json()
    unit_id = {unit["code"]: unit["id"] for unit in units}
    pack = client.post(f"/api/v1/inventory/products/{product['id']}/units", json={"unit_id": unit_id["PACK"], "base_quantity_per_unit": "12", "purchase_price": "60", "selling_price": "110", "is_purchase_unit": True, "is_sales_unit": True}).json()
    carton = client.post(f"/api/v1/inventory/products/{product['id']}/units", json={"unit_id": unit_id["CARTON"], "base_quantity_per_unit": "24", "purchase_price": "120", "selling_price": "200", "is_purchase_unit": True, "is_sales_unit": True}).json()

    # 1–2. Receive five cartons = 120 base pieces, cost remains ₦5/piece.
    grn = client.post("/api/v1/finance/grn", json={"supplier_id": supplier["id"], "items": [{"product_id": product["id"], "product_unit_id": carton["id"], "quantity_received": 5, "unit_cost": "120"}]})
    assert grn.status_code == 200
    assert grn.json()["items"][0]["base_quantity"] == "120.000000"
    assert client.get(f"/api/v1/inventory/products?search=E2E-{uid}").json()[0]["total_quantity_on_hand"] == 120

    # 3–4. Sell two packs = 24 base pieces; pack price is independent.
    packs = client.post("/api/v1/pos/checkout", json={"items": [{"product_id": product["id"], "product_unit_id": pack["id"], "quantity": 2}], "payment_method": "CASH", "amount_paid": "220"})
    assert packs.status_code == 200
    assert packs.json()["items"][0]["transaction_unit_code"] == "PACK"
    assert packs.json()["items"][0]["line_total"] == "220.00"
    assert client.get(f"/api/v1/inventory/products?search=E2E-{uid}").json()[0]["total_quantity_on_hand"] == 96

    # 5–6. Sell one carton = 24 base pieces.
    carton_sale = client.post("/api/v1/pos/checkout", json={"items": [{"product_id": product["id"], "product_unit_id": carton["id"], "quantity": 1}], "payment_method": "CASH", "amount_paid": "200"})
    assert carton_sale.status_code == 200
    assert carton_sale.json()["items"][0]["transaction_unit_code"] == "CARTON"
    assert client.get(f"/api/v1/inventory/products?search=E2E-{uid}").json()[0]["total_quantity_on_hand"] == 72

    # 7–8. Return one carton = +24 base pieces, with immutable unit snapshot.
    returned = client.post("/api/v1/inventory/movements", json={"product_id": product["id"], "movement_type": "RETURN", "quantity_delta": 1, "product_unit_id": carton["id"], "transaction_quantity": "1", "reference": carton_sale.json()["receipt_number"]})
    assert returned.status_code == 200
    assert returned.json()["transaction_unit_code"] == "CARTON"
    assert returned.json()["base_quantity"] == "24.000000"
    assert client.get(f"/api/v1/inventory/products?search=E2E-{uid}").json()[0]["total_quantity_on_hand"] == 96

    movements = client.get(f"/api/v1/inventory/movements?product_id={product['id']}").json()
    assert {movement["movement_type"] for movement in movements} >= {"RECEIPT", "SALE", "RETURN"}
