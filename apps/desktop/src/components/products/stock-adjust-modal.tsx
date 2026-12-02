import { useEffect, useState } from "react";
import { getProductUnits, getUnits, Product, ProductUnit, recordStockMovement, Unit } from "../../api";
import { allowsFractionalUnit, formatQty, getUnitCode, getUnitLabel } from "../../utils/uom";
import { Button, Input, Modal } from "../ui";
import { AlertCircle, ArrowRight } from "lucide-react";

export interface StockAdjustModalProps {
  product: Product;
  onClose: () => void;
  onDone: () => void;
}

export function StockAdjustModal({ product, onClose, onDone }: StockAdjustModalProps) {
  const [delta, setDelta] = useState<number>(0);
  const [type, setType] = useState<"ADJUSTMENT" | "RECEIPT" | "RETURN">("ADJUSTMENT");
  const [productUnits, setProductUnits] = useState<ProductUnit[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<number | "">("");
  const [unitCost, setUnitCost] = useState<string>(product.cost_price);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getProductUnits(product.id), getUnits()])
      .then(([pus, allUnits]) => {
        const active = pus.filter((u) => u.is_active);
        setProductUnits(active);
        setUnits(allUnits);
        const base = active.find((u) => Number(u.base_quantity_per_unit) === 1) ?? active[0];
        if (base) setSelectedUnitId(base.id);
      })
      .catch(() => undefined);
  }, [product.id]);

  const selectedUnit = productUnits.find((u) => u.id === selectedUnitId);
  const factor = Number(selectedUnit?.base_quantity_per_unit ?? 1);
  const allowFrac = allowsFractionalUnit(selectedUnit, units);
  const unitCode = getUnitCode(selectedUnit, units, product.unit_of_measure);

  const currentStock = Number(product.total_quantity_on_hand);
  const normalizedDelta = Number(((Number(delta) || 0) * factor).toFixed(6));
  const projectedStock = Number((currentStock + normalizedDelta).toFixed(6));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delta || delta === 0) {
      setError("Please specify a non-zero quantity change.");
      return;
    }
    if (projectedStock < 0) {
      setError("Adjustment cannot reduce stock balance below zero.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await recordStockMovement({
        product_id: product.id,
        movement_type: type,
        quantity_delta: normalizedDelta,
        product_unit_id: selectedUnit ? selectedUnit.id : undefined,
        transaction_quantity: selectedUnit ? Math.abs(Number(delta)) : undefined,
        unit_cost: unitCost ? Number(unitCost) : undefined,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      onDone();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={true}
      onClose={onClose}
      title={`Adjust Stock: ${product.name}`}
      description={`Record an auditable inventory change for SKU: ${product.sku}`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Live Balance Projection */}
        <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
          <div>
            <span className="text-slate-400 block text-[10px] uppercase font-bold">Current</span>
            <span className="font-mono font-bold text-sm text-slate-800 dark:text-slate-200">
              {formatQty(currentStock)} {product.unit_of_measure}
            </span>
          </div>
          <ArrowRight size={16} className="text-slate-400" />
          <div>
            <span className="text-slate-400 block text-[10px] uppercase font-bold">Base Change</span>
            <span
              className={`font-mono font-bold text-sm ${
                normalizedDelta > 0 ? "text-emerald-600" : normalizedDelta < 0 ? "text-red-500" : "text-slate-500"
              }`}
            >
              {normalizedDelta > 0 ? `+${formatQty(normalizedDelta)}` : formatQty(normalizedDelta)}{" "}
              {product.unit_of_measure}
            </span>
          </div>
          <ArrowRight size={16} className="text-slate-400" />
          <div>
            <span className="text-slate-400 block text-[10px] uppercase font-bold">Projected</span>
            <span
              className={`font-mono font-bold text-sm ${
                projectedStock < 0 ? "text-red-600 font-black" : "text-brand-600 dark:text-brand-400"
              }`}
            >
              {formatQty(projectedStock)} {product.unit_of_measure}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Adjustment Reason
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as any)}
              className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="ADJUSTMENT">Manual Stock Count / Physical Audit</option>
              <option value="RECEIPT">Unrecorded Stock Intake (Receipt)</option>
              <option value="RETURN">Customer Return / Restock</option>
            </select>
          </div>

          {productUnits.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Transaction Unit
              </label>
              <select
                value={selectedUnitId}
                onChange={(e) => setSelectedUnitId(e.target.value ? Number(e.target.value) : "")}
                className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              >
                {productUnits.map((pu) => (
                  <option key={pu.id} value={pu.id}>
                    {getUnitLabel(pu, units)} ({formatQty(pu.base_quantity_per_unit)} {product.unit_of_measure})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label={`Quantity (${unitCode})`}
            required
            type="number"
            step={allowFrac ? "any" : "1"}
            value={delta || ""}
            placeholder="e.g. 5 or -2"
            onChange={(e) => setDelta(Number(e.target.value))}
            hint={
              factor !== 1
                ? `= ${normalizedDelta > 0 ? "+" : ""}${formatQty(normalizedDelta)} ${product.unit_of_measure}`
                : "Positive to add, negative to reduce"
            }
          />
          <Input
            label={`Base Unit Cost (₦/${product.unit_of_measure})`}
            type="number"
            min="0"
            step="0.01"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
            hint="Used for WAC valuation"
          />
        </div>

        <Input
          label="Audit Reference (Optional)"
          placeholder="e.g. AUDIT-2026-Q4"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
        />

        <Input
          label="Internal Notes"
          placeholder="e.g. Broken packages discovered during shelf audit"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button variant="outline" size="md" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" size="md" loading={saving} disabled={delta === 0 || saving}>
            Confirm Movement
          </Button>
        </div>
      </form>
    </Modal>
  );
}
