import { api, renderShell, money, esc, setupTabs, statusPill, date, toast, providerName, $ } from '../app.js';

const me = await renderShell();
if (me?.role !== 'admin') location.replace('/login.html?admin=1&next=/admin.html');
else {
  const stats = await api('/admin/stats');
  $('#ro').hidden = !stats.readOnly;
  const stat = (label, value) => `<div class="stat"><div class="label">${label}</div><div class="value">${value}</div></div>`;
  $('#stats').innerHTML =
    stat('Revenue', money(stats.revenue, stats.currency)) + stat('Paid orders', stats.paidOrders) + stat('To ship', stats.toShip) + stat('Customers', stats.customers) + stat('Low stock items', stats.lowStock);
  setupTabs((t) => (t === 'orders' ? loadOrders() : loadProducts()))('orders');
}

const STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'failed'];

async function loadOrders() {
  const { orders } = await api('/admin/orders');
  $('#orders').innerHTML = orders.length
    ? `<table><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Via</th><th>Status</th><th>Change</th></tr></thead><tbody>
      ${orders
        .map(
          (o) => `<tr>
          <td><a href="/order.html?id=${o.id}">${o.number}</a></td>
          <td>${esc(o.ship_name)}<div class="muted small">${esc(o.email)}</div></td>
          <td>${date(o.created_at)}</td>
          <td>${money(o.total, o.currency)}</td>
          <td>${esc(providerName(o.provider))}</td>
          <td>${statusPill(o.status)}</td>
          <td><select data-order="${o.id}" aria-label="Status for ${o.number}">${STATUSES.map((s) => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
        </tr>`,
        )
        .join('')}</tbody></table>`
    : '<div class="empty"><div class="big">🧾</div><p>No orders yet. Place one as a customer to see it here.</p></div>';
}

$('#orders').addEventListener('change', async (e) => {
  const sel = e.target.closest('[data-order]');
  if (!sel) return;
  try {
    await api(`/admin/orders/${sel.dataset.order}`, { method: 'PATCH', body: { status: sel.value } });
    toast('Order updated');
    loadOrders();
  } catch (err) {
    toast(err.message, 'error');
    loadOrders();
  }
});

async function loadProducts() {
  const { products } = await api('/admin/products');
  $('#products').innerHTML = `<table><thead><tr><th></th><th>Product</th><th>Price (₹)</th><th>Stock</th><th>Live</th><th></th></tr></thead><tbody>
    ${products
      .map(
        (p) => `<tr data-product="${p.id}">
        <td style="font-size:26px">${esc(p.emoji)}</td>
        <td><input name="name" value="${esc(p.name)}" aria-label="Name"></td>
        <td style="width:120px"><input name="price" type="number" min="0" step="1" value="${p.price / 100}" aria-label="Price"></td>
        <td style="width:90px"><input name="stock" type="number" min="0" value="${p.stock}" aria-label="Stock"></td>
        <td><input name="active" type="checkbox" ${p.active ? 'checked' : ''} style="width:auto" aria-label="Live"></td>
        <td><button class="btn sm secondary" data-save>Save</button></td>
      </tr>`,
      )
      .join('')}</tbody></table>`;
  $('#products').dataset.json = JSON.stringify(products);
}

$('#products').addEventListener('click', async (e) => {
  if (!e.target.matches('[data-save]')) return;
  const row = e.target.closest('tr');
  const original = JSON.parse($('#products').dataset.json).find((p) => p.id === Number(row.dataset.product));
  const f = (n) => row.querySelector(`[name="${n}"]`);
  try {
    await api(`/admin/products/${original.id}`, {
      method: 'PUT',
      body: { ...original, name: f('name').value, price: Math.round(Number(f('price').value) * 100), stock: Number(f('stock').value), active: f('active').checked },
    });
    toast('Product saved');
  } catch (err) {
    toast(err.message, 'error');
  }
});
