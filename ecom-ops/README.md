# FulfillOps — E-Commerce Order Fulfillment Automator

> **A 100-order/day store managed manually ≈ 4 hours of ops overhead daily.**
> Every confirmation email, shipping notification, return label, and inventory update is a human touch-point. FulfillOps automates the entire fulfillment pipeline — from order receipt to doorstep delivery — so ops teams focus on exceptions, not routine.

---

## Problem Framing

A typical small e-commerce operation at 100 orders/day involves:

| Task | Time per order | Daily total |
|---|---|---|
| Send order confirmation | ~1 min | ~100 min |
| Verify payment & update records | ~1 min | ~100 min |
| Notify warehouse & print pick list | ~30 sec | ~50 min |
| Send shipping notification | ~30 sec | ~50 min |
| Handle returns (5% rate) | ~10 min each | ~50 min |
| **Total** | | **~5.8 hrs/day** |

FulfillOps collapses this to webhook-driven automation. In production, each pipeline stage advance is triggered automatically (Stripe payment webhook → Payment Verified, ShipStation shipment webhook → Shipped, etc.), reducing manual ops overhead to near zero.

---

## Architecture

```
ecom-ops/
├── server.js          # Express app — all routes
├── db.js              # SQLite init + seed data (better-sqlite3)
├── emailService.js    # Resend SDK wrapper (sandbox/log mode)
├── views.js           # Server-side HTML templates (template literals)
├── public/
│   └── css/
│       └── styles.css # All styles — navy/ember theme
├── fulfillment.db     # SQLite database (auto-created on first run)
└── package.json
```

**Stack choices:**
- **Node.js + Express** — lightweight, no build step, easy to deploy anywhere
- **SQLite via better-sqlite3** — zero-config relational DB; swap for Postgres in production
- **Vanilla HTML/CSS/JS** — no framework overhead; Chart.js loaded from CDN for the dashboard chart
- **Resend SDK** — industry-standard transactional email; runs in sandbox mode (logs to DB + console, no real mail sent)

**Database schema:**

| Table | Purpose |
|---|---|
| `products` | Catalog with SKU, price, stock qty, low-stock threshold |
| `orders` | Orders with pipeline stage, tracking number, total |
| `returns` | Return requests with reason, status, notes |
| `email_logs` | Full audit trail of every automated email |

---

## Features

### 1. Order Simulator (`/orders/new`)
Place a simulated order — product selected from live inventory, stock decremented immediately, confirmation email logged.

### 2. Order Pipeline (`/orders/:id`)
Five-stage pipeline: **Received → Payment Verified → Warehouse Picked → Shipped → Delivered**

Each stage advance fires the appropriate automated action:
- **→ Shipped**: generates tracking number (`TRK-XXXXXX`), logs shipping notification email
- **→ Delivered**: logs delivery confirmation + review request email

> In production, these advances would be triggered by webhooks — e.g., a Stripe `payment_intent.succeeded` event advances to Payment Verified; a ShipStation `order.shipped` webhook advances to Shipped.

### 3. Inventory Panel (`/inventory`)
Live stock levels with traffic-light status (In Stock / Low Stock / Out of Stock). Low-stock and out-of-stock items float to the top with an alert banner.

### 4. Returns Portal (`/returns`)
Submit returns (reason + notes), receive a logged return label email, and mark returns received to restore inventory automatically.

### 5. Operations Dashboard (`/`)
- KPI row: Orders Today · Revenue Today · Open Returns · Stock Alerts
- Pipeline bar showing order distribution across all 5 stages
- 7-day order volume bar chart (Chart.js)
- Recent orders table with stage badges

---

## Setup

### Prerequisites
- Node.js 18+
- npm

### Install & Run

```bash
cd ecom-ops
npm install
node server.js
```

Open [http://localhost:3005](http://localhost:3005)

The database is created and seeded automatically on first run:
- **6 products** (mix of healthy, low, and out-of-stock)
- **5 historical orders** spread across all 5 pipeline stages

### Environment Variables (optional)

| Variable | Default | Purpose |
|---|---|---|
| `RESEND_API_KEY` | `re_test_xxxx` | Resend API key — in sandbox mode, emails are logged only |

---

## Production Considerations

| Feature | Current (demo) | Production upgrade |
|---|---|---|
| Database | SQLite file | PostgreSQL / PlanetScale |
| Email | Resend sandbox (logged) | Resend live key + real `from` domain |
| Stage advances | Manual button | Stripe / ShipStation / carrier webhooks |
| Auth | None | Clerk / Auth.js / JWT |
| Hosting | `localhost:3005` | Railway / Render / Fly.io |
| Return labels | Simulated code | EasyPost / Shippo API |

---

## License
MIT — built as a portfolio demonstration of e-commerce operations automation.
