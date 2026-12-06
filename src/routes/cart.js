const router = require('express').Router();
const db = require('../db');
const v = require('../util');
const { requireAuth } = require('../middleware/auth');
const { getCart, previewCart } = require('../services/cart');

const MAX_QTY = 20;

// Guests keep their cart in the browser; this prices it with real database prices.
router.post('/preview', (req, res) => res.json(previewCart(req.body.items)));

router.use(requireAuth);

function product(id) {
  const p = db.prepare('SELECT id, name, stock, active FROM products WHERE id = ?').get(id);
  if (!p || !p.active) throw new v.HttpError(404, 'Product not found');
  return p;
}

function setQty(userId, productId, qty) {
  const p = product(productId);
  if (qty === 0) return db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(userId, productId);
  if (p.stock === 0) throw new v.HttpError(409, `${p.name} is out of stock`);
  if (qty > p.stock) throw new v.HttpError(409, `Only ${p.stock} of ${p.name} left`);
  db.prepare('INSERT INTO cart_items (user_id, product_id, qty) VALUES (?,?,?) ON CONFLICT (user_id, product_id) DO UPDATE SET qty = excluded.qty').run(userId, productId, qty);
}

const currentQty = (userId, productId) => db.prepare('SELECT qty FROM cart_items WHERE user_id = ? AND product_id = ?').get(userId, productId)?.qty ?? 0;

router.get('/', (req, res) => res.json(getCart(req.user.id)));

// Add to cart (increments).
router.post('/items', (req, res) => {
  const productId = v.int(req.body.productId, 'productId', { min: 1 });
  const add = v.int(req.body.qty ?? 1, 'Quantity', { min: 1, max: MAX_QTY });
  setQty(req.user.id, productId, Math.min(currentQty(req.user.id, productId) + add, MAX_QTY));
  res.json(getCart(req.user.id));
});

// Set an exact quantity (0 removes the item).
router.put('/items/:productId', (req, res) => {
  setQty(req.user.id, v.int(req.params.productId, 'productId', { min: 1 }), v.int(req.body.qty, 'Quantity', { min: 0, max: MAX_QTY }));
  res.json(getCart(req.user.id));
});

router.delete('/items/:productId', (req, res) => {
  db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(req.user.id, Number(req.params.productId));
  res.json(getCart(req.user.id));
});

// After login: move the guest cart from the browser into the account. Quantities are capped by stock.
router.post('/merge', (req, res) => {
  const guest = previewCart(req.body.items).items;
  db.transaction(() => {
    for (const i of guest) {
      const qty = Math.min(currentQty(req.user.id, i.productId) + i.qty, i.stock, MAX_QTY);
      if (qty > 0) setQty(req.user.id, i.productId, qty);
    }
  })();
  res.json(getCart(req.user.id));
});

module.exports = router;
