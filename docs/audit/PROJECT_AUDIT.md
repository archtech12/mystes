# STES Project Audit

**Date:** 2026-11-29  
**Method:** Review of the React/Tauri desktop source, FastAPI routes and services, Alembic migrations, active SQLite schema, existing tests, and project documentation. Backend validation was executed against a temporary SQLite database created and migrated by `tests/conftest.py`; the active development database was not used.

## Executive assessment

STES has a credible offline-first foundation: business mutations are primarily owned by FastAPI services, schema changes are tracked by Alembic, and the desktop application is a Tauri shell over a typed React client. It is no longer a scaffold. The product is, however, not production-ready. Several workflows are complete enough for controlled development use but lack the security, isolation, packaging and verification required for real merchant data.

## Verified architecture

```
React desktop UI -> typed API client -> FastAPI routes -> domain services -> SQLAlchemy -> SQLite
Tauri shell       -> local FastAPI sidecar (standalone/server only)
```

- `standalone`, `server`, and `client` roles are implemented. Client mode refuses to open a local business database.
- Active development database: `apps/backend/data/stes.db`, with Alembic revision `20261129_0005`.
- Root `data/stes.db` is an older reference database and does not contain the customer-ledger migration. It must not be mistaken for the active database.
- SQLite is configured for foreign keys, WAL mode, and a busy timeout per session. Startup migrations are invoked by the FastAPI lifespan.

## Verified working areas (source inspected)

- Inventory: categories, products, warehouses, opening stock, stock movement ledger, adjustments, and negative-stock protection.
- POS: transactional checkout, stock deduction, cashbook inflow for collected payments, discounts, order lookup, receipt preview/reprint, and partial/credit customer sales.
- Customer accounts: customer profiles, opening-balance ledger entries, credit-limit validation, customer payments, payment reversal, statements, and customer-linked order history.
- Purchasing/finance: suppliers, multi-line GRNs, receipt costing, supplier debt/payment, manual cashbook entries, and report endpoints.
- Reports: sales, inventory valuation, stock movements, purchasing, and cashbook summaries use backend endpoints rather than frontend aggregation.
- Smart Capture: text parsing and catalogue matching feed the normal POS cart; image capture fails explicitly when no vision provider is configured instead of returning fabricated orders.

## Material findings

| Severity | Finding | Evidence / consequence |
|---|---|---|
| High | Tests share one temporary database for the whole pytest process. | The new bootstrap prevents mutation of `apps/backend/data/stes.db`, but tests should ultimately be isolated per test to remove ordering dependencies. |
| High | Checkout has no durable idempotency key. | Retries after an uncertain network response can create a second sale. Customer payments provide reference-based idempotency, but checkout does not. |
| High | Client pairing token is stored in WebView `localStorage`. | A terminal credential is plaintext browser storage rather than OS-backed secure storage. |
| High | Windows packaging is not self-contained. | The Tauri sidecar still depends on a machine-specific Python installation path; clean-machine installer behaviour is unverified. |
| High | No RBAC or append-only system audit log. | The terminal pairing token is not a user identity/permission system. Sensitive actions cannot yet be authorized per user. |
| Medium | Merchant profile and receipt configuration are frontend-local settings. | Receipts render configured data, but identity is not centrally persisted or versioned with the transaction. |
| Medium | Receipt “Save as PDF” delegates to the browser print dialog. | It supports user-selected PDF printing, but not a dedicated deterministic PDF export pipeline. |
| Medium | Smart Capture image extraction depends on optional Gemini configuration. | Correctly fails when unavailable, but real handwritten-image behaviour needs configured-provider tests. |
| Medium | Purchase orders, warehouse transfers, backups/restore, refunds/returns, and expense-specific reporting are incomplete or absent. | UI must not suggest those workflows are complete. |
| Low | README remains Phase-1-era documentation. | It says Rust is not installed and omits current modules, migrations, and launch behaviour. |

## Data integrity boundaries

- Money uses SQL `Numeric`/Python `Decimal` in backend models and services.
- Stock and customer-balance changes are service-owned and ledger-backed; they must not be recalculated or mutated from the UI.
- Cash received is distinct from order value and customer debt. Partial and credit sales require a registered customer.
- The application should add correction/reversal records instead of editing financial history.

## Immediate engineering priorities

1. Isolate tests to per-test temporary SQLite databases and protect the active development data.
2. Add checkout idempotency and exercise retry/duplicate-submission behaviour.
3. Move deployment credentials to OS-backed storage and introduce real user/RBAC/audit boundaries.
4. Persist business/receipt configuration in the backend and preserve an identity snapshot with generated documents.
5. Complete safe backup/restore and self-contained Tauri sidecar packaging before production distribution.

## Validation completed during this audit

- Backend: `pytest -q` — **37 passed, 1 skipped** on a freshly migrated temporary SQLite database.
- Backend lint: `ruff check .` — **passed**.
- Frontend: `vitest run` — **11 passed**.
- Frontend production build: `tsc -b && vite build` — **passed**.
- Native Tauri build was not run in this audit pass.
