import { Product, ProductUnit, Unit } from "../api";

export type PriceTier = "RETAIL" | "WHOLESALE";

/** Format quantities cleanly (12 -> "12", 2.500000 -> "2.5"). */
export function formatQty(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "0";
  if (Number.isInteger(num)) return String(num);
  return String(Number(num.toFixed(4)));
}

/** Determine the human-readable unit label from ProductUnit + Unit catalog. */
export function getUnitLabel(pu: ProductUnit | undefined, units: Unit[], fallback = "Unit"): string {
  if (!pu) return fallback;
  if (pu.unit_name) return pu.unit_name;
  const def = units.find((u) => u.id === pu.unit_id);
  return def?.name ?? pu.unit_code ?? def?.code ?? fallback;
}

export function getUnitCode(pu: ProductUnit | undefined, units: Unit[], fallback = "PCS"): string {
  if (!pu) return fallback;
  if (pu.unit_code) return pu.unit_code;
  const def = units.find((u) => u.id === pu.unit_id);
  return def?.code ?? fallback;
}

/** Check whether a ProductUnit permits fractional input. */
export function allowsFractionalUnit(pu: ProductUnit | undefined, units: Unit[]): boolean {
  if (!pu) return false;
  if (pu.effective_allows_fractional !== undefined) return pu.effective_allows_fractional;
  if (pu.allows_fractional !== undefined && pu.allows_fractional !== null) return pu.allows_fractional;
  const def = units.find((u) => u.id === pu.unit_id);
  return Boolean(pu.unit_allows_fractional ?? def?.allows_fractional);
}

/** Pick active selling units configured for a product. */
export function getActiveSalesUnits(productUnits: ProductUnit[]): ProductUnit[] {
  return productUnits.filter((u) => u.is_active && u.is_sales_unit);
}

/** Pick active purchasing units configured for a product. */
export function getActivePurchaseUnits(productUnits: ProductUnit[]): ProductUnit[] {
  return productUnits.filter((u) => u.is_active && u.is_purchase_unit);
}

/** Resolve the default selling unit ID for a product immediately. */
export function getDefaultSaleUnitId(product: Product, productUnits?: ProductUnit[]): number | undefined {
  if (productUnits && productUnits.length > 0) {
    const active = getActiveSalesUnits(productUnits);
    const explicit = active.find((u) => u.is_default_sale);
    if (explicit) return explicit.id;
    const base = active.find((u) => Number(u.base_quantity_per_unit) === 1);
    if (base) return base.id;
    if (active[0]) return active[0].id;
  }
  return product.default_sale_unit_id ?? undefined;
}

/** Resolve the default purchase unit ID for a product immediately. */
export function getDefaultPurchaseUnitId(product: Product, productUnits?: ProductUnit[]): number | undefined {
  if (productUnits && productUnits.length > 0) {
    const active = getActivePurchaseUnits(productUnits);
    const explicit = active.find((u) => u.is_default_purchase);
    if (explicit) return explicit.id;
    const base = active.find((u) => Number(u.base_quantity_per_unit) === 1);
    if (base) return base.id;
    if (active[0]) return active[0].id;
  }
  return product.default_purchase_unit_id ?? undefined;
}

/** Resolve selling price for a unit and price tier without proportional guessing. */
export function getUnitSellingPrice(
  product: Product,
  pu: ProductUnit | undefined,
  tier: PriceTier = "RETAIL",
): number {
  if (!pu) return Number(product.selling_price);
  if (tier === "WHOLESALE" && pu.wholesale_price !== null && pu.wholesale_price !== undefined) {
    return Number(pu.wholesale_price);
  }
  if (pu.selling_price !== null && pu.selling_price !== undefined) {
    return Number(pu.selling_price);
  }
  const factor = Number(pu.base_quantity_per_unit || 1);
  if (factor === 1) return Number(product.selling_price);
  return Number((Number(product.selling_price) * factor).toFixed(2));
}

/** Resolve purchase cost for a unit. */
export function getUnitPurchaseCost(product: Product, pu: ProductUnit | undefined): number {
  if (!pu) return Number(product.cost_price);
  if (pu.purchase_price !== null && pu.purchase_price !== undefined) {
    return Number(pu.purchase_price);
  }
  const factor = Number(pu.base_quantity_per_unit || 1);
  return Number((Number(product.cost_price) * factor).toFixed(2));
}

export type UnitConversionAttempt = {
  ok: boolean;
  nextQuantity: number;
  baseQuantity: number;
  message?: string;
};

/**
 * Convert cart quantity when switching units while preserving physical base stock.
 * Never silently rounds non-fractional conversions.
 */
export function convertLineQuantity(
  currentQty: number,
  fromFactor: number,
  toFactor: number,
  targetAllowsFractional: boolean,
  targetLabel: string,
  baseCode: string,
): UnitConversionAttempt {
  const baseQty = Number((currentQty * fromFactor).toFixed(6));
  if (toFactor <= 0) {
    return { ok: false, nextQuantity: currentQty, baseQuantity: baseQty, message: "Invalid conversion factor." };
  }
  const converted = Number((baseQty / toFactor).toFixed(6));
  const isWhole = Math.abs(converted - Math.round(converted)) < 1e-6;

  if (isWhole) {
    const exactInt = Math.round(converted);
    if (exactInt >= 1) {
      return { ok: true, nextQuantity: exactInt, baseQuantity: baseQty };
    }
  }

  if (targetAllowsFractional && converted > 0) {
    return {
      ok: true,
      nextQuantity: Number(converted.toFixed(4)),
      baseQuantity: baseQty,
      message: `Converted ${formatQty(baseQty)} ${baseCode} to ${formatQty(converted)} ${targetLabel}.`,
    };
  }

  return {
    ok: false,
    nextQuantity: currentQty,
    baseQuantity: baseQty,
    message: `Cannot convert ${formatQty(baseQty)} ${baseCode} evenly into whole ${targetLabel} (1 ${targetLabel} = ${formatQty(toFactor)} ${baseCode}). Adjust quantity first or re-add in ${targetLabel}.`,
  };
}
