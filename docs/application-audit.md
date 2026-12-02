# STES 2.0 — Full Application Audit

**Audit Date:** 2026-11-28  
**Scope:** Complete repository inspection against `docs/architecture.md`, `docs/implementation-plan.md`, `docs/product-requirements.md` (status noted below), backend code, frontend code, database migrations, Tauri shell, and automated tests.

---

## 1. Documentation Alignment Check

| Document | Status in Repo | Findings |
|---|---|---|
| `docs/product-requirements.md` | **Missing** | Does not exist in `docs/`. Needs to be created or provided from the agreed STES 2.0 specification before further feature expansion. |
| `docs/architecture.md` | Present | Defines `standalone`, `server`, `client` roles; Python-owned business rules; SQLite owned by backend in `standalone`/`server`; strict no-local-fallback in `client` mode; `X-STES-Terminal` pairing auth. |
| `docs/implementation-plan.md` | Present | Lists Phases 1–7 as completed and Phase 8 (BI) as next (Phase 8 endpoints/UI were subsequently added, though with gaps documented below). |

---

## 2. Root Cause Investigation: Standalone / Server Connection Inconsistency

**Observed Symptom:**  
`GET /api/v1/health` reports `{"status":"ok", ... "database":"connected"}`, yet Products, POS, Reports, and Purchasing display:  
`"The shop server is unavailable. No local fallback was used."`

### Verified Root Causes

1. **Unconditional error masking in `apps/desktop/src/api.ts` (`businessRequest`, lines 36–43):**
   ```ts
   const response = await fetch(`${businessApiBaseUrl()}${path}`, { ...init, headers });
   if (!response.ok) throw new Error("The shop server is unavailable. No local fallback was used.");
   ```
   Every non-2xx HTTP response (`400`, `401`, `403`, `404`, `422`, `500`)—and regardless of whether the app is in `standalone`, `server`, or `client` mode—is replaced with `"The shop server is unavailable. No local fallback was used."`. Actual backend validation errors, missing tables, or auth rejections are hidden.

2. **Server-mode self-lockout (`apps/backend/data/deployment.json` + `auth.py` + `deployment.py` + `api.ts`):**
   - Inspection of `apps/backend/data/deployment.json` shows the live local backend is currently in `"mode": "server"` with `"server_pairing_token"` set.
   - `GET /api/v1/health` returns `200 OK` (`{"status":"ok","deployment_mode":"server","database":"connected"}`), while `GET /api/v1/inventory/products` returns **`401 Unauthorized`**.
   - `GET /api/v1/deployment` (`public_configuration` in `apps/backend/app/api/routes/deployment.py:23–26`) strips `server_pairing_token`, and `saveDeployment()` in `apps/desktop/src/api.ts:46` only saves `clientTerminalStorageKey` to `localStorage` when `mode === "client"`.
   - Consequently, **the shop server's own local desktop UI has no `X-STES-Terminal` token**, fails with `401 Unauthorized` on every business route, and `businessRequest()` masks the `401` as `"The shop server is unavailable. No local fallback was used."`.

3. **Stale `localStorage` routing across mode changes (`apps/desktop/src/api.ts:32–35, 46`):**
   - `businessApiBaseUrl()` reads `localStorage.getItem("stes-client-server-url")`. If `client` mode was ever saved earlier and `deployment.json` is later reset or edited externally to `standalone`, the frontend continues routing business requests to the old remote URL while `getSystemStatus()` still hits local `127.0.0.1:8765`.

4. **Dashboard silent error swallowing (`apps/desktop/src/dashboard.tsx:49–55`):**
   - `DashboardView` chains `.catch(() => [])` / `.catch(() => null)` on `getProducts()`, `getOrders()`, `getCashbookSummary()`, `getSalesSummary()`, `getInventoryValueReport()`, and `getSuppliers()`.
   - When business routes fail (e.g., `401` or `500`), the Dashboard suppresses the error and displays `₦0.00` / `0` / empty states alongside a green `ONLINE` badge, making the Dashboard appear healthy while other tabs show `"The shop server is unavailable..."`.

5. **No automatic Alembic migration on backend startup (`apps/backend/app/database/session.py:23–39`):**
   - `get_db()` opens SQLite directly without verifying or running `alembic upgrade head`. On a fresh database file, business queries fail with `500` (`no such table`), which `businessRequest()` also masks as `"The shop server is unavailable..."`.

---

## 3. Functional Audit by Module

