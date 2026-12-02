# STES 2.0 — Data Dictionary

**Status:** Reflects current SQLAlchemy models (`apps/backend/app/models/`) and Alembic migrations (`0001`–`0004`), plus planned tables for P1/P3 marked `[PLANNED]`.

**Global Conventions:**
- Money values: `Numeric(12, 2)` / Python `Decimal` (never `float`).
- Timestamps: `DateTime(timezone=True)` in UTC.
- Stock quantities: `Integer` in base `unit_of_measure` (unless multi-unit conversion is approved in `OPEN DECISION-UNIT-01`).

---

## 1. Existing Tables (Migrations `0001`–`0004`)

### `app_metadata` (`0001`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `Integer` | PK, auto | |
| `key` | `String(100)` | Unique, Not Null | Config/profile keys |
| `value` | `String(500)` | Not Null | Serialized value |
| `updated_at` | `DateTime(tz)` | Server default/onupdate | |

### `categories` (`0002`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `Integer` | PK, auto | |
| `name` | `String(100)` | Unique, Not Null | |
| `description` | `String(255)` | Nullable | |
| `created_at` | `DateTime(tz)` | Server default | |

### `products` (`0002`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `Integer` | PK, auto | |
| `sku` | `String(50)` | Unique, Index, Not Null | |
| `barcode` | `String(100)` | Unique, Index, Nullable | |
| `name` | `String(200)` | Index, Not Null | |
| `description` | `Text` | Nullable | |
| `category_id` | `Integer` | FK → `categories.id`, Nullable | |
| `unit_of_measure` | `String(30)` | Not Null, default `"PCS"` | |
| `cost_price` | `Numeric(12, 2)` | Not Null, default `0.00` | Moving WAC updated on GRN |
| `selling_price` | `Numeric(12, 2)` | Not Null, default `0.00` | Default POS price |
| `reorder_level` | `Integer` | Not Null, default `5` | Low-stock threshold |
| `is_active` | `Boolean` | Not Null, default `true` | Soft-disable flag |
| `created_at` / `updated_at` | `DateTime(tz)` | Not Null | |

### `warehouses` (`0002`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `Integer` | PK, auto | |
| `code` | `String(30)` | Unique, Not Null | Default `"MAIN"` |
| `name` | `String(100)` | Not Null | Default `"Main Store"` |
| `is_default` | `Boolean` | Not Null, default `false` | |

### `stock_levels` (`0002`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `Integer` | PK, auto | |
| `product_id` | `Integer` | FK → `products.id`, Index | Unique pair `(product_id, warehouse_id)` |
| `warehouse_id` | `Integer` | FK → `warehouses.id`, Index | |
| `quantity_on_hand` | `Integer` | Not Null, default `0` | Updated only via `StockEngine` |
| `updated_at` | `DateTime(tz)` | Not Null | |

### `stock_movements` (`0002`) — *Immutable Ledger*
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `Integer` | PK, auto | |
| `product_id` | `Integer` | FK → `products.id`, Index | |
| `warehouse_id` | `Integer` | FK → `warehouses.id`, Index | |
| `movement_type` | `String(30)` | Not Null | `INITIAL`, `RECEIPT`, `SALE`, `RETURN`, `ADJUSTMENT`, `TRANSFER` |
| `quantity_delta` | `Integer` | Not Null | Signed change |
| `quantity_before` | `Integer` | Not Null | Snapshot before change |
| `quantity_after` | `Integer` | Not Null | Snapshot after change |
| `unit_cost` | `Numeric(12, 2)` | Not Null | Cost at time of movement |
| `reference` | `String(100)` | Nullable | Receipt #, GRN #, or manual ref |
| `notes` | `String(255)` | Nullable | |
| `created_at` | `DateTime(tz)` | Index, Not Null | |

