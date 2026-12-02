import base64
import hashlib
import hmac
import json
import os
import sys
from pathlib import Path

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from fastapi.testclient import TestClient

PORTAL_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(PORTAL_DIR))


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_portal.db"
    monkeypatch.setenv("NURIX_PORTAL_DB", str(db_file))
    import main

    main.DB_PATH = db_file
    main.init_db()
    return TestClient(main.app)


def _verify_sig(signed: dict) -> None:
    pub_path = PORTAL_DIR.parent.parent / "tools" / "nurix-licence-issuer" / "keys" / "nurix-ed25519-2026-01.pub.b64"
    pub_raw = base64.b64decode(pub_path.read_text(encoding="utf-8").strip())
    pub = Ed25519PublicKey.from_public_bytes(pub_raw)
    canonical = json.dumps(signed["entitlement"], sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    pub.verify(base64.b64decode(signed["signature"]), canonical)


def test_website_and_public_routes(client: TestClient):
    assert client.get("/").status_code == 200
    assert client.get("/portal").status_code == 200
    assert client.get("/admin").status_code == 200
    plans = client.get("/api/public/plans")
    assert plans.status_code == 200
    assert len(plans.json()) == 3


def test_customer_portal_role_isolation_and_payment_to_activation(client: TestClient):
    # 1. Customer registers & logs in
    reg = client.post(
        "/api/licensing/v1/auth/register",
        json={
            "name": "Chidi Okafor",
            "business_name": "Okafor Pharmacy",
            "email": "chidi@okaforpharm.ng",
            "password": "securepassword123",
        },
    )
    assert reg.status_code == 200
    cust_headers = {"Authorization": f"Bearer {reg.json()['token']}"}

    # Customer token MUST NOT access admin routes
    assert client.get("/api/admin/overview", headers=cust_headers).status_code == 401

    # 2. Customer submits bank transfer payment
    pay = client.post(
        "/api/portal/payments/submit",
        headers=cust_headers,
        json={"edition": "PRO", "reference": "GTB-88991122"},
    )
    assert pay.status_code == 200
    pay_id = pay.json()["id"]

    # 3. Admin confirms payment -> licence auto-issued
    admin_login = client.post("/api/admin/login", json={"password": os.environ.get("NURIX_PORTAL_PASSWORD", "nurix-admin-2026")})
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['token']}"}
    conf = client.post(f"/api/admin/payments/{pay_id}/confirm", headers=admin_headers)
    assert conf.status_code == 200
    assert conf.json()["status"] == "CONFIRMED"

    # 4. Customer sees active licence and signs .stes-req
    me = client.get("/api/portal/me", headers=cust_headers).json()
    assert len(me["licences"]) == 1
    lic_id = me["licences"][0]["id"]

    signed = client.post(
        "/api/portal/offline-sign",
        headers=cust_headers,
        json={
            "licence_id": lic_id,
            "request_payload": {
                "device_pubkey": "CUSTDEV1PUBKEY==",
                "hostname_label": "PHARM-POS-1",
                "device_role": "STANDALONE",
            },
        },
    )
    assert signed.status_code == 200
    _verify_sig(signed.json())


def test_admin_offline_sign_and_online_activation(client: TestClient):
    login = client.post("/api/admin/login", json={"password": os.environ.get("NURIX_PORTAL_PASSWORD", "nurix-admin-2026")})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['token']}"}

    signed_res = client.post(
        "/api/admin/offline-sign",
        headers=headers,
        json={
            "request_payload": {
                "device_pubkey": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
                "hostname_label": "COUNTER-1",
                "device_role": "STANDALONE",
            },
            "customer_name": "Musa Bello",
            "business_name": "Bello Superstore",
            "edition": "PRO",
            "days": 365,
        },
    )
    assert signed_res.status_code == 200
    _verify_sig(signed_res.json())

    cust = client.post("/api/admin/customers", headers=headers, json={"name": "Ada Obi", "business_name": "Obi Mart"}).json()
    lic = client.post("/api/admin/licences", headers=headers, json={"customer_id": cust["id"], "edition": "ENTERPRISE", "max_seats": 1, "duration_days": 365}).json()

    val = client.post("/api/licensing/v1/licences/validate", json={"licence_code": lic["licence_code"]})
    assert val.status_code == 200
    assert val.json()["remaining_seats"] == 1

    act1 = client.post(
        "/api/licensing/v1/activations",
        json={"licence_code": lic["licence_code"], "device": {"device_pubkey": "DEV1PUBKEY==", "hostname_label": "POS-1", "device_role": "SERVER"}},
    )
    assert act1.status_code == 200
    _verify_sig(act1.json())

    act2 = client.post(
        "/api/licensing/v1/activations",
        json={"licence_code": lic["licence_code"], "device": {"device_pubkey": "DEV2PUBKEY==", "hostname_label": "POS-2", "device_role": "CLIENT"}},
    )
    assert act2.status_code == 403


