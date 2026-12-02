import { useEffect, useState } from "react";
import { ArrowRight, Banknote, CreditCard, Landmark } from "lucide-react";
import { Customer, CustomerPayment, recordCustomerPayment } from "../../api";
import { Button, Input, Modal } from "../ui";

interface RecordPaymentModalProps {
  open: boolean;
  onClose: () => void;
  customer: Customer | null;
  onSuccess: (payment: CustomerPayment) => void;
}

function fmt(val: number | string | undefined | null): string {
  return `₦${Number(val ?? 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function RecordPaymentModal({
  open,
  onClose,
  customer,
  onSuccess,
}: RecordPaymentModalProps) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"CASH" | "TRANSFER" | "CARD">("CASH");
  const [reference, setReference] = useState("");
  const [bankDetails, setBankDetails] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !customer) return;
    const owed = Number(customer.outstanding_balance) || 0;
    setAmount(owed > 0 ? String(owed) : "");
    setMethod("CASH");
    setReference("");
    setBankDetails("");
    setNotes("");
    setError(null);
  }, [open, customer]);

  if (!customer) return null;

  const currentDebt = Number(customer.outstanding_balance) || 0;
  const payNum = Number(amount) || 0;
  const projectedBalance = currentDebt - payNum;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (payNum <= 0) {
      setError("Payment amount must be greater than zero.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payment = await recordCustomerPayment(customer.id, {
        amount: payNum,
        payment_method: method,
        reference: reference.trim() || undefined,
        bank_details: bankDetails.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      onSuccess(payment);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Record Payment — ${customer.name}`}
      description={`Account Code: ${customer.code} • Reduces customer debt & posts inflow to Cashbook`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Live Balance Projection */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
          <div>
            <span className="text-slate-500 block">Current Debt</span>
            <strong className="text-sm text-rose-600 dark:text-rose-400 tabular-nums">
              {fmt(currentDebt)}
            </strong>
          </div>
          <ArrowRight size={16} className="text-slate-400" />
          <div>
            <span className="text-slate-500 block">Payment</span>
            <strong className="text-sm text-emerald-600 dark:text-emerald-400 tabular-nums">
              -{fmt(payNum)}
            </strong>
          </div>
          <ArrowRight size={16} className="text-slate-400" />
          <div className="text-right">
            <span className="text-slate-500 block">New Balance</span>
            <strong
              className={`text-sm tabular-nums ${
                projectedBalance > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {fmt(projectedBalance)}
            </strong>
          </div>
        </div>

        <Input
          label="Amount Received (₦) *"
          type="number"
          min="1"
          step="any"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
          autoFocus
        />

        {/* Payment Method Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
            Payment Method
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "CASH", label: "Cash", icon: Banknote },
                { id: "TRANSFER", label: "Transfer", icon: Landmark },
                { id: "CARD", label: "POS Card", icon: CreditCard },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMethod(id)}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                  method === id
                    ? "bg-brand-600 text-white border-brand-600 shadow-xs"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Payment Reference"
            placeholder="Auto-generated if blank"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
          <Input
            label="Bank / Transfer Details"
            placeholder="e.g. GTBank / Teller #104"
            value={bankDetails}
            onChange={(e) => setBankDetails(e.target.value)}
          />
        </div>

        <Input
          label="Notes"
          placeholder="e.g. Part settlement for November invoices"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving} disabled={saving}>
            Confirm &amp; Post Payment
          </Button>
        </div>
      </form>
    </Modal>
  );
}
