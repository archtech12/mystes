import { useState } from "react";
import { recordSupplierPayment, Supplier } from "../../api";
import { Button, Input, Modal } from "../ui";
import { AlertCircle, ArrowRight, Banknote } from "lucide-react";

export interface PaySupplierModalProps {
  supplier: Supplier;
  onClose: () => void;
  onDone: () => void;
}

export function PaySupplierModal({ supplier, onClose, onDone }: PaySupplierModalProps) {
  const currentDebt = Number(supplier.outstanding_balance || 0);
  const [amount, setAmount] = useState<number>(currentDebt);
  const [method, setMethod] = useState("TRANSFER");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remainingBalance = Math.max(0, currentDebt - Number(amount || 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) {
      setError("Payment amount must be greater than zero.");
      return;
    }
    if (amount > currentDebt) {
      setError("Payment amount cannot exceed current outstanding balance.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await recordSupplierPayment({
        supplier_id: supplier.id,
        amount: Number(amount),
        payment_method: method,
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
      title={`Pay Supplier: ${supplier.name}`}
      description="Record a debt settlement payment from cashbook funds."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Debt settlement visualization */}
        <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
          <div>
            <span className="text-slate-400 block text-[10px] uppercase font-bold">
              Outstanding Debt
            </span>
            <span className="font-mono font-bold text-sm text-red-600">
              ₦{currentDebt.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
            </span>
          </div>
          <ArrowRight size={16} className="text-slate-400" />
          <div>
            <span className="text-slate-400 block text-[10px] uppercase font-bold">
              Paying Now
            </span>
            <span className="font-mono font-bold text-sm text-emerald-600">
              ₦{Number(amount || 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}
            </span>
          </div>
          <ArrowRight size={16} className="text-slate-400" />
          <div>
            <span className="text-slate-400 block text-[10px] uppercase font-bold">
              Balance After
            </span>
            <span className="font-mono font-bold text-sm text-slate-800 dark:text-slate-200">
              ₦{remainingBalance.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Payment Amount (₦)"
            type="number"
            min="1"
            max={currentDebt}
            step="0.01"
            required
            value={amount || ""}
            onChange={(e) => setAmount(Number(e.target.value))}
          />

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Payment Method
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500"
            >
              <option value="TRANSFER">Bank Transfer</option>
              <option value="CASH">Cash Payment</option>
              <option value="CHEQUE">Bank Cheque</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button variant="outline" size="md" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={saving}
            disabled={saving || amount <= 0}
            leftIcon={<Banknote size={15} />}
          >
            Record Payment
          </Button>
        </div>
      </form>
    </Modal>
  );
}
