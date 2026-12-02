import { describe, expect, it } from "vitest";
import { Product, ProductUnit } from "../api";
import {
  convertLineQuantity,
  getDefaultSaleUnitId,
  getUnitSellingPrice,
} from "./uom";

const sampleProduct: Product = {
  id: 1,
  sku: "BW-01",
  name: "Bottled Water",
  unit_of_measure: "PCS",
  cost_price: "100.00",
  selling_price: "150.00",
  reorder_level: 10,
  is_active: true,
  total_quantity_on_hand: 120,
};

const sampleUnits: ProductUnit[] = [
  {
    id: 11,
    product_id: 1,
    unit_id: 1,
    base_quantity_per_unit: "1",
    selling_price: "150.00",
    wholesale_price: "130.00",
    is_purchase_unit: true,
    is_sales_unit: true,
    is_default_purchase: false,
    is_default_sale: false,
    is_active: true,
  },
  {
    id: 12,
    product_id: 1,
    unit_id: 2,
    base_quantity_per_unit: "12",
    selling_price: "1700.00",
    wholesale_price: "1550.00",
    is_purchase_unit: true,
    is_sales_unit: true,
    is_default_purchase: false,
    is_default_sale: false,
    is_active: true,
  },
  {
    id: 13,
    product_id: 1,
    unit_id: 3,
    base_quantity_per_unit: "24",
    selling_price: "3200.00",
    wholesale_price: "3000.00",
    is_purchase_unit: true,
    is_sales_unit: true,
    is_default_purchase: true,
    is_default_sale: true,
    is_active: true,
  },
];

describe("UOM Frontend Helpers", () => {
  it("auto-selects configured default selling unit", () => {
    expect(getDefaultSaleUnitId(sampleProduct, sampleUnits)).toBe(13);
  });

  it("loads retail and wholesale prices without proportional overwriting", () => {
    expect(getUnitSellingPrice(sampleProduct, sampleUnits[2], "RETAIL")).toBe(3200);
    expect(getUnitSellingPrice(sampleProduct, sampleUnits[2], "WHOLESALE")).toBe(3000);
  });

  it("preserves exact physical quantity when converting compatible whole units", () => {
    const res = convertLineQuantity(2, 12, 1, false, "Piece", "PCS");
    expect(res.ok).toBe(true);
    expect(res.nextQuantity).toBe(24);
  });

  it("refuses silent rounding when fractional conversion is disallowed", () => {
    const res = convertLineQuantity(1, 12, 24, false, "Carton", "PCS");
    expect(res.ok).toBe(false);
    expect(res.message).toContain("Cannot convert 12 PCS evenly");
  });

  it("allows exact fractional conversion when target unit permits decimals", () => {
    const res = convertLineQuantity(500, 1, 1000, true, "Kilogram", "G");
    expect(res.ok).toBe(true);
    expect(res.nextQuantity).toBe(0.5);
  });
});
