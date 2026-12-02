import { useEffect, useState } from "react";
import { AlertCircle, Plus, Trash2 } from "lucide-react";
import { getProductUnits, getUnits, Product, ProductUnit, receiveGoods, Supplier, Unit } from "../../api";
import {
  allowsFractionalUnit,
  formatQty,
  getActivePurchaseUnits,
  getDefaultPurchaseUnitId,
  getUnitCode,
  getUnitLabel,
  getUnitPurchaseCost,
} from "../../utils/uom";
import { Button, Input, Modal } from "../ui";

export interface ReceiveGoodsModalProps {
  products: Product[];
  suppliers: Supplier[];
  onClose: () => void;
  onDone: () => void;
}

interface GrnLineItem {
  product_id: number;
  product_unit_id?: number;
  quantity_received: number;
  unit_cost: number;
}

export function ReceiveGoodsModal({
  products,
  suppliers,
  onClose,
  onDone,
}: ReceiveGoodsModalProps) {
  const [supplierId, setSupplierId] = useState<number>(suppliers[0]?.id ?? 0);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [lines, setLines] = useState<GrnLineItem[]>([
    {
      product_id: products[0]?.id ?? 0,
      product_unit_id: products[0]?.default_purchase_unit_id ?? undefined,
      quantity_received: 1,
      unit_cost: Number(products[0]?.cost_price ?? 0),
    },
  ]);
  const [amountPaid, setAmountPaid] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [units, setUnits] = useState<Unit[]>([]);
  const [productUnits, setProductUnits] = useState<Record<number, ProductUnit[]>>({});

  useEffect(() => {
    getUnits().then(setUnits).catch(() => setUnits([]));
  }, []);

  useEffect(() => {
    const ids = [...new Set(lines.map((line) => line.product_id).filter(Boolean))];
    ids.forEach((id) => {
      if (productUnits[id]) return;
      getProductUnits(id)
        .then((items) => {
          setProductUnits((current) => ({ ...current, [id]: items }));
          const prod = products.find((p) => p.id === id);
          if (!prod) return;
          const defUnitId = getDefaultPurchaseUnitId(prod, items);
          const defUnit = items.find((u) => u.id === defUnitId);
          setLines((prev) =>
            prev.map((l) => {
              if (l.product_id !== id || l.product_unit_id !== undefined) return l;
              return {
                ...l,
                product_unit_id: defUnitId,
                unit_cost: defUnit ? getUnitPurchaseCost(prod, defUnit) : l.unit_cost,
              };
            })
          );
        })
        .catch(() => undefined);
    });
  }, [lines, productUnits, products]);

  const addLine = () => {
    const first = products[0];
    if (!first) return;
    const pUnits = productUnits[first.id];
    const defUnitId = getDefaultPurchaseUnitId(first, pUnits);
    const defUnit = pUnits?.find((u) => u.id === defUnitId);
    setLines((prev) => [
      ...prev,
      {
        product_id: first.id,
        product_unit_id: defUnitId,
        quantity_received: 1,
        unit_cost: defUnit ? getUnitPurchaseCost(first, defUnit) : Number(first.cost_price),
      },
    ]);
  };

  const updateLine = (idx: number, patch: Partial<GrnLineItem>) => {
    setLines((prev) => prev.map((line, i) => (i === idx ? { ...line, ...patch } : line)));
  };

  const removeLine = (idx: number) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const totalCost = lines.reduce(
    (sum, l) => sum + Number(l.quantity_received || 0) * Number(l.unit_cost || 0),
    0,
  );
  const balanceDue = Math.max(0, totalCost - Number(amountPaid || 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.some((l) => l.quantity_received <= 0)) {
      setError("Received quantities must be greater than zero.");
      return;
    }
    if (amountPaid > totalCost) {
      setError("Intake payment cannot exceed total shipment cost.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await receiveGoods({
        supplier_id: supplierId,
        invoice_number: invoiceNumber.trim() || undefined,
        items: lines,
        amount_paid: Number(amountPaid || 0),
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
      title="Receive Wholesale Goods (GRN)"
      description="Record delivered stock in configured purchase units and update supplier accounts."
      maxWidth="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Supplier & Waybill Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Supplier / Vendor <span className="text-red-500">*</span>
            </label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(Number(e.target.value))}
              className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-semibold rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (Debt: ₦{Number(s.outstanding_balance).toLocaleString()})
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Supplier Invoice / Waybill #"
            placeholder="e.g. INV-2026-0042"
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
          />
        </div>

        {/* Line Items Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Shipment Line Items ({lines.length})
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addLine}
              leftIcon={<Plus size={13} />}
            >
              Add Item Line
            </Button>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500 font-semibold uppercase tracking-wider sticky top-0">
                    <th className="py-2.5 px-3">Product SKU</th>
                    <th className="py-2.5 px-3 w-48">Purchase Unit & Qty</th>
                    <th className="py-2.5 px-3 w-32">Unit Cost (₦)</th>
                    <th className="py-2.5 px-3 text-right">Line Total</th>
                    <th className="py-2.5 px-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lines.map((line, idx) => {
                    const product = products.find((p) => p.id === line.product_id);
                    const pUnits = productUnits[line.product_id] ?? [];
                    const purchaseOptions = getActivePurchaseUnits(pUnits);
                    const selectedUnit = pUnits.find((u) => u.id === line.product_unit_id);
                    const factor = Number(selectedUnit?.base_quantity_per_unit ?? 1);
                    const allowFrac = allowsFractionalUnit(selectedUnit, units);
                    const baseAdded = Number((Number(line.quantity_received || 0) * factor).toFixed(4));
                    const lineTotal = Number(line.quantity_received) * Number(line.unit_cost);

                    return (
                      <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        {/* Product Dropdown */}
                        <td className="py-2 px-3">
                          <select
                            value={line.product_id}
                            onChange={(e) => {
                              const pid = Number(e.target.value);
                              const p = products.find((item) => item.id === pid);
                              const nextUnits = productUnits[pid];
                              const defId = p ? getDefaultPurchaseUnitId(p, nextUnits) : undefined;
                              const defUnit = nextUnits?.find((u) => u.id === defId);
                              updateLine(idx, {
                                product_id: pid,
                                product_unit_id: defId,
                                unit_cost: p
                                  ? defUnit
                                    ? getUnitPurchaseCost(p, defUnit)
                                    : Number(p.cost_price)
                                  : line.unit_cost,
                              });
                            }}
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs rounded py-1 px-2 focus:outline-none"
                          >
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.sku})
                              </option>
                            ))}
                          </select>
                        </td>

                        {/* Unit and quantity */}
                        <td className="py-2 px-3">
                          <div className="flex gap-1">
                            <select
                              value={line.product_unit_id ?? ""}
                              onChange={(e) => {
                                const nextId = e.target.value ? Number(e.target.value) : undefined;
                                const nextPu = pUnits.find((u) => u.id === nextId);
                                updateLine(idx, {
                                  product_unit_id: nextId,
                                  unit_cost: product
                                    ? getUnitPurchaseCost(product, nextPu)
                                    : line.unit_cost,
                                });
                              }}
                              className="max-w-28 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs rounded py-1 px-1"
                            >
                              {purchaseOptions.length === 0 ? (
                                <option value="">{product?.unit_of_measure ?? "Base"}</option>
                              ) : (
                                purchaseOptions.map((item) => (
                                  <option key={item.id} value={item.id}>
                                    {getUnitLabel(item, units)} ({formatQty(item.base_quantity_per_unit)}x)
                                  </option>
                                ))
                              )}
                            </select>
                            <input
                              type="number"
                              min={allowFrac ? "0.01" : "1"}
                              step={allowFrac ? "any" : "1"}
                              value={line.quantity_received}
                              onChange={(e) =>
                                updateLine(idx, { quantity_received: Math.max(0.01, Number(e.target.value)) })
                              }
                              className="min-w-0 flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs rounded py-1 px-2 font-mono text-center font-bold"
                            />
                          </div>
                          {product && (
                            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
                              +{formatQty(baseAdded)} {product.unit_of_measure} ({getUnitCode(selectedUnit, units, product.unit_of_measure)})
                            </div>
                          )}
                        </td>

                        {/* Unit Cost */}
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={line.unit_cost}
                            onChange={(e) =>
                              updateLine(idx, { unit_cost: Math.max(0, Number(e.target.value)) })
                            }
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs rounded py-1 px-2 font-mono text-right"
                          />
                        </td>

                        {/* Line Total */}
                        <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-slate-800 dark:text-slate-200">
                          ₦{lineTotal.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                        </td>

                        {/* Remove Action */}
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeLine(idx)}
                            disabled={lines.length === 1}
                            className="p-1 rounded text-slate-400 hover:text-red-500 disabled:opacity-30"
                            title="Remove line"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Financial Summary & Payment */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex justify-between items-center text-xs">
            <span className="text-slate-500 font-semibold">Total Shipment Cost</span>
            <span className="font-mono font-black text-base text-slate-900 dark:text-slate-100">
              ₦{totalCost.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
            <Input
              label="Amount Paid on Delivery (₦)"
              type="number"
              min="0"
              step="0.01"
              max={totalCost}
              value={amountPaid}
              onChange={(e) => setAmountPaid(Math.max(0, Number(e.target.value)))}
            />
            <div className="flex flex-col justify-center p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
              <span className="text-slate-400 text-[10px] font-bold uppercase">Balance Added to Supplier Debt</span>
              <span className={`font-mono font-bold text-sm ${balanceDue > 0 ? "text-amber-600" : "text-emerald-600"}`}>
                ₦{balanceDue.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <Button variant="outline" size="md" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" loading={saving}>
            Post GRN & Update Stock
          </Button>
        </div>
      </form>
    </Modal>
  );
}
