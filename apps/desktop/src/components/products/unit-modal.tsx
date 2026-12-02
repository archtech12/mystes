import { useEffect, useState } from "react";
import { Check, Edit3, Power, X } from "lucide-react";
import { createUnit, getUnits, Unit, updateUnit, updateUnitStatus } from "../../api";
import { Badge, Button, Input, Modal } from "../ui";

const DIMENSIONS = [
  { value: "COUNT", label: "Count / Packaging (PCS, Carton, Pack, Tray)" },
  { value: "MASS", label: "Weight / Mass (kg, g)" },
  { value: "VOLUME", label: "Volume (L, ml)" },
  { value: "LENGTH", label: "Length (m, cm)" },
];

export function UnitModal({
  units: initialUnits,
  onClose,
  onCreated,
}: {
  units: Unit[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [units, setUnits] = useState<Unit[]>(initialUnits);
  const [showInactive, setShowInactive] = useState(true);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [dimension, setDimension] = useState("COUNT");
  const [fractional, setFractional] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editFractional, setEditFractional] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reloadUnits = async () => {
    try {
      const fresh = await getUnits(true);
      setUnits(fresh);
    } catch {
      // keep existing
    }
  };

  useEffect(() => {
    reloadUnits();
  }, []);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !code.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await createUnit({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        dimension,
        allows_fractional: fractional,
      });
      await reloadUnits();
      onCreated();
      setName("");
      setCode("");
      setFractional(false);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async (unitId: number) => {
    if (!editName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await updateUnit(unitId, { name: editName.trim(), allows_fractional: editFractional });
      await reloadUnits();
      onCreated();
      setEditingId(null);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (unit: Unit) => {
    setError(null);
    try {
      await updateUnitStatus(unit.id, !unit.is_active);
      await reloadUnits();
      onCreated();
    } catch (reason) {
      setError((reason as Error).message);
    }
  };

  const visibleUnits = showInactive ? units : units.filter((u) => u.is_active);

  return (
    <Modal
      open
      onClose={onClose}
      title="Global Unit Library"
      description="Reusable packaging and measurement units. Configure product-specific conversions and prices inside each product."
      maxWidth="lg"
    >
      <div className="space-y-4">
        <form
          onSubmit={save}
          className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5"
        >
          <Input
            label="Unit Name"
            placeholder="e.g. Tray, Sachet, Quality"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            label="Short Code"
            placeholder="e.g. TRAY"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Dimension
            </label>
            <select
              value={dimension}
              onChange={(e) => {
                setDimension(e.target.value);
                if (e.target.value !== "COUNT") setFractional(true);
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              {DIMENSIONS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={fractional}
                onChange={(e) => setFractional(e.target.checked)}
              />
              Allow decimals
            </label>
            <Button
              type="submit"
              size="sm"
              variant="primary"
              loading={saving}
              disabled={!name.trim() || !code.trim()}
            >
              Add Unit
            </Button>
          </div>
        </form>

        {error && (
          <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            {visibleUnits.length} unit{visibleUnits.length === 1 ? "" : "s"} shown (existing
            units are deactivated safely rather than deleted so history stays valid)
          </span>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
            />
            Show inactive
          </label>
        </div>

        <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {visibleUnits.map((unit) => {
            const isEditing = editingId === unit.id;
            return (
              <div
                key={unit.id}
                className={`flex items-center justify-between gap-3 p-2.5 text-xs ${
                  !unit.is_active ? "opacity-55 bg-slate-50/70 dark:bg-slate-900/40" : ""
                }`}
              >
                {isEditing ? (
                  <div className="flex-1 flex flex-wrap items-center gap-2">
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-semibold"
                    />
                    <span className="font-mono text-slate-400">({unit.code})</span>
                    <label className="flex items-center gap-1 text-[11px] text-slate-500">
                      <input
                        type="checkbox"
                        checked={editFractional}
                        onChange={(e) => setEditFractional(e.target.checked)}
                      />
                      Fractional
                    </label>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {unit.name}
                    </span>
                    <span className="font-mono text-slate-400">({unit.code})</span>
                    <Badge variant="neutral" size="sm">
                      {unit.dimension}
                    </Badge>
                    {unit.allows_fractional && (
                      <Badge variant="info" size="sm">
                        Decimal
                      </Badge>
                    )}
                    {!unit.is_active && (
                      <Badge variant="warning" size="sm">
                        Inactive
                      </Badge>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1 shrink-0">
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        onClick={() => saveEdit(unit.id)}
                        className="p-1 rounded text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                        title="Save unit"
                      >
                        <Check size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="p-1 rounded text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Cancel"
                      >
                        <X size={14} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(unit.id);
                          setEditName(unit.name);
                          setEditFractional(unit.allows_fractional);
                        }}
                        className="p-1.5 rounded text-slate-400 hover:text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Edit unit"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStatus(unit)}
                        className={`p-1.5 rounded ${
                          unit.is_active
                            ? "text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                            : "text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                        }`}
                        title={unit.is_active ? "Deactivate unit" : "Reactivate unit"}
                      >
                        <Power size={13} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
