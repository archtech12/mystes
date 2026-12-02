"""Tests for checkout idempotency, SQLite backup/restore, and route-level RBAC."""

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


def test_checkout_idempotency_prevents_duplicate_orders(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]

    prod = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"IDEMP-{uid}",
            "name": f"Idempotency Item {uid}",
            "cost_price": "100.00",
            "selling_price": "200.00",
            "initial_quantity": 10,
        },
    ).json()

    req_key = f"req-{uid}"
    payload = {
        "items": [{"product_id": prod["id"], "quantity": 2}],
        "payment_method": "CASH",
        "amount_paid": "400.00",
        "client_request_id": req_key,
    }

    first = client.post("/api/v1/pos/checkout", json=payload)
    second = client.post("/api/v1/pos/checkout", json=payload)
    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["id"] == second.json()["id"]
    assert first.json()["receipt_number"] == second.json()["receipt_number"]

    # Stock deducted once (10 - 2 = 8), not twice!
    updated = client.get(f"/api/v1/inventory/products/{prod['id']}").json()
    assert updated["total_quantity_on_hand"] == 8


def test_sqlite_backup_list_and_restore(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)

    created = client.post("/api/v1/system/backups")
    assert created.status_code == 201, created.text
    filename = created.json()["filename"]
    assert filename.startswith("stes-backup-")

    listed = client.get("/api/v1/system/backups")
    assert listed.status_code == 200
    assert any(b["filename"] == filename for b in listed.json())

    dl = client.get(f"/api/v1/system/backups/{filename}/download")
    assert dl.status_code == 200
    assert len(dl.content) > 0

    restored = client.post("/api/v1/system/backups/restore", json={"filename": filename})
    assert restored.status_code == 200
    assert restored.json()["status"] == "restored"


def test_rbac_blocks_cashier_from_reports_and_backups(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]

    # Log in as owner first to create a cashier
    owner_login = client.post("/api/v1/auth/quick-login", json={"pin": "1234"})
    assert owner_login.status_code == 200
    owner_token = owner_login.json()["token"]

    cashier = client.post(
        "/api/v1/auth/users",
        headers={"X-STES-User-Token": owner_token},
        json={
            "username": f"cashier_{uid}",
            "full_name": "Test Cashier",
            "role": "CASHIER",
            "password": "pass1234",
            "pin": f"{int(uid[:4], 16) % 9000 + 1000}",
        },
    )
    assert cashier.status_code == 201, cashier.text

    cashier_login = client.post(
        "/api/v1/auth/login",
        json={"username": f"cashier_{uid}", "password": "pass1234"},
    )
    assert cashier_login.status_code == 200
    cashier_token = cashier_login.json()["token"]

    # Cashier cannot access reports or backups
    rep = client.get(
        "/api/v1/reports/sales-summary",
        headers={"X-STES-User-Token": cashier_token},
    )
    assert rep.status_code == 403

    bkp = client.post(
        "/api/v1/system/backups",
        headers={"X-STES-User-Token": cashier_token},
    )
    assert bkp.status_code == 403

    # Business profile can be updated by owner and read by cashier
    prof_put = client.put(
        "/api/v1/system/business-profile",
        headers={"X-STES-User-Token": owner_token},
        json={
            "shopName": "KANO CENTRAL STORES",
            "shopAddress": "12 Market Road, Kano",
            "shopPhone": "+234 801 234 5678",
        },
    )
    assert prof_put.status_code == 200
    prof_get = client.get(
        "/api/v1/system/business-profile",
        headers={"X-STES-User-Token": cashier_token},
    )
    assert prof_get.status_code == 200
    assert prof_get.json()["shopName"] == "KANO CENTRAL STORES"

