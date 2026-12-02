import base64
import os
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.core.config import get_settings
from app.database.session import Base
from app.main import app
from app.services.vision_providers import MockCaptureProvider

# Minimal valid 1x1 PNG bytes for image upload tests
_SAMPLE_PNG_BYTES = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
)
_SAMPLE_PNG_B64 = base64.b64encode(_SAMPLE_PNG_BYTES).decode("ascii")


def setup_module() -> None:
    engine = create_engine(get_settings().database_url)
    Base.metadata.create_all(bind=engine)


def _setup_standalone_client(tmp_path, monkeypatch) -> TestClient:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    monkeypatch.setenv("STES_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.delenv("STES_GEMINI_API_KEY", raising=False)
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


def test_smart_capture_extraction_and_inventory_matching(tmp_path, monkeypatch) -> None:
    client = _setup_standalone_client(tmp_path, monkeypatch)

    uid = uuid.uuid4().hex[:6]
    p1 = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"MILK-{uid}",
            "name": "Peak Evaporated Milk",
            "cost_price": "800.00",
            "selling_price": "1000.00",
            "initial_quantity": 20,
        },
    ).json()

    p2 = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"SUGAR-{uid}",
            "name": "Dangote Refined Sugar 1kg",
            "cost_price": "700.00",
            "selling_price": "950.00",
            "initial_quantity": 50,
        },
    ).json()

    sample_raw_note = f"""
    3 pkts {p1["sku"]}
    {p2["sku"]} x 5
    Unknown local tea 1 pkt
    """

    res = client.post("/api/v1/smart-capture/parse-text", json={"text": sample_raw_note})
    assert res.status_code == 200
    data = res.json()
    assert data["total_detected"] == 3
    assert data["total_matched"] == 2

    item1 = data["items"][0]
    assert item1["quantity"] == 3
    assert item1["matched"] is True
    assert item1["matched_product_id"] == p1["id"]
    assert item1["confidence"] >= 0.8

    item2 = data["items"][1]
    assert item2["quantity"] == 5
    assert item2["matched"] is True
    assert item2["matched_product_id"] == p2["id"]
    assert item2["confidence"] >= 0.8

    item3 = data["items"][2]
    assert item3["matched"] is False
    assert item3["matched_product_id"] is None


def test_smart_capture_image_returns_503_without_ocr_provider(tmp_path, monkeypatch) -> None:
    client = _setup_standalone_client(tmp_path, monkeypatch)
    res = client.post(
        "/api/v1/smart-capture/parse-image",
        json={"image_base64": _SAMPLE_PNG_B64, "mime_type": "image/png"},
    )
    assert res.status_code == 503
    assert "No OCR vision provider is configured" in res.json()["detail"]