| Module | Classification | What Works | Gaps, Missing Operations & Defects |
|---|---|---|---|
| **Tauri Shell & Sidecar** (`src-tauri/src/main.rs`) | Implemented but incomplete | Spawns Python/Uvicorn on startup; kills child on window destroy; reads `data/deployment.json` for host/port. | Hardcodes `C:\Users\user\AppData\Local\Python\pythoncore-3.15-64\python.exe`; no bundled Python runtime for clean machines; no readiness health-wait loop; no port-conflict detection; does not run Alembic migrations. |
| **Health & System Status** (`routes/health.py`, `routes/system.py`) | Implemented but incomplete | Returns mode, SQLite status & version; avoids opening SQLite in `client` mode. | `system/status` does not check schema/migration readiness; `client` mode returns `configuration_valid=True` without checking server reachability. |
| **Deployment & LAN Auth** (`routes/deployment.py`, `core/auth.py`, `deployment.tsx`) | Broken or inconsistent | `require_terminal_auth` enforces `X-STES-Terminal` in `server` mode; `get_db()` blocks `client` mode with 403; pairing verify endpoint tested. | **Local UI on a `server` node is locked out (401)**; `SettingsPage` still has disabled `"Configure in Phase 3"` button; `client_pairing_token` stored in plain `localStorage` (not secure credential storage); `test_connection` uses blocking `httpx.get`; changing host/port requires manual restart. |
| **Inventory & Catalogue** (`models/inventory.py`, `stock_engine.py`, `routes/inventory.py`, `products.tsx`) | Implemented but incomplete | `StockEngine` atomic ledger (`StockMovement` + `StockLevel`) with negative-stock guard; create product + opening stock; search; adjust stock; movement history modal. | No edit/update/deactivate product endpoint or UI; no category management UI (`getCategories` imported in `products.tsx:3` but unused); `CreateProductModal` omits `category_id`, `unit_of_measure`, `reorder_level`, `description`; `StockAdjustmentModal` omits `unit_cost` and `reference`; no warehouse UI; no pagination. |
| **Point of Sale** (`models/pos.py`, `pos_engine.py`, `routes/pos.py`, `pos.tsx`) | Implemented but incomplete | Product grid, cart, atomic `PosCheckoutEngine` checkout, stock deduction, cashbook `INFLOW`, change calculation, receipt modal. | `PaymentMethod.CREDIT` blocked by backend `ValueError` and absent in UI; `discount` has no input control in `pos.tsx` (always `0`); `Printer` icon imported in `pos.tsx:1` but no print/export receipt flow; no order history/search/refund/void UI; no held carts; no barcode Enter-to-add; `notes` not exposed in UI. |
| **Smart Capture** (`smart_capture.py`, `routes/smart_capture.py`, `pos.tsx:SmartCaptureModal`) | Implemented (text) / **UI & Backend Stub** (image) | `parse-text` parses quantity prefixes/suffixes (`RuleBasedTextParser`) and matches active products with confidence scores; inserts matched items into cart. | **`POST /smart-capture/parse-image` ignores uploaded image bytes and returns hardcoded `"2 peak milk\n1 digestive biscuit"`** (`smart_capture.py:49–52`); `SmartCaptureModal` has **no image upload/camera/drag-and-drop UI**; unmatched items cannot be manually mapped in review table; `applyToCart` loops `addToCart` one unit at a time. |
| **Purchasing, GRN & Finance** (`models/finance.py`, `purchasing_engine.py`, `routes/finance.py`, `finance.tsx`) | Implemented but incomplete | Create supplier; single-item GRN intake with moving weighted-average cost; supplier debt tracking & repayment; cashbook `INFLOW`/`OUTFLOW` ledger & summary. | No Purchase Order (PO) workflow; `ReceiveGoodsModal` only supports 1 line item per GRN (backend supports multi-line); no GRN history/list view in `finance.tsx` (`getGRNs` imported at line 3 but unused); no manual cashbook expense/inflow entry; no supplier edit/ledger view; no customer entity or customer debt repayment module. |
| **Dashboard & Reports** (`routes/reports.py`, `date_utils.py`, `dashboard.tsx`, `reports.tsx`) | Implemented but incomplete | 5 BI endpoints (`sales-summary`, `inventory-value`, `stock-movements`, `purchasing-summary`, `cashbook-summary`); 6-KPI `DashboardView`; `ReportsPage` with period pills. | `dashboard.tsx` silently catches and hides API errors; `api.ts:394` (`getStockMovementsReport`) uses `params.concat(...)` and discards the return value so `movement_type` filter never works; `ReportsPage` does not render `StockMovementsReport`; `reports.tsx` uses undefined CSS variables (`--accent`, `--surface`); `date_utils.py` mixes `date.today()` with `UTC`; **zero frontend tests** for Dashboard or Reports. |
| **Settings, Backup & Restore** (`main.tsx:SettingsPage`) | UI-only placeholder | Dark/Light/System theme toggle works and persists via Zustand. | Deployment section shows static `"Standalone (development default)"` and disabled `"Configure in Phase 3"` button; Backup section has disabled `"Backup controls coming soon"` button; no backup/restore API endpoints. |
| **Users, RBAC & Audit Log** | Not implemented | None (sidebar shows static `"Administrator / Local workspace"` button). | No `users` table, login, roles (`admin`/`cashier`), permission enforcement, or append-only `audit_log` table. |

