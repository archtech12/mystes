import React from "react";
import {
  CreditCard,
  DollarSign,
  Package,
  Receipt,
  ShoppingCart,
  TrendingUp,
  Award,
  Wallet,
  ArrowUpRight,
} from "lucide-react";
import { SalesSummaryReport } from "../../api";
import { Badge, Card, CardContent, CardHeader, CardTitle, MetricCard } from "../ui";

interface SalesReportViewProps {
  report: SalesSummaryReport;
}

function fmt(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return "₦0.00";
  return `₦${Number(val).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const PAYMENT_METHOD_COLORS: Record<string, { bg: string; text: string; bar: string }> = {
  CASH: { bg: "bg-emerald-50 dark:bg-emerald-950/40", text: "text-emerald-700 dark:text-emerald-300", bar: "bg-emerald-500" },
  BANK_TRANSFER: { bg: "bg-indigo-50 dark:bg-indigo-950/40", text: "text-indigo-700 dark:text-indigo-300", bar: "bg-indigo-500" },
  POS_CARD: { bg: "bg-sky-50 dark:bg-sky-950/40", text: "text-sky-700 dark:text-sky-300", bar: "bg-sky-500" },
  CREDIT: { bg: "bg-amber-50 dark:bg-amber-950/40", text: "text-amber-700 dark:text-amber-300", bar: "bg-amber-500" },
};

export function SalesReportView({ report }: SalesReportViewProps) {
  const hasData = report.transaction_count > 0;
  const totalSalesNum = Number(report.total_sales) || 0;
  const maxProductRevenue = Math.max(
    ...report.top_products.map((p) => Number(p.total_revenue) || 0),
    1
  );

  return (
    <div className="flex flex-col gap-6">
      {/* 3-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Total Revenue"
          value={fmt(report.total_sales)}
          sublabel="Total gross sales generated"
          icon={<TrendingUp size={20} className="text-brand-600 dark:text-brand-400" />}
          accentColor="#6366f1"
        />
        <MetricCard
          label="Transactions Completed"
          value={report.transaction_count.toLocaleString()}
          sublabel="POS receipts settled"
          icon={<Receipt size={20} className="text-emerald-600 dark:text-emerald-400" />}
          accentColor="#10b981"
        />
        <MetricCard
          label="Average Order Value"
          value={fmt(report.avg_order_value)}
          sublabel="Revenue per completed order"
          icon={<DollarSign size={20} className="text-sky-600 dark:text-sky-400" />}
          accentColor="#0ea5e9"
        />
      </div>

      {!hasData ? (
        <Card className="border-dashed border-2 bg-surface-50/50 dark:bg-surface-900/20">
          <CardContent className="py-14 text-center">
            <div className="w-14 h-14 rounded-full bg-surface-100 dark:bg-surface-800 text-surface-400 mx-auto flex items-center justify-center mb-3">
              <ShoppingCart size={24} />
            </div>
            <h3 className="text-base font-semibold text-surface-800 dark:text-surface-200">
              No Sales Transactions in this Period
            </h3>
            <p className="text-xs text-surface-500 max-w-sm mx-auto mt-1">
              Sales made through the POS register during the selected date interval will be aggregated here in real time.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Top Selling Products (7 cols) */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <Card>
              <CardHeader className="pb-3 border-b border-surface-200/80 dark:border-surface-800">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-sm font-bold flex items-center gap-2">
                      <Award size={16} className="text-amber-500" />
                      Top Performing Products
                    </CardTitle>
                    <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
                      Ranked by gross sales revenue volume
                    </p>
                  </div>
                  <Badge variant="neutral" className="text-2xs font-semibold">
                    {report.top_products.length} SKUs Sold
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {report.top_products.length === 0 ? (
                  <div className="p-8 text-center text-xs text-surface-400">
                    No itemised product records found.
                  </div>
                ) : (
                  <div className="divide-y divide-surface-100 dark:divide-surface-800/80">
                    {report.top_products.map((p, idx) => {
                      const rev = Number(p.total_revenue) || 0;
                      const pctOfMax = (rev / maxProductRevenue) * 100;
                      const isTop3 = idx < 3;
                      const rankColor =
                        idx === 0
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200 border-amber-300"
                          : idx === 1
                          ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200 border-slate-300"
                          : idx === 2
                          ? "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border-orange-300"
                          : "bg-surface-100 text-surface-600 dark:bg-surface-800 dark:text-surface-400 border-surface-200";

                      return (
                        <div
                          key={p.product_id}
                          className="p-3.5 hover:bg-surface-50/80 dark:hover:bg-surface-800/40 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-3 mb-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-5 h-5 rounded-full flex items-center justify-center text-2xs font-bold border shrink-0 ${rankColor}`}
                              >
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-surface-900 dark:text-surface-100 truncate">
                                  {p.product_name}
                                </p>
                                <span className="text-2xs font-mono text-surface-400">
                                  {p.product_sku}
                                </span>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-xs font-bold text-brand-600 dark:text-brand-400 tabular-nums">
                                {fmt(p.total_revenue)}
                              </p>
                              <p className="text-2xs text-surface-500 tabular-nums">
                                {p.total_quantity.toLocaleString()} units sold
                              </p>
                            </div>
                          </div>

                          {/* Relative revenue bar */}
                          <div className="w-full bg-surface-100 dark:bg-surface-800 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-brand-500 to-indigo-600 rounded-full transition-all duration-500"
                              style={{ width: `${Math.max(pctOfMax, 3)}%` }}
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

          {/* Payment Method Breakdown (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <Card>
              <CardHeader className="pb-3 border-b border-surface-200/80 dark:border-surface-800">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-sm font-bold flex items-center gap-2">
                      <CreditCard size={16} className="text-brand-600" />
                      Payment Distribution
                    </CardTitle>
                    <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
                      Tender channels used at checkout
                    </p>
                  </div>
                  <Badge variant="neutral" className="text-2xs font-semibold">
                    {report.by_payment_method.length} Methods
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-4 flex flex-col gap-4">
                {/* Aggregate segmented bar */}
                <div className="w-full h-3 rounded-full bg-surface-100 dark:bg-surface-800 overflow-hidden flex shadow-inner">
                  {report.by_payment_method.map((m) => {
                    const methodAmt = Number(m.total) || 0;
                    const pct = totalSalesNum > 0 ? (methodAmt / totalSalesNum) * 100 : 0;
                    const colorStyle = PAYMENT_METHOD_COLORS[m.method] || {
                      bar: "bg-surface-400",
                    };
                    if (pct <= 0) return null;
                    return (
                      <div
                        key={m.method}
                        className={`${colorStyle.bar} h-full transition-all duration-500`}
                        style={{ width: `${pct}%` }}
                        title={`${m.method}: ${pct.toFixed(1)}%`}
                      />
                    );
                  })}
                </div>

                {/* Method list */}
                <div className="flex flex-col gap-2.5">
                  {report.by_payment_method.map((m) => {
                    const methodAmt = Number(m.total) || 0;
                    const pct = totalSalesNum > 0 ? (methodAmt / totalSalesNum) * 100 : 0;
                    const theme = PAYMENT_METHOD_COLORS[m.method] || {
                      bg: "bg-surface-100 dark:bg-surface-800",
                      text: "text-surface-700 dark:text-surface-300",
                      bar: "bg-surface-500",
                    };

                    return (
                      <div
                        key={m.method}
                        className="p-2.5 rounded-lg border border-surface-200/70 dark:border-surface-700/60 bg-surface-50/50 dark:bg-surface-850"
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <div className="flex items-center gap-2">
                            <span className={`w-2.5 h-2.5 rounded-full ${theme.bar}`} />
                            <span className="font-semibold text-surface-900 dark:text-surface-100">
                              {m.method.replace("_", " ")}
                            </span>
                            <span className="text-2xs text-surface-400 font-medium">
                              ({m.count} {m.count === 1 ? "order" : "orders"})
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-surface-900 dark:text-surface-100 tabular-nums">
                              {fmt(m.total)}
                            </span>
                            <span className="text-2xs text-surface-500 ml-1.5 font-medium tabular-nums">
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                        </div>

                        {/* Visual progress bar */}
                        <div className="w-full bg-surface-200 dark:bg-surface-700 rounded-full h-1 overflow-hidden">
                          <div
                            className={`${theme.bar} h-full rounded-full transition-all duration-500`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
