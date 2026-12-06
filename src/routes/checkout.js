const router = require('express').Router();
const db = require('../db');
const v = require('../util');
const payments = require('../services/payments');
const { requireAuth } = require('../middleware/auth');
const { getCart } = require('../services/cart');
const { createOrder, getOrder, markPaid, markFailed } = require('../services/orders');

/** Loads an order that belongs to the logged-in user. */
function ownOrder(req, id) {
  const order = getOrder(v.int(id, 'Order id', { min: 1 }));
  if (!order || order.user_id !== req.user.id) throw new v.HttpError(404, 'Order not found');
  return order;
}

router.get('/providers', (_req, res) => res.json({ providers: payments.list() }));

// Step 1: turn the cart into a pending order and send the shopper to the payment page.
router.post('/', requireAuth, async (req, res) => {
  const provider = payments.get(req.body.provider);
  if (!provider || !provider.enabled()) throw new v.HttpError(400, 'Choose an available payment method');
  const shipping = {
    name: v.text(req.body.name, 'Full name', { max: 80 }),
    phone: v.text(req.body.phone, 'Phone', { optional: true, max: 20 }),
    address: v.text(req.body.address, 'Shipping address', { min: 10, max: 300 }),
  };
  const cart = getCart(req.user.id);
  if (!cart.items.length) throw new v.HttpError(400, 'Your cart is empty');
  const problem = cart.items.find((i) => i.warning);
  if (problem) throw new v.HttpError(409, `${problem.name}: ${problem.warning}`);

  // Save the address for next time if the profile doesn't have one yet.
  db.prepare('UPDATE users SET address = COALESCE(address, ?), phone = COALESCE(phone, ?) WHERE id = ?').run(shipping.address, shipping.phone, req.user.id);

  const order = createOrder({ userId: req.user.id, cart, shipping, provider: provider.id });
  try {
    const { ref, redirectUrl } = await provider.createPayment(order, req.user);
    db.prepare('UPDATE orders SET provider_ref = ? WHERE id = ?').run(ref, order.id);
    res.json({ orderId: order.id, redirectUrl });
  } catch (err) {
    markFailed(order.id);
    console.error(`[checkout:${provider.id}]`, err.message);
    throw new v.HttpError(502, 'The payment provider is not responding. You have not been charged. Please try again.');
  }
});

// Stripe: after the redirect back, ask Stripe whether the order is paid (the webhook does the same).
router.post('/stripe/confirm', requireAuth, async (req, res) => {
  const order = ownOrder(req, req.body.orderId);
  if (order.provider === 'stripe' && order.status === 'pending') {
    const paymentId = await payments.get('stripe').confirm(order);
    if (paymentId) markPaid(order.id, paymentId);
  }
  res.json({ status: getOrder(order.id).status });
});

// PayPal: the shopper approved the payment on PayPal and comes back here. We capture the money.
router.get('/paypal/return', requireAuth, async (req, res) => {
  const order = ownOrder(req, req.query.orderId);
  if (order.provider !== 'paypal' || req.query.token !== order.provider_ref) throw new v.HttpError(400, 'Payment does not match this order');
  if (order.status === 'pending') {
    const captureId = await payments.get('paypal').capture(order);
    if (captureId) markPaid(order.id, captureId);
    else markFailed(order.id);
  }
  res.redirect(`/order.html?id=${order.id}`);
});

// Test gateway only.
router.get('/demo/:orderId', requireAuth, (req, res) => {
  if (!payments.get('demo').enabled()) throw new v.HttpError(404, 'Not available');
  const o = ownOrder(req, req.params.orderId);
  res.json({ id: o.id, number: o.number, total: o.total, currency: o.currency, status: o.status, provider: o.provider });
});

router.post('/demo/:orderId', requireAuth, (req, res) => {
  if (!payments.get('demo').enabled()) throw new v.HttpError(404, 'Not available');
  const order = ownOrder(req, req.params.orderId);
  if (order.provider !== 'demo') throw new v.HttpError(400, 'Not a test-gateway order');
  if (req.body.outcome === 'success') markPaid(order.id, `demo_pay_${Date.now()}`);
  else markFailed(order.id);
  res.json({ status: getOrder(order.id).status });
});

module.exports = router;
