/**
 * views.js — Server-side HTML template functions
 * Each function returns a fully-rendered HTML string.
 */

const STAGES = ['Received', 'Payment Verified', 'Warehouse Picked', 'Shipped', 'Delivered'];

const STAGE_COLORS = {
  'Received':          { bg: '#dbeafe', text: '#1e40af' },
  'Payment Verified':  { bg: '#ede9fe', text: '#6d28d9' },
  'Warehouse Picked':  { bg: '#ffedd5', text: '#c2410c' },
  'Shipped':           { bg: '#d1fae5', text: '#065f46' },
  'Delivered':         { bg: '#dcfce7', text: '#14532d' },
};

function stageBadge(stage) {
  const c = STAGE_COLORS[stage] || { bg: '#f3f4f6', text: '#374151' };
  return `<span class="badge" style="background:${c.bg};color:${c.text}">${stage}</span>`;
}

function statusBadge(qty, threshold) {
  if (qty === 0)          return `<span class="badge badge-danger">Out of Stock</span>`;
  if (qty <= threshold)   return `<span class="badge badge-warning">Low Stock</span>`;
  return                         `<span class="badge badge-success">In Stock</span>`;
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

// ─────────────────────────────────────────
// NAV ICONS (inline SVG — Feather-style)
// ─────────────────────────────────────────
const icons = {
  dashboard: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>`,
  newOrder:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/><line x1="12" y1="10" x2="12" y2="14"/><line x1="10" y1="12" x2="14" y2="12"/></svg>`,
  inventory: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>`,
  returns:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.67"/></svg>`,
};

// ─────────────────────────────────────────
// LAYOUT
// ─────────────────────────────────────────
function layout(title, content, activePage) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escHtml(title)} — FulfillOps</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" rel="stylesheet">
  <link href="https://api.fontshare.com/v2/css?f[]=neue-machina@400,700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/styles.css">
</head>
<body>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="sidebar-brand">
        <div class="brand-icon">F</div>
        <div class="brand-text">
          <span class="brand-name">FulfillOps</span>
          <span class="brand-sub">Order Automation</span>
        </div>
      </div>
      <nav class="sidebar-nav">
        <a href="/" class="nav-item ${activePage === 'dashboard' ? 'active' : ''}">
          ${icons.dashboard}<span>Dashboard</span>
        </a>
        <a href="/orders/new" class="nav-item ${activePage === 'new-order' ? 'active' : ''}">
          ${icons.newOrder}<span>New Order</span>
        </a>
        <a href="/inventory" class="nav-item ${activePage === 'inventory' ? 'active' : ''}">
          ${icons.inventory}<span>Inventory</span>
        </a>
        <a href="/returns" class="nav-item ${activePage === 'returns' ? 'active' : ''}">
          ${icons.returns}<span>Returns</span>
        </a>
      </nav>
      <div class="sidebar-footer">
        <span class="sidebar-version">v1.0 · Port 3005</span>
      </div>
    </aside>
    <main class="page-content">
      ${content}
    </main>
  </div>
</body>
</html>`;
}

// ─────────────────────────────────────────
// STEPPER
// ─────────────────────────────────────────
function stepper(stages, currentStage) {
  const currentIndex = stages.indexOf(currentStage);
  const progressPct  = currentIndex > 0
    ? ((currentIndex / (stages.length - 1)) * 100).toFixed(1)
    : 0;

  const steps = stages.map((s, i) => {
    const state = i < currentIndex ? 'completed' : i === currentIndex ? 'current' : 'upcoming';
    const dot   = i < currentIndex ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>` : String(i + 1);
    return `
      <div class="step ${state}">
        <div class="step-dot">${dot}</div>
        <div class="step-label">${s}</div>
      </div>`;
  }).join('');

  return `
    <div class="stepper-container">
      <div class="stepper-track">
        <div class="stepper-progress" style="width:${progressPct}%"></div>
      </div>
      <div class="stepper-steps">${steps}</div>
    </div>`;
}

