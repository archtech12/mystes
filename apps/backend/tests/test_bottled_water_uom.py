"""
End-to-End Unit of Measure (UOM) verification: Bottled Water workflow.

Matches Priority 4 specification:
- Product: Bottled Water
- Base unit: Piece (PCS)
- Pack conversion: 12 pieces
- Carton conversion: 24 pieces
Workflow:
1. Receive 5 cartons -> stock increases by 120 pieces.
2. Sell 2 packs -> stock decreases by 24 pieces (remaining: 96).
3. Sell 1 carton -> stock decreases by 24 pieces (remaining: 72).
4. Return 1 carton -> stock increases by 24 pieces (final: 96).
"""
import uuid
from decimal import Decimal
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


def test_bottled_water_uom_e2e_workflow(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]

    # 1. Look up unit references
    units = client.get("/api/v1/inventory/units").json()
    pack_unit = next(u for u in units if u["code"] == "PACK")
    carton_unit = next(u for u in units if u["code"] == "CARTON")

    # 2. Create product "Bottled Water" with base unit Piece (PCS)
    product_res = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"WATER-{uid}",
            "name": f"Bottled Water {uid}",
            "unit_of_measure": "PCS",
            "cost_price": "50.00",
            "selling_price": "100.00",
            "initial_quantity": 0,
        },
    )
    assert product_res.status_code == 200, product_res.text
    product = product_res.json()
    product_id = product["id"]

    # 3. Add Pack packaging level (12 pieces)
    pack_res = client.post(
        f"/api/v1/inventory/products/{product_id}/units",
        json={
            "unit_id": pack_unit["id"],
            "base_quantity_per_unit": "12",
            "selling_price": "1000.00",
            "purchase_price": "500.00",
            "is_sales_unit": True,
            "is_purchase_unit": True,
        },
    )
    assert pack_res.status_code == 201, pack_res.text
    pack_cfg = pack_res.json()

    # 4. Add Carton packaging level (24 pieces)
    carton_res = client.post(
        f"/api/v1/inventory/products/{product_id}/units",
        json={
            "unit_id": carton_unit["id"],
            "base_quantity_per_unit": "24",
            "selling_price": "1800.00",
            "purchase_price": "900.00",
            "is_sales_unit": True,
            "is_purchase_unit": True,
        },
    )
    assert carton_res.status_code == 201, carton_res.text
    carton_cfg = carton_res.json()

    # 5. Create supplier for GRN
    supplier = client.post(
        "/api/v1/finance/suppliers",
        json={"name": f"Nestle Waters {uid}"},
    ).json()

    # Step 1: Receive 5 cartons -> Stock increases by 120 pieces
    grn_res = client.post(
        "/api/v1/finance/grn",
        json={
            "supplier_id": supplier["id"],
            "items": [
                {
                    "product_id": product_id,
                    "product_unit_id": carton_cfg["id"],
                    "quantity_received": 5,
                    "unit_cost": "900.00",
                }
            ],
            "amount_paid": "4500.00",
            "payment_method": "CASH",
        },
    )
    assert grn_res.status_code == 200, grn_res.text
    grn_data = grn_res.json()
    assert grn_data["items"][0]["transaction_unit_code"] == "CARTON"
    assert grn_data["items"][0]["base_quantity"] == "120.000000"

    # Step 2: Verify stock is 120 pieces
    prod_stock = client.get(f"/api/v1/inventory/products/{product_id}").json()
    assert prod_stock["total_quantity_on_hand"] == 120

    # Step 3: Sell 2 packs (2 * 12 = 24 pieces)
    pos_res1 = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [
                {
                    "product_id": product_id,
                    "product_unit_id": pack_cfg["id"],
                    "quantity": 2,
                }
            ],
            "payment_method": "CASH",
            "amount_paid": "2000.00",
        },
    )
    assert pos_res1.status_code == 200, pos_res1.text
    pos1_item = pos_res1.json()["items"][0]
    assert pos1_item["unit_price"] == "1000.00"
    assert pos1_item["line_total"] == "2000.00"

    # Step 4: Verify stock decreases by 24 -> 96 pieces
    prod_stock = client.get(f"/api/v1/inventory/products/{product_id}").json()
    assert prod_stock["total_quantity_on_hand"] == 96

    # Step 5: Sell 1 carton (1 * 24 = 24 pieces)
    pos_res2 = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [
                {
                    "product_id": product_id,
                    "product_unit_id": carton_cfg["id"],
                    "quantity": 1,
                }
            ],
            "payment_method": "CASH",
            "amount_paid": "1800.00",
        },
    )
    assert pos_res2.status_code == 200, pos_res2.text
    pos2_item = pos_res2.json()["items"][0]
    assert pos2_item["unit_price"] == "1800.00"
    assert pos2_item["line_total"] == "1800.00"

    # Step 6: Verify stock decreases by 24 -> 72 pieces
    prod_stock = client.get(f"/api/v1/inventory/products/{product_id}").json()
    assert prod_stock["total_quantity_on_hand"] == 72

    # Step 7: Return 1 carton (customer return: increases stock by 24 pieces)
    return_res = client.post(
        "/api/v1/inventory/movements",
        json={
            "product_id": product_id,
            "movement_type": "RETURN",
            "quantity_delta": 1,
            "product_unit_id": carton_cfg["id"],
            "transaction_quantity": "1",
            "notes": "Customer returned 1 unopened carton",
        },
    )
    assert return_res.status_code == 200, return_res.text
    return_data = return_res.json()
    assert return_data["transaction_unit_code"] == "CARTON"
    assert return_data["conversion_factor"] == "24.000000"
    assert return_data["base_quantity"] == "24.000000"

    # Step 8: Verify final stock is 96 pieces
    prod_stock = client.get(f"/api/v1/inventory/products/{product_id}").json()
    assert prod_stock["total_quantity_on_hand"] == 96

    # Verify insufficient stock prevention
    # Currently have 96 pieces = exactly 4 cartons. Selling 5 cartons must fail!
    excess_res = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [
                {
                    "product_id": product_id,
                    "product_unit_id": carton_cfg["id"],
                    "quantity": 5,
                }
            ],
            "payment_method": "CASH",
            "amount_paid": "9000.00",
        },
    )
    assert excess_res.status_code == 400
    assert "Insufficient stock" in excess_res.text

    # Verify immutable snapshot preservation:
    # Update carton selling price on configuration; past movements and order items must keep old values
    client.put(
        f"/api/v1/inventory/products/{product_id}/units/{carton_cfg['id']}",
        json={
            "unit_id": carton_unit["id"],
            "base_quantity_per_unit": "24",
            "selling_price": "2500.00",
            "is_sales_unit": True,
            "is_purchase_unit": True,
        },
    )
    # Check that past order items still have original unit_price 1800.00
    past_order = client.get(f"/api/v1/pos/orders/{pos_res2.json()['receipt_number']}").json()
    assert past_order["items"][0]["unit_price"] == "1800.00"
    assert past_order["items"][0]["transaction_unit_code"] == "CARTON"
