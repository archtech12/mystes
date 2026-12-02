# STES Improvement Roadmap

## P0 — Protect data and establish reliable verification

1. **Isolate backend tests.** Make every test run on a fresh temporary SQLite database; never mutate `apps/backend/data/stes.db`.
2. **Checkout idempotency.** Add a client request key, unique persistence constraint, service-level duplicate handling, and retry tests.
3. **Document/runtime consistency.** Update README and create the canonical product-requirements baseline; clearly identify the active versus reference database.

## P1 — Complete commercially safe documents and account workflows

1. **Unit of Measurement and packaging foundation.** Implement `units` and product-specific conversions before expanding wholesale sales/purchasing. See `docs/specifications/unit-of-measurement.md`.
2. Persist merchant/receipt profile in backend-owned settings and snapshot document identity on completed documents.
3. Refine the official receipt print layouts for A4, A5, 80mm and 58mm; provide reprint from an existing order only.
4. Add a true PDF/document export approach after selecting a supported Tauri-compatible implementation. Until then label the action as Print / Save as PDF.
5. Add customer-return and credit-note workflow only with stock, ledger, cashbook, and receipt reversal rules designed together.

## P2 — Product-wide UI/UX completion

1. Finish navigation hierarchy without removing existing pages.
2. Make the command palette keyboard-complete; improve responsive POS, form, table and dialog behaviour.
3. Add page-level frontend tests for loading, empty, error, success and keyboard states.
4. Conduct visual QA at the agreed window sizes and retain screenshots in a non-sensitive QA artefact location.

## P3 — Deployment and operational hardening

1. Replace plaintext pairing-token storage with OS-backed credential storage.
2. Add RBAC, authentication and append-only audit logs before exposing sensitive administrative actions.
3. Implement verified backup/restore and a safe recovery guide.
4. Package a self-contained backend sidecar and perform a clean-Windows installer smoke test.

## P4 — Optional AI capability after core validation

1. Exercise Gemini/provider connection tests with a configured key kept outside the repository.
2. Add real handwritten-image fixtures with mocked provider results and clear offline failure paths.
3. Consider additional AI features only after the core POS/financial workflows are stable.
