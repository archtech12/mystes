# STES 2.0 — Form & Field Specification

**Status:** Specification Baseline (derived from `docs/architecture.md`, `docs/implementation-plan.md`, and audited codebase; unconfirmed business rules are marked **`OPEN DECISION`** with alternatives for approval).

---

## Standard Column Legend

Every form section below specifies each field across these 12 attributes:
1. **Field Label**
2. **Internal Field Name**
3. **Input Type**
4. **Required / Optional**
5. **Default Value**
6. **Validation Rules**
7. **Data Source / Options**
8. **Editable / Read-Only**
9. **Conditional Visibility**
10. **Permission Requirement** (see `OPEN DECISION-AUTH-01` below)
11. **Save / Update Behavior**
12. **Effect on Related Business Records**

> **OPEN DECISION-AUTH-01 (Permission Model):** Role names and granular permissions are not yet defined in a PRD.
> - **Alternative A (Recommended):** Two-tier RBAC (`ADMIN`, `CASHIER`) plus `MANAGER` optional intermediate role.
> - **Alternative B:** Granular permission flags per module (`inventory.write`, `pos.discount`, `finance.grn`, `admin.backup`).
> Until approved, permission requirements below use logical capabilities (`Admin`, `Inventory Manager`, `Cashier`, `Finance`).

---

## 1. Business Setup Form
*Status: Planned (not yet in codebase; `AppMetadata` model exists only as a generic key-value table).*

| Label | Internal Name | Type | Req | Default | Validation | Source / Options | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Shop / Business Name | `business_name` | Text | Required | `""` | 2–120 chars | Manual | Always | Always | Admin | Upserts `app_metadata` / `business_profile` | Shown on Dashboard greeting, receipts, and reports |
| Business Phone | `business_phone` | Tel | Optional | `""` | Valid phone format, ≤30 chars | Manual | Always | Always | Admin | Upserts profile | Printed on POS receipts |
| Business Address | `business_address` | Textarea | Optional | `""` | ≤255 chars | Manual | Always | Always | Admin | Upserts profile | Printed on POS receipts |
| Currency Symbol | `currency_symbol` | Text | Required | `"₦"` | 1–5 chars | Default `"₦"` (NGN) | Editable | Always | Admin | Upserts profile | Formats all monetary displays |
| Receipt Footer Note | `receipt_footer` | Textarea | Optional | `"Thank you for your patronage"` | ≤250 chars | Manual | Always | Always | Admin | Upserts profile | Printed at bottom of POS receipts |
| Default Tax / VAT Rate (%) | `default_tax_rate` | Number | Optional | `0.00` | `0.00`–`100.00`, 2 decimals | Manual | Always | Always | Admin | Upserts profile | **OPEN DECISION-TAX-01** |

> **OPEN DECISION-TAX-01:** Should STES 2.0 compute VAT/tax on POS orders (inclusive vs exclusive), or remain tax-free / zero-tax by default for small retail shops?
> - **Alternative A (Recommended):** Default `0%` (no tax line unless enabled in Business Setup).
> - **Alternative B:** Support per-product VAT toggle (7.5% Nigeria VAT) with inclusive/exclusive setting.

---

## 2. User Creation & Permissions Form
*Status: Not yet implemented (Phase 9 / P3).*

| Label | Internal Name | Type | Req | Default | Validation | Source / Options | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Full Name | `full_name` | Text | Required | `""` | 2–100 chars | Manual | Always | Always | Admin | `POST /api/v1/users` or `PUT` | Displayed in sidebar, receipts, and `audit_log` |
| Username | `username` | Text | Required | `""` | Unique, 3–40 alphanumeric/`_` | Manual | Create only (read-only on edit) | Always | Admin | Stored lowercase | Used for login |
| Password / PIN | `password` | Password | Required on create; Optional on edit | `""` | Min 6 chars (or 4–6 digit PIN — **OPEN DECISION-USER-01**) | Manual | Write-only | Always | Admin | Hashed server-side (Argon2/bcrypt) | Authenticates user session |
| Role | `role` | Select | Required | `"CASHIER"` | Must be valid role enum | `ADMIN`, `CASHIER` (**OPEN DECISION-AUTH-01**) | Always | Always | Admin | Saved on `users.role` | Controls route & UI action access |
| Active Status | `is_active` | Toggle | Required | `true` | Boolean | `true` / `false` | Always | Edit mode | Admin | `PATCH /users/{id}/status` | Inactive users cannot log in |

