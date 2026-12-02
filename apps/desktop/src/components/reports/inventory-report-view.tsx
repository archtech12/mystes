import React from "react";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Layers,
  Package,
  TrendingDown,
  Warehouse,
} from "lucide-react";
import { InventoryValueReport } from "../../api";
import { Badge, Card, CardContent, CardHeader, CardTitle, MetricCard } from "../ui";

interface InventoryReportViewProps {
  report: InventoryValueReport;
}

function fmt(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return "₦0.00";
  return `₦${Number(val).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function InventoryReportView({ report }: InventoryReportViewProps) {
  const totalValNum = Number(report.total_inventory_value) || 0;
  const isHealthy = report.low_stock_count === 0;

  return (
    <div className="flex flex-col gap-6">
      {/* 3-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Total Inventory Value"
          value={fmt(report.total_inventory_value)}
          sublabel="Valuation at purchase cost"
          icon={<Warehouse size={20} className="text-emerald-600 dark:text-emerald-400" />}
          accentColor="#10b981"
        />
        <MetricCard
          label="Active SKUs Tracked"
          value={report.total_products.toLocaleString()}
          sublabel="Catalog products in inventory"
          icon={<Package size={20} className="text-indigo-600 dark:text-indigo-400" />}
          accentColor="#6366f1"
        />
        <MetricCard
          label="Low Stock Alerts"
          value={report.low_stock_count.toLocaleString()}
          sublabel={isHealthy ? "All product levels healthy" : "Requires urgent supplier reorder"}
          trend={{ direction: isHealthy ? "up" : "down", value: isHealthy ? "Optimal" : "Reorder" }}
          icon={
            isHealthy ? (
              <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle size={20} className="text-rose-600 dark:text-rose-400" />
            )
          }
          accentColor={isHealthy ? "#10b981" : "#f43f5e"}
        />
      </div>

      {/* Category Valuation Breakdown */}
      <Card>
        <CardHeader className="pb-3 border-b border-surface-200/80 dark:border-surface-800">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Layers size={16} className="text-emerald-600" />
                Category Valuation Breakdown
              </CardTitle>
              <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
                Capital tied up across product categories
              </p>
            </div>
            <Badge variant="neutral" className="text-2xs font-semibold">
              {report.by_category.length} Categories
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-4">
          {report.by_category.length === 0 ? (
            <div className="py-12 text-center">
              <Boxes size={32} className="mx-auto text-surface-400 mb-2" />
              <p className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                No Category Breakdown Available
              </p>
              <p className="text-2xs text-surface-500 mt-1">
                Assign categories to products in catalogue management to view inventory asset distribution.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {/* Category Segmented Overview Bar */}
              <div className="w-full h-3 rounded-full bg-surface-100 dark:bg-surface-800 overflow-hidden flex shadow-inner">
                {report.by_category.map((cat, idx) => {
                  const catVal = Number(cat.total_value) || 0;
                  const pct = totalValNum > 0 ? (catVal / totalValNum) * 100 : 0;
                  if (pct <= 0) return null;
                  const hues = [
                    "bg-emerald-500",
                    "bg-indigo-500",
                    "bg-sky-500",
                    "bg-amber-500",
                    "bg-purple-500",
                    "bg-teal-500",
                    "bg-rose-500",
                  ];
                  const barColor = hues[idx % hues.length];
                  return (
                    <div
                      key={cat.category_id ?? idx}
                      className={`${barColor} h-full transition-all duration-500`}
                      style={{ width: `${pct}%` }}
                      title={`${cat.category_name}: ${pct.toFixed(1)}%`}
                    />
                  );
                })}
              </div>

              {/* Detailed Category Table / Rows */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
                {report.by_category.map((cat, idx) => {
                  const catVal = Number(cat.total_value) || 0;
                  const pct = totalValNum > 0 ? (catVal / totalValNum) * 100 : 0;
                  const hues = [
                    { bar: "bg-emerald-500", dot: "bg-emerald-500" },
                    { bar: "bg-indigo-500", dot: "bg-indigo-500" },
                    { bar: "bg-sky-500", dot: "bg-sky-500" },
                    { bar: "bg-amber-500", dot: "bg-amber-500" },
                    { bar: "bg-purple-500", dot: "bg-purple-500" },
                    { bar: "bg-teal-500", dot: "bg-teal-500" },
                    { bar: "bg-rose-500", dot: "bg-rose-500" },
                  ];
                  const color = hues[idx % hues.length];

                  return (
                    <div
                      key={cat.category_id ?? idx}
                      className="p-3.5 rounded-xl border border-surface-200/80 dark:border-surface-800 bg-surface-50/40 dark:bg-surface-850 hover:bg-surface-100/50 dark:hover:bg-surface-800/50 transition-colors"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${color.dot}`} />
                          <span className="text-xs font-bold text-surface-900 dark:text-surface-100">
                            {cat.category_name}
                          </span>
                        </div>
                        <Badge variant="neutral" className="text-2xs font-mono">
                          {cat.product_count} {cat.product_count === 1 ? "SKU" : "SKUs"}
                        </Badge>
                      </div>

                      <div className="flex items-baseline justify-between mb-2">
                        <span className="text-sm font-bold text-surface-900 dark:text-surface-100 tabular-nums">
                          {fmt(cat.total_value)}
                        </span>
                        <span className="text-xs font-semibold text-surface-500 tabular-nums">
                          {pct.toFixed(1)}% of total
                        </span>
                      </div>

                      <div className="w-full bg-surface-200 dark:bg-surface-700 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`${color.bar} h-full rounded-full transition-all duration-500`}
                          style={{ width: `${Math.max(pct, 2)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
