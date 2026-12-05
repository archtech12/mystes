import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Package,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  getCashbookSummary,
  getInventoryValueReport,
  getOrders,
  getProducts,
  getSalesSummary,
  getSuppliers,
  getSystemStatus,
  InventoryValueReport,
  Order,
  Product,
  SalesSummaryReport,
  Supplier,
  SystemStatus,
} from "./api";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, MetricCard } from "./components/ui";
import { EmptyState, ErrorState, LoadingState } from "./ui";

function fmt(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return "₦0.00";
  return `₦${Number(val).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function DashboardView({
  onNavigate,
}: {
  onNavigate: (page: "products" | "pos" | "reports" | "finance" | "customers") => void;
}) {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [cashSummary, setCashSummary] = useState<{
    total_inflow: string;
    total_outflow: string;
    net_cash_balance: string;
  } | null>(null);
  const [salesReport, setSalesReport] = useState<SalesSummaryReport | null>(null);
  const [inventoryReport, setInventoryReport] = useState<InventoryValueReport | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch with 10-second timeout to prevent indefinite loading screens
  function fetchWithTimeout<T>(promise: Promise<T>, ms = 10_000): Promise<T> {
    return Promise.race([
      promise,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Request timed out after 10s")), ms),
      ),
    ]);
  }

  const loadAll = () => {
    setLoading(true);
    setError(null);
    Promise.allSettled([
      fetchWithTimeout(getSystemStatus()),
      fetchWithTimeout(getProducts()),
      fetchWithTimeout(getOrders()),
      fetchWithTimeout(getCashbookSummary()),
      fetchWithTimeout(getSalesSummary("today")),
      fetchWithTimeout(getInventoryValueReport()),
      fetchWithTimeout(getSuppliers()),
    ])
      .then(([sysr, prodsr, ordsr, cashr, salesr, invr, supsr]) => {
        if (sysr.status === "fulfilled") setStatus(sysr.value);
        if (prodsr.status === "fulfilled") setProducts(prodsr.value);
        if (ordsr.status === "fulfilled") setOrders(ordsr.value);
        if (cashr.status === "fulfilled") setCashSummary(cashr.value);
        if (salesr.status === "fulfilled") setSalesReport(salesr.value);
        if (invr.status === "fulfilled") setInventoryReport(invr.value);
        if (supsr.status === "fulfilled") setSuppliers(supsr.value);
        // Only surface an error if the system status (most critical) failed
        if (sysr.status === "rejected") {
          setError(
            `Backend service unavailable: ${(sysr.reason as Error)?.message ?? "Connection failed"}`,
          );
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, []);

  if (error) return <ErrorState message={error} retry={loadAll} />;
  if (loading) return <LoadingState label="Loading workspace intelligence…" />;

  // Derived Business Figures (all strictly calculated from authoritative backend data)
  const todaySales = salesReport
    ? Number(salesReport.total_sales)
    : (orders ?? []).reduce((sum, o) => sum + Number(o.total_amount), 0);
  const todayTxCount = salesReport ? salesReport.transaction_count : (orders?.length ?? 0);
  const lowStockItems = (products ?? []).filter(
    (p) => p.total_quantity_on_hand <= p.reorder_level && p.total_quantity_on_hand > 0,
  );
  const outOfStockItems = (products ?? []).filter((p) => p.total_quantity_on_hand <= 0);
  const totalInventoryValue = inventoryReport ? Number(inventoryReport.total_inventory_value) : 0;
  const totalOutstandingDebt = (suppliers ?? []).reduce(
    (sum, s) => sum + Number(s.outstanding_balance),
    0,
  );
  const netCash = cashSummary ? Number(cashSummary.net_cash_balance) : 0;

  return (
    <div className="space-y-7">
      {/* ── Page Header & Store Context ── */}
      <header className="page-header flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="eyebrow">BUSINESS OVERVIEW</p>
          <h1 className="text-2xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
            Today at a glance
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Live figures from recorded sales, stock, supplier, and cashbook entries.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="info" dot>
            {status?.deployment_mode.toUpperCase()} WORKSPACE
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={loadAll}
            leftIcon={<RefreshCw size={13} className={loading ? "animate-spin" : ""} />}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => onNavigate("pos")}
            leftIcon={<ShoppingCart size={14} />}
          >
            Open POS Register (F1)
          </Button>
        </div>
      </header>

      {/* Four operational signals only; details belong in Reports. */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Today's Sales"
          value={fmt(todaySales)}
          sublabel={`${todayTxCount} customer receipt${todayTxCount === 1 ? "" : "s"}`}
          icon={<TrendingUp className="w-5 h-5 text-sky-500" />}
          accentColor="#0284c7"
        />

        <MetricCard
          label="Net Cash Position"
          value={fmt(netCash)}
          sublabel={`In: ${fmt(cashSummary?.total_inflow)} · Out: ${fmt(cashSummary?.total_outflow)}`}
          icon={<Wallet className="w-5 h-5 text-emerald-500" />}
          accentColor="#10b981"
        />

        <MetricCard
          label="Stock Valuation"
          value={fmt(totalInventoryValue)}
          sublabel={`${inventoryReport?.total_products ?? 0} active SKUs (WAC)`}
          icon={<Package className="w-5 h-5 text-indigo-500" />}
          accentColor="#6366f1"
        />

        <MetricCard
          label="Inventory Alerts"
          value={outOfStockItems.length + lowStockItems.length}
          sublabel={`${outOfStockItems.length} out of stock · ${lowStockItems.length} low`}
          icon={<AlertTriangle className="w-5 h-5 text-red-500" />}
          accentColor="#ef4444"
        />
      </section>

      {/* ── Section 2: Main Two-Column Intelligence Grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (8 cols): Recent Sales & Fast Actions */}
        <div className="lg:col-span-8 space-y-6">
          {/* Recent Sales Table */}
          <Card>
            <CardHeader className="flex items-center justify-between">
              <div>
                <CardTitle>Recent POS Transactions</CardTitle>
                <CardDescription>Audited sales tickets generated across terminals.</CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate("pos")}
                rightIcon={<ArrowRight size={13} />}
              >
                View Register
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {!orders || orders.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="No sales recorded today"
                    detail="Process your first customer checkout from the Point of Sale module."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-slate-500 font-semibold uppercase tracking-wider">
                        <th className="py-2.5 px-4">Receipt #</th>
                        <th className="py-2.5 px-4">Customer</th>
                        <th className="py-2.5 px-4">Payment Method</th>
                        <th className="py-2.5 px-4 text-right">Amount Paid</th>
                        <th className="py-2.5 px-4 text-right">Total Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                      {orders.slice(0, 6).map((ord) => (
                        <tr
                          key={ord.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2.5 px-4 font-mono font-bold text-brand-600 dark:text-brand-400">
                            {ord.receipt_number}
                          </td>
                          <td className="py-2.5 px-4 font-medium">
                            {ord.customer_name ?? <span className="text-slate-400">Walk-in Customer</span>}
                          </td>
                          <td className="py-2.5 px-4">
                            <Badge
                              variant={
                                ord.payment_method === "CASH"
                                  ? "success"
                                  : ord.payment_method === "TRANSFER"
                                  ? "info"
                                  : "neutral"
                              }
                              size="sm"
                            >
                              {ord.payment_method}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-slate-500">
                            {fmt(ord.amount_paid)}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums font-bold text-slate-900 dark:text-slate-100">
                            {fmt(ord.total_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Quick Action Hub */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => onNavigate("pos")}
              className="p-4 rounded-xl border border-sky-200 dark:border-sky-900/40 bg-sky-50/40 dark:bg-sky-950/20 text-left hover:border-sky-400 transition-all flex flex-col justify-between group cursor-pointer"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center shadow-sm">
                  <ShoppingCart size={16} />
                </div>
                <ArrowRight size={14} className="text-sky-500 group-hover:translate-x-1 transition-transform" />
              </div>
              <div>
                <strong className="block text-sm text-slate-900 dark:text-slate-100 font-bold mb-0.5">
                  Point of Sale
                </strong>
                <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
                  Fast barcode checkout &amp; Smart Capture note reader.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("products")}
              className="p-4 rounded-xl border border-teal-200 dark:border-teal-900/40 bg-teal-50/40 dark:bg-teal-950/20 text-left hover:border-teal-400 transition-all flex flex-col justify-between group cursor-pointer"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shadow-sm">
                  <Package size={16} />
                </div>
                <ArrowRight size={14} className="text-teal-500 group-hover:translate-x-1 transition-transform" />
              </div>
              <div>
                <strong className="block text-sm text-slate-900 dark:text-slate-100 font-bold mb-0.5">
                  Inventory Management
                </strong>
                <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
                  Register SKUs, adjust stock levels, and set reorder thresholds.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("customers")}
              className="p-4 rounded-xl border border-violet-200 dark:border-violet-900/40 bg-violet-50/40 dark:bg-violet-950/20 text-left hover:border-violet-400 transition-all flex flex-col justify-between group cursor-pointer"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-8 h-8 rounded-lg bg-violet-600 text-white flex items-center justify-center shadow-sm">
                  <Users size={16} />
                </div>
                <ArrowRight size={14} className="text-violet-500 group-hover:translate-x-1 transition-transform" />
              </div>
              <div>
                <strong className="block text-sm text-slate-900 dark:text-slate-100 font-bold mb-0.5">
                  Customers &amp; Ledger
                </strong>
                <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
                  Manage credit accounts, record payments, and view statements.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("finance")}
              className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900/40 bg-indigo-50/40 dark:bg-indigo-950/20 text-left hover:border-indigo-400 transition-all flex flex-col justify-between group cursor-pointer"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                  <Activity size={16} />
                </div>
                <ArrowRight size={14} className="text-indigo-500 group-hover:translate-x-1 transition-transform" />
              </div>
              <div>
                <strong className="block text-sm text-slate-900 dark:text-slate-100 font-bold mb-0.5">
                  Finance &amp; Purchasing
                </strong>
                <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
                  Receive supplier shipments (GRN) and audit cash movements.
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Right Column (4 cols): Stock Attention & Supplier Positions */}
        <div className="lg:col-span-4 space-y-6">
          {/* Inventory Attention Alerts */}
          <Card>
            <CardHeader className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  size={16}
                  className={
                    outOfStockItems.length + lowStockItems.length > 0
                      ? "text-red-500"
                      : "text-emerald-500"
                  }
                />
                <CardTitle>Inventory Health</CardTitle>
              </div>
              <Badge
                variant={
                  outOfStockItems.length > 0
                    ? "danger"
                    : lowStockItems.length > 0
                    ? "warning"
                    : "success"
                }
                size="sm"
              >
                {outOfStockItems.length > 0
                  ? `${outOfStockItems.length} Depleted`
                  : lowStockItems.length > 0
                  ? `${lowStockItems.length} Low`
                  : "All Healthy"}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              {outOfStockItems.length === 0 && lowStockItems.length === 0 ? (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                  <CheckCircle2 size={18} className="shrink-0" />
                  <span>All product lines are safely above minimum reorder points.</span>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {/* Depleted items first */}
                  {outOfStockItems.slice(0, 4).map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div className="truncate pr-2">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.name}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">SKU: {item.sku}</div>
                      </div>
                      <Badge variant="danger" size="sm">
                        0 in stock
                      </Badge>
                    </div>
                  ))}

                  {/* Low stock items */}
                  {lowStockItems.slice(0, 3).map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div className="truncate pr-2">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.name}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          Reorder at: {item.reorder_level}
                        </div>
                      </div>
                      <Badge variant="warning" size="sm">
                        {item.total_quantity_on_hand} left
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={() => onNavigate("products")}
              >
                Manage Full Catalogue
              </Button>
            </CardContent>
          </Card>

          {/* Supplier Balances Card */}
          <Card>
            <CardHeader className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck size={16} className="text-amber-500" />
                <CardTitle>Supplier Liabilities</CardTitle>
              </div>
              <Badge variant="warning" size="sm">
                Total: {fmt(totalOutstandingDebt)}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              {!suppliers ||
              suppliers.filter((s) => Number(s.outstanding_balance) > 0).length === 0 ? (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                  <CheckCircle2 size={18} className="shrink-0" />
                  <span>No outstanding credit or supplier balances due.</span>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {suppliers
                    .filter((s) => Number(s.outstanding_balance) > 0)
                    .slice(0, 4)
                    .map((s) => (
                      <div key={s.id} className="py-2.5 flex items-center justify-between">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate pr-2">
                          {s.name}
                        </span>
                        <span className="font-mono font-bold text-amber-600 dark:text-amber-400 shrink-0">
                          {fmt(s.outstanding_balance)}
                        </span>
                      </div>
                    ))}
                </div>
              )}
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={() => onNavigate("finance")}
              >
                Go to Purchasing & GRN
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
