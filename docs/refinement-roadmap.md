# STES 2.0 — Prioritized Refinement Roadmap

This roadmap organizes all gaps, defects, and missing features identified in `docs/application-audit.md` into independently testable tasks.

**Priority Levels:**
- **P0:** Data integrity, application startup, deployment errors, transaction correctness, security
- **P1:** Core product functionality required to operate a shop
- **P2:** UX refinement, performance, productivity improvements
- **P3:** Optional advanced features and future enhancements

---

## P0 — Critical Startup, Deployment, Data Integrity & Security

### `REQ-P0-01` — Fix `businessRequest()` Error Handling & Client/Standalone Routing Consistency
- **Description:** Refactor `businessRequest()` in `apps/desktop/src/api.ts` so HTTP errors (`400`, `401`, `403`, `404`, `422`, `500`) parse and surface the backend's `detail` message, and only network failures / `502`/`503` in `client` mode report `"The shop server is unavailable. No local fallback was used."`. Reconcile `localStorage` client routing state on startup against `GET /api/v1/deployment` so `standalone`/`server` modes never send business requests to a stale remote URL.
- **Affected Module:** `apps/desktop/src/api.ts`, `apps/desktop/src/main.tsx`, `apps/desktop/src/app.test.ts`
- **Dependencies:** None
- **Acceptance Criteria:**
  - In `standalone` mode, a `400`/`422` validation error displays the actual backend message, not `"shop server is unavailable"`.
  - In `client` mode, network unreachable / `502`/`503` still fails cleanly with `"The shop server is unavailable. No local fallback was used."` and zero local fallback.
  - Switching from `client` to `standalone` clears `stes-client-server-url` and `stes-client-terminal-token`.
- **Required Tests:** Frontend Vitest tests for `400`, `401`, `403`, `500`, `502`, network `TypeError`, and mode-switch cleanup.
- **Estimated Complexity:** Small

### `REQ-P0-02` — Fix Shop Server Local UI Authorization (Self-Lockout in `server` Mode)
- **Description:** Allow the shop server's own local desktop shell to operate its business routes without requiring manual client pairing, while continuing to enforce `X-STES-Terminal` for all remote LAN client requests (or provision a local loopback/session token securely). Update `DashboardView` so API errors are surfaced rather than silently swallowed with `.catch(() => [])`.
- **Affected Module:** `apps/backend/app/core/auth.py`, `apps/backend/app/api/routes/deployment.py`, `apps/desktop/src/dashboard.tsx`
- **Dependencies:** `REQ-P0-01`
- **Acceptance Criteria:**
  - When `deployment.json` is in `server` mode, the local desktop app loads Products, POS, Reports, Finance, and Dashboard without `401 Unauthorized`.
  - Remote LAN requests without a valid `X-STES-Terminal` header still receive `401 Unauthorized`.
  - `DashboardView` shows an `ErrorState` with retry if business APIs fail.
- **Required Tests:** Backend pytest for server-mode local vs remote terminal auth; Vitest test for `DashboardView` error state.
- **Estimated Complexity:** Small

### `REQ-P0-03` — Automatic Database Migrations & SQLite WAL Concurrency Hardening
- **Description:** Run Alembic migrations (`alembic upgrade head`) automatically on FastAPI startup (when not in `client` mode) and configure SQLite `PRAGMA journal_mode=WAL` and `busy_timeout` for concurrent `server` mode requests.
- **Affected Module:** `apps/backend/app/main.py`, `apps/backend/app/database/session.py`
- **Dependencies:** None
- **Acceptance Criteria:**
  - Launching the backend against an empty `data/` directory creates `stes.db` and applies migrations `0001`–`0004` automatically.
  - Concurrent POS checkout and GRN intake in `server` mode do not raise `sqlite3.OperationalError: database is locked`.
- **Required Tests:** Backend pytest against a fresh temporary SQLite file verifying tables exist after startup without manual `alembic` invocation.
- **Estimated Complexity:** Small

