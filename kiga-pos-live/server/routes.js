import express from 'express';
import QRCode from 'qrcode';
import {
  db,
  getAllSettings,
  getDbStats,
  getOrderDetail,
  getSetting,
  nextSequence,
  recalcOrderTotals,
  runCleanup,
  setSettingsBulk,
} from './db.js';
import {
  getRecentPrintJobs,
  printBill,
  printKot,
  printKotAndBill,
  printTestPage,
} from './printer.js';

function isLocalUrl(urlStr) {
  if (!urlStr) return true;
  try {
    const h = new URL(urlStr).hostname.toLowerCase();
    return (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h.endsWith('.local') ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    );
  } catch {
    return true;
  }
}

function getFloorState() {
  const active = db
    .prepare(`SELECT * FROM orders WHERE status IN ('pending_qr', 'open', 'bill_printed') ORDER BY id ASC`)
    .all();

  const countStmt = db.prepare(
    `SELECT COALESCE(SUM(quantity), 0) AS total_qty,
            COALESCE(SUM(CASE WHEN kot_printed = 0 THEN quantity ELSE 0 END), 0) AS unsent_qty
     FROM order_items WHERE order_id = ?`
  );

  const enriched = active.map((o) => {
    const c = countStmt.get(o.id);
    return { ...o, item_count: c.total_qty, unsent_count: c.unsent_qty };
  });

  const indoor = [];
  for (let t = 1; t <= 7; t += 1) {
    const ord = enriched.find((o) => o.section === 'indoor' && o.table_number === t) || null;
    const status = !ord
      ? 'available'
      : ord.status === 'pending_qr'
      ? 'pending_qr'
      : ord.status === 'bill_printed'
      ? 'bill_printed'
      : 'occupied';
    indoor.push({ table_number: t, table_label: `Table ${t}`, status, order: ord });
  }

  return {
    indoor,
    outdoor: enriched.filter((o) => o.section === 'outdoor'),
    pending_qr_count: enriched.filter((o) => o.status === 'pending_qr').length,
  };
}

function getMenuTree({ inStockOnly = false } = {}) {
  const cats = db.prepare('SELECT * FROM menu_categories ORDER BY sort_order ASC, id ASC').all();
  const items = db
    .prepare(
      inStockOnly
        ? 'SELECT * FROM menu_items WHERE in_stock = 1 ORDER BY sort_order ASC, id ASC'
        : 'SELECT * FROM menu_items ORDER BY sort_order ASC, id ASC'
    )
    .all();
  const map = new Map();
  for (const it of items) {
    if (!map.has(it.category_id)) map.set(it.category_id, []);
    map.get(it.category_id).push(it);
  }
  return cats.map((c) => ({ ...c, items: map.get(c.id) || [] }));
}

