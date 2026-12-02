# STES — Additional UOM Architecture and UX Requirements

These requirements refine the main UOM implementation specification. They are mandatory and should be incorporated into the implementation.

## A. Separate Base Unit from Default Selling Unit

Do not treat the base unit and default selling unit as the same field.

Every product must have:

1. `base_unit`: The canonical inventory unit.
2. `default_selling_unit`: The unit automatically selected when the product is added to the POS.
3. Configured alternative units.

The default selling unit can be the base unit or an alternative unit.

Example:

- Base unit: Piece
- Default selling unit: Carton
- Pack: 12 Pieces
- Carton: 24 Pieces

Inventory is stored in Pieces, but the POS automatically selects Carton.

Validate that the default selling unit is configured as a permitted selling unit.

## B. Alternative Unit Permissions

Each alternative unit should support:

- Purchase permitted.
- Sales permitted.
- Both purchase and sales permitted.

A unit must not appear in the POS if sales are not permitted. Similarly, purchasing screens must only show permitted purchase units.

Support an optional default purchase unit independently of the default selling unit.

## C. POS Cart Interaction

Every product line must have an inline unit selector.

When a product is added:

- Automatically select its configured default selling unit.
- Set quantity to 1.
- Load the correct unit-specific price.
- Show the unit price and line total.

The cashier must be able to change the unit directly within the cart, without opening product configuration.

**Quantity conversion rule:**

Preserve the physical base quantity when switching units if the conversion is exact and representable.

Example:

2 Cartons × 24 Pieces = 48 Pieces.

Changing the unit from Carton to Pack should produce 4 Packs, where 1 Pack = 12 Pieces.

If the resulting quantity is fractional or cannot be represented under the product's quantity policy, do not silently round. Explain the issue and request a valid quantity.

Provide:

- Compact unit dropdown.
- Minus and plus quantity controls.
- Direct quantity editing.
- Remove-item action.
- Unit price.
- Line total.
- Optional secondary stock-equivalent quantity.

Keep this interface visually compact and responsive. Do not copy existing legacy POS layouts.

Changing retail/wholesale price type must not unexpectedly change the selected unit or quantity.

## D. Product Configuration Experience

Create a modern packaging configuration experience.

Clearly distinguish:

- Base inventory unit.
- Default selling unit.
- Default purchase unit.
- Alternative units.
- Conversion factors.
- Purchase and selling permissions.
- Unit-specific prices.

Show conversions in understandable language:

`1 Carton = 24 Pieces`

`1 Pack = 12 Pieces`

Allow the administrator to configure each alternative unit independently.

Provide a live preview and clear validation messages.

Do not force products to have alternative units when they only need one base unit.

## E. Purchasing, GRN and Inventory

Apply the same conversion service to purchase orders, receiving, damaged quantities, shortages, purchase returns, stock adjustments and warehouse transfers.

For every stock-changing operation, preserve:

- Entered quantity.
- Selected unit.
- Conversion factor snapshot.
- Calculated base quantity.
- Applicable transaction price.

For partially received or damaged goods, ensure the accepted stock quantity is calculated correctly in the base unit.

Display human-readable stock breakdowns where useful, but never use formatted breakdowns as the authoritative inventory quantity.

## F. Stock Breakdown

Support multiple alternative packaging levels.

Example:

- Carton = 24 Pieces.
- Pack = 12 Pieces.
- Available stock = 110 Pieces.

A readable presentation could be:

`4 Cartons, 1 Pack, 2 Pieces`

The total must remain 110 Pieces.

Use deterministic packaging breakdown rules and avoid double-counting overlapping packaging levels.

## G. Historical Integrity and Product Lifecycle

Historical transactions must remain unchanged when current product units, conversion factors, prices or default units are edited.

Preserve the original transaction snapshots.

Do not cascade-delete historical sales, purchase records, stock movements or financial records when a product is deleted.

Use safe product deactivation or soft deletion where historical records exist.

If changing a product's base unit is permitted, implement a controlled migration/stock-adjustment workflow. Never silently reinterpret existing stock.

## H. Shared Business Logic

Use one authoritative conversion and pricing service for all workflows.

The service must be used by:

- Product configuration.
- POS and checkout.
- Purchase orders.
- GRN and receiving.
- Sales returns.
- Purchase returns.
- Stock adjustments.
- Warehouse transfers.
- Inventory reporting.
- Stock valuation.

All stock-changing calculations must be validated by the backend.

Use Decimal/fixed-point arithmetic and the application's established currency and quantity precision conventions.

## I. UI/UX Quality

Design an original, modern and consistent experience.

The old application recording and supplied PDF are workflow references only. Do not reproduce their layouts, components, navigation or visual styling.

Prioritise:

- Simple product setup.
- Fast POS interactions.
- Inline unit changes.
- Clear conversion explanations.
- Compact, information-rich layouts.
- Consistent controls across modules.
- Keyboard and touch accessibility.
- Responsive desktop and mobile layouts.

Do not create a separate conversion implementation for Android. The business logic must remain shared across supported clients.

## J. Implementation Discipline

Before coding:

1. Inspect the actual repository.
2. Identify existing product models, database migrations, inventory ledger, purchasing/GRN logic, POS APIs and frontend components.
3. Identify any existing UOM implementation and reuse or improve it where appropriate.
4. Present the proposed file changes and migration strategy.
5. Identify risks to existing customer data and historical transactions.

Then implement incrementally and test the complete workflows.

Do not assume that an existing UI control proves the backend business logic is correct.

Do not reset the database, delete existing records or replace working application functionality unnecessarily.

Report exactly what was implemented, tested, not tested and still outstanding.