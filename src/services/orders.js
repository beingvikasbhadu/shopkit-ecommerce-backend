const db = require('../db');
const config = require('../config');
const { sendMail } = require('./mailer');
const { orderNumber } = require('../util');

const money = (paise, currency = config.currency) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(paise / 100);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function getOrder(id) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!order) return null;
  order.number = orderNumber(order.id);
  order.items = db.prepare('SELECT product_id productId, name, unit_price unitPrice, qty FROM order_items WHERE order_id = ? ORDER BY id').all(id);
  return order;
}

/** Creates a pending order from a priced cart. Stock is only taken when payment succeeds. */
function createOrder({ userId, cart, shipping, provider }) {
  const id = db.transaction(() => {
    const { lastInsertRowid } = db
      .prepare(`INSERT INTO orders (user_id, subtotal, shipping_fee, total, currency, provider, ship_name, ship_phone, ship_address)
                VALUES (?,?,?,?,?,?,?,?,?)`)
      .run(userId, cart.subtotal, cart.shipping, cart.total, cart.currency, provider, shipping.name, shipping.phone, shipping.address);
    const insertItem = db.prepare('INSERT INTO order_items (order_id, product_id, name, unit_price, qty) VALUES (?,?,?,?,?)');
    for (const i of cart.items) insertItem.run(lastInsertRowid, i.productId, i.name, i.price, i.qty);
    return Number(lastInsertRowid);
  })();
  return getOrder(id);
}

/**
 * Marks an order paid exactly once, even if the webhook and the browser redirect both arrive.
 * Takes stock, removes the bought items from the cart and sends the confirmation email.
 */
function markPaid(orderId, paymentRef) {
  const changed = db.transaction(() => {
    const res = db
      .prepare("UPDATE orders SET status = 'paid', payment_ref = ?, paid_at = datetime('now') WHERE id = ? AND status = 'pending'")
      .run(paymentRef, orderId);
    if (res.changes === 0) return false;
    const order = getOrder(orderId);
    for (const i of order.items) {
      db.prepare('UPDATE products SET stock = MAX(stock - ?, 0) WHERE id = ?').run(i.qty, i.productId);
      db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(order.user_id, i.productId);
    }
    return true;
  })();
  if (changed) sendConfirmation(getOrder(orderId)).catch((e) => console.error('[mail]', e));
  return changed;
}

function markFailed(orderId) {
  db.prepare("UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'pending'").run(orderId);
}

async function sendConfirmation(order) {
  const user = db.prepare('SELECT email, name FROM users WHERE id = ?').get(order.user_id);
  const rows = order.items
    .map((i) => `<tr><td style="padding:6px 0">${esc(i.name)} × ${i.qty}</td><td style="text-align:right">${money(i.unitPrice * i.qty, order.currency)}</td></tr>`)
    .join('');
  const html = `
  <div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;color:#1f1b16">
    <h2 style="margin:0 0 4px">Thanks for your order, ${esc(user.name.split(' ')[0])}!</h2>
    <p style="margin:0 0 16px;color:#6b645c">Order <b>${order.number}</b> is confirmed and paid.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px">${rows}
      <tr><td style="padding-top:10px;border-top:1px solid #ddd">Shipping</td><td style="text-align:right;padding-top:10px;border-top:1px solid #ddd">${order.shipping_fee ? money(order.shipping_fee, order.currency) : 'Free'}</td></tr>
      <tr><td><b>Total paid</b></td><td style="text-align:right"><b>${money(order.total, order.currency)}</b></td></tr>
    </table>
    <p style="font-size:14px;margin-top:16px"><b>Shipping to:</b><br>${esc(order.ship_name)}<br>${esc(order.ship_address).replace(/\n/g, '<br>')}</p>
    <p><a href="${config.baseUrl}/order.html?id=${order.id}" style="color:#1f6f5c">View your order</a></p>
  </div>`;
  await sendMail({ userId: order.user_id, to: user.email, subject: `Order ${order.number} confirmed`, html });
}

module.exports = { getOrder, createOrder, markPaid, markFailed, money };
