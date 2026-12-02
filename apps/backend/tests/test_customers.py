import uuid

from fastapi.testclient import TestClient

from app.main import app


def _setup_standalone(tmp_path, monkeypatch) -> TestClient:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    from app.core.config import get_settings; get_settings.cache_clear()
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


def test_customer_registration_duplicate_detection_and_opening_balance(tmp_path, monkeypatch) -> None:
    client = _setup_standalone(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]
    phone = f"0803{uid}"

    # 1. Register customer with opening balance
    res = client.post(
        "/api/v1/customers",
        json={
            "name": f"Alhaji Musa {uid}",
            "phone": phone,
            "address": "12 Kano Road",
            "category": "WHOLESALE",
            "credit_limit": "50000.00",
            "opening_balance": "5000.00",
        },
    )
    assert res.status_code == 201
    cust = res.json()
    assert cust["code"].startswith("CUST-")
    assert cust["outstanding_balance"] == "5000.00"

    # 2. Duplicate phone detection
    dup = client.post(
        "/api/v1/customers",
        json={"name": f"Another Person {uid}", "phone": phone},
    )
    assert dup.status_code == 409

    # 3. Verify opening balance created an auditable ledger entry
    ledger = client.get(f"/api/v1/customers/{cust['id']}/ledger").json()
    assert len(ledger) == 1
    assert ledger[0]["entry_type"] == "OPENING_BALANCE"
    assert ledger[0]["debit"] == "5000.00"
    assert ledger[0]["running_balance"] == "5000.00"

    # 4. Edit customer profile
    upd = client.patch(
        f"/api/v1/customers/{cust['id']}",
        json={"category": "VIP", "credit_limit": "75000.00"},
    )
    assert upd.status_code == 200
    assert upd.json()["category"] == "VIP"
    assert upd.json()["credit_limit"] == "75000.00"


def test_credit_sale_partial_payment_reversal_and_statement(tmp_path, monkeypatch) -> None:
    client = _setup_standalone(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]

    # Create product
    product = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"CRED-{uid}",
            "name": f"Rice 50kg {uid}",
            "cost_price": "40000.00",
            "selling_price": "50000.00",
            "initial_quantity": 10,
        },
    ).json()

    # Create customer with 80,000 credit limit and 0 opening balance
    cust = client.post(
        "/api/v1/customers",
        json={
            "name": f"Grace Stores {uid}",
            "phone": f"0809{uid}",
            "category": "WHOLESALE",
            "credit_limit": "80000.00",
            "opening_balance": "0.00",
        },
    ).json()

    # 1. Partial credit sale: Total 50,000, Paid 20,000 -> Balance due 30,000
    sale_res = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [{"product_id": product["id"], "quantity": 1}],
            "payment_method": "CASH",
            "amount_paid": "20000.00",
            "customer_id": cust["id"],
        },
    )
    assert sale_res.status_code == 200
    order = sale_res.json()
    assert order["payment_status"] == "PARTIAL"
    assert order["balance_due"] == "30000.00"
    assert order["customer_id"] == cust["id"]

    # Check customer profile & available credit
    prof = client.get(f"/api/v1/customers/{cust['id']}").json()
    assert prof["outstanding_balance"] == "30000.00"
    assert prof["available_credit"] == "50000.00"
    assert prof["transaction_count"] == 1

    # 2. Exceeding credit limit (attempt 60,000 unpaid credit when only 50,000 available)
    over_res = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [{"product_id": product["id"], "quantity": 2}],
            "payment_method": "CREDIT",
            "amount_paid": "0.00",
            "customer_id": cust["id"],
        },
    )
    assert over_res.status_code == 400
    assert "Credit limit exceeded" in over_res.json()["detail"]

    # 3. Record customer payment of 15,000 with idempotent reference
    pay_ref = f"PAY-{uid}"
    pay_res = client.post(
        f"/api/v1/customers/{cust['id']}/payments",
        json={
            "amount": "15000.00",
            "payment_method": "TRANSFER",
            "reference": pay_ref,
            "notes": "First installment",
        },
    )
    assert pay_res.status_code == 201
    payment = pay_res.json()

    # Duplicate submission with same reference returns existing payment idempotently
    dup_pay = client.post(
        f"/api/v1/customers/{cust['id']}/payments",
        json={"amount": "15000.00", "payment_method": "TRANSFER", "reference": pay_ref},
    )
    assert dup_pay.status_code == 201
    assert dup_pay.json()["id"] == payment["id"]

    # Balance should now be 30,000 - 15,000 = 15,000
    prof2 = client.get(f"/api/v1/customers/{cust['id']}").json()
    assert prof2["outstanding_balance"] == "15000.00"

    # 4. Reverse payment -> balance restored to 30,000
    rev_res = client.post(
        f"/api/v1/customers/payments/{payment['id']}/reverse",
        json={"reason": "Bounced transfer"},
    )
    assert rev_res.status_code == 200
    assert rev_res.json()["status"] == "REVERSED"

    # 5. Statement reconciliation
    stmt = client.get(f"/api/v1/customers/{cust['id']}/statement").json()
    assert stmt["opening_balance"] == "0.00"
    assert stmt["closing_balance"] == "30000.00"
    assert len(stmt["entries"]) == 4  # CREDIT_SALE, DEPOSIT, PAYMENT, PAYMENT_REVERSAL