> **OPEN DECISION-USER-01:** Should cashiers authenticate with a full password or a fast 4–6 digit POS PIN?
> - **Alternative A:** Full password for Admin, optional fast PIN for Cashier terminal switching.
> - **Alternative B:** Standard username + password for all roles.

---

## 3. Product Creation & Editing Form
*Status: Create exists (`products.tsx`, `inventory.py`); Edit/Category/Unit/Reorder fields incomplete.*

| Label | Internal Name | Type | Req | Default | Validation | Source / Options | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| SKU / Code | `sku` | Text | Required | `""` | Unique, 1–50 chars, trimmed | Manual or auto-generated | Editable (create); Read-only or guarded on edit | Always | Inventory Manager | `POST /inventory/products` or `PUT /inventory/products/{id}` | Unique item key across POS, GRN, and movements |
| Barcode | `barcode` | Text | Optional | `null` | Unique if non-empty, ≤100 chars | Manual or barcode scanner | Always | Always | Inventory Manager | Stored nullable | Enables instant POS barcode scan lookup |
| Product Name | `name` | Text | Required | `""` | 1–200 chars | Manual | Always | Always | Inventory Manager | Saved on `products.name` | Searchable in POS & Smart Capture |
| Category | `category_id` | Select | Optional | `null` | Valid existing `categories.id` | `GET /inventory/categories` | Always | Always | Inventory Manager | Foreign key on `products` | Groups Valuation & Sales reports |
| Brand | `brand_id` | Select | Optional | `null` | Valid `brands.id` | **OPEN DECISION-CAT-01** | Always | Always | Inventory Manager | Foreign key on `products` | Enables brand filtering in catalogue/reports |
| Base Unit of Measure | `unit_of_measure` | Select / Text | Required | `"PCS"` | 1–30 chars | `PCS`, `PKT`, `BAG`, `CTN`, `KG`, `LTR`, `BTL` | Always | Always | Inventory Manager | Saved on `products.unit_of_measure` | Base unit for stock ledger & POS |
| Cost Price (₦) | `cost_price` | Number (Decimal) | Required | `0.00` | `>= 0.00`, 2 decimals | Manual | Always (note: GRN blends WAC) | Always | Inventory Manager | Saved as `Numeric(12,2)` | Used for inventory valuation & COGS |
| Selling Price (₦) | `selling_price` | Number (Decimal) | Required | `0.00` | `>= 0.00`, 2 decimals | Manual | Always | Always | Inventory Manager | Saved as `Numeric(12,2)` | Default POS checkout unit price |
| Reorder Level | `reorder_level` | Integer | Required | `5` | `>= 0` | Manual | Always | Always | Inventory Manager | Saved on `products.reorder_level` | Triggers Low Stock Alerts on Dashboard & Reports |
| Opening Stock Qty | `initial_quantity` | Integer | Optional | `0` | `>= 0` | Manual | **Create only** | Hidden on edit | Inventory Manager | Calls `StockEngine.record_movement(INITIAL)` if `> 0` | Creates `StockLevel` + `StockMovement` |
| Target Warehouse | `warehouse_id` | Select | Optional | Default warehouse (`MAIN`) | Valid `warehouses.id` | `GET /inventory/warehouses` | Create only | Hidden on edit | Inventory Manager | Passed to `StockEngine` | Credits opening stock to selected warehouse |
| Description | `description` | Textarea | Optional | `null` | ≤1000 chars | Manual | Always | Always | Inventory Manager | Saved on `products.description` | Informational only |
| Active | `is_active` | Toggle | Required | `true` | Boolean | `true` / `false` | Edit mode | Edit mode | Inventory Manager | `PATCH /inventory/products/{id}/status` | Inactive products cannot be sold in POS |

