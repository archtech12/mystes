"""Revenue-protection tests: server pricing, discount limits, and refund correctness."""

import uuid

from fastapi.testclient import TestClient

from app.main import app


def _client(tmp_path, monkeypatch) -> TestClient:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    from app.core.config import get_settings

    get_settings.cache_clear()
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


def _owner_token(client: TestClient) -> str:
    res = client.post("/api/v1/auth/quick-login", json={"pin": "1234"})
    assert res.status_code == 200, res.text
    return res.json()["token"]


def _create_user(client: TestClient, owner_token: str, role: str) -> str:
    uid = uuid.uuid4().hex[:8]
    username = f"{role.lower()}_{uid}"
    res = client.post(
        "/api/v1/auth/users",
        headers={"X-STES-User-Token": owner_token},
        json={
            "username": username,
            "full_name": f"Test {role.title()}",
            "role": role,
            "password": "pass1234",
        },
    )
    assert res.status_code == 201, res.text
    login = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": "pass1234"},
    )
    assert login.status_code == 200, login.text
    return login.json()["token"]


def _create_product(client: TestClient, price: str = "1000.00", stock: int = 20) -> dict:
    uid = uuid.uuid4().hex[:8]
    res = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"PRICE-{uid}",
            "name": f"Pricing Item {uid}",
            "cost_price": "500.00",
            "selling_price": price,
            "initial_quantity": stock,
        },
    )
    assert res.status_code == 200, res.text
    return res.json()


def _refunds_for(client: TestClient, receipt_number: str) -> list[dict]:
    res = client.get("/api/v1/finance/cashbook", params={"limit": 100})
    assert res.status_code == 200, res.text
    return [
        entry
        for entry in res.json()
        if entry["category"] == "SALES_RETURN" and entry["reference"] == receipt_number
    ]


def _create_customer(client: TestClient, credit_limit: str = "50000.00") -> dict:
    uid = uuid.uuid4().hex[:8]
    res = client.post(
        "/api/v1/customers",
        json={
            "name": f"Credit Customer {uid}",
            "phone": f"0803{uid}",
            "category": "RETAIL",
            "credit_limit": credit_limit,
            "opening_balance": "0.00",
        },
    )
    assert res.status_code == 201, res.text
    return res.json()


