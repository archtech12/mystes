import { useEffect, useState } from "react";
import { AlertCircle, Info, RotateCcw } from "lucide-react";
import {
  getProductUnits,
  getUnits,
  Order,
  ProductUnit,
  returnOrderItems,
  Unit,
} from "../../api";
import { allowsFractionalUnit, formatQty, getUnitLabel } from "../../utils/uom";
import { Button, Input, Modal } from "../ui";

function fmt(value: string | number | null | undefined): string {
  return `₦${Number(value ?? 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function SalesReturnModal({
  order,
  onClose,
  onDone,
}: {
  order: Order;
  onClose: () => void;
  onDone: () => void;
}) {
  const [units, setUnits] = useState<Unit[]>([]);
  const [productUnits, setProductUnits] = useState<Record<number, ProductUnit[]>>({});
  const [selectedProductId, setSelectedProductId] = useState<number>(order.items[0]?.product_id ?? 0);
  const [selectedUnitId, setSelectedUnitId] = useState<number | undefined>(
    order.items[0]?.product_unit_id ?? undefined,
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [reason, setReason] = useState("");
  const [refundMethod, setRefundMethod] = useState<"CASH" | "CARD" | "TRANSFER">("CASH");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getUnits().then(setUnits).catch(() => setUnits([]));
    const pids = [...new Set(order.items.map((i) => i.product_id))];
    pids.forEach((pid) => {
      getProductUnits(pid)
        .then((items) => setProductUnits((prev) => ({ ...prev, [pid]: items })))
        .catch(() => undefined);
    });
  }, [order]);

  const activeUnits = (productUnits[selectedProductId] ?? []).filter((u) => u.is_active);
  const currentUnit = activeUnits.find((u) => u.id === selectedUnitId);
  const allowFrac = allowsFractionalUnit(currentUnit, units);
  const orderItem = order.items.find((i) => i.product_id === selectedProductId);
  const orderTotal = Number(order.total_amount) || 0;
  const balanceDue = Number(order.balance_due ?? 0) || 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId || quantity <= 0) return;
    setSaving(true);
    setError(null);
    try {
      await returnOrderItems(order.receipt_number, {
        items: [
          {
            product_id: selectedProductId,
            product_unit_id: selectedUnitId,
            quantity,
          },
        ],
        reason: reason.trim() || "Customer return",
        refund_method: refundMethod,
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
      title={`Process Return: ${order.receipt_number}`}
      description="Return sold items in any permitted unit. Stock and cashbook/ledger balances adjust in base units."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="p-3 rounded-lg bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/50 flex items-start gap-2 text-xs text-sky-700 dark:text-sky-300">
          <Info size={15} className="shrink-0 mt-0.5" />
          <span>
            Refunds are based on the discounted amount actually charged ({fmt(orderTotal)}), not
            the list price.
            {balanceDue > 0 && (
              <>
                {" "}
                The {fmt(balanceDue)} unpaid balance is credited before any cash is paid out.
              </>
            )}
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Item to Return
          </label>
          <select
            value={selectedProductId}
            onChange={(e) => {
              const pid = Number(e.target.value);
              const oi = order.items.find((i) => i.product_id === pid);
              setSelectedProductId(pid);
              setSelectedUnitId(oi?.product_unit_id ?? undefined);
              setQuantity(1);
            }}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold"
          >
            {order.items.map((oi) => (
              <option key={oi.id} value={oi.product_id}>
                {oi.product_name} — Sold: {formatQty(oi.transaction_quantity ?? oi.quantity)}{" "}
                {oi.transaction_unit_code ?? ""}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Return Unit
            </label>
            <select
              value={selectedUnitId ?? ""}
              onChange={(e) => setSelectedUnitId(e.target.value ? Number(e.target.value) : undefined)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold"
            >
              {activeUnits.length === 0 ? (
                <option value="">{orderItem?.transaction_unit_code ?? "Base Unit"}</option>
              ) : (
                activeUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {getUnitLabel(u, units)} ({formatQty(u.base_quantity_per_unit)}x)
                  </option>
                ))
              )}
            </select>
          </div>

          <Input
            label="Return Quantity"
            type="number"
            min={allowFrac ? "0.01" : "1"}
            step={allowFrac ? "any" : "1"}
            value={quantity}
            onChange={(e) => setQuantity(Math.max(0.01, Number(e.target.value)))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Refund Method
            </label>
            <select
              value={refundMethod}
              onChange={(e) => setRefundMethod(e.target.value as "CASH" | "CARD" | "TRANSFER")}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold"
            >
              <option value="CASH">Cash Refund</option>
              <option value="TRANSFER">Bank Transfer</option>
              <option value="CARD">Card Reversal</option>
            </select>
          </div>

          <Input
            label="Return Reason"
            placeholder="e.g. Damaged seal / Wrong size"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <Button variant="outline" size="md" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" loading={saving} leftIcon={<RotateCcw size={14} />}>
            Confirm Return
          </Button>
        </div>
      </form>
    </Modal>
  );
}