---

## 4. Category & Brand Management Forms
*Status: Category backend exists (`inventory.py`); Category UI & Brand model/UI missing.*

| Form | Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Category | Category Name | `name` | Text | Required | `""` | Unique, 1–100 chars | Manual | Always | Always | Inventory Manager | `POST/PUT /inventory/categories` | Organizes products & Inventory Value report |
| Category | Description | `description` | Textarea | Optional | `null` | ≤255 chars | Manual | Always | Always | Inventory Manager | Saved on `categories` | Informational |
| Brand | Brand Name | `name` | Text | Required | `""` | Unique, 1–100 chars | **OPEN DECISION-CAT-01** | Always | Always | Inventory Manager | `POST/PUT /inventory/brands` | Organizes products by manufacturer |

> **OPEN DECISION-CAT-01:** Should Brands be a dedicated normalized `brands` table with CRUD, or an optional text attribute on `products`?
> - **Alternative A:** Dedicated `brands` table + dropdown in Product form.
> - **Alternative B:** Simple nullable `brand` string column on `products` for faster small-shop entry.

---

## 5. Units & Conversions Form
*Status: Not yet implemented (`products.unit_of_measure` is a single string).*

> **OPEN DECISION-UNIT-01 (Multi-Unit Conversions):** How should pack/carton-to-piece conversions work?
> - **Alternative A (Recommended):** Per-product unit conversions table (`product_units`: `unit_name`, `conversion_factor` to base unit, optional `selling_price` per unit) so selling 1 Carton deducts e.g. 12 Pieces in `StockEngine`.
> - **Alternative B:** Separate SKUs per pack size (simpler, already supported today).

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Unit Name | `unit_name` | Text | Required | `""` | 1–30 chars, unique per product | Manual / presets | Always | When multi-unit enabled | Inventory Manager | `POST /inventory/products/{id}/units` | Selectable in POS & Smart Capture |
| Conversion Factor | `conversion_factor` | Integer/Decimal | Required | `1` | `> 0` | Manual | Always | When multi-unit enabled | Inventory Manager | Saved on `product_units` | Multiplies quantity into base unit in `StockEngine` |
| Unit Selling Price (₦) | `unit_selling_price` | Number | Optional | `base * factor` | `>= 0.00` | Manual | Always | When multi-unit enabled | Inventory Manager | Saved on `product_units` | Overrides price when unit selected in POS |

---

## 6. Warehouse Management Form
*Status: `Warehouse` model exists (`MAIN` auto-created); CRUD API & UI missing.*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Warehouse Code | `code` | Text | Required | `""` | Unique, 2–30 uppercase chars | Manual | Create only | Always | Admin | `POST /inventory/warehouses` | Identifies stock location |
| Warehouse Name | `name` | Text | Required | `""` | 2–100 chars | Manual | Always | Always | Admin | Saved on `warehouses` | Shown in stock & GRN selectors |
| Default Warehouse | `is_default` | Checkbox | Required | `false` | Only one default allowed | Toggle | Always | Always | Admin | Unsets previous default atomically | Used when `warehouse_id` omitted |

---

