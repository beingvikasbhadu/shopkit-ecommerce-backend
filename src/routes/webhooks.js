// Mounted with a raw body parser: signature checks need the exact bytes the provider sent.
const router = require('express').Router();
const express = require('express');
const config = require('../config');
const db = require('../db');
const payments = require('../services/payments');
const { markPaid } = require('../services/orders');

router.post('/stripe', express.raw({ type: 'application/json' }), (req, res) => {
  const stripe = payments.get('stripe');
  if (!stripe.enabled() || !config.stripe.webhookSecret) return res.status(404).end();
  let event;
  try {
    event = stripe.parseWebhook(req.body, req.headers['stripe-signature']);
  } catch (err) {
    return res.status(400).send(`Webhook signature check failed: ${err.message}`);
  }
  if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) {
    const s = event.data.object;
    const orderId = Number(s.metadata?.order_id);
    const order = db.prepare('SELECT provider_ref FROM orders WHERE id = ?').get(orderId);
    if (s.payment_status === 'paid' && order?.provider_ref === s.id) markPaid(orderId, String(s.payment_intent || s.id));
  }
  res.json({ received: true });
});

module.exports = router;
