export type SystemStatus = {
  application: string;
  version: string;
  deployment_mode: string;
  database: string;
  database_engine: string;
  database_version: string;
  checked_at: string;
};

const apiBaseUrl = "http://127.0.0.1:8765/api/v1";
const clientServerStorageKey = "stes-client-server-url";
const clientTerminalStorageKey = "stes-client-terminal-token";
const userTokenStorageKey = "stes-user-token";

export type DeploymentMode = "standalone" | "server" | "client";
export type DeploymentConfiguration = {
  configured: boolean;
  mode: DeploymentMode;
  server_host: string;
  server_port: number;
  client_server_url: string | null;
  server_pairing_token?: string | null;
  client_pairing_token?: string | null;
};
export type ConnectionResult = { status: "connected" | "disconnected" | "timeout"; detail: string };

export async function getSystemStatus(): Promise<SystemStatus> {
  const response = await fetch(`${apiBaseUrl}/system/status`);
  if (!response.ok) throw new Error("The local STES service is unavailable.");
  return response.json() as Promise<SystemStatus>;
}
export function businessApiBaseUrl(): string {
  const clientServer = typeof localStorage !== "undefined" ? localStorage.getItem(clientServerStorageKey) : null;
  return clientServer ? `${clientServer}/api/v1` : apiBaseUrl;
}
export function reconcileDeploymentRouting(configuration: DeploymentConfiguration): void {
  if (configuration.mode === "client" && configuration.client_server_url) {
    localStorage.setItem(clientServerStorageKey, configuration.client_server_url);
    if (configuration.client_pairing_token) {
      localStorage.setItem(clientTerminalStorageKey, configuration.client_pairing_token);
    }
    return;
  }
  localStorage.removeItem(clientServerStorageKey);
  if (configuration.mode !== "server") {
    localStorage.removeItem(clientTerminalStorageKey);
  }
}

export async function businessRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  let terminalToken = typeof localStorage !== "undefined" ? localStorage.getItem(clientTerminalStorageKey) : null;
  if (!terminalToken) {
    const { token } = await getLocalTerminalToken();
    if (token) {
      terminalToken = token;
      if (typeof localStorage !== "undefined") localStorage.setItem(clientTerminalStorageKey, token);
    }
  }
  if (terminalToken) headers.set("X-STES-Terminal", terminalToken);
  const userToken = typeof localStorage !== "undefined" ? localStorage.getItem(userTokenStorageKey) : null;
  if (userToken) headers.set("X-STES-User-Token", userToken);
  const clientServer = typeof localStorage !== "undefined" ? localStorage.getItem(clientServerStorageKey) : null;
  let response: Response;
  try {
    response = await fetch(`${businessApiBaseUrl()}${path}`, { ...init, headers });
  } catch {
    throw new Error(
      clientServer
        ? "The shop server is unavailable. No local fallback was used."
        : "The local STES service is unavailable.",
    );
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    if (body && typeof body.detail === "string" && body.detail.trim()) {
      throw new Error(body.detail);
    }
    if (response.status === 502 || response.status === 503) {
      throw new Error("The shop server is unavailable. No local fallback was used.");
    }
    throw new Error(`Request failed (${response.status}).`);
  }
  return response.json() as Promise<T>;
}
async function request<T>(path: string, init?: RequestInit): Promise<T> { const response=await fetch(`${apiBaseUrl}${path}`,init);if(!response.ok)throw new Error((await response.json().catch(()=>null))?.detail??"Unable to contact the local STES service.");return response.json() as Promise<T>; }
export const getLocalTerminalToken = () =>
  request<{ token: string | null }>("/deployment/local-token").catch(() => ({ token: null }));