### `REQ-P0-04` — Secure Terminal Credential Storage & Deployment Settings Integration
- **Description:** Replace plain `localStorage` storage of `client_pairing_token` with Tauri/OS-backed secure credential storage (or backend-managed encrypted config), and wire `SettingsPage` to view/reconfigure deployment role and view/copy the server pairing token (for `server` mode) instead of the disabled `"Configure in Phase 3"` stub.
- **Affected Module:** `apps/desktop/src-tauri/`, `apps/desktop/src/api.ts`, `apps/desktop/src/main.tsx`, `apps/backend/app/api/routes/deployment.py`
- **Dependencies:** `REQ-P0-01`, `REQ-P0-02`
- **Acceptance Criteria:**
  - `client_pairing_token` is not stored in plaintext `localStorage`.
  - `SettingsPage` displays current deployment role, server URL/port, and allows authorized reconfiguration.
- **Required Tests:** Backend deployment API tests + frontend Settings/Deployment tests.
- **Estimated Complexity:** Medium

### `REQ-P0-05` — Create `docs/product-requirements.md` Specification Baseline
- **Description:** Author `docs/product-requirements.md` from the agreed STES 2.0 retail POS/ERP specification so all future P1–P3 work has a canonical source of truth.
- **Affected Module:** `docs/product-requirements.md`
- **Dependencies:** None
- **Acceptance Criteria:** Document covers all modules, roles, currency/decimal rules, deployment modes, and acceptance boundaries.
- **Required Tests:** N/A (documentation)
- **Estimated Complexity:** Small

---

## P1 — Core Shop Operations

### `REQ-P1-01` — Complete Product Catalogue & Category Management
- **Description:** Add `PUT /api/v1/inventory/products/{id}` and `PATCH /api/v1/inventory/products/{id}/status` (activate/deactivate) endpoints. Update `ProductsPage` to add category creation/filtering, product editing, `unit_of_measure`, `reorder_level`, `category_id`, and `unit_cost`/`reference` in `StockAdjustmentModal`.
- **Affected Module:** `apps/backend/app/api/routes/inventory.py`, `apps/desktop/src/products.tsx`, `apps/desktop/src/api.ts`
- **Dependencies:** `REQ-P0-01`
- **Acceptance Criteria:** Shopkeeper can create categories, create/edit/deactivate products with reorder levels, and filter by category.
- **Required Tests:** Pytest for product update/deactivation; Vitest for `ProductsPage` loading, empty, error, and create/edit flows.
- **Estimated Complexity:** Medium

### `REQ-P1-02` — Complete POS Workflow (Discounts, Receipt Printing, Order History & Returns)
- **Description:** Add discount input to `pos.tsx`, barcode Enter-to-add support, browser/thermal receipt print view (`window.print()` with `@media print` receipt layout), and an Order History / Lookup / Void-or-Return tab or modal backed by a backend refund/return endpoint using `StockEngine`.
- **Affected Module:** `apps/backend/app/api/routes/pos.py`, `apps/backend/app/services/pos_engine.py`, `apps/desktop/src/pos.tsx`, `apps/desktop/src/styles.css`
- **Dependencies:** `REQ-P0-01`, `REQ-P1-01`
- **Acceptance Criteria:** Cashier can apply a discount, print a formatted receipt, search past orders, and process a return that restores stock and records a cashbook outflow.
- **Required Tests:** Pytest for discount calculation and order return/refund stock + cashbook reversal; Vitest for POS cart, discount, and checkout error states.
- **Estimated Complexity:** Large

### `REQ-P1-03` — Complete Smart Capture Image Upload & OCR Provider Pipeline
- **Description:** Replace the hardcoded `sample_extracted_lines` stub in `POST /api/v1/smart-capture/parse-image` with a real `CaptureProvider` implementation (local OCR / pluggable vision adapter with explicit error when no OCR provider is configured rather than fake items). Update `SmartCaptureModal` to support image file upload / drag-and-drop / camera capture alongside text entry, and allow manual product reassignment for unmatched lines before applying to cart.
- **Affected Module:** `apps/backend/app/api/routes/smart_capture.py`, `apps/backend/app/services/smart_capture.py`, `apps/desktop/src/pos.tsx`, `apps/desktop/src/api.ts`
- **Dependencies:** `REQ-P1-02`
- **Acceptance Criteria:** Uploading a handwritten order image extracts real text via the configured provider (or returns a clear actionable error if unconfigured—never fake `"2 peak milk"` items); unmatched items can be mapped in the review modal.
- **Required Tests:** Pytest with mocked `CaptureProvider` and unconfigured provider error test; Vitest for `SmartCaptureModal` upload and review mapping.
- **Estimated Complexity:** Large

