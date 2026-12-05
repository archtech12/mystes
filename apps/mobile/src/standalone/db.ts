import * as Crypto from "expo-crypto";
import * as SQLite from "expo-sqlite";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type LocalShop = {
  name: string;
  username: string;
  phone?: string | null;
  address?: string | null;
};

export type PinVerification =
  | { ok: true }
  | { ok: false; retryAfterSeconds?: number };

type ShopRow = LocalShop & {
  pin: string | null;
  pin_hash: string | null;
  pin_salt: string | null;
  pin_failures: number | null;
  pin_locked_until: string | null;
};

export type LocalCategory = {
  id: number;
  name: string;
  description: string | null;
};

export type LocalUnit = {
  id: number;
  code: string;
  name: string;
  allows_fractional: boolean;
  is_active: boolean;
};

export type LocalProduct = {
  id: number;
  sku: string;
  barcode: string | null;
  name: string;
  description: string | null;
  category_id: number | null;
  category_name: string | null;
  unit: string;
  cost_price: number;
  selling_price: number;
  wholesale_price: number;
  quantity: number;
  reorder_level: number;
  is_active: boolean;
  created_at: string | null;
};

export type ProductInput = {
  sku: string;
  barcode?: string | null;
  name: string;
  description?: string | null;
  categoryId?: number | null;
  unit: string;
  costPrice: number;
  sellingPrice: number;
  wholesalePrice?: number;
  reorderLevel?: number;
  openingQuantity?: number;
};

export type LocalProductUnit = {
  id: number;
  product_id: number;
  unit_code: string;
  unit_name: string;
  base_quantity_per_unit: number;
  purchase_price: number | null;
  selling_price: number | null;
  wholesale_price: number | null;
  barcode: string | null;
  is_sales_unit: boolean;
  is_purchase_unit: boolean;
  is_default_sale: boolean;
  is_default_purchase: boolean;
  is_active: boolean;
};

export type ProductUnitInput = {
  unitCode: string;
  baseQuantityPerUnit: number;
  purchasePrice?: number | null;
  sellingPrice?: number | null;
  wholesalePrice?: number | null;
  barcode?: string | null;
  isSalesUnit?: boolean;
  isPurchaseUnit?: boolean;
  isDefaultSale?: boolean;
  isDefaultPurchase?: boolean;
  isActive?: boolean;
};

export type LocalCustomer = {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  alt_phone: string | null;
  address: string | null;
  email: string | null;
  category: string;
  credit_limit: number;
  outstanding_balance: number;
  status: string;
  notes: string | null;
  created_at: string | null;
};

export type CustomerInput = {
  name: string;
  phone?: string | null;
  altPhone?: string | null;
  address?: string | null;
  email?: string | null;
  category?: string;
  creditLimit?: number;
  openingBalance?: number;
  notes?: string | null;
};

export type LocalLedgerEntry = {
  id: number;
  customer_id: number;
  entry_type: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
  running_balance: number;
  created_at: string;
};

export type LocalCustomerPayment = {
  id: number;
  reference: string;
  customer_id: number;
  amount: number;
  payment_method: string;
  notes: string | null;
  created_at: string;
};

export type LocalSale = {
  id: number;
  receipt_number: string;
  customer_id: number | null;
  customer_name: string | null;
  subtotal: number;
  discount: number;
  total: number;
  amount_paid: number;
  payment_method: string;
  payment_status: string;
  status: string;
  cost_total: number;
  profit: number;
  created_at: string;
};

export type LocalSaleItem = {
  id: number;
  sale_id: number;
  product_id: number | null;
  name: string;
  quantity: number;
  unit_price: number;
  unit_code: string;
  base_quantity: number;
  cost_price: number;
  line_total: number;
};

export type LocalCartItem = {
  product: LocalProduct;
  qty: number;
  productUnitId?: number | null;
  unitCode: string;
  unitFactor: number;
  unitPrice: number;
};

export type PaymentMethod = "CASH" | "TRANSFER" | "POS" | "CREDIT";

export type CheckoutInput = {
  items: LocalCartItem[];
  paymentMethod: PaymentMethod;
  customerId?: number | null;
  discount?: number;
  amountPaid?: number;
  note?: string | null;
};

export type CheckoutResult = {
  saleId: number;
  receiptNumber: string;
  subtotal: number;
  discount: number;
  total: number;
  amountPaid: number;
  balance: number;
  change: number;
};

export type LocalMovement = {
  id: number;
  product_id: number;
  movement_type: string;
  quantity_delta: number;
  quantity_before: number;
  quantity_after: number;
  unit_cost: number;
  reference: string | null;
  notes: string | null;
  created_at: string;
  product_name?: string | null;
};

export type LocalSupplier = {
  id: number;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  outstanding_balance: number;
};

export type LocalPurchase = {
  id: number;
  grn_number: string;
  supplier_id: number;
  supplier_name: string | null;
  invoice_number: string | null;
  total_cost: number;
  amount_paid: number;
  balance_due: number;
  notes: string | null;
  created_at: string;
};

export type LocalCashbookEntry = {
  id: number;
  entry_type: "INFLOW" | "OUTFLOW";
  category: string;
  amount: number;
  payment_method: string;
  reference: string | null;
  description: string;
  created_at: string;
};

export type LocalStaff = {
  id: number;
  name: string;
  username: string;
  role: string;
  phone: string | null;
  is_active: boolean;
  created_at: string | null;
};

export type SalesReport = {
  from: string;
  to: string;
  revenue: number;
  cost: number;
  profit: number;
  orders: number;
  discount: number;
  average: number;
  byPayment: { method: string; total: number; orders: number }[];
  topProducts: { name: string; quantity: number; revenue: number }[];
  daily: { day: string; total: number; orders: number }[];
};

export type InventoryReport = {
  products: number;
  units: number;
  costValue: number;
  retailValue: number;
  lowStock: number;
  outOfStock: number;
  rows: LocalProduct[];
};

export type CashbookReport = {
  inflow: number;
  outflow: number;
  net: number;
  byCategory: { category: string; inflow: number; outflow: number }[];
  rows: LocalCashbookEntry[];
};

const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCK_SECONDS = 60;

const DEFAULT_UNITS: { code: string; name: string; fractional: boolean }[] = [
  { code: "PCS", name: "Piece", fractional: false },
  { code: "PACK", name: "Pack", fractional: false },
  { code: "CARTON", name: "Carton", fractional: false },
  { code: "DOZEN", name: "Dozen", fractional: false },
  { code: "BAG", name: "Bag", fractional: false },
  { code: "SACHET", name: "Sachet", fractional: false },
  { code: "KG", name: "Kilogram", fractional: true },
  { code: "G", name: "Gram", fractional: true },
  { code: "L", name: "Litre", fractional: true },
  { code: "ML", name: "Millilitre", fractional: true },
  { code: "M", name: "Metre", fractional: true },
];

/* ------------------------------------------------------------------ */
/* Connection + schema                                                 */
/* ------------------------------------------------------------------ */

let database: SQLite.SQLiteDatabase | null = null;

