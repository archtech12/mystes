import { useState } from "react";
import { Category, createCategory } from "../../api";
import { Button, Input, Modal } from "../ui";
import { AlertCircle, Plus, Tag } from "lucide-react";

export interface CategoryModalProps {
  categories: Category[];
  onClose: () => void;
  onCreated: () => void;
}

export function CategoryModal({ categories, onClose, onCreated }: CategoryModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    setError(null);

    try {
      await createCategory(name.trim(), description.trim() || undefined);
      setName("");
      setDescription("");
      onCreated();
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
      title="Product Categories"
      description="Organize your catalogue lines for fast cashier lookup and stock reporting."
      maxWidth="md"
    >
      <div className="space-y-5">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Add Category Form */}
        <form onSubmit={handleSubmit} className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 uppercase tracking-wider">
            <Plus size={14} className="text-brand-600" /> Add New Category
          </span>
          <Input
            placeholder="Category name (e.g. Beverages, Confectionery)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Input
            placeholder="Optional description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={saving}
              disabled={saving || !name.trim()}
            >
              Add Category
            </Button>
          </div>
        </form>

        {/* Existing Categories List */}
        <div className="space-y-2">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
            Existing Categories ({categories.length})
          </span>
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
            {categories.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                No categories registered yet.
              </div>
            ) : (
              categories.map((c) => (
                <div key={c.id} className="p-3 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <Tag size={14} className="text-slate-400" />
                    <div>
                      <strong className="text-slate-900 dark:text-slate-100 block">
                        {c.name}
                      </strong>
                      {c.description && (
                        <span className="text-slate-400 text-[11px] block">{c.description}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
          <Button variant="outline" size="md" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