## 7. Opening Stock Form
*Status: Handled inside Create Product (`initial_quantity`); standalone bulk opening-stock workflow missing.*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Product | `product_id` | Select | Required | `null` | Active product | `GET /inventory/products` | Create only | Always | Inventory Manager | Passed to `StockEngine` | Identifies item |
| Warehouse | `warehouse_id` | Select | Required | Default warehouse | Valid warehouse | `GET /inventory/warehouses` | Create only | Always | Inventory Manager | Passed to `StockEngine` | Identifies location |
| Opening Quantity | `quantity_delta` | Integer | Required | `0` | `>= 0` | Manual | Create only | Always | Inventory Manager | `StockEngine.record_movement(INITIAL)` | Sets `StockLevel` & creates immutable `StockMovement` |
| Unit Cost (₦) | `unit_cost` | Number | Optional | `product.cost_price` | `>= 0.00` | Product default or manual | Create only | Always | Inventory Manager | Saved on `StockMovement.unit_cost` | Establishes initial stock valuation |

---

## 8. Stock Adjustment & Stocktaking Form
*Status: `StockAdjustmentModal` exists in `products.tsx` (missing `unit_cost` & `reference` fields; no bulk stocktaking session).*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Product | `product_id` | Read-only / Select | Required | Selected product | Active product | Row context or search | Read-only in modal | Always | Inventory Manager | Passed to `POST /inventory/movements` | Target product |
| Adjustment Reason / Type | `movement_type` | Select | Required | `"ADJUSTMENT"` | `ADJUSTMENT`, `RECEIPT`, `RETURN` | Enum | Always | Always | Inventory Manager | Stored on `StockMovement.movement_type` | Categorizes audit trail |
| Quantity Change | `quantity_delta` | Integer | Required | `0` | Non-zero integer; `current + delta >= 0` | Manual | Always | Always | Inventory Manager | `StockEngine.record_movement` (rejects negative balance) | Updates `StockLevel` & appends `StockMovement` |
| Reference | `reference` | Text | Optional | `null` | ≤100 chars | Manual | Always | Always | Inventory Manager | Stored on `StockMovement.reference` | Traceability (e.g. `COUNT-NOV28`) |
| Notes | `notes` | Textarea | Optional | `null` | ≤255 chars | Manual | Always | Always | Inventory Manager | Stored on `StockMovement.notes` | Audit explanation |

---

## 9. POS Cart & Checkout Form
*Status: Implemented in `pos.tsx` & `pos_engine.py`, except `discount` input, `notes` input, `CREDIT` customer link, and print receipt.*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Product Search / Barcode | `search` | Search Input | Optional | `""` | Text | `GET /inventory/products?search=` | Always | Always | Cashier | Filters grid; Enter on exact barcode adds to cart | Adds item to local cart state |
| Cart Line Quantity | `items[].quantity` | Stepper / Number | Required | `1` | `1 <= qty <= stock_on_hand` | Cart item | Always | When cart non-empty | Cashier | Updates client cart | Deducted via `StockEngine(SALE)` on checkout |
| Line Unit Price (₦) | `items[].unit_price` | Read-only (or override) | Required | `product.selling_price` | `>= 0.00` | Product price | **OPEN DECISION-POS-01** | Cart item | Cashier / Admin | Sent in `CheckoutRequest` | Computes `line_total` |
| Discount (₦) | `discount` | Number | Optional | `0.00` | `0 <= discount <= subtotal` | Manual | Always | When cart non-empty | Cashier / Admin | Sent in `CheckoutRequest` | Subtracted from `subtotal` to get `total_amount` |
| Customer | `customer_id` / `customer_name` | Select / Text | Optional (Req for `CREDIT`) | `null` ("Walk-in") | Valid customer if `CREDIT` | `GET /customers` or text | Always | When cart non-empty | Cashier | Stored on `Order` | Links credit debt to customer |
| Payment Method | `payment_method` | Segmented | Required | `"CASH"` | `CASH`, `CARD`, `TRANSFER`, `CREDIT` | Enum | Always | When cart non-empty | Cashier | Stored on `Order` | Determines cashbook / debt behavior |
| Amount Paid / Tendered (₦) | `amount_paid` | Number | Req (for non-CREDIT) | `total_amount` | `>= total_amount` (unless `CREDIT`) | Manual | Editable for `CASH`; auto-filled for `CARD`/`TRANSFER` | Shown for `CASH` (or partial `CREDIT`) | Cashier | Sent to `POST /pos/checkout` | Computes `change_given`; creates `CashbookEntry(INFLOW)` |
| Order Notes | `notes` | Text | Optional | `null` | ≤500 chars | Manual | Always | When cart non-empty | Cashier | Stored on `Order.notes` | Audit/receipt memo |

