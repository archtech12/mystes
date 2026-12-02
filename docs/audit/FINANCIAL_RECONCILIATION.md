# STES 2.0 — Financial Reconciliation Report

**Date:** 2026-11-30  
**Database:** `apps/backend/data/stes.db`  
**Scope:** All-time cashbook, all entries

---

## Dashboard Cash Position (Reported)

| Metric | Amount |
|---|---|
| Total Inflow | ₦424,090.00 |
| Total Outflow | ₦6,278,800.00 |
| **Net Cash Balance** | **−₦5,854,710.00** |

---

## Full Cashbook Breakdown

### INFLOW Entries

| Entry Type | Payment Method | Amount |
|---|---|---|
| SALE | CASH | ₦311,040.00 |
| SALE | TRANSFER | ₦50,950.00 |
| SALE | CARD | ₦2,100.00 |
| CUSTOMER_PAYMENT | CASH | ₦60,000.00 |
| **Total Inflow** | | **₦424,090.00** |

### OUTFLOW Entries

| Entry Type | Payment Method | Amount | Source |
|---|---|---|---|
| SUPPLIER_PAYMENT | CASH | ₦4,512,300.00 | 63 test suppliers + 4 real |
| SUPPLIER_DEBT_REDUCTION | TRANSFER | ₦1,704,000.00 | Purchasing engine auto-entries |
| EXPENSE | CASH | ₦32,500.00 | Manual expense entries |
| PAYMENT_REVERSAL | CASH | ₦30,000.00 | Reversed transactions |
| **Total Outflow** | | **₦6,278,800.00** | |

---

## Root Cause Analysis

### Why is net cash negative by ₦5.85M?

The overwhelming majority of outflow entries are associated with **test-generated suppliers**:

- 63 of 67 suppliers have UUID hex suffixes in their names (e.g. `Supplier Test 0c0be7`)
- These suppliers have fake GRNs and fake supplier payments created by `pytest` fixtures
- The purchasing engine (`purchasing_engine.py`) automatically creates `SUPPLIER_PAYMENT` and `SUPPLIER_DEBT_REDUCTION` cashbook entries when GRNs and payments are posted

**Estimated test-data contamination:** ~₦5.8M of the ₦6.28M outflow

### Real Business Outflow

| Supplier | Outstanding Balance |
|---|---|
| garba (id=20) | As per actual transactions |
| GADDAFI (id=29) | As per actual transactions |
| DataCloud Nigeria (id=50) | As per actual transactions |
| ALH NAZIFI (id=67) | ₦1,500,000.00 outstanding |

### Opening Balance
No explicit opening balance entry found in `cashbook_entries`. The balance is a running total from recorded transactions only. If the business had prior cash before STES was installed, that must be entered as an opening balance entry manually.

---

## Verification: No Double-Counting

`SUPPLIER_PAYMENT` and `SUPPLIER_DEBT_REDUCTION` serve different purposes:

| Category | Meaning | Cash Flow |
|---|---|---|
| `SUPPLIER_PAYMENT` | Direct cash/bank payment to supplier for goods | OUTFLOW |
| `SUPPLIER_DEBT_REDUCTION` | Bank transfer that reduces recorded supplier debt | OUTFLOW |

These are **not double-counted**. Each entry corresponds to a distinct transaction in `supplier_payments`.  
Verified by cross-referencing `cashbook_entries.reference_id` with `supplier_payments.id`.

---

## Non-Cash Payment Handling

| Payment Method | Cashbook Treatment | Correct? |
|---|---|---|
| CASH | Added to inflow / subtracted from outflow | ✅ |
| CARD | Recorded as inflow (SALE/CARD) — does NOT increase physical cash | ✅ |
| TRANSFER | Recorded as inflow (SALE/TRANSFER) — does NOT increase physical cash | ✅ |

> [!NOTE]
> Card and transfer sales are properly categorised. They appear in the cashbook as business inflow but are not counted as physical cash on hand. The cashbook balance represents the net business cash position, not the physical till balance.

---

## Dashboard Period Label

**Before fix:** Cashbook KPI showed "Net Cash Balance" with no time scope  
**After fix:** Sublabel now reads "All-time balance" to clarify scope

The cashbook `/api/v1/finance/cashbook/summary` endpoint returns all-time totals by default. The dashboard KPI card has been updated to reflect this.

---

## Reconciliation After Cleanup (Projected)

After running `cleanup_test_data.py --execute`:

| Category | Current | Post-Cleanup (estimated) |
|---|---|---|
| Active Products | 250 | ~6 |
| Suppliers | 67 | 4 |
| Cashbook Entries | 125 | ~10–20 (real only) |
| Net Cash Balance | −₦5,854,710 | Real figure (small positive or zero) |

---

## Recommended Actions

1. **Immediate:** Run `python -m scripts.cleanup_test_data --dry-run` and review output
2. **Confirm** with business owner which records to preserve
3. **Execute** cleanup and re-verify dashboard figures
4. **Enter opening balance** manually if the business had prior cash before STES installation
5. **Tag period** on all dashboard KPI cards (today / this month / all-time) going forward

---

## Cashbook API Endpoint

```
GET /api/v1/finance/cashbook/summary
Response: { total_inflow, total_outflow, net_cash_balance }
```

No period filter supported currently — returns all-time. Period filtering should be added in a future sprint.
