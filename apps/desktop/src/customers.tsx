import { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Edit3,
  Eye,
  MessageCircle,
  RefreshCw,
  UserPlus,
  Users,
} from "lucide-react";
import { Customer, getCustomers } from "./api";
import { openWhatsAppChat } from "./whatsapp";
import { CustomerDrawer } from "./components/customers/customer-drawer";
import { CustomerProfileView } from "./components/customers/customer-profile-view";
import { RecordPaymentModal } from "./components/customers/record-payment-modal";
import { Badge, Button, Card, CardContent, MetricCard, SearchInput } from "./components/ui";
import { ErrorState, LoadingState, Toast } from "./ui";

function fmt(val: string | number | undefined | null): string {
  return `₦${Number(val ?? 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [owingOnly, setOwingOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"newest" | "debt" | "purchases" | "name">("newest");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [payingCustomer, setPayingCustomer] = useState<Customer | null>(null);
  const [profileRefreshKey, setProfileRefreshKey] = useState(0);

  const loadCustomers = () => {
    setLoading(true);
    setError(null);
    getCustomers()
      .then(setCustomers)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const filtered = useMemo(() => {
    let list = [...customers];
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          (c.phone && c.phone.toLowerCase().includes(q)),
      );
    }
    if (categoryFilter) {
      list = list.filter((c) => c.category === categoryFilter);
    }
    if (owingOnly) {
      list = list.filter((c) => Number(c.outstanding_balance) > 0);
    }
    if (sortBy === "debt") {
      list.sort((a, b) => Number(b.outstanding_balance) - Number(a.outstanding_balance));
    } else if (sortBy === "purchases") {
      list.sort((a, b) => Number(b.total_purchases) - Number(a.total_purchases));
    } else if (sortBy === "name") {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [customers, search, categoryFilter, owingOnly, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page]);

  const totalReceivables = useMemo(
    () => customers.reduce((sum, c) => sum + (Number(c.outstanding_balance) || 0), 0),
    [customers],
  );
  const owingCount = useMemo(
    () => customers.filter((c) => Number(c.outstanding_balance) > 0).length,
    [customers],
  );

  if (selectedCustomerId !== null) {
    return (
      <div className="max-w-7xl mx-auto pb-12">
        <CustomerProfileView
          customerId={selectedCustomerId}
          onBack={() => {
            setSelectedCustomerId(null);
            loadCustomers();
          }}
          onEditCustomer={(cust) => {
            setEditingCustomer(cust);
            setDrawerOpen(true);
          }}
          onRecordPayment={(cust) => setPayingCustomer(cust)}
          refreshTrigger={profileRefreshKey}
          onNotify={(msg) => setNotice(msg)}
        />

        <CustomerDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          editingCustomer={editingCustomer}
          onSaved={(saved) => {
            setNotice(`Customer ${saved.name} updated.`);
            setProfileRefreshKey((k) => k + 1);
            loadCustomers();
          }}
        />

        <RecordPaymentModal
          open={Boolean(payingCustomer)}
          onClose={() => setPayingCustomer(null)}
          customer={payingCustomer}
          onSuccess={(pay) => {
            setNotice(`Payment ${pay.reference} (${fmt(pay.amount)}) posted.`);
            setProfileRefreshKey((k) => k + 1);
            loadCustomers();
          }}
        />

        {notice && <Toast message={notice} dismiss={() => setNotice(null)} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-200/80 dark:border-surface-800 pb-5">
        <div>
          <p className="text-2xs font-bold tracking-widest text-brand-600 dark:text-brand-400 uppercase mb-1">
            ACCOUNTS RECEIVABLE &amp; CRM
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-50 font-display m-0">
            Customers &amp; Ledger
          </h1>
          <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 m-0">
            Manage registered accounts, credit limits, receivables, payment settlements, and statements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadCustomers}
            disabled={loading}
            leftIcon={<RefreshCw size={14} className={loading ? "animate-spin" : ""} />}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingCustomer(null);
              setDrawerOpen(true);
            }}
            leftIcon={<UserPlus size={15} />}
          >
            Register Customer
          </Button>
        </div>
      </div>

      {/* 3-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Registered Customers"
          value={customers.length.toLocaleString()}
          sublabel="Active & archived accounts"
          accentColor="#6366f1"
          icon={<Users size={18} />}
        />
        <MetricCard
          label="Accounts Owing"
          value={owingCount.toLocaleString()}
          sublabel="Customers with active balances"
          accentColor={owingCount > 0 ? "#f59e0b" : "#10b981"}
          icon={<CreditCard size={18} />}
        />
        <MetricCard
          label="Total Receivables"
          value={fmt(totalReceivables)}
          sublabel="Total customer credit owed"
          accentColor={totalReceivables > 0 ? "#f43f5e" : "#10b981"}
          icon={<Banknote size={18} />}
        />
      </div>

      {/* Filter & Search Bar */}
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="w-full sm:w-72">
            <SearchInput
              placeholder="Search name, code, or phone…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              onClear={() => {
                setSearch("");
                setPage(1);
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Filter category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 text-xs font-semibold"
            >
              <option value="">All Categories</option>
              <option value="RETAIL">Retail</option>
              <option value="WHOLESALE">Wholesale</option>
              <option value="VIP">VIP</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setOwingOnly((v) => !v);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                owingOnly
                  ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800"
                  : "bg-surface-50 text-surface-600 border-surface-200 dark:bg-surface-800 dark:text-surface-300 dark:border-surface-700"
              }`}
            >
              Owing Only ({owingCount})
            </button>

            <select
              aria-label="Sort customers"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-2.5 py-1.5 rounded-lg border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 text-xs font-semibold"
            >
              <option value="newest">Newest First</option>
              <option value="debt">Highest Balance Due</option>
              <option value="purchases">Highest Purchases</option>
              <option value="name">Name (A-Z)</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {error && <ErrorState message={error} retry={loadCustomers} />}

      {loading ? (
        <LoadingState label="Loading customer directory…" />
      ) : (
        <Card>
          <CardContent className="p-0">
            {filtered.length === 0 ? (
              <div className="py-14 text-center">
                <Users size={32} className="mx-auto text-surface-400 mb-2" />
                <p className="text-sm font-semibold text-surface-700 dark:text-surface-300 m-0">
                  No Customers Found
                </p>
                <p className="text-xs text-surface-500 mt-1 mb-4">
                  Register a customer to track credit sales, payments, and account statements.
                </p>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEditingCustomer(null);
                    setDrawerOpen(true);
                  }}
                  leftIcon={<UserPlus size={14} />}
                >
                  Register Customer
                </Button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-surface-200 dark:border-surface-800 bg-surface-50/70 dark:bg-surface-850 text-surface-500 font-semibold uppercase tracking-wider text-2xs">
                        <th className="py-3 px-4">Code</th>
                        <th className="py-3 px-4">Customer Name</th>
                        <th className="py-3 px-4">Phone</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4 text-right">Total Purchases</th>
                        <th className="py-3 px-4 text-right">Outstanding</th>
                        <th className="py-3 px-4">Last Purchase</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-100 dark:divide-surface-800/80">
                      {paginated.map((c) => {
                        const debt = Number(c.outstanding_balance) || 0;
                        return (
                          <tr
                            key={c.id}
                            className="hover:bg-surface-50/80 dark:hover:bg-surface-800/40 transition-colors"
                          >
                            <td className="py-3 px-4 font-mono font-bold text-brand-600 dark:text-brand-400">
                              {c.code}
                            </td>
                            <td className="py-3 px-4 font-semibold text-surface-900 dark:text-surface-100">
                              <button
                                type="button"
                                onClick={() => setSelectedCustomerId(c.id)}
                                className="hover:underline text-left font-semibold cursor-pointer"
                              >
                                {c.name}
                              </button>
                            </td>
                            <td className="py-3 px-4 text-surface-600 dark:text-surface-300">
                              {c.phone ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <span>{c.phone}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      openWhatsAppChat(c.phone).catch((err) =>
                                        setNotice((err as Error).message),
                                      );
                                    }}
                                    className="p-1 rounded-md text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                                    title={`Chat with ${c.name} on WhatsApp`}
                                    aria-label={`Chat with ${c.name} on WhatsApp`}
                                  >
                                    <MessageCircle size={13} />
                                  </button>
                                </div>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <Badge variant="neutral" size="sm">
                                {c.category}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums font-medium">
                              {fmt(c.total_purchases)}
                            </td>
                            <td
                              className={`py-3 px-4 text-right tabular-nums font-bold ${
                                debt > 0
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            >
                              {fmt(debt)}
                            </td>
                            <td className="py-3 px-4 text-surface-500">
                              {c.last_purchase_date
                                ? new Date(c.last_purchase_date).toLocaleDateString()
                                : "—"}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <Badge
                                variant={
                                  c.status === "ACTIVE"
                                    ? "success"
                                    : c.status === "SUSPENDED"
                                    ? "danger"
                                    : "neutral"
                                }
                                size="sm"
                              >
                                {c.status}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setSelectedCustomerId(c.id)}
                                  leftIcon={<Eye size={12} />}
                                >
                                  Profile
                                </Button>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setPayingCustomer(c)}
                                  title="Record Payment"
                                >
                                  Pay
                                </Button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCustomer(c);
                                    setDrawerOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg text-surface-400 hover:text-surface-700 dark:hover:text-surface-200 cursor-pointer"
                                  title="Edit customer"
                                >
                                  <Edit3 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-surface-200/80 dark:border-surface-800 text-xs">
                    <span className="text-surface-500 text-2xs">
                      Page {page} of {totalPages} ({filtered.length} customers)
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page === 1}
                        className="p-1 rounded-md border border-surface-200 dark:border-surface-700 disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={page === totalPages}
                        className="p-1 rounded-md border border-surface-200 dark:border-surface-700 disabled:opacity-30 cursor-pointer"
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
      )}

      <CustomerDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        editingCustomer={editingCustomer}
        onSaved={(saved) => {
          setNotice(
            editingCustomer
              ? `Customer ${saved.name} updated.`
              : `Customer ${saved.name} (${saved.code}) registered.`,
          );
          loadCustomers();
        }}
      />

      <RecordPaymentModal
        open={Boolean(payingCustomer)}
        onClose={() => setPayingCustomer(null)}
        customer={payingCustomer}
        onSuccess={(pay) => {
          setNotice(`Payment ${pay.reference} (${fmt(pay.amount)}) posted.`);
          loadCustomers();
        }}
      />

      {notice && <Toast message={notice} dismiss={() => setNotice(null)} />}
    </div>
  );
}
