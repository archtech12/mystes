"""Tests for User Management, Access Control, and Activity Auditing (Priority 5)."""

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


def test_default_owner_login_and_profile(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)

    # Password login
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "owner", "password": "owner123", "device_id": "POS-01"},
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert "token" in data
    assert data["user"]["username"] == "owner"
    assert data["user"]["role"] == "OWNER"
    assert data["user"]["is_owner"] is True
    token = data["token"]

    # Verify profile with token
    me_res = client.get("/api/v1/auth/me", headers={"X-STES-User-Token": token})
    assert me_res.status_code == 200
    assert me_res.json()["username"] == "owner"


def test_quick_pin_login(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)

    res = client.post("/api/v1/auth/quick-login", json={"pin": "1234"})
    assert res.status_code == 200
    assert res.json()["user"]["username"] == "owner"

    bad = client.post("/api/v1/auth/quick-login", json={"pin": "9999"})
    assert bad.status_code == 401


def test_username_pin_login_for_mobile(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)

    res = client.post(
        "/api/v1/auth/pin-login",
        json={"username": "owner", "pin": "1234", "device_id": "mobile"},
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["user"]["username"] == "owner"
    assert data["token"]

    wrong_pin = client.post(
        "/api/v1/auth/pin-login", json={"username": "owner", "pin": "9999"}
    )
    assert wrong_pin.status_code == 401

    unknown_user = client.post(
        "/api/v1/auth/pin-login", json={"username": "nobody", "pin": "1234"}
    )
    assert unknown_user.status_code == 401


def test_user_creation_and_role_permissions(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    owner_token = client.post(
        "/api/v1/auth/login", json={"username": "owner", "password": "owner123"}
    ).json()["token"]

    uid = uuid.uuid4().hex[:6]
    cashier_username = f"cashier_{uid}"

    # Owner creates Cashier
    created = client.post(
        "/api/v1/auth/users",
        headers={"X-STES-User-Token": owner_token},
        json={
            "username": cashier_username,
            "full_name": "Test Cashier",
            "role": "CASHIER",
            "password": "cashier123",
            "pin": "5678",
        },
    )
    assert created.status_code == 201, created.text
    cashier_id = created.json()["id"]

    # Cashier logs in
    cashier_res = client.post(
        "/api/v1/auth/login",
        json={"username": cashier_username, "password": "cashier123"},
    )
    assert cashier_res.status_code == 200
    cashier_token = cashier_res.json()["token"]

    # Cashier cannot manage users (requires OWNER or MANAGER) -> 403
    forbidden_res = client.get(
        "/api/v1/auth/users",
        headers={"X-STES-User-Token": cashier_token},
    )
    assert forbidden_res.status_code == 403

    # Cashier cannot view activity log -> 403
    activity_forbidden = client.get(
        "/api/v1/auth/activity",
        headers={"X-STES-User-Token": cashier_token},
    )
    assert activity_forbidden.status_code == 403

    # Owner creates Manager
    mgr_username = f"manager_{uid}"
    client.post(
        "/api/v1/auth/users",
        headers={"X-STES-User-Token": owner_token},
        json={
            "username": mgr_username,
            "full_name": "Test Manager",
            "role": "MANAGER",
            "password": "manager123",
        },
    )
    mgr_token = client.post(
        "/api/v1/auth/login",
        json={"username": mgr_username, "password": "manager123"},
    ).json()["token"]

    # Manager CAN manage users -> 200
    mgr_users = client.get(
        "/api/v1/auth/users",
        headers={"X-STES-User-Token": mgr_token},
    )
    assert mgr_users.status_code == 200
    assert any(u["username"] == cashier_username for u in mgr_users.json())


def test_user_suspension_and_owner_protection(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    owner_token = client.post(
        "/api/v1/auth/login", json={"username": "owner", "password": "owner123"}
    ).json()["token"]

    uid = uuid.uuid4().hex[:6]
    staff_username = f"staff_{uid}"

    user = client.post(
        "/api/v1/auth/users",
        headers={"X-STES-User-Token": owner_token},
        json={
            "username": staff_username,
            "full_name": "Staff Member",
            "role": "STOREKEEPER",
            "password": "staff123",
        },
    ).json()

    # Suspend staff
    suspend_res = client.patch(
        f"/api/v1/auth/users/{user['id']}/status",
        headers={"X-STES-User-Token": owner_token},
        json={"is_active": False},
    )
    assert suspend_res.status_code == 200
    assert suspend_res.json()["is_active"] is False

    # Login while suspended fails
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": staff_username, "password": "staff123"},
    )
    assert login_res.status_code == 401
    assert "suspended" in login_res.text.lower()

    # Owner cannot be suspended
    owner_id = client.get("/api/v1/auth/me", headers={"X-STES-User-Token": owner_token}).json()["id"]
    protect_res = client.patch(
        f"/api/v1/auth/users/{owner_id}/status",
        headers={"X-STES-User-Token": owner_token},
        json={"is_active": False},
    )
    assert protect_res.status_code == 400
    assert "cannot suspend" in protect_res.text.lower()


def test_logout_and_activity_audit(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    login_data = client.post(
        "/api/v1/auth/login", json={"username": "owner", "password": "owner123"}
    ).json()
    token = login_data["token"]

    # Logout
    logout_res = client.post(
        "/api/v1/auth/logout",
        headers={"X-STES-User-Token": token},
    )
    assert logout_res.status_code == 200

    # Activity log records events
    # We log in again to view activity
    new_token = client.post(
        "/api/v1/auth/login", json={"username": "owner", "password": "owner123"}
    ).json()["token"]

    activity_res = client.get(
        "/api/v1/auth/activity",
        headers={"X-STES-User-Token": new_token},
    )
    assert activity_res.status_code == 200
    logs = activity_res.json()
    assert len(logs) > 0
    actions = [l["action"] for l in logs]
    assert "LOGIN" in actions
