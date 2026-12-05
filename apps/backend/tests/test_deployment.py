from fastapi.testclient import TestClient

from app.core.deployment import load_deployment
from app.main import app


def test_pair_landing_is_reachable_without_a_token() -> None:
    response = TestClient(app).get("/stes-pair")
    assert response.status_code == 200
    assert "This shop PC is reachable." in response.text


def test_deployment_settings_reject_lan_clients() -> None:
    lan_client = TestClient(app, client=("192.168.1.50", 50000))

    assert lan_client.get("/api/v1/deployment").status_code == 403
    assert lan_client.get("/api/v1/deployment/server-addresses").status_code == 403
    assert (
        lan_client.put(
            "/api/v1/deployment",
            json={
                "configured": True,
                "mode": "standalone",
                "server_host": "127.0.0.1",
                "server_port": 8765,
            },
        ).status_code
        == 403
    )
    assert (
        lan_client.post(
            "/api/v1/deployment/test-connection",
            json={
                "configured": True,
                "mode": "client",
                "server_host": "127.0.0.1",
                "server_port": 8765,
                "client_server_url": "http://192.168.1.20:8765",
            },
        ).status_code
        == 403
    )


def test_licensing_settings_reject_lan_clients() -> None:
    lan_client = TestClient(app, client=("192.168.1.50", 50000))
    assert lan_client.get("/api/v1/licensing/status").status_code == 403


def test_client_requires_server_address() -> None:
    response = TestClient(app).put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "client",
            "server_host": "127.0.0.1",
            "server_port": 8765,
            "client_server_url": None,
        },
    )
    assert response.status_code == 422


def test_invalid_server_port_is_rejected() -> None:
    response = TestClient(app).put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "server",
            "server_host": "192.168.1.9",
            "server_port": 80,
            "client_server_url": None,
        },
    )
    assert response.status_code == 422


def test_public_server_interface_is_rejected() -> None:
    response = TestClient(app).put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "server",
            "server_host": "8.8.8.8",
            "server_port": 8765,
            "client_server_url": None,
        },
    )
    assert response.status_code == 422


def test_server_generates_a_terminal_pairing_token(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    response = TestClient(app).put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "server",
            "server_host": "192.168.1.9",
            "server_port": 8765,
            "client_server_url": None,
        },
    )
    assert response.status_code == 200
    assert response.json()["server_pairing_token"] is None
    token = load_deployment().server_pairing_token
    assert token
    lan_client = TestClient(app, client=("192.168.1.50", 50000))
    assert (
        lan_client.get("/api/v1/deployment/terminal/verify", headers={"X-STES-Terminal": token}).status_code
        == 200
    )
    assert lan_client.get("/api/v1/deployment/terminal/verify").status_code == 401


def test_client_mode_does_not_open_a_local_database(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    response = TestClient(app).put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "client",
            "server_host": "127.0.0.1",
            "server_port": 8765,
            "client_server_url": "http://192.168.1.20:8765",
        },
    )
    assert response.status_code == 200
    status = TestClient(app).get("/api/v1/system/status")
    assert status.status_code == 200
    assert status.json()["database"] == "not-opened-on-client"


def test_require_terminal_auth_standalone(tmp_path, monkeypatch) -> None:
    from app.core.auth import require_terminal_auth

    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    TestClient(app).put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "standalone",
            "server_host": "127.0.0.1",
            "server_port": 8765,
        },
    )
    assert require_terminal_auth(None) == "standalone"


def test_require_terminal_auth_server(tmp_path, monkeypatch) -> None:
    import pytest
    from fastapi import HTTPException

    from app.core.auth import require_terminal_auth

    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    TestClient(app).put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "server",
            "server_host": "192.168.1.9",
            "server_port": 8765,
        },
    )
    token = load_deployment().server_pairing_token
    assert token

    assert require_terminal_auth(token) == "terminal-authorized"
    with pytest.raises(HTTPException) as exc_info:
        require_terminal_auth("wrong-token")
    assert exc_info.value.status_code == 401


def test_test_connection_verifies_terminal_token(monkeypatch) -> None:
    import httpx

    client = TestClient(app)

    def mock_get(url: str, *args, **kwargs):
        req = httpx.Request("GET", url)
        if url.endswith("/health"):
            return httpx.Response(200, json={"status": "ok"}, request=req)
        if url.endswith("/terminal/verify"):
            headers = kwargs.get("headers", {})
            if headers.get("X-STES-Terminal") == "valid-token":
                return httpx.Response(200, json={"status": "authorised"}, request=req)
            return httpx.Response(401, json={"detail": "Unauthorized"}, request=req)
        return httpx.Response(404, request=req)

    monkeypatch.setattr(httpx, "get", mock_get)

    res_valid = client.post(
        "/api/v1/deployment/test-connection",
        json={
            "configured": True,
            "mode": "client",
            "server_host": "127.0.0.1",
            "server_port": 8765,
            "client_server_url": "http://192.168.1.50:8765",
            "client_pairing_token": "valid-token",
        },
    )
    assert res_valid.status_code == 200
    assert res_valid.json()["status"] == "connected"
    assert "authorised" in res_valid.json()["detail"]

    res_invalid = client.post(
        "/api/v1/deployment/test-connection",
        json={
            "configured": True,
            "mode": "client",
            "server_host": "127.0.0.1",
            "server_port": 8765,
            "client_server_url": "http://192.168.1.50:8765",
            "client_pairing_token": "wrong-token",
        },
    )
    assert res_invalid.status_code == 200
    assert res_invalid.json()["status"] == "disconnected"
    assert "invalid" in res_invalid.json()["detail"]