def test_smart_capture_image_with_mock_provider_and_pos_checkout(tmp_path, monkeypatch) -> None:
    client = _setup_standalone_client(tmp_path, monkeypatch)

    uid = uuid.uuid4().hex[:6]
    p1 = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"IND-{uid}",
            "name": f"Indomie Chicken {uid}",
            "cost_price": "250.00",
            "selling_price": "350.00",
            "initial_quantity": 30,
        },
    ).json()

    p2 = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"MILO-{uid}",
            "name": f"Nestle Milo Sachet {uid}",
            "cost_price": "150.00",
            "selling_price": "220.00",
            "initial_quantity": 40,
        },
    ).json()

    mock_ocr_output = f"4 {p1['sku']}\n{p2['name']} x 2\n2 Unmatched Mystery Herb"
    monkeypatch.setattr(
        "app.api.routes.smart_capture.get_vision_provider",
        lambda api_key=None, model=None: MockCaptureProvider(mock_text=mock_ocr_output),
    )

    res = client.post(
        "/api/v1/smart-capture/parse-image",
        json={"image_base64": _SAMPLE_PNG_B64, "mime_type": "image/png"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["total_detected"] == 3
    assert data["total_matched"] == 2
    assert data["items"][0]["matched_product_id"] == p1["id"]
    assert data["items"][0]["quantity"] == 4
    assert data["items"][1]["matched_product_id"] == p2["id"]
    assert data["items"][1]["quantity"] == 2
    assert data["items"][2]["matched"] is False

    # Apply approved matched items to POS checkout
    approved_items = [
        {"product_id": item["matched_product_id"], "quantity": item["quantity"]}
        for item in data["items"]
        if item["matched"] and item["matched_product_id"] is not None
    ]
    checkout_res = client.post(
        "/api/v1/pos/checkout",
        json={
            "items": approved_items,
            "payment_method": "CASH",
            "amount_paid": "2000.00",
            "discount_amount": "0.00",
        },
    )
    assert checkout_res.status_code == 200
    order = checkout_res.json()
    # 4 * 350 + 2 * 220 = 1400 + 440 = 1840.00
    assert order["total_amount"] == "1840.00"


def test_smart_capture_provider_failure_falls_back_to_manual_text(tmp_path, monkeypatch) -> None:
    client = _setup_standalone_client(tmp_path, monkeypatch)

    class FailingProvider:
        def extract_text(self, image_bytes: bytes, mime_type: str = "image/jpeg") -> str:
            raise RuntimeError("Network unreachable")

    monkeypatch.setattr(
        "app.api.routes.smart_capture.get_vision_provider",
        lambda api_key=None, model=None: FailingProvider(),
    )

    img_res = client.post(
        "/api/v1/smart-capture/parse-image",
        json={"image_base64": _SAMPLE_PNG_B64, "mime_type": "image/png"},
    )
    assert img_res.status_code == 503
    assert "Vision provider error" in img_res.json()["detail"]

    # Manual text entry still works normally
    text_res = client.post("/api/v1/smart-capture/parse-text", json={"text": "2 unknown item"})
    assert text_res.status_code == 200
    assert text_res.json()["total_detected"] == 1


def test_smart_capture_config_status_lifecycle_hides_api_key(tmp_path, monkeypatch) -> None:
    client = _setup_standalone_client(tmp_path, monkeypatch)

    status_before = client.get("/api/v1/smart-capture/status")
    assert status_before.status_code == 200
    assert status_before.json()["configured"] is False
    assert status_before.json()["provider"] == "none"

    secret_key = "AIza-test-secret-key-never-expose"
    save_res = client.put(
        "/api/v1/smart-capture/config",
        json={"gemini_api_key": secret_key, "model": "gemini-2.0-flash"},
    )
    assert save_res.status_code == 200
    save_body = save_res.json()
    assert save_body["configured"] is True
    assert save_body["provider"] == "gemini"
    assert save_body["model"] == "gemini-2.0-flash"
    assert secret_key not in save_res.text

    status_after = client.get("/api/v1/smart-capture/status")
    assert status_after.status_code == 200
    assert status_after.json()["configured"] is True
    assert secret_key not in status_after.text

    clear_res = client.delete("/api/v1/smart-capture/config")
    assert clear_res.status_code == 200
    assert clear_res.json()["configured"] is False


@pytest.mark.skipif(
    not os.environ.get("STES_GEMINI_API_KEY"),
    reason="Live Gemini integration test requires STES_GEMINI_API_KEY",
)
def test_smart_capture_live_gemini_provider(tmp_path, monkeypatch) -> None:
    api_key = os.environ["STES_GEMINI_API_KEY"]
    client = _setup_standalone_client(tmp_path, monkeypatch)
    monkeypatch.setenv("STES_GEMINI_API_KEY", api_key)

    res = client.post(
        "/api/v1/smart-capture/parse-image",
        json={"image_base64": _SAMPLE_PNG_B64, "mime_type": "image/png"},
    )
    assert res.status_code in (200, 422)