// ─────────────────────────────────────────
// DASHBOARD
// ─────────────────────────────────────────
function dashboard({ ordersToday, revenueToday, openReturns, lowStockAlerts, ordersByStage, recentOrders, weeklyData }) {
  // Build stage map
  const stageMap = {};
  STAGES.forEach(s => stageMap[s] = 0);
  ordersByStage.forEach(r => { stageMap[r.stage] = r.count; });

  // Build pipeline bar
  const totalOrders = Object.values(stageMap).reduce((a, b) => a + b, 0) || 1;
  const pipelineBar = STAGES.map(s => {
    const pct = ((stageMap[s] / totalOrders) * 100).toFixed(1);
    const c   = STAGE_COLORS[s];
    return `
      <div class="pipeline-segment" title="${s}: ${stageMap[s]} order${stageMap[s] !== 1 ? 's' : ''}">
        <div class="pipeline-fill" style="background:${c.text};opacity:0.85;flex:${stageMap[s] || 0.001}"></div>
        <div class="pipeline-label">
          <span class="pipeline-stage">${s}</span>
          <span class="pipeline-count">${stageMap[s]}</span>
        </div>
      </div>`;
  }).join('');

  // Chart.js data
  const last7 = buildLast7(weeklyData);
  const chartLabels = JSON.stringify(last7.map(d => d.label));
  const chartData   = JSON.stringify(last7.map(d => d.count));

  // Recent orders rows
  const orderRows = recentOrders.map(o => `
    <tr>
      <td><a href="/orders/${o.id}" class="link-primary">#${o.id}</a></td>
      <td>${escHtml(o.customer_name)}</td>
      <td>${escHtml(o.product_name)}</td>
      <td>$${Number(o.total_price).toFixed(2)}</td>
      <td>${stageBadge(o.stage)}</td>
      <td>${formatDate(o.created_at)}</td>
    </tr>`).join('');

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  const content = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Operations Dashboard</h1>
        <p class="page-sub">${today}</p>
      </div>
      <a href="/orders/new" class="btn btn-primary">+ New Order</a>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Orders Today</div>
        <div class="stat-value">${ordersToday}</div>
        <div class="stat-hint">New orders placed</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Revenue Today</div>
        <div class="stat-value">$${Number(revenueToday).toFixed(2)}</div>
        <div class="stat-hint">Gross order value</div>
      </div>
      <div class="stat-card ${openReturns > 0 ? 'stat-card--warn' : ''}">
        <div class="stat-label">Open Returns</div>
        <div class="stat-value">${openReturns}</div>
        <div class="stat-hint">Pending resolution</div>
      </div>
      <div class="stat-card ${lowStockAlerts > 0 ? 'stat-card--alert' : ''}">
        <div class="stat-label">Stock Alerts</div>
        <div class="stat-value">${lowStockAlerts}</div>
        <div class="stat-hint">Low or out of stock</div>
      </div>
    </div>

    <div class="row-2col">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Order Pipeline</h2>
          <span class="card-sub">${totalOrders} total orders</span>
        </div>
        <div class="pipeline-bar-wrap">
          <div class="pipeline-bar">${pipelineBar}</div>
        </div>
        <div class="pipeline-legend">
          ${STAGES.map(s => `
            <div class="legend-item">
              <div class="legend-dot" style="background:${STAGE_COLORS[s].text}"></div>
              <span>${s}</span>
              <strong>${stageMap[s]}</strong>
            </div>`).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Order Volume</h2>
          <span class="card-sub">Last 7 days</span>
        </div>
        <div class="chart-wrap">
          <canvas id="weeklyChart"></canvas>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Recent Orders</h2>
        <span class="card-sub">Last 10 orders</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Customer</th>
              <th>Product</th>
              <th>Total</th>
              <th>Stage</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            ${orderRows || '<tr><td colspan="6" class="empty-row">No orders yet</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>
    <script>
      (function() {
        const ctx = document.getElementById('weeklyChart').getContext('2d');
        new Chart(ctx, {
          type: 'bar',
          data: {
            labels: ${chartLabels},
            datasets: [{
              label: 'Orders',
              data: ${chartData},
              backgroundColor: 'rgba(255, 98, 51, 0.75)',
              borderColor: '#FF6233',
              borderWidth: 1.5,
              borderRadius: 5,
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: ctx => ' ' + ctx.parsed.y + ' order' + (ctx.parsed.y !== 1 ? 's' : '')
                }
              }
            },
            scales: {
              x: { grid: { display: false }, ticks: { font: { family: 'Montserrat', size: 11 } } },
              y: { beginAtZero: true, ticks: { stepSize: 1, font: { family: 'Montserrat', size: 11 } }, grid: { color: '#eee' } }
            }
          }
        });
      })();
    </script>`;

  return layout('Dashboard', content, 'dashboard');
}

function buildLast7(weeklyData) {
  const map = {};
  weeklyData.forEach(r => { map[r.date] = r.count; });

  const result = [];
  for (let i = 6; i >= 0; i--) {
    const d    = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key  = d.toISOString().split('T')[0];
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    result.push({ label, count: map[key] || 0 });
  }
  return result;
}

// ─────────────────────────────────────────
// NEW ORDER
// ─────────────────────────────────────────
function newOrder(products, error) {
  const productOptions = products.map(p => `
    <option value="${p.id}">${escHtml(p.name)} — $${p.price.toFixed(2)} (${p.stock_quantity} in stock)</option>
  `).join('');

  const errorBanner = error
    ? `<div class="alert alert-danger">${escHtml(error)}</div>`
    : '';

  const content = `
    <div class="page-header">
      <div>
        <h1 class="page-title">New Order</h1>
        <p class="page-sub">Simulate a customer placing an order</p>
      </div>
    </div>

    <div class="form-card">
      ${errorBanner}
      <form method="POST" action="/orders/new" class="order-form">
        <div class="form-grid">
          <div class="form-group">
            <label class="form-label" for="customer_name">Customer Name</label>
            <input type="text" id="customer_name" name="customer_name" class="form-control"
              placeholder="e.g. Jane Smith" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="customer_email">Customer Email</label>
            <input type="email" id="customer_email" name="customer_email" class="form-control"
              placeholder="jane@example.com" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="product_id">Product</label>
            <select id="product_id" name="product_id" class="form-control" required>
              <option value="">— Select a product —</option>
              ${productOptions}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="quantity">Quantity</label>
            <input type="number" id="quantity" name="quantity" class="form-control"
              min="1" value="1" required>
          </div>
          <div class="form-group form-group--full">
            <label class="form-label" for="shipping_address">Shipping Address</label>
            <input type="text" id="shipping_address" name="shipping_address" class="form-control"
              placeholder="123 Main St, City ST 00000" required>
          </div>
        </div>
        <div class="form-actions">
          <a href="/" class="btn btn-ghost">Cancel</a>
          <button type="submit" class="btn btn-primary">Place Order →</button>
        </div>
      </form>
    </div>

    <div class="info-card">
      <h3>What happens next?</h3>
      <ul>
        <li>Order is created in <strong>Received</strong> stage</li>
        <li>Inventory is decremented immediately</li>
        <li>An order confirmation email is logged via Resend (sandbox)</li>
        <li>Use <strong>Advance Stage</strong> on the order detail to move it through the pipeline</li>
      </ul>
    </div>`;

  return layout('New Order', content, 'new-order');
}

// ─────────────────────────────────────────
// ORDER DETAIL
// ─────────────────────────────────────────
function orderDetail(order, emailLogs) {
  const isLastStage = order.stage === STAGES[STAGES.length - 1];

  const emailRows = emailLogs.map(log => `
    <tr>
      <td>${escHtml(log.type).replace(/_/g, ' ')}</td>
      <td>${escHtml(log.recipient)}</td>
      <td>${escHtml(log.subject)}</td>
      <td>${formatDateTime(log.logged_at)}</td>
    </tr>`).join('');

  const trackingSection = order.tracking_number
    ? `<div class="detail-row">
         <span class="detail-key">Tracking No.</span>
         <span class="detail-val tracking-chip">${escHtml(order.tracking_number)}</span>
       </div>`
    : '';

  const advanceBtn = !isLastStage
    ? `<form method="POST" action="/orders/${order.id}/advance" style="margin:0">
         <button type="submit" class="btn btn-primary">Advance to "${STAGES[STAGES.indexOf(order.stage) + 1]}" →</button>
       </form>`
    : `<span class="badge badge-success" style="font-size:14px;padding:8px 16px">✓ Order Complete</span>`;

  const content = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Order #${order.id}</h1>
        <p class="page-sub">${escHtml(order.customer_name)} · ${formatDate(order.created_at)}</p>
      </div>
      <a href="/" class="btn btn-ghost">← Dashboard</a>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Fulfillment Pipeline</h2>
        <div>${stageBadge(order.stage)}</div>
      </div>
      ${stepper(STAGES, order.stage)}
      <div class="stepper-action">
        ${advanceBtn}
        <p class="stepper-hint">
          ${isLastStage
            ? 'This order has been fully fulfilled.'
            : 'In production, stage advances are triggered by webhooks (Stripe, ShipStation, etc.).'}
        </p>
      </div>
    </div>

    <div class="row-2col">
      <div class="card">
        <div class="card-header"><h2 class="card-title">Order Details</h2></div>
        <div class="detail-list">
          <div class="detail-row">
            <span class="detail-key">Customer</span>
            <span class="detail-val">${escHtml(order.customer_name)}</span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Email</span>
            <span class="detail-val">${escHtml(order.customer_email)}</span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Product</span>
            <span class="detail-val">${escHtml(order.product_name)} <span class="sku-chip">${escHtml(order.product_sku)}</span></span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Quantity</span>
            <span class="detail-val">${order.quantity}</span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Total</span>
            <span class="detail-val"><strong>$${Number(order.total_price).toFixed(2)}</strong></span>
          </div>
          <div class="detail-row">
            <span class="detail-key">Ship To</span>
            <span class="detail-val">${escHtml(order.shipping_address)}</span>
          </div>
          ${trackingSection}
          <div class="detail-row">
            <span class="detail-key">Ordered</span>
            <span class="detail-val">${formatDateTime(order.created_at)}</span>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Have an issue?</h2></div>
        <div style="padding:0 24px 24px">
          <p style="color:#666;margin:0 0 16px">Received wrong item, product damaged, or changed your mind?</p>
          <a href="/returns" class="btn btn-ghost" style="display:inline-block">Open Returns Portal →</a>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Email Activity</h2>
        <span class="card-sub">${emailLogs.length} notification${emailLogs.length !== 1 ? 's' : ''} logged</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Recipient</th>
              <th>Subject</th>
              <th>Logged At</th>
            </tr>
          </thead>
          <tbody>
            ${emailRows || '<tr><td colspan="4" class="empty-row">No emails logged yet</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>`;

  return layout(`Order #${order.id}`, content, '');
}

// ─────────────────────────────────────────
// INVENTORY
// ─────────────────────────────────────────
function inventory(products) {
  const lowOrOut = products.filter(p => p.stock_quantity <= p.low_stock_threshold);

  const alertBanner = lowOrOut.length > 0
    ? `<div class="alert alert-warning">
         ⚠ <strong>${lowOrOut.length} product${lowOrOut.length > 1 ? 's' : ''}</strong> ${lowOrOut.length > 1 ? 'are' : 'is'} low on stock or out of stock. Restock soon to avoid lost sales.
       </div>`
    : '';

  const rows = products.map(p => `
    <tr class="${p.stock_quantity === 0 ? 'row-danger' : p.stock_quantity <= p.low_stock_threshold ? 'row-warning' : ''}">
      <td><strong>${escHtml(p.name)}</strong></td>
      <td><span class="sku-chip">${escHtml(p.sku)}</span></td>
      <td>$${p.price.toFixed(2)}</td>
      <td>
        <span class="stock-qty ${p.stock_quantity === 0 ? 'qty-zero' : p.stock_quantity <= p.low_stock_threshold ? 'qty-low' : ''}">${p.stock_quantity}</span>
      </td>
      <td>${p.low_stock_threshold}</td>
      <td>${statusBadge(p.stock_quantity, p.low_stock_threshold)}</td>
    </tr>`).join('');

  const content = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Inventory</h1>
        <p class="page-sub">${products.length} products · Low-stock items shown first</p>
      </div>
    </div>

    ${alertBanner}

    <div class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>SKU</th>
              <th>Price</th>
              <th>Stock</th>
              <th>Threshold</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    </div>

    <div class="info-card">
      <h3>How inventory works</h3>
      <ul>
        <li>Stock is decremented automatically when an order is placed.</li>
        <li>Stock is restored when a return is marked as <strong>Received</strong>.</li>
        <li>Out-of-stock products are excluded from the New Order form.</li>
        <li><strong>Threshold</strong> is the qty that triggers a Low Stock alert.</li>
      </ul>
    </div>`;

  return layout('Inventory', content, 'inventory');
}

// ─────────────────────────────────────────
// RETURNS
// ─────────────────────────────────────────
function returns(returnsList, error) {
  const errorBanner = error
    ? `<div class="alert alert-danger">${escHtml(error)}</div>`
    : '';

  const pendingReturns  = returnsList.filter(r => r.status === 'pending');
  const resolvedReturns = returnsList.filter(r => r.status === 'received');

  const pendingRows = pendingReturns.map(r => `
    <tr>
      <td>#${r.id}</td>
      <td><a href="/orders/${r.order_id}" class="link-primary">#${r.order_id}</a></td>
      <td>${escHtml(r.customer_name)}</td>
      <td>${escHtml(r.product_name)}</td>
      <td>${escHtml(r.reason).replace(/_/g, ' ')}</td>
      <td>${r.notes ? escHtml(r.notes) : '<span style="color:#aaa">—</span>'}</td>
      <td>${formatDate(r.created_at)}</td>
      <td>
        <form method="POST" action="/returns/${r.id}/receive" style="margin:0">
          <button type="submit" class="btn btn-sm btn-success">Mark Received</button>
        </form>
      </td>
    </tr>`).join('');

  const resolvedRows = resolvedReturns.map(r => `
    <tr style="opacity:0.65">
      <td>#${r.id}</td>
      <td><a href="/orders/${r.order_id}" class="link-primary">#${r.order_id}</a></td>
      <td>${escHtml(r.customer_name)}</td>
      <td>${escHtml(r.product_name)}</td>
      <td>${escHtml(r.reason).replace(/_/g, ' ')}</td>
      <td>${formatDate(r.created_at)}</td>
      <td><span class="badge badge-success">Received</span></td>
    </tr>`).join('');

  const content = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Returns Portal</h1>
        <p class="page-sub">${pendingReturns.length} pending · ${resolvedReturns.length} resolved</p>
      </div>
    </div>

    ${errorBanner}

    <div class="row-2col row-2col--40-60">
      <div class="card">
        <div class="card-header"><h2 class="card-title">Submit a Return</h2></div>
        <form method="POST" action="/returns" class="return-form">
          <div class="form-group">
            <label class="form-label" for="order_id">Order ID</label>
            <input type="number" id="order_id" name="order_id" class="form-control"
              placeholder="e.g. 3" required min="1">
          </div>
          <div class="form-group">
            <label class="form-label" for="reason">Reason</label>
            <select id="reason" name="reason" class="form-control" required>
              <option value="">— Select reason —</option>
              <option value="defective">Defective / Damaged</option>
              <option value="wrong item">Wrong Item Received</option>
              <option value="changed mind">Changed Mind</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="notes">Notes <span style="color:#aaa">(optional)</span></label>
            <textarea id="notes" name="notes" class="form-control" rows="3"
              placeholder="Additional details…"></textarea>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Submit Return →</button>
          </div>
        </form>
      </div>

      <div>
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Pending Returns</h2>
            <span class="badge ${pendingReturns.length > 0 ? 'badge-warning' : 'badge-success'}">${pendingReturns.length}</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Product</th>
                  <th>Reason</th>
                  <th>Notes</th>
                  <th>Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${pendingRows || '<tr><td colspan="8" class="empty-row">No pending returns</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        ${resolvedReturns.length > 0 ? `
        <div class="card" style="margin-top:24px">
          <div class="card-header">
            <h2 class="card-title">Resolved Returns</h2>
            <span class="badge badge-success">${resolvedReturns.length}</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>ID</th><th>Order</th><th>Customer</th><th>Product</th><th>Reason</th><th>Date</th><th>Status</th></tr>
              </thead>
              <tbody>${resolvedRows}</tbody>
            </table>
          </div>
        </div>` : ''}
      </div>
    </div>

    <div class="info-card">
      <h3>Returns workflow</h3>
      <ul>
        <li>Submitting a return logs a <strong>return label email</strong> to the customer.</li>
        <li>Clicking <strong>Mark Received</strong> restores inventory and closes the return.</li>
        <li>In production, the label email would trigger a carrier API call (e.g. EasyPost).</li>
      </ul>
    </div>`;

  return layout('Returns', content, 'returns');
}

// ─────────────────────────────────────────
// 404
// ─────────────────────────────────────────
function error404() {
  const content = `
    <div class="empty-state">
      <div class="empty-icon">404</div>
      <h2>Page not found</h2>
      <p>The order or page you're looking for doesn't exist.</p>
      <a href="/" class="btn btn-primary">← Back to Dashboard</a>
    </div>`;
  return layout('Not Found', content, '');
}

// ─────────────────────────────────────────
// UTILS
// ─────────────────────────────────────────
function escHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
    .replace(/'/g,  '&#39;');
}

module.exports = { dashboard, newOrder, orderDetail, inventory, returns, error404 };
