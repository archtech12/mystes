from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.core.config import get_settings
from app.database.session import Base
from app.main import app


def setup_module() -> None:
    engine = create_engine(get_settings().database_url)
    Base.metadata.create_all(bind=engine)


def test_pos_checkout_flow(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)

    # Standalone mode
    client.put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "standalone",
            "server_host": "127.0.0.1",
            "server_port": 8765,
        },
    )

    import uuid

    uid = uuid.uuid4().hex[:6]
    # 1. Create a product with 15 in stock
    prod_res = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"BISCUIT-{uid}",
            "name": "Digestive Biscuits 200g",
            "cost_price": "300.00",
            "selling_price": "450.00",
            "initial_quantity": 15,
        },
    )
    assert prod_res.status_code == 200
    prod = prod_res.json()

    # 2. Checkout 3 units with cash payment of 1500 (total: 1350, change: 150)
    checkout_res = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [{"product_id": prod["id"], "quantity": 3}],
            "payment_method": "CASH",
            "amount_paid": "1500.00",
            "customer_name": "Alhaji Musa",
        },
    )
    assert checkout_res.status_code == 200
    order = checkout_res.json()
    assert order["receipt_number"].startswith("REC-")
    assert order["status"] == "COMPLETED"
    assert float(order["total_amount"]) == 1350.0
    assert float(order["change_given"]) == 150.0
    assert len(order["items"]) == 1
    assert order["items"][0]["quantity"] == 3

    # 3. Verify remaining stock is reduced to 12
    prod_check = client.get(f"/api/v1/inventory/products?search=BISCUIT-{uid}").json()
    assert prod_check[0]["total_quantity_on_hand"] == 12

    # 4. Attempt to checkout more than remaining stock (15 units when 12 remain)
    fail_res = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [{"product_id": prod["id"], "quantity": 15}],
            "payment_method": "CASH",
            "amount_paid": "10000.00",
        },
    )
    assert fail_res.status_code == 400
    assert "Insufficient stock" in fail_res.json()["detail"]

    cashbook = client.get("/api/v1/finance/cashbook/summary").json()
    assert float(cashbook["total_inflow"]) >= 1350.0


def test_pos_rejects_unpaid_transfer(tmp_path, monkeypatch) -> None:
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
    uid = __import__("uuid").uuid4().hex[:6]
    product = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"PAY-{uid}",
            "name": "Payment validation",
            "cost_price": "5.00",
            "selling_price": "10.00",
            "initial_quantity": 1,
        },
    ).json()
    response = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [{"product_id": product["id"], "quantity": 1}],
            "payment_method": "TRANSFER",
            "amount_paid": "0.00",
        },
    )
    assert response.status_code == 400
    assert "Insufficient payment" in response.json()["detail"]


def test_pos_order_listing_and_lookup(tmp_path, monkeypatch) -> None:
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

    orders_res = client.get("/api/v1/pos/orders")
    assert orders_res.status_code == 200
    orders = orders_res.json()
    assert len(orders) >= 1

    first_receipt = orders[0]["receipt_number"]
    single_res = client.get(f"/api/v1/pos/orders/{first_receipt}")
    assert single_res.status_code == 200
    assert single_res.json()["receipt_number"] == first_receipt
