# STES 2.0 — Acceptance Criteria

**Status:** Release & Testing Gates for STES 2.0 Modules.

---

## 1. Deployment & Connectivity Gates (P0)
- **Standalone Mode:** On startup with `mode: "standalone"`, all business routes (`/inventory`, `/pos`, `/finance`, `/reports`, `/smart-capture`) use the local backend and local SQLite DB without requiring `X-STES-Terminal`. Any `400`/`422`/`500` error displays the actual backend `detail`.
- **Server Mode:** Local desktop UI operates business routes without `401` lockout; remote LAN terminals without a valid `X-STES-Terminal` token are rejected with `401 Unauthorized`.
- **Client Mode:** Local `get_db()` returns `403` on business routes; if the shop server is unreachable or returns `502`/`503`, `businessRequest()` fails with `"The shop server is unavailable. No local fallback was used."` and never reads/writes local SQLite.
- **Migrations:** Starting the backend against an empty data directory creates SQLite and applies all Alembic migrations automatically.

## 2. Inventory & Catalogue Gates (P1)
- Duplicate SKU or barcode is rejected (`400`).
- Product edit updates metadata without breaking historical `OrderItem` or `StockMovement` snapshots.
- Deactivated products (`is_active=false`) are rejected by `PosCheckoutEngine` (`400`) and excluded from Smart Capture.
- `StockEngine` rejects any movement or sale that would make `quantity_on_hand < 0`.

## 3. POS & Smart Capture Gates (P1)
- Checkout atomically deducts stock, creates `Order` + `OrderItem`s, computes `change_given`, and records `CashbookEntry(INFLOW)`.
- `discount > subtotal` or `amount_paid < total_amount` (non-credit) is rejected (`400`).
- Order return/refund restores stock via `StockEngine(RETURN)` and reverses cashbook/credit balance.
- `POST /smart-capture/parse-image` never returns hardcoded sample items; unconfigured OCR returns explicit error while manual `parse-text` remains functional offline.

## 4. Purchasing, Finance & Customer Debt Gates (P1)
- Multi-line GRN atomically updates `StockLevel`, appends `StockMovement(RECEIPT)`, blends `Product.cost_price` via moving weighted-average cost, updates `Supplier.outstanding_balance`, and records `CashbookEntry(OUTFLOW)` for `amount_paid > 0`.
- `amount_paid > total_cost` on GRN and `amount > outstanding_balance` on supplier/customer payment are rejected (`400`).
- `CREDIT` POS sale requires a registered customer, checks `credit_limit`, and increments `customer.outstanding_balance`.

## 5. Reports, Backup & UX Gates (P1–P2)
- All 5 report endpoints filter accurately by `today`, `yesterday`, `week`, `month`, and `custom` date ranges and return zeroed empty structures when no records exist.
- Backup downloads a valid SQLite snapshot; restore validates integrity before replacing the active database.
- Every page has passing automated tests covering loading, error, empty, and primary mutation states.
- Production build (`tsc -b && vite build`), `ruff format`, `ruff check`, `pytest`, `vitest`, and `tauri:build` all pass with zero errors.
