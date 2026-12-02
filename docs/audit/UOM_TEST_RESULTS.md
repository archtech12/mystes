# STES 2.0 — UOM Automated Test Results

**Date:** 2026-12-01

## Backend Test Suite (`pytest --basetemp=.pytest_tmp -q`)
- **Result:** `52 passed, 1 skipped` (7.69s)
- **UOM Test Suites Executed:**
  - `tests/test_unit_conversion.py` — `UnitConversionService` normalization & fractional rejection
  - `tests/test_units.py` — Packaging contract, safe unit deactivation, POS carton sale, GRN carton receipt
  - `tests/test_uom_end_to_end.py` — Carton GRN, pack sale, carton sale, carton return, movement ledger
  - `tests/test_bottled_water_uom.py` — 8-step Bottled Water E2E workflow + insufficient stock + snapshot immutability
  - `tests/test_uom_comprehensive.py` — Zero factor rejection, incompatible dimensions rejection, `COUNT` on `MASS`, default selling unit auto-resolution, wholesale pricing tier, multi-line aggregate stock validation, fractional `0.5 KG` sale, partial `Pack` return on `Carton` sale, and conversion factor change immutability

## Frontend Test Suite (`npm test` / Vitest)
- **Result:** `16 passed` across 4 test files
- **UOM Tests (`src/utils/uom.test.ts`):**
  - Default selling unit auto-selection
  - Retail vs Wholesale price resolution
  - Exact physical quantity conversion
  - Non-rounding refusal when target unit disallows decimals
  - Exact fractional conversion (`500 G -> 0.5 KG`)