async function ensureColumns(
  db: SQLite.SQLiteDatabase,
  table: string,
  columns: Record<string, string>,
): Promise<void> {
  const existing = new Set(
    (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`)).map((c) => c.name),
  );
  for (const [name, definition] of Object.entries(columns)) {
    if (!existing.has(name)) {
      await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
    }
  }
}

async function seedDefaults(db: SQLite.SQLiteDatabase): Promise<void> {
  for (const unit of DEFAULT_UNITS) {
    await db.runAsync(
      `INSERT OR IGNORE INTO units (code, name, allows_fractional, is_active) VALUES (?, ?, ?, 1)`,
      unit.code,
      unit.name,
      unit.fractional ? 1 : 0,
    );
  }
  const category = await db.getFirstAsync<{ count: number }>("SELECT COUNT(*) AS count FROM categories");
  if ((category?.count ?? 0) === 0) {
    await db.runAsync("INSERT INTO categories (name, description) VALUES (?, ?)", "General", "Everyday products");
  }
}

async function db(): Promise<SQLite.SQLiteDatabase> {
  if (!database) {
    database = await SQLite.openDatabaseAsync("stes-standalone.db");
    await database.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS shop (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        name TEXT NOT NULL,
        username TEXT NOT NULL,
        pin TEXT NOT NULL DEFAULT '',
        pin_hash TEXT,
        pin_salt TEXT,
        pin_failures INTEGER NOT NULL DEFAULT 0,
        pin_locked_until TEXT,
        phone TEXT,
        address TEXT
      );
      CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        created_at TEXT
      );
      CREATE TABLE IF NOT EXISTS units (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL UNIQUE,
        allows_fractional INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sku TEXT NOT NULL,
        barcode TEXT,
        name TEXT NOT NULL,
        description TEXT,
        category_id INTEGER,
        selling_price REAL NOT NULL DEFAULT 0,
        cost_price REAL NOT NULL DEFAULT 0,
        wholesale_price REAL NOT NULL DEFAULT 0,
        quantity REAL NOT NULL DEFAULT 0,
        unit TEXT NOT NULL DEFAULT 'PCS',
        reorder_level REAL NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT,
        updated_at TEXT
      );
      CREATE TABLE IF NOT EXISTS product_units (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        unit_code TEXT NOT NULL,
        base_quantity_per_unit REAL NOT NULL DEFAULT 1,
        purchase_price REAL,
        selling_price REAL,
        wholesale_price REAL,
        barcode TEXT,
        is_sales_unit INTEGER NOT NULL DEFAULT 1,
        is_purchase_unit INTEGER NOT NULL DEFAULT 0,
        is_default_sale INTEGER NOT NULL DEFAULT 0,
        is_default_purchase INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        UNIQUE (product_id, unit_code)
      );
      CREATE TABLE IF NOT EXISTS stock_movements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        movement_type TEXT NOT NULL,
        quantity_delta REAL NOT NULL,
        quantity_before REAL NOT NULL,
        quantity_after REAL NOT NULL,
        unit_cost REAL NOT NULL DEFAULT 0,
        reference TEXT,
        notes TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        phone TEXT,
        alt_phone TEXT,
        address TEXT,
        email TEXT,
        category TEXT NOT NULL DEFAULT 'RETAIL',
        credit_limit REAL NOT NULL DEFAULT 0,
        outstanding_balance REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        notes TEXT,
        created_at TEXT,
        updated_at TEXT
      );
      CREATE TABLE IF NOT EXISTS customer_ledger_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_id INTEGER NOT NULL,
        entry_type TEXT NOT NULL,
        reference TEXT NOT NULL,
        description TEXT NOT NULL,
        debit REAL NOT NULL DEFAULT 0,
        credit REAL NOT NULL DEFAULT 0,
        running_balance REAL NOT NULL DEFAULT 0,
        related_order_id INTEGER,
        related_payment_id INTEGER,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS customer_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        reference TEXT NOT NULL UNIQUE,
        customer_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        payment_method TEXT NOT NULL DEFAULT 'CASH',
        notes TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        receipt_number TEXT NOT NULL,
        customer_id INTEGER,
        subtotal REAL NOT NULL DEFAULT 0,
        discount REAL NOT NULL DEFAULT 0,
        total REAL NOT NULL,
        amount_paid REAL NOT NULL DEFAULT 0,
        payment_method TEXT NOT NULL,
        payment_status TEXT NOT NULL DEFAULT 'PAID',
        status TEXT NOT NULL DEFAULT 'COMPLETED',
        cost_total REAL NOT NULL DEFAULT 0,
        profit REAL NOT NULL DEFAULT 0,
        note TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sale_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sale_id INTEGER NOT NULL,
        product_id INTEGER,
        name TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit_price REAL NOT NULL,
        unit_code TEXT,
        base_quantity REAL,
        cost_price REAL NOT NULL DEFAULT 0,
        line_total REAL NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS suppliers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        contact_person TEXT,
        phone TEXT,
        email TEXT,
        address TEXT,
        outstanding_balance REAL NOT NULL DEFAULT 0,
        created_at TEXT
      );
      CREATE TABLE IF NOT EXISTS purchases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        grn_number TEXT NOT NULL UNIQUE,
        supplier_id INTEGER NOT NULL,
        invoice_number TEXT,
        total_cost REAL NOT NULL DEFAULT 0,
        amount_paid REAL NOT NULL DEFAULT 0,
        balance_due REAL NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS purchase_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        purchase_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit_cost REAL NOT NULL,
        line_total REAL NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cashbook_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_type TEXT NOT NULL,
        category TEXT NOT NULL,
        amount REAL NOT NULL,
        payment_method TEXT NOT NULL DEFAULT 'CASH',
        reference TEXT,
        description TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS staff (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        username TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL DEFAULT 'CASHIER',
        phone TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT
      );
    `);

    await ensureColumns(database, "shop", {
      pin_hash: "TEXT",
      pin_salt: "TEXT",
      pin_failures: "INTEGER NOT NULL DEFAULT 0",
      pin_locked_until: "TEXT",
      phone: "TEXT",
      address: "TEXT",
    });
    await ensureColumns(database, "products", {
      description: "TEXT",
      category_id: "INTEGER",
      cost_price: "REAL NOT NULL DEFAULT 0",
      wholesale_price: "REAL NOT NULL DEFAULT 0",
      is_active: "INTEGER NOT NULL DEFAULT 1",
      created_at: "TEXT",
      updated_at: "TEXT",
    });
    await ensureColumns(database, "sales", {
      customer_id: "INTEGER",
      subtotal: "REAL NOT NULL DEFAULT 0",
      discount: "REAL NOT NULL DEFAULT 0",
      amount_paid: "REAL NOT NULL DEFAULT 0",
      payment_status: "TEXT NOT NULL DEFAULT 'PAID'",
      status: "TEXT NOT NULL DEFAULT 'COMPLETED'",
      cost_total: "REAL NOT NULL DEFAULT 0",
      profit: "REAL NOT NULL DEFAULT 0",
      note: "TEXT",
    });
    await ensureColumns(database, "sale_items", {
      unit_code: "TEXT",
      base_quantity: "REAL",
      cost_price: "REAL NOT NULL DEFAULT 0",
      line_total: "REAL NOT NULL DEFAULT 0",
    });
    await ensureColumns(database, "shop", { name: "TEXT", username: "TEXT" });

    await database.runAsync("UPDATE sales SET subtotal = total WHERE subtotal = 0 AND total > 0");
    await database.runAsync("UPDATE sales SET amount_paid = total WHERE amount_paid = 0 AND total > 0");
    await database.runAsync(
      "UPDATE sale_items SET line_total = quantity * unit_price WHERE line_total = 0 AND quantity > 0",
    );
    await seedDefaults(database);
  }
  return database;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function localStamp(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function today(): string {
  return localStamp().slice(0, 10);
}

function mapProduct(row: Record<string, unknown>): LocalProduct {
  return {
    id: Number(row.id),
    sku: String(row.sku ?? ""),
    barcode: row.barcode == null ? null : String(row.barcode),
    name: String(row.name ?? ""),
    description: row.description == null ? null : String(row.description),
    category_id: row.category_id == null ? null : Number(row.category_id),
    category_name: row.category_name == null ? null : String(row.category_name),
    unit: String(row.unit ?? "PCS"),
    cost_price: Number(row.cost_price ?? 0),
    selling_price: Number(row.selling_price ?? 0),
    wholesale_price: Number(row.wholesale_price ?? 0),
    quantity: Number(row.quantity ?? 0),
    reorder_level: Number(row.reorder_level ?? 0),
    is_active: Boolean(row.is_active ?? 1),
    created_at: row.created_at == null ? null : String(row.created_at),
  };
}

function mapCustomer(row: Record<string, unknown>): LocalCustomer {
  return {
    id: Number(row.id),
    code: String(row.code ?? ""),
    name: String(row.name ?? ""),
    phone: row.phone == null ? null : String(row.phone),
    alt_phone: row.alt_phone == null ? null : String(row.alt_phone),
    address: row.address == null ? null : String(row.address),
    email: row.email == null ? null : String(row.email),
    category: String(row.category ?? "RETAIL"),
    credit_limit: Number(row.credit_limit ?? 0),
    outstanding_balance: Number(row.outstanding_balance ?? 0),
    status: String(row.status ?? "ACTIVE"),
    notes: row.notes == null ? null : String(row.notes),
    created_at: row.created_at == null ? null : String(row.created_at),
  };
}

function mapCashbook(row: Record<string, unknown>): LocalCashbookEntry {
  return {
    id: Number(row.id),
    entry_type: String(row.entry_type) === "OUTFLOW" ? "OUTFLOW" : "INFLOW",
    category: String(row.category ?? ""),
    amount: Number(row.amount ?? 0),
    payment_method: String(row.payment_method ?? "CASH"),
    reference: row.reference == null ? null : String(row.reference),
    description: String(row.description ?? ""),
    created_at: String(row.created_at ?? ""),
  };
}

async function hashPin(pin: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`, {
    encoding: Crypto.CryptoEncoding.HEX,
  });
}

function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return diff === 0;
}

async function nextCode(
  db: SQLite.SQLiteDatabase,
  table: "customers" | "sales",
  prefix: string,
): Promise<string> {
  const row = await db.getFirstAsync<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table}`);
  return `${prefix}-${String((row?.count ?? 0) + 1).padStart(4, "0")}`;
}

/* ------------------------------------------------------------------ */
/* Shop + auth                                                         */
/* ------------------------------------------------------------------ */

export async function getShop(): Promise<LocalShop | null> {
  const row = await (await db()).getFirstAsync<ShopRow>(
    "SELECT name, username, phone, address, pin, pin_hash, pin_salt FROM shop WHERE id = 1",
  );
  return row
    ? { name: row.name, username: row.username, phone: row.phone ?? null, address: row.address ?? null }
    : null;
}

export async function saveShop(shop: LocalShop & { pin: string }): Promise<void> {
  const salt = Crypto.randomUUID();
  const pinHash = await hashPin(shop.pin.trim(), salt);
  const conn = await db();
  await conn.runAsync(
    `INSERT INTO shop (id, name, username, phone, address, pin, pin_hash, pin_salt) VALUES (1, ?, ?, ?, ?, '', ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       username = excluded.username,
       phone = excluded.phone,
       address = excluded.address,
       pin = CASE WHEN ? = '' THEN shop.pin ELSE '' END,
       pin_hash = CASE WHEN ? = '' THEN shop.pin_hash ELSE excluded.pin_hash END,
       pin_salt = CASE WHEN ? = '' THEN shop.pin_salt ELSE excluded.pin_salt END,
       pin_failures = 0,
       pin_locked_until = NULL`,
    shop.name.trim(),
    shop.username.trim().toLowerCase(),
    shop.phone?.trim() || null,
    shop.address?.trim() || null,
    pinHash,
    salt,
    shop.pin.trim(),
    shop.pin.trim(),
    shop.pin.trim(),
  );
}

export async function updateShopProfile(shop: {
  name: string;
  username: string;
  phone?: string | null;
  address?: string | null;
}): Promise<void> {
  await (await db()).runAsync(
    "UPDATE shop SET name = ?, username = ?, phone = ?, address = ? WHERE id = 1",
    shop.name.trim(),
    shop.username.trim().toLowerCase(),
    shop.phone?.trim() || null,
    shop.address?.trim() || null,
  );
}

export async function changeShopPin(pin: string): Promise<void> {
  if (pin.trim().length < 4) throw new Error("PIN must be at least 4 digits.");
  const salt = Crypto.randomUUID();
  const pinHash = await hashPin(pin.trim(), salt);
  await (await db()).runAsync(
    "UPDATE shop SET pin = '', pin_hash = ?, pin_salt = ?, pin_failures = 0, pin_locked_until = NULL WHERE id = 1",
    pinHash,
    salt,
  );
}

export async function verifyShopPin(username: string, pin: string): Promise<PinVerification> {
  const database = await db();
  const row = await database.getFirstAsync<ShopRow>(
    "SELECT name, username, pin, pin_hash, pin_salt, pin_failures, pin_locked_until FROM shop WHERE id = 1",
  );
  if (!row || row.username !== username.trim().toLowerCase()) return { ok: false };

  const lockedUntil = row.pin_locked_until ? Date.parse(row.pin_locked_until) : 0;
  const remaining = Math.ceil((lockedUntil - Date.now()) / 1000);
  if (remaining > 0) return { ok: false, retryAfterSeconds: remaining };

  const candidate = pin.trim();
  let matches = false;
  if (row.pin_hash && row.pin_salt) {
    matches = sameSecret(await hashPin(candidate, row.pin_salt), row.pin_hash);
  } else if (row.pin) {
    matches = sameSecret(row.pin, candidate);
  }

  if (!matches) {
    const failures = (row.pin_failures ?? 0) + 1;
    if (failures >= MAX_PIN_ATTEMPTS) {
      await database.runAsync(
        "UPDATE shop SET pin_failures = 0, pin_locked_until = ? WHERE id = 1",
        new Date(Date.now() + PIN_LOCK_SECONDS * 1000).toISOString(),
      );
      return { ok: false, retryAfterSeconds: PIN_LOCK_SECONDS };
    }
    await database.runAsync("UPDATE shop SET pin_failures = ? WHERE id = 1", failures);
    return { ok: false };
  }

  if (!row.pin_hash || !row.pin_salt) {
    const salt = Crypto.randomUUID();
    const pinHash = await hashPin(candidate, salt);
    await database.runAsync(
      "UPDATE shop SET pin = '', pin_hash = ?, pin_salt = ?, pin_failures = 0, pin_locked_until = NULL WHERE id = 1",
      pinHash,
      salt,
    );
    return { ok: true };
  }

  if ((row.pin_failures ?? 0) > 0) {
    await database.runAsync("UPDATE shop SET pin_failures = 0 WHERE id = 1");
  }
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Categories + units                                                  */
/* ------------------------------------------------------------------ */

export async function listCategories(): Promise<LocalCategory[]> {
  return (await db()).getAllAsync<LocalCategory>("SELECT id, name, description FROM categories ORDER BY name");
}

export async function saveCategory(input: { id?: number; name: string; description?: string | null }): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error("Category name is required.");
  const conn = await db();
  if (input.id) {
    await conn.runAsync(
      "UPDATE categories SET name = ?, description = ? WHERE id = ?",
      name,
      input.description?.trim() || null,
      input.id,
    );
    return;
  }
  await conn.runAsync(
    "INSERT INTO categories (name, description, created_at) VALUES (?, ?, ?)",
    name,
    input.description?.trim() || null,
    localStamp(),
  );
}

export async function deleteCategory(id: number): Promise<void> {
  const conn = await db();
  const used = await conn.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) AS count FROM products WHERE category_id = ?",
    id,
  );
  if ((used?.count ?? 0) > 0) throw new Error("Move or remove products in this category first.");
  await conn.runAsync("DELETE FROM categories WHERE id = ?", id);
}

