const router = require('express').Router();
const db = require('../db');
const v = require('../util');
const { requireAuth } = require('../middleware/auth');
const { getOrder } = require('../services/orders');

router.use(requireAuth);

router.get('/', (req, res) => {
  const orders = db
    .prepare(`SELECT o.id, o.status, o.total, o.currency, o.provider, o.created_at,
                     (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) item_count
              FROM orders o WHERE o.user_id = ? ORDER BY o.id DESC`)
    .all(req.user.id)
    .map((o) => ({ ...o, number: v.orderNumber(o.id) }));
  res.json({ orders });
});

router.get('/:id', (req, res) => {
  const order = getOrder(v.int(req.params.id, 'Order id', { min: 1 }));
  if (!order || (order.user_id !== req.user.id && req.user.role !== 'admin')) throw new v.HttpError(404, 'Order not found');
  const { provider_ref, ...safe } = order;
  res.json({ order: safe });
});

module.exports = router;
