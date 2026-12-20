import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'url';
import { GLOBAL_ICECREAM_NOTE, seedMenu } from './seed.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const configuredPath = process.env.DB_PATH || './data/kiga_pos.db';
export const DB_PATH = path.isAbsolute(configuredPath)
  ? configuredPath
  : path.resolve(ROOT_DIR, configuredPath);

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

function createDbHandle(filePath) {
  const raw = new DatabaseSync(filePath);
  let depth = 0;

  const cleanArgs = (args) =>
    args.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));

  return {
    exec(sql) {
      raw.exec(sql);
      return this;
    },
    pragma(expr) {
      const sql = `PRAGMA ${expr}`;
      if (expr.includes('=')) {
        raw.exec(sql);
        return undefined;
      }
      return raw.prepare(sql).all();
    },
    prepare(sql) {
      const stmt = raw.prepare(sql);
      return {
        run: (...args) => {
          const r = stmt.run(...cleanArgs(args));
          return {
            changes: Number(r?.changes ?? 0),
            lastInsertRowid: Number(r?.lastInsertRowid ?? 0),
          };
        },
        get: (...args) => stmt.get(...cleanArgs(args)),
        all: (...args) => stmt.all(...cleanArgs(args)),
      };
    },
    transaction(fn) {
      return (...args) => {
        const nested = depth > 0;
        const sp = `sp_${depth}`;
        raw.exec(nested ? `SAVEPOINT ${sp}` : 'BEGIN');
        depth += 1;
        try {
          const result = fn(...args);
          depth -= 1;
          raw.exec(nested ? `RELEASE SAVEPOINT ${sp}` : 'COMMIT');
          return result;
        } catch (err) {
          depth -= 1;
          try {
            raw.exec(nested ? `ROLLBACK TO SAVEPOINT ${sp}; RELEASE SAVEPOINT ${sp}` : 'ROLLBACK');
          } catch {
            // ignore rollback errors
          }
          throw err;
        }
      };
    },
    close: () => raw.close(),
  };
}

