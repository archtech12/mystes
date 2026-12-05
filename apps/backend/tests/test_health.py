from fastapi.testclient import TestClient

from app.main import app


def test_health_reports_local_backend_ready() -> None:
    response = TestClient(app).get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["database"] == "connected"


def test_cors_allows_only_the_desktop_shell() -> None:
    client = TestClient(app)

    allowed = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://tauri.localhost",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-origin"] == "http://tauri.localhost"

    blocked = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://evil.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert blocked.status_code == 400


def test_system_status_uses_real_database_information() -> None:
    response = TestClient(app).get("/api/v1/system/status")
    payload = response.json()
    assert response.status_code == 200
    assert payload["database"] == "connected"
    assert payload["database_engine"] == "SQLite"
    assert payload["database_version"]
