import uuid

from fastapi.testclient import TestClient

from app.main import app


def test_catalog_export_and_import_json_and_csv(tmp_path, monkeypatch):
    monkeypatch.setenv("STES_DEPLOYMENT_CONFIG", str(tmp_path / "deployment.json"))
    client = TestClient(app)
    client.put(
        "/api/v1/deployment",
        json={"configured": True, "mode": "standalone", "server_host": "127.0.0.1", "server_port": 8765},
    )

    tag = uuid.uuid4().hex[:6].upper()
    sku1 = f"BEV-{tag}-1"
    sku2 = f"BEV-{tag}-2"

    cat = client.post("/api/v1/inventory/categories", json={"name": f"Beverages-{tag}"}).json()
    prod = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": sku1,
            "barcode": f"615{tag}1",
            "name": "Maltina Classic",
            "category_id": cat["id"],
            "unit_of_measure": "PCS",
            "cost_price": 400,
            "selling_price": 500,
            "initial_quantity": 48,
        },
    ).json()

    units = client.get("/api/v1/inventory/units").json()
    ctn = next(u for u in units if u["code"] == "CARTON")
    client.post(
        f"/api/v1/inventory/products/{prod['id']}/units",
        json={
            "unit_id": ctn["id"],
            "base_quantity_per_unit": 24,
            "selling_price": 11500,
            "wholesale_price": 11000,
            "is_purchase_unit": True,
            "is_sales_unit": True,
        },
    )

    # 1. Export JSON & CSV
    exp_json = client.get("/api/v1/inventory/catalog/export?format=json")
    assert exp_json.status_code == 200
    data = exp_json.json()
    exported = next(p for p in data["products"] if p["sku"] == sku1)
    assert len(exported["packaging"]) >= 2

    exp_csv = client.get("/api/v1/inventory/catalog/export?format=csv")
    assert exp_csv.status_code == 200
    assert sku1 in exp_csv.text

    # 2. Import modified SKU with +10% price adjustment -> must start at 0 stock
    cloned = dict(exported)
    cloned["sku"] = sku2
    cloned["barcode"] = f"615{tag}2"
    imp = client.post(
        "/api/v1/inventory/catalog/import",
        json={"products": [cloned], "on_duplicate": "skip", "price_adjustment_percent": 10},
    )
    assert imp.status_code == 200
    assert imp.json()["created"] == 1

    all_prods = client.get("/api/v1/inventory/products").json()
    imported = next(p for p in all_prods if p["sku"] == sku2)
    assert imported["total_quantity_on_hand"] == 0
    assert float(imported["selling_price"]) == 550.0

    # 3. CSV import with update_prices
    csv_payload = f"sku,barcode,name,category,unit_of_measure,cost_price,selling_price,wholesale_price,reorder_level,description\n{sku2},615{tag}2,Maltina Classic,Beverages-{tag},PCS,420,600,,5,\n"
    imp_csv = client.post(
        "/api/v1/inventory/catalog/import",
        json={"csv_text": csv_payload, "on_duplicate": "update_prices", "price_adjustment_percent": 0},
    )
    assert imp_csv.status_code == 200
    assert imp_csv.json()["updated"] == 1