const makeOrderNo = () => `ORD-${String(nextSequence('next_order_seq')).padStart(4, '0')}`;
const makeBillNo = () => {
  const d = new Date();
  const yymm = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, '0')}`;
  return `KG${yymm}-${String(nextSequence('next_bill_seq')).padStart(4, '0')}`;
};
const nextOutdoorNo = () => {
  const used = new Set(
    db
      .prepare(`SELECT table_number FROM orders WHERE section = 'outdoor' AND status IN ('pending_qr', 'open', 'bill_printed')`)
      .all()
      .map((r) => r.table_number)
  );
  let n = 1;
  while (used.has(n)) n += 1;
  return n;
};

export function createRouter(io) {
  const router = express.Router();
  const emitFloor = () => io.emit('floor_updated', getFloorState());
  const emitOrder = (id) => {
    const o = getOrderDetail(id);
    if (o) io.emit('order_updated', o);
    emitFloor();
  };
  const emitMenu = () => io.emit('menu_updated', { updatedAt: new Date().toISOString() });

  router.get('/health', (_req, res) => {
    res.json({ ok: true, db: getDbStats(), server_time: new Date().toISOString() });
  });

  // Floor
  router.get('/floor', (_req, res) => res.json(getFloorState()));

  router.post('/orders/open', (req, res) => {
    try {
      const { section = 'indoor', table_number, table_label } = req.body || {};
      if (section === 'indoor') {
        const tbl = parseInt(table_number, 10);
        if (!tbl || tbl < 1 || tbl > 7) return res.status(400).json({ error: 'Table must be 1–7.' });
        const existing = db
          .prepare(`SELECT id FROM orders WHERE section='indoor' AND table_number=? AND status IN ('pending_qr','open','bill_printed') LIMIT 1`)
          .get(tbl);
        if (existing) return res.json(getOrderDetail(existing.id));
        const r = db
          .prepare(`INSERT INTO orders (order_number, section, table_number, table_label, source, status) VALUES (?, 'indoor', ?, ?, 'staff', 'open')`)
          .run(makeOrderNo(), tbl, `Table ${tbl}`);
        emitFloor();
        return res.status(201).json(getOrderDetail(r.lastInsertRowid));
      }

      const num = nextOutdoorNo();
      const label = (table_label && String(table_label).trim()) || `Outdoor ${num}`;
      const r = db
        .prepare(`INSERT INTO orders (order_number, section, table_number, table_label, source, status) VALUES (?, 'outdoor', ?, ?, 'staff', 'open')`)
        .run(makeOrderNo(), num, label);
      emitFloor();
      return res.status(201).json(getOrderDetail(r.lastInsertRowid));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/orders/:id', (req, res) => {
    const o = getOrderDetail(Number(req.params.id));
    if (!o) return res.status(404).json({ error: 'Order not found.' });
    res.json(o);
  });

  router.post('/orders/:id/items', (req, res) => {
    const orderId = Number(req.params.id);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (order.status === 'paid' || order.status === 'cancelled') {
      return res.status(400).json({ error: 'Cannot edit a closed order.' });
    }

    const { menu_item_id, item_name, unit_price, quantity = 1, note = '' } = req.body || {};
    const qty = Math.max(1, parseInt(quantity, 10) || 1);
    const cleanNote = String(note || '').trim().slice(0, 120);
    let mId = menu_item_id ? Number(menu_item_id) : null;
    let name = item_name;
    let price = Number(unit_price);

    if (mId) {
      const mi = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(mId);
      if (!mi) return res.status(404).json({ error: 'Menu item not found.' });
      name = mi.name;
      price = Number(mi.price);
    }
    if (!name || Number.isNaN(price)) return res.status(400).json({ error: 'Invalid item.' });

    const existing = db
      .prepare(`SELECT id FROM order_items WHERE order_id=? AND menu_item_id IS ? AND item_name=? AND note=? AND kot_printed=0 AND source='staff' LIMIT 1`)
      .get(orderId, mId, name, cleanNote);

    if (existing) {
      db.prepare('UPDATE order_items SET quantity = quantity + ? WHERE id = ?').run(qty, existing.id);
    } else {
      db.prepare(
        `INSERT INTO order_items (order_id, menu_item_id, item_name, unit_price, quantity, note, source, kot_printed)
         VALUES (?, ?, ?, ?, ?, ?, 'staff', 0)`
      ).run(orderId, mId, name, price, qty, cleanNote);
    }
    if (order.status === 'bill_printed') {
      db.prepare(`UPDATE orders SET status='open', updated_at=datetime('now') WHERE id=?`).run(orderId);
    }
    recalcOrderTotals(orderId);
    emitOrder(orderId);
    res.json(getOrderDetail(orderId));
  });

  router.patch('/orders/:id/items/:itemId', (req, res) => {
    const orderId = Number(req.params.id);
    const itemId = Number(req.params.itemId);
    const { quantity, note } = req.body || {};
    if (quantity !== undefined) {
      const q = parseInt(quantity, 10);
      if (Number.isNaN(q) || q <= 0) db.prepare('DELETE FROM order_items WHERE id=? AND order_id=?').run(itemId, orderId);
      else db.prepare('UPDATE order_items SET quantity=? WHERE id=? AND order_id=?').run(q, itemId, orderId);
    }
    if (note !== undefined) {
      db.prepare('UPDATE order_items SET note=? WHERE id=? AND order_id=?').run(String(note || '').trim().slice(0, 120), itemId, orderId);
    }
    recalcOrderTotals(orderId);
    emitOrder(orderId);
    res.json(getOrderDetail(orderId));
  });

  router.delete('/orders/:id/items/:itemId', (req, res) => {
    const orderId = Number(req.params.id);
    db.prepare('DELETE FROM order_items WHERE id=? AND order_id=?').run(Number(req.params.itemId), orderId);
    recalcOrderTotals(orderId);
    emitOrder(orderId);
    res.json(getOrderDetail(orderId));
  });

  router.post('/orders/:id/accept-qr', (req, res) => {
    const id = Number(req.params.id);
    db.prepare(`UPDATE orders SET status='open', updated_at=datetime('now') WHERE id=? AND status='pending_qr'`).run(id);
    emitOrder(id);
    res.json(getOrderDetail(id));
  });

  router.delete('/orders/:id', (req, res) => {
    const id = Number(req.params.id);
    const o = db.prepare('SELECT status FROM orders WHERE id=?').get(id);
    if (!o) return res.status(404).json({ error: 'Order not found.' });
    if (o.status === 'paid') return res.status(400).json({ error: 'Cannot delete a paid order.' });
    db.prepare('DELETE FROM orders WHERE id=?').run(id);
    emitFloor();
    res.json({ ok: true });
  });

  // Action 1: Print KOT (no prices, keeps table open)
  router.post('/orders/:id/print-kot', async (req, res) => {
    try {
      const orderId = Number(req.params.id);
      const order = getOrderDetail(orderId);
      if (!order) return res.status(404).json({ error: 'Order not found.' });
      const unsent = order.items.filter((i) => i.kot_printed === 0);
      if (!unsent.length) return res.status(400).json({ error: 'No new unsent items for KOT.' });

      const kotNumber = nextSequence('next_kot_number');
      const printRes = await printKot({
        kotNumber,
        tableLabel: order.table_label,
        source: order.source,
        orderNumber: order.order_number,
        items: unsent,
      });

      const itemsJson = JSON.stringify(unsent.map((i) => ({ item_name: i.item_name, quantity: i.quantity, note: i.note || '' })));
      db.transaction(() => {
        const info = db
          .prepare(`INSERT INTO kot_logs (kot_number, order_id, table_label, items_json, printed_via, print_status) VALUES (?, ?, ?, ?, ?, ?)`)
          .run(kotNumber, orderId, order.table_label, itemsJson, printRes.via, printRes.status);
        const mark = db.prepare('UPDATE order_items SET kot_printed=1, kot_id=? WHERE id=?');
        unsent.forEach((i) => mark.run(info.lastInsertRowid, i.id));
        db.prepare(`UPDATE orders SET status = CASE WHEN status='pending_qr' THEN 'open' ELSE status END, updated_at=datetime('now') WHERE id=?`).run(orderId);
      })();

      emitOrder(orderId);
      res.json({ order: getOrderDetail(orderId), kot_number: kotNumber, print: printRes });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Action 2: Print Bill
  router.post('/orders/:id/print-bill', async (req, res) => {
    try {
      const orderId = Number(req.params.id);
      const o0 = getOrderDetail(orderId);
      if (!o0) return res.status(404).json({ error: 'Order not found.' });
      if (!o0.items.length) return res.status(400).json({ error: 'Add items before printing a bill.' });

      recalcOrderTotals(orderId);
      const order = getOrderDetail(orderId);
      const existingBill = db.prepare('SELECT * FROM bills WHERE order_id=? ORDER BY id DESC LIMIT 1').get(orderId);
      const billNumber = existingBill ? existingBill.bill_number : makeBillNo();

      const printRes = await printBill({
        billNumber,
        tableLabel: order.table_label,
        source: order.source,
        items: order.items,
        subtotal: order.subtotal,
        total: order.total,
        paymentMode: order.payment_mode,
      });

      const itemsJson = JSON.stringify(order.items.map((i) => ({ item_name: i.item_name, unit_price: i.unit_price, quantity: i.quantity, note: i.note || '' })));
      db.transaction(() => {
        if (existingBill) {
          db.prepare(`UPDATE bills SET subtotal=?, total=?, items_json=?, printed_via=?, print_status=?, created_at=datetime('now') WHERE id=?`)
            .run(order.subtotal, order.total, itemsJson, printRes.via, printRes.status, existingBill.id);
        } else {
          db.prepare(`INSERT INTO bills (bill_number, order_id, table_label, section, source, subtotal, total, payment_mode, items_json, printed_via, print_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .run(billNumber, orderId, order.table_label, order.section, order.source, order.subtotal, order.total, order.payment_mode, itemsJson, printRes.via, printRes.status);
        }
        db.prepare(`UPDATE orders SET status='bill_printed', updated_at=datetime('now') WHERE id=?`).run(orderId);
      })();

      emitOrder(orderId);
      res.json({ order: getOrderDetail(orderId), bill_number: billNumber, print: printRes });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Action 3: Print KOT & Bill (1-click, 2 auto-cuts)
  router.post('/orders/:id/print-kot-bill', async (req, res) => {
    try {
      const orderId = Number(req.params.id);
      const o0 = getOrderDetail(orderId);
      if (!o0) return res.status(404).json({ error: 'Order not found.' });
      if (!o0.items.length) return res.status(400).json({ error: 'Order is empty.' });

      recalcOrderTotals(orderId);
      const order = getOrderDetail(orderId);
      const unsent = order.items.filter((i) => i.kot_printed === 0);
      const kotItems = unsent.length ? unsent : order.items;
      const kotNumber = nextSequence('next_kot_number');
      const existingBill = db.prepare('SELECT * FROM bills WHERE order_id=? ORDER BY id DESC LIMIT 1').get(orderId);
      const billNumber = existingBill ? existingBill.bill_number : makeBillNo();

      const printRes = await printKotAndBill(
        { kotNumber, tableLabel: order.table_label, source: order.source, orderNumber: order.order_number, items: kotItems },
        { billNumber, tableLabel: order.table_label, source: order.source, items: order.items, subtotal: order.subtotal, total: order.total, paymentMode: order.payment_mode }
      );

      const kotJson = JSON.stringify(kotItems.map((i) => ({ item_name: i.item_name, quantity: i.quantity, note: i.note || '' })));
      const billJson = JSON.stringify(order.items.map((i) => ({ item_name: i.item_name, unit_price: i.unit_price, quantity: i.quantity, note: i.note || '' })));

      db.transaction(() => {
        const kInfo = db.prepare(`INSERT INTO kot_logs (kot_number, order_id, table_label, items_json, printed_via, print_status) VALUES (?, ?, ?, ?, ?, ?)`)
          .run(kotNumber, orderId, order.table_label, kotJson, printRes.via, printRes.status);
        const mark = db.prepare('UPDATE order_items SET kot_printed=1, kot_id=? WHERE id=?');
        unsent.forEach((i) => mark.run(kInfo.lastInsertRowid, i.id));
        if (existingBill) {
          db.prepare(`UPDATE bills SET subtotal=?, total=?, items_json=?, printed_via=?, print_status=?, created_at=datetime('now') WHERE id=?`)
            .run(order.subtotal, order.total, billJson, printRes.via, printRes.status, existingBill.id);
        } else {
          db.prepare(`INSERT INTO bills (bill_number, order_id, table_label, section, source, subtotal, total, payment_mode, items_json, printed_via, print_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .run(billNumber, orderId, order.table_label, order.section, order.source, order.subtotal, order.total, order.payment_mode, billJson, printRes.via, printRes.status);
        }
        db.prepare(`UPDATE orders SET status='bill_printed', updated_at=datetime('now') WHERE id=?`).run(orderId);
      })();

      emitOrder(orderId);
      res.json({ order: getOrderDetail(orderId), kot_number: kotNumber, bill_number: billNumber, print: printRes });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Action 4: Paid (resets table to Available immediately)
  router.post('/orders/:id/pay', (req, res) => {
    try {
      const orderId = Number(req.params.id);
      const mode = ['Cash', 'UPI', 'Card'].includes(req.body?.payment_mode) ? req.body.payment_mode : 'Cash';
      const o0 = getOrderDetail(orderId);
      if (!o0) return res.status(404).json({ error: 'Order not found.' });
      if (!o0.items.length) return res.status(400).json({ error: 'Cannot settle an empty order.' });

      recalcOrderTotals(orderId);
      const order = getOrderDetail(orderId);
      const existingBill = db.prepare('SELECT * FROM bills WHERE order_id=? ORDER BY id DESC LIMIT 1').get(orderId);
      const billNumber = existingBill ? existingBill.bill_number : makeBillNo();
      const billJson = JSON.stringify(order.items.map((i) => ({ item_name: i.item_name, unit_price: i.unit_price, quantity: i.quantity, note: i.note || '' })));

      db.transaction(() => {
        if (existingBill) {
          db.prepare(`UPDATE bills SET subtotal=?, total=?, payment_mode=?, items_json=? WHERE id=?`)
            .run(order.subtotal, order.total, mode, billJson, existingBill.id);
        } else {
          db.prepare(`INSERT INTO bills (bill_number, order_id, table_label, section, source, subtotal, total, payment_mode, items_json, printed_via, print_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'settled', 'ok')`)
            .run(billNumber, orderId, order.table_label, order.section, order.source, order.subtotal, order.total, mode, billJson);
        }
        db.prepare(`UPDATE orders SET status='paid', payment_mode=?, paid_at=datetime('now'), updated_at=datetime('now') WHERE id=?`).run(mode, orderId);
      })();

      const closed = getOrderDetail(orderId);
      io.emit('order_paid', { order_id: orderId, bill_number: billNumber });
      emitFloor();
      res.json({ ok: true, order: closed, bill_number: billNumber });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Customer QR self-ordering (Tables 1-7)
  router.post('/qr/orders', (req, res) => {
    try {
      const tbl = parseInt(req.body?.table_number, 10);
      const items = req.body?.items;
      const customerNote = String(req.body?.customer_note || '').trim().slice(0, 160);
      if (!tbl || tbl < 1 || tbl > 7) return res.status(400).json({ error: 'QR ordering is only for Table 1–7.' });
      if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Please add at least one item.' });

      const findItem = db.prepare('SELECT * FROM menu_items WHERE id=? AND in_stock=1');
      const validated = [];
      for (const reqIt of items) {
        const mi = findItem.get(Number(reqIt.menu_item_id));
        if (!mi) return res.status(400).json({ error: `"${reqIt.name || 'Item'}" is currently out of stock.` });
        validated.push({
          menu_item_id: mi.id,
          item_name: mi.name,
          unit_price: Number(mi.price),
          quantity: Math.max(1, Math.min(50, parseInt(reqIt.quantity, 10) || 1)),
          note: String(reqIt.note || '').trim().slice(0, 120),
        });
      }

      let orderId;
      let isAppend = false;
      db.transaction(() => {
        const existing = db
          .prepare(`SELECT id FROM orders WHERE section='indoor' AND table_number=? AND status IN ('pending_qr','open','bill_printed') LIMIT 1`)
          .get(tbl);
        if (existing) {
          orderId = existing.id;
          isAppend = true;
          db.prepare(`UPDATE orders SET status='pending_qr', customer_note=CASE WHEN ? != '' THEN ? ELSE customer_note END, updated_at=datetime('now') WHERE id=?`)
            .run(customerNote, customerNote, orderId);
        } else {
          const r = db
            .prepare(`INSERT INTO orders (order_number, section, table_number, table_label, source, status, customer_note) VALUES (?, 'indoor', ?, ?, 'qr', 'pending_qr', ?)`)
            .run(makeOrderNo(), tbl, `Table ${tbl}`, customerNote);
          orderId = r.lastInsertRowid;
        }
        const ins = db.prepare(`INSERT INTO order_items (order_id, menu_item_id, item_name, unit_price, quantity, note, source, kot_printed) VALUES (?, ?, ?, ?, ?, ?, 'qr', 0)`);
        validated.forEach((v) => ins.run(orderId, v.menu_item_id, v.item_name, v.unit_price, v.quantity, v.note));
      })();

      recalcOrderTotals(orderId);
      const order = getOrderDetail(orderId);
      io.emit('qr_order_received', {
        order,
        is_append: isAppend,
        new_item_count: validated.reduce((s, i) => s + i.quantity, 0),
        timestamp: new Date().toISOString(),
      });
      emitOrder(orderId);

      res.status(201).json({
        ok: true,
        order_number: order.order_number,
        table_number: tbl,
        table_label: order.table_label,
        total: order.total,
        added_total: validated.reduce((s, i) => s + i.unit_price * i.quantity, 0),
        added_items: validated,
        is_append: isAppend,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/live-qr', (_req, res) => {
    const ids = db
      .prepare(
        `SELECT DISTINCT o.id FROM orders o
         LEFT JOIN order_items oi ON oi.order_id = o.id
         WHERE o.status IN ('pending_qr','open','bill_printed')
           AND (o.source='qr' OR oi.source='qr')
         ORDER BY CASE WHEN o.status='pending_qr' THEN 0 ELSE 1 END, o.updated_at DESC`
      )
      .all();
    res.json(ids.map((r) => getOrderDetail(r.id)).filter(Boolean));
  });

  // Menu Manager
  router.get('/menu', (req, res) => {
    res.json({
      categories: getMenuTree({ inStockOnly: req.query.inStockOnly === 'true' }),
      global_icecream_note: getSetting('global_icecream_note'),
      cafe_name: getSetting('cafe_name', 'Kiga Ice-cream'),
    });
  });

  router.post('/menu/categories', (req, res) => {
    try {
      const name = String(req.body?.name || '').trim().toUpperCase();
      if (!name) return res.status(400).json({ error: 'Category name is required.' });
      const maxS = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM menu_categories').get().m;
      const r = db.prepare('INSERT INTO menu_categories (name, note, sort_order) VALUES (?, ?, ?)').run(name, String(req.body?.note || '').trim(), maxS + 1);
      emitMenu();
      res.status(201).json(db.prepare('SELECT * FROM menu_categories WHERE id=?').get(r.lastInsertRowid));
    } catch (err) {
      res.status(String(err.message).includes('UNIQUE') ? 409 : 500).json({ error: err.message });
    }
  });

  router.post('/menu/items', (req, res) => {
    try {
      const { category_id, new_category_name, name, price, description = '', is_veg = 1, is_addon = 0, in_stock = 1 } = req.body || {};
      const cleanName = String(name || '').trim();
      const numPrice = Number(price);
      if (!cleanName || Number.isNaN(numPrice) || numPrice < 0) return res.status(400).json({ error: 'Valid name and price required.' });

      let catId = Number(category_id);
      if (!catId && new_category_name) {
        const cleanCat = String(new_category_name).trim().toUpperCase();
        const found = db.prepare('SELECT id FROM menu_categories WHERE UPPER(name)=?').get(cleanCat);
        if (found) catId = found.id;
        else {
          const maxS = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM menu_categories').get().m;
          catId = db.prepare('INSERT INTO menu_categories (name, note, sort_order) VALUES (?, ?, ?)').run(cleanCat, '', maxS + 1).lastInsertRowid;
        }
      }
      if (!catId) return res.status(400).json({ error: 'Select or create a category.' });

      const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM menu_items WHERE category_id=?').get(catId).m;
      const r = db
        .prepare(`INSERT INTO menu_items (category_id, name, description, price, is_veg, is_addon, in_stock, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(catId, cleanName, String(description || '').trim(), numPrice, is_veg ? 1 : 0, is_addon ? 1 : 0, in_stock ? 1 : 0, maxSort + 1);
      emitMenu();
      res.status(201).json(db.prepare('SELECT * FROM menu_items WHERE id=?').get(r.lastInsertRowid));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.patch('/menu/items/:id', (req, res) => {
    const id = Number(req.params.id);
    const old = db.prepare('SELECT * FROM menu_items WHERE id=?').get(id);
    if (!old) return res.status(404).json({ error: 'Menu item not found.' });
    const b = req.body || {};
    const nextPrice = b.price !== undefined ? Number(b.price) : old.price;
    if (Number.isNaN(nextPrice) || nextPrice < 0) return res.status(400).json({ error: 'Invalid price.' });
    db.prepare(`UPDATE menu_items SET category_id=?, name=?, description=?, price=?, is_veg=?, is_addon=?, in_stock=? WHERE id=?`).run(
      b.category_id !== undefined ? Number(b.category_id) : old.category_id,
      b.name !== undefined ? String(b.name).trim() : old.name,
      b.description !== undefined ? String(b.description).trim() : old.description,
      nextPrice,
      b.is_veg !== undefined ? (b.is_veg ? 1 : 0) : old.is_veg,
      b.is_addon !== undefined ? (b.is_addon ? 1 : 0) : old.is_addon,
      b.in_stock !== undefined ? (b.in_stock ? 1 : 0) : old.in_stock,
      id
    );
    emitMenu();
    res.json(db.prepare('SELECT * FROM menu_items WHERE id=?').get(id));
  });

  router.delete('/menu/items/:id', (req, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM menu_items WHERE id=?').run(id);
    emitMenu();
    res.json({ ok: true, id });
  });

  // QR Codes (Tables 1-7)
  router.get('/qr/codes', async (_req, res) => {
    try {
      const baseUrl = String(getSetting('public_base_url', 'http://localhost:3001')).replace(/\/+$/, '');
      const cards = [];
      for (let t = 1; t <= 7; t += 1) {
        const url = `${baseUrl}/order/${t}`;
        const qr_data_url = await QRCode.toDataURL(url, {
          width: 480,
          margin: 2,
          color: { dark: '#1E293B', light: '#FFFFFF' },
          errorCorrectionLevel: 'M',
        });
        cards.push({ table_number: t, table_label: `Table ${t}`, url, qr_data_url });
      }
      res.json({ public_base_url: baseUrl, is_local_warning: isLocalUrl(baseUrl), cafe_name: getSetting('cafe_name'), cards });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Order History (40 Days)
  router.get('/history', (req, res) => {
    const { date, search } = req.query;
    const params = [];
    let where = `WHERE o.status='paid' AND o.created_at >= datetime('now', '-40 days')`;
    if (date) {
      where += ` AND date(o.paid_at, '+5 hours', '+30 minutes') = ?`;
      params.push(String(date));
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      where += ` AND (o.order_number LIKE ? OR o.table_label LIKE ? OR COALESCE(b.bill_number, '') LIKE ?)`;
      params.push(q, q, q);
    }

    const rows = db
      .prepare(`SELECT o.*, b.bill_number, b.items_json AS bill_items_json FROM orders o LEFT JOIN bills b ON b.order_id = o.id ${where} ORDER BY o.paid_at DESC, o.id DESC LIMIT 500`)
      .all(...params)
      .map((r) => ({
        ...r,
        items: r.bill_items_json ? JSON.parse(r.bill_items_json) : db.prepare('SELECT * FROM order_items WHERE order_id=?').all(r.id),
      }));

    const dailyMap = new Map();
    rows.forEach((row) => {
      const dt = row.paid_at || row.created_at;
      const day = new Date(dt.includes('Z') ? dt : dt.replace(' ', 'T') + 'Z').toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      if (!dailyMap.has(day)) dailyMap.set(day, { date: day, orders: 0, revenue: 0, qr_count: 0, staff_count: 0, cash: 0, upi: 0, card: 0 });
      const d = dailyMap.get(day);
      d.orders += 1;
      d.revenue += Number(row.total || 0);
      if (row.source === 'qr') d.qr_count += 1;
      else d.staff_count += 1;
      if (row.payment_mode === 'UPI') d.upi += Number(row.total || 0);
      else if (row.payment_mode === 'Card') d.card += Number(row.total || 0);
      else d.cash += Number(row.total || 0);
    });

    const totals = {
      orders: rows.length,
      revenue: rows.reduce((s, r) => s + Number(r.total || 0), 0),
      qr_count: rows.filter((r) => r.source === 'qr').length,
      staff_count: rows.filter((r) => r.source !== 'qr').length,
      cash: rows.filter((r) => !r.payment_mode || r.payment_mode === 'Cash').reduce((s, r) => s + Number(r.total || 0), 0),
      upi: rows.filter((r) => r.payment_mode === 'UPI').reduce((s, r) => s + Number(r.total || 0), 0),
      card: rows.filter((r) => r.payment_mode === 'Card').reduce((s, r) => s + Number(r.total || 0), 0),
    };

    res.json({
      orders: rows,
      totals,
      daily: Array.from(dailyMap.values()).sort((a, b) => (a.date < b.date ? 1 : -1)),
      stats: getDbStats(),
    });
  });

  // Settings & Printer
  router.get('/settings', (_req, res) => {
    res.json({ settings: getAllSettings(), db_stats: getDbStats(), recent_print_jobs: getRecentPrintJobs() });
  });

  router.patch('/settings', (req, res) => {
    const allowed = [
      'cafe_name', 'cafe_address', 'cafe_phone', 'cafe_gstin', 'cafe_footer',
      'global_icecream_note', 'public_base_url', 'printer_mode',
      'printer_windows_name', 'printer_lan_ip', 'printer_lan_port',
      'printer_width', 'printer_auto_cut', 'sound_enabled',
    ];
    const updates = {};
    for (const k of allowed) {
      if (req.body && Object.prototype.hasOwnProperty.call(req.body, k)) updates[k] = req.body[k];
    }
    if (updates.public_base_url !== undefined) {
      updates.public_base_url = String(updates.public_base_url).trim().replace(/\/+$/, '');
    }
    setSettingsBulk(updates);
    io.emit('settings_updated', { updatedAt: new Date().toISOString() });
    res.json({ ok: true, settings: getAllSettings() });
  });

  router.post('/printer/test', async (req, res) => res.json(await printTestPage(req.body || {})));
  router.get('/printer/jobs', (_req, res) => res.json(getRecentPrintJobs()));
  router.post('/db/cleanup', (_req, res) => {
    const result = runCleanup({ retentionDays: 40 });
    io.emit('cleanup_completed', result);
    res.json({ ...result, db_stats: getDbStats() });
  });

  return router;
}
