# STES 2.0 Phased Plan

1. **Foundation (current):** monorepo structure, desktop shell, FastAPI, SQLite/Alembic, configuration, tests and development tooling.
2. **Application shell:** navigation, themes, command palette, global search, settings and states.
3. **Deployment configuration (completed):** persisted standalone/server/client selection, first-launch wizard, LAN address and port validation, client-side database isolation, terminal pairing token generation and verification (`X-STES-Terminal`), connection testing with token verification, and client business routing with strict network-failure semantics (no fallback to a local store).
4. **Inventory (completed):** product catalogue, barcodes, categories, warehouses, auditable immutable stock movement engine (`StockEngine`) with negative balance prevention, stock adjustments, and responsive React Products UI.
5. **POS (completed):** unified cart, barcode/product search, transactional checkout engine (`PosCheckoutEngine`), atomic stock deduction, cash change calculation, payment methods, order receipts, and native Windows installer bundles (`.exe` and `.msi`).
6. **Smart capture (completed):** provider-neutral handwritten order parser and inventory matcher (`SmartCaptureEngine`), fuzzy token matching with confidence scoring, desktop review modal in POS with one-click cart insertion.
7. **Purchasing and finance (completed):** suppliers, Goods Received Notes (`PurchasingEngine`), moving weighted-average receipt costing, supplier debt tracking, debt payments, and immutable cashbook ledger (`CashbookEntry`).
8. **Business intelligence (next):** real dashboard metrics, reporting and safe data-grounded assistance.
9. **Production readiness:** Windows installer, sidecar packaging, backup/restore, performance and security review.

Each phase ends with focused automated tests before the next domain is added.
