const config = require('../../config');

let cachedToken = null;

async function accessToken() {
  if (cachedToken && cachedToken.expires > Date.now() + 60_000) return cachedToken.value;
  const res = await fetch(`${config.paypal.apiBase}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${config.paypal.clientId}:${config.paypal.clientSecret}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`PayPal auth failed: ${data.error_description || res.status}`);
  cachedToken = { value: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return cachedToken.value;
}

async function call(path, body, extraHeaders = {}) {
  const res = await fetch(`${config.paypal.apiBase}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

const amount = (paise, currency) => ({ currency_code: currency, value: (paise / 100).toFixed(2) });

module.exports = {
  id: 'paypal',
  label: 'PayPal',
  enabled: () => !!(config.paypal.clientId && config.paypal.clientSecret),

  async createPayment(order) {
    const cur = order.currency;
    const { ok, data } = await call('/v2/checkout/orders', {
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: String(order.id),
          custom_id: String(order.id),
          amount: {
            ...amount(order.total, cur),
            breakdown: { item_total: amount(order.subtotal, cur), shipping: amount(order.shipping_fee, cur) },
          },
          items: order.items.map((i) => ({ name: i.name.slice(0, 127), quantity: String(i.qty), unit_amount: amount(i.unitPrice, cur) })),
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            return_url: `${config.baseUrl}/api/checkout/paypal/return?orderId=${order.id}`,
            cancel_url: `${config.baseUrl}/cart.html?cancelled=1`,
            user_action: 'PAY_NOW',
            shipping_preference: 'NO_SHIPPING',
          },
        },
      },
    });
    if (!ok) throw new Error(`PayPal: ${data.details?.[0]?.description || data.message || 'could not create order'}`);
    const link = data.links.find((l) => l.rel === 'payer-action' || l.rel === 'approve');
    return { ref: data.id, redirectUrl: link.href };
  },

  /** Captures the approved PayPal order. Returns the capture id, or null if not completed. */
  async capture(order) {
    const { data } = await call(`/v2/checkout/orders/${encodeURIComponent(order.provider_ref)}/capture`, {}, { 'PayPal-Request-Id': `capture-${order.id}` });
    const capture = data.purchase_units?.[0]?.payments?.captures?.[0];
    return data.status === 'COMPLETED' && capture ? capture.id : null;
  },
};
