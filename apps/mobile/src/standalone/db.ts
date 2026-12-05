import * as Crypto from "expo-crypto";
import * as SQLite from "expo-sqlite";

export type LocalShop = {
  name: string;
  username: string;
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

const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCK_SECONDS = 60;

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

export type LocalProduct = {
  id: number;
  sku: string;
  barcode: string | null;
  name: string;
  selling_price: number;
  quantity: number;
  unit: string;
  reorder_level: number;
};

export type LocalCartItem = {
  product: LocalProduct;
  qty: number;
};

let database: SQLite.SQLiteDatabase | null = null;

async function ensureShopColumns(database: SQLite.SQLiteDatabase): Promise<void> {
  const columns = await database.getAllAsync<{ name: string }>("PRAGMA table_info(shop)");
  const names = new Set(columns.map((column) => column.name));
  if (!names.has("pin_hash")) {
    await database.execAsync("ALTER TABLE shop ADD COLUMN pin_hash TEXT");
  }
  if (!names.has("pin_salt")) {
    await database.execAsync("ALTER TABLE shop ADD COLUMN pin_salt TEXT");
  }
  if (!names.has("pin_failures")) {
    await database.execAsync("ALTER TABLE shop ADD COLUMN pin_failures INTEGER NOT NULL DEFAULT 0");
  }
  if (!names.has("pin_locked_until")) {
    await database.execAsync("ALTER TABLE shop ADD COLUMN pin_locked_until TEXT");
  }
}

async function db(): Promise<SQLite.SQLiteDatabase> {
  if (!database) {
    database = await SQLite.openDatabaseAsync("stes-standalone.db");
    await database.execAsync(`
      CREATE TABLE IF NOT EXISTS shop (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        name TEXT NOT NULL,
        username TEXT NOT NULL,
        pin TEXT NOT NULL DEFAULT '',
        pin_hash TEXT,
        pin_salt TEXT,
        pin_failures INTEGER NOT NULL DEFAULT 0,
        pin_locked_until TEXT
      );
      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sku TEXT NOT NULL,
        barcode TEXT,
        name TEXT NOT NULL,
        selling_price REAL NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT NOT NULL DEFAULT 'pcs',
        reorder_level REAL NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS sales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        receipt_number TEXT NOT NULL,
        total REAL NOT NULL,
        payment_method TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sale_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sale_id INTEGER NOT NULL,
        product_id INTEGER,
        name TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit_price REAL NOT NULL
      );
    `);
    await ensureShopColumns(database);
  }
  return database;
}

export async function getShop(): Promise<LocalShop | null> {
  const row = await (await db()).getFirstAsync<ShopRow>(
    "SELECT name, username, pin, pin_hash, pin_salt FROM shop WHERE id = 1",
  );
  return row ? { name: row.name, username: row.username } : null;
}

export async function saveShop(shop: LocalShop & { pin: string }): Promise<void> {
  const salt = Crypto.randomUUID();
  const pinHash = await hashPin(shop.pin.trim(), salt);
  await (await db()).runAsync(
    `INSERT INTO shop (id, name, username, pin, pin_hash, pin_salt) VALUES (1, ?, ?, '', ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       username = excluded.username,
       pin = '',
       pin_hash = excluded.pin_hash,
       pin_salt = excluded.pin_salt,
       pin_failures = 0,
       pin_locked_until = NULL`,
    shop.name.trim(),
    shop.username.trim().toLowerCase(),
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
    // Existing shops created before hashing stored the PIN in plain text.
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
    // Upgrade a legacy plain-text PIN to a salted hash now that it is known.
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

export async function listProducts(search = ""): Promise<LocalProduct[]> {
  const term = `%${search.trim()}%`;
  return (await db()).getAllAsync<LocalProduct>(
    `SELECT id, sku, barcode, name, selling_price, quantity, unit, reorder_level
     FROM products
     WHERE ? = '%%' OR name LIKE ? OR sku LIKE ? OR IFNULL(barcode, '') LIKE ?
     ORDER BY name`,
    term,
    term,
    term,
    term,
  );
}

export async function addProduct(input: {
  name: string;
  sellingPrice: number;
  quantity: number;
  barcode?: string;
  unit?: string;
  reorderLevel?: number;
}): Promise<void> {
  const barcode = input.barcode?.trim() || null;
  if (barcode) {
    const existing = await (await db()).getFirstAsync<{ id: number }>("SELECT id FROM products WHERE barcode = ?", barcode);
    if (existing) throw new Error("A product with that barcode already exists.");
  }
  const sku = `P${Date.now().toString().slice(-6)}`;
  await (await db()).runAsync(
    `INSERT INTO products (sku, barcode, name, selling_price, quantity, unit, reorder_level)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    sku,
    barcode,
    input.name.trim(),
    input.sellingPrice,
    input.quantity,
    input.unit?.trim() || "pcs",
    input.reorderLevel ?? 0,
  );
}

export async function adjustStock(productId: number, delta: number): Promise<void> {
  const database = await db();
  const row = await database.getFirstAsync<{ quantity: number }>("SELECT quantity FROM products WHERE id = ?", productId);
  if (!row) throw new Error("Product not found.");
  const next = row.quantity + delta;
  if (next < 0) throw new Error("Stock cannot go below zero.");
  await database.runAsync("UPDATE products SET quantity = ? WHERE id = ?", next, productId);
}

export async function findByBarcode(code: string): Promise<LocalProduct | null> {
  return (
    (await db()).getFirstAsync<LocalProduct>(
      `SELECT id, sku, barcode, name, selling_price, quantity, unit, reorder_level
       FROM products WHERE barcode = ? OR sku = ?`,
      code,
      code,
    ) ?? null
  );
}

function localStamp(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

export async function checkout(items: LocalCartItem[], paymentMethod: string): Promise<{ receiptNumber: string; total: number }> {
  if (items.length === 0) throw new Error("The cart is empty.");
  const database = await db();
  const total = items.reduce((sum, item) => sum + item.product.selling_price * item.qty, 0);
  const countRow = await database.getFirstAsync<{ count: number }>("SELECT COUNT(*) AS count FROM sales");
  const receiptNumber = `P-${String((countRow?.count ?? 0) + 1).padStart(4, "0")}`;
  const createdAt = localStamp();

  await database.withTransactionAsync(async () => {
    for (const item of items) {
      const row = await database.getFirstAsync<{ quantity: number }>(
        "SELECT quantity FROM products WHERE id = ?",
        item.product.id,
      );
      if (!row || row.quantity < item.qty) {
        throw new Error(`${item.product.name} does not have enough stock.`);
      }
      await database.runAsync(
        "UPDATE products SET quantity = quantity - ? WHERE id = ?",
        item.qty,
        item.product.id,
      );
    }
    const sale = await database.runAsync(
      "INSERT INTO sales (receipt_number, total, payment_method, created_at) VALUES (?, ?, ?, ?)",
      receiptNumber,
      total,
      paymentMethod,
      createdAt,
    );
    for (const item of items) {
      await database.runAsync(
        "INSERT INTO sale_items (sale_id, product_id, name, quantity, unit_price) VALUES (?, ?, ?, ?, ?)",
        sale.lastInsertRowId,
        item.product.id,
        item.product.name,
        item.qty,
        item.product.selling_price,
      );
    }
  });

  return { receiptNumber, total };
}

export async function todaySummary(): Promise<{ total: number; orders: number; lowStock: number }> {
  const today = localStamp().slice(0, 10);
  const database = await db();
  const sales = await database.getFirstAsync<{ total: number | null; orders: number }>(
    "SELECT COALESCE(SUM(total), 0) AS total, COUNT(*) AS orders FROM sales WHERE created_at LIKE ?",
    `${today}%`,
  );
  const stock = await database.getFirstAsync<{ lowStock: number }>(
    "SELECT COUNT(*) AS lowStock FROM products WHERE quantity <= reorder_level",
  );
  return {
    total: Number(sales?.total ?? 0),
    orders: Number(sales?.orders ?? 0),
    lowStock: Number(stock?.lowStock ?? 0),
  };
}