> **OPEN DECISION-POS-01:** Can cashiers override `unit_price` or apply discounts at POS without manager approval?
> - **Alternative A:** Price is read-only for Cashiers; only Admin/Manager can override price or exceed a discount cap.
> - **Alternative B:** Cashiers can adjust price/discount freely.

---

## 10. Customer Creation & Editing Form
*Status: Not yet implemented (referenced in `pos_engine.py` line 79).*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Customer Name | `name` | Text | Required | `""` | 2–150 chars | Manual | Always | Always | Cashier / Admin | `POST/PUT /customers` | Selectable in POS & Debt ledger |
| Phone Number | `phone` | Tel | Optional | `null` | ≤50 chars | Manual | Always | Always | Cashier / Admin | Saved on `customers.phone` | Contact & search |
| Address | `address` | Text | Optional | `null` | ≤255 chars | Manual | Always | Always | Cashier / Admin | Saved on `customers.address` | Informational |
| Credit Limit (₦) | `credit_limit` | Number | Optional | `0.00` | `>= 0.00` | Manual | Always | Always | Admin | Saved on `customers.credit_limit` | Blocks `CREDIT` POS sale if exceeded |
| Outstanding Balance (₦) | `outstanding_balance` | Currency | Read-only | `0.00` | Computed by backend | `customers.outstanding_balance` | Read-only | Edit/view | All | Updated only by `CREDIT` checkout & repayments | Tracks customer debt |

---

## 11. Payment & Debt Repayment Forms (Customer & Supplier)
*Status: Supplier payment exists (`finance.tsx`, `finance.py`); Customer debt repayment missing.*

| Form | Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Supplier / Customer Payment | Party | `supplier_id` / `customer_id` | Read-only | Required | Row party | Must exist with balance > 0 | Context | Read-only | Always | Finance / Cashier | Passed to payment endpoint | Target ledger account |
| Both | Payment Amount (₦) | `amount` | Number | Required | `outstanding_balance` | `0 < amount <= outstanding_balance` | Manual | Always | Always | Finance / Cashier | `POST /finance/supplier-payments` or `/customers/{id}/payments` | Decrements `outstanding_balance`; appends `CashbookEntry` (`OUTFLOW` for supplier, `INFLOW` for customer) |
| Both | Payment Method | `payment_method` | Select | Required | `"TRANSFER"` | `CASH`, `TRANSFER`, `CARD`, `CHEQUE` | Enum | Always | Always | Finance / Cashier | Stored on payment & `CashbookEntry` | Ledger categorization |
| Both | Notes / Reference | `notes` | Text | Optional | `null` | ≤255 chars | Manual | Always | Always | Finance / Cashier | Stored on payment record | Audit trail |

---

## 12. Supplier Creation & Editing Form
*Status: Create exists (`finance.tsx`, `finance.py`); Edit UI/endpoint missing.*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Supplier Name | `name` | Text | Required | `""` | Unique, 1–150 chars | Manual | Always | Always | Finance / Admin | `POST/PUT /finance/suppliers` | Selectable in PO & GRN |
| Contact Person | `contact_person` | Text | Optional | `null` | ≤100 chars | Manual | Always | Always | Finance / Admin | Saved on `suppliers` | Display |
| Phone | `phone` | Tel | Optional | `null` | ≤50 chars | Manual | Always | Always | Finance / Admin | Saved on `suppliers` | Display |
| Email | `email` | Email | Optional | `null` | Valid email if set | Manual | Always | Always | Finance / Admin | Saved on `suppliers` | Display |
| Address | `address` | Textarea | Optional | `null` | ≤255 chars | Manual | Always | Always | Finance / Admin | Saved on `suppliers` | Display |