### `REQ-P1-04` — Complete Purchasing (Multi-Line GRN, Purchase Orders, GRN History) & Cashbook Expenses
- **Description:** Add Purchase Order (`PurchaseOrder`, `POItem`) models/migration/endpoints (create PO → convert/receive into GRN). Upgrade `ReceiveGoodsModal` in `finance.tsx` to support multiple line items per GRN and display a GRN History tab using `getGRNs()`. Add manual Cashbook Inflow/Outflow entry (e.g., shop expenses, bank deposits) in `finance.py` and `finance.tsx`.
- **Affected Module:** `apps/backend/app/models/finance.py`, `apps/backend/alembic/versions/`, `apps/backend/app/services/purchasing_engine.py`, `apps/backend/app/api/routes/finance.py`, `apps/desktop/src/finance.tsx`
- **Dependencies:** `REQ-P0-01`, `REQ-P0-03`
- **Acceptance Criteria:** User can create a PO, receive multi-item GRNs, inspect past GRNs, and record shop expenses in the cashbook.
- **Required Tests:** Pytest for PO-to-GRN conversion, multi-line GRN WAC calculation, and manual cashbook entry; Vitest for `FinancePage` tabs and modals.
- **Estimated Complexity:** Large

### `REQ-P1-05` — Customer Management, Credit Sales & Debt Repayment
- **Description:** Add `Customer` and `CustomerPayment` models/migration, enable `PaymentMethod.CREDIT` in `PosCheckoutEngine` when a registered customer is selected, and build a Customer Debt & Repayment UI so credit sales and repayments update customer balance and cashbook atomically.
- **Affected Module:** `apps/backend/app/models/`, `apps/backend/app/services/pos_engine.py`, `apps/backend/app/api/routes/`, `apps/desktop/src/`
- **Dependencies:** `REQ-P1-02`, `REQ-P0-03`
- **Acceptance Criteria:** Cashier can complete a `CREDIT` sale for a selected customer; customer balance increases; recording a repayment reduces balance and creates a cashbook `INFLOW`.
- **Required Tests:** Pytest for credit sale, overpayment rejection, and debt repayment; Vitest for customer debt UI.
- **Estimated Complexity:** Large

### `REQ-P1-06` — Backup & Restore (Backend + Settings UI)
- **Description:** Implement `GET /api/v1/admin/backup` (safe SQLite online backup `.sqlite3` download) and `POST /api/v1/admin/restore` (validated SQLite integrity check + safe swap + migration verification). Wire the Backup/Restore section in `SettingsPage`.
- **Affected Module:** `apps/backend/app/api/routes/system.py` (or `admin.py`), `apps/desktop/src/main.tsx`, `apps/desktop/src/api.ts`
- **Dependencies:** `REQ-P0-03`
- **Acceptance Criteria:** Administrator can download a verified backup and restore from a valid backup file; invalid files are rejected without corrupting `stes.db`.
- **Required Tests:** Pytest for backup download, valid restore, and corrupt-file rejection.
- **Estimated Complexity:** Medium

### `REQ-P1-07` — Fix Reports API Query Bug, Render Stock Movements Report & Add Frontend Tests
- **Description:** Fix `getStockMovementsReport()` in `api.ts` (`params.concat` bug), add a Stock Movements section to `ReportsPage`, fix timezone handling in `date_utils.py`, and add Vitest tests covering loading, error, and empty states for `DashboardView` and `ReportsPage`.
- **Affected Module:** `apps/desktop/src/api.ts`, `apps/desktop/src/reports.tsx`, `apps/backend/app/core/date_utils.py`
- **Dependencies:** `REQ-P0-01`, `REQ-P0-02`
- **Acceptance Criteria:** `movement_type` filter works; Stock Movements table renders in `ReportsPage`; Dashboard and Reports have passing loading/error/empty Vitest suites.
- **Required Tests:** Vitest for `DashboardView` and `ReportsPage` states; Pytest for `stock-movements` filtering.
- **Estimated Complexity:** Small

---

## P2 — UX Refinement, Design System & Productivity

