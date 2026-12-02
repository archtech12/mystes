from decimal import Decimal
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.database.session import get_db
from app.main import app
from app.models.inventory import ProductUnit, Unit
from app.services.unit_conversion import UnitConversionError, UnitConversionService


def test_carton_normalizes_to_product_base_quantity(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)
    client.put("/api/v1/deployment", json={"configured": True, "mode": "standalone", "server_host": "127.0.0.1", "server_port": 8765})
    product = client.post("/api/v1/inventory/products", json={"sku": f"UOM-{uuid.uuid4().hex[:6]}", "name": "Drink", "cost_price": "100", "selling_price": "200"}).json()
    carton = next(u for u in client.get("/api/v1/inventory/units").json() if u["code"] == "CARTON")
    packaging = client.post(f"/api/v1/inventory/products/{product['id']}/units", json={"unit_id": carton["id"], "base_quantity_per_unit": "24"}).json()
    db = next(get_db())
    assert UnitConversionService(db).base_quantity(product["id"], packaging["id"], Decimal("5")) == Decimal("120")
    with pytest.raises(UnitConversionError, match="does not allow fractional"):
        UnitConversionService(db).base_quantity(product["id"], packaging["id"], Decimal("0.5"))
