# STES 2.0 — UOM Implementation Audit

**Date:** 2026-12-01  
**Status:** Implemented & Verified

## Implemented and Verified
- **Database & Migration (`20261201_0010`):**
  - Seeded standard retail/wholesale units (`Quality`, `Roll`, `Tray`, `Sachet`, `Bale`, `Set`) alongside existing 15 standard units.
  - Added `wholesale_price` and `allows_fractional` override to `product_units`.
  - Upgraded `stock_levels.quantity_on_hand`, `stock_movements` deltas, `order_items.quantity`, `grn_items.quantity_received`, and `products.reorder_level` to `Numeric(18, 6)` for exact decimal precision.
- **Unified Backend Service (`UnitConversionService`):**
  - Enforces positive conversion factors, dimension compatibility, active status, purchase/sales permissions, fractional policies, retail/wholesale price resolution, default unit fallback, and friendly packaging breakdown formatting.
- **POS, Purchasing, Returns, Adjustments & Smart Capture:**
  - `PosCheckoutEngine` validates aggregate base stock across multiple cart lines, applies default selling units when omitted, and supports `POST /api/v1/pos/orders/{receipt_number}/return` in any permitted unit.
  - `PurchasingEngine`, `/inventory/movements`, and `SmartCaptureEngine` route through the same conversion rules and preserve immutable transaction snapshots.
- **Frontend UI:**
  - `UnitModal` supports creating (with dimension & decimal policy), editing, and safely deactivating units.
  - `ProductDrawer` supports full inline editing of packaging units, factors, retail/wholesale/purchase prices, packaging barcodes, and default POS/GRN flags.
  - `PosPage` auto-selects default selling units, supports Retail/Wholesale tier switching, refuses silent rounding on incompatible unit switches, supports fractional input where permitted, and provides `SalesReturnModal`.
  - `ReceiveGoodsModal`, `StockAdjustModal`, `MovementHistoryModal`, `ProductsPage`, `FinancePage`, and `MovementsReportView` display and transact with full UOM snapshots.

## Remaining Limitations / Future Work
- Multi-warehouse inter-store transfers UI is not exposed in the desktop shell yet (backend `TRANSFER` movement type is supported).
- Visual E2E browser/Tauri click-through QA for the updated UOM modals has not been automated in Playwright; unit logic and API workflows are covered by Vitest and pytest.