export const rotateServerPairingToken = async () => {
  const res = await request<{ token: string }>("/deployment/rotate-token", { method: "POST" });
  if (res.token && typeof localStorage !== "undefined") {
    localStorage.setItem(clientTerminalStorageKey, res.token);
  }
  return res;
};
export const getDeployment = async () => {
  const config = await request<DeploymentConfiguration>("/deployment");
  reconcileDeploymentRouting(config);
  if (config.mode === "server") {
    const { token } = await getLocalTerminalToken();
    if (token) localStorage.setItem(clientTerminalStorageKey, token);
  }
  return config;
};
export const saveDeployment = async (configuration: DeploymentConfiguration) => {
  const saved = await request<DeploymentConfiguration>("/deployment", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(configuration),
  });
  reconcileDeploymentRouting({
    ...saved,
    client_pairing_token: configuration.client_pairing_token ?? saved.client_pairing_token,
  });
  if (saved.mode === "server") {
    const { token } = await getLocalTerminalToken();
    if (token) localStorage.setItem(clientTerminalStorageKey, token);
  }
  return saved;
};
export const testConnection=(configuration:DeploymentConfiguration)=>request<ConnectionResult>("/deployment/test-connection",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(configuration)});
export type Category = { id: number; name: string; description?: string | null };
export type Unit = {
  id: number;
  code: string;
  name: string;
  dimension: string;
  allows_fractional: boolean;
  is_active: boolean;
};
export type ProductUnit = {
  id: number;
  product_id: number;
  unit_id: number;
  unit_code?: string | null;
  unit_name?: string | null;
  unit_dimension?: string | null;
  unit_allows_fractional?: boolean;
  base_quantity_per_unit: string;
  selling_price?: string | null;
  wholesale_price?: string | null;
  purchase_price?: string | null;
  barcode?: string | null;
  allows_fractional?: boolean | null;
  effective_allows_fractional?: boolean;
  is_purchase_unit: boolean;
  is_sales_unit: boolean;
  is_default_purchase: boolean;
  is_default_sale: boolean;
  is_active: boolean;
};
export type Product = {
  id: number;
  sku: string;
  barcode?: string | null;
  name: string;
  description?: string | null;
  category_id?: number | null;
  unit_of_measure: string;
  base_unit_id?: number | null;
  cost_price: string;
  selling_price: string;
  reorder_level: number;
  is_active: boolean;
  total_quantity_on_hand: number;
  default_sale_unit_id?: number | null;
  default_sale_unit_code?: string | null;
  default_sale_price?: string | null;
  default_wholesale_price?: string | null;
  default_purchase_unit_id?: number | null;
  stock_display?: string | null;
};
export type ProductCreate = {
  sku: string;
  barcode?: string | null;
  name: string;
  description?: string | null;
  category_id?: number | null;
  unit_of_measure?: string;
  base_unit_id?: number;
  cost_price: number;
  selling_price: number;
  reorder_level?: number;
  initial_quantity?: number;
};
export type StockMovement = {
  id: number;
  product_id: number;
  warehouse_id: number;
  movement_type: string;
  quantity_delta: number;
  quantity_before: number;
  quantity_after: number;
  unit_cost: string;
  reference?: string | null;
  notes?: string | null;
  product_unit_id?: number | null;
  transaction_unit_code?: string | null;
  transaction_quantity?: string | null;
  conversion_factor?: string | null;
  base_quantity?: string | null;
};
export type StockAdjustmentCreate = {
  product_id: number;
  movement_type: "ADJUSTMENT" | "RECEIPT" | "RETURN";
  quantity_delta: number;
  unit_cost?: number;
  reference?: string;
  notes?: string;
  product_unit_id?: number;
  transaction_quantity?: number;
};

export type ProductUpdate = Partial<Omit<ProductCreate, "initial_quantity">> & {
  is_active?: boolean;
};

export type LicenceStatus = {
  status:
    | "UNACTIVATED"
    | "TRIAL"
    | "ACTIVE"
    | "OFFLINE_GRACE"
    | "EXPIRED"
    | "SUSPENDED"
    | "REVOKED"
    | "CLOCK_TAMPERED"
    | "INVALID";
  is_operational: boolean;
  read_only: boolean;
  edition?: string | null;
  business_id?: string | null;
  device_id: string;
  device_pubkey: string;
  fingerprint_hash: string;
  days_remaining: number;
  expires_at?: string | null;
  offline_valid_until?: string | null;
  trial_used: boolean;
  detail: string;
  warning?: string | null;
};

export const getLicenceStatus = () => request<LicenceStatus>("/licensing/status");
export const startTrial = () => request<LicenceStatus>("/licensing/trial", { method: "POST" });
export const getOfflineActivationRequest = () =>
  request<Record<string, unknown>>("/licensing/offline-request");
export const activateOffline = (envelope: Record<string, unknown>) =>
  request<LicenceStatus>("/licensing/activate-offline", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(envelope),
  });