---

## 4. UI/UX Audit

1. **Navigation & Mobile Nav Bug (`apps/desktop/src/main.tsx`, `styles.css:524`):**
   - `navigation` in `main.tsx` has **6** items (`Overview`, `Products`, `Point of sale`, `Reports`, `Finance & GRN`, `Settings`), while `.mobile-nav` in `styles.css:524` is hardcoded to `grid-template-columns: repeat(5, 1fr)`, causing layout overflow on narrow viewports.
   - `main.tsx:26` retains dead `function Dashboard()` code and unused imports (`MetricPlaceholder`, `ModuleEmpty`).

2. **Non-Functional Command Palette (`main.tsx:52`):**
   - Search `<input placeholder="Search pages or commands">` does not filter commands, and keyboard navigation (`↑ ↓` / `Enter`) described in the footer hint is not implemented.

3. **Broken / Inconsistent CSS Tokens:**
   - `reports.tsx` uses `var(--accent)` and `var(--surface)`, neither of which is defined in `styles.css`.
   - `products.tsx`, `pos.tsx`, `finance.tsx`, `dashboard.tsx`, and `reports.tsx` mix hardcoded hex colors (`#ef4444`, `#22c55e`, `#38bdf8`, `rgba(0,0,0,0.05)`) with theme variables (`var(--danger)`, `var(--border)`), reducing light-theme contrast.

4. **Responsive & Layout Issues:**
   - Multi-column inline grids in `dashboard.tsx`, `reports.tsx`, and `pos.tsx` (e.g., `gridTemplateColumns: "1.4fr 0.9fr"`, `"1fr 1fr"`) lack responsive media queries and squish on tablet/mobile widths.

5. **Dialog Accessibility & Usability:**
   - Modals (`CreateProductModal`, `StockAdjustmentModal`, `MovementHistoryModal`, `ReceiptModal`, `SmartCaptureModal`, `AddSupplierModal`, `ReceiveGoodsModal`, `PaySupplierModal`) lack `role="dialog"`, `aria-modal="true"`, Escape-key handling, and backdrop click-to-close.

6. **Terminology & Hardcoded Copy:**
   - `dashboard.tsx:91` hardcodes `"Good day, Alhaji 👋"`.
   - `SettingsPage` still references `"Configure in Phase 3"` despite Phase 3 being implemented.

---

## 5. End-to-End Workflow Audit

| Workflow | Current Status | Blocking / Missing Steps |
|---|---|---|
| First launch & setup | Partial | Wizard works for `standalone`/`client`, but `server` mode locks out its own local UI afterward. |
| Standalone startup | **At risk** | Works if `deployment.json` is `standalone` and DB is migrated; fails with misleading `"shop server is unavailable"` if any HTTP error occurs or DB lacks tables. |
| Server startup | **Broken for local UI** | Server requires `X-STES-Terminal`, which local UI does not have. |
| Client connection | Partial | `test-connection` and `X-STES-Terminal` header work, but token is stored in plain `localStorage` and stale URLs can persist. |
| Product creation & opening stock | Partial | Works via modal, but missing category, unit of measure, reorder level, and edit/deactivate flows. |
| Product search | Working | Search by name, SKU, or barcode works; no category filter in UI. |
| POS cart, checkout, payment, receipt | Partial | Cash/Card/Transfer work; no discount input, no credit sales, no receipt print, no order lookup/refund UI. |
| Smart Capture | **Incomplete** | Text parsing works; **image capture/OCR is a hardcoded stub** with no file/camera UI. |
| Purchase order | **Not implemented** | Only direct GRN intake exists; no PO creation/approval/receiving flow. |
| Goods receiving (GRN) | Partial | Single-line GRN works; multi-line UI and GRN history view are missing. |
| Customer debt repayment | **Not implemented** | Backend `CREDIT` payment explicitly raises `ValueError`; no Customer model or repayment workflow. |
| Stock adjustment | Partial | Quantity adjustment works; cannot specify `unit_cost` or `reference` in UI. |
| Reports | Partial | Backend aggregations work; `StockMovementsReport` not rendered in UI, `movement_type` query param bug in `api.ts`, undefined CSS variables. |
| Backup & restore | **Not implemented** | UI button disabled; no backend endpoints. |

