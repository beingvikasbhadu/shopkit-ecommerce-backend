const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const { HttpError } = require('../util');

const COOKIE = 'sid';
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function startSession(res, user) {
  const token = jwt.sign({ sub: user.id }, config.jwtSecret, { expiresIn: '7d' });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.isProd, maxAge: MAX_AGE, path: '/' });
}

function endSession(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

const findUser = db.prepare('SELECT id, email, name, phone, address, role, password_hash, google_id, facebook_id FROM users WHERE id = ?');

// Reads the session cookie on every request. The role comes from the database, never from the token.
function loadUser(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  if (token) {
    try {
      const { sub } = jwt.verify(token, config.jwtSecret);
      req.user = findUser.get(sub) || null;
    } catch {
      req.user = null;
    }
  }
  next();
}

function requireAuth(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'Please log in first'));
  next();
}

function requireAdmin(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'Please log in first'));
  if (req.user.role !== 'admin') return next(new HttpError(403, 'Admins only'));
  next();
}

const publicUser = (u) =>
  u && {
    id: u.id,
    email: u.email,
    name: u.name,
    phone: u.phone,
    address: u.address,
    role: u.role,
    hasPassword: !!u.password_hash,
    linked: { google: !!u.google_id, facebook: !!u.facebook_id },
  };

module.exports = { startSession, endSession, loadUser, requireAuth, requireAdmin, publicUser };
