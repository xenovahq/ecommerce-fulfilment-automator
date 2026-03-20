/**
 * server.js — FulfillOps
 * E-commerce order fulfillment automation system
 * Run: node --experimental-sqlite server.js  (or  npm start)
 */

const express = require('express');
const path    = require('path');
const db      = require('./db');
const email   = require('./emailService');
const views   = require('./views');

const app  = express();
const PORT = process.env.PORT || 3005;

const STAGES = ['Received', 'Payment Verified', 'Warehouse Picked', 'Shipped', 'Delivered'];

// ── Middleware ──────────────────────────────────────────────────────────────
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── Helpers ─────────────────────────────────────────────────────────────────
/** Coerce a value from node:sqlite (may be BigInt) to a plain JS number */
function toNum(v) { return Number(v); }

/** Parse route / form param to integer, fallback to 0 */
function toInt(v) { return parseInt(v, 10) || 0; }

// ── Dashboard ───────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  const ordersToday = db.prepare(`
    SELECT COUNT(*) as count FROM orders
    WHERE DATE(created_at, 'localtime') = DATE('now', 'localtime')
  `).get().count;

  const revenueToday = db.prepare(`
    SELECT COALESCE(SUM(total_price), 0) as total FROM orders
    WHERE DATE(created_at, 'localtime') = DATE('now', 'localtime')
  `).get().total;

  const openReturns = db.prepare(`
    SELECT COUNT(*) as count FROM returns WHERE status = 'pending'
  `).get().count;

  const lowStockAlerts = db.prepare(`
    SELECT COUNT(*) as count FROM products
    WHERE stock_quantity <= low_stock_threshold
  `).get().count;

  const ordersByStage = db.prepare(`
    SELECT stage, COUNT(*) as count FROM orders GROUP BY stage
  `).all();

  const recentOrders = db.prepare(`
    SELECT o.*, p.name as product_name
    FROM orders o
    JOIN products p ON o.product_id = p.id
    ORDER BY o.created_at DESC
    LIMIT 10
  `).all();

  const weeklyData = db.prepare(`
    SELECT DATE(created_at, 'localtime') as date, COUNT(*) as count
    FROM orders
    WHERE created_at >= DATE('now', '-6 days', 'localtime')
    GROUP BY DATE(created_at, 'localtime')
    ORDER BY date ASC
  `).all();

  res.send(views.dashboard({
    ordersToday:    toNum(ordersToday),
    revenueToday:   toNum(revenueToday),
    openReturns:    toNum(openReturns),
    lowStockAlerts: toNum(lowStockAlerts),
    ordersByStage:  ordersByStage.map(r => ({ stage: r.stage, count: toNum(r.count) })),
    recentOrders,
    weeklyData:     weeklyData.map(r => ({ date: r.date, count: toNum(r.count) })),
  }));
});

// ── New Order Form ──────────────────────────────────────────────────────────
app.get('/orders/new', (req, res) => {
  const products = db.prepare(
    'SELECT * FROM products WHERE stock_quantity > 0 ORDER BY name'
  ).all();
  res.send(views.newOrder(products));
});

// ── Create Order ────────────────────────────────────────────────────────────
app.post('/orders/new', async (req, res) => {
  try {
    const { customer_name, customer_email, product_id, quantity, shipping_address } = req.body;
    const pid = toInt(product_id);

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(pid);
    if (!product) {
      const products = db.prepare('SELECT * FROM products WHERE stock_quantity > 0 ORDER BY name').all();
      return res.send(views.newOrder(products, 'Product not found.'));
    }

    const qty = toInt(quantity);
    if (qty < 1) {
      const products = db.prepare('SELECT * FROM products WHERE stock_quantity > 0 ORDER BY name').all();
      return res.send(views.newOrder(products, 'Please enter a valid quantity.'));
    }

    const stock = toNum(product.stock_quantity);
    if (qty > stock) {
      const products = db.prepare('SELECT * FROM products WHERE stock_quantity > 0 ORDER BY name').all();
      return res.send(views.newOrder(products,
        `Insufficient stock. Only ${stock} unit(s) of "${product.name}" available.`));
    }

    const total_price = product.price * qty;

    const result = db.prepare(`
      INSERT INTO orders (customer_name, customer_email, product_id, quantity, shipping_address, stage, total_price)
      VALUES (?, ?, ?, ?, ?, 'Received', ?)
    `).run(customer_name.trim(), customer_email.trim(), pid, qty, shipping_address.trim(), total_price);

    const orderId = toNum(result.lastInsertRowid);

    // Decrement inventory
    db.prepare('UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?').run(qty, pid);

    // Log order confirmation email
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    await email.sendOrderConfirmation(order, product);

    res.redirect(`/orders/${orderId}`);
  } catch (err) {
    console.error('[POST /orders/new]', err);
    const products = db.prepare('SELECT * FROM products WHERE stock_quantity > 0 ORDER BY name').all();
    res.send(views.newOrder(products, 'An error occurred. Please try again.'));
  }
});

// ── Order Detail ────────────────────────────────────────────────────────────
app.get('/orders/:id', (req, res) => {
  try {
    const id = toInt(req.params.id);
    const order = db.prepare(`
      SELECT o.*, p.name as product_name, p.sku as product_sku
      FROM orders o
      JOIN products p ON o.product_id = p.id
      WHERE o.id = ?
    `).get(id);

    if (!order) return res.status(404).send(views.error404());

    const emailLogs = db.prepare(
      'SELECT * FROM email_logs WHERE order_id = ? ORDER BY logged_at ASC'
    ).all(id);

    res.send(views.orderDetail(order, emailLogs));
  } catch (err) {
    console.error('[GET /orders/:id]', err);
    res.status(404).send(views.error404());
  }
});

// ── Advance Stage ───────────────────────────────────────────────────────────
app.post('/orders/:id/advance', async (req, res) => {
  try {
    const id = toInt(req.params.id);
    const order = db.prepare(`
      SELECT o.*, p.name as product_name
      FROM orders o
      JOIN products p ON o.product_id = p.id
      WHERE o.id = ?
    `).get(id);

    if (!order) return res.redirect('/');

    const currentIndex = STAGES.indexOf(order.stage);
    if (currentIndex === -1 || currentIndex === STAGES.length - 1) {
      return res.redirect(`/orders/${id}`);
    }

    const nextStage = STAGES[currentIndex + 1];
    let trackingNumber = order.tracking_number || null;

    if (nextStage === 'Shipped') {
      trackingNumber = `TRK-${String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')}`;
      db.prepare('UPDATE orders SET stage = ?, tracking_number = ? WHERE id = ?')
        .run(nextStage, trackingNumber, id);
    } else {
      db.prepare('UPDATE orders SET stage = ? WHERE id = ?').run(nextStage, id);
    }

    const updatedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    const product      = db.prepare('SELECT * FROM products WHERE id = ?').get(toNum(order.product_id));

    if (nextStage === 'Shipped') {
      await email.sendShippingNotification(updatedOrder, product, trackingNumber);
    } else if (nextStage === 'Delivered') {
      await email.sendDeliveryConfirmation(updatedOrder, product);
    }

    res.redirect(`/orders/${id}`);
  } catch (err) {
    console.error('[POST /orders/:id/advance]', err);
    res.redirect('/');
  }
});