export const activateOnline = (licenceCode: string, portalUrl?: string) =>
  request<LicenceStatus>("/licensing/activate-online", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ licence_code: licenceCode, portal_url: portalUrl || null }),
  });

export type BackupEntry = {
  filename: string;
  size_bytes: number;
  created_at: string;
};

export const getBackups = () => businessRequest<BackupEntry[]>("/system/backups");
export const createBackup = () =>
  businessRequest<BackupEntry>("/system/backups", { method: "POST" });
export const restoreBackup = (filename: string) =>
  businessRequest<{ status: string; restored_from: string; safety_backup: string }>(
    "/system/backups/restore",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename }),
    },
  );
export const getBackupDownloadUrl = (filename: string) =>
  `${businessApiBaseUrl()}/system/backups/${encodeURIComponent(filename)}/download`;

export type BusinessProfileDto = {
  shopName: string;
  shopAddress: string;
  shopPhone: string;
  email?: string;
  taxNumber?: string;
  receiptHeaderNote?: string;
  receiptFooterNote?: string;
};

export const getBusinessProfile = () =>
  businessRequest<BusinessProfileDto>("/system/business-profile");
export const saveBusinessProfile = (payload: BusinessProfileDto) =>
  businessRequest<BusinessProfileDto>("/system/business-profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const getServerAddresses = () => request<string[]>("/deployment/server-addresses");
export const getProducts = (search?: string) =>
  businessRequest<Product[]>(`/inventory/products${search ? `?search=${encodeURIComponent(search)}` : ""}`);
export const exportCatalogJson = () =>
  businessRequest<{ version: string; exported_at: string; products: Record<string, unknown>[] }>(
    "/inventory/catalog/export?format=json",
  );
export const exportCatalogCsv = async (): Promise<string> => {
  const headers = new Headers();
  const terminalToken = typeof localStorage !== "undefined" ? localStorage.getItem(clientTerminalStorageKey) : null;
  if (terminalToken) headers.set("X-STES-Terminal", terminalToken);
  const userToken = typeof localStorage !== "undefined" ? localStorage.getItem(userTokenStorageKey) : null;
  if (userToken) headers.set("X-STES-User-Token", userToken);
  const res = await fetch(`${businessApiBaseUrl()}/inventory/catalog/export?format=csv`, { headers });
  if (!res.ok) throw new Error("Failed to export CSV catalog.");
  return res.text();
};
export const importCatalog = (payload: {
  products?: Record<string, unknown>[];
  csv_text?: string;
  on_duplicate: "skip" | "update_prices";
  price_adjustment_percent: number;
}) =>
  businessRequest<{ created: number; updated: number; skipped: number; errors: string[] }>(
    "/inventory/catalog/import",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
export const createProduct = (payload: ProductCreate) =>
  businessRequest<Product>("/inventory/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
export const updateProduct = (productId: number, payload: ProductUpdate) =>
  businessRequest<Product>(`/inventory/products/${productId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
export const updateProductStatus = (productId: number, isActive: boolean) =>
  businessRequest<Product>(`/inventory/products/${productId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ is_active: isActive }),
  });
export const getCategories = () => businessRequest<Category[]>("/inventory/categories");
export const getUnits = (includeInactive = false) =>
  businessRequest<Unit[]>(`/inventory/units${includeInactive ? "?include_inactive=true" : ""}`);
export const createUnit = (payload: { code: string; name: string; dimension?: string; allows_fractional?: boolean }) =>
  businessRequest<Unit>("/inventory/units", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
export const updateUnit = (unitId: number, payload: { name?: string; allows_fractional?: boolean; is_active?: boolean }) =>
  businessRequest<Unit>(`/inventory/units/${unitId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
export const updateUnitStatus = (unitId: number, isActive: boolean) =>
  businessRequest<Unit>(`/inventory/units/${unitId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ is_active: isActive }),
  });
export const getProductUnits = (productId: number) =>
  businessRequest<ProductUnit[]>(`/inventory/products/${productId}/units`);