def test_paystack_webhook_hmac_and_auto_licence_issuance(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    import main

    secret = "sk_test_nurix_paystack_secret"
    monkeypatch.setattr(main, "PAYSTACK_SECRET_KEY", secret)

    reg = client.post(
        "/api/licensing/v1/auth/register",
        json={
            "name": "Ibrahim Musa",
            "business_name": "Musa Ventures",
            "email": "ibrahim@musaventures.ng",
            "password": "password123",
        },
    )
    cust_headers = {"Authorization": f"Bearer {reg.json()['token']}"}
    cust_id = reg.json()["customer_id"]

    # Insert a pending Paystack payment
    with main.get_db() as conn:
        conn.execute(
            """
            INSERT INTO payments (id, customer_id, licence_id, edition, amount_ngn, reference, method, status, notes, created_at)
            VALUES ('pay_test1', ?, NULL, 'PRO', 150000, 'NRX-PAYSTACK-001', 'PAYSTACK', 'PENDING', 'test', '2026-12-02T00:00:00Z')
            """,
            (cust_id,),
        )

    payload = json.dumps({
        "event": "charge.success",
        "data": {"reference": "NRX-PAYSTACK-001", "amount": 15000000, "currency": "NGN"},
    }).encode("utf-8")

    # Invalid signature must be rejected
    bad = client.post("/api/payments/webhook/paystack", content=payload, headers={"x-paystack-signature": "bad"})
    assert bad.status_code == 401

    # Valid HMAC-SHA512 signature confirms payment and issues a PRO licence
    sig = hmac.new(secret.encode("utf-8"), payload, hashlib.sha512).hexdigest()
    ok = client.post("/api/payments/webhook/paystack", content=payload, headers={"x-paystack-signature": sig})
    assert ok.status_code == 200
    assert ok.json()["status"] == "ok"

    me = client.get("/api/portal/me", headers=cust_headers).json()
    assert me["payments"][0]["status"] == "CONFIRMED"
    assert len(me["licences"]) == 1
    assert me["licences"][0]["edition"] == "PRO"


def test_public_enquiry_submission_and_admin_listing(client: TestClient):
    res = client.post(
        "/api/public/enquiries",
        json={
            "service_division": "Software Development",
            "full_name": "Sani Abdullahi",
            "organization": "Kano Royal Academy",
            "phone": "+2348012345678",
            "location": "Kano",
            "details": {"notes": "Need SmartSchool Manager demo"},
        },
    )
    assert res.status_code == 200
    assert res.json()["status"] == "NEW"

    login = client.post("/api/admin/login", json={"password": os.environ.get("NURIX_PORTAL_PASSWORD", "nurix-admin-2026")})
    headers = {"Authorization": f"Bearer {login.json()['token']}"}
    enqs = client.get("/api/admin/enquiries", headers=headers)
    assert enqs.status_code == 200
    assert len(enqs.json()) == 1
    assert enqs.json()[0]["organization"] == "Kano Royal Academy"


def test_ops_dashboard_quotations_projects_and_role_separation(client: TestClient):
    assert client.get("/ops").status_code == 200

    # Admin token must not access /api/ops/*
    admin_login = client.post("/api/admin/login", json={"password": os.environ.get("NURIX_PORTAL_PASSWORD", "nurix-admin-2026")})
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['token']}"}
    assert client.get("/api/ops/overview", headers=admin_headers).status_code == 401

    # Ops login
    ops_login = client.post("/api/ops/login", json={"password": os.environ.get("NURIX_OPS_PASSWORD", "nurix-ops-2026")})
    assert ops_login.status_code == 200
    ops_headers = {"Authorization": f"Bearer {ops_login.json()['token']}"}

    qt = client.post(
        "/api/ops/quotations",
        headers=ops_headers,
        json={"customer_name": "Bala Stores", "items": [{"name": "STES Pro", "qty": 1, "unit_price": 150000}], "labour_ngn": 25000},
    )
    assert qt.status_code == 200
    assert qt.json()["total_ngn"] == 175000

    prj = client.post(
        "/api/ops/projects",
        headers=ops_headers,
        json={"title": "Kano POS Rollout", "client_name": "Bala Stores", "budget_ngn": 175000},
    )
    assert prj.status_code == 200
    ov = client.get("/api/ops/overview", headers=ops_headers).json()
    assert ov["pending_quotes"] == 1
    assert ov["active_projects"] == 1
