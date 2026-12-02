import { Product, StockMovement } from "../../api";
import { formatQty } from "../../utils/uom";
import { Badge, Button, Modal } from "../ui";
import { LoadingState } from "../../ui";

export interface MovementHistoryModalProps {
  product: Product;
  movements: StockMovement[] | null;
  onClose: () => void;
}

export function MovementHistoryModal({
  product,
  movements,
  onClose,
}: MovementHistoryModalProps) {
  return (
    <Modal
      open={true}
      onClose={onClose}
      title={`Stock Ledger: ${product.name}`}
      description={`Audited movement history for SKU: ${product.sku} · Current: ${product.stock_display ?? `${formatQty(product.total_quantity_on_hand)} ${product.unit_of_measure}`}`}
      maxWidth="xl"
    >
      <div className="space-y-4">
        {!movements ? (
          <div className="py-8">
            <LoadingState label="Retrieving movement ledger…" />
          </div>
        ) : movements.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs">
            No stock movements have been recorded for this product yet.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[60vh]">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500 font-semibold uppercase tracking-wider sticky top-0">
                  <th className="py-2.5 px-3">Entry #</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Transaction Unit</th>
                  <th className="py-2.5 px-3 text-right">Base Delta</th>
                  <th className="py-2.5 px-3 text-right">Before</th>
                  <th className="py-2.5 px-3 text-right">After</th>
                  <th className="py-2.5 px-3">Reference / Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                {movements.map((m) => {
                  const hasSnapshot = m.transaction_unit_code && m.transaction_quantity;
                  return (
                    <tr
                      key={m.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-slate-400 font-mono">
                        #{m.id}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge
                          variant={
                            m.movement_type === "RECEIPT"
                              ? "success"
                              : m.movement_type === "SALE"
                              ? "info"
                              : m.movement_type === "RETURN"
                              ? "warning"
                              : "neutral"
                          }
                          size="sm"
                        >
                          {m.movement_type}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {hasSnapshot ? (
                          <span>
                            {formatQty(m.transaction_quantity)} {m.transaction_unit_code}
                            {Number(m.conversion_factor || 1) !== 1 && (
                              <span className="text-slate-400 ml-1">
                                (×{formatQty(m.conversion_factor)})
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-slate-400">{product.unit_of_measure}</span>
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                          m.quantity_delta > 0
                            ? "text-emerald-600"
                            : m.quantity_delta < 0
                            ? "text-red-500"
                            : "text-slate-500"
                        }`}
                      >
                        {m.quantity_delta > 0 ? `+${formatQty(m.quantity_delta)}` : formatQty(m.quantity_delta)}{" "}
                        <span className="text-[10px] font-normal text-slate-400">{product.unit_of_measure}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                        {formatQty(m.quantity_before)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatQty(m.quantity_after)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 max-w-xs truncate">
                        {m.reference && (
                          <span className="font-semibold text-slate-700 dark:text-slate-300 mr-1.5">
                            [{m.reference}]
                          </span>
                        )}
                        {m.notes ?? "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button variant="primary" size="md" onClick={onClose}>
            Close Ledger
          </Button>
        </div>
      </div>
    </Modal>
  );
}
