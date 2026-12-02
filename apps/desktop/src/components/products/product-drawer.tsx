import { useState, useEffect } from "react";
import {
  addProductUnit,
  Category,
  createProduct,
  getProductUnits,
  getUnits,
  Product,
  ProductUnit,
  Unit,
  updateProduct,
  updateProductUnit,
} from "../../api";
import { formatQty } from "../../utils/uom";
import { Badge, Button, Drawer, Input } from "../ui";
import { AlertCircle, Check, DollarSign, Layers, Tag } from "lucide-react";

export interface ProductDrawerProps {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  product?: Product | null;
  onSaved: () => void;
}

type EditableUnitRow = {
  base_quantity_per_unit: string;
  purchase_price: string;
  selling_price: string;
  wholesale_price: string;
  barcode: string;
  is_purchase_unit: boolean;
  is_sales_unit: boolean;
  is_default_purchase: boolean;
  is_default_sale: boolean;
  is_active: boolean;
};

export function ProductDrawer({
  open,
  onClose,
  categories,
  product,
  onSaved,
}: ProductDrawerProps) {
  const [activeProduct, setActiveProduct] = useState<Product | null | undefined>(product);
  const isEdit = Boolean(activeProduct);

  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [unitOfMeasure, setUnitOfMeasure] = useState("PCS");
  const [units, setUnits] = useState<Unit[]>([]);
  const [baseUnitId, setBaseUnitId] = useState("");
  const [packaging, setPackaging] = useState<ProductUnit[]>([]);
  const [rowDrafts, setRowDrafts] = useState<Record<number, EditableUnitRow>>({});
  const [savingRowId, setSavingRowId] = useState<number | null>(null);

  const [packagingUnitId, setPackagingUnitId] = useState("");
  const [packagingFactor, setPackagingFactor] = useState("");
  const [packagingPurchasePrice, setPackagingPurchasePrice] = useState("");
  const [packagingSalePrice, setPackagingSalePrice] = useState("");
  const [packagingWholesalePrice, setPackagingWholesalePrice] = useState("");
  const [packagingBarcode, setPackagingBarcode] = useState("");
  const [packagingIsPurchase, setPackagingIsPurchase] = useState(true);
  const [packagingIsSale, setPackagingIsSale] = useState(true);
  const [packagingDefaultSale, setPackagingDefaultSale] = useState(false);
  const [packagingDefaultPurchase, setPackagingDefaultPurchase] = useState(false);
  const [addingPackaging, setAddingPackaging] = useState(false);

  const [costPrice, setCostPrice] = useState<number | "">("");
  const [sellingPrice, setSellingPrice] = useState<number | "">("");
  const [retailMargin, setRetailMargin] = useState<number | "">("");
  const [wholesalePrice, setWholesalePrice] = useState<number | "">("");
  const [wholesaleMargin, setWholesaleMargin] = useState<number | "">("");
  const [reorderLevel, setReorderLevel] = useState<number>(5);
  const [initialQty, setInitialQty] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unitNotice, setUnitNotice] = useState<string | null>(null);

  const loadPackaging = async (productId: number) => {
    try {
      const items = await getProductUnits(productId);
      setPackaging(items);
      const drafts: Record<number, EditableUnitRow> = {};
      items.forEach((u) => {
        drafts[u.id] = {
          base_quantity_per_unit: formatQty(u.base_quantity_per_unit),
          purchase_price: u.purchase_price ?? "",
          selling_price: u.selling_price ?? "",
          wholesale_price: u.wholesale_price ?? "",
          barcode: u.barcode ?? "",
          is_purchase_unit: u.is_purchase_unit,
          is_sales_unit: u.is_sales_unit,
          is_default_purchase: u.is_default_purchase,
          is_default_sale: u.is_default_sale,
          is_active: u.is_active,
        };
      });
      setRowDrafts(drafts);
    } catch {
      setPackaging([]);
    }
  };

  useEffect(() => {
    setActiveProduct(product);
  }, [product, open]);

  useEffect(() => {
    getUnits().then(setUnits).catch(() => setUnits([]));
    if (activeProduct) {
      loadPackaging(activeProduct.id);
      setSku(activeProduct.sku);
      setBarcode(activeProduct.barcode ?? "");
      setName(activeProduct.name);
      setDescription(activeProduct.description ?? "");
      setCategoryId(activeProduct.category_id ? String(activeProduct.category_id) : "");
      setUnitOfMeasure(activeProduct.unit_of_measure || "PCS");
      setBaseUnitId(activeProduct.base_unit_id ? String(activeProduct.base_unit_id) : "");
      const cp = Number(activeProduct.cost_price);
      const sp = Number(activeProduct.selling_price);
      setCostPrice(cp);
      setSellingPrice(sp);
      setRetailMargin(cp > 0 ? Number((((sp - cp) / cp) * 100).toFixed(1)) : "");
      setWholesalePrice("");
      setWholesaleMargin("");
      setReorderLevel(activeProduct.reorder_level ?? 5);
      setInitialQty(0);
    } else {
      setPackaging([]);
      setRowDrafts({});
      setSku("");
      setBarcode("");
      setName("");
      setDescription("");
      setCategoryId("");
      setUnitOfMeasure("PCS");
      setBaseUnitId("");
      setCostPrice("");
      setSellingPrice("");
      setRetailMargin("");
      setWholesalePrice("");
      setWholesaleMargin("");
      setReorderLevel(5);
      setInitialQty(0);
    }
    setError(null);
    setUnitNotice(null);
  }, [activeProduct, open]);

  const numCost = Number(costPrice) || 0;
  const numSelling = Number(sellingPrice) || 0;
  const grossProfit = numSelling - numCost;
  const marginPercent = numSelling > 0 ? ((grossProfit / numSelling) * 100).toFixed(1) : "0.0";

  const selectedBaseUnit = units.find((u) => u.id === Number(baseUnitId));
  const baseAllowsFractional = Boolean(selectedBaseUnit?.allows_fractional);

  const submitProduct = async (stayForPackaging = false) => {
    if (!sku.trim() || !name.trim()) return;
    setSaving(true);
    setError(null);

    const basePayload = {
      sku: sku.trim(),
      barcode: barcode.trim() || null,
      name: name.trim(),
      description: description.trim() || null,
      category_id: categoryId ? Number(categoryId) : null,
      unit_of_measure: unitOfMeasure.trim() || "PCS",
      ...(isEdit || !baseUnitId ? {} : { base_unit_id: Number(baseUnitId) }),
      cost_price: Number(costPrice) || 0,
      selling_price: Number(sellingPrice) || 0,
      reorder_level: Number(reorderLevel) || 0,
    };

    try {
      let savedProduct = activeProduct;
      if (activeProduct) {
        savedProduct = await updateProduct(activeProduct.id, basePayload);
        if (wholesalePrice !== "" && Number(wholesalePrice) >= 0) {
          const baseUnit = packaging.find((u) => Number(u.base_quantity_per_unit) === 1);
          if (baseUnit) {
            await updateProductUnit(activeProduct.id, baseUnit.id, {
              wholesale_price: Number(wholesalePrice),
            });
          }
        }
        onSaved();
        onClose();
      } else {
        const created = await createProduct({
          ...basePayload,
          initial_quantity: Math.max(0, Number(initialQty) || 0),
        });
        savedProduct = created;
        if (wholesalePrice !== "" && Number(wholesalePrice) >= 0) {
          const createdUnits = await getProductUnits(created.id);
          const baseUnit = createdUnits.find((u) => Number(u.base_quantity_per_unit) === 1);
          if (baseUnit) {
            await updateProductUnit(created.id, baseUnit.id, {
              wholesale_price: Number(wholesalePrice),
            });
          }
        }
        onSaved();
        if (stayForPackaging) {
          setActiveProduct(savedProduct);
          setUnitNotice("Product saved. Now configure its cartons, packs, and unit prices below.");
        } else {
          onClose();
        }
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitProduct(false);
  };

  const handleAddPackaging = async () => {
    if (!activeProduct || !packagingUnitId || Number(packagingFactor) <= 0) return;
    setAddingPackaging(true);
    setError(null);
    setUnitNotice(null);
    try {
      await addProductUnit(activeProduct.id, {
        unit_id: Number(packagingUnitId),
        base_quantity_per_unit: Number(packagingFactor),
        purchase_price: packagingPurchasePrice ? Number(packagingPurchasePrice) : undefined,
        selling_price: packagingSalePrice ? Number(packagingSalePrice) : undefined,
        wholesale_price: packagingWholesalePrice ? Number(packagingWholesalePrice) : undefined,
        barcode: packagingBarcode.trim() || undefined,
        is_purchase_unit: packagingIsPurchase,
        is_sales_unit: packagingIsSale,
        is_default_purchase: packagingDefaultPurchase,
        is_default_sale: packagingDefaultSale,
      });
      await loadPackaging(activeProduct.id);
      onSaved();
      setPackagingUnitId("");
      setPackagingFactor("");
      setPackagingPurchasePrice("");
      setPackagingSalePrice("");
      setPackagingWholesalePrice("");
      setPackagingBarcode("");
      setPackagingDefaultSale(false);
      setPackagingDefaultPurchase(false);
      setUnitNotice("Packaging unit added.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAddingPackaging(false);
    }
  };

  const updateDraft = (id: number, patch: Partial<EditableUnitRow>) => {
    setRowDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  };

  const handleSaveRow = async (pu: ProductUnit) => {
    if (!activeProduct) return;
    const draft = rowDrafts[pu.id];
    if (!draft) return;
    setSavingRowId(pu.id);
    setError(null);
    setUnitNotice(null);
    try {
      await updateProductUnit(activeProduct.id, pu.id, {
        base_quantity_per_unit: Number(draft.base_quantity_per_unit) > 0 ? Number(draft.base_quantity_per_unit) : undefined,
        purchase_price: draft.purchase_price !== "" ? Number(draft.purchase_price) : undefined,
        selling_price: draft.selling_price !== "" ? Number(draft.selling_price) : undefined,
        wholesale_price: draft.wholesale_price !== "" ? Number(draft.wholesale_price) : undefined,
        barcode: draft.barcode.trim(),
        is_purchase_unit: draft.is_purchase_unit,
        is_sales_unit: draft.is_sales_unit,
        is_default_purchase: draft.is_default_purchase,
        is_default_sale: draft.is_default_sale,
        is_active: draft.is_active,
      });
      await loadPackaging(activeProduct.id);
      onSaved();
      setUnitNotice(`Updated ${pu.unit_name ?? pu.unit_code ?? "unit"} settings.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingRowId(null);
    }
  };

  const newUnitDef = units.find((u) => u.id === Number(packagingUnitId));

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit Product: ${activeProduct?.name}` : "Register New Product"}
      description={
        isEdit
          ? "Update product attributes, base unit pricing, and packaging conversions."
          : "Create an active stock-tracked item in your inventory."
      }
      width="lg"
      footer={
        <>
          <Button variant="outline" size="md" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          {!isEdit && (
            <Button
              variant="outline"
              size="md"
              loading={saving}
              onClick={() => submitProduct(true)}
            >
              Save & Configure Units
            </Button>
          )}
          <Button
            variant="primary"
            size="md"
            loading={saving}
            onClick={handleSubmit}
          >
            {isEdit ? "Update Product" : "Save to Inventory"}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {unitNotice && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
            <Check size={15} className="shrink-0" />
            <span>{unitNotice}</span>
          </div>
        )}

        {/* Section 1: Identification */}
        <div className="space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
            <Tag size={13} className="text-brand-600" />
            <span>Product Identification</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="SKU / Item Code"
              required
              placeholder="e.g. MILK-500"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
            />
            <Input
              label="Barcode (Optional)"
              placeholder="Scan or enter EAN/UPC"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
            />
          </div>

          <Input
            label="Product Name"
            required
            placeholder="e.g. Bottled Water 75cl"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Base Stock Unit
              </label>
              {isEdit ? (
                <div className="min-h-10 flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 px-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {unitOfMeasure} (locked to protect history)
                </div>
              ) : (
                <select
                  value={baseUnitId}
                  onChange={(e) => {
                    setBaseUnitId(e.target.value);
                    const unit = units.find((item) => item.id === Number(e.target.value));
                    setUnitOfMeasure(unit ? unit.code : "PCS");
                  }}
                  className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                >
                  <option value="">Piece (PCS · default)</option>
                  {units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name} ({unit.code})
                    </option>
                  ))}
                </select>
              )}
              <span className="text-[10px] text-slate-400">
                Inventory is always stored in this base unit.
              </span>
            </div>
          </div>
        </div>

        {/* Section 2: Pricing & Margins */}
        <div className="space-y-3.5 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
            <DollarSign size={13} className="text-emerald-600" />
            <span>Base Unit Pricing ({unitOfMeasure})</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label={`Cost Price (₦ / ${unitOfMeasure})`}
              type="number"
              min="0"
              step="0.01"
              required
              placeholder="0.00"
              value={costPrice}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") {
                  setCostPrice("");
                  return;
                }
                const nextCost = Number(raw);
                setCostPrice(nextCost);
                if (retailMargin !== "") {
                  setSellingPrice(Number((nextCost * (1 + Number(retailMargin) / 100)).toFixed(2)));
                } else if (sellingPrice !== "" && nextCost > 0) {
                  setRetailMargin(Number((((Number(sellingPrice) - nextCost) / nextCost) * 100).toFixed(1)));
                }
                if (wholesaleMargin !== "") {
                  setWholesalePrice(Number((nextCost * (1 + Number(wholesaleMargin) / 100)).toFixed(2)));
                } else if (wholesalePrice !== "" && nextCost > 0) {
                  setWholesaleMargin(Number((((Number(wholesalePrice) - nextCost) / nextCost) * 100).toFixed(1)));
                }
              }}
            />
            <Input
              label="Retail Margin %"
              type="number"
              step="0.1"
              placeholder="e.g. 10"
              value={retailMargin}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") {
                  setRetailMargin("");
                  return;
                }
                const m = Number(raw);
                setRetailMargin(m);
                if (costPrice !== "") {
                  setSellingPrice(Number((Number(costPrice) * (1 + m / 100)).toFixed(2)));
                }
              }}
              hint="Auto-fills retail price"
            />
            <Input
              label={`Retail Price (₦ / ${unitOfMeasure})`}
              type="number"
              min="0"
              step="0.01"
              required
              placeholder="0.00"
              value={sellingPrice}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") {
                  setSellingPrice("");
                  return;
                }
                const nextSell = Number(raw);
                setSellingPrice(nextSell);
                if (Number(costPrice) > 0) {
                  setRetailMargin(Number((((nextSell - Number(costPrice)) / Number(costPrice)) * 100).toFixed(1)));
                }
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Wholesale Margin % (Optional)"
              type="number"
              step="0.1"
              placeholder="e.g. 5"
              value={wholesaleMargin}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") {
                  setWholesaleMargin("");
                  return;
                }
                const m = Number(raw);
                setWholesaleMargin(m);
                if (costPrice !== "") {
                  setWholesalePrice(Number((Number(costPrice) * (1 + m / 100)).toFixed(2)));
                }
              }}
              hint="Auto-fills wholesale price"
            />
            <Input
              label={`Wholesale Price (₦ / ${unitOfMeasure})`}
              type="number"
              min="0"
              step="0.01"
              placeholder="Optional"
              value={wholesalePrice}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") {
                  setWholesalePrice("");
                  return;
                }
                const nextW = Number(raw);
                setWholesalePrice(nextW);
                if (Number(costPrice) > 0) {
                  setWholesaleMargin(Number((((nextW - Number(costPrice)) / Number(costPrice)) * 100).toFixed(1)));
                }
              }}
            />
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500">Gross Margin per Base Unit:</span>
            <div className="flex items-center gap-2 font-mono">
              <span className={`font-bold ${grossProfit >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                ₦{grossProfit.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
              </span>
              <span className="text-slate-400">({marginPercent}%)</span>
            </div>
          </div>
        </div>

        {/* Section 3: Inventory & Thresholds */}
        <div className="space-y-3.5 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
            <Layers size={13} className="text-indigo-600" />
            <span>Inventory Tracking</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {!isEdit ? (
              <Input
                label={`Opening Stock Balance (${unitOfMeasure})`}
                type="number"
                min="0"
                step={baseAllowsFractional ? "any" : "1"}
                placeholder="0"
                value={initialQty}
                onChange={(e) => setInitialQty(Number(e.target.value))}
                hint="Initial count placed on shelf"
              />
            ) : (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                <span className="text-slate-500 block mb-0.5">Current Balance:</span>
                <strong className="text-slate-900 dark:text-slate-100 font-mono text-sm">
                  {activeProduct?.stock_display ??
                    `${formatQty(activeProduct?.total_quantity_on_hand)} ${activeProduct?.unit_of_measure}`}
                </strong>
                <p className="text-[10px] text-slate-400 m-0 mt-1">
                  {formatQty(activeProduct?.total_quantity_on_hand)} {activeProduct?.unit_of_measure} total base stock
                </p>
              </div>
            )}

            <Input
              label={`Reorder Alert Level (${unitOfMeasure})`}
              type="number"
              min="0"
              step={baseAllowsFractional ? "any" : "1"}
              placeholder="5"
              value={reorderLevel}
              onChange={(e) => setReorderLevel(Number(e.target.value))}
              hint="Triggers low-stock warning"
            />
          </div>

          <Input
            label="Product Description (Optional)"
            placeholder="Additional package details, location shelf, etc."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {/* Section 4: Packaging, Purchase & Selling Units */}
        {isEdit && (
          <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  <Layers size={13} className="text-brand-600" />
                  <span>Packaging, Purchase & Selling Units</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 mb-0">
                  Set conversion factors, unit-specific retail/wholesale/purchase prices, and the default POS selling unit.
                </p>
              </div>
              <Badge variant="neutral" size="sm">Base: {unitOfMeasure}</Badge>
            </div>

            {/* Existing configured units */}
            <div className="space-y-2.5">
              {packaging.map((pu) => {
                const draft = rowDrafts[pu.id];
                if (!draft) return null;
                const isBase = Number(pu.base_quantity_per_unit) === 1;
                const unitLabel = pu.unit_name ?? units.find((u) => u.id === pu.unit_id)?.name ?? "Unit";
                const unitCode = pu.unit_code ?? units.find((u) => u.id === pu.unit_id)?.code ?? "UNIT";

                return (
                  <div
                    key={pu.id}
                    className={`rounded-xl border p-3 text-xs space-y-2.5 ${
                      draft.is_active
                        ? "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        : "border-slate-200/60 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 opacity-70"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {unitLabel} ({unitCode})
                        </span>
                        <span className="font-mono text-[11px] text-brand-600 dark:text-brand-400 font-semibold">
                          1 {unitLabel} = {draft.base_quantity_per_unit || "?"} {unitOfMeasure}
                        </span>
                        {draft.is_default_sale && <Badge variant="success" size="sm">Default POS</Badge>}
                        {draft.is_default_purchase && <Badge variant="info" size="sm">Default GRN</Badge>}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        loading={savingRowId === pu.id}
                        onClick={() => handleSaveRow(pu)}
                      >
                        Save Unit
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Factor ({unitOfMeasure})</label>
                        <input
                          type="number"
                          min="0.0001"
                          step="any"
                          disabled={isBase}
                          value={draft.base_quantity_per_unit}
                          onChange={(e) => updateDraft(pu.id, { base_quantity_per_unit: e.target.value })}
                          className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-mono disabled:opacity-60"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Purchase (₦)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          value={draft.purchase_price}
                          onChange={(e) => updateDraft(pu.id, { purchase_price: e.target.value })}
                          className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Retail Sell (₦)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          value={draft.selling_price}
                          onChange={(e) => updateDraft(pu.id, { selling_price: e.target.value })}
                          className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Wholesale (₦)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="Optional"
                          value={draft.wholesale_price}
                          onChange={(e) => updateDraft(pu.id, { wholesale_price: e.target.value })}
                          className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Pkg Barcode</label>
                        <input
                          type="text"
                          placeholder="Optional"
                          value={draft.barcode}
                          onChange={(e) => updateDraft(pu.id, { barcode: e.target.value })}
                          className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.is_sales_unit}
                          onChange={(e) =>
                            updateDraft(pu.id, {
                              is_sales_unit: e.target.checked,
                              ...(e.target.checked ? {} : { is_default_sale: false }),
                            })
                          }
                        />
                        Permit Sale
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.is_purchase_unit}
                          onChange={(e) =>
                            updateDraft(pu.id, {
                              is_purchase_unit: e.target.checked,
                              ...(e.target.checked ? {} : { is_default_purchase: false }),
                            })
                          }
                        />
                        Permit Purchase
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-brand-700 dark:text-brand-400">
                        <input
                          type="checkbox"
                          checked={draft.is_default_sale}
                          onChange={(e) =>
                            updateDraft(pu.id, {
                              is_default_sale: e.target.checked,
                              ...(e.target.checked ? { is_sales_unit: true } : {}),
                            })
                          }
                        />
                        Default Selling Unit
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-indigo-700 dark:text-indigo-400">
                        <input
                          type="checkbox"
                          checked={draft.is_default_purchase}
                          onChange={(e) =>
                            updateDraft(pu.id, {
                              is_default_purchase: e.target.checked,
                              ...(e.target.checked ? { is_purchase_unit: true } : {}),
                            })
                          }
                        />
                        Default Purchase Unit
                      </label>
                      {!isBase && (
                        <label className="flex items-center gap-1.5 cursor-pointer ml-auto">
                          <input
                            type="checkbox"
                            checked={draft.is_active}
                            onChange={(e) => updateDraft(pu.id, { is_active: e.target.checked })}
                          />
                          Active
                        </label>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add new packaging unit */}
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 p-3.5 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                <span>Add Packaging / Alternate Unit</span>
                {newUnitDef && Number(packagingFactor) > 0 && (
                  <span className="font-mono text-brand-600 dark:text-brand-400">
                    Preview: 1 {newUnitDef.name} = {packagingFactor} {unitOfMeasure}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={packagingUnitId}
                  onChange={(e) => setPackagingUnitId(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
                >
                  <option value="">Select unit (e.g. Carton)…</option>
                  {units
                    .filter((u) => !packaging.some((p) => p.unit_id === u.id))
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.code})
                      </option>
                    ))}
                </select>
                <Input
                  type="number"
                  min="0.0001"
                  step="any"
                  placeholder={`Qty in ${unitOfMeasure} (e.g. 24)`}
                  value={packagingFactor}
                  onChange={(e) => setPackagingFactor(e.target.value)}
                />
                <Input
                  type="text"
                  placeholder="Pkg barcode (optional)"
                  value={packagingBarcode}
                  onChange={(e) => setPackagingBarcode(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Purchase price (₦)"
                  value={packagingPurchasePrice}
                  onChange={(e) => setPackagingPurchasePrice(e.target.value)}
                />
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Retail selling price (₦)"
                  value={packagingSalePrice}
                  onChange={(e) => setPackagingSalePrice(e.target.value)}
                />
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Wholesale price (₦)"
                  value={packagingWholesalePrice}
                  onChange={(e) => setPackagingWholesalePrice(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={packagingIsSale}
                      onChange={(e) => setPackagingIsSale(e.target.checked)}
                    />
                    Sellable
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={packagingIsPurchase}
                      onChange={(e) => setPackagingIsPurchase(e.target.checked)}
                    />
                    Purchasable
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={packagingDefaultSale}
                      onChange={(e) => setPackagingDefaultSale(e.target.checked)}
                    />
                    Default POS Unit
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={packagingDefaultPurchase}
                      onChange={(e) => setPackagingDefaultPurchase(e.target.checked)}
                    />
                    Default GRN Unit
                  </label>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={handleAddPackaging}
                  loading={addingPackaging}
                  disabled={!packagingUnitId || Number(packagingFactor) <= 0}
                >
                  Add Unit Level
                </Button>
              </div>
            </div>
          </div>
        )}
      </form>
    </Drawer>
  );
}
