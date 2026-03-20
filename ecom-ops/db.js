/**
 * db.js — SQLite via Node.js built-in node:sqlite (Node 22.5+)
 * No native compilation required.
 */

const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const db = new DatabaseSync(path.join(__dirname, 'fulfillment.db'));

// Performance + integrity pragmas
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      sku TEXT NOT NULL UNIQUE,
      price REAL NOT NULL,
      stock_quantity INTEGER NOT NULL DEFAULT 0,
      low_stock_threshold INTEGER NOT NULL DEFAULT 10,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      shipping_address TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'Received',
      total_price REAL NOT NULL,
      tracking_number TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      reason TEXT NOT NULL,
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );

    CREATE TABLE IF NOT EXISTS email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER,
      type TEXT NOT NULL,
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      logged_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const productCount = db.prepare('SELECT COUNT(*) as count FROM products').get();
  if (productCount.count === 0) {
    seedData();
  }
}

function seedData() {
  const insertProduct = db.prepare(`
    INSERT INTO products (name, sku, price, stock_quantity, low_stock_threshold)
    VALUES (?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN');
  try {
    // 6 products — mix of healthy, low, and out-of-stock
    insertProduct.run('Wireless Noise-Cancelling Headphones', 'WNC-HDR-001', 149.99, 45, 10);
    insertProduct.run('Ergonomic Mechanical Keyboard',        'ERG-KBD-002',  89.99,  7, 10); // low stock
    insertProduct.run('4K Webcam Pro',                       '4KW-CAM-003', 129.99, 22,  8);
    insertProduct.run('USB-C Hub 7-in-1',                    'USB-HUB-004',  49.99,  0,  5); // out of stock
    insertProduct.run('Laptop Stand Adjustable',             'LPT-STD-005',  39.99,  3,  5); // low stock
    insertProduct.run('LED Desk Lamp Smart',                 'LED-LMP-006',  59.99, 67, 15);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  const insertOrder = db.prepare(`
    INSERT INTO orders (customer_name, customer_email, product_id, quantity, shipping_address, stage, total_price, tracking_number, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertEmailLog = db.prepare(`
    INSERT INTO email_logs (order_id, type, recipient, subject, body, logged_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  db.exec('BEGIN');
  try {
    // Order 1: Delivered — 6 days ago
    const o1 = insertOrder.run(
      'Sarah Johnson', 'sarah.j@example.com', 1, 2,
      '123 Oak Street, Austin TX 78701', 'Delivered',
      299.98, 'TRK-482910',
      new Date(now - 6 * day).toISOString()
    );
    insertEmailLog.run(o1.lastInsertRowid, 'order_confirmation', 'sarah.j@example.com',
      'Order Confirmation #1 - Wireless Noise-Cancelling Headphones',
      'Dear Sarah Johnson, thank you for your order of 2x Wireless Noise-Cancelling Headphones. Total: $299.98.',
      new Date(now - 6 * day).toISOString());
    insertEmailLog.run(o1.lastInsertRowid, 'shipping_notification', 'sarah.j@example.com',
      'Your Order #1 Has Shipped!',
      'Dear Sarah Johnson, your order has shipped. Tracking: TRK-482910.',
      new Date(now - 4 * day).toISOString());
    insertEmailLog.run(o1.lastInsertRowid, 'delivery_confirmation', 'sarah.j@example.com',
      'Your Order #1 Has Been Delivered!',
      'Dear Sarah Johnson, your order has been delivered! We hope you love your headphones.',
      new Date(now - 2 * day).toISOString());

    // Order 2: Shipped — 3 days ago
    const o2 = insertOrder.run(
      'Marcus Chen', 'mchen@example.com', 3, 1,
      '456 Pine Ave, Seattle WA 98101', 'Shipped',
      129.99, 'TRK-301847',
      new Date(now - 3 * day).toISOString()
    );
    insertEmailLog.run(o2.lastInsertRowid, 'order_confirmation', 'mchen@example.com',
      'Order Confirmation #2 - 4K Webcam Pro',
      'Dear Marcus Chen, thank you for your order of 1x 4K Webcam Pro. Total: $129.99.',
      new Date(now - 3 * day).toISOString());
    insertEmailLog.run(o2.lastInsertRowid, 'shipping_notification', 'mchen@example.com',
      'Your Order #2 Has Shipped!',
      'Dear Marcus Chen, your 4K Webcam Pro has shipped. Tracking: TRK-301847.',
      new Date(now - 1 * day).toISOString());

    // Order 3: Warehouse Picked — 2 days ago
    const o3 = insertOrder.run(
      'Priya Patel', 'priya.p@example.com', 6, 1,
      '789 Elm Drive, Boston MA 02101', 'Warehouse Picked',
      59.99, null,
      new Date(now - 2 * day).toISOString()
    );
    insertEmailLog.run(o3.lastInsertRowid, 'order_confirmation', 'priya.p@example.com',
      'Order Confirmation #3 - LED Desk Lamp Smart',
      'Dear Priya Patel, thank you for your order of 1x LED Desk Lamp Smart. Total: $59.99.',
      new Date(now - 2 * day).toISOString());

    // Order 4: Payment Verified — yesterday
    const o4 = insertOrder.run(
      'Jordan Williams', 'j.williams@example.com', 2, 1,
      '321 Maple Blvd, Denver CO 80201', 'Payment Verified',
      89.99, null,
      new Date(now - 1 * day).toISOString()
    );
    insertEmailLog.run(o4.lastInsertRowid, 'order_confirmation', 'j.williams@example.com',
      'Order Confirmation #4 - Ergonomic Mechanical Keyboard',
      'Dear Jordan Williams, thank you for your order of 1x Ergonomic Mechanical Keyboard. Total: $89.99.',
      new Date(now - 1 * day).toISOString());

    // Order 5: Received — today
    const o5 = insertOrder.run(
      'Alex Rivera', 'arivera@example.com', 5, 2,
      '654 Cedar Lane, Portland OR 97201', 'Received',
      79.98, null,
      new Date(now).toISOString()
    );
    insertEmailLog.run(o5.lastInsertRowid, 'order_confirmation', 'arivera@example.com',
      'Order Confirmation #5 - Laptop Stand Adjustable',
      'Dear Alex Rivera, thank you for your order of 2x Laptop Stand Adjustable. Total: $79.98.',
      new Date(now).toISOString());

    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  console.log('[DB] Seed data inserted: 6 products, 5 orders.');
}

initializeDatabase();

module.exports = db;