// ── Inventory ───────────────────────────────────────────────────────────────
app.get('/inventory', (req, res) => {
  const products = db.prepare(`
    SELECT * FROM products
    ORDER BY
      CASE
        WHEN stock_quantity = 0                    THEN 0
        WHEN stock_quantity <= low_stock_threshold THEN 1
        ELSE 2
      END ASC,
      name ASC
  `).all();

  res.send(views.inventory(products));
});

// ── Returns List ────────────────────────────────────────────────────────────
app.get('/returns', (req, res) => {
  const returnsList = db.prepare(`
    SELECT r.*, o.customer_name, o.customer_email, o.product_id,
           o.quantity as order_quantity, p.name as product_name
    FROM returns r
    JOIN orders o   ON r.order_id = o.id
    JOIN products p ON o.product_id = p.id
    ORDER BY r.created_at DESC
  `).all();

  res.send(views.returns(returnsList));
});

// ── Create Return ───────────────────────────────────────────────────────────
app.post('/returns', async (req, res) => {
  try {
    const { order_id, reason, notes } = req.body;
    const oid = toInt(order_id);

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(oid);
    if (!order) {
      const returnsList = db.prepare(`
        SELECT r.*, o.customer_name, o.customer_email, o.product_id,
               o.quantity as order_quantity, p.name as product_name
        FROM returns r
        JOIN orders o   ON r.order_id = o.id
        JOIN products p ON o.product_id = p.id
        ORDER BY r.created_at DESC
      `).all();
      return res.send(views.returns(returnsList, `Order #${oid} not found. Please check the order ID.`));
    }

    const result = db.prepare(`
      INSERT INTO returns (order_id, reason, notes, status)
      VALUES (?, ?, ?, 'pending')
    `).run(oid, reason, notes ? notes.trim() : '');

    const returnRecord = db.prepare('SELECT * FROM returns WHERE id = ?')
      .get(toNum(result.lastInsertRowid));

    await email.sendReturnLabel(returnRecord, order);

    res.redirect('/returns');
  } catch (err) {
    console.error('[POST /returns]', err);
    res.redirect('/returns');
  }
});

// ── Mark Return Received ────────────────────────────────────────────────────
app.post('/returns/:id/receive', (req, res) => {
  try {
    const id = toInt(req.params.id);
    const returnRecord = db.prepare('SELECT * FROM returns WHERE id = ?').get(id);

    if (!returnRecord || returnRecord.status === 'received') {
      return res.redirect('/returns');
    }

    const orderId = toNum(returnRecord.order_id);
    const order   = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) return res.redirect('/returns');

    // Restore inventory
    db.prepare('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?')
      .run(toNum(order.quantity), toNum(order.product_id));

    // Close return
    db.prepare("UPDATE returns SET status = 'received' WHERE id = ?").run(id);

    res.redirect('/returns');
  } catch (err) {
    console.error('[POST /returns/:id/receive]', err);
    res.redirect('/returns');
  }
});

// ── 404 + Global Error Handler ───────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).send(views.error404());
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[Unhandled Error]', err);
  res.status(500).send('<h1>Internal Server Error</h1><a href="/">← Dashboard</a>');
});

// ── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('\n┌─────────────────────────────────────────┐');
  console.log(`│  FulfillOps running at                  │`);
  console.log(`│  http://localhost:${PORT}                 │`);
  console.log('└─────────────────────────────────────────┘\n');
  console.log('  Dashboard  →  http://localhost:3005/');
  console.log('  New Order  →  http://localhost:3005/orders/new');
  console.log('  Inventory  →  http://localhost:3005/inventory');
  console.log('  Returns    →  http://localhost:3005/returns\n');
});
