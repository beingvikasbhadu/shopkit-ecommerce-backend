const router = require('express').Router();
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const v = require('../util');
const { startSession, endSession, publicUser } = require('../middleware/auth');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many attempts. Try again in a few minutes.' } });
// Compared against when the email doesn't exist, so response time doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

router.post('/signup', limiter, async (req, res) => {
  const name = v.text(req.body.name, 'Name', { max: 80 });
  const email = v.email(req.body.email);
  const password = v.password(req.body.password);
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new v.HttpError(409, 'An account with this email already exists. Try logging in.');
  const hash = await bcrypt.hash(password, 10);
  const { lastInsertRowid } = db.prepare('INSERT INTO users (email, password_hash, name) VALUES (?,?,?)').run(email, hash, name);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(lastInsertRowid);
  startSession(res, user);
  res.status(201).json({ user: publicUser(user) });
});

router.post('/login', limiter, async (req, res) => {
  const email = v.email(req.body.email);
  const password = String(req.body.password ?? '');
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const ok = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
  if (!user || !user.password_hash || !ok) throw new v.HttpError(401, 'Incorrect email or password');
  startSession(res, user);
  res.json({ user: publicUser(user) });
});

router.post('/logout', (_req, res) => {
  endSession(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => res.json({ user: publicUser(req.user) }));

module.exports = router;