def test_cashier_cannot_override_line_price(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    cashier_token = _create_user(client, _owner_token(client), "CASHIER")
    product = _create_product(client)

    res = client.post(
        "/api/v1/pos/checkout",
        headers={"X-STES-User-Token": cashier_token},
        json={
            "items": [
                {"product_id": product["id"], "quantity": 1, "unit_price": "1.00"}
            ],
            "payment_method": "CASH",
            "amount_paid": "1.00",
        },
    )
    assert res.status_code == 400, res.text
    assert "manager or owner" in res.json()["detail"]


def test_cashier_discount_is_capped(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    cashier_token = _create_user(client, _owner_token(client), "CASHIER")
    product = _create_product(client)

    rejected = client.post(
        "/api/v1/pos/checkout",
        headers={"X-STES-User-Token": cashier_token},
        json={
            "items": [{"product_id": product["id"], "quantity": 1}],
            "payment_method": "CASH",
            "amount_paid": "900.00",
            "discount": "100.00",  # 10% > 5% cashier cap
        },
    )
    assert rejected.status_code == 400, rejected.text
    assert "limit" in rejected.json()["detail"]

    accepted = client.post(
        "/api/v1/pos/checkout",
        headers={"X-STES-User-Token": cashier_token},
        json={
            "items": [{"product_id": product["id"], "quantity": 1}],
            "payment_method": "CASH",
            "amount_paid": "960.00",
            "discount": "40.00",  # 4% <= 5% cashier cap
        },
    )
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["total_amount"] == "960.00"


def test_manager_price_override_is_allowed_and_audited(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    owner_token = _owner_token(client)
    manager_token = _create_user(client, owner_token, "MANAGER")
    product = _create_product(client)

    res = client.post(
        "/api/v1/pos/checkout",
        headers={"X-STES-User-Token": manager_token},
        json={
            "items": [
                {"product_id": product["id"], "quantity": 1, "unit_price": "800.00"}
            ],
            "payment_method": "CASH",
            "amount_paid": "700.00",
            "discount": "100.00",
        },
    )
    assert res.status_code == 200, res.text
    assert res.json()["total_amount"] == "700.00"

    activity = client.get(
        "/api/v1/auth/activity",
        headers={"X-STES-User-Token": owner_token},
        params={"limit": 100},
    )
    assert activity.status_code == 200, activity.text
    actions = {row["action"] for row in activity.json()}
    assert "POS_PRICE_OVERRIDE" in actions
    assert "POS_DISCOUNT" in actions


def test_full_refund_of_discounted_order_refunds_paid_amount(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    token = _owner_token(client)
    product = _create_product(client)

    sale = client.post(
        "/api/v1/pos/checkout",
        headers={"X-STES-User-Token": token},
        json={
            "items": [{"product_id": product["id"], "quantity": 1}],
            "payment_method": "CASH",
            "amount_paid": "800.00",
            "discount": "200.00",
        },
    )
    assert sale.status_code == 200, sale.text
    order = sale.json()
    assert order["total_amount"] == "800.00"

    returned = client.post(
        f"/api/v1/pos/orders/{order['receipt_number']}/return",
        headers={"X-STES-User-Token": token},
        json={"items": [{"product_id": product["id"], "quantity": 1}]},
    )
    assert returned.status_code == 200, returned.text
    assert returned.json()["status"] == "REFUNDED"

    refunds = _refunds_for(client, order["receipt_number"])
    assert sum(float(entry["amount"]) for entry in refunds) == 800.00


def test_partial_returns_track_status_and_never_over_refund(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    token = _owner_token(client)
    product = _create_product(client, stock=10)

    sale = client.post(
        "/api/v1/pos/checkout",
        headers={"X-STES-User-Token": token},
        json={
            "items": [{"product_id": product["id"], "quantity": 2}],
            "payment_method": "CASH",
            "amount_paid": "1800.00",
            "discount": "200.00",
        },
    )
    assert sale.status_code == 200, sale.text
    order = sale.json()
    assert order["total_amount"] == "1800.00"

    first = client.post(
        f"/api/v1/pos/orders/{order['receipt_number']}/return",
        headers={"X-STES-User-Token": token},
        json={"items": [{"product_id": product["id"], "quantity": 1}]},
    )
    assert first.status_code == 200, first.text
    assert first.json()["status"] == "PARTIALLY_RETURNED"

    second = client.post(
        f"/api/v1/pos/orders/{order['receipt_number']}/return",
        headers={"X-STES-User-Token": token},
        json={"items": [{"product_id": product["id"], "quantity": 1}]},
    )
    assert second.status_code == 200, second.text
    assert second.json()["status"] == "REFUNDED"

    refunds = _refunds_for(client, order["receipt_number"])
    assert sum(float(entry["amount"]) for entry in refunds) == 1800.00


def test_credit_return_clears_debt_without_cash_refund(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    token = _owner_token(client)
    product = _create_product(client, stock=10)
    customer = _create_customer(client)

    sale = client.post(
        "/api/v1/pos/checkout",
        headers={"X-STES-User-Token": token},
        json={
            "items": [{"product_id": product["id"], "quantity": 2}],
            "payment_method": "CREDIT",
            "amount_paid": "0.00",
            "customer_id": customer["id"],
        },
    )
    assert sale.status_code == 200, sale.text
    order = sale.json()
    assert order["balance_due"] == "2000.00"
    assert order["payment_status"] == "UNPAID"

    returned = client.post(
        f"/api/v1/pos/orders/{order['receipt_number']}/return",
        headers={"X-STES-User-Token": token},
        json={"items": [{"product_id": product["id"], "quantity": 2}]},
    )
    assert returned.status_code == 200, returned.text
    refunded = returned.json()
    assert refunded["status"] == "REFUNDED"
    assert refunded["balance_due"] == "0.00"
    assert refunded["payment_status"] == "PAID"

    # Nothing was paid in cash, so the return should only cancel the debt.
    assert _refunds_for(client, order["receipt_number"]) == []

    profile = client.get(
        f"/api/v1/customers/{customer['id']}",
        headers={"X-STES-User-Token": token},
    )
    assert profile.status_code == 200, profile.text
    assert profile.json()["outstanding_balance"] == "0.00"
