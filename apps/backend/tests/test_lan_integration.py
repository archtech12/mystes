from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.core.config import get_settings
from app.core.deployment import load_deployment
from app.database.session import Base
from app.main import app


def setup_module() -> None:
    engine = create_engine(get_settings().database_url)
    Base.metadata.create_all(bind=engine)


def test_lan_server_enforces_terminal_auth_on_all_domains(tmp_path, monkeypatch) -> None:
    """Rigorous end-to-end LAN test verifying that server mode strictly enforces terminal tokens
    across Inventory, POS, Smart Capture, and Finance endpoints, and denies untokened or client-mode access.
    """
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)

    # 1. Configure as SERVER
    server_res = client.put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "server",
            "server_host": "192.168.1.100",
            "server_port": 8765,
        },
    )
    assert server_res.status_code == 200
    token = load_deployment().server_pairing_token
    assert token is not None and len(token) > 20

    # 2. Inventory: unauthorized request rejected with 401
    assert client.get("/api/v1/inventory/products").status_code == 401
    assert (
        client.get(
            "/api/v1/inventory/products", headers={"X-STES-Terminal": "fake-token"}
        ).status_code
        == 401
    )
    # Authorized with valid token
    assert (
        client.get("/api/v1/inventory/products", headers={"X-STES-Terminal": token}).status_code
        == 200
    )

    # 3. POS: unauthorized request rejected with 401
    assert client.get("/api/v1/pos/orders").status_code == 401
    assert client.get("/api/v1/pos/orders", headers={"X-STES-Terminal": token}).status_code == 200

    # 4. Smart Capture: unauthorized request rejected with 401
    assert (
        client.post("/api/v1/smart-capture/parse-text", json={"text": "peak milk"}).status_code
        == 401
    )
    assert (
        client.post(
            "/api/v1/smart-capture/parse-text",
            json={"text": "peak milk"},
            headers={"X-STES-Terminal": token},
        ).status_code
        == 200
    )

    # 5. Finance: unauthorized request rejected with 401
    assert client.get("/api/v1/finance/suppliers").status_code == 401
    assert client.get("/api/v1/finance/cashbook/summary").status_code == 401
    assert (
        client.get("/api/v1/finance/suppliers", headers={"X-STES-Terminal": token}).status_code
        == 200
    )
    assert (
        client.get(
            "/api/v1/finance/cashbook/summary", headers={"X-STES-Terminal": token}
        ).status_code
        == 200
    )


def test_client_mode_rejects_serving_business_routes(tmp_path, monkeypatch) -> None:
    """Verifies that when an instance is configured in CLIENT mode, its local business endpoints
    refuse to serve business mutations (returning 403), ensuring the terminal cannot accidentally
    act as an unmanaged authoritative server.
    """
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)

    # Configure as CLIENT pointing to a shop server
    client_res = client.put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "client",
            "server_host": "127.0.0.1",
            "server_port": 8765,
            "client_server_url": "http://192.168.1.50:8765",
            "client_pairing_token": "client-auth-token-xyz",
        },
    )
    assert client_res.status_code == 200

    # Any direct attempt to query this local client's business routes returns 403 Forbidden
    res = client.get("/api/v1/inventory/products", headers={"X-STES-Terminal": "any-token"})
    assert res.status_code == 403
    assert (
        "Client terminals do not open a local business database" in res.json()["detail"]
        or "only served in standalone or server mode" in res.json()["detail"]
    )
