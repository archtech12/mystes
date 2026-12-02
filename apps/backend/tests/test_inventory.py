import uuid

from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.core.config import get_settings
from app.database.session import Base
from app.main import app


def setup_module() -> None:
    engine = create_engine(get_settings().database_url)
    Base.metadata.create_all(bind=engine)


def test_create_product_and_initial_stock(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)

    # In standalone mode
    client.put(
        "/api/v1/deployment",
        json={
            "configured": True,
            "mode": "standalone",
            "server_host": "127.0.0.1",
            "server_port": 8765,
        },
    )

    import uuid

    uid = uuid.uuid4().hex[:6]
    prod_res = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"MILK-{uid}",
            "name": "Peak Milk 400g Tin",
            "cost_price": "1200.00",
            "selling_price": "1500.00",
            "initial_quantity": 25,
        },
    )
    assert prod_res.status_code == 200
    prod_data = prod_res.json()
    assert prod_data["sku"] == f"MILK-{uid}"
    assert prod_data["total_quantity_on_hand"] == 25

    # Retrieve products list
    list_res = client.get(f"/api/v1/inventory/products?search=MILK-{uid}")
    assert list_res.status_code == 200
    assert len(list_res.json()) >= 1
    assert list_res.json()[0]["total_quantity_on_hand"] == 25


def test_stock_movement_ledger_and_negative_protection(tmp_path, monkeypatch) -> None:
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

    import uuid

    uid = uuid.uuid4().hex[:6]
    prod_res = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"SOAP-{uid}",
            "name": "Detergent 1kg",
            "cost_price": "500.00",
            "selling_price": "750.00",
            "initial_quantity": 10,
        },
    )
    assert prod_res.status_code == 200
    prod = prod_res.json()

    # Subtract 4
    move_res = client.post(
        "/api/v1/inventory/movements",
        json={
            "product_id": prod["id"],
            "movement_type": "SALE",
            "quantity_delta": -4,
            "reference": "TEST-SALE-001",
        },
    )
    assert move_res.status_code == 200
    move_data = move_res.json()
    assert move_data["quantity_before"] == 10
    assert move_data["quantity_after"] == 6

    # Attempt to overdraw stock by 10 (when only 6 left)
    overdraw_res = client.post(
        "/api/v1/inventory/movements",
        json={
            "product_id": prod["id"],
            "movement_type": "SALE",
            "quantity_delta": -10,
        },
    )
    assert overdraw_res.status_code == 400
    assert "Insufficient stock" in overdraw_res.json()["detail"]

    # History ledger shows the movements
    ledger_res = client.get(f"/api/v1/inventory/movements?product_id={prod['id']}")
    assert ledger_res.status_code == 200
    assert len(ledger_res.json()) == 2  # INITIAL + SALE


def test_update_product_and_status_toggle(tmp_path, monkeypatch) -> None:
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
    uid = uuid.uuid4().hex[:6]
    prod = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"UPD-{uid}",
            "name": "Original Name",
            "cost_price": "100.00",
            "selling_price": "150.00",
            "initial_quantity": 5,
        },
    ).json()

    upd_res = client.put(
        f"/api/v1/inventory/products/{prod['id']}",
        json={"name": "Updated Name", "selling_price": "175.00"},
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["name"] == "Updated Name"
    assert float(upd_res.json()["selling_price"]) == 175.0

    status_res = client.patch(
        f"/api/v1/inventory/products/{prod['id']}/status",
        json={"is_active": False},
    )
    assert status_res.status_code == 200
    assert status_res.json()["is_active"] is False