### `REQ-P2-01` — Design System Cleanup, Responsive Grids & Mobile Nav Fix
- **Description:** Define `--accent` and `--surface` (or replace with `--primary` / `--bg-input` / `--bg-card`) in `styles.css`; fix `.mobile-nav` from `repeat(5, 1fr)` to `repeat(6, 1fr)` (or `auto-fit`); extract responsive CSS classes for 2-column and 3-column page grids (`dashboard.tsx`, `reports.tsx`, `pos.tsx`); remove dead `Dashboard()` code in `main.tsx`.
- **Affected Module:** `apps/desktop/src/styles.css`, `apps/desktop/src/main.tsx`, `apps/desktop/src/dashboard.tsx`, `apps/desktop/src/reports.tsx`, `apps/desktop/src/pos.tsx`
- **Dependencies:** None
- **Acceptance Criteria:** All 6 nav items fit cleanly on mobile; light and dark themes have consistent contrast on all cards/tables; no broken CSS variables.
- **Required Tests:** Production build (`tsc -b && vite build`) + visual/responsive check.
- **Estimated Complexity:** Medium

### `REQ-P2-02` — Functional Command Palette & Dialog Accessibility
- **Description:** Make the `Ctrl+K` Command Palette filterable by typing with working `↑ ↓` arrow-key selection and `Enter` execution; add `role="dialog"`, `aria-modal="true"`, Escape-key close, and backdrop click-to-close across all modals; make shop/greeting name configurable instead of hardcoded `"Alhaji"`.
- **Affected Module:** `apps/desktop/src/main.tsx`, `apps/desktop/src/dashboard.tsx`, `apps/desktop/src/products.tsx`, `apps/desktop/src/pos.tsx`, `apps/desktop/src/finance.tsx`
- **Dependencies:** `REQ-P2-01`
- **Acceptance Criteria:** Keyboard-only navigation works in Command Palette and all modals.
- **Required Tests:** Vitest keyboard interaction tests for Command Palette and modal Escape handling.
- **Estimated Complexity:** Small

### `REQ-P2-03` — Test Isolation & Backend Query Optimization
- **Description:** Isolate pytest fixtures to temporary per-test SQLite databases instead of mutating `apps/backend/data/stes.db`; move `sales-summary` and `purchasing-summary` aggregations from Python loops to SQL `SUM`/`COUNT`/`GROUP BY`.
- **Affected Module:** `apps/backend/tests/`, `apps/backend/app/api/routes/reports.py`
- **Dependencies:** None
- **Acceptance Criteria:** Running `pytest` never modifies `apps/backend/data/stes.db`.
- **Required Tests:** Full `pytest` suite passes cleanly against isolated temp DBs.
- **Estimated Complexity:** Medium

---

## P3 — Production Hardening & Future Enhancements

### `REQ-P3-01` — Users, Role-Based Access Control (RBAC) & Audit Log
- **Description:** Add `users` (hashed passwords, `admin` / `cashier` roles) and append-only `audit_log` table recording user, action, entity, and timestamp for all mutations; wire sidebar profile switcher / login gate.
- **Affected Module:** `apps/backend/app/models/`, `apps/backend/app/core/auth.py`, `apps/desktop/src/`
- **Dependencies:** `REQ-P0-02`, `REQ-P0-04`
- **Acceptance Criteria:** Cashiers can use POS but cannot alter deployment, restore backups, or delete/adjust audit-sensitive settings.
- **Required Tests:** Pytest RBAC authorization matrix + audit log creation tests.
- **Estimated Complexity:** Large

### `REQ-P3-02` — Self-Contained Windows Installer & Sidecar Packaging
- **Description:** Bundle Python runtime + backend dependencies into the Tauri NSIS/MSI installer (eliminating hardcoded `C:\Users\user\...` path in `main.rs`), add backend readiness polling on launch, and validate on a clean Windows machine.
- **Affected Module:** `apps/desktop/src-tauri/src/main.rs`, `apps/desktop/src-tauri/tauri.conf.json`
- **Dependencies:** `REQ-P0-03`
- **Acceptance Criteria:** Installer runs and launches backend cleanly on a Windows machine without pre-installed Python.
- **Required Tests:** Clean-VM/sandbox installer smoke test.
- **Estimated Complexity:** Large