### `orders` (`0003`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `Integer` | PK, auto | |
| `receipt_number` | `String(50)` | Unique, Index, Not Null | `REC-YYYYMMDDHHMM-XXXXXX` |
| `status` | `String(20)` | Not Null | `COMPLETED`, `PENDING`, `CANCELLED`, `REFUNDED` |
| `subtotal` | `Numeric(12, 2)` | Not Null | Sum of `line_total` |
| `discount` | `Numeric(12, 2)` | Not Null, default `0.00` | |
| `total_amount` | `Numeric(12, 2)` | Not Null | `max(0, subtotal - discount)` |
| `payment_method` | `String(20)` | Not Null | `CASH`, `CARD`, `TRANSFER`, `CREDIT` |
| `amount_paid` | `Numeric(12, 2)` | Not Null | |
| `change_given` | `Numeric(12, 2)` | Not Null, default `0.00` | |
| `customer_name` | `String(150)` | Nullable | |
| `notes` | `Text` | Nullable | |
| `terminal_identifier` | `String(100)` | Nullable | `"standalone"` or `"terminal-authorized"` |
| `created_at` | `DateTime(tz)` | Index, Not Null | |

### `order_items` (`0003`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `Integer` | PK, auto | |
| `order_id` | `Integer` | FK → `orders.id`, Index | |
| `product_id` | `Integer` | FK → `products.id`, Index | |
| `product_name` | `String(200)` | Not Null | Point-in-time snapshot |
| `product_sku` | `String(50)` | Not Null | Point-in-time snapshot |
| `quantity` | `Integer` | Not Null | |
| `unit_cost` | `Numeric(12, 2)` | Not Null | Point-in-time COGS snapshot |
| `unit_price` | `Numeric(12, 2)` | Not Null | Point-in-time price snapshot |
| `line_total` | `Numeric(12, 2)` | Not Null | `unit_price * quantity` |

### `suppliers` (`0004`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `Integer` | PK, auto | |
| `name` | `String(150)` | Unique, Index, Not Null | |
| `contact_person` | `String(100)` | Nullable | |
| `phone` | `String(50)` | Nullable | |
| `email` | `String(100)` | Nullable | |
| `address` | `String(255)` | Nullable | |
| `outstanding_balance` | `Numeric(12, 2)` | Not Null, default `0.00` | |
| `created_at` | `DateTime(tz)` | Not Null | |

### `goods_received_notes` (`0004`) & `grn_items` (`0004`)
- `goods_received_notes`: `id`, `grn_number` (unique), `supplier_id` (FK), `warehouse_id` (FK), `invoice_number`, `total_cost`, `amount_paid`, `balance_due`, `notes`, `created_at`.
- `grn_items`: `id`, `grn_id` (FK), `product_id` (FK), `quantity_received`, `unit_cost`, `line_total`.

### `supplier_payments` (`0004`)
- `id`, `reference` (unique `PAY-...`), `supplier_id` (FK), `amount`, `payment_method`, `notes`, `created_at`.

### `cashbook_entries` (`0004`) — *Immutable Ledger*
- `id`, `entry_type` (`INFLOW`/`OUTFLOW`), `category` (`SALE`, `SUPPLIER_PAYMENT`, `SUPPLIER_DEBT_REDUCTION`, `EXPENSE`, etc.), `amount`, `payment_method`, `reference`, `description`, `created_at`.

---

## 2. Planned Tables `[PLANNED]` (Future Migrations `0005+`)

| Table | Key Columns | Purpose |
|---|---|---|
| `customers` | `id`, `name`, `phone`, `address`, `credit_limit`, `outstanding_balance`, `created_at` | Enable `CREDIT` POS sales & debt tracking |
| `customer_payments` | `id`, `reference`, `customer_id` (FK), `amount`, `payment_method`, `notes`, `created_at` | Customer debt repayments |
| `purchase_orders` / `po_items` | `id`, `po_number`, `supplier_id`, `status` (`DRAFT`/`ISSUED`/`RECEIVED`/`CANCELLED`), `expected_date`, `items` | Pre-GRN purchasing workflow |
| `purchase_returns` / `purchase_return_items` | `id`, `return_number`, `supplier_id`, `total_amount`, `reason`, `items` | Returning stock to suppliers |
| `product_aliases` | `id`, `product_id` (FK), `alias_text` | Improves Smart Capture matching for local nicknames/abbreviations |
| `users` | `id`, `username` (unique), `full_name`, `password_hash`, `role`, `is_active`, `created_at` | RBAC authentication |
| `audit_logs` | `id`, `user_id`, `action`, `entity_type`, `entity_id`, `detail_json`, `created_at` | Append-only security & compliance log |
