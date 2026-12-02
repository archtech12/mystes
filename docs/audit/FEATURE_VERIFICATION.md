# STES Feature Verification

**Legend:** `Verified by source` means code and schema were inspected. `Test verification pending` means the existing test has not yet been safely executed against an isolated database in this audit.

| Feature | Current implementation | Verification | Outstanding issue |
|---|---|---|---|
| Deployment roles | Standalone/server/client configuration, client local-DB guard, terminal pairing | Verified by source | Plaintext WebView token storage; no RBAC |
| Migrations / SQLite | Alembic revisions through customer ledger; WAL, FK and timeout pragmas | Verified by source and fresh temporary-database migration during pytest | Fresh-install application-startup test still required |
| Inventory | Products, categories, warehouses, stock levels and immutable movements | Verified by source | Warehouse transfer workflow not verified/complete |
| POS cash sale | Backend checkout, stock deduction, cashbook inflow, receipt number | Verified by source; isolated backend tests passed | Checkout idempotency missing |
| Partial / credit sale | Customer-linked order with balance due and credit-limit validation | Verified by source; tests present | Permissions / approval policy missing |
| Receipt / reprint | Formal preview, A4/A5/80mm/58mm selection, existing-order reprint | Verified by source | Browser-print PDF only; no supplied reference PDF in workspace |
| Customers | Directory, profile, statement, payment history, ledger | Verified by source; tests present | Returns tab awaits genuine return records |
| Customer payments | Payment record, cashbook inflow, ledger entry and reversal | Verified by source; isolated backend tests passed | Durable operator identity needed |
| Purchasing / GRN | Supplier, multi-line GRN, weighted receipt costing and supplier balances | Verified by source | Purchase orders not present |
| Cashbook | Income/outflow entries, summaries and report endpoint | Verified by source | Expense/report completeness needs test validation |
| Reports / dashboard | Backend sales, inventory, movement, purchasing and cashbook reports | Verified by source; tests present | Financial reconciliation and date-boundary tests required |
| Smart Capture text | Parse and catalogue-match into normal cart | Verified by source | Full UI/provider integration testing required |
| Smart Capture image | Provider abstraction with explicit unconfigured error | Verified by source | Real configured Gemini image test pending |
| Backup / restore | No verified implementation found | Not implemented | Required before production use |
| Users / audit logging | No verified implementation found | Not implemented | Required before permission-sensitive deployment |
| Native installer | Tauri build assets/configuration present | Test verification pending | Sidecar is not confirmed self-contained on a clean PC |
