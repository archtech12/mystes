# STES 2.0 — Unit of Measurement (UOM) System Specification

## 1. Core Principles
- Every product has an immutable **base stock unit** (`base_unit_id`, factor `1`) used internally for all stock balances, reorder alerts, valuation, and ledger movements.
- Every product can configure permitted **purchase units** and **selling units** via `product_units`, including independent retail (`selling_price`), wholesale (`wholesale_price`), and purchase (`purchase_price`) prices, optional packaging barcodes, and fractional-quantity policy.
- Each product specifies a **default selling unit** (`is_default_sale`) and **default purchase unit** (`is_default_purchase`). Adding an item to POS automatically selects its default selling unit and price without forcing extra clicks.
- All conversions are validated centrally by `UnitConversionService` in `apps/backend/app/services/unit_conversion.py`.

## 2. Dimension Compatibility Rules
- Compatible measurement dimensions: `COUNT ↔ COUNT`, `MASS ↔ MASS`, `VOLUME ↔ VOLUME`, `LENGTH ↔ LENGTH`.
- Packaging containers (`COUNT` such as Bag, Carton, Pack, Roll, Tray) may package measured base goods (`MASS`, `VOLUME`, `LENGTH`), e.g., `1 Bag = 50 KG` or `1 Roll = 100 M`.
- Incompatible physical conversions (`KG ↔ L`, `M ↔ KG`, `KG ↔ PCS`) are rejected with `UnitConversionError` / HTTP `400`.

## 3. Historical Immutability
- `order_items`, `grn_items`, and `stock_movements` store immutable snapshots: `product_unit_id`, `transaction_unit_code`, `transaction_quantity`, `conversion_factor`, and `base_quantity`.
- Editing a product unit's conversion factor or price affects **future** transactions only.
- Global units cannot be deleted; they are safely deactivated (`PATCH /api/v1/inventory/units/{id}/status`) so historical records remain valid.
