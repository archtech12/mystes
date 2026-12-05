import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  CashbookEntry,
  CashbookSummary,
  getCashbookEntries,
  getCashbookSummary,
  getGRNs,
  getProducts,
  getSuppliers,
  GoodsReceivedNote,
  Product,
  Supplier,
} from "./api";
import { CashbookEntryModal } from "./components/finance/cashbook-entry-modal";
import { PaySupplierModal } from "./components/finance/pay-supplier-modal";
import { ReceiveGoodsModal } from "./components/finance/receive-goods-modal";
import { SupplierModal } from "./components/finance/supplier-modal";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, MetricCard, SearchInput } from "./components/ui";
import { EmptyState, ErrorState, LoadingState, Toast } from "./ui";

function fmt(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return "₦0.00";
  return `₦${Number(val).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function FinancePage() {
  const [tab, setTab] = useState<"suppliers" | "grns" | "cashbook">("suppliers");
  const [suppliers, setSuppliers] = useState<Supplier[] | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [grns, setGrns] = useState<GoodsReceivedNote[] | null>(null);
  const [cashbook, setCashbook] = useState<CashbookEntry[] | null>(null);
  const [summary, setSummary] = useState<CashbookSummary | null>(null);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Modals state
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [showReceiveGoods, setShowReceiveGoods] = useState(false);
  const [showAddCashEntry, setShowAddCashEntry] = useState(false);
  const [payingSupplier, setPayingSupplier] = useState<Supplier | null>(null);

  const loadData = () => {
    setLoading(true);
    Promise.all([
      getSuppliers(),
      getProducts(),
      getGRNs(),
      getCashbookEntries(),
      getCashbookSummary(),
    ])
      .then(([sups, prods, grnList, cb, sum]) => {
        setSuppliers(sups);
        setProducts(prods);
        setGrns(grnList);
        setCashbook(cb);
        setSummary(sum);
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const totalOutstandingDebt = (suppliers ?? []).reduce(
    (sum, s) => sum + Number(s.outstanding_balance || 0),
    0,
  );
  const netCash = Number(summary?.net_cash_balance || 0);

  // Search filtering for each tab
  const filteredSuppliers = (suppliers ?? []).filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      (s.contact_person && s.contact_person.toLowerCase().includes(search.toLowerCase())) ||
      (s.phone && s.phone.includes(search)),
  );

  const filteredGrns = (grns ?? []).filter((g) => {
    const sName = suppliers?.find((s) => s.id === g.supplier_id)?.name ?? "";
    return (
      g.grn_number.toLowerCase().includes(search.toLowerCase()) ||
      (g.invoice_number && g.invoice_number.toLowerCase().includes(search.toLowerCase())) ||
      sName.toLowerCase().includes(search.toLowerCase())
    );
  });

  const filteredCashbook = (cashbook ?? []).filter(
    (c) =>
      c.description.toLowerCase().includes(search.toLowerCase()) ||
      c.category.toLowerCase().includes(search.toLowerCase()) ||
      (c.reference && c.reference.toLowerCase().includes(search.toLowerCase())),
  );

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <header className="page-header flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="eyebrow">FINANCE & PURCHASING</p>
          <h1 className="text-2xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
            Purchasing, Suppliers & Cashbook
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Audit wholesale shipments (GRN), monitor supplier debt liabilities, and track physical cash movement.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            onClick={() => setShowAddSupplier(true)}
            leftIcon={<Building2 size={15} />}
          >
            New Supplier
          </Button>
          <Button
            variant="outline"
            size="md"
            onClick={() => setShowAddCashEntry(true)}
            leftIcon={<Plus size={15} />}
          >
            Cash Voucher
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => setShowReceiveGoods(true)}
            leftIcon={<PackagePlus size={16} />}
          >
            Receive Goods (GRN)
          </Button>
        </div>
      </header>

      {/* ── Financial KPI Strip ── */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Cash Inflow"
          value={fmt(summary?.total_inflow)}
          sublabel="From customer POS sales & collections"
          icon={<ArrowDownRight className="w-5 h-5 text-emerald-500" />}
          accentColor="#10b981"
        />

        <MetricCard
          label="Total Cash Outflow"
          value={fmt(summary?.total_outflow)}
          sublabel="Operational expenses & supplier payouts"
          icon={<ArrowUpRight className="w-5 h-5 text-red-500" />}
          accentColor="#ef4444"
        />

        <MetricCard
          label="Net Cash Position"
          value={fmt(netCash)}
          sublabel="Physical register & bank balances"
          icon={<Wallet className="w-5 h-5 text-sky-500" />}
          accentColor="#0284c7"
        />

        <MetricCard
          label="Supplier Liabilities"
          value={fmt(totalOutstandingDebt)}
          sublabel={`${(suppliers ?? []).filter((s) => Number(s.outstanding_balance) > 0).length} suppliers with balance due`}
          icon={<Truck className="w-5 h-5 text-amber-500" />}
          accentColor="#f59e0b"
        />
      </section>

      {/* ── Tab Switcher & Search Bar ── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/60 dark:bg-slate-800 rounded-xl border border-slate-300/60 dark:border-slate-700 select-none">
          <button
            type="button"
            onClick={() => {
              setTab("suppliers");
              setSearch("");
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              tab === "suppliers"
                ? "bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <Users size={14} /> Suppliers & Debt ({suppliers?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("grns");
              setSearch("");
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              tab === "grns"
                ? "bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <ClipboardList size={14} /> GRN Delivery Notes ({grns?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("cashbook");
              setSearch("");
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              tab === "cashbook"
                ? "bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <BookOpen size={14} /> Cashbook Audit Ledger ({cashbook?.length ?? 0})
          </button>
        </div>

        <SearchInput
          placeholder={
            tab === "suppliers"
              ? "Filter suppliers by company or phone..."
              : tab === "grns"
              ? "Filter GRN #, invoice or vendor..."
              : "Filter cashbook by description or tag..."
          }
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch("")}
          className="sm:w-80"
        />
      </div>

      {error ? (
        <ErrorState message={error} retry={loadData} />
      ) : loading && !suppliers ? (
        <div className="py-12">
          <LoadingState label="Loading financial records…" />
        </div>
      ) : tab === "suppliers" ? (
        /* ── TAB 1: SUPPLIERS & DEBT ── */
        <Card className="shadow-panel">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Users size={17} className="text-brand-600" />
              <CardTitle>Wholesale Vendors & Outstanding Balances</CardTitle>
            </div>
            <span className="text-xs text-slate-500 font-mono">
              Total Outstanding: {fmt(totalOutstandingDebt)}
            </span>
          </CardHeader>
          <CardContent className="p-0">
            {filteredSuppliers.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  title="No suppliers found"
                  detail={
                    search
                      ? "No supplier matches your filter criteria."
                      : "Register wholesale suppliers to track incoming goods and trade debts."
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 font-semibold uppercase tracking-wider">
                      <th className="py-3 px-4">Vendor / Company</th>
                      <th className="py-3 px-4">Contact Person</th>
                      <th className="py-3 px-4">Phone Number</th>
                      <th className="py-3 px-4 text-right">Outstanding Debt</th>
                      <th className="py-3 px-4 text-right">Settlement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                    {filteredSuppliers.map((s) => {
                      const balance = Number(s.outstanding_balance || 0);
                      return (
                        <tr
                          key={s.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                            {s.name}
                          </td>
                          <td className="py-3 px-4 text-slate-500">
                            {s.contact_person ?? <span className="text-slate-400">—</span>}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                            {s.phone ?? <span className="text-slate-400">—</span>}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                            <span
                              className={
                                balance > 0
                                  ? "text-red-600 dark:text-red-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }
                            >
                              {fmt(balance)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            {balance > 0 ? (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => setPayingSupplier(s)}
                                className="text-xs h-7 px-2.5"
                              >
                                Settle Debt
                              </Button>
                            ) : (
                              <Badge variant="success" size="sm">
                                Cleared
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
      ) : tab === "grns" ? (
        /* ── TAB 2: GRN HISTORY ── */
        <Card className="shadow-panel">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ClipboardList size={17} className="text-teal-600" />
              <CardTitle>Goods Received Notes (Stock Intake History)</CardTitle>
            </div>
            <span className="text-xs text-slate-500 font-mono">
              {filteredGrns.length} GRN shipment{filteredGrns.length === 1 ? "" : "s"} recorded
            </span>
          </CardHeader>
          <CardContent className="p-0">
            {filteredGrns.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  title="No GRN shipments recorded"
                  detail={
                    search
                      ? "No goods received notes match your search."
                      : "Click 'Receive Goods (GRN)' above to log delivered supplier stock."
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 font-semibold uppercase tracking-wider">
                      <th className="py-3 px-4">GRN #</th>
                      <th className="py-3 px-4">Supplier / Vendor</th>
                      <th className="py-3 px-4">Invoice / Waybill</th>
                      <th className="py-3 px-4 text-center">Lines</th>
                      <th className="py-3 px-4 text-right">Total Cost</th>
                      <th className="py-3 px-4 text-right">Intake Paid</th>
                      <th className="py-3 px-4 text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                    {filteredGrns.map((g) => {
                      const balanceDue = Number(g.balance_due || 0);
                      return (
                        <tr
                          key={g.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono font-bold text-teal-600 dark:text-teal-400">
                            {g.grn_number}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                            {suppliers?.find((s) => s.id === g.supplier_id)?.name ?? "Wholesale Supplier"}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-500">
                            {g.invoice_number ?? <span className="text-slate-400">—</span>}
                          </td>
                          <td className="py-3 px-4 text-center font-mono">
                            <div>{g.items?.length ?? 0} item(s)</div>
                            {g.items && g.items.length > 0 && (
                              <div className="text-[10px] text-slate-400 truncate max-w-44 mx-auto">
                                {g.items
                                  .map((it) => `${Number(it.transaction_quantity ?? it.quantity_received)} ${it.transaction_unit_code ?? "PCS"}`)
                                  .join(", ")}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                            {fmt(g.total_cost)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                            {fmt(g.amount_paid)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                            <span
                              className={
                                balanceDue > 0
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }
                            >
                              {fmt(balanceDue)}
                            </span>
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
      ) : (
        /* ── TAB 3: CASHBOOK AUDIT LEDGER ── */
        <Card className="shadow-panel">
          <CardHeader>
            <div className="flex items-center gap-2">
              <BookOpen size={17} className="text-brand-600" />
              <CardTitle>Physical Cashbook & Expense Audit Trail</CardTitle>
            </div>
            <span className="text-xs text-slate-500 font-mono">
              Net Balance: {fmt(netCash)}
            </span>
          </CardHeader>
          <CardContent className="p-0">
            {filteredCashbook.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  title="No cashbook entries recorded"
                  detail="Operational expenses and manual cash inflows will be recorded here."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 font-semibold uppercase tracking-wider">
                      <th className="py-3 px-4">Flow</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Description / Purpose</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">Reference</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                    {filteredCashbook.map((entry) => {
                      const isInflow = entry.entry_type === "INFLOW";
                      return (
                        <tr
                          key={entry.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <Badge variant={isInflow ? "success" : "danger"} size="sm">
                              {isInflow ? (
                                <ArrowDownRight size={13} className="mr-0.5" />
                              ) : (
                                <ArrowUpRight size={13} className="mr-0.5" />
                              )}
                              {entry.entry_type}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold text-slate-600 dark:text-slate-300 text-[11px]">
                            {entry.category}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                            {entry.description}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-500">
                            {entry.payment_method}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-400">
                            {entry.reference ?? "—"}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono font-extrabold tabular-nums text-sm ${
                              isInflow
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-red-600 dark:text-red-400"
                            }`}
                          >
                            {isInflow ? "+" : "-"}
                            {fmt(entry.amount)}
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

      {/* ── Modals ── */}
      {showAddSupplier && (
        <SupplierModal
          onClose={() => setShowAddSupplier(false)}
          onDone={() => {
            setNotice("Supplier registered successfully.");
            loadData();
          }}
        />
      )}

      {showReceiveGoods && products && suppliers && (
        <ReceiveGoodsModal
          products={products}
          suppliers={suppliers}
          onClose={() => setShowReceiveGoods(false)}
          onDone={() => {
            setNotice("Wholesale shipment (GRN) received and inventory incremented.");
            loadData();
          }}
        />
      )}

      {payingSupplier && (
        <PaySupplierModal
          supplier={payingSupplier}
          onClose={() => setPayingSupplier(null)}
          onDone={() => {
            setNotice(`Payment recorded for ${payingSupplier.name}.`);
            loadData();
          }}
        />
      )}

      {showAddCashEntry && (
        <CashbookEntryModal
          onClose={() => setShowAddCashEntry(false)}
          onDone={() => {
            setNotice("Cashbook entry audited and saved.");
            loadData();
          }}
        />
      )}

      {notice && <Toast message={notice} dismiss={() => setNotice(null)} />}
    </div>
  );
}