export type ProductUnitCreate = {
  unit_id: number;
  base_quantity_per_unit: number;
  selling_price?: number;
  wholesale_price?: number;
  purchase_price?: number;
  barcode?: string;
  allows_fractional?: boolean | null;
  is_purchase_unit?: boolean;
  is_sales_unit?: boolean;
  is_default_purchase?: boolean;
  is_default_sale?: boolean;
};
export type ProductUnitUpdate = Partial<Omit<ProductUnitCreate, "unit_id" | "wholesale_price">> & {
  wholesale_price?: number | null;
  is_active?: boolean;
};
export const addProductUnit = (productId: number, payload: ProductUnitCreate) =>
  businessRequest<ProductUnit>(`/inventory/products/${productId}/units`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
export const updateProductUnit = (productId: number, productUnitId: number, payload: ProductUnitUpdate) =>
  businessRequest<ProductUnit>(`/inventory/products/${productId}/units/${productUnitId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
export const createCategory = (name: string, description?: string) =>
  businessRequest<Category>("/inventory/categories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, description }),
  });
export const recordStockMovement = (payload: StockAdjustmentCreate) =>
  businessRequest<StockMovement>("/inventory/movements", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
export type OrderItem = {
  id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  quantity: number;
  unit_price: string;
  line_total: string;
  product_unit_id?: number | null;
  transaction_unit_code?: string | null;
  transaction_quantity?: string | null;
  conversion_factor?: string | null;
  base_quantity?: string | null;
};

export type OrderCharge = {
  id: number;
  label: string;
  amount: string;
  notes?: string | null;
};

export type Order = {
  id: number;
  receipt_number: string;
  status: string;
  subtotal: string;
  discount: string;
  additional_charges_total?: string;
  total_amount: string;
  payment_method: string;
  amount_paid: string;
  change_given: string;
  balance_due?: string;
  payment_status?: string;
  customer_id?: number | null;
  customer_name?: string | null;
  notes?: string | null;
  created_at: string;
  items: OrderItem[];
  charges?: OrderCharge[];
};

export type CheckoutPayload = {
  items: { product_id: number; product_unit_id?: number; quantity: number; unit_price?: number }[];
  payment_method: "CASH" | "CARD" | "TRANSFER" | "CREDIT";
  amount_paid: number;
  discount?: number;
  additional_charges?: { label: string; amount: number; notes?: string }[];
  price_tier?: "RETAIL" | "WHOLESALE";
  customer_id?: number;
  customer_name?: string;
  notes?: string;
  client_request_id?: string;
};

export type SalesReturnPayload = {
  items: { product_id: number; product_unit_id?: number; quantity: number }[];
  reason?: string;
  refund_method?: "CASH" | "CARD" | "TRANSFER";
};

export const getStockMovements = (productId?: number) =>
  businessRequest<StockMovement[]>(`/inventory/movements${productId ? `?product_id=${productId}` : ""}`);

export const posCheckout = (payload: CheckoutPayload) =>
  businessRequest<Order>("/pos/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const returnOrderItems = (receiptNumber: string, payload: SalesReturnPayload) =>
  businessRequest<Order>(`/pos/orders/${encodeURIComponent(receiptNumber)}/return`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const getOrders = (search?: string) =>
  businessRequest<Order[]>(`/pos/orders${search ? `?search=${encodeURIComponent(search)}` : ""}`);

export type ExtractedLineItem = {
  raw_text: string;
  detected_product_name: string;
  quantity: number;
  detected_unit_code?: string | null;
  matched_product_unit_id?: number | null;
  matched_product_id: number | null;
  matched_product_name: string | null;
  matched_sku: string | null;
  unit_price: number | null;
  confidence: number;
  matched: boolean;
};

export type SmartCaptureResult = {
  items: ExtractedLineItem[];
  raw_notes: string | null;
  total_detected: number;
  total_matched: number;
};

export type Supplier = {
  id: number;
  name: string;
  contact_person?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  outstanding_balance: string;
};

export type SupplierCreate = {
  name: string;
  contact_person?: string;
  phone?: string;
  email?: string;
  address?: string;
};

export type GRNItem = {
  id: number;
  product_id: number;
  quantity_received: number;
  unit_cost: string;
  line_total: string;
  product_unit_id?: number | null;
  transaction_unit_code?: string | null;
  transaction_quantity?: string | null;
  conversion_factor?: string | null;
  base_quantity?: string | null;
};

export type GoodsReceivedNote = {
  id: number;
  grn_number: string;
  supplier_id: number;
  invoice_number?: string | null;
  total_cost: string;
  amount_paid: string;
  balance_due: string;
  notes?: string | null;
  created_at: string;
  items: GRNItem[];
};

export type GRNCreatePayload = {
  supplier_id: number;
  invoice_number?: string;
  items: { product_id: number; product_unit_id?: number; quantity_received: number; unit_cost: number }[];
  amount_paid?: number;
  payment_method?: string;
  notes?: string;
};

export type CashbookEntry = {
  id: number;
  entry_type: string;
  category: string;
  amount: string;
  payment_method: string;
  reference?: string | null;
  description: string;
  created_at: string;
};

export type CashbookSummary = {
  total_inflow: string;
  total_outflow: string;
  net_cash_balance: string;
};

export const parseOrderText = (text: string) =>
  businessRequest<SmartCaptureResult>("/smart-capture/parse-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });

export const parseOrderImage = (imageBase64: string, mimeType = "image/jpeg") =>
  businessRequest<SmartCaptureResult>("/smart-capture/parse-image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_base64: imageBase64, mime_type: mimeType }),
  });

export const getSuppliers = () => businessRequest<Supplier[]>("/finance/suppliers");
export const createSupplier = (payload: SupplierCreate) =>
  businessRequest<Supplier>("/finance/suppliers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const receiveGoods = (payload: GRNCreatePayload) =>
  businessRequest<GoodsReceivedNote>("/finance/grn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const getGRNs = () => businessRequest<GoodsReceivedNote[]>("/finance/grn");

export const recordSupplierPayment = (payload: { supplier_id: number; amount: number; payment_method?: string; notes?: string }) =>
  businessRequest<{ status: string; payment_reference: string }>("/finance/supplier-payments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const getCashbookEntries = () => businessRequest<CashbookEntry[]>("/finance/cashbook");
export const createCashbookEntry = (payload: {
  entry_type: "INFLOW" | "OUTFLOW";
  category: string;
  amount: number;
  payment_method?: string;
  reference?: string;
  description: string;
}) =>
  businessRequest<CashbookEntry>("/finance/cashbook", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
export const getCashbookSummary = () => businessRequest<CashbookSummary>("/finance/cashbook/summary");

// ─────────────────────────── Report types ───────────────────────────────────

export type TopProduct = {
  product_id: number;
  product_name: string;
  product_sku: string;
  total_quantity: number;
  total_revenue: string;
};

export type PaymentMethodBreakdown = {
  method: string;
  count: number;
  total: string;
};

export type SalesSummaryReport = {
  period: string;
  from_date: string;
  to_date: string;
  total_sales: string;
  transaction_count: number;
  avg_order_value: string;
  top_products: TopProduct[];
  by_payment_method: PaymentMethodBreakdown[];
};

export type CategoryValueBreakdown = {
  category_id: number | null;
  category_name: string;
  total_value: string;
  product_count: number;
};

export type InventoryValueReport = {
  total_inventory_value: string;
  total_products: number;
  low_stock_count: number;
  by_category: CategoryValueBreakdown[];
};

export type StockMovementRecord = {
  id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  movement_type: string;
  quantity_delta: number;
  quantity_before: number;
  quantity_after: number;
  unit_cost: string;
  transaction_unit_code?: string | null;
  transaction_quantity?: string | null;
  conversion_factor?: string | null;
  base_quantity?: string | null;
  reference: string | null;
  notes: string | null;
  created_at: string;
};

export type StockMovementsReport = {
  period: string;
  from_date: string;
  to_date: string;
  total_movements: number;
  movements: StockMovementRecord[];
};

export type TopSupplier = {
  supplier_id: number;
  supplier_name: string;
  total_grn_value: string;
  outstanding_balance: string;
};

export type PurchasingSummaryReport = {
  period: string;
  from_date: string;
  to_date: string;
  total_grn_value: string;
  total_grn_count: number;
  total_paid: string;
  total_outstanding: string;
  top_suppliers: TopSupplier[];
};

export type CashbookPeriodReport = {
  period: string;
  from_date: string;
  to_date: string;
  total_inflow: string;
  total_outflow: string;
  net_balance: string;
  inflow_by_category: Record<string, string>;
  outflow_by_category: Record<string, string>;
};

// ─────────────────────────── Report API functions ───────────────────────────

function buildParams(period: string, fromDate?: string, toDate?: string): string {
  const params = new URLSearchParams({ period });
  if (fromDate) params.set("from_date", fromDate);
  if (toDate) params.set("to_date", toDate);
  return params.toString();
}

export const getSalesSummary = (period = "today", fromDate?: string, toDate?: string) =>
  businessRequest<SalesSummaryReport>(`/reports/sales-summary?${buildParams(period, fromDate, toDate)}`);

export const getInventoryValueReport = () =>
  businessRequest<InventoryValueReport>("/reports/inventory-value");

export const getStockMovementsReport = (period = "today", fromDate?: string, toDate?: string, movementType?: string) => {
  const params = new URLSearchParams(buildParams(period, fromDate, toDate));
  if (movementType) params.set("movement_type", movementType);
  return businessRequest<StockMovementsReport>(`/reports/stock-movements?${params.toString()}`);
};

export const getPurchasingSummary = (period = "month", fromDate?: string, toDate?: string) =>
  businessRequest<PurchasingSummaryReport>(`/reports/purchasing-summary?${buildParams(period, fromDate, toDate)}`);

export const getCashbookPeriodSummary = (period = "month", fromDate?: string, toDate?: string) =>
  businessRequest<CashbookPeriodReport>(`/reports/cashbook-summary?${buildParams(period, fromDate, toDate)}`);

// ─────────────────────────── Smart Capture Config ───────────────────────────

export type SmartCaptureProviderStatus = {
  provider: "gemini" | "mock" | "none";
  model: string;
  configured: boolean;
  source: string;
};

export const getSmartCaptureStatus = () =>
  businessRequest<SmartCaptureProviderStatus>("/smart-capture/status");

export const saveSmartCaptureConfig = (geminiApiKey: string, model = "gemini-2.0-flash") =>
  businessRequest<SmartCaptureProviderStatus>("/smart-capture/config", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gemini_api_key: geminiApiKey, model }),
  });

export const clearSmartCaptureConfig = () =>
  businessRequest<SmartCaptureProviderStatus>("/smart-capture/config", {
    method: "DELETE",
  });

// ─────────────────────────── Customer & Ledger ──────────────────────────────

export type CustomerCategory = "RETAIL" | "WHOLESALE" | "VIP";
export type CustomerStatus = "ACTIVE" | "SUSPENDED" | "ARCHIVED";

export type Customer = {
  id: number;
  code: string;
  name: string;
  phone?: string | null;
  alt_phone?: string | null;
  address?: string | null;
  email?: string | null;
  category: CustomerCategory;
  credit_limit: string;
  outstanding_balance: string;
  status: CustomerStatus;
  notes?: string | null;
  created_at: string;
  total_purchases: string;
  transaction_count: number;
  last_purchase_date?: string | null;
};

export type TopCustomerProduct = {
  product_id: number;
  product_name: string;
  product_sku: string;
  total_quantity: number;
  total_spent: string;
};

export type CustomerProfile = Customer & {
  total_paid: string;
  available_credit?: string | null;
  avg_purchase_value: string;
  top_products: TopCustomerProduct[];
};

export type CustomerCreate = {
  name: string;
  phone?: string;
  alt_phone?: string;
  address?: string;
  email?: string;
  category?: CustomerCategory;
  credit_limit?: number;
  opening_balance?: number;
  status?: CustomerStatus;
  notes?: string;
};

export type CustomerUpdate = Partial<Omit<CustomerCreate, "opening_balance">>;

export type CustomerPayment = {
  id: number;
  reference: string;
  customer_id: number;
  amount: string;
  payment_method: string;
  bank_details?: string | null;
  notes?: string | null;
  status: "COMPLETED" | "REVERSED";
  created_by?: string | null;
  created_at: string;
};

export type CustomerPaymentCreate = {
  amount: number;
  payment_method: "CASH" | "TRANSFER" | "CARD";
  reference?: string;
  bank_details?: string;
  notes?: string;
};

export type CustomerLedgerEntry = {
  id: number;
  customer_id: number;
  entry_type: string;
  reference: string;
  description: string;
  debit: string;
  credit: string;
  running_balance: string;
  related_order_id?: number | null;
  related_payment_id?: number | null;
  created_by?: string | null;
  created_at: string;
};

export type CustomerStatement = {
  customer: Customer;
  from_date: string;
  to_date: string;
  opening_balance: string;
  total_debits: string;
  total_credits: string;
  closing_balance: string;
  entries: CustomerLedgerEntry[];
};

export const getCustomers = (params?: {
  search?: string;
  category?: string;
  status?: string;
  has_debt?: boolean;
}) => {
  const qs = new URLSearchParams();
  if (params?.search) qs.set("search", params.search);
  if (params?.category) qs.set("category", params.category);
  if (params?.status) qs.set("status", params.status);
  if (params?.has_debt) qs.set("has_debt", "true");
  const query = qs.toString();
  return businessRequest<Customer[]>(`/customers${query ? `?${query}` : ""}`);
};

export const createCustomer = (payload: CustomerCreate) =>
  businessRequest<Customer>("/customers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const getCustomerProfile = (customerId: number) =>
  businessRequest<CustomerProfile>(`/customers/${customerId}`);

export const updateCustomer = (customerId: number, payload: CustomerUpdate) =>
  businessRequest<Customer>(`/customers/${customerId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const getCustomerOrders = (customerId: number) =>
  businessRequest<Order[]>(`/customers/${customerId}/orders`);

export const getCustomerLedger = (customerId: number) =>
  businessRequest<CustomerLedgerEntry[]>(`/customers/${customerId}/ledger`);

export const getCustomerPayments = (customerId: number) =>
  businessRequest<CustomerPayment[]>(`/customers/${customerId}/payments`);

export const recordCustomerPayment = (customerId: number, payload: CustomerPaymentCreate) =>
  businessRequest<CustomerPayment>(`/customers/${customerId}/payments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const reverseCustomerPayment = (paymentId: number, reason: string) =>
  businessRequest<CustomerPayment>(`/customers/payments/${paymentId}/reverse`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });

export const recordCustomerAdjustment = (
  customerId: number,
  payload: { debit: number; credit: number; description: string; reference?: string },
) =>
  businessRequest<CustomerLedgerEntry>(`/customers/${customerId}/adjustments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const getCustomerStatement = (customerId: number, fromDate?: string, toDate?: string) => {
  const qs = new URLSearchParams();
  if (fromDate) qs.set("from_date", fromDate);
  if (toDate) qs.set("to_date", toDate);
  const query = qs.toString();
  return businessRequest<CustomerStatement>(
    `/customers/${customerId}/statement${query ? `?${query}` : ""}`,
  );
};



// ── User Management & Access Control ─────────────────────────
export type UserRole =
  | "OWNER"
  | "MANAGER"
  | "CASHIER"
  | "STOREKEEPER"
  | "PURCHASING_OFFICER"
  | "ACCOUNTANT"
  | "AUDITOR";

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  is_owner: boolean;
  created_at: string;
  last_login_at?: string | null;
}

export interface LoginResponse {
  token: string;
  user: User;
  expires_at: string;
}

export interface ActivityLog {
  id: number;
  user_id: number | null;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  details: string | null;
  created_at: string;
}

export const login = async (username: string, password: string, deviceId?: string): Promise<LoginResponse> => {
  const res = await businessRequest<LoginResponse>("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, device_id: deviceId }),
  });
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(userTokenStorageKey, res.token);
  }
  return res;
};

export const quickLogin = async (pin: string, deviceId?: string): Promise<LoginResponse> => {
  const res = await businessRequest<LoginResponse>("/auth/quick-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pin, device_id: deviceId }),
  });
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(userTokenStorageKey, res.token);
  }
  return res;
};

export const logout = async (): Promise<void> => {
  try {
    await businessRequest("/auth/logout", { method: "POST" });
  } finally {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(userTokenStorageKey);
    }
  }
};

export const getMe = () => businessRequest<User>("/auth/me");
export const getUsers = () => businessRequest<User[]>("/auth/users");
export const createUser = (payload: { username: string; full_name: string; role: UserRole; password: string; pin?: string }) =>
  businessRequest<User>("/auth/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
export const updateUser = (userId: number, payload: Partial<{ full_name: string; role: UserRole; password: string; pin: string }>) =>
  businessRequest<User>(`/auth/users/${userId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
export const setUserStatus = (userId: number, isActive: boolean) =>
  businessRequest<User>(`/auth/users/${userId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ is_active: isActive }),
  });
export const getActivityLogs = (limit = 50) =>
  businessRequest<ActivityLog[]>(`/auth/activity?limit=${limit}`);
