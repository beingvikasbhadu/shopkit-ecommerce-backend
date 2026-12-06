const Stripe = require('stripe');
const config = require('../../config');

let client;
const stripe = () => (client ||= new Stripe(config.stripe.secretKey));

module.exports = {
  id: 'stripe',
  label: 'Card / UPI (Stripe)',
  enabled: () => !!config.stripe.secretKey,

  /** Creates a hosted Stripe Checkout page. Card details never touch our server. */
  async createPayment(order, user) {
    const session = await stripe().checkout.sessions.create({
      mode: 'payment',
      customer_email: user.email,
      client_reference_id: String(order.id),
      metadata: { order_id: String(order.id) },
      line_items: [
        ...order.items.map((i) => ({
          quantity: i.qty,
          price_data: { currency: order.currency.toLowerCase(), unit_amount: i.unitPrice, product_data: { name: i.name } },
        })),
        ...(order.shipping_fee
          ? [{ quantity: 1, price_data: { currency: order.currency.toLowerCase(), unit_amount: order.shipping_fee, product_data: { name: 'Shipping' } } }]
          : []),
      ],
      success_url: `${config.baseUrl}/order.html?id=${order.id}&check=1`,
      cancel_url: `${config.baseUrl}/cart.html?cancelled=1`,
    });
    return { ref: session.id, redirectUrl: session.url };
  },

  /** Asks Stripe directly whether the order's session is paid. Returns the payment id, or null. */
  async confirm(order) {
    const s = await stripe().checkout.sessions.retrieve(order.provider_ref);
    if (s.payment_status === 'paid' && s.metadata?.order_id === String(order.id)) return String(s.payment_intent || s.id);
    return null;
  },

  /** Verifies the webhook signature, so nobody can fake a "payment succeeded" call. */
  parseWebhook(rawBody, signature) {
    return stripe().webhooks.constructEvent(rawBody, signature, config.stripe.webhookSecret);
  },
};