---

## 6. Architectural Risks & Missing Tests

### Architectural Risks
- **SQLite concurrency & migration drift:** No startup Alembic migration check; concurrent LAN terminals writing to SQLite without WAL mode / busy timeout risk `database is locked` errors.
- **Plaintext credential storage:** `client_pairing_token` is stored in WebView `localStorage`.
- **Shared mutable SQLite in tests:** Backend tests share `apps/backend/data/stes.db` rather than isolated per-test databases, risking side effects on live dev data.

### Missing Automated Tests
- **Backend:**
  - No test verifying that a `server`-mode node's own local UI can access business endpoints (or how local server auth works).
  - No test for `POST /smart-capture/parse-image` rejecting stub behavior or exercising a real OCR adapter.
  - No tests for product edit/deactivate, multi-line GRN UI payloads, or cashbook manual expenses.
  - No startup migration test on an empty SQLite DB.
- **Frontend (`vitest`):**
  - Only `health.test.ts` (2 tests) and `app.test.ts` (4 tests) exist.
  - **Zero component/integration tests** for `DashboardView`, `ReportsPage`, `ProductsPage`, `PosPage`, `FinancePage`, `DeploymentWizard`, or `SettingsPage` (loading, error, empty, and form submission states).
  - `app.test.ts:51–56` asserts the buggy behavior that `502` throws `"The shop server is unavailable. No local fallback was used."` without testing HTTP `400`/`401`/`500` error detail propagation.

---

## 7. Resolution Status of Critical P0 / P1 Findings

| Defect / Requirement | Status | Verification & Fix Implemented |
|---|---|---|
| **Root Cause of "Shop server unavailable" error** | **RESOLVED** | `businessRequest()` in `api.ts` now preserves HTTP status codes (`400`, `401`, `403`, `422`, `500`) and surfaces the backend's explicit `detail` message. Only true network reachability failures or HTTP 502/503 in client mode display "The shop server is unavailable. No local fallback was used." Tested across error codes in `app.test.ts`. |
| **Server Mode Local UI Lockout** | **RESOLVED** | Added `/api/v1/deployment/local-token` endpoint for loopback (`127.0.0.1` / `::1`) clients. Frontend reconciles routing state on startup and retrieves the local pairing token if running in server mode so local desktop operations are never locked out. |
| **Startup Migrations & SQLite WAL Configuration** | **RESOLVED** | FastAPI lifespan automatically invokes `alembic upgrade head` before serving requests. SQLAlchemy engine enables SQLite WAL mode, foreign keys (`PRAGMA foreign_keys=ON`), and `PRAGMA busy_timeout=5000`. |
| **Dashboard Error Swallowing** | **RESOLVED** | Removed silent `.catch(() => [])` swallows. Dashboard surfaces real backend errors via `<ErrorState>` with a retry mechanism. |
| **Reports Stock Movements Query Filter** | **RESOLVED** | `getStockMovementsReport()` fixed to serialize `movement_type` correctly. Stock movements table with type filtering added to `ReportsPage`. Tested in `reports.test.tsx`. |
| **CSS Variables & Mobile Navigation** | **RESOLVED** | Defined `--accent` and `--surface` aliases in `styles.css`. Updated `.mobile-nav` grid from 5 to 6 items. |
| **Product Management Enhancements** | **RESOLVED** | Added `PUT /inventory/products/{id}`, `PATCH /inventory/products/{id}/status`, category selector and creation modal, and editable fields (`category_id`, `unit_of_measure`, `reorder_level`, `description`). Backend tests in `test_inventory.py`. |
| **POS Functional Enhancements** | **RESOLVED** | Added Order History tab, discount amount input, customer notes, receipt print button (`window.print()`). |
| **Purchasing & Cashbook Completion** | **RESOLVED** | Upgraded GRN intake to multi-line items table with dynamic add/remove rows. Added GRN history tab. Added manual Cashbook entry modal (`POST /finance/cashbook`) tested in `test_finance.py`. |
| **Smart Capture Integrity** | **RESOLVED** | Removed hardcoded dummy text stub. Empty/unconfigured OCR now explicitly returns HTTP 503 instructing the user to paste/enter text manually. Added file picker in UI for image capture notes. Tested in `test_smart_capture.py`. |

