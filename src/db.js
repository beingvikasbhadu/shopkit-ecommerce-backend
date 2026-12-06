const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const config = require('./config');

fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });
const db = new Database(config.dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  name          TEXT NOT NULL,
  phone         TEXT,
  address       TEXT,
  google_id     TEXT UNIQUE,
  facebook_id   TEXT UNIQUE,
  role          TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price       INTEGER NOT NULL CHECK (price >= 0),      -- smallest currency unit (paise)
  stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  emoji       TEXT NOT NULL DEFAULT '📦',
  tint        TEXT NOT NULL DEFAULT '#EEE8DF',
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cart_items (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty        INTEGER NOT NULL CHECK (qty > 0),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL REFERENCES users(id),
  status        TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','paid','shipped','delivered','cancelled','failed')),
  subtotal      INTEGER NOT NULL,
  shipping_fee  INTEGER NOT NULL,
  total         INTEGER NOT NULL,
  currency      TEXT NOT NULL,
  provider      TEXT NOT NULL,
  provider_ref  TEXT,
  payment_ref   TEXT,
  ship_name     TEXT NOT NULL,
  ship_phone    TEXT,
  ship_address  TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at       TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, id DESC);

CREATE TABLE IF NOT EXISTS order_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  name       TEXT NOT NULL,      -- copied at purchase time, so later edits don't change old orders
  unit_price INTEGER NOT NULL,
  qty        INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS emails (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
  to_addr    TEXT NOT NULL,
  subject    TEXT NOT NULL,
  html       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

const SEED_PRODUCTS = [
  ['handwoven-cotton-tote', 'Handwoven Cotton Tote', 'A sturdy everyday tote, handwoven from undyed cotton. Fits a laptop, groceries and a book.', 89900, 24, '👜', '#EADBC8'],
  ['stoneware-coffee-mug', 'Stoneware Coffee Mug', 'Speckled glaze, 350 ml, microwave and dishwasher safe. Each one is slightly different.', 54900, 40, '☕', '#E3E7DA'],
  ['dot-grid-notebook-a5', 'Dot-Grid Notebook A5', '160 pages of 100 gsm paper that takes fountain pen ink without bleeding. Lay-flat binding.', 39900, 60, '📓', '#DCE4EE'],
  ['brass-desk-lamp', 'Brass Desk Lamp', 'Solid brass arm with a warm 2700K LED. Adjustable head, weighted base.', 249900, 3, '💡', '#F1E3B8'],
  ['indoor-snake-plant', 'Indoor Snake Plant', 'Hard-to-kill air purifier in a 5-inch ceramic pot. Water once every two weeks.', 74900, 18, '🪴', '#D6E8D4'],
  ['merino-wool-beanie', 'Merino Wool Beanie', 'Soft, itch-free merino. Warm without being bulky. One size.', 119900, 0, '🧶', '#EDD6D6'],
  ['bamboo-wireless-charger', 'Bamboo Wireless Charger', '15 W Qi charger in a bamboo shell. Works with all Qi phones and earbuds.', 159900, 30, '🔋', '#E6DFD0'],
  ['leather-card-wallet', 'Leather Card Wallet', 'Vegetable-tanned leather, holds 6 cards and folded notes. Ages beautifully.', 99900, 15, '👛', '#E8D5C4'],
];

function seed() {
  if (db.prepare('SELECT COUNT(*) n FROM products').get().n === 0) {
    const insert = db.prepare('INSERT INTO products (slug, name, description, price, stock, emoji, tint) VALUES (?,?,?,?,?,?,?)');
    db.transaction(() => SEED_PRODUCTS.forEach((p) => insert.run(...p)))();
  }
  const upsertUser = (email, pw, name, role) => {
    if (!db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      db.prepare('INSERT INTO users (email, password_hash, name, role) VALUES (?,?,?,?)').run(email, bcrypt.hashSync(pw, 10), name, role);
    }
  };
  upsertUser(config.admin.email, config.admin.password, 'Store Admin', 'admin');
  upsertUser('demo@shopkit.test', 'Demo@12345', 'Demo Customer', 'customer');
}
seed();

module.exports = db;
