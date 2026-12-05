import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Boxes,
  FileSpreadsheet,
  History,
  Layers,
  Printer,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  Truck,
  Wallet,
} from "lucide-react";
import {
  CashbookPeriodReport,
  getCashbookPeriodSummary,
  getInventoryValueReport,
  getPurchasingSummary,
  getSalesSummary,
  getStockMovementsReport,
  InventoryValueReport,
  PurchasingSummaryReport,
  SalesSummaryReport,
  StockMovementsReport,
} from "./api";
import { Period, PeriodSelector } from "./components/reports/period-selector";
import { SalesReportView } from "./components/reports/sales-report-view";
import { InventoryReportView } from "./components/reports/inventory-report-view";
import { PurchasingReportView } from "./components/reports/purchasing-report-view";
import { CashbookReportView } from "./components/reports/cashbook-report-view";
import { MovementsReportView } from "./components/reports/movements-report-view";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, ErrorState, LoadingState } from "./components/ui";

type ReportTab = "all" | "sales" | "inventory" | "purchasing" | "cashbook" | "movements";

export function ReportsPage() {
  const today = new Date().toISOString().split("T")[0];
  const [period, setPeriod] = useState<Period>("today");
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [movementType, setMovementType] = useState("");
  const [activeTab, setActiveTab] = useState<ReportTab>("all");

  const [sales, setSales] = useState<SalesSummaryReport | null>(null);
  const [inventory, setInventory] = useState<InventoryValueReport | null>(null);
  const [purchasing, setPurchasing] = useState<PurchasingSummaryReport | null>(null);
  const [cashbook, setCashbook] = useState<CashbookPeriodReport | null>(null);
  const [movements, setMovements] = useState<StockMovementsReport | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = (p: Period = period, mType: string = movementType) => {
    setLoading(true);
    setError(null);
    const fd = p === "custom" ? fromDate : undefined;
    const td = p === "custom" ? toDate : undefined;

    Promise.all([
      getSalesSummary(p, fd, td),
      getInventoryValueReport(),
      getPurchasingSummary(p, fd, td),
      getCashbookPeriodSummary(p, fd, td),
      getStockMovementsReport(p, fd, td, mType || undefined),
    ])
      .then(([s, iv, pur, cb, mov]) => {
        setSales(s);
        setInventory(iv);
        setPurchasing(pur);
        setCashbook(cb);
        setMovements(mov);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll(period, movementType);
  }, [period, fromDate, toDate, movementType]);

  const handlePeriodChange = (p: Period) => {
    setPeriod(p);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto pb-12 print:p-0 print:max-w-none">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-surface-200/80 dark:border-surface-800 pb-5">
        <div>
          <p className="text-2xs font-bold tracking-widest text-brand-600 dark:text-brand-400 uppercase mb-1">
            BUSINESS INTELLIGENCE &amp; ANALYTICS
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-50 font-display">
            Reports & Analytics
          </h1>
          <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">
            Real-time aggregated metrics across sales revenue, inventory valuation, purchasing &amp; suppliers, and cashbook balances.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="flex items-center gap-2 text-xs"
          >
            <Printer size={14} />
            <span>Print Report</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => loadAll(period, movementType)}
            disabled={loading}
            className="flex items-center gap-2 text-xs"
          >
            <RefreshCw size={14} className={loading ? "animate-spin text-brand-600" : ""} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Date Interval & Period Filter Ribbon */}
      <Card className="print:hidden">
        <CardContent className="p-4">
          <PeriodSelector
            period={period}
            onChange={handlePeriodChange}
            fromDate={fromDate}
            toDate={toDate}
            onFromChange={setFromDate}
            onToChange={setToDate}
            activeFromDate={sales?.from_date}
            activeToDate={sales?.to_date}
          />
        </CardContent>
      </Card>

      {/* Section View Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-surface-200 dark:border-surface-800 print:hidden text-xs">
        <button
          type="button"
          onClick={() => setActiveTab("all")}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold transition cursor-pointer whitespace-nowrap ${
            activeTab === "all"
              ? "bg-brand-600 text-white shadow-xs"
              : "text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-surface-100 dark:hover:bg-surface-800"
          }`}
        >
          <BarChart3 size={14} />
          <span>All Reports</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("sales")}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold transition cursor-pointer whitespace-nowrap ${
            activeTab === "sales"
              ? "bg-brand-600 text-white shadow-xs"
              : "text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-surface-100 dark:hover:bg-surface-800"
          }`}
        >
          <ShoppingCart size={14} />
          <span>Sales Performance</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("inventory")}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold transition cursor-pointer whitespace-nowrap ${
            activeTab === "inventory"
              ? "bg-brand-600 text-white shadow-xs"
              : "text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-surface-100 dark:hover:bg-surface-800"
          }`}
        >
          <Boxes size={14} />
          <span>Inventory Valuation</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("purchasing")}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold transition cursor-pointer whitespace-nowrap ${
            activeTab === "purchasing"
              ? "bg-brand-600 text-white shadow-xs"
              : "text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-surface-100 dark:hover:bg-surface-800"
          }`}
        >
          <Truck size={14} />
          <span>Purchasing &amp; GRN</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("cashbook")}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold transition cursor-pointer whitespace-nowrap ${
            activeTab === "cashbook"
              ? "bg-brand-600 text-white shadow-xs"
              : "text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-surface-100 dark:hover:bg-surface-800"
          }`}
        >
          <Wallet size={14} />
          <span>Cashbook Ledger</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("movements")}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold transition cursor-pointer whitespace-nowrap ${
            activeTab === "movements"
              ? "bg-brand-600 text-white shadow-xs"
              : "text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-surface-100 dark:hover:bg-surface-800"
          }`}
        >
          <History size={14} />
          <span>Stock Audit Log</span>
        </button>
      </div>

      {/* Error state */}
      {error && <ErrorState message={error} retry={() => loadAll(period, movementType)} />}

      {/* Loading state */}
      {loading ? (
        <LoadingState label="Loading business intelligence…" />
      ) : (
        <div className="flex flex-col gap-8">
          {/* SALES PERFORMANCE SECTION */}
          {(activeTab === "all" || activeTab === "sales") && sales && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <ShoppingCart size={18} className="text-brand-600" />
                <h2 className="text-base font-bold text-surface-900 dark:text-surface-100">
                  Sales Performance &amp; Revenue
                </h2>
              </div>
              <SalesReportView report={sales} />
            </section>
          )}

          {/* INVENTORY VALUATION SECTION */}
          {(activeTab === "all" || activeTab === "inventory") && inventory && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Boxes size={18} className="text-emerald-600" />
                <h2 className="text-base font-bold text-surface-900 dark:text-surface-100">
                  Inventory Valuation &amp; Stock Health
                </h2>
              </div>
              <InventoryReportView report={inventory} />
            </section>
          )}

          {/* PURCHASING & GRN SECTION */}
          {(activeTab === "all" || activeTab === "purchasing") && purchasing && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Truck size={18} className="text-amber-600" />
                <h2 className="text-base font-bold text-surface-900 dark:text-surface-100">
                  Procurement, Goods Received &amp; Supplier Liabilities
                </h2>
              </div>
              <PurchasingReportView report={purchasing} />
            </section>
          )}

          {/* CASHBOOK SECTION */}
          {(activeTab === "all" || activeTab === "cashbook") && cashbook && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Wallet size={18} className="text-indigo-600" />
                <h2 className="text-base font-bold text-surface-900 dark:text-surface-100">
                  Cashbook Liquid Movements &amp; Cashflow
                </h2>
              </div>
              <CashbookReportView report={cashbook} />
            </section>
          )}

          {/* STOCK MOVEMENTS AUDIT LOG SECTION */}
          {(activeTab === "all" || activeTab === "movements") && movements && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <History size={18} className="text-brand-600" />
                <h2 className="text-base font-bold text-surface-900 dark:text-surface-100">
                  Stock Movements &amp; Inventory Audit Ledger
                </h2>
              </div>
              <MovementsReportView
                report={movements}
                movementType={movementType}
                onMovementTypeChange={setMovementType}
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
