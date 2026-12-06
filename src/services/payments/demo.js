const crypto = require('crypto');
const config = require('../../config');

// A stand-in gateway so reviewers can run the whole checkout without any API keys.
module.exports = {
  id: 'demo',
  label: 'Test gateway (no real money)',
  enabled: () => config.demoPayments,
  async createPayment(order) {
    return { ref: `demo_${crypto.randomBytes(6).toString('hex')}`, redirectUrl: `/demo-pay.html?order=${order.id}` };
  },
};
