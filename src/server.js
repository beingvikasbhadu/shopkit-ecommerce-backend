const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config');
const { loadUser } = require('./middleware/auth');
const { HttpError } = require('./util');
const payments = require('./services/payments');
const oauth = require('./routes/oauth');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet({ contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:'], 'form-action': ["'self'"] } } }));
app.use(cookieParser());

// Webhooks need the raw request body, so they are mounted before the JSON parser.
app.use('/api/webhooks', require('./routes/webhooks'));

app.use(express.json({ limit: '100kb' }));
app.use(loadUser);

// CSRF guard: every state-changing API call must be JSON. A form on another site cannot send that.
app.use('/api', (req, _res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !req.is('application/json')) {
    return next(new HttpError(415, 'Send JSON (Content-Type: application/json)'));
  }
  next();
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.get('/api/config', (_req, res) =>
  res.json({ currency: config.currency, login: oauth.enabledProviders(), payments: payments.list(), adminReadOnly: config.adminReadOnly }),
);
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/cart', require('./routes/cart'));
app.use('/api/checkout', require('./routes/checkout'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/account', require('./routes/account'));
app.use('/api/admin', require('./routes/admin'));
app.use('/auth', oauth.router);

app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));
app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  if (err.type === 'entity.parse.failed') err.message = 'Request body is not valid JSON';
  const message = status >= 500 && !(err instanceof HttpError) ? 'Something went wrong on our side' : err.message;
  if (req.originalUrl.startsWith('/api')) return res.status(status).json({ error: message });
  res.status(status).send(message);
});

app.listen(config.port, () => {
  const on = payments.list().filter((p) => p.enabled).map((p) => p.id).join(', ');
  console.log(`ShopKit running at ${config.baseUrl}  (payments: ${on || 'none'})`);
});
