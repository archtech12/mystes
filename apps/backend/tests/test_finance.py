import uuid

from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.core.config import get_settings
from app.database.session import Base
from app.main import app


def setup_module() -> None:
    engine = create_engine(get_settings().database_url)
    Base.metadata.create_all(bind=engine)


def test_supplier_grn_intake_and_payment_flow(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)

    # Standalone mode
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
    # 1. Create a product with 0 stock
    prod = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"CEMENT-{uid}",
            "name": "Dangote Cement 50kg",
            "cost_price": "5000.00",
            "selling_price": "6000.00",
            "initial_quantity": 0,
        },
    ).json()

    # 2. Create supplier
    sup_res = client.post(
        "/api/v1/finance/suppliers",
        json={"name": f"Dangote Depot {uid}", "phone": "08012345678"},
    )
    assert sup_res.status_code == 200
    sup = sup_res.json()
    assert float(sup["outstanding_balance"]) == 0.0

    # 3. Receive 10 bags via GRN @ 5200 each (Total: 52000, Paid: 20000, Debt: 32000)
    grn_res = client.post(
        "/api/v1/finance/grn",
        json={
            "supplier_id": sup["id"],
            "invoice_number": f"INV-{uid}",
            "items": [{"product_id": prod["id"], "quantity_received": 10, "unit_cost": "5200.00"}],
            "amount_paid": "20000.00",
        },
    )
    assert grn_res.status_code == 200
    grn = grn_res.json()
    assert float(grn["total_cost"]) == 52000.0
    assert float(grn["balance_due"]) == 32000.0

    # Verify inventory is now 10
    check_prod = client.get(f"/api/v1/inventory/products?search=CEMENT-{uid}").json()
    assert check_prod[0]["total_quantity_on_hand"] == 10
    assert float(check_prod[0]["cost_price"]) == 5200.0

    # 4. Check supplier debt is 32000
    sup_check = client.get("/api/v1/finance/suppliers").json()
    current_sup = next(s for s in sup_check if s["id"] == sup["id"])
    assert float(current_sup["outstanding_balance"]) == 32000.0

    # 5. Pay off 12000 of the debt
    pay_res = client.post(
        "/api/v1/finance/supplier-payments",
        json={"supplier_id": sup["id"], "amount": "12000.00", "payment_method": "TRANSFER"},
    )
    assert pay_res.status_code == 200

    # Verify debt reduced to 20000
    sup_after = client.get("/api/v1/finance/suppliers").json()
    final_sup = next(s for s in sup_after if s["id"] == sup["id"])
    assert float(final_sup["outstanding_balance"]) == 20000.0

    # 6. Verify cashbook summary recorded outflows
    cb_sum = client.get("/api/v1/finance/cashbook/summary").json()
    assert float(cb_sum["total_outflow"]) >= 32000.0  # 20000 initial + 12000 repayment


def test_grn_rejects_overpayment(tmp_path, monkeypatch) -> None:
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
    product = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"OVERPAY-{uid}",
            "name": "Overpay test",
            "cost_price": "10.00",
            "selling_price": "20.00",
        },
    ).json()
    supplier = client.post("/api/v1/finance/suppliers", json={"name": f"Supplier {uid}"}).json()
    response = client.post(
        "/api/v1/finance/grn",
        json={
            "supplier_id": supplier["id"],
            "items": [{"product_id": product["id"], "quantity_received": 1, "unit_cost": "10.00"}],
            "amount_paid": "11.00",
        },
    )
    assert response.status_code == 400
    assert "cannot exceed" in response.json()["detail"]


def test_grn_uses_moving_weighted_average_cost(tmp_path, monkeypatch) -> None:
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
    product = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": f"WAC-{uid}",
            "name": "Weighted cost item",
            "cost_price": "10.00",
            "selling_price": "20.00",
            "initial_quantity": 10,
        },
    ).json()
    supplier = client.post(
        "/api/v1/finance/suppliers", json={"name": f"Weighted supplier {uid}"}
    ).json()
    response = client.post(
        "/api/v1/finance/grn",
        json={
            "supplier_id": supplier["id"],
            "items": [{"product_id": product["id"], "quantity_received": 10, "unit_cost": "20.00"}],
        },
    )
    assert response.status_code == 200
    updated = client.get(f"/api/v1/inventory/products?search=WAC-{uid}").json()[0]
    assert float(updated["cost_price"]) == 15.0


def test_manual_cashbook_entry_persists(tmp_path, monkeypatch) -> None:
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
    res = client.post(
        "/api/v1/finance/cashbook",
        json={
            "entry_type": "OUTFLOW",
            "category": "EXPENSE",
            "amount": "2500.00",
            "payment_method": "CASH",
            "reference": f"EXP-{uid}",
            "description": "Generator fuel",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["entry_type"] == "OUTFLOW"
    assert float(body["amount"]) == 2500.0
    assert body["reference"] == f"EXP-{uid}"
