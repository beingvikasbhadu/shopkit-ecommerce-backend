const router = require('express').Router();
const bcrypt = require('bcryptjs');
const config = require('../config');
const db = require('../db');
const v = require('../util');
const { requireAuth, publicUser } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', (req, res) => res.json({ user: publicUser(req.user) }));

router.patch('/', (req, res) => {
  const name = v.text(req.body.name, 'Name', { max: 80 });
  const phone = v.text(req.body.phone, 'Phone', { optional: true, max: 20 });
  const address = v.text(req.body.address, 'Address', { optional: true, max: 300 });
  db.prepare('UPDATE users SET name = ?, phone = ?, address = ? WHERE id = ?').run(name, phone, address, req.user.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
});

// Social-login users have no password yet; they can set one without giving a current password.
router.post('/password', async (req, res) => {
  // On the public demo, keep the shared demo login working for every visitor.
  if (config.adminReadOnly && req.user.email === 'demo@shopkit.test') throw new v.HttpError(403, 'The shared demo account password cannot be changed. Create your own account to try this.');
  const next = v.password(req.body.newPassword);
  if (req.user.password_hash && !(await bcrypt.compare(String(req.body.currentPassword ?? ''), req.user.password_hash))) {
    throw new v.HttpError(400, 'Current password is incorrect');
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await bcrypt.hash(next, 10), req.user.id);
  res.json({ ok: true });
});

// Demo inbox: emails the store has sent to this user (order confirmations).
router.get('/emails', (req, res) => {
  res.json({ emails: db.prepare('SELECT id, subject, html, created_at FROM emails WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(req.user.id) });
});

module.exports = router;
