/**
 * STES Mobile API Client
 * Connects directly to the shop's STES 2.0 Server PC (/api/v1)
 * using X-STES-Terminal + X-STES-User-Token authentication.
 */

export type ServerConfig = {
  serverUrl: string;
  pairingToken: string;
};

export type StaffUser = {
  id: number;
  username: string;
  full_name: string;
  role: string;
};

export type MobileProduct = {
  id: number;
  sku: string;
  barcode?: string | null;
  name: string;
  selling_price: string | number;
  total_quantity_on_hand: number;
  unit_of_measure: string;
  reorder_level: number;
  default_sale_unit_id?: number | null;
};

export type MobileProductUnit = {
  id: number;
  unit_code?: string | null;
  unit_name?: string | null;
  base_quantity_per_unit: number;
  selling_price?: string | number | null;
  is_sales_unit: boolean;
  is_active: boolean;
};

let activeConfig: ServerConfig | null = null;
let activeUserToken: string | null = null;

export function setServerConfig(cfg: ServerConfig | null): void {
  activeConfig = cfg;
}

export function setUserToken(token: string | null): void {
  activeUserToken = token;
}

async function stesFetch<T>(path: string, init?: RequestInit): Promise<T> {
  if (!activeConfig?.serverUrl) {
    throw new Error("Shop Server URL is not configured.");
  }
  const base = activeConfig.serverUrl.replace(/\/+$/, "");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(activeConfig.pairingToken ? { "X-STES-Terminal": activeConfig.pairingToken } : {}),
    ...(activeUserToken ? { "X-STES-User-Token": activeUserToken } : {}),
  };

  const res = await fetch(`${base}/api/v1${path}`, { ...init, headers });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((body && typeof body.detail === "string" && body.detail) || `Request failed (${res.status})`);
  }
  return body as T;
}

export const verifyServerPairing = () =>
  stesFetch<{ status: string }>("/deployment/terminal/verify");

export const pinLogin = (username: string, pin: string) =>
  stesFetch<{ token: string; user: StaffUser }>("/auth/pin-login", {
    method: "POST",
    body: JSON.stringify({ username, pin }),
  });

export const getSalesToday = () =>
  stesFetch<{ total_revenue: string; order_count: number }>("/reports/sales-summary?period=today");

export const getCashbookSummary = () =>
  stesFetch<{ total_inflow: string; total_outflow: string; net_cash_balance: string }>("/finance/cashbook/summary");

export const getProducts = (search?: string) =>
  stesFetch<MobileProduct[]>(`/inventory/products${search ? `?search=${encodeURIComponent(search)}` : ""}`);

export const getProductUnits = (productId: number) =>
  stesFetch<MobileProductUnit[]>(`/inventory/products/${productId}/units`);

export const checkoutSale = (
  items: { product_id: number; quantity: number; product_unit_id?: number }[],
  paymentMethod = "CASH",
  amountPaid = 0,
) =>
  stesFetch<{ receipt_number: string; total_amount: string }>("/pos/checkout", {
    method: "POST",
    body: JSON.stringify({
      items,
      payment_method: paymentMethod,
      amount_paid: amountPaid,
      discount_amount: 0,
      charges: [],
    }),
  });