export async function listUnits(): Promise<LocalUnit[]> {
  const rows = await (await db()).getAllAsync<Record<string, unknown>>(
    "SELECT id, code, name, allows_fractional, is_active FROM units ORDER BY name",
  );
  return rows.map((row) => ({
    id: Number(row.id),
    code: String(row.code),
    name: String(row.name),
    allows_fractional: Boolean(row.allows_fractional),
    is_active: Boolean(row.is_active),
  }));
}

export async function saveUnit(input: {
  id?: number;
  code: string;
  name: string;
  allowsFractional?: boolean;
}): Promise<void> {
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!code || !name) throw new Error("Unit code and name are required.");
  const conn = await db();
  if (input.id) {
    await conn.runAsync(
      "UPDATE units SET code = ?, name = ?, allows_fractional = ? WHERE id = ?",
      code,
      name,
      input.allowsFractional ? 1 : 0,
      input.id,
    );
    return;
  }
  await conn.runAsync(
    "INSERT INTO units (code, name, allows_fractional, is_active) VALUES (?, ?, ?, 1)",
    code,
    name,
    input.allowsFractional ? 1 : 0,
  );
}

export async function deleteUnit(id: number): Promise<void> {
  const conn = await db();
  const unit = await conn.getFirstAsync<{ code: string }>("SELECT code FROM units WHERE id = ?", id);
  if (!unit) return;
  const used = await conn.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) AS count FROM (SELECT unit FROM products WHERE unit = ? UNION ALL SELECT unit_code FROM product_units WHERE unit_code = ?)",
    unit.code,
    unit.code,
  );
  if ((used?.count ?? 0) > 0) throw new Error("This unit is used by a product.");
  await conn.runAsync("DELETE FROM units WHERE id = ?", id);
}

/* ------------------------------------------------------------------ */
/* Products                                                           */
/* ------------------------------------------------------------------ */

const PRODUCT_SELECT = `
  SELECT p.id, p.sku, p.barcode, p.name, p.description, p.category_id,
         c.name AS category_name, p.unit, p.cost_price, p.selling_price,
         p.wholesale_price, p.quantity, p.reorder_level, p.is_active, p.created_at
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id
`;

export async function listProducts(
  search = "",
  options: { categoryId?: number | null; includeInactive?: boolean } = {},
): Promise<LocalProduct[]> {
  const term = `%${search.trim()}%`;
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (!options.includeInactive) clauses.push("p.is_active = 1");
  if (options.categoryId) {
    clauses.push("p.category_id = ?");
    params.push(options.categoryId);
  }
  clauses.push("(? = '%%' OR p.name LIKE ? OR p.sku LIKE ? OR IFNULL(p.barcode, '') LIKE ?)");
  params.push(term, term, term, term);
  const rows = await (await db()).getAllAsync<Record<string, unknown>>(
    `${PRODUCT_SELECT} WHERE ${clauses.join(" AND ")} ORDER BY p.name`,
    ...params,
  );
  return rows.map(mapProduct);
}

export async function getProduct(id: number): Promise<LocalProduct | null> {
  const row = await (await db()).getFirstAsync<Record<string, unknown>>(
    `${PRODUCT_SELECT} WHERE p.id = ?`,
    id,
  );
  return row ? mapProduct(row) : null;
}

