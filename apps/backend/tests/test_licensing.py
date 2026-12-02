"""Tests for Nurix Solution Ed25519 licensing, 30-day trial, clock rollback, and read-only enforcement."""

import json
import sys
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.licensing import _read_dpapi_json, _write_dpapi_json
from app.main import app


def _client(tmp_path, monkeypatch) -> TestClient:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    monkeypatch.setenv("STES_LICENSING_DIR", str(tmp_path / "licensing"))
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


def test_unactivated_blocks_mutations_then_30_day_trial_unlocks(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    uid = uuid.uuid4().hex[:6]

    st = client.get("/api/v1/licensing/status").json()
    assert st["status"] == "UNACTIVATED"
    assert st["read_only"] is True

    # Read routes remain accessible; business mutations return 402
    assert client.get("/api/v1/inventory/products").status_code == 200
    blocked = client.post(
        "/api/v1/inventory/products",
        json={"sku": f"LIC-{uid}", "name": "Blocked", "cost_price": "10", "selling_price": "20"},
    )
    assert blocked.status_code == 402

    # Start 30-day trial
    trial = client.post("/api/v1/licensing/trial")
    assert trial.status_code == 200
    assert trial.json()["status"] == "TRIAL"
    assert trial.json()["days_remaining"] >= 29
    assert trial.json()["trial_used"] is True

    # Starting a second trial is rejected
    second = client.post("/api/v1/licensing/trial")
    assert second.status_code == 400

    # Mutations now succeed
    created = client.post(
        "/api/v1/inventory/products",
        json={"sku": f"LIC-{uid}", "name": "Allowed", "cost_price": "10", "selling_price": "20"},
    )
    assert created.status_code == 200


def test_offline_ed25519_activation_and_tamper_rejection(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)

    req = client.get("/api/v1/licensing/offline-request").json()
    assert req["product_code"] == "STES"

    # Sign using the Nurix offline issuer CLI module
    issuer_dir = Path(__file__).resolve().parents[3] / "tools" / "nurix-licence-issuer"
    sys.path.insert(0, str(issuer_dir))
    import issue_licence  # type: ignore

    priv_path = issuer_dir / "keys" / "nurix-ed25519-2026-01.priv.pem"
    signed = issue_licence.sign_entitlement(
        priv_path,
        "nurix-ed25519-2026-01",
        req,
        business_id="biz_test_01",
        customer_id="cust_test_01",
        edition="PRO",
        days=365,
    )

    # Tampered signature/payload must fail
    tampered = json.loads(json.dumps(signed))
    tampered["entitlement"]["edition"] = "ENTERPRISE"
    bad = client.post("/api/v1/licensing/activate-offline", json=tampered)
    assert bad.status_code == 400
    assert "Invalid entitlement signature" in bad.json()["detail"]

    # Valid signed entitlement activates cleanly
    ok = client.post("/api/v1/licensing/activate-offline", json=signed)
    assert ok.status_code == 200, ok.text
    assert ok.json()["status"] == "ACTIVE"
    assert ok.json()["edition"] == "PRO"
    assert ok.json()["business_id"] == "biz_test_01"


def test_clock_rollback_triggers_read_only_and_backups_stay_open(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    assert client.post("/api/v1/licensing/trial").status_code == 200

    # Simulate forward anchor in future (clock rolled back by 2 days)
    future = (datetime.now(UTC) + timedelta(days=2)).isoformat()
    anchor = _read_dpapi_json("anchor.dat") or {}
    anchor["last_seen_utc"] = future
    _write_dpapi_json("anchor.dat", anchor)

    st = client.get("/api/v1/licensing/status").json()
    assert st["status"] == "CLOCK_TAMPERED"
    assert st["read_only"] is True

    # Backups remain permitted even when read-only!
    bkp = client.post("/api/v1/system/backups")
    assert bkp.status_code == 201
