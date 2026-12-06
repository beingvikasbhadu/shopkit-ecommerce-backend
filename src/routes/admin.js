const router = require('express').Router();
const config = require('../config');
const db = require('../db');
const v = require('../util');
const { requireAdmin } = require('../middleware/auth');

router.use(requireAdmin);
router.use((req, _res, next) => {
  if (config.adminReadOnly && req.method !== 'GET') return next(new v.HttpError(403, 'The public demo admin is read-only. Run the project locally to try editing.'));
  next();
});

router.get('/stats', (_req, res) => {
  const paid = "status IN ('paid','shipped','delivered')";
  res.json({
    revenue: db.prepare(`SELECT COALESCE(SUM(total),0) n FROM orders WHERE ${paid}`).get().n,
    paidOrders: db.prepare(`SELECT COUNT(*) n FROM orders WHERE ${paid}`).get().n,
    toShip: db.prepare("SELECT COUNT(*) n FROM orders WHERE status = 'paid'").get().n,
    customers: db.prepare("SELECT COUNT(*) n FROM users WHERE role = 'customer'").get().n,
    lowStock: db.prepare('SELECT COUNT(*) n FROM products WHERE active = 1 AND stock <= 5').get().n,
    currency: config.currency,
    readOnly: config.adminReadOnly,
  });
});

router.get('/orders', (_req, res) => {
  const orders = db
    .prepare(`SELECT o.id, o.status, o.total, o.currency, o.provider, o.created_at, o.ship_name, u.email
              FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC LIMIT 200`)
    .all()
    .map((o) => ({ ...o, number: v.orderNumber(o.id) }));
  res.json({ orders });
});

const STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'failed'];

router.patch('/orders/:id', (req, res) => {
  const status = String(req.body.status);
  if (!STATUSES.includes(status)) throw new v.HttpError(400, 'Unknown status');
  const r = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, v.int(req.params.id, 'Order id', { min: 1 }));
  if (!r.changes) throw new v.HttpError(404, 'Order not found');
  res.json({ ok: true });
});

router.get('/products', (_req, res) => {
  res.json({ products: db.prepare('SELECT * FROM products ORDER BY id').all() });
});

function productFields(b) {
  const name = v.text(b.name, 'Name', { max: 120 });
  return {
    name,
    slug: (v.text(b.slug, 'Slug', { optional: true, max: 120 }) || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    description: v.text(b.description, 'Description', { optional: true, max: 2000 }) || '',
    price: v.int(b.price, 'Price (paise)', { min: 0, max: 100_000_000 }),
    stock: v.int(b.stock, 'Stock', { min: 0, max: 1_000_000 }),
    emoji: v.text(b.emoji, 'Emoji', { optional: true, max: 8 }) || '📦',
    tint: /^#[0-9a-f]{6}$/i.test(b.tint) ? b.tint : '#EEE8DF',
    active: b.active === false || b.active === 0 ? 0 : 1,
  };
}

router.post('/products', (req, res) => {
  const p = productFields(req.body);
  try {
    const { lastInsertRowid } = db
      .prepare('INSERT INTO products (slug, name, description, price, stock, emoji, tint, active) VALUES (@slug,@name,@description,@price,@stock,@emoji,@tint,@active)')
      .run(p);
    res.status(201).json({ product: db.prepare('SELECT * FROM products WHERE id = ?').get(lastInsertRowid) });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) throw new v.HttpError(409, 'A product with this slug already exists');
    throw e;
  }
});

router.put('/products/:id', (req, res) => {
  const id = v.int(req.params.id, 'Product id', { min: 1 });
  const p = productFields(req.body);
  const r = db.prepare('UPDATE products SET slug=@slug, name=@name, description=@description, price=@price, stock=@stock, emoji=@emoji, tint=@tint, active=@active WHERE id=@id').run({ ...p, id });
  if (!r.changes) throw new v.HttpError(404, 'Product not found');
  res.json({ product: db.prepare('SELECT * FROM products WHERE id = ?').get(id) });
});

module.exports = router;
