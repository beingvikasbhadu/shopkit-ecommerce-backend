class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function email(value) {
  const v = String(value ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(v) || v.length > 254) throw new HttpError(400, 'Enter a valid email address');
  return v;
}

function text(value, label, { min = 1, max = 200, optional = false } = {}) {
  const v = String(value ?? '').trim();
  if (!v && optional) return null;
  if (v.length < min) throw new HttpError(400, `${label} is required${min > 1 ? ` (at least ${min} characters)` : ''}`);
  if (v.length > max) throw new HttpError(400, `${label} is too long (max ${max} characters)`);
  return v;
}

function password(value) {
  const v = String(value ?? '');
  if (v.length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  if (v.length > 128) throw new HttpError(400, 'Password is too long');
  return v;
}

function int(value, label, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${label} must be a whole number between ${min} and ${max}`);
  return n;
}

const orderNumber = (id) => `SK-${1000 + id}`;

module.exports = { HttpError, email, text, password, int, orderNumber };
