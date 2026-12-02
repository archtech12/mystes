import { useState } from "react";
import { createCashbookEntry } from "../../api";
import { Button, Input, Modal } from "../ui";
import { AlertCircle, ArrowDownRight, ArrowUpRight, DollarSign } from "lucide-react";

export interface CashbookEntryModalProps {
  onClose: () => void;
  onDone: () => void;
}

export function CashbookEntryModal({ onClose, onDone }: CashbookEntryModalProps) {
  const [entryType, setEntryType] = useState<"INFLOW" | "OUTFLOW">("OUTFLOW");
  const [category, setCategory] = useState("EXPENSE");
  const [amount, setAmount] = useState<number | "">("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || Number(amount || 0) <= 0) return;

    setSaving(true);
    setError(null);

    try {
      await createCashbookEntry({
        entry_type: entryType,
        category: category.trim() || "GENERAL",
        amount: Number(amount),
        payment_method: paymentMethod,
        reference: reference.trim() || undefined,
        description: description.trim(),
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
      title="Record Cashbook Entry"
      description="Record operational expense vouchers or miscellaneous physical cash receipts."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Direction Toggle */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => {
              setEntryType("OUTFLOW");
              if (category === "DEPOSIT") setCategory("EXPENSE");
            }}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg transition-all ${
              entryType === "OUTFLOW"
                ? "bg-red-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <ArrowUpRight size={14} /> Outflow (Expense)
          </button>
          <button
            type="button"
            onClick={() => {
              setEntryType("INFLOW");
              if (category === "EXPENSE") setCategory("DEPOSIT");
            }}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg transition-all ${
              entryType === "INFLOW"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <ArrowDownRight size={14} /> Inflow (Receipt)
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Amount (₦)"
            type="number"
            min="1"
            step="0.01"
            required
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value === "" ? "" : Number(e.target.value))}
          />

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Payment Method
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500"
            >
              <option value="CASH">Cash</option>
              <option value="TRANSFER">Bank Transfer</option>
              <option value="CARD">POS / Card</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Category Tag"
            required
            placeholder="e.g. FUEL, RENT, UTILITIES"
            value={category}
            onChange={(e) => setCategory(e.target.value.toUpperCase())}
          />
          <Input
            label="Voucher / Reference #"
            placeholder="e.g. VOUCHER-084"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        </div>

        <Input
          label="Transaction Description"
          required
          placeholder="e.g. Generator diesel fuel for afternoon shift"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button variant="outline" size="md" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={saving}
            disabled={saving || !description.trim() || Number(amount || 0) <= 0}
            leftIcon={<DollarSign size={15} />}
          >
            Record Entry
          </Button>
        </div>
      </form>
    </Modal>
  );
}