---

## 13. Purchase Order (PO) Form
*Status: Not yet implemented.*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Supplier | `supplier_id` | Select | Required | `""` | Valid supplier | `GET /finance/suppliers` | Draft only | Always | Finance / Inventory | `POST /finance/purchase-orders` | Links PO to supplier |
| Expected Date | `expected_date` | Date | Optional | `null` | `>= today` | Date picker | Draft only | Always | Finance / Inventory | Stored on `purchase_orders` | Planning |
| Line Items | `items[]` (`product_id`, `quantity`, `unit_cost`) | Multi-row table | Required (≥1) | 1 empty row | `qty > 0`, `unit_cost >= 0` | `GET /inventory/products` | Draft only | Always | Finance / Inventory | Saved as `po_items` | Does **not** alter stock until GRN is posted |
| Notes | `notes` | Textarea | Optional | `null` | ≤500 chars | Manual | Draft only | Always | Finance / Inventory | Saved on PO | Reference |

---

## 14. Goods Received Note (GRN) Form
*Status: Backend supports multi-line (`purchasing_engine.py`); UI (`ReceiveGoodsModal` in `finance.tsx`) only supports 1 line and omits `notes`/`payment_method`.*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Supplier | `supplier_id` | Select | Required | First supplier | Valid supplier | `GET /finance/suppliers` | Create only | Always | Finance / Inventory | Sent to `POST /finance/grn` | Balance due added to `supplier.outstanding_balance` |
| Source PO (Optional) | `purchase_order_id` | Select | Optional | `null` | Open PO for supplier | `GET /finance/purchase-orders` | Create only | When POs exist | Finance / Inventory | Pre-fills items; marks PO `RECEIVED` | Links GRN to PO |
| Warehouse | `warehouse_id` | Select | Optional | Default warehouse | Valid warehouse | `GET /inventory/warehouses` | Create only | Always | Finance / Inventory | Passed to `StockEngine` | Credits received stock to warehouse |
| Supplier Invoice # | `invoice_number` | Text | Optional | `null` | ≤50 chars | Manual | Create only | Always | Finance / Inventory | Stored on `goods_received_notes` | Audit reference |
| Received Items | `items[]` (`product_id`, `quantity_received`, `unit_cost`) | Multi-row table | Required (≥1) | 1 row | `qty > 0`, `unit_cost >= 0` | `GET /inventory/products` | Create only | Always | Finance / Inventory | Updates `Product.cost_price` via moving WAC; `StockEngine(RECEIPT)` | Increments stock & updates weighted-average cost |
| Amount Paid at Intake (₦) | `amount_paid` | Number | Optional | `0.00` | `0 <= amount_paid <= total_cost` | Manual | Create only | Always | Finance / Inventory | Creates `CashbookEntry(OUTFLOW)` if `> 0` | Reduces `balance_due` added to supplier debt |
| Payment Method | `payment_method` | Select | Conditional | `"CASH"` | `CASH`, `TRANSFER`, `CHEQUE` | Enum | Create only | Shown when `amount_paid > 0` | Finance / Inventory | Stored on `CashbookEntry` | Cashbook breakdown |
| Notes | `notes` | Textarea | Optional | `null` | ≤500 chars | Manual | Create only | Always | Finance / Inventory | Stored on GRN | Audit memo |

---

