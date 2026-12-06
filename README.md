# ShopKit: e-commerce backend for a plain HTML/CSS/JS site

A complete store backend (accounts, social login, cart, Stripe & PayPal checkout, order history, confirmation emails and an admin panel) connected to a storefront written in **plain HTML, CSS and JavaScript**, with no frontend framework.

It shows how a finished static website can get a full e-commerce backend without being rebuilt.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/beingvikasbhadu/shopkit-ecommerce-backend)

## Run it (2 minutes)

```bash
npm install
npm start            # http://localhost:3000
```

No keys are needed: a built-in **test gateway** runs the whole checkout. Add Stripe / PayPal / Google / Facebook keys in `.env` (see `.env.example`) and those options switch on by themselves.

| Demo account | Email | Password |
|---|---|---|
| Customer | `demo@shopkit.test` | `Demo@12345` |
| Admin | `admin@shopkit.test` | `Admin@12345` |

`npm run reset-db` wipes the database back to the seed data.

## Features

**Accounts**
- Email + password sign-up and login (bcrypt hashing, httpOnly cookie sessions, rate-limited)
- Google and Facebook login (OAuth 2.0 with `state` check); a social login links to an existing account with the same email
- Profile, saved shipping address, change password (social users can set one)

**Shopping**
- Product catalogue with stock levels (low-stock and out-of-stock handled everywhere)
- Guest cart in the browser that **merges into the account** on login
- All prices are calculated on the server from the database, so the browser can't change what you pay
- Free shipping above ₹999, otherwise ₹79

**Payments**
- **Stripe Checkout** (hosted page, so card data never touches the server) with **signed webhooks** and a fallback confirm on redirect
- **PayPal Orders v2** (create → approve → capture)
- Orders are marked paid **exactly once**, even if the webhook and the redirect both arrive; stock is taken only after payment
- Built-in test gateway with a "declined card" button to show the failure path

**After purchase**
- Order confirmation email (any SMTP provider); in the demo it also shows up in an on-site inbox
- Order history and a status timeline (paid → shipped → delivered)

**Admin panel**
- Revenue, orders, customers and low-stock stats
- Update order status, edit product price / stock / visibility
- `ADMIN_READ_ONLY=true` for a public demo

## Security

- Passwords hashed with bcrypt; login takes the same time whether or not an email exists
- Session JWT in an `httpOnly`, `SameSite=Lax`, `Secure` (in production) cookie; the role is always re-read from the database
- CSRF guard: every state-changing API call must be JSON
- Helmet security headers with a strict Content-Security-Policy (no inline scripts)
- Rate limits on login and sign-up
- Input validation on every endpoint; SQL uses only prepared statements
- Users can only see their own orders; admin routes check the role
- Webhook signatures verified; PayPal return checked against the stored PayPal order id

## Project layout

```
src/
  server.js            Express app, security middleware, routes
  config.js            Settings from .env
  db.js                SQL schema + seed data (SQLite; same schema works on PostgreSQL/MySQL)
  middleware/auth.js   Sessions, requireAuth, requireAdmin
  routes/              auth, oauth, products, cart, checkout, webhooks, orders, account, admin
  services/            cart pricing, orders, mailer, payments/{stripe,paypal,demo}
public/                The storefront: plain HTML + CSS + ES-module JavaScript
  js/app.js            The small helper layer a static site needs (api(), cart, session)
```

## API

| Method | Path | What it does |
|---|---|---|
| POST | `/api/auth/signup` · `/login` · `/logout` | Email accounts |
| GET | `/api/auth/me` | Current user |
| GET | `/auth/google` · `/auth/facebook` | Social login (redirect flow) |
| GET | `/api/products` · `/api/products/:slug` | Catalogue |
| GET | `/api/cart` | Cart with server-side totals |
| POST | `/api/cart/items` | Add to cart |
| PUT/DELETE | `/api/cart/items/:productId` | Set quantity / remove |
| POST | `/api/cart/preview` · `/api/cart/merge` | Price a guest cart / merge it after login |
| POST | `/api/checkout` | Create order and get the payment redirect |
| POST | `/api/checkout/stripe/confirm` | Confirm a Stripe payment after redirect |
| GET | `/api/checkout/paypal/return` | Capture an approved PayPal payment |
| POST | `/api/webhooks/stripe` | Stripe webhook (signature-checked) |
| GET | `/api/orders` · `/api/orders/:id` | Order history / detail |
| GET/PATCH | `/api/account` | Profile |
| POST | `/api/account/password` | Change password |
| GET | `/api/admin/stats` · `/orders` · `/products` | Admin data |
| PATCH | `/api/admin/orders/:id` | Change order status |
| POST/PUT | `/api/admin/products[/:id]` | Create / edit products |

## Stripe webhook locally

```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
# put the printed whsec_... into STRIPE_WEBHOOK_SECRET
```

## Deploy

**Render (free):** click the button above. `render.yaml` sets everything up as a public demo (read-only admin, test gateway, random `JWT_SECRET`).

Any other Node host (Railway, a VPS): set `NODE_ENV=production`, `BASE_URL`, `JWT_SECRET` and `ADMIN_PASSWORD`. For a real store, set `DEMO_PAYMENTS=false` and point the database at a persistent disk (or switch to PostgreSQL).

> Selling inside India? New Stripe India accounts are invite-only and PayPal no longer handles domestic Indian payments. Razorpay or Cashfree plug into the same `services/payments/` interface.
