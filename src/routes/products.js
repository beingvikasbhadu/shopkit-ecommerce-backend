const router = require('express').Router();
const db = require('../db');
const { HttpError } = require('../util');

const COLS = 'id, slug, name, description, price, stock, emoji, tint';

router.get('/', (_req, res) => {
  res.json({ products: db.prepare(`SELECT ${COLS} FROM products WHERE active = 1 ORDER BY id`).all() });
});

router.get('/:slug', (req, res) => {
  const product = db.prepare(`SELECT ${COLS} FROM products WHERE slug = ? AND active = 1`).get(req.params.slug);
  if (!product) throw new HttpError(404, 'Product not found');
  res.json({ product });
});

module.exports = router;
