import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Banknote,
  BookOpen,
  CreditCard,
  Edit3,
  FileText,
  Info,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Printer,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import {
  Customer,
  CustomerLedgerEntry,
  CustomerPayment,
  CustomerProfile,
  CustomerStatement,
  getCustomerLedger,
  getCustomerOrders,
  getCustomerPayments,
  getCustomerProfile,
  getCustomerStatement,
  Order,
  reverseCustomerPayment,
} from "../../api";
import { useAppStore } from "../../store";
import { openWhatsAppChat, shareReceiptOnWhatsApp } from "../../whatsapp";
import { ReceiptModal } from "../pos/receipt-modal";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  MetricCard,
  Modal,
} from "../ui";
import { ErrorState, LoadingState } from "../../ui";

type ProfileTab = "overview" | "purchases" | "ledger" | "payments" | "statement";

interface CustomerProfileViewProps {
  customerId: number;
  onBack: () => void;
  onEditCustomer: (customer: Customer) => void;
  onRecordPayment: (customer: Customer) => void;
  refreshTrigger: number;
  onNotify: (msg: string) => void;
}

function fmt(val: string | number | undefined | null): string {
  return `₦${Number(val ?? 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function CustomerProfileView({
  customerId,
  onBack,
  onEditCustomer,
  onRecordPayment,
  refreshTrigger,
  onNotify,
}: CustomerProfileViewProps) {
  const { businessProfile } = useAppStore();
  const [tab, setTab] = useState<ProfileTab>("overview");
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ledger, setLedger] = useState<CustomerLedgerEntry[]>([]);
  const [payments, setPayments] = useState<CustomerPayment[]>([]);
  const [statement, setStatement] = useState<CustomerStatement | null>(null);

  const [stmtFrom, setStmtFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().split("T")[0];
  });
  const [stmtTo, setStmtTo] = useState(() => new Date().toISOString().split("T")[0]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reprintOrder, setReprintOrder] = useState<Order | null>(null);
  const [reversingPayment, setReversingPayment] = useState<CustomerPayment | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [reversing, setReversing] = useState(false);

  const loadProfileData = () => {
    setLoading(true);
    setError(null);
    Promise.all([
      getCustomerProfile(customerId),
      getCustomerOrders(customerId),
      getCustomerLedger(customerId),
      getCustomerPayments(customerId),
    ])
      .then(([prof, ord, led, pay]) => {
        setProfile(prof);
        setOrders(ord);
        setLedger(led);
        setPayments(pay);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadProfileData();
  }, [customerId, refreshTrigger]);

  useEffect(() => {
    if (tab === "statement") {
      getCustomerStatement(customerId, stmtFrom, stmtTo)
        .then(setStatement)
        .catch(() => {});
    }
  }, [tab, customerId, stmtFrom, stmtTo, refreshTrigger]);

  const handleConfirmReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingPayment || !reverseReason.trim()) return;
    setReversing(true);
    try {
      await reverseCustomerPayment(reversingPayment.id, reverseReason.trim());
      setReversingPayment(null);
      setReverseReason("");
      onNotify(`Payment ${reversingPayment.reference} reversed.`);
      loadProfileData();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setReversing(false);
    }
  };

  if (loading && !profile) return <LoadingState label="Loading customer profile…" />;
  if (error) return <ErrorState message={error} retry={loadProfileData} />;
  if (!profile) return null;

  const debtNum = Number(profile.outstanding_balance) || 0;
  const creditLimitNum = Number(profile.credit_limit) || 0;

  const handleChatOnWhatsApp = async () => {
    try {
      await openWhatsAppChat(
        profile.phone,
        `Hello ${profile.name}, this is ${businessProfile.shopName}.`,
      );
    } catch (err) {
      onNotify((err as Error).message || "Could not open WhatsApp.");
    }
  };

  const handleShareReceipt = async (ord: Order) => {
    try {
      await shareReceiptOnWhatsApp(ord, {
        shopName: businessProfile.shopName,
        shopAddress: businessProfile.shopAddress,
        shopPhone: businessProfile.shopPhone,
        customerPhone: profile.phone,
        customerName: profile.name,
        footerNote: businessProfile.receiptFooterNote,
      });
      onNotify("WhatsApp opened with the receipt.");
    } catch (err) {
      onNotify((err as Error).message || "Could not open WhatsApp.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-200/80 dark:border-surface-800 pb-4 print:hidden">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={onBack} leftIcon={<ArrowLeft size={14} />}>
            Directory
          </Button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50 m-0">
                {profile.name}
              </h1>
              <Badge variant="neutral" size="sm" className="font-mono">
                {profile.code}
              </Badge>
              <Badge
                variant={
                  profile.status === "ACTIVE"
                    ? "success"
                    : profile.status === "SUSPENDED"
                    ? "danger"
                    : "neutral"
                }
                size="sm"
              >
                {profile.status}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 m-0">
              {profile.category} Account • Registered{" "}
              {new Date(profile.created_at).toLocaleDateString()}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={handleChatOnWhatsApp}
            disabled={!profile.phone}
            leftIcon={<MessageCircle size={14} className="text-emerald-600" />}
            title={
              profile.phone
                ? `Chat with ${profile.name} on WhatsApp`
                : "Add a phone number to this customer to chat on WhatsApp"
            }
          >
            WhatsApp
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onEditCustomer(profile)}
            leftIcon={<Edit3 size={14} />}
          >
            Edit Profile
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => onRecordPayment(profile)}
            leftIcon={<Banknote size={14} />}
          >
            Record Payment
          </Button>
        </div>
      </div>

      {/* 4-Card Financial KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        <MetricCard
          label="Outstanding Debt"
          value={fmt(profile.outstanding_balance)}
          sublabel={debtNum > 0 ? "Balance owed by customer" : "Account fully settled"}
          accentColor={debtNum > 0 ? "#f43f5e" : "#10b981"}
          icon={<CreditCard size={18} />}
        />
        <MetricCard
          label="Total Purchases"
          value={fmt(profile.total_purchases)}
          sublabel={`${profile.transaction_count} completed orders`}
          accentColor="#6366f1"
          icon={<ShoppingBag size={18} />}
        />
        <MetricCard
          label="Total Amount Paid"
          value={fmt(profile.total_paid)}
          sublabel="Deposits + account settlements"
          accentColor="#10b981"
          icon={<Banknote size={18} />}
        />
        <MetricCard
          label="Credit Limit"
          value={creditLimitNum > 0 ? fmt(profile.credit_limit) : "Unlimited"}
          sublabel={
            profile.available_credit !== null && profile.available_credit !== undefined
              ? `Available: ${fmt(profile.available_credit)}`
              : "No credit ceiling configured"
          }
          accentColor="#0ea5e9"
          icon={<TrendingUp size={18} />}
        />
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-surface-200 dark:border-surface-800 pb-2 print:hidden">
        {(
          [
            { id: "overview", label: "Overview", icon: Info },
            { id: "purchases", label: `Purchase History (${orders.length})`, icon: ShoppingBag },
            { id: "ledger", label: `Account Ledger (${ledger.length})`, icon: BookOpen },
            { id: "payments", label: `Payments (${payments.length})`, icon: Banknote },
            { id: "statement", label: "Customer Statement", icon: FileText },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              tab === id
                ? "bg-brand-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      {/* ─── TAB 1: OVERVIEW ─── */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-sm">Contact &amp; Account Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
                <Phone size={15} className="text-slate-400" />
                <span>{profile.phone ?? "No phone recorded"}</span>
                {profile.alt_phone && (
                  <span className="text-slate-400">({profile.alt_phone})</span>
                )}
              </div>
              <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
                <Mail size={15} className="text-slate-400" />
                <span>{profile.email ?? "No email recorded"}</span>
              </div>
              <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
                <MapPin size={15} className="text-slate-400 mt-0.5 shrink-0" />
                <span>{profile.address ?? "No address recorded"}</span>
              </div>
              {profile.notes && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 mt-2">
                  <strong className="block text-[11px] uppercase text-slate-400 mb-1">
                    Notes
                  </strong>
                  {profile.notes}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-sm">Customer Buying Insights</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {profile.transaction_count === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  Insufficient purchase history to compute buying insights yet.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 block">Average Order Value</span>
                      <strong className="text-sm font-bold tabular-nums">
                        {fmt(profile.avg_purchase_value)}
                      </strong>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 block">Last Purchase</span>
                      <strong className="text-sm font-bold">
                        {profile.last_purchase_date
                          ? new Date(profile.last_purchase_date).toLocaleDateString()
                          : "—"}
                      </strong>
                    </div>
                  </div>

                  {profile.top_products.length > 0 && (
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Frequently Purchased Goods
                      </p>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {profile.top_products.map((tp) => (
                          <div
                            key={tp.product_id}
                            className="py-2 flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2">
                              <Package size={14} className="text-slate-400" />
                              <span className="font-semibold">{tp.product_name}</span>
                              <span className="text-[10px] font-mono text-slate-400">
                                {tp.product_sku}
                              </span>
                            </div>
                            <div className="text-right tabular-nums">
                              <span className="font-bold">{fmt(tp.total_spent)}</span>
                              <span className="text-slate-400 ml-2">
                                ({tp.total_quantity} units)
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ─── TAB 2: PURCHASE HISTORY ─── */}
      {tab === "purchases" && (
        <Card>
          <CardContent className="p-0">
            {orders.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No POS orders recorded for this customer yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500 uppercase text-[10px] font-bold">
                      <th className="py-3 px-4">Receipt #</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-right">Items</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-right">Paid</th>
                      <th className="py-3 px-4 text-right">Balance Due</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {orders.map((ord) => {
                      const bal = Number(ord.balance_due ?? 0);
                      const pStatus = ord.payment_status ?? (bal > 0 ? "PARTIAL" : "PAID");
                      return (
                        <tr key={ord.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-mono font-bold">{ord.receipt_number}</td>
                          <td className="py-3 px-4 text-slate-500">
                            {new Date(ord.created_at).toLocaleString("en-GB", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums">{ord.items.length}</td>
                          <td className="py-3 px-4 text-right font-bold tabular-nums">
                            {fmt(ord.total_amount)}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums text-emerald-600">
                            {fmt(ord.amount_paid)}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums font-bold text-rose-600">
                            {fmt(bal)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <Badge
                              variant={
                                pStatus === "PAID"
                                  ? "success"
                                  : pStatus === "PARTIAL"
                                  ? "warning"
                                  : "danger"
                              }
                              size="sm"
                            >
                              {pStatus}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setReprintOrder(ord)}
                                leftIcon={<Printer size={12} />}
                              >
                                Receipt
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleShareReceipt(ord)}
                                leftIcon={<MessageCircle size={12} className="text-emerald-600" />}
                                title={
                                  profile.phone
                                    ? `Send receipt ${ord.receipt_number} to ${profile.phone} on WhatsApp`
                                    : "No phone saved. WhatsApp will ask you to choose a contact."
                                }
                              >
                                WhatsApp
                              </Button>
                            </div>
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

      {/* ─── TAB 3: ACCOUNT LEDGER ─── */}
      {tab === "ledger" && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-brand-50/60 dark:bg-brand-950/30 border border-brand-200/80 dark:border-brand-800/60 flex items-start gap-2.5 text-xs text-brand-900 dark:text-brand-200">
            <Info size={16} className="shrink-0 mt-0.5 text-brand-600" />
            <div>
              <strong>Accounting Convention:</strong> <strong>Debit</strong> increases what the
              customer owes (credit sales, opening balances, payment reversals).{" "}
              <strong>Credit</strong> reduces what the customer owes (payments received, returns,
              credit adjustments). Running balance is computed strictly from immutable ledger
              records.
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              {ledger.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  No ledger transactions recorded for this customer.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500 uppercase text-[10px] font-bold">
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4">Description</th>
                        <th className="py-3 px-4 text-right">Debit (₦)</th>
                        <th className="py-3 px-4 text-right">Credit (₦)</th>
                        <th className="py-3 px-4 text-right">Running Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {ledger.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                            {new Date(entry.created_at).toLocaleString("en-GB", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold">{entry.reference}</td>
                          <td className="py-3 px-4">{entry.description}</td>
                          <td className="py-3 px-4 text-right tabular-nums text-rose-600 font-semibold">
                            {Number(entry.debit) > 0 ? fmt(entry.debit) : "—"}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums text-emerald-600 font-semibold">
                            {Number(entry.credit) > 0 ? fmt(entry.credit) : "—"}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums font-bold">
                            {fmt(entry.running_balance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ─── TAB 4: PAYMENTS ─── */}
      {tab === "payments" && (
        <Card>
          <CardContent className="p-0">
            {payments.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No direct account payments recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500 uppercase text-[10px] font-bold">
                      <th className="py-3 px-4">Reference</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">Notes</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {payments.map((pay) => (
                      <tr key={pay.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-mono font-bold">{pay.reference}</td>
                        <td className="py-3 px-4 text-slate-500">
                          {new Date(pay.created_at).toLocaleString("en-GB", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </td>
                        <td className="py-3 px-4">{pay.payment_method}</td>
                        <td className="py-3 px-4 text-slate-500">{pay.notes ?? "—"}</td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums text-emerald-600">
                          {fmt(pay.amount)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge
                            variant={pay.status === "COMPLETED" ? "success" : "danger"}
                            size="sm"
                          >
                            {pay.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {pay.status === "COMPLETED" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setReversingPayment(pay);
                                setReverseReason("");
                              }}
                              leftIcon={<RotateCcw size={12} />}
                            >
                              Reverse
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ─── TAB 5: CUSTOMER STATEMENT ─── */}
      {tab === "statement" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 print:hidden">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Statement Period:
              </span>
              <input
                type="date"
                value={stmtFrom}
                onChange={(e) => setStmtFrom(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <span>to</span>
              <input
                type="date"
                value={stmtTo}
                onChange={(e) => setStmtTo(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => window.print()}
              leftIcon={<Printer size={14} />}
            >
              Print / Export PDF
            </Button>
          </div>

          {statement && (
            <div className="bg-white text-slate-900 p-8 rounded-xl border border-slate-300 shadow-sm space-y-6 print:border-none print:shadow-none print:p-0">
              <div className="flex justify-between items-start border-b-2 border-slate-800 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold uppercase m-0">
                    {businessProfile.shopName}
                  </h2>
                  <p className="text-xs text-slate-600 m-0">{businessProfile.shopAddress}</p>
                  <p className="text-xs text-slate-600 m-0">Tel: {businessProfile.shopPhone}</p>
                </div>
                <div className="text-right">
                  <div className="inline-block px-3 py-1 bg-slate-900 text-white font-bold text-xs uppercase rounded">
                    CUSTOMER ACCOUNT STATEMENT
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 m-0">
                    Period: <strong>{statement.from_date}</strong> to{" "}
                    <strong>{statement.to_date}</strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-lg border border-slate-200">
                <div>
                  <span className="text-slate-500 block">Customer</span>
                  <strong className="text-sm">{statement.customer.name}</strong>
                  <div className="text-slate-600">
                    Code: {statement.customer.code} • {statement.customer.phone ?? ""}
                  </div>
                  {statement.customer.address && (
                    <div className="text-slate-600">{statement.customer.address}</div>
                  )}
                </div>
                <div className="text-right space-y-1">
                  <div>
                    Opening Balance: <strong className="tabular-nums">{fmt(statement.opening_balance)}</strong>
                  </div>
                  <div>
                    Total Debits: <strong className="tabular-nums text-rose-700">{fmt(statement.total_debits)}</strong>
                  </div>
                  <div>
                    Total Credits: <strong className="tabular-nums text-emerald-700">{fmt(statement.total_credits)}</strong>
                  </div>
                  <div className="text-sm pt-1 border-t border-slate-300">
                    Closing Balance: <strong className="tabular-nums">{fmt(statement.closing_balance)}</strong>
                  </div>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-y border-slate-800 bg-slate-100 text-[10px] font-bold uppercase">
                    <th className="py-2 px-2">Date</th>
                    <th className="py-2 px-2">Reference</th>
                    <th className="py-2 px-2">Description</th>
                    <th className="py-2 px-2 text-right">Debit</th>
                    <th className="py-2 px-2 text-right">Credit</th>
                    <th className="py-2 px-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {statement.entries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        No transactions during this statement period.
                      </td>
                    </tr>
                  ) : (
                    statement.entries.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2 px-2 whitespace-nowrap">
                          {new Date(e.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-2 px-2 font-mono">{e.reference}</td>
                        <td className="py-2 px-2">{e.description}</td>
                        <td className="py-2 px-2 text-right tabular-nums">
                          {Number(e.debit) > 0 ? fmt(e.debit) : "—"}
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums">
                          {Number(e.credit) > 0 ? fmt(e.credit) : "—"}
                        </td>
                        <td className="py-2 px-2 text-right font-bold tabular-nums">
                          {fmt(e.running_balance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Reprint Receipt Modal */}
      {reprintOrder && (
        <ReceiptModal
          order={reprintOrder}
          onClose={() => setReprintOrder(null)}
          customerPhone={profile.phone}
          customerAddress={profile.address}
          isReprint
        />
      )}

      {/* Reverse Payment Modal */}
      <Modal
        open={Boolean(reversingPayment)}
        onClose={() => setReversingPayment(null)}
        title={`Reverse Payment ${reversingPayment?.reference ?? ""}`}
        description="Reversals do not delete the original payment; they create an auditable debit entry and cashbook outflow."
        maxWidth="sm"
      >
        <form onSubmit={handleConfirmReverse} className="space-y-4">
          <Input
            label="Reason for Reversal *"
            placeholder="e.g. Bank transfer bounced / wrong account"
            value={reverseReason}
            onChange={(e) => setReverseReason(e.target.value)}
            required
            autoFocus
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReversingPayment(null)}
              disabled={reversing}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={reversing} disabled={reversing}>
              Confirm Reversal
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
