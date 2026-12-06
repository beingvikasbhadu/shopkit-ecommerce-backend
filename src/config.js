const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ quiet: true });

const env = process.env;
const port = Number(env.PORT) || 3000;
const isProd = env.NODE_ENV === 'production';

const config = {
  port,
  isProd,
  // Render sets RENDER_EXTERNAL_URL automatically, so BASE_URL is optional there.
  baseUrl: (env.BASE_URL || env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).replace(/\/$/, ''),
  jwtSecret: env.JWT_SECRET,
  dbFile: env.DB_FILE || path.join(__dirname, '..', 'data', 'shop.db'),
  currency: (env.CURRENCY || 'INR').toUpperCase(),

  stripe: { secretKey: env.STRIPE_SECRET_KEY, webhookSecret: env.STRIPE_WEBHOOK_SECRET },
  paypal: {
    clientId: env.PAYPAL_CLIENT_ID,
    clientSecret: env.PAYPAL_CLIENT_SECRET,
    apiBase: env.PAYPAL_MODE === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com',
  },
  google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET },
  facebook: { appId: env.FACEBOOK_APP_ID, appSecret: env.FACEBOOK_APP_SECRET },
  smtp: {
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT) || 587,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.MAIL_FROM || 'ShopKit <no-reply@shopkit.test>',
  },

  admin: { email: env.ADMIN_EMAIL || 'admin@shopkit.test', password: env.ADMIN_PASSWORD || 'Admin@12345' },
  // Fake payment gateway so the full flow works without any keys. Turn off for a real store.
  demoPayments: env.DEMO_PAYMENTS ? env.DEMO_PAYMENTS === 'true' : true,
  // Public demo: anyone can open the admin panel, but nothing can be changed.
  adminReadOnly: env.ADMIN_READ_ONLY === 'true',
};

if (!config.jwtSecret) {
  if (isProd) throw new Error('JWT_SECRET must be set in production');
  config.jwtSecret = crypto.randomBytes(32).toString('hex');
  console.warn('[config] JWT_SECRET not set: using a random one (sessions reset on restart).');
}
if (isProd && !env.ADMIN_PASSWORD && !config.adminReadOnly) {
  throw new Error('Set ADMIN_PASSWORD (or ADMIN_READ_ONLY=true for a public demo) in production');
}

module.exports = config;
