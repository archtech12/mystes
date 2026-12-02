import { useState } from "react";
import { createSupplier } from "../../api";
import { Button, Input, Modal } from "../ui";
import { AlertCircle, Building2 } from "lucide-react";

export interface SupplierModalProps {
  onClose: () => void;
  onDone: () => void;
}

export function SupplierModal({ onClose, onDone }: SupplierModalProps) {
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    setError(null);

    try {
      await createSupplier({
        name: name.trim(),
        contact_person: contact.trim() || undefined,
        phone: phone.trim() || undefined,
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
      title="Add Wholesale Supplier"
      description="Register a wholesale vendor to track shipments, receipts, and debts."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Input
          label="Company / Vendor Name"
          required
          placeholder="e.g. Dangote Sugar Wholesale PLC"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Contact Person (Optional)"
            placeholder="e.g. Alhaji Mustapha"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
          />
          <Input
            label="Phone Number"
            placeholder="e.g. +234 803 000 0000"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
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
            disabled={saving || !name.trim()}
            leftIcon={<Building2 size={15} />}
          >
            Save Supplier
          </Button>
        </div>
      </form>
    </Modal>
  );
}