## 15. Purchase Returns Form
*Status: Not yet implemented.*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Supplier | `supplier_id` | Select | Required | `""` | Valid supplier | `GET /finance/suppliers` | Create only | Always | Finance / Inventory | `POST /finance/purchase-returns` | Target supplier |
| Return Items | `items[]` (`product_id`, `quantity`, `unit_cost`) | Multi-row table | Required (≥1) | Empty | `0 < qty <= stock_on_hand` | `GET /inventory/products` | Create only | Always | Finance / Inventory | `StockEngine.record_movement(RETURN, -qty)` | Deducts stock; reduces `supplier.outstanding_balance` or records refund `INFLOW` |
| Reason | `reason` | Text | Required | `""` | 3–255 chars | Manual | Create only | Always | Finance / Inventory | Stored on return & `StockMovement.notes` | Audit trail |

---

## 16. Expenses & Cashbook Entry Form
*Status: Not yet implemented manually (`CashbookEntry` only created automatically by POS and GRN).*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Entry Type | `entry_type` | Segmented | Required | `"OUTFLOW"` | `OUTFLOW`, `INFLOW` | Enum | Create only | Always | Finance / Admin | `POST /finance/cashbook` | Determines sign in Net Balance |
| Category | `category` | Select | Required | `"EXPENSE"` | Valid category | `EXPENSE`, `UTILITIES`, `RENT`, `SALARY`, `OWNER_INJECTION`, `OTHER` | Create only | Always | Finance / Admin | Stored on `cashbook_entries.category` | Breakdown in Cashbook Report |
| Amount (₦) | `amount` | Number | Required | `0.00` | `> 0.00` | Manual | Create only | Always | Finance / Admin | Stored as `Numeric(12,2)` | Updates cashbook summary |
| Payment Method | `payment_method` | Select | Required | `"CASH"` | `CASH`, `TRANSFER`, `CARD` | Enum | Create only | Always | Finance / Admin | Stored on `cashbook_entries` | Cash vs Bank tracking |
| Reference | `reference` | Text | Optional | `null` | ≤100 chars | Manual | Create only | Always | Finance / Admin | Stored on `cashbook_entries` | Voucher/receipt # |
| Description | `description` | Text | Required | `""` | 3–255 chars | Manual | Create only | Always | Finance / Admin | Stored on `cashbook_entries` | Audit ledger description |

---

## 17. Cash Register Opening / Closing Form
*Status: Not yet implemented.*

> **OPEN DECISION-REG-01:** Should STES enforce an explicit shift/register open before POS checkout is allowed, or keep shift open/close optional?
> - **Alternative A (Recommended):** Optional shift open/close for shops that want daily drawer reconciliation.
> - **Alternative B:** Mandatory open shift before POS checkout.

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Opening Float (₦) | `opening_float` | Number | Required | `0.00` | `>= 0.00` | Manual | On open | Open shift modal | Cashier | `POST /pos/registers/open` | Starting drawer cash |
| Counted Closing Cash (₦) | `counted_cash` | Number | Required | `0.00` | `>= 0.00` | Manual | On close | Close shift modal | Cashier | `POST /pos/registers/close` | Compares against expected (`opening + cash_sales - cash_outflows`); logs variance |
| Variance Notes | `notes` | Textarea | Optional | `null` | ≤255 chars | Manual | On close | Close shift modal | Cashier | Stored on shift record | Explains over/short |

---

## 18. Reports & Filters Form
*Status: Implemented in `reports.tsx` (`movement_type` bug in `api.ts` noted in audit).*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Period Preset | `period` | Pill Group | Required | `"today"` | `today`, `yesterday`, `week`, `month`, `custom` | Preset list | Always | Always | Admin / Finance | Triggers `GET /reports/*?period=` | Re-aggregates Sales, Purchasing, Cashbook, Movements |
| From Date | `from_date` | Date | Conditional (if `custom`) | Today ISO | `YYYY-MM-DD`, `<= to_date` | Date picker | Always | When `period === "custom"` | Admin / Finance | Query param | Filters start bound |
| To Date | `to_date` | Date | Conditional (if `custom`) | Today ISO | `YYYY-MM-DD`, `>= from_date` | Date picker | Always | When `period === "custom"` | Admin / Finance | Query param | Filters end bound |
| Movement Type | `movement_type` | Select | Optional | `""` (All) | `""`, `INITIAL`, `RECEIPT`, `SALE`, `RETURN`, `ADJUSTMENT` | Enum | Always | Stock Movements section | Admin / Inventory | Query param on `/reports/stock-movements` | Filters movement rows |

