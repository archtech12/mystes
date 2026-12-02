import React from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  DollarSign,
  FileSpreadsheet,
  Truck,
  Users,
} from "lucide-react";
import { PurchasingSummaryReport } from "../../api";
import { Badge, Card, CardContent, CardHeader, CardTitle, MetricCard } from "../ui";

interface PurchasingReportViewProps {
  report: PurchasingSummaryReport;
}

function fmt(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return "₦0.00";
  return `₦${Number(val).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function PurchasingReportView({ report }: PurchasingReportViewProps) {
  const hasData = report.total_grn_count > 0;
  const outstandingNum = Number(report.total_outstanding) || 0;
  const hasDebt = outstandingNum > 0;

  return (
    <div className="flex flex-col gap-6">
      {/* 3-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Total GRN Receipts"
          value={fmt(report.total_grn_value)}
          sublabel={`${report.total_grn_count} shipment receipts recorded`}
          icon={<Truck size={20} className="text-amber-600 dark:text-amber-400" />}
          accentColor="#f59e0b"
        />
        <MetricCard
          label="Disbursed Supplier Payments"
          value={fmt(report.total_paid)}
          sublabel="Settled against procurement"
          icon={<ArrowUpRight size={20} className="text-emerald-600 dark:text-emerald-400" />}
          accentColor="#10b981"
        />
        <MetricCard
          label="Outstanding Liabilities"
          value={fmt(report.total_outstanding)}
          sublabel={hasDebt ? "Active payables due to suppliers" : "All procurement debts cleared"}
          trend={{ direction: hasDebt ? "down" : "up", value: hasDebt ? "Liabilities" : "Cleared" }}
          icon={
            hasDebt ? (
              <ArrowDownRight size={20} className="text-rose-600 dark:text-rose-400" />
            ) : (
              <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400" />
            )
          }
          accentColor={hasDebt ? "#f43f5e" : "#10b981"}
        />
      </div>

      {!hasData ? (
        <Card className="border-dashed border-2 bg-surface-50/50 dark:bg-surface-900/20">
          <CardContent className="py-14 text-center">
            <div className="w-14 h-14 rounded-full bg-surface-100 dark:bg-surface-800 text-surface-400 mx-auto flex items-center justify-center mb-3">
              <Truck size={24} />
            </div>
            <h3 className="text-base font-semibold text-surface-800 dark:text-surface-200">
              No Goods Received Notes in this Period
            </h3>
            <p className="text-xs text-surface-500 max-w-sm mx-auto mt-1">
              Procurement orders and stock deliveries recorded in Purchasing & GRN during this date range will be summarized here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="pb-3 border-b border-surface-200/80 dark:border-surface-800">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Users size={16} className="text-amber-600" />
                  Key Wholesale Suppliers
                </CardTitle>
                <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
                  Procurement volume and outstanding liability balances
                </p>
              </div>
              <Badge variant="neutral" className="text-2xs font-semibold">
                {report.top_suppliers.length} Suppliers Active
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {report.top_suppliers.length === 0 ? (
              <div className="p-8 text-center text-xs text-surface-400">
                No active suppliers found in this interval.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-surface-200 dark:border-surface-800 bg-surface-50/70 dark:bg-surface-850 text-surface-500 font-semibold uppercase tracking-wider text-2xs">
                      <th className="py-3 px-4">Supplier Partner</th>
                      <th className="py-3 px-4 text-right">Total GRN Value</th>
                      <th className="py-3 px-4 text-right">Balance Due</th>
                      <th className="py-3 px-4 text-center">Settlement Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-100 dark:divide-surface-800/80">
                    {report.top_suppliers.map((s) => {
                      const balance = Number(s.outstanding_balance) || 0;
                      const isClear = balance <= 0;

                      return (
                        <tr
                          key={s.supplier_id}
                          className="hover:bg-surface-50/80 dark:hover:bg-surface-800/40 transition-colors"
                        >
                          <td className="py-3 px-4 font-semibold text-surface-900 dark:text-surface-100">
                            {s.supplier_name}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-surface-900 dark:text-surface-100 tabular-nums">
                            {fmt(s.total_grn_value)}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-bold tabular-nums ${
                              isClear
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {fmt(s.outstanding_balance)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {isClear ? (
                              <Badge variant="success" className="text-2xs">
                                Settled
                              </Badge>
                            ) : (
                              <Badge variant="danger" className="text-2xs">
                                Owing
                              </Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
