import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import {
  createCustomer,
  Customer,
  CustomerCategory,
  CustomerStatus,
  updateCustomer,
} from "../../api";
import { Button, Drawer, Input } from "../ui";

interface CustomerDrawerProps {
  open: boolean;
  onClose: () => void;
  editingCustomer?: Customer | null;
  onSaved: (customer: Customer) => void;
}

export function CustomerDrawer({
  open,
  onClose,
  editingCustomer,
  onSaved,
}: CustomerDrawerProps) {
  const isEdit = Boolean(editingCustomer);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [altPhone, setAltPhone] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState<CustomerCategory>("RETAIL");
  const [creditLimit, setCreditLimit] = useState("0");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [status, setStatus] = useState<CustomerStatus>("ACTIVE");
  const [notes, setNotes] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingCustomer) {
      setName(editingCustomer.name);
      setPhone(editingCustomer.phone ?? "");
      setAltPhone(editingCustomer.alt_phone ?? "");
      setAddress(editingCustomer.address ?? "");
      setEmail(editingCustomer.email ?? "");
      setCategory(editingCustomer.category);
      setCreditLimit(String(Number(editingCustomer.credit_limit ?? 0)));
      setOpeningBalance("0");
      setStatus(editingCustomer.status);
      setNotes(editingCustomer.notes ?? "");
    } else {
      setName("");
      setPhone("");
      setAltPhone("");
      setAddress("");
      setEmail("");
      setCategory("RETAIL");
      setCreditLimit("0");
      setOpeningBalance("0");
      setStatus("ACTIVE");
      setNotes("");
    }
  }, [open, editingCustomer]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Customer name is required.");
      return;
    }
    const creditNum = Number(creditLimit) || 0;
    const openNum = Number(openingBalance) || 0;
    if (creditNum < 0 || openNum < 0) {
      setError("Credit limit and opening balance cannot be negative.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      let saved: Customer;
      if (editingCustomer) {
        saved = await updateCustomer(editingCustomer.id, {
          name: name.trim(),
          phone: phone.trim() || undefined,
          alt_phone: altPhone.trim() || undefined,
          address: address.trim() || undefined,
          email: email.trim() || undefined,
          category,
          credit_limit: creditNum,
          status,
          notes: notes.trim() || undefined,
        });
      } else {
        saved = await createCustomer({
          name: name.trim(),
          phone: phone.trim() || undefined,
          alt_phone: altPhone.trim() || undefined,
          address: address.trim() || undefined,
          email: email.trim() || undefined,
          category,
          credit_limit: creditNum,
          opening_balance: openNum,
          status,
          notes: notes.trim() || undefined,
        });
      }
      onSaved(saved);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit Customer (${editingCustomer?.code})` : "Register New Customer"}
      description={
        isEdit
          ? "Update customer contact details, category, or credit limit."
          : "Create a customer account for credit tracking, statements, and loyalty."
      }
      width="lg"
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="customer-form"
            variant="primary"
            loading={saving}
            disabled={saving}
            leftIcon={<UserPlus size={15} />}
          >
            {isEdit ? "Save Changes" : "Register Customer"}
          </Button>
        </>
      }
    >
      <form id="customer-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs text-red-700 dark:text-red-300 font-medium">
            {error}
          </div>
        )}

        <Input
          label="Customer / Business Name *"
          placeholder="e.g. Alhaji Musa Trading Co."
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          autoFocus
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Phone Number"
            placeholder="0803 000 0000"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            hint="Used for duplicate detection"
          />
          <Input
            label="Alternative Phone"
            placeholder="Optional backup line"
            value={altPhone}
            onChange={(e) => setAltPhone(e.target.value)}
          />
        </div>

        <Input
          label="Address"
          placeholder="Shop or delivery address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Email Address"
            type="email"
            placeholder="customer@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Customer Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CustomerCategory)}
              className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500"
            >
              <option value="RETAIL">Retail</option>
              <option value="WHOLESALE">Wholesale</option>
              <option value="VIP">VIP / Key Account</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <Input
            label="Credit Limit (₦)"
            type="number"
            min="0"
            step="100"
            value={creditLimit}
            onChange={(e) => setCreditLimit(e.target.value)}
            hint="0 = No preset credit cap"
          />

          {!isEdit ? (
            <Input
              label="Opening Balance Owed (₦)"
              type="number"
              min="0"
              step="100"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
              hint="Recorded as an auditable ledger entry"
            />
          ) : (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Account Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CustomerStatus)}
                className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500"
              >
                <option value="ACTIVE">Active</option>
                <option value="SUSPENDED">Suspended (No Credit)</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Account Notes
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Delivery instructions, credit terms, or remarks…"
            className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500 resize-none"
          />
        </div>
      </form>
    </Drawer>
  );
}
