import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  FileText,
  MessageCircle,
  Printer,
  Store,
  X,
} from "lucide-react";
import { Order } from "../../api";
import { useAppStore } from "../../store";
import { shareReceiptOnWhatsApp } from "../../whatsapp";
import { Badge, Button } from "../ui";

export type ReceiptFormat = "A4" | "A5" | "80mm" | "58mm";

export interface ReceiptModalProps {
  order: Order;
  onClose: () => void;
  shopName?: string;
  shopAddress?: string;
  shopPhone?: string;
  customerPhone?: string | null;
  customerAddress?: string | null;
  isReprint?: boolean;
}

function fmt(val: string | number | undefined | null): string {
  return `₦${Number(val ?? 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function ReceiptModal({
  order,
  onClose,
  shopName,
  shopAddress,
  shopPhone,
  customerPhone,
  customerAddress,
  isReprint = false,
}: ReceiptModalProps) {
  const { businessProfile, printerSettings, currentUser } = useAppStore();
  const [format, setFormat] = useState<ReceiptFormat>(printerSettings.paperWidth);
  const [sharing, setSharing] = useState(false);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const portalRef = useRef<HTMLDivElement | null>(null);

  // Create a dedicated print portal div and attach to body
  useEffect(() => {
    const portal = document.createElement("div");
    portal.id = "print-portal";
    portal.style.cssText =
      "display:none;position:absolute;top:0;left:0;width:100%;background:#fff;";
    document.body.appendChild(portal);
    portalRef.current = portal;
    return () => {
      document.body.removeChild(portal);
    };
  }, []);

  const effectiveName = shopName ?? businessProfile.shopName;
  const effectiveAddress = shopAddress ?? businessProfile.shopAddress;
  const effectivePhone = shopPhone ?? businessProfile.shopPhone;

  const balanceDue = Number(order.balance_due ?? 0);
  const paymentStatus =
    order.payment_status ??
    (balanceDue > 0 ? (Number(order.amount_paid) > 0 ? "PARTIAL" : "UNPAID") : "PAID");

  const docTitle =
    paymentStatus === "PAID"
      ? "OFFICIAL SALES RECEIPT"
      : paymentStatus === "PARTIAL"
      ? "PARTIAL PAYMENT INVOICE"
      : "CREDIT SALES INVOICE";

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handlePrint = () => {
    const portal = portalRef.current;
    const receipt = document.getElementById("printable-receipt");
    if (portal && receipt) {
      // Clone receipt content into the isolated print portal
      portal.innerHTML = "";
      const clone = receipt.cloneNode(true) as HTMLElement;
      clone.style.width = "100%";
      clone.style.maxWidth = "100%";
      clone.style.boxShadow = "none";
      clone.style.border = "none";
      clone.style.overflow = "hidden";
      portal.appendChild(clone);
    }
    const prevTitle = document.title;
    document.title = `Receipt-${order.receipt_number}`;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
      if (portal) portal.innerHTML = "";
    }, 500);
  };

  const handleWhatsApp = async () => {
    setSharing(true);
    setShareNotice(null);
    try {
      await shareReceiptOnWhatsApp(order, {
        shopName: effectiveName,
        shopAddress: effectiveAddress,
        shopPhone: effectivePhone,
        customerPhone,
        customerName: order.customer_name,
        cashierName: currentUser?.full_name,
        footerNote: businessProfile.receiptFooterNote,
      });
      setShareNotice(
        customerPhone
          ? "WhatsApp opened with this receipt."
          : "Select a contact in WhatsApp to send this receipt.",
      );
    } catch (err) {
      setShareNotice((err as Error).message || "Could not open WhatsApp.");
    } finally {
      setSharing(false);
    }
  };

  const formattedDate = new Date(order.created_at || Date.now()).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const formatQty = (q: number | string | null | undefined): string => {
    const n = Number(q ?? 0);
    if (!Number.isFinite(n)) return String(q ?? 0);
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(4)));
  };

  const isSheet = format === "A4" || format === "A5";
  const containerWidth =
    format === "A4"
      ? "720px"
      : format === "A5"
      ? "520px"
      : format === "80mm"
      ? "310px"
      : "225px";

  const statusBadgeVariant =
    paymentStatus === "PAID" ? "success" : paymentStatus === "PARTIAL" ? "warning" : "danger";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-sm animate-in fade-in duration-150 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl shadow-floating border border-slate-200 dark:border-slate-800 flex flex-col max-h-[94vh] overflow-hidden print:shadow-none print:border-none print:max-h-none">
        {/* Header Controls */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 print:hidden">
          <div className="flex items-center gap-2.5">
            {paymentStatus === "PAID" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            ) : (
              <Clock className="w-5 h-5 text-amber-500" />
            )}
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 m-0">
                  {docTitle} #{order.receipt_number}
                </h3>
                <Badge variant={statusBadgeVariant} size="sm">
                  {paymentStatus}
                </Badge>
                {order.status === "PARTIALLY_RETURNED" && (
                  <Badge variant="warning" size="sm">
                    Partially returned
                  </Badge>
                )}
                {order.status === "REFUNDED" && (
                  <Badge variant="danger" size="sm">
                    Refunded
                  </Badge>
                )}
                {isReprint && (
                  <Badge variant="neutral" size="sm">
                    Reprint
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Format Selector: A4 / A5 / 80mm / 58mm */}
            <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-slate-700/70 p-0.5 rounded-lg text-xs font-semibold select-none">
              {(["A4", "A5", "80mm", "58mm"] as ReceiptFormat[]).map((fmtOpt) => (
                <button
                  key={fmtOpt}
                  type="button"
                  onClick={() => setFormat(fmtOpt)}
                  className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                    format === fmtOpt
                      ? "bg-white dark:bg-slate-800 text-brand-600 dark:text-brand-300 shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                  }`}
                >
                  {fmtOpt}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Close receipt"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Document Preview Area */}
        <div className="min-h-0 flex-1 overflow-y-auto p-6 bg-slate-100/80 dark:bg-slate-950/60 flex justify-center items-start print:p-0 print:bg-white print:overflow-visible">
          <div
            id="printable-receipt"
            style={{ width: containerWidth }}
            className={`h-fit shrink-0 bg-white text-slate-900 rounded-lg shadow-sm border border-slate-300 transition-all duration-200 print:shadow-none print:border-none ${
              isSheet ? "p-8 font-sans text-xs" : "p-4 font-mono text-[11px]"
            } leading-relaxed`}
          >
            {/* ── COMPACT DOCUMENT HEADER ── */}
            <div
              className={`${
                isSheet
                  ? "flex items-start justify-between pb-3 border-b-2 border-slate-800 gap-4"
                  : "pb-2 border-b border-dashed border-slate-300 space-y-1"
              }`}
            >
              {/* Business Identity: Row 1 (Logo + Name), Row 2 (Address), Row 3 (Tel | Email), Row 4 (Reg/Tax) */}
              <div className={isSheet ? "flex items-start gap-2.5 flex-1 min-w-0" : "text-center"}>
                <div
                  className={`${
                    isSheet
                      ? "w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0 mt-0.5"
                      : "inline-flex items-center justify-center mr-1.5 align-middle"
                  }`}
                >
                  <Store size={isSheet ? 18 : 14} className={isSheet ? "text-white" : "text-slate-800"} />
                </div>
                <div className={isSheet ? "min-w-0" : ""}>
                  <h4
                    className={`font-extrabold tracking-tight uppercase m-0 leading-tight ${
                      isSheet ? "text-base text-slate-900" : "text-xs inline-block align-middle"
                    }`}
                  >
                    {effectiveName}
                  </h4>
                  {effectiveAddress && isSheet && (
                    <p className="text-[10px] text-slate-600 m-0 mt-0.5 leading-snug">
                      {effectiveAddress}
                    </p>
                  )}
                  {isSheet && <div
                    className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-600 mt-0.5 ${
                      isSheet ? "" : "justify-center"
                    }`}
                  >
                    {effectivePhone && <span>Tel: {effectivePhone}</span>}
                    {effectivePhone && businessProfile.email && <span className="text-slate-300">|</span>}
                    {businessProfile.email && <span className="break-all">{businessProfile.email}</span>}
                  </div>}
                  {businessProfile.taxNumber && isSheet && (
                    <p className="text-[9px] text-slate-500 m-0 mt-0.5 font-medium">
                      Reg / Tax ID: {businessProfile.taxNumber}
                    </p>
                  )}
                </div>
              </div>

              <div className={isSheet ? "text-right shrink-0" : "text-center pt-1"}>
                <div
                  className={`inline-block font-extrabold uppercase tracking-wider ${
                    isSheet
                      ? "text-xs px-2.5 py-1 bg-slate-900 text-white rounded"
                      : "text-[10px] bg-slate-100 px-2 py-0.5 rounded text-slate-900 border border-slate-300"
                  }`}
                >
                  {docTitle}
                </div>
                {isReprint && (
                  <p className="text-[9px] font-bold uppercase text-slate-500 mt-0.5 m-0">
                    [DUPLICATE / REPRINT]
                  </p>
                )}
              </div>
            </div>

            {/* Transaction essentials stay compact on thermal paper so item rows get priority. */}
            <div
              className={`${
                isSheet
                  ? "grid grid-cols-2 gap-x-6 gap-y-1 py-2.5 border-b border-slate-300 text-[11px]"
                  : "grid grid-cols-2 gap-x-2 gap-y-0.5 py-2 border-b border-dashed border-slate-300 text-[10px]"
              }`}
            >
              <div className="truncate">
                <span className="text-slate-500">Receipt: </span>
                <span className="font-bold font-mono">{order.receipt_number}</span>
              </div>
              <div className="text-right truncate">
                <span className="text-slate-500">Date: </span>
                <span>{formattedDate}</span>
              </div>
              <div className="truncate">
                <span className="text-slate-500">Customer: </span>
                <span className="font-bold">{order.customer_name ?? "Walk-in"}</span>
              </div>
              <div className={`text-right truncate ${isSheet ? "" : "hidden"}`}>
                <span className="text-slate-500">Staff: </span>
                <span>{currentUser?.full_name ?? "Station 1"}</span>
              </div>
              {(customerPhone || customerAddress) && (
                <div className="col-span-2 flex flex-wrap justify-between gap-x-2 text-[9px] text-slate-600 pt-0.5 border-t border-slate-100">
                  {customerPhone && <span>Tel: {customerPhone}</span>}
                  {customerAddress && <span className="truncate">{customerAddress}</span>}
                </div>
              )}
            </div>

            {/* ── FORMAL GOODS TABLE: S/N | Qty | Description | Rate | Amount ── */}
            <div className="py-3">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-y border-slate-800 bg-slate-100 text-[10px] font-bold uppercase text-slate-800">
                    <th className="py-1.5 px-1.5 w-8">S/N</th>
                    <th className="py-1.5 px-1.5 text-right w-10">Qty</th>
                    <th className="py-1.5 px-1.5">Description of Goods</th>
                    {isSheet && <th className="py-1.5 px-1.5 text-right">Rate</th>}
                    <th className="py-1.5 px-1.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {order.items.map((item, index) => (
                    <tr key={item.id} className={isSheet ? "text-xs" : "text-[10px]"}>
                      <td className={`${isSheet ? "py-2 px-1.5" : "py-1 px-1"} text-slate-500 tabular-nums align-top`}>
                        {index + 1}
                      </td>
                      <td className={`${isSheet ? "py-2 px-1.5" : "py-1 px-1"} text-right font-bold tabular-nums align-top whitespace-nowrap`}>
                        {formatQty(item.transaction_quantity ?? item.quantity)}{item.transaction_unit_code ? ` ${item.transaction_unit_code}` : ""}
                      </td>
                      <td className={`${isSheet ? "py-2 px-1.5" : "py-1 px-1"} align-top`}>
                        {isSheet ? (
                          <div className="font-semibold text-slate-900">{item.product_name}</div>
                        ) : (
                          <div className="flex flex-wrap items-baseline justify-between gap-x-1.5">
                            <span className="font-semibold text-slate-900">{item.product_name}</span>
                            <span className="text-[9px] text-slate-500 whitespace-nowrap">
                              {fmt(item.unit_price)}
                            </span>
                          </div>
                        )}
                      </td>
                      {isSheet && (
                        <td className="py-2 px-1.5 text-right tabular-nums text-slate-700 align-top">
                          {fmt(item.unit_price)}
                        </td>
                      )}
                      <td className={`${isSheet ? "py-2 px-1.5" : "py-1 px-1"} text-right font-bold tabular-nums align-top whitespace-nowrap`}>
                        {fmt(item.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* ── FINANCIAL SUMMARY & PAYMENT STATUS ── */}
            <div
              className={`border-t-2 border-slate-800 pt-3 pb-3 ${
                isSheet ? "grid grid-cols-2 gap-6 items-start" : "space-y-2"
              }`}
            >
              <div className="text-[11px] space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-semibold">Payment Method:</span>
                  <span className="font-bold">{order.payment_method}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-semibold">Payment Status:</span>
                  <span
                    className={`font-extrabold uppercase px-1.5 py-0.5 rounded text-[10px] ${
                      paymentStatus === "PAID"
                        ? "bg-emerald-100 text-emerald-800"
                        : paymentStatus === "PARTIAL"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {paymentStatus}
                  </span>
                </div>
              </div>

              <div className="space-y-1 text-right text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Subtotal:</span>
                  <span className="tabular-nums font-medium">{fmt(order.subtotal)}</span>
                </div>
                {Number(order.discount ?? 0) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount:</span>
                    <span className="tabular-nums">-{fmt(order.discount)}</span>
                  </div>
                )}
                {order.charges && order.charges.length > 0 ? (
                  order.charges.map((ch) => (
                    <div key={ch.id} className="flex justify-between text-slate-700">
                      <span>{ch.label}:</span>
                      <span className="tabular-nums">+{fmt(ch.amount)}</span>
                    </div>
                  ))
                ) : Number(order.additional_charges_total ?? 0) > 0 ? (
                  <div className="flex justify-between text-slate-700">
                    <span>Additional Charges:</span>
                    <span className="tabular-nums">+{fmt(order.additional_charges_total)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between font-extrabold text-sm pt-1 border-t border-slate-300">
                  <span>GRAND TOTAL:</span>
                  <span className="tabular-nums">{fmt(order.total_amount)}</span>
                </div>
                <div className="flex justify-between pt-1">
                  <span className="text-slate-600">Amount Paid:</span>
                  <span className="tabular-nums font-bold">{fmt(order.amount_paid)}</span>
                </div>
                {Number(order.change_given) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Change Given:</span>
                    <span className="tabular-nums">{fmt(order.change_given)}</span>
                  </div>
                )}
                {balanceDue > 0 && (
                  <div className="flex justify-between text-rose-700 font-extrabold pt-1 border-t border-dashed border-rose-300">
                    <span>BALANCE DUE:</span>
                    <span className="tabular-nums">{fmt(balanceDue)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* ── SIGNATURES (A4 / A5 FORMAL DOCUMENT) ── */}
            {isSheet && (
              <div className="grid grid-cols-2 gap-12 pt-8 pb-4 border-t border-slate-200 text-[11px] text-slate-600">
                <div>
                  <div className="border-b border-slate-400 h-6 mb-1" />
                  <p className="m-0 font-semibold text-center">Customer&apos;s Signature &amp; Date</p>
                </div>
                <div>
                  <div className="border-b border-slate-400 h-6 mb-1" />
                  <p className="m-0 font-semibold text-center">Authorised Staff Signature</p>
                </div>
              </div>
            )}

            {/* ── FOOTER NOTICE ── */}
            <div className="text-center pt-3 border-t border-dashed border-slate-300 text-[10px] text-slate-500 space-y-1">
              <p className="font-semibold m-0">
                {businessProfile.receiptFooterNote || "Thank you for your patronage!"}
              </p>
              <div className="pt-1 text-[8px] tracking-widest uppercase">
                *** {effectiveName} • STES 2.0 ***
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="md" onClick={handlePrint} leftIcon={<Printer size={15} />}>
                Print ({format})
              </Button>
              <Button variant="outline" size="md" onClick={handlePrint} leftIcon={<FileText size={15} />}>
                Save as PDF
              </Button>
              <Button
                variant="outline"
                size="md"
                onClick={handleWhatsApp}
                loading={sharing}
                disabled={sharing}
                leftIcon={<MessageCircle size={15} className="text-emerald-600" />}
                title={
                  customerPhone
                    ? `Send this receipt to ${customerPhone} on WhatsApp`
                    : "No phone number saved for this customer. WhatsApp will ask you to choose a contact."
                }
              >
                Send on WhatsApp
              </Button>
            </div>
            <Button variant="primary" size="md" onClick={onClose}>
              {isReprint ? "Close" : "Done (New Sale)"}
            </Button>
          </div>
          {shareNotice && (
            <p className="m-0 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {shareNotice}
            </p>
          )}
          {!customerPhone && (
            <p className="m-0 text-[11px] text-amber-600 dark:text-amber-400">
              Tip: add a phone number to this customer in Customers → Edit Profile to send
              receipts directly to their WhatsApp.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