---

## 19. Smart Capture Review Form
*Status: Text-only modal in `pos.tsx`; full image + manual remapping spec in `docs/specifications/smart-capture-ai-specification.md`.*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Handwritten Order Image | `image_file` | File / Camera Dropzone | Conditional (image flow) | `null` | PNG/JPEG/WEBP, ≤10 MB | File picker / camera | Pre-parse | Image tab | Cashier | Encoded & sent to `POST /smart-capture/parse-image` | Extracts candidate lines |
| Raw Order Notes | `text` | Textarea | Conditional (text flow) | `""` | Non-empty | Manual | Pre-parse | Text tab | Cashier | Sent to `POST /smart-capture/parse-text` | Parses lines against catalogue |
| Matched Product | `items[].matched_product_id` | Searchable Select | Required to apply | Auto-matched | Active product with stock > 0 | `GET /inventory/products` | Always in review | Review table | Cashier | Client review state | Maps uncertain/unmatched line to real SKU |
| Quantity | `items[].quantity` | Number | Required | Parsed qty (`>=1`) | Integer `>= 1` | Parsed or manual | Always in review | Review table | Cashier | Client review state | Sets POS cart line qty |
| Include Line | `items[].selected` | Checkbox | Required | `true` if matched | Boolean | Toggle | Always in review | Review table | Cashier | Client review state | Inserts selected items into POS cart |

---

## 20. Deployment Setup Form (Wizard & Settings)
*Status: Wizard implemented (`deployment.tsx`); Settings integration missing.*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Deployment Role | `mode` | Radio Cards | Required | `"standalone"` | `standalone`, `server`, `client` | Enum | Always | Always | Admin | `PUT /api/v1/deployment` | Controls SQLite ownership & auth |
| LAN Interface | `server_host` | Select | Conditional (`server`) | `"127.0.0.1"` | Loopback or RFC1918 private IP | `GET /deployment/server-addresses` | Always | `mode === "server"` | Admin | Saved to `deployment.json` | Binds Uvicorn host on restart |
| Server Port | `server_port` | Number | Conditional (`server`) | `8765` | `1024`–`65535` | Manual | Always | `mode === "server"` | Admin | Saved to `deployment.json` | Binds Uvicorn port on restart |
| Shop Server URL | `client_server_url` | URL | Conditional (`client`) | `null` | `http://...` local/LAN URL | Manual | Always | `mode === "client"` | Admin | Saved to `deployment.json` | Routes frontend `businessRequest()` |
| Terminal Pairing Token | `client_pairing_token` | Password | Conditional (`client`) | `null` | Verified against `/terminal/verify` | Provided by Server Admin | Always | `mode === "client"` | Admin | Stored in secure storage (not plain `localStorage`) | Sent as `X-STES-Terminal` header |

---

## 21. Backup & Restore Form
*Status: Not yet implemented (disabled placeholder in `SettingsPage`).*

| Label | Internal Name | Type | Req | Default | Validation | Source | Editable | Visibility | Permission | Save Behavior | Business Effect |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Download Backup | `backup_trigger` | Action Button | N/A | N/A | Non-client mode only | `GET /api/v1/admin/backup` | Clickable | `mode !== "client"` | Admin | Streams SQLite online backup `.db` | Produces consistent snapshot |
| Restore File | `backup_file` | File Input | Required | `null` | `.db`/`.sqlite3`, valid SQLite header & `PRAGMA integrity_check` | Local file picker | Selectable | `mode !== "client"` | Admin | `POST /api/v1/admin/restore` + confirmation dialog | Replaces active SQLite DB & runs migrations |
