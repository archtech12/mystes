from fastapi.testclient import TestClient

from app.main import app


def test_health_reports_local_backend_ready() -> None:
    response = TestClient(app).get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["database"] == "connected"


def test_system_status_uses_real_database_information() -> None:
    response = TestClient(app).get("/api/v1/system/status")
    payload = response.json()
    assert response.status_code == 200
    assert payload["database"] == "connected"
    assert payload["database_engine"] == "SQLite"
    assert payload["database_version"]
