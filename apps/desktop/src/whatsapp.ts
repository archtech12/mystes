import { invoke } from "@tauri-apps/api/core";
import type { Order } from "./api";

/**
 * Open an external URL in the user's default browser / WhatsApp handler.
 *
 * Inside the Tauri shell we call a small Rust command (see src-tauri/src/main.rs)
 * because a webview `window.open` is not reliable across Windows builds. In a
 * plain browser (Vite dev server) we fall back to `window.open`.
 */
export async function openExternalUrl(url: string): Promise<void> {
  const isTauri =
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window);

  if (isTauri) {
    try {
      await invoke("open_external_url", { url });
      return;
    } catch {
      // Fall through to the browser behaviour if the native opener is unavailable.
    }
  }

  if (typeof window !== "undefined") {
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (!opened) window.location.href = url;
  }
}

/**
 * Turn a locally-entered phone number into the digits-only international form
 * expected by wa.me. Nigerian numbers are assumed when no country code is given.
 */
export function normalizeWhatsAppNumber(
  raw: string | null | undefined,
  defaultCountryCode = "234",
): string | null {
  if (!raw) return null;

  let digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;

  if (digits.startsWith("00")) digits = digits.slice(2);

  if (digits.startsWith("0")) {
    digits = `${defaultCountryCode}${digits.slice(1)}`;
  } else if (digits.length === 10) {
    digits = `${defaultCountryCode}${digits}`;
  } else if (
    !digits.startsWith(defaultCountryCode) &&
    digits.length < 11
  ) {
    // A short local number without a leading zero, e.g. 803 000 0000.
    digits = `${defaultCountryCode}${digits}`;
  }

  // E.164 numbers are 8–15 digits; reject obvious junk before building a link.
  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

export interface ReceiptShareOptions {
  shopName?: string;
  shopAddress?: string;
  shopPhone?: string;
  customerPhone?: string | null;
  customerName?: string | null;
  cashierName?: string | null;
  footerNote?: string;
}

function money(value: string | number | null | undefined): string {
  return `₦${Number(value ?? 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string | null | undefined): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
}

function formatQuantity(value: string | number | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return String(value ?? "");
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(4)));
}

/**
 * Build a clean, readable WhatsApp message for a receipt. It mirrors the printed
 * receipt's key fields so the customer can keep it as proof of purchase.
 */
export function buildReceiptMessage(order: Order, options: ReceiptShareOptions = {}): string {
  const shopName = options.shopName?.trim() || "STES SmartTrade";
  const customerName = order.customer_name || options.customerName || "Customer";
  const balance = Number(order.balance_due ?? 0);

  const lines: string[] = [];
  lines.push(`*${shopName}*`);
  lines.push(`*RECEIPT ${order.receipt_number}*`);
  lines.push(`Date: ${formatDate(order.created_at)}`);
  lines.push(`Customer: ${customerName}`);
  if (options.cashierName) lines.push(`Served by: ${options.cashierName}`);
  if (options.shopPhone) lines.push(`Shop: ${options.shopPhone}`);
  lines.push("");
  lines.push("*ITEMS*");

  order.items.forEach((item, index) => {
    const qty = formatQuantity(item.transaction_quantity ?? item.quantity);
    const unit = item.transaction_unit_code ? ` ${item.transaction_unit_code}` : "";
    lines.push(
      `${index + 1}. ${item.product_name} — ${qty}${unit} × ${money(item.unit_price)} = ${money(item.line_total)}`,
    );
  });

  lines.push("");
  lines.push(`Subtotal: ${money(order.subtotal)}`);
  if (Number(order.discount ?? 0) > 0) {
    lines.push(`Discount: -${money(order.discount)}`);
  }
  if (order.charges && order.charges.length > 0) {
    order.charges.forEach((charge) => {
      lines.push(`${charge.label}: +${money(charge.amount)}`);
    });
  } else if (Number(order.additional_charges_total ?? 0) > 0) {
    lines.push(`Additional charges: +${money(order.additional_charges_total)}`);
  }
  lines.push(`*TOTAL: ${money(order.total_amount)}*`);
  lines.push(`Paid (${order.payment_method}): ${money(order.amount_paid)}`);
  if (Number(order.change_given ?? 0) > 0) {
    lines.push(`Change: ${money(order.change_given)}`);
  }
  if (balance > 0) {
    lines.push(`*BALANCE DUE: ${money(balance)}*`);
  }
  lines.push("");
  lines.push(options.footerNote?.trim() || "Thank you for your patronage!");

  // Keep the deep link comfortably inside browser/WhatsApp URL limits.
  const maxLength = 3000;
  let message = lines.join("\n");
  if (message.length > maxLength) {
    message = `${message.slice(0, maxLength - 24)}\n…(message shortened)`;
  }
  return message;
}

export function buildWhatsAppUrl(
  customerPhone: string | null | undefined,
  message: string,
): string {
  const phone = normalizeWhatsAppNumber(customerPhone);
  const text = encodeURIComponent(message);
  if (!phone) return `https://wa.me/?text=${text}`;
  return message ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/${phone}`;
}

/** Open a WhatsApp chat with a customer, optionally with a pre-filled message. */
export async function openWhatsAppChat(
  customerPhone: string | null | undefined,
  message = "",
): Promise<string> {
  const url = buildWhatsAppUrl(customerPhone, message);
  await openExternalUrl(url);
  return url;
}

/** Open WhatsApp with a receipt message pre-filled for the customer's phone. */
export async function shareReceiptOnWhatsApp(
  order: Order,
  options: ReceiptShareOptions = {},
): Promise<string> {
  const message = buildReceiptMessage(order, options);
  const url = buildWhatsAppUrl(options.customerPhone, message);
  await openExternalUrl(url);
  return url;
}
