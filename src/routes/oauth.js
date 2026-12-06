// Google and Facebook login using the standard OAuth 2.0 "authorization code" flow.
const router = require('express').Router();
const crypto = require('crypto');
const config = require('../config');
const db = require('../db');
const { startSession } = require('../middleware/auth');

const redirectUri = (p) => `${config.baseUrl}/auth/${p}/callback`;

async function json(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error_description || data.error?.message || `HTTP ${res.status}`);
  return data;
}

const PROVIDERS = {
  google: {
    enabled: () => !!(config.google.clientId && config.google.clientSecret),
    authUrl: () =>
      'https://accounts.google.com/o/oauth2/v2/auth?' +
      new URLSearchParams({ client_id: config.google.clientId, redirect_uri: redirectUri('google'), response_type: 'code', scope: 'openid email profile', prompt: 'select_account' }),
    async profile(code) {
      const token = await json('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: config.google.clientId, client_secret: config.google.clientSecret, redirect_uri: redirectUri('google'), grant_type: 'authorization_code' }),
      });
      const info = await json('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${token.access_token}` } });
      if (!info.email || !info.email_verified) throw new Error('Your Google account email is not verified');
      return { id: info.sub, email: info.email.toLowerCase(), name: info.name || info.email.split('@')[0] };
    },
  },
  facebook: {
    enabled: () => !!(config.facebook.appId && config.facebook.appSecret),
    authUrl: () =>
      'https://www.facebook.com/v19.0/dialog/oauth?' +
      new URLSearchParams({ client_id: config.facebook.appId, redirect_uri: redirectUri('facebook'), response_type: 'code', scope: 'email,public_profile' }),
    async profile(code) {
      const token = await json(
        'https://graph.facebook.com/v19.0/oauth/access_token?' +
          new URLSearchParams({ client_id: config.facebook.appId, client_secret: config.facebook.appSecret, redirect_uri: redirectUri('facebook'), code }),
      );
      const me = await json('https://graph.facebook.com/me?' + new URLSearchParams({ fields: 'id,name,email', access_token: token.access_token }));
      if (!me.email) throw new Error('Facebook did not share an email address. Please sign up with email instead.');
      return { id: me.id, email: me.email.toLowerCase(), name: me.name };
    },
  },
};

/** Finds the user by social id, else links the social id to an existing account with the same email, else creates one. */
function upsertSocialUser(provider, p) {
  const col = `${provider}_id`; // only 'google_id' or 'facebook_id', never user input
  let user = db.prepare(`SELECT * FROM users WHERE ${col} = ?`).get(p.id);
  if (user) return user;
  user = db.prepare('SELECT * FROM users WHERE email = ?').get(p.email);
  if (user) {
    db.prepare(`UPDATE users SET ${col} = ? WHERE id = ?`).run(p.id, user.id);
    return user;
  }
  const { lastInsertRowid } = db.prepare(`INSERT INTO users (email, name, ${col}) VALUES (?,?,?)`).run(p.email, p.name, p.id);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(lastInsertRowid);
}

const fail = (res, msg) => res.redirect(`/login.html?error=${encodeURIComponent(msg)}`);

router.get('/:provider', (req, res) => {
  const p = PROVIDERS[req.params.provider];
  if (!p) return fail(res, 'Unknown login provider');
  if (!p.enabled()) return fail(res, `${req.params.provider} login is not configured on this server yet`);
  const state = crypto.randomBytes(16).toString('hex');
  res.cookie('oauth_state', state, { httpOnly: true, sameSite: 'lax', secure: config.isProd, maxAge: 10 * 60 * 1000 });
  const url = new URL(p.authUrl());
  url.searchParams.set('state', state);
  res.redirect(url.toString());
});

router.get('/:provider/callback', async (req, res) => {
  const p = PROVIDERS[req.params.provider];
  const expected = req.cookies.oauth_state;
  res.clearCookie('oauth_state');
  if (!p || !p.enabled()) return fail(res, 'Unknown login provider');
  // `state` protects against login CSRF: the callback must come from the login we started.
  if (!req.query.code || !expected || req.query.state !== expected) return fail(res, 'Login was cancelled or expired. Please try again.');
  try {
    const user = upsertSocialUser(req.params.provider, await p.profile(String(req.query.code)));
    startSession(res, user);
    res.redirect('/account.html?welcome=1');
  } catch (err) {
    console.error(`[oauth:${req.params.provider}]`, err.message);
    fail(res, err.message);
  }
});

module.exports = { router, enabledProviders: () => Object.fromEntries(Object.entries(PROVIDERS).map(([k, p]) => [k, p.enabled()])) };
