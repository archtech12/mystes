# STES Unit of Measurement and Packaging Specification

## Purpose

STES maintains each product's inventory in one **base stock unit**. Purchase, sales, Smart Capture and stock-display units are product-specific conversions to that base. A conversion changes a quantity only; it never assumes a price.

## Core records

| Record | Purpose |
|---|---|
| `units` | Reusable authorised units: code, name, dimension, fractional-quantity policy and active status. |
| `product_units` | A product's allowed base, purchase and sales units; conversion factor, optional packaging barcode, and unit-specific buy/sell price. |
| stock movement snapshot | Original transaction quantity/unit, conversion factor and normalized base quantity recorded with every immutable stock movement. |
| POS/GRN line snapshot | The same original unit and conversion snapshot kept with financial line totals. |

## Rules

1. Every new product has one base unit with conversion factor `1`.
2. A product unit's `base_quantity_per_unit` must be positive. Unit conversions are only valid within the same product; STES never converts weight to volume implicitly.
3. Stock level, reorder level, valuation and negative-stock validation use normalized base quantity only.
4. Purchase and sale unit prices are stored per product unit. A carton price is not derived from its piece price.
5. Unit or conversion changes affect future transactions only. Existing ledger, GRN, order and movement snapshots are immutable.
6. Units referenced by a product or transaction cannot be deleted. They may be deactivated, which prevents new use but preserves history.
7. Fractional quantity is permitted only when both the product unit and its underlying unit allow it; quantities use fixed decimal precision.

## Example

`Bottled drink` has base unit `PC`:

| Unit | Base quantity | Sale price |
|---|---:|---:|
| Piece | 1 | ₦300 |
| Pack | 6 | ₦1,700 |
| Carton | 24 | ₦6,500 |

Receiving five cartons records transaction quantity `5 CARTON`, conversion `24`, and base movement `+120 PC`. Selling ten pieces records `10 PC`, conversion `1`, and base movement `-10 PC`. Current stock is `110 PC`.

## Rollout order

1. Migration: introduce reusable units/product units and decimal-safe normalized quantity/snapshot columns while retaining legacy display fields for backward compatibility.
2. Service layer: centralise conversion validation in a `UnitConversionService`; route StockEngine, GRN and POS through it.
3. APIs and typed client: add unit management and product-unit endpoints; extend POS/GRN payloads with `product_unit_id` and transaction quantity.
4. UI: add a compact Unit Management screen reached from Inventory settings; product editor owns product-unit configuration. POS and GRN expose only units permitted for that product.
5. Smart Capture: extract the written unit as a suggestion, then require an allowed product-unit match before cart application.

## Acceptance gates

- Carton purchase and piece sale reconcile to the same normalized stock balance.
- Different permitted sales units retain their own prices.
- Fractional kg/L/metre movements preserve decimal precision.
- Changing a conversion leaves prior order, GRN and movement snapshots unchanged.
- Unsupported/ambiguous units are rejected with a correction path; no conversion factor is guessed.
