const db = require('../db');
const config = require('../config');

const FREE_SHIPPING_FROM = 99900; // ₹999
const SHIPPING_FEE = 7900; // ₹79

function priceLines(rows) {
  const items = rows.map((r) => {
    let warning = null;
    if (!r.active) warning = 'No longer available';
    else if (r.stock === 0) warning = 'Out of stock';
    else if (r.qty > r.stock) warning = `Only ${r.stock} left`;
    return {
      productId: r.product_id,
      slug: r.slug,
      name: r.name,
      emoji: r.emoji,
      tint: r.tint,
      price: r.price,
      qty: r.qty,
      stock: r.stock,
      lineTotal: r.price * r.qty,
      warning,
    };
  });
  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE;
  return {
    items,
    subtotal,
    shipping,
    total: subtotal + shipping,
    currency: config.currency,
    freeShippingFrom: FREE_SHIPPING_FROM,
    canCheckout: items.length > 0 && items.every((i) => !i.warning),
  };
}

const cartRows = db.prepare(`
  SELECT c.product_id, c.qty, p.slug, p.name, p.emoji, p.tint, p.price, p.stock, p.active
  FROM cart_items c JOIN products p ON p.id = c.product_id
  WHERE c.user_id = ? ORDER BY p.name`);

/** Cart of a logged-in user. Prices always come from the database, never from the browser. */
const getCart = (userId) => priceLines(cartRows.all(userId));

/** Prices a guest cart kept in the browser (localStorage), using database prices. */
function previewCart(items) {
  const list = Array.isArray(items) ? items.slice(0, 50) : [];
  const product = db.prepare('SELECT id product_id, slug, name, emoji, tint, price, stock, active FROM products WHERE id = ?');
  const rows = [];
  for (const it of list) {
    const qty = Number(it?.qty);
    const p = product.get(Number(it?.productId));
    if (p && Number.isInteger(qty) && qty > 0) rows.push({ ...p, qty: Math.min(qty, 20) });
  }
  return priceLines(rows);
}

module.exports = { getCart, previewCart };
