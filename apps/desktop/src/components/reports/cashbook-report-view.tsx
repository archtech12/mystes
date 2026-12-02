import React from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  DollarSign,
  Info,
  Layers,
  Scale,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { CashbookPeriodReport } from "../../api";
import { Badge, Card, CardContent, CardHeader, CardTitle, MetricCard } from "../ui";

interface CashbookReportViewProps {
  report: CashbookPeriodReport;
}

function fmt(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return "₦0.00";
  return `₦${Number(val).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function CashbookReportView({ report }: CashbookReportViewProps) {
  const inCategories = Object.entries(report.inflow_by_category ?? {});
  const outCategories = Object.entries(report.outflow_by_category ?? {});
  const net = Number(report.net_balance) || 0;
  const isSurplus = net >= 0;
  const totalInflow = Number(report.total_inflow) || 0;
  const totalOutflow = Number(report.total_outflow) || 0;
  const hasData = inCategories.length > 0 || outCategories.length > 0 || totalInflow > 0 || totalOutflow > 0;

  return (
    <div className="flex flex-col gap-6">
      {/* 3-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Total Cash Inflow"
          value={fmt(report.total_inflow)}
          sublabel="Cash & bank transfers received"
          icon={<ArrowUpRight size={20} className="text-emerald-600 dark:text-emerald-400" />}
          accentColor="#10b981"
        />
        <MetricCard
          label="Total Cash Outflow"
          value={fmt(report.total_outflow)}
          sublabel="Disbursements & expenses paid"
          icon={<ArrowDownRight size={20} className="text-rose-600 dark:text-rose-400" />}
          accentColor="#f43f5e"
        />
        <MetricCard
          label="Net Cashflow Position"
          value={fmt(report.net_balance)}
          sublabel={isSurplus ? "Net surplus for the period" : "Net cash deficit for the period"}
          trend={{ direction: isSurplus ? "up" : "down", value: isSurplus ? "Surplus" : "Deficit" }}
          icon={<Scale size={20} className={isSurplus ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"} />}
          accentColor={isSurplus ? "#10b981" : "#f43f5e"}
        />
      </div>

      {/* Accounting Distinction Educational Alert */}
      <div className="p-3.5 bg-brand-50/60 dark:bg-brand-950/30 border border-brand-200/80 dark:border-brand-800/60 rounded-xl flex items-start gap-3 text-xs text-brand-900 dark:text-brand-200">
        <Info size={18} className="shrink-0 text-brand-600 dark:text-brand-400 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-bold">Liquidity vs. Profit Clarification</p>
          <p className="text-brand-800/90 dark:text-brand-300 leading-relaxed text-2xs sm:text-xs">
            The cashbook reflects direct liquid movements into and out of physical cash drawers and bank accounts.
            Cashflow differs from accounting net profit, as it does not account for unsold inventory asset changes, credit sales, or deferred payables.
          </p>
        </div>
      </div>

      {!hasData ? (
        <Card className="border-dashed border-2 bg-surface-50/50 dark:bg-surface-900/20">
          <CardContent className="py-14 text-center">
            <div className="w-14 h-14 rounded-full bg-surface-100 dark:bg-surface-800 text-surface-400 mx-auto flex items-center justify-center mb-3">
              <Wallet size={24} />
            </div>
            <h3 className="text-base font-semibold text-surface-800 dark:text-surface-200">
              No Cashbook Activity in this Period
            </h3>
            <p className="text-xs text-surface-500 max-w-sm mx-auto mt-1">
              Recorded cash deposits, expense vouchers, and supplier disbursements during this period will appear here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Inflow Categorized Breakdown */}
          <Card>
            <CardHeader className="pb-3 border-b border-surface-200/80 dark:border-surface-800">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <TrendingUp size={16} className="text-emerald-600" />
                    Inflow Sources Breakdown
                  </CardTitle>
                  <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
                    Categorized liquid cash and transfer receipts
                  </p>
                </div>
                <Badge variant="success" className="text-2xs font-semibold">
                  {fmt(report.total_inflow)}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-4">
              {inCategories.length === 0 ? (
                <div className="p-6 text-center text-xs text-surface-400">
                  No categorized inflows recorded.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {inCategories.map(([cat, amt]) => {
                    const val = Number(amt) || 0;
                    const pct = totalInflow > 0 ? (val / totalInflow) * 100 : 0;
                    return (
                      <div
                        key={cat}
                        className="p-3 rounded-lg border border-surface-200/70 dark:border-surface-700/60 bg-surface-50/50 dark:bg-surface-850"
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-semibold text-surface-900 dark:text-surface-100">
                            {cat}
                          </span>
                          <div className="text-right">
                            <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              +{fmt(amt)}
                            </span>
                            <span className="text-2xs text-surface-400 ml-1.5 tabular-nums">
                              ({pct.toFixed(1)}%)
                            </span>
                          </div>
                        </div>
                        <div className="w-full bg-surface-200 dark:bg-surface-700 rounded-full h-1.5 overflow-hidden">
                          <div
                            className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(pct, 2)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Outflow Categorized Breakdown */}
          <Card>
            <CardHeader className="pb-3 border-b border-surface-200/80 dark:border-surface-800">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <TrendingDown size={16} className="text-rose-600" />
                    Outflow Expenses Breakdown
                  </CardTitle>
                  <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
                    Categorized operational costs and supplier settlements
                  </p>
                </div>
                <Badge variant="danger" className="text-2xs font-semibold">
                  {fmt(report.total_outflow)}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-4">
              {outCategories.length === 0 ? (
                <div className="p-6 text-center text-xs text-surface-400">
                  No categorized outflows recorded.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {outCategories.map(([cat, amt]) => {
                    const val = Number(amt) || 0;
                    const pct = totalOutflow > 0 ? (val / totalOutflow) * 100 : 0;
                    return (
                      <div
                        key={cat}
                        className="p-3 rounded-lg border border-surface-200/70 dark:border-surface-700/60 bg-surface-50/50 dark:bg-surface-850"
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-semibold text-surface-900 dark:text-surface-100">
                            {cat}
                          </span>
                          <div className="text-right">
                            <span className="font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                              -{fmt(amt)}
                            </span>
                            <span className="text-2xs text-surface-400 ml-1.5 tabular-nums">
                              ({pct.toFixed(1)}%)
                            </span>
                          </div>
                        </div>
                        <div className="w-full bg-surface-200 dark:bg-surface-700 rounded-full h-1.5 overflow-hidden">
                          <div
                            className="bg-rose-500 h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(pct, 2)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
