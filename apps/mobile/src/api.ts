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

function serverBase(): string {
  if (!activeConfig?.serverUrl) {
    throw new Error("Shop Server URL is not configured.");
  }
  return activeConfig.serverUrl.replace(/\/+$/, "");
}

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      throw new Error("The shop PC did not answer within 8 seconds.");
    }
    throw new Error((err as Error).message || "Network request failed");
  } finally {
    clearTimeout(timer);
  }
}

async function stesFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const base = serverBase();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(activeConfig?.pairingToken ? { "X-STES-Terminal": activeConfig.pairingToken } : {}),
    ...(activeUserToken ? { "X-STES-User-Token": activeUserToken } : {}),
  };

  const res = await fetchWithTimeout(`${base}/api/v1${path}`, { ...init, headers });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((body && typeof body.detail === "string" && body.detail) || `Request failed (${res.status})`);
  }
  return body as T;
}

export async function verifyServerPairing(): Promise<void> {
  const base = serverBase();
  let health: Response;
  try {
    health = await fetchWithTimeout(`${base}/api/v1/health`);
  } catch (err) {
    throw new Error(
      `The phone cannot reach ${base}. Use the same Wi-Fi as the shop PC, quit STES on the PC and open it again after LAN Server is on, and allow STES through Windows Firewall for port 8765. ${(err as Error).message}`,
    );
  }
  if (!health.ok) {
    throw new Error(`The shop PC at ${base} answered, but it is not a healthy STES server (${health.status}).`);
  }
  const verify = await fetchWithTimeout(`${base}/api/v1/deployment/terminal/verify`, {
    headers: activeConfig?.pairingToken ? { "X-STES-Terminal": activeConfig.pairingToken } : {},
  });
  if (verify.status === 401) {
    throw new Error("The shop PC is reachable, but this pairing code was rejected. Scan the QR on the shop PC again.");
  }
  if (verify.status === 403) {
    throw new Error("That PC is reachable, but LAN Server is turned off. Turn it on in Settings, quit STES, and open it again.");
  }
  if (!verify.ok) {
    throw new Error(`Pairing was refused by the shop PC (${verify.status}).`);
  }
}

export const pinLogin = async (username: string, pin: string) => {
  try {
    return await stesFetch<{ token: string; user: StaffUser }>("/auth/pin-login", {
      method: "POST",
      body: JSON.stringify({ username, pin }),
    });
  } catch (err) {
    // Older shop PCs only exposed the PIN-only quick login. Fall back so a
    // phone that was paired before the upgrade can still sign staff in.
    if ((err as Error).message === "Not Found") {
      return stesFetch<{ token: string; user: StaffUser }>("/auth/quick-login", {
        method: "POST",
        body: JSON.stringify({ pin }),
      });
    }
    throw err;
  }
};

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
