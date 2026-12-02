import React, { useState, useMemo } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Box,
  ChevronLeft,
  ChevronRight,
  Filter,
  History,
  RefreshCw,
  Search,
} from "lucide-react";
import { StockMovementsReport } from "../../api";
import { Badge, Card, CardContent, CardHeader, CardTitle, SearchInput } from "../ui";

interface MovementsReportViewProps {
  report: StockMovementsReport;
  movementType: string;
  onMovementTypeChange: (type: string) => void;
}

function fmt(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return "₦0.00";
  return `₦${Number(val).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const TYPE_BADGES: Record<string, { label: string; badge: "success" | "neutral" | "warning" | "info" | "danger" }> = {
  RECEIPT: { label: "+RECEIPT", badge: "success" },
  SALE: { label: "-SALE", badge: "info" },
  ADJUSTMENT: { label: "±ADJUST", badge: "warning" },
  RETURN: { label: "+RETURN", badge: "neutral" },
};

export function MovementsReportView({
  report,
  movementType,
  onMovementTypeChange,
}: MovementsReportViewProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const filteredMovements = useMemo(() => {
    let result = report.movements;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter(
        (m) =>
          m.product_name.toLowerCase().includes(q) ||
          m.product_sku.toLowerCase().includes(q) ||
          (m.reference && m.reference.toLowerCase().includes(q)) ||
          (m.notes && m.notes.toLowerCase().includes(q))
      );
    }
    return result;
  }, [report.movements, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredMovements.length / pageSize));
  const paginatedMovements = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredMovements.slice(start, start + pageSize);
  }, [filteredMovements, currentPage]);

  const handleSearchChange = (val: string) => {
    setSearchTerm(val);
    setCurrentPage(1);
  };

  const handleTypeSelect = (type: string) => {
    onMovementTypeChange(type);
    setCurrentPage(1);
  };

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-surface-200/80 dark:border-surface-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <History size={16} className="text-brand-600" />
              Stock Movement Audit Ledger
            </CardTitle>
            <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
              Itemized inventory delta transactions, transfers, receipts, and write-offs
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input */}
            <div className="w-48 sm:w-60">
              <SearchInput
                placeholder="Filter by product, SKU, ref…"
                value={searchTerm}
                onChange={(e) => handleSearchChange(e.target.value)}
                onClear={() => handleSearchChange("")}
              />
            </div>

            {/* Movement Type Filter */}
            <select
              aria-label="Filter movement type"
              value={movementType}
              onChange={(e) => handleTypeSelect(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-surface-100 dark:bg-surface-800 text-surface-800 dark:text-surface-200 border border-surface-300 dark:border-surface-700 focus:outline-hidden focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All Types</option>
              <option value="SALE">Sales (SALE)</option>
              <option value="RECEIPT">Goods Received (RECEIPT)</option>
              <option value="ADJUSTMENT">Stock Adjustment (ADJUSTMENT)</option>
              <option value="RETURN">Customer Return (RETURN)</option>
            </select>

            <Badge variant="neutral" className="text-2xs font-semibold tabular-nums">
              {filteredMovements.length} Movements
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {filteredMovements.length === 0 ? (
          <div className="py-14 text-center">
            <Box size={32} className="mx-auto text-surface-400 mb-2" />
            <p className="text-xs font-semibold text-surface-700 dark:text-surface-300">
              No Stock Movements Recorded
            </p>
            <p className="text-2xs text-surface-500 max-w-sm mx-auto mt-1">
              {searchTerm || movementType
                ? "No inventory records match the current filter criteria."
                : "Inventory transactions (sales, receiving, and write-offs) will appear in this ledger."}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-surface-200 dark:border-surface-800 bg-surface-50/70 dark:bg-surface-850 text-surface-500 font-semibold uppercase tracking-wider text-2xs">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Product Name & SKU</th>
                    <th className="py-3 px-4">Movement Type</th>
                    <th className="py-3 px-4">Transaction Unit</th>
                    <th className="py-3 px-4 text-right">Base Delta</th>
                    <th className="py-3 px-4 text-center">Stock Progression</th>
                    <th className="py-3 px-4 text-right">Unit Cost</th>
                    <th className="py-3 px-4">Reference & Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-100 dark:divide-surface-800/80">
                  {paginatedMovements.map((m) => {
                    const isPositive = m.quantity_delta > 0;
                    const isZero = m.quantity_delta === 0;
                    const typeConfig = TYPE_BADGES[m.movement_type] || {
                      label: m.movement_type,
                      badge: "neutral",
                    };

                    return (
                      <tr
                        key={m.id}
                        className="hover:bg-surface-50/80 dark:hover:bg-surface-800/40 transition-colors"
                      >
                        <td className="py-3 px-4 text-2xs text-surface-500 font-mono whitespace-nowrap">
                          {m.created_at ? new Date(m.created_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" }) : "—"}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-surface-900 dark:text-surface-100">
                            {m.product_name}
                          </p>
                          <span className="text-2xs font-mono text-surface-400">
                            {m.product_sku}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant={typeConfig.badge} className="text-2xs font-bold font-mono">
                            {typeConfig.label}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 font-mono text-2xs text-surface-600 dark:text-surface-300">
                          {m.transaction_unit_code && m.transaction_quantity ? (
                            <span>
                              {Number(m.transaction_quantity)} {m.transaction_unit_code}
                              {Number(m.conversion_factor || 1) !== 1 && (
                                <span className="text-surface-400 ml-1">
                                  (×{Number(m.conversion_factor)})
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-surface-400">Base</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums">
                          <span
                            className={
                              isZero
                                ? "text-surface-500"
                                : isPositive
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }
                          >
                            {isPositive ? `+${m.quantity_delta}` : m.quantity_delta}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5 font-mono text-2xs tabular-nums text-surface-600 dark:text-surface-300 bg-surface-100 dark:bg-surface-800 px-2 py-0.5 rounded-md">
                            <span>{m.quantity_before}</span>
                            <ArrowRight size={10} className="text-surface-400" />
                            <span className="font-bold text-surface-900 dark:text-surface-100">
                              {m.quantity_after}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-surface-700 dark:text-surface-300 font-medium">
                          {fmt(m.unit_cost)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col">
                            <span className="font-mono text-2xs text-surface-800 dark:text-surface-200 font-semibold">
                              {m.reference ?? "—"}
                            </span>
                            {m.notes && (
                              <span className="text-2xs text-surface-400 truncate max-w-xs" title={m.notes}>
                                {m.notes}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-surface-200/80 dark:border-surface-800 text-xs">
                <span className="text-surface-500 text-2xs">
                  Showing {(currentPage - 1) * pageSize + 1} to{" "}
                  {Math.min(currentPage * pageSize, filteredMovements.length)} of{" "}
                  {filteredMovements.length} records
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="p-1 rounded-md border border-surface-200 dark:border-surface-700 disabled:opacity-30 hover:bg-surface-100 dark:hover:bg-surface-800 transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span className="px-2 text-2xs font-semibold tabular-nums text-surface-700 dark:text-surface-300">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="p-1 rounded-md border border-surface-200 dark:border-surface-700 disabled:opacity-30 hover:bg-surface-100 dark:hover:bg-surface-800 transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