async function ensureUniqueProduct(
  conn: SQLite.SQLiteDatabase,
  sku: string,
  barcode: string | null,
  excludeId?: number,
): Promise<void> {
  const row = await conn.getFirstAsync<{ id: number }>(
    "SELECT id FROM products WHERE (sku = ? OR (? IS NOT NULL AND barcode = ?)) AND id != ?",
    sku,
    barcode,
    barcode,
    excludeId ?? 0,
  );
  if (row) throw new Error("Another product already uses that SKU or barcode.");
}

export async function createProduct(input: ProductInput): Promise<number> {
  const conn = await db();
  const sku = input.sku.trim();
  const name = input.name.trim();
  if (!sku || !name) throw new Error("SKU and product name are required.");
  const barcode = input.barcode?.trim() || null;
  await ensureUniqueProduct(conn, sku, barcode);
  const stamp = localStamp();
  let productId = 0;
  await conn.withTransactionAsync(async () => {
    const result = await conn.runAsync(
      `INSERT INTO products
        (sku, barcode, name, description, category_id, unit, cost_price, selling_price,
         wholesale_price, quantity, reorder_level, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      sku,
      barcode,
      name,
      input.description?.trim() || null,
      input.categoryId ?? null,
      input.unit.trim().toUpperCase() || "PCS",
      input.costPrice,
      input.sellingPrice,
      input.wholesalePrice ?? 0,
      input.openingQuantity ?? 0,
      input.reorderLevel ?? 5,
      stamp,
      stamp,
    );
    productId = Number(result.lastInsertRowId);
    await conn.runAsync(
      `INSERT INTO product_units
        (product_id, unit_code, base_quantity_per_unit, purchase_price, selling_price,
         wholesale_price, is_sales_unit, is_purchase_unit, is_default_sale, is_default_purchase, is_active)
       VALUES (?, ?, 1, ?, ?, ?, 1, 1, 1, 1, 1)`,
      productId,
      input.unit.trim().toUpperCase() || "PCS",
      input.costPrice,
      input.sellingPrice,
      input.wholesalePrice ?? 0,
    );
    const openingQuantity = input.openingQuantity ?? 0;
    if (openingQuantity > 0) {
      await conn.runAsync(
        `INSERT INTO stock_movements
          (product_id, movement_type, quantity_delta, quantity_before, quantity_after, unit_cost, reference, notes, created_at)
         VALUES (?, 'INITIAL', ?, 0, ?, ?, NULL, 'Opening stock', ?)`,
        productId,
        openingQuantity,
        openingQuantity,
        input.costPrice,
        stamp,
      );
    }
  });
  return productId;
}

export async function updateProduct(id: number, input: ProductInput): Promise<void> {
  const conn = await db();
  const sku = input.sku.trim();
  const name = input.name.trim();
  if (!sku || !name) throw new Error("SKU and product name are required.");
  const barcode = input.barcode?.trim() || null;
  await ensureUniqueProduct(conn, sku, barcode, id);
  await conn.withTransactionAsync(async () => {
    await conn.runAsync(
      `UPDATE products SET
         sku = ?, barcode = ?, name = ?, description = ?, category_id = ?,
         cost_price = ?, selling_price = ?, wholesale_price = ?, reorder_level = ?,
         updated_at = ?
       WHERE id = ?`,
      sku,
      barcode,
      name,
      input.description?.trim() || null,
      input.categoryId ?? null,
      input.costPrice,
      input.sellingPrice,
      input.wholesalePrice ?? 0,
      input.reorderLevel ?? 5,
      localStamp(),
      id,
    );
    await conn.runAsync(
      `UPDATE product_units SET
         purchase_price = ?, selling_price = ?, wholesale_price = ?, is_active = 1
       WHERE product_id = ? AND unit_code = ?`,
      input.costPrice,
      input.sellingPrice,
      input.wholesalePrice ?? 0,
      id,
      input.unit.trim().toUpperCase() || "PCS",
    );
  });
}

export async function setProductActive(id: number, active: boolean): Promise<void> {
  await (await db()).runAsync(
    "UPDATE products SET is_active = ?, updated_at = ? WHERE id = ?",
    active ? 1 : 0,
    localStamp(),
    id,
  );
}

export async function deleteProduct(id: number): Promise<void> {
  const conn = await db();
  const used = await conn.getFirstAsync<{ count: number }>(
    "SELECT (SELECT COUNT(*) FROM sale_items WHERE product_id = ?) + (SELECT COUNT(*) FROM purchase_items WHERE product_id = ?) AS count",
    id,
    id,
  );
  if ((used?.count ?? 0) > 0) {
    await setProductActive(id, false);
    return;
  }
  await conn.withTransactionAsync(async () => {
    await conn.runAsync("DELETE FROM product_units WHERE product_id = ?", id);
    await conn.runAsync("DELETE FROM stock_movements WHERE product_id = ?", id);
    await conn.runAsync("DELETE FROM products WHERE id = ?", id);
  });
}

export async function findByBarcode(code: string): Promise<LocalProduct | null> {
  const row = await (await db()).getFirstAsync<Record<string, unknown>>(
    `${PRODUCT_SELECT} WHERE p.barcode = ? OR p.sku = ? OR p.id IN (SELECT product_id FROM product_units WHERE barcode = ?)`,
    code,
    code,
    code,
  );
  return row ? mapProduct(row) : null;
}

/* ------------------------------------------------------------------ */
/* Product packaging units                                             */
/* ------------------------------------------------------------------ */

const UNIT_SELECT = `
  SELECT pu.id, pu.product_id, pu.unit_code, u.name AS unit_name,
         pu.base_quantity_per_unit, pu.purchase_price, pu.selling_price, pu.wholesale_price,
         pu.barcode, pu.is_sales_unit, pu.is_purchase_unit, pu.is_default_sale,
         pu.is_default_purchase, pu.is_active
  FROM product_units pu
  LEFT JOIN units u ON u.code = pu.unit_code
`;

function mapProductUnit(row: Record<string, unknown>): LocalProductUnit {
  return {
    id: Number(row.id),
    product_id: Number(row.product_id),
    unit_code: String(row.unit_code),
    unit_name: String(row.unit_name ?? row.unit_code),
    base_quantity_per_unit: Number(row.base_quantity_per_unit ?? 1),
    purchase_price: row.purchase_price == null ? null : Number(row.purchase_price),
    selling_price: row.selling_price == null ? null : Number(row.selling_price),
    wholesale_price: row.wholesale_price == null ? null : Number(row.wholesale_price),
    barcode: row.barcode == null ? null : String(row.barcode),
    is_sales_unit: Boolean(row.is_sales_unit ?? 1),
    is_purchase_unit: Boolean(row.is_purchase_unit ?? 0),
    is_default_sale: Boolean(row.is_default_sale ?? 0),
    is_default_purchase: Boolean(row.is_default_purchase ?? 0),
    is_active: Boolean(row.is_active ?? 1),
  };
}

export async function getProductUnits(productId: number): Promise<LocalProductUnit[]> {
  const rows = await (await db()).getAllAsync<Record<string, unknown>>(
    `${UNIT_SELECT} WHERE pu.product_id = ? ORDER BY pu.base_quantity_per_unit`,
    productId,
  );
  return rows.map(mapProductUnit);
}

export async function saveProductUnit(productId: number, input: ProductUnitInput): Promise<void> {
  const unitCode = input.unitCode.trim().toUpperCase();
  if (!unitCode) throw new Error("Choose a unit.");
  if (input.baseQuantityPerUnit <= 0) throw new Error("Conversion factor must be greater than zero.");
  const conn = await db();
  await conn.withTransactionAsync(async () => {
    if (input.isDefaultSale) {
      await conn.runAsync("UPDATE product_units SET is_default_sale = 0 WHERE product_id = ?", productId);
    }
    if (input.isDefaultPurchase) {
      await conn.runAsync("UPDATE product_units SET is_default_purchase = 0 WHERE product_id = ?", productId);
    }
    const existing = await conn.getFirstAsync<{ id: number }>(
      "SELECT id FROM product_units WHERE product_id = ? AND unit_code = ?",
      productId,
      unitCode,
    );
    if (existing) {
      await conn.runAsync(
        `UPDATE product_units SET base_quantity_per_unit = ?, purchase_price = ?, selling_price = ?,
           wholesale_price = ?, barcode = ?, is_sales_unit = ?, is_purchase_unit = ?,
           is_default_sale = ?, is_default_purchase = ?, is_active = ?
         WHERE id = ?`,
        input.baseQuantityPerUnit,
        input.purchasePrice ?? null,
        input.sellingPrice ?? null,
        input.wholesalePrice ?? null,
        input.barcode?.trim() || null,
        input.isSalesUnit === false ? 0 : 1,
        input.isPurchaseUnit ? 1 : 0,
        input.isDefaultSale ? 1 : 0,
        input.isDefaultPurchase ? 1 : 0,
        input.isActive === false ? 0 : 1,
        existing.id,
      );
      return;
    }
    await conn.runAsync(
      `INSERT INTO product_units
        (product_id, unit_code, base_quantity_per_unit, purchase_price, selling_price,
         wholesale_price, barcode, is_sales_unit, is_purchase_unit, is_default_sale,
         is_default_purchase, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      productId,
      unitCode,
      input.baseQuantityPerUnit,
      input.purchasePrice ?? null,
      input.sellingPrice ?? null,
      input.wholesalePrice ?? null,
      input.barcode?.trim() || null,
      input.isSalesUnit === false ? 0 : 1,
      input.isPurchaseUnit ? 1 : 0,
      input.isDefaultSale ? 1 : 0,
      input.isDefaultPurchase ? 1 : 0,
      input.isActive === false ? 0 : 1,
    );
  });
}

export async function deleteProductUnit(productId: number, unitId: number): Promise<void> {
  const conn = await db();
  const unit = await conn.getFirstAsync<{ base_quantity_per_unit: number }>(
    "SELECT base_quantity_per_unit FROM product_units WHERE id = ? AND product_id = ?",
    unitId,
    productId,
  );
  if (!unit) return;
  if (Number(unit.base_quantity_per_unit) === 1) {
    throw new Error("The base unit cannot be removed.");
  }
  await conn.runAsync("DELETE FROM product_units WHERE id = ? AND product_id = ?", unitId, productId);
}

/* ------------------------------------------------------------------ */
/* Stock                                                              */
/* ------------------------------------------------------------------ */

export async function adjustStock(
  productId: number,
  delta: number,
  reason = "Manual adjustment",
): Promise<void> {
  if (!Number.isFinite(delta) || delta === 0) return;
  const conn = await db();
  await conn.withTransactionAsync(async () => {
    const row = await conn.getFirstAsync<{ quantity: number; cost_price: number; name: string }>(
      "SELECT quantity, cost_price, name FROM products WHERE id = ?",
      productId,
    );
    if (!row) throw new Error("Product not found.");
    const next = Number(row.quantity) + delta;
    if (next < 0) throw new Error(`${row.name} cannot go below zero stock.`);
    await conn.runAsync("UPDATE products SET quantity = ?, updated_at = ? WHERE id = ?", next, localStamp(), productId);
    await conn.runAsync(
      `INSERT INTO stock_movements
        (product_id, movement_type, quantity_delta, quantity_before, quantity_after, unit_cost, reference, notes, created_at)
       VALUES (?, 'ADJUSTMENT', ?, ?, ?, ?, NULL, ?, ?)`,
      productId,
      delta,
      Number(row.quantity),
      next,
      Number(row.cost_price ?? 0),
      reason,
      localStamp(),
    );
  });
}

export async function listMovements(productId?: number, limit = 100): Promise<LocalMovement[]> {
  const conn = await db();
  const rows = productId
    ? await conn.getAllAsync<Record<string, unknown>>(
        `SELECT m.*, p.name AS product_name FROM stock_movements m
         LEFT JOIN products p ON p.id = m.product_id
         WHERE m.product_id = ? ORDER BY m.id DESC LIMIT ?`,
        productId,
        limit,
      )
    : await conn.getAllAsync<Record<string, unknown>>(
        `SELECT m.*, p.name AS product_name FROM stock_movements m
         LEFT JOIN products p ON p.id = m.product_id
         ORDER BY m.id DESC LIMIT ?`,
        limit,
      );
  return rows.map((row) => ({
    id: Number(row.id),
    product_id: Number(row.product_id),
    movement_type: String(row.movement_type),
    quantity_delta: Number(row.quantity_delta),
    quantity_before: Number(row.quantity_before),
    quantity_after: Number(row.quantity_after),
    unit_cost: Number(row.unit_cost ?? 0),
    reference: row.reference == null ? null : String(row.reference),
    notes: row.notes == null ? null : String(row.notes),
    created_at: String(row.created_at),
    product_name: row.product_name == null ? null : String(row.product_name),
  }));
}

/* ------------------------------------------------------------------ */
/* Customers                                                          */
/* ------------------------------------------------------------------ */

export async function listCustomers(search = ""): Promise<LocalCustomer[]> {
  const term = `%${search.trim()}%`;
  const rows = await (await db()).getAllAsync<Record<string, unknown>>(
    `SELECT * FROM customers
     WHERE ? = '%%' OR name LIKE ? OR code LIKE ? OR IFNULL(phone, '') LIKE ?
     ORDER BY name`,
    term,
    term,
    term,
    term,
  );
  return rows.map(mapCustomer);
}

export async function getCustomer(id: number): Promise<LocalCustomer | null> {
  const row = await (await db()).getFirstAsync<Record<string, unknown>>("SELECT * FROM customers WHERE id = ?", id);
  return row ? mapCustomer(row) : null;
}

export async function createCustomer(input: CustomerInput): Promise<number> {
  const name = input.name.trim();
  if (!name) throw new Error("Customer name is required.");
  const conn = await db();
  const code = await nextCode(conn, "customers", "C");
  const opening = Math.max(0, input.openingBalance ?? 0);
  let customerId = 0;
  await conn.withTransactionAsync(async () => {
    const result = await conn.runAsync(
      `INSERT INTO customers
        (code, name, phone, alt_phone, address, email, category, credit_limit,
         outstanding_balance, status, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
      code,
      name,
      input.phone?.trim() || null,
      input.altPhone?.trim() || null,
      input.address?.trim() || null,
      input.email?.trim() || null,
      (input.category ?? "RETAIL").toUpperCase(),
      input.creditLimit ?? 0,
      opening,
      input.notes?.trim() || null,
      localStamp(),
      localStamp(),
    );
    customerId = Number(result.lastInsertRowId);
    if (opening > 0) {
      await conn.runAsync(
        `INSERT INTO customer_ledger_entries
          (customer_id, entry_type, reference, description, debit, credit, running_balance, created_at)
         VALUES (?, 'OPENING_BALANCE', ?, 'Opening balance', ?, 0, ?, ?)`,
        customerId,
        code,
        opening,
        opening,
        localStamp(),
      );
    }
  });
  return customerId;
}

export async function updateCustomer(id: number, input: CustomerInput): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error("Customer name is required.");
  await (await db()).runAsync(
    `UPDATE customers SET name = ?, phone = ?, alt_phone = ?, address = ?, email = ?,
       category = ?, credit_limit = ?, notes = ?, updated_at = ?
     WHERE id = ?`,
    name,
    input.phone?.trim() || null,
    input.altPhone?.trim() || null,
    input.address?.trim() || null,
    input.email?.trim() || null,
    (input.category ?? "RETAIL").toUpperCase(),
    input.creditLimit ?? 0,
    input.notes?.trim() || null,
    localStamp(),
    id,
  );
}

export async function setCustomerStatus(id: number, status: string): Promise<void> {
  await (await db()).runAsync("UPDATE customers SET status = ?, updated_at = ? WHERE id = ?", status, localStamp(), id);
}

export async function listCustomerLedger(customerId: number): Promise<LocalLedgerEntry[]> {
  return (await db()).getAllAsync<LocalLedgerEntry>(
    "SELECT * FROM customer_ledger_entries WHERE customer_id = ? ORDER BY id DESC",
    customerId,
  );
}

export async function listCustomerPayments(customerId: number): Promise<LocalCustomerPayment[]> {
  return (await db()).getAllAsync<LocalCustomerPayment>(
    "SELECT * FROM customer_payments WHERE customer_id = ? ORDER BY id DESC",
    customerId,
  );
}

export async function recordCustomerPayment(
  customerId: number,
  amount: number,
  paymentMethod: string,
  notes?: string | null,
): Promise<void> {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a payment amount.");
  const conn = await db();
  await conn.withTransactionAsync(async () => {
    const customer = await conn.getFirstAsync<{ outstanding_balance: number; code: string }>(
      "SELECT outstanding_balance, code FROM customers WHERE id = ?",
      customerId,
    );
    if (!customer) throw new Error("Customer not found.");
    const count = await conn.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM customer_payments",
    );
    const reference = `CP-${String((count?.count ?? 0) + 1).padStart(4, "0")}`;
    const stamp = localStamp();
    const payment = await conn.runAsync(
      `INSERT INTO customer_payments (reference, customer_id, amount, payment_method, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      reference,
      customerId,
      amount,
      paymentMethod.toUpperCase(),
      notes?.trim() || null,
      stamp,
    );
    const balance = Math.max(0, Number(customer.outstanding_balance) - amount);
    await conn.runAsync("UPDATE customers SET outstanding_balance = ?, updated_at = ? WHERE id = ?", balance, stamp, customerId);
    await conn.runAsync(
      `INSERT INTO customer_ledger_entries
        (customer_id, entry_type, reference, description, debit, credit, running_balance, related_payment_id, created_at)
       VALUES (?, 'PAYMENT', ?, ?, 0, ?, ?, ?, ?)`,
      customerId,
      reference,
      `Payment received (${paymentMethod.toUpperCase()})`,
      amount,
      balance,
      Number(payment.lastInsertRowId),
      stamp,
    );
    await conn.runAsync(
      `INSERT INTO cashbook_entries (entry_type, category, amount, payment_method, reference, description, created_at)
       VALUES ('INFLOW', 'CUSTOMER_PAYMENT', ?, ?, ?, ?, ?)`,
      amount,
      paymentMethod.toUpperCase(),
      reference,
      `Payment from ${customer.code}`,
      stamp,
    );
  });
}

/* ------------------------------------------------------------------ */
/* Sales / POS                                                        */
/* ------------------------------------------------------------------ */

export async function checkout(input: CheckoutInput): Promise<CheckoutResult> {
  if (input.items.length === 0) throw new Error("The cart is empty.");
  const conn = await db();
  const subtotal = input.items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
  const discount = Math.min(Math.max(0, input.discount ?? 0), subtotal);
  const total = Math.max(0, subtotal - discount);
  const isCredit = input.paymentMethod === "CREDIT";
  const amountPaid = isCredit ? Math.min(Math.max(0, input.amountPaid ?? 0), total) : total;
  const paymentStatus = amountPaid >= total ? "PAID" : amountPaid > 0 ? "PARTIAL" : "CREDIT";
  if (isCredit && !input.customerId) throw new Error("Choose a customer for a credit sale.");
  if (paymentStatus !== "PAID" && !input.customerId) {
    throw new Error("Choose a customer before leaving a balance.");
  }

  let receiptNumber = "";
  let saleId = 0;
  let resolvedTotal = total;

  await conn.withTransactionAsync(async () => {
    const customer = input.customerId
      ? await conn.getFirstAsync<{ name: string; outstanding_balance: number; credit_limit: number }>(
          "SELECT name, outstanding_balance, credit_limit FROM customers WHERE id = ?",
          input.customerId,
        )
      : null;
    if (input.customerId && !customer) throw new Error("Customer not found.");
    if (customer && paymentStatus !== "PAID") {
      const nextBalance = Number(customer.outstanding_balance) + (total - amountPaid);
      if (Number(customer.credit_limit) > 0 && nextBalance > Number(customer.credit_limit)) {
        throw new Error(`This sale would exceed ${customer.name}'s credit limit.`);
      }
    }

    receiptNumber = await nextCode(conn, "sales", "P");
    const stamp = localStamp();
    let costTotal = 0;

    for (const item of input.items) {
      const product = await conn.getFirstAsync<{ quantity: number; name: string; cost_price: number }>(
        "SELECT quantity, name, cost_price FROM products WHERE id = ?",
        item.product.id,
      );
      if (!product) throw new Error("A product in the cart no longer exists.");
      const factor = item.unitFactor > 0 ? item.unitFactor : 1;
      const baseQuantity = item.qty * factor;
      if (Number(product.quantity) < baseQuantity) {
        throw new Error(`${product.name} does not have enough stock for ${item.qty} ${item.unitCode}.`);
      }
      const nextQuantity = Number(product.quantity) - baseQuantity;
      const unitCost = Number(product.cost_price ?? 0) * factor;
      costTotal += unitCost * item.qty;
      await conn.runAsync(
        "UPDATE products SET quantity = ?, updated_at = ? WHERE id = ?",
        nextQuantity,
        stamp,
        item.product.id,
      );
      await conn.runAsync(
        `INSERT INTO stock_movements
          (product_id, movement_type, quantity_delta, quantity_before, quantity_after,
           unit_cost, reference, notes, created_at)
         VALUES (?, 'SALE', ?, ?, ?, ?, ?, ?, ?)`,
        item.product.id,
        -baseQuantity,
        Number(product.quantity),
        nextQuantity,
        unitCost,
        receiptNumber,
        `${item.qty} ${item.unitCode}`,
        stamp,
      );
    }

    const profit = total - costTotal;
    const sale = await conn.runAsync(
      `INSERT INTO sales
        (receipt_number, customer_id, subtotal, discount, total, amount_paid,
         payment_method, payment_status, status, cost_total, profit, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?, ?, ?, ?)`,
      receiptNumber,
      input.customerId ?? null,
      subtotal,
      discount,
      total,
      amountPaid,
      input.paymentMethod,
      paymentStatus,
      costTotal,
      profit,
      input.note?.trim() || null,
      stamp,
    );
    saleId = Number(sale.lastInsertRowId);

    for (const item of input.items) {
      const lineTotal = item.unitPrice * item.qty;
      await conn.runAsync(
        `INSERT INTO sale_items
          (sale_id, product_id, name, quantity, unit_price, unit_code, base_quantity, cost_price, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        saleId,
        item.product.id,
        item.product.name,
        item.qty,
        item.unitPrice,
        item.unitCode,
        item.qty * (item.unitFactor > 0 ? item.unitFactor : 1),
        item.product.cost_price,
        lineTotal,
      );
    }

    if (amountPaid > 0) {
      await conn.runAsync(
        `INSERT INTO cashbook_entries (entry_type, category, amount, payment_method, reference, description, created_at)
         VALUES ('INFLOW', 'SALE', ?, ?, ?, ?, ?)`,
        amountPaid,
        input.paymentMethod === "CREDIT" ? "CASH" : input.paymentMethod,
        receiptNumber,
        `Sale ${receiptNumber}`,
        stamp,
      );
    }

    if (input.customerId) {
      const owed = total - amountPaid;
      const current = await conn.getFirstAsync<{ outstanding_balance: number }>(
        "SELECT outstanding_balance FROM customers WHERE id = ?",
        input.customerId,
      );
      if (owed > 0) {
        const beforeBalance = Number(current?.outstanding_balance ?? 0);
        const balance = beforeBalance + owed;
        await conn.runAsync(
          "UPDATE customers SET outstanding_balance = ?, updated_at = ? WHERE id = ?",
          balance,
          stamp,
          input.customerId,
        );
        await conn.runAsync(
          `INSERT INTO customer_ledger_entries
            (customer_id, entry_type, reference, description, debit, credit, running_balance, related_order_id, created_at)
           VALUES (?, 'CREDIT_SALE', ?, ?, ?, 0, ?, ?, ?)`,
          input.customerId,
          receiptNumber,
          `Sale ${receiptNumber} (${paymentStatus.toLowerCase()})`,
          total,
          beforeBalance + total,
          saleId,
          stamp,
        );
        if (amountPaid > 0) {
          await conn.runAsync(
            `INSERT INTO customer_ledger_entries
              (customer_id, entry_type, reference, description, debit, credit, running_balance, related_order_id, created_at)
             VALUES (?, 'PAYMENT', ?, 'Part payment at sale', 0, ?, ?, ?, ?)`,
            input.customerId,
            receiptNumber,
            amountPaid,
            balance,
            saleId,
            stamp,
          );
        }
      }
    }
    resolvedTotal = total;
  });

  return {
    saleId,
    receiptNumber,
    subtotal,
    discount,
    total: resolvedTotal,
    amountPaid,
    balance: Math.max(0, resolvedTotal - amountPaid),
    change: Math.max(0, amountPaid - resolvedTotal),
  };
}

export async function listSales(limit = 50, search = ""): Promise<LocalSale[]> {
  const term = `%${search.trim()}%`;
  const rows = await (await db()).getAllAsync<Record<string, unknown>>(
    `SELECT s.*, c.name AS customer_name FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     WHERE ? = '%%' OR s.receipt_number LIKE ? OR IFNULL(c.name, '') LIKE ?
     ORDER BY s.id DESC LIMIT ?`,
    term,
    term,
    term,
    limit,
  );
  return rows.map((row) => ({
    id: Number(row.id),
    receipt_number: String(row.receipt_number),
    customer_id: row.customer_id == null ? null : Number(row.customer_id),
    customer_name: row.customer_name == null ? null : String(row.customer_name),
    subtotal: Number(row.subtotal ?? 0),
    discount: Number(row.discount ?? 0),
    total: Number(row.total ?? 0),
    amount_paid: Number(row.amount_paid ?? 0),
    payment_method: String(row.payment_method ?? "CASH"),
    payment_status: String(row.payment_status ?? "PAID"),
    status: String(row.status ?? "COMPLETED"),
    cost_total: Number(row.cost_total ?? 0),
    profit: Number(row.profit ?? 0),
    created_at: String(row.created_at ?? ""),
  }));
}

export async function getSaleItems(saleId: number): Promise<LocalSaleItem[]> {
  const rows = await (await db()).getAllAsync<Record<string, unknown>>(
    "SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id",
    saleId,
  );
  return rows.map((row) => ({
    id: Number(row.id),
    sale_id: Number(row.sale_id),
    product_id: row.product_id == null ? null : Number(row.product_id),
    name: String(row.name),
    quantity: Number(row.quantity),
    unit_price: Number(row.unit_price),
    unit_code: String(row.unit_code ?? "PCS"),
    base_quantity: Number(row.base_quantity ?? row.quantity),
    cost_price: Number(row.cost_price ?? 0),
    line_total: Number(row.line_total ?? Number(row.quantity) * Number(row.unit_price)),
  }));
}

export async function todaySummary(): Promise<{
  total: number;
  orders: number;
  lowStock: number;
  profit: number;
  cash: number;
  credit: number;
}> {
  const conn = await db();
  const date = today();
  const sales = await conn.getFirstAsync<{ total: number | null; orders: number; profit: number | null; credit: number | null }>(
    `SELECT COALESCE(SUM(total), 0) AS total, COUNT(*) AS orders,
            COALESCE(SUM(profit), 0) AS profit,
            COALESCE(SUM(total - amount_paid), 0) AS credit
     FROM sales WHERE created_at LIKE ?`,
    `${date}%`,
  );
  const cash = await conn.getFirstAsync<{ inflow: number | null; outflow: number | null }>(
    `SELECT COALESCE(SUM(CASE WHEN entry_type = 'INFLOW' THEN amount ELSE 0 END), 0) AS inflow,
            COALESCE(SUM(CASE WHEN entry_type = 'OUTFLOW' THEN amount ELSE 0 END), 0) AS outflow
     FROM cashbook_entries WHERE created_at LIKE ?`,
    `${date}%`,
  );
  const stock = await conn.getFirstAsync<{ lowStock: number }>(
    "SELECT COUNT(*) AS lowStock FROM products WHERE is_active = 1 AND quantity <= reorder_level",
  );
  return {
    total: Number(sales?.total ?? 0),
    orders: Number(sales?.orders ?? 0),
    lowStock: Number(stock?.lowStock ?? 0),
    profit: Number(sales?.profit ?? 0),
    cash: Number(cash?.inflow ?? 0) - Number(cash?.outflow ?? 0),
    credit: Number(sales?.credit ?? 0),
  };
}

/* ------------------------------------------------------------------ */
/* Suppliers + purchases                                              */
/* ------------------------------------------------------------------ */

export async function listSuppliers(search = ""): Promise<LocalSupplier[]> {
  const term = `%${search.trim()}%`;
  const rows = await (await db()).getAllAsync<Record<string, unknown>>(
    `SELECT * FROM suppliers WHERE ? = '%%' OR name LIKE ? OR IFNULL(phone, '') LIKE ? ORDER BY name`,
    term,
    term,
    term,
  );
  return rows.map((row) => ({
    id: Number(row.id),
    name: String(row.name),
    contact_person: row.contact_person == null ? null : String(row.contact_person),
    phone: row.phone == null ? null : String(row.phone),
    email: row.email == null ? null : String(row.email),
    address: row.address == null ? null : String(row.address),
    outstanding_balance: Number(row.outstanding_balance ?? 0),
  }));
}

export async function saveSupplier(input: {
  id?: number;
  name: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
}): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error("Supplier name is required.");
  const conn = await db();
  if (input.id) {
    await conn.runAsync(
      "UPDATE suppliers SET name = ?, contact_person = ?, phone = ?, email = ?, address = ? WHERE id = ?",
      name,
      input.contactPerson?.trim() || null,
      input.phone?.trim() || null,
      input.email?.trim() || null,
      input.address?.trim() || null,
      input.id,
    );
    return;
  }
  await conn.runAsync(
    "INSERT INTO suppliers (name, contact_person, phone, email, address, outstanding_balance, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
    name,
    input.contactPerson?.trim() || null,
    input.phone?.trim() || null,
    input.email?.trim() || null,
    input.address?.trim() || null,
    localStamp(),
  );
}

export async function recordSupplierPayment(
  supplierId: number,
  amount: number,
  paymentMethod: string,
  notes?: string | null,
): Promise<void> {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a payment amount.");
  const conn = await db();
  await conn.withTransactionAsync(async () => {
    const supplier = await conn.getFirstAsync<{ name: string; outstanding_balance: number }>(
      "SELECT name, outstanding_balance FROM suppliers WHERE id = ?",
      supplierId,
    );
    if (!supplier) throw new Error("Supplier not found.");
    const stamp = localStamp();
    const reference = `SP-${Date.now().toString().slice(-6)}`;
    const balance = Math.max(0, Number(supplier.outstanding_balance) - amount);
    await conn.runAsync(
      "UPDATE suppliers SET outstanding_balance = ? WHERE id = ?",
      balance,
      supplierId,
    );
    await conn.runAsync(
      `INSERT INTO cashbook_entries (entry_type, category, amount, payment_method, reference, description, created_at)
       VALUES ('OUTFLOW', 'SUPPLIER_PAYMENT', ?, ?, ?, ?, ?)`,
      amount,
      paymentMethod.toUpperCase(),
      reference,
      `Payment to ${supplier.name}`,
      stamp,
    );
    if (notes?.trim()) {
      await conn.runAsync(
        `INSERT INTO purchases (grn_number, supplier_id, invoice_number, total_cost, amount_paid, balance_due, notes, created_at)
         VALUES (?, ?, NULL, 0, ?, 0, ?, ?)`,
        `PAY-${reference}`,
        supplierId,
        amount,
        notes.trim(),
        stamp,
      );
    }
  });
}

export async function createPurchase(input: {
  supplierId: number;
  invoiceNumber?: string | null;
  items: { product: LocalProduct; quantity: number; unitCost: number }[];
  amountPaid?: number;
  notes?: string | null;
}): Promise<string> {
  if (input.items.length === 0) throw new Error("Add at least one product to the purchase.");
  const conn = await db();
  const total = input.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
  const paid = Math.min(Math.max(0, input.amountPaid ?? 0), total);
  const balance = total - paid;
  let grn = "";
  await conn.withTransactionAsync(async () => {
    const supplier = await conn.getFirstAsync<{ name: string; outstanding_balance: number }>(
      "SELECT name, outstanding_balance FROM suppliers WHERE id = ?",
      input.supplierId,
    );
    if (!supplier) throw new Error("Choose a supplier.");
    const count = await conn.getFirstAsync<{ count: number }>("SELECT COUNT(*) AS count FROM purchases");
    grn = `GRN-${String((count?.count ?? 0) + 1).padStart(4, "0")}`;
    const stamp = localStamp();
    const purchase = await conn.runAsync(
      `INSERT INTO purchases (grn_number, supplier_id, invoice_number, total_cost, amount_paid, balance_due, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      grn,
      input.supplierId,
      input.invoiceNumber?.trim() || null,
      total,
      paid,
      balance,
      input.notes?.trim() || null,
      stamp,
    );
    const purchaseId = Number(purchase.lastInsertRowId);
    for (const item of input.items) {
      await conn.runAsync(
        "INSERT INTO purchase_items (purchase_id, product_id, name, quantity, unit_cost, line_total) VALUES (?, ?, ?, ?, ?, ?)",
        purchaseId,
        item.product.id,
        item.product.name,
        item.quantity,
        item.unitCost,
        item.quantity * item.unitCost,
      );
      const product = await conn.getFirstAsync<{ quantity: number }>(
        "SELECT quantity FROM products WHERE id = ?",
        item.product.id,
      );
      if (!product) throw new Error("A product in the purchase no longer exists.");
      const before = Number(product.quantity);
      const after = before + item.quantity;
      await conn.runAsync(
        "UPDATE products SET quantity = ?, cost_price = ?, updated_at = ? WHERE id = ?",
        after,
        item.unitCost,
        stamp,
        item.product.id,
      );
      await conn.runAsync(
        `INSERT INTO stock_movements
          (product_id, movement_type, quantity_delta, quantity_before, quantity_after, unit_cost, reference, notes, created_at)
         VALUES (?, 'RECEIPT', ?, ?, ?, ?, ?, ?, ?)`,
        item.product.id,
        item.quantity,
        before,
        after,
        item.unitCost,
        grn,
        input.invoiceNumber?.trim() || "Goods received",
        stamp,
      );
    }
    if (balance > 0) {
      const nextBalance = Number(supplier.outstanding_balance) + balance;
      await conn.runAsync("UPDATE suppliers SET outstanding_balance = ? WHERE id = ?", nextBalance, input.supplierId);
    }
    if (paid > 0) {
      await conn.runAsync(
        `INSERT INTO cashbook_entries (entry_type, category, amount, payment_method, reference, description, created_at)
         VALUES ('OUTFLOW', 'PURCHASE', ?, 'CASH', ?, ?, ?)`,
        paid,
        grn,
        `Purchase ${grn}`,
        stamp,
      );
    }
  });
  return grn;
}

export async function listPurchases(limit = 50): Promise<LocalPurchase[]> {
  const rows = await (await db()).getAllAsync<Record<string, unknown>>(
    `SELECT p.*, s.name AS supplier_name FROM purchases p
     LEFT JOIN suppliers s ON s.id = p.supplier_id
     ORDER BY p.id DESC LIMIT ?`,
    limit,
  );
  return rows.map((row) => ({
    id: Number(row.id),
    grn_number: String(row.grn_number),
    supplier_id: Number(row.supplier_id),
    supplier_name: row.supplier_name == null ? null : String(row.supplier_name),
    invoice_number: row.invoice_number == null ? null : String(row.invoice_number),
    total_cost: Number(row.total_cost ?? 0),
    amount_paid: Number(row.amount_paid ?? 0),
    balance_due: Number(row.balance_due ?? 0),
    notes: row.notes == null ? null : String(row.notes),
    created_at: String(row.created_at ?? ""),
  }));
}

/* ------------------------------------------------------------------ */
/* Cashbook                                                           */
/* ------------------------------------------------------------------ */

export async function addCashbookEntry(input: {
  entryType: "INFLOW" | "OUTFLOW";
  category: string;
  amount: number;
  paymentMethod: string;
  description: string;
  reference?: string | null;
}): Promise<void> {
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error("Enter an amount.");
  if (!input.description.trim()) throw new Error("Add a short description.");
  await (await db()).runAsync(
    `INSERT INTO cashbook_entries (entry_type, category, amount, payment_method, reference, description, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    input.entryType,
    input.category.toUpperCase(),
    input.amount,
    input.paymentMethod.toUpperCase(),
    input.reference?.trim() || null,
    input.description.trim(),
    localStamp(),
  );
}

export async function listCashbook(limit = 100): Promise<LocalCashbookEntry[]> {
  const rows = await (await db()).getAllAsync<Record<string, unknown>>(
    "SELECT * FROM cashbook_entries ORDER BY id DESC LIMIT ?",
    limit,
  );
  return rows.map(mapCashbook);
}

/* ------------------------------------------------------------------ */
/* Staff                                                              */
/* ------------------------------------------------------------------ */

export async function listStaff(): Promise<LocalStaff[]> {
  const rows = await (await db()).getAllAsync<Record<string, unknown>>("SELECT * FROM staff ORDER BY name");
  return rows.map((row) => ({
    id: Number(row.id),
    name: String(row.name),
    username: String(row.username),
    role: String(row.role),
    phone: row.phone == null ? null : String(row.phone),
    is_active: Boolean(row.is_active ?? 1),
    created_at: row.created_at == null ? null : String(row.created_at),
  }));
}

export async function saveStaff(input: {
  id?: number;
  name: string;
  username: string;
  role: string;
  phone?: string | null;
  isActive?: boolean;
}): Promise<void> {
  const name = input.name.trim();
  const username = input.username.trim().toLowerCase();
  if (!name || !username) throw new Error("Name and username are required.");
  const conn = await db();
  if (input.id) {
    await conn.runAsync(
      "UPDATE staff SET name = ?, username = ?, role = ?, phone = ?, is_active = ? WHERE id = ?",
      name,
      username,
      input.role.toUpperCase(),
      input.phone?.trim() || null,
      input.isActive === false ? 0 : 1,
      input.id,
    );
    return;
  }
  await conn.runAsync(
    "INSERT INTO staff (name, username, role, phone, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)",
    name,
    username,
    input.role.toUpperCase(),
    input.phone?.trim() || null,
    localStamp(),
  );
}

export async function deleteStaff(id: number): Promise<void> {
  await (await db()).runAsync("DELETE FROM staff WHERE id = ?", id);
}

/* ------------------------------------------------------------------ */
/* Reports                                                            */
/* ------------------------------------------------------------------ */

export async function salesReport(from: string, to: string): Promise<SalesReport> {
  const conn = await db();
  const range = [`${from}T00:00:00`, `${to}T23:59:59`];
  const totals = await conn.getFirstAsync<Record<string, unknown>>(
    `SELECT COALESCE(SUM(total), 0) AS revenue, COALESCE(SUM(cost_total), 0) AS cost,
            COALESCE(SUM(profit), 0) AS profit, COUNT(*) AS orders, COALESCE(SUM(discount), 0) AS discount
     FROM sales WHERE created_at BETWEEN ? AND ? AND status != 'CANCELLED'`,
    ...range,
  );
  const byPaymentRows = await conn.getAllAsync<Record<string, unknown>>(
    `SELECT payment_method AS method, COALESCE(SUM(total), 0) AS total, COUNT(*) AS orders
     FROM sales WHERE created_at BETWEEN ? AND ? GROUP BY payment_method ORDER BY total DESC`,
    ...range,
  );
  const topRows = await conn.getAllAsync<Record<string, unknown>>(
    `SELECT si.name, COALESCE(SUM(si.quantity), 0) AS quantity, COALESCE(SUM(si.line_total), 0) AS revenue
     FROM sale_items si JOIN sales s ON s.id = si.sale_id
     WHERE s.created_at BETWEEN ? AND ? GROUP BY si.name ORDER BY revenue DESC LIMIT 10`,
    ...range,
  );
  const dailyRows = await conn.getAllAsync<Record<string, unknown>>(
    `SELECT substr(created_at, 1, 10) AS day, COALESCE(SUM(total), 0) AS total, COUNT(*) AS orders
     FROM sales WHERE created_at BETWEEN ? AND ? GROUP BY day ORDER BY day`,
    ...range,
  );
  const revenue = Number(totals?.revenue ?? 0);
  const orders = Number(totals?.orders ?? 0);
  return {
    from,
    to,
    revenue,
    cost: Number(totals?.cost ?? 0),
    profit: Number(totals?.profit ?? 0),
    orders,
    discount: Number(totals?.discount ?? 0),
    average: orders > 0 ? revenue / orders : 0,
    byPayment: byPaymentRows.map((row) => ({
      method: String(row.method),
      total: Number(row.total ?? 0),
      orders: Number(row.orders ?? 0),
    })),
    topProducts: topRows.map((row) => ({
      name: String(row.name),
      quantity: Number(row.quantity ?? 0),
      revenue: Number(row.revenue ?? 0),
    })),
    daily: dailyRows.map((row) => ({
      day: String(row.day),
      total: Number(row.total ?? 0),
      orders: Number(row.orders ?? 0),
    })),
  };
}

export async function inventoryReport(): Promise<InventoryReport> {
  const products = await listProducts("", { includeInactive: true });
  const active = products.filter((product) => product.is_active);
  return {
    products: active.length,
    units: active.reduce((sum, product) => sum + product.quantity, 0),
    costValue: active.reduce((sum, product) => sum + product.quantity * product.cost_price, 0),
    retailValue: active.reduce((sum, product) => sum + product.quantity * product.selling_price, 0),
    lowStock: active.filter((product) => product.quantity <= product.reorder_level && product.quantity > 0).length,
    outOfStock: active.filter((product) => product.quantity <= 0).length,
    rows: active.sort((a, b) => b.quantity * b.cost_price - a.quantity * a.cost_price),
  };
}

export async function cashbookReport(from: string, to: string): Promise<CashbookReport> {
  const conn = await db();
  const range = [`${from}T00:00:00`, `${to}T23:59:59`];
  const rows = await conn.getAllAsync<Record<string, unknown>>(
    "SELECT * FROM cashbook_entries WHERE created_at BETWEEN ? AND ? ORDER BY id DESC",
    ...range,
  );
  const entries = rows.map(mapCashbook);
  const byCategoryMap = new Map<string, { inflow: number; outflow: number }>();
  for (const entry of entries) {
    const bucket = byCategoryMap.get(entry.category) ?? { inflow: 0, outflow: 0 };
    if (entry.entry_type === "INFLOW") bucket.inflow += entry.amount;
    else bucket.outflow += entry.amount;
    byCategoryMap.set(entry.category, bucket);
  }
  const inflow = entries.filter((e) => e.entry_type === "INFLOW").reduce((sum, e) => sum + e.amount, 0);
  const outflow = entries.filter((e) => e.entry_type === "OUTFLOW").reduce((sum, e) => sum + e.amount, 0);
  return {
    inflow,
    outflow,
    net: inflow - outflow,
    byCategory: Array.from(byCategoryMap.entries())
      .map(([category, value]) => ({ category, ...value }))
      .sort((a, b) => b.inflow + b.outflow - (a.inflow + a.outflow)),
    rows: entries,
  };
}
