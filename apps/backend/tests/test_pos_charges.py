"""Tests for itemized POS additional charges (delivery, loading, packaging, custom)."""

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


def test_pos_checkout_with_additional_charges_and_receipt_lookup(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]

    prod = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"CHG-{uid}",
            "name": f"Carton Item {uid}",
            "cost_price": "1000.00",
            "selling_price": "1500.00",
            "initial_quantity": 10,
        },
    ).json()

    # Subtotal = 2 * 1500 = 3000; Discount = 200; Charges = 1500 + 300 = 1800; Total = 4600; Paid = 5000 -> Change = 400
    res = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": [{"product_id": prod["id"], "quantity": 2}],
            "discount": "200.00",
            "additional_charges": [
                {"label": "Delivery Fee", "amount": "1500.00"},
                {"label": "Loading Fee", "amount": "300.00"},
            ],
            "payment_method": "CASH",
            "amount_paid": "5000.00",
        },
    )
    assert res.status_code == 200, res.text
    order = res.json()
    assert order["subtotal"] == "3000.00"
    assert order["discount"] == "200.00"
    assert order["additional_charges_total"] == "1800.00"
    assert order["total_amount"] == "4600.00"
    assert order["change_given"] == "400.00"
    assert len(order["charges"]) == 2
    assert {c["label"] for c in order["charges"]} == {"Delivery Fee", "Loading Fee"}

    # Re-fetch by receipt_number preserves itemized charges
    fetched = client.get(f"/api/v1/pos/orders/{order['receipt_number']}")
    assert fetched.status_code == 200
    assert fetched.json()["additional_charges_total"] == "1800.00"
    assert len(fetched.json()["charges"]) == 2
