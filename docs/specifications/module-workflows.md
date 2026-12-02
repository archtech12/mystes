# STES 2.0 — Module Workflows

**Status:** Specification Baseline aligned with `docs/architecture.md`, `docs/implementation-plan.md`, and `docs/application-audit.md`.

---

## 1. First Launch & Deployment Setup Workflow
1. Desktop shell starts (`main.rs`), launches FastAPI sidecar (`127.0.0.1:8765`), and waits for `GET /api/v1/health`.
2. `DeploymentGate` calls `GET /api/v1/deployment`.
3. If `configured === false`, `DeploymentWizard` opens:
   - **Standalone:** Saves `mode: "standalone"`, runs/verifies Alembic migrations, opens Dashboard.
   - **Server:** Admin selects private LAN IP + port, backend generates `server_pairing_token`, local UI retains/receives local authorization, and remote terminals use the pairing token.
   - **Client:** Operator enters `client_server_url` + `client_pairing_token`, clicks **Test Connection** (`POST /deployment/test-connection` verifies `/health` + `/terminal/verify`), and saves. Local `get_db()` remains strictly disabled (`403`).
4. On every app startup, frontend reconciles local client routing state with `GET /api/v1/deployment` so `standalone`/`server` modes never route to a stale `client_server_url`.

## 2. Product Creation & Catalogue Management Workflow
1. User opens **Products** → clicks **Add Product**.
2. Enters SKU, optional barcode, name, category, unit, cost price, selling price, reorder level, and optional opening stock (`initial_quantity`).
3. Backend validates unique SKU and barcode, creates `Product`, and if `initial_quantity > 0`, calls `StockEngine.record_movement(INITIAL)` in the default/selected warehouse.
4. Existing products can be edited (`PUT /inventory/products/{id}`) or deactivated (`PATCH /inventory/products/{id}/status`) without deleting historical order/movement references.

## 3. Stock Adjustment & Stocktaking Workflow
1. User clicks **Adjust** on a product row.
2. Selects `ADJUSTMENT`, `RECEIPT`, or `RETURN`, enters signed `quantity_delta`, optional `reference`, and `notes`.
3. Backend calls `StockEngine.record_movement()`, enforcing `quantity_after >= 0` (`InsufficientStockError` → HTTP 400).
4. Both `StockLevel` and immutable `StockMovement` are committed atomically.

## 4. Point of Sale (POS) Checkout & Return Workflow
1. Cashier searches by name, SKU, or scans barcode (Enter adds exact match).
2. Items are added to the unified POS cart (either manually or via **Smart Capture**).
3. Cashier may adjust quantities (bounded by `total_quantity_on_hand`), apply a discount (`0 <= discount <= subtotal`), select a customer (required for `CREDIT`), and choose `CASH`, `CARD`, `TRANSFER`, or `CREDIT`.
4. `POST /api/v1/pos/checkout` runs `PosCheckoutEngine.checkout()` in a single DB transaction:
   - Re-validates product active status and stock availability
   - Deducts stock via `StockEngine(SALE, allow_negative=False)`
   - Creates `Order` + `OrderItem` snapshot (`unit_cost`, `unit_price`, `line_total`)
   - For `CASH`/`CARD`/`TRANSFER`: records `CashbookEntry(INFLOW, category="SALE")`
   - For `CREDIT`: checks `customer.credit_limit` and increments `customer.outstanding_balance`
5. Receipt modal displays itemized receipt with **Print Receipt** and **Done** actions.
6. **Returns / Refunds (Planned P1):** Looking up a completed order allows full/partial return, restoring stock via `StockEngine(RETURN)` and recording a `CashbookEntry(OUTFLOW)` (or credit reduction).

## 5. Smart Capture Workflow
*(Full technical details in `docs/specifications/smart-capture-ai-specification.md`.)*
1. Customer hands over a handwritten order note (or sends a photo/text).
2. Cashier opens **Smart Capture** inside POS → uploads/captures an image or pastes/types text.
3. Backend extracts lines (`parse-image` or `parse-text`) and matches against active `Product` records without inventing products, prices, or stock.
4. Review table displays each line with quantity, matched product, and confidence score; Cashier corrects any uncertain/unmatched lines via product selector.
5. Cashier clicks **Apply to Cart** → items enter the normal POS cart → Cashier completes standard checkout.

## 6. Purchasing, GRN & Supplier Payment Workflow
1. **Optional Purchase Order (Planned P1):** Create `PurchaseOrder` (`DRAFT` → `ISSUED`) with supplier and expected items (no stock change yet).
2. **Goods Received Note (GRN):** Open **Finance & GRN → Receive Goods**, select supplier (and optional PO), add one or more line items (`product_id`, `quantity_received`, `unit_cost`), and enter `amount_paid`.
3. `PurchasingEngine.receive_goods()` atomically:
   - Blends `Product.cost_price` using moving weighted-average cost
   - Credits stock via `StockEngine(RECEIPT)`
   - Creates `GoodsReceivedNote` + `GRNItem`s
   - Adds `total_cost - amount_paid` to `Supplier.outstanding_balance`
   - Records `CashbookEntry(OUTFLOW, category="SUPPLIER_PAYMENT")` if `amount_paid > 0`
4. **Supplier Debt Repayment:** Clicking **Pay Supplier** posts `POST /finance/supplier-payments`, reducing `Supplier.outstanding_balance` and recording `CashbookEntry(OUTFLOW, category="SUPPLIER_DEBT_REDUCTION")`.

## 7. Cashbook & Expenses Workflow
1. Sales (`INFLOW`), GRN intake payments (`OUTFLOW`), supplier repayments (`OUTFLOW`), and customer debt repayments (`INFLOW`) append immutable `CashbookEntry` rows automatically.
2. **Manual Expenses / Inflows (Planned P1):** Finance user records shop expenses (rent, utilities, transport) via `POST /finance/cashbook`.

## 8. Reports & Business Intelligence Workflow
1. User opens **Reports** and chooses a period (`today`, `yesterday`, `week`, `month`, `custom`).
2. Frontend queries `/reports/sales-summary`, `/reports/inventory-value`, `/reports/purchasing-summary`, `/reports/cashbook-summary`, and `/reports/stock-movements`.
3. Every section displays real aggregated figures or an explicit empty state when no records exist in the selected range.

## 9. Backup & Restore Workflow (Planned P1)
1. **Backup:** Admin clicks **Download Backup** in Settings → backend creates a consistent SQLite snapshot using SQLite backup API and streams the `.db` file.
2. **Restore:** Admin selects a `.db` file and confirms replacement → backend validates SQLite header + `PRAGMA integrity_check`, atomically swaps the DB file, runs `alembic upgrade head`, and refreshes workspace state.