export const db = createDbHandle(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

function bootstrap() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS menu_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      note TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      price REAL NOT NULL,
      is_veg INTEGER DEFAULT 1,
      is_addon INTEGER DEFAULT 0,
      in_stock INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (category_id) REFERENCES menu_categories(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      section TEXT NOT NULL CHECK (section IN ('indoor', 'outdoor')),
      table_number INTEGER,
      table_label TEXT NOT NULL,
      source TEXT NOT NULL CHECK (source IN ('staff', 'qr')),
      status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('pending_qr', 'open', 'bill_printed', 'paid', 'cancelled')),
      subtotal REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL DEFAULT 0,
      payment_mode TEXT CHECK (payment_mode IN ('Cash', 'UPI', 'Card') OR payment_mode IS NULL),
      customer_note TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      paid_at TEXT
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      menu_item_id INTEGER,
      item_name TEXT NOT NULL,
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      note TEXT DEFAULT '',
      source TEXT NOT NULL DEFAULT 'staff' CHECK (source IN ('staff', 'qr')),
      kot_printed INTEGER NOT NULL DEFAULT 0,
      kot_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS kot_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kot_number INTEGER NOT NULL,
      order_id INTEGER NOT NULL,
      table_label TEXT NOT NULL,
      items_json TEXT NOT NULL,
      printed_via TEXT DEFAULT 'preview',
      print_status TEXT DEFAULT 'ok',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_number TEXT NOT NULL UNIQUE,
      order_id INTEGER NOT NULL,
      table_label TEXT NOT NULL,
      section TEXT NOT NULL,
      source TEXT NOT NULL,
      subtotal REAL NOT NULL,
      total REAL NOT NULL,
      payment_mode TEXT,
      items_json TEXT NOT NULL,
      printed_via TEXT DEFAULT 'preview',
      print_status TEXT DEFAULT 'ok',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_table ON orders(section, table_number, status);
    CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_bills_created ON bills(created_at);
  `);

  const defaults = {
    cafe_name: 'Kiga Ice-cream',
    cafe_address: '',
    cafe_phone: '',
    cafe_gstin: '',
    cafe_footer: 'Thank you for visiting Kiga Ice-cream!',
    global_icecream_note: GLOBAL_ICECREAM_NOTE,
    public_base_url: process.env.PUBLIC_BASE_URL || 'http://localhost:3001',
    printer_mode: process.env.PRINTER_MODE || 'usb',
    printer_windows_name: process.env.PRINTER_WINDOWS_NAME || 'Retsol RTP-82UE',
    printer_lan_ip: process.env.PRINTER_LAN_IP || '192.168.1.100',
    printer_lan_port: process.env.PRINTER_LAN_PORT || '9100',
    printer_width: process.env.PRINTER_WIDTH || '48',
    printer_auto_cut: 'true',
    sound_enabled: 'true',
    retention_days: '40',
    last_cleanup_at: '',
    last_cleanup_summary: 'Pending startup check',
    next_kot_number: '1',
    next_bill_seq: '1',
    next_order_seq: '1',
  };

  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  db.transaction(() => {
    for (const [k, v] of Object.entries(defaults)) {
      insertSetting.run(k, String(v));
    }
  })();

  const seeded = seedMenu(db);
  if (!seeded.skipped) {
    console.log(`[DB] Seeded ${seeded.categories} menu categories and ${seeded.items} items.`);
  }
}

export function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function getAllSettings() {
  const map = {};
  for (const row of db.prepare('SELECT key, value FROM settings').all()) {
    map[row.key] = row.value;
  }
  return map;
}

export function setSetting(key, value) {
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(key, String(value ?? ''));
}

export function setSettingsBulk(updates) {
  db.transaction(() => {
    for (const [k, v] of Object.entries(updates)) {
      if (v !== undefined && v !== null) setSetting(k, v);
    }
  })();
}

export function nextSequence(key) {
  return db.transaction(() => {
    const val = parseInt(getSetting(key, '1'), 10) || 1;
    setSetting(key, String(val + 1));
    return val;
  })();
}

export function recalcOrderTotals(orderId) {
  const row = db
    .prepare('SELECT COALESCE(SUM(unit_price * quantity), 0) AS sum FROM order_items WHERE order_id = ?')
    .get(orderId);
  const total = Math.round((row?.sum || 0) * 100) / 100;
  db.prepare(`UPDATE orders SET subtotal = ?, total = ?, updated_at = datetime('now') WHERE id = ?`).run(
    total,
    total,
    orderId
  );
  return total;
}

export function getOrderDetail(orderId) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!order) return null;
  const items = db
    .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY kot_printed ASC, id ASC')
    .all(orderId);
  const kots = db
    .prepare('SELECT * FROM kot_logs WHERE order_id = ? ORDER BY id DESC')
    .all(orderId)
    .map((k) => ({ ...k, items: JSON.parse(k.items_json || '[]') }));
  const bill = db.prepare('SELECT * FROM bills WHERE order_id = ? ORDER BY id DESC LIMIT 1').get(orderId);
  return {
    ...order,
    items,
    item_count: items.reduce((s, i) => s + i.quantity, 0),
    unsent_count: items.reduce((s, i) => (i.kot_printed === 0 ? s + i.quantity : s), 0),
    kots,
    bill: bill ? { ...bill, items: JSON.parse(bill.items_json || '[]') } : null,
  };
}

export function runCleanup({ retentionDays = 40 } = {}) {
  const days = Math.max(1, parseInt(retentionDays, 10) || 40);
  const cutoff = `-${days} days`;
  const deleted = { order_items: 0, kot_logs: 0, bills: 0, orders: 0 };

  db.transaction(() => {
    deleted.order_items = db
      .prepare(
        `DELETE FROM order_items WHERE created_at < datetime('now', ?)
         OR order_id IN (SELECT id FROM orders WHERE created_at < datetime('now', ?))`
      )
      .run(cutoff, cutoff).changes;
    deleted.kot_logs = db
      .prepare(
        `DELETE FROM kot_logs WHERE created_at < datetime('now', ?)
         OR order_id IN (SELECT id FROM orders WHERE created_at < datetime('now', ?))`
      )
      .run(cutoff, cutoff).changes;
    deleted.bills = db
      .prepare(
        `DELETE FROM bills WHERE created_at < datetime('now', ?)
         OR order_id IN (SELECT id FROM orders WHERE created_at < datetime('now', ?))`
      )
      .run(cutoff, cutoff).changes;
    deleted.orders = db
      .prepare(`DELETE FROM orders WHERE created_at < datetime('now', ?)`)
      .run(cutoff).changes;
  })();

  try {
    db.exec('VACUUM');
  } catch (err) {
    console.warn('[DB] VACUUM warning:', err.message);
  }

  const totalDeleted = deleted.orders + deleted.order_items + deleted.kot_logs + deleted.bills;
  const nowIso = new Date().toISOString();
  const summary = `Deleted ${totalDeleted} expired row${totalDeleted === 1 ? '' : 's'} (${deleted.orders} orders, ${deleted.order_items} items, ${deleted.kot_logs} KOTs, ${deleted.bills} bills)`;
  setSetting('last_cleanup_at', nowIso);
  setSetting('last_cleanup_summary', summary);

  return { cleaned_at: nowIso, retention_days: days, deleted, total_deleted: totalDeleted, summary };
}

export function getDbStats() {
  let sizeBytes = 0;
  try {
    if (fs.existsSync(DB_PATH)) sizeBytes += fs.statSync(DB_PATH).size;
    if (fs.existsSync(`${DB_PATH}-wal`)) sizeBytes += fs.statSync(`${DB_PATH}-wal`).size;
  } catch {
    sizeBytes = 0;
  }
  return {
    path: DB_PATH,
    size_bytes: sizeBytes,
    categories_count: db.prepare('SELECT COUNT(*) AS c FROM menu_categories').get().c,
    menu_items_count: db.prepare('SELECT COUNT(*) AS c FROM menu_items').get().c,
    orders_count: db.prepare('SELECT COUNT(*) AS c FROM orders').get().c,
    order_items_count: db.prepare('SELECT COUNT(*) AS c FROM order_items').get().c,
    kot_logs_count: db.prepare('SELECT COUNT(*) AS c FROM kot_logs').get().c,
    bills_count: db.prepare('SELECT COUNT(*) AS c FROM bills').get().c,
    last_cleanup_at: getSetting('last_cleanup_at', ''),
    last_cleanup_summary: getSetting('last_cleanup_summary', ''),
    retention_days: parseInt(getSetting('retention_days', '40'), 10) || 40,
  };
}

bootstrap();
