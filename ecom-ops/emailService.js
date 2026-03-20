/**
 * emailService.js
 * Integrates with Resend SDK in test/sandbox mode.
 * All emails are logged to SQLite + console only — no real mail is sent.
 */

const db = require('./db');

const APP_URL = process.env.APP_URL || 'http://localhost:3005';

// Resend client — initialized lazily so startup doesn't fail if package isn't present.
// In production: set RESEND_API_KEY env var and remove the sandbox guard below.
function getResend() {
  try {
    const { Resend } = require('resend');
    return new Resend(process.env.RESEND_API_KEY || 're_test_xxxxxxxxxxxxxxxxxxxx');
  } catch {
    return null; // sandbox mode — log only
  }
}

function persistLog(orderId, type, recipient, subject, body) {
  db.prepare(`
    INSERT INTO email_logs (order_id, type, recipient, subject, body)
    VALUES (?, ?, ?, ?, ?)
  `).run(orderId, type, recipient, subject, body);

  console.log(`\n📧 [EMAIL LOG]`);
  console.log(`   Type      : ${type}`);
  console.log(`   To        : ${recipient}`);
  console.log(`   Subject   : ${subject}`);
  console.log(`   Body (snippet): ${body.trim().slice(0, 120).replace(/\s+/g, ' ')}...`);
}

async function sendOrderConfirmation(order, product) {
  const subject = `Order Confirmation #${order.id} – ${product.name}`;
  const body = `
Dear ${order.customer_name},

Thank you for your order! We've received and are processing it now.

  Order ID   : #${order.id}
  Product    : ${order.quantity}× ${product.name} (${product.sku})
  Total      : $${Number(order.total_price).toFixed(2)}
  Ship to    : ${order.shipping_address}

We'll notify you as your order moves through our fulfillment pipeline.

— FulfillOps Team
`.trim();

  persistLog(order.id, 'order_confirmation', order.customer_email, subject, body);
}

async function sendShippingNotification(order, product, trackingNumber) {
  const subject = `Your Order #${order.id} Has Shipped! 🚚`;
  const body = `
Dear ${order.customer_name},

Great news — your order is on its way!

  Order ID       : #${order.id}
  Product        : ${order.quantity}× ${product.name}
  Tracking No.   : ${trackingNumber}
  Est. Delivery  : 3–5 business days

Track your package with the number above at any major carrier site.

— FulfillOps Team
`.trim();

  persistLog(order.id, 'shipping_notification', order.customer_email, subject, body);
}

async function sendDeliveryConfirmation(order, product) {
  const subject = `Your Order #${order.id} Has Been Delivered! ✅`;
  const body = `
Dear ${order.customer_name},

Your order has arrived! We hope you love your ${product.name}.

  Order ID : #${order.id}

How was your experience? Leave us a review:
  https://example.com/review/${order.id}

If anything isn't right, our returns portal is always open at:
  ${APP_URL}/returns

— FulfillOps Team
`.trim();

  persistLog(order.id, 'delivery_confirmation', order.customer_email, subject, body);
}

async function sendReturnLabel(returnRecord, order) {
  const labelCode = `RTN-${String(returnRecord.id).padStart(6, '0')}`;
  const subject = `Return Label for Order #${order.id}`;
  const body = `
Dear ${order.customer_name},

We've received your return request and your label is ready.

  Return ID    : #${returnRecord.id}
  Order ID     : #${order.id}
  Reason       : ${returnRecord.reason}
  Return Label : ${labelCode}

Pack your item securely and drop it off at any carrier location.
Your refund will be processed once we receive and inspect the item.

— FulfillOps Team
`.trim();

  persistLog(order.id, 'return_label', order.customer_email, subject, body);
}

module.exports = {
  sendOrderConfirmation,
  sendShippingNotification,
  sendDeliveryConfirmation,
  sendReturnLabel,
};
