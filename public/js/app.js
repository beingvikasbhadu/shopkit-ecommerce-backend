// Shared helpers for every page: API calls, session, cart (guest + logged in), header, toasts.
// This is all a plain HTML/CSS/JS site needs to talk to the backend.

export async function api(path, { method = 'GET', body } = {}) {
  const opts = { method, credentials: 'same-origin', headers: {} };
  if (method !== 'GET') {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body ?? {});
  }
  const res = await fetch(`/api${path}`, opts);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

let currency = 'INR';
export const money = (paise, cur = currency) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: cur }).format(paise / 100);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (sel, root = document) => root.querySelector(sel);
export const params = new URLSearchParams(location.search);

let mePromise;
export const getMe = () => (mePromise ||= api('/auth/me').then((d) => d.user).catch(() => null));

let configPromise;
export const getConfig = () =>
  (configPromise ||= api('/config').then((c) => {
    currency = c.currency;
    return c;
  }));

/* ---------- Cart: browser storage for guests, server for logged-in users ---------- */
const GUEST_KEY = 'shopkit_guest_cart';
const guestItems = () => {
  try {
    return JSON.parse(localStorage.getItem(GUEST_KEY)) || [];
  } catch {
    return [];
  }
};
const saveGuest = (items) => localStorage.setItem(GUEST_KEY, JSON.stringify(items));

export async function loadCart() {
  const cart = (await getMe()) ? await api('/cart') : await api('/cart/preview', { method: 'POST', body: { items: guestItems() } });
  setBadge(cart);
  return cart;
}

export async function addToCart(productId, qty = 1) {
  if (await getMe()) {
    const cart = await api('/cart/items', { method: 'POST', body: { productId, qty } });
    setBadge(cart);
    return cart;
  }
  const items = guestItems();
  const found = items.find((i) => i.productId === productId);
  if (found) found.qty = Math.min(found.qty + qty, 20);
  else items.push({ productId, qty });
  saveGuest(items);
  return loadCart();
}

export async function setQty(productId, qty) {
  if (await getMe()) {
    const cart = await api(`/cart/items/${productId}`, { method: 'PUT', body: { qty } });
    setBadge(cart);
    return cart;
  }
  saveGuest(guestItems().map((i) => (i.productId === productId ? { ...i, qty } : i)).filter((i) => i.qty > 0));
  return loadCart();
}

/** After login/signup, move the guest cart into the account. */
export async function mergeGuestCart() {
  const items = guestItems();
  if (items.length) await api('/cart/merge', { method: 'POST', body: { items } }).catch(() => {});
  localStorage.removeItem(GUEST_KEY);
}

function setBadge(cart) {
  const el = $('#cart-count');
  if (!el) return;
  const n = cart.items.reduce((s, i) => s + i.qty, 0);
  el.textContent = n;
  el.hidden = n === 0;
}

/* ---------- Layout ---------- */
export function toast(message, type = '') {
  let el = $('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = message;
  el.className = `toast show ${type}`;
  clearTimeout(el._t);
  el._t = setTimeout(() => (el.className = 'toast'), 2600);
}

export async function renderShell() {
  const [me] = await Promise.all([getMe(), getConfig()]);
  const page = location.pathname.replace(/^\/|\.html$/g, '') || 'index';
  const link = (href, label, key) => `<a href="${href}" class="${page === key ? 'active' : ''}">${label}</a>`;
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<div class="ribbon">Demo store: a backend built for a plain HTML/CSS/JS site. Payments run in test mode, so no real money moves.</div>
     <header class="site-header"><div class="inner">
       <a class="brand" href="/"><span class="brand-mark">S</span>ShopKit</a>
       <nav class="nav" aria-label="Main">
         ${link('/', 'Shop', 'index')}
         ${me?.role === 'admin' ? link('/admin.html', 'Admin', 'admin') : ''}
         ${me ? link('/account.html', 'My account', 'account') : link('/login.html', 'Log in', 'login')}
         ${link('/cart.html', 'Cart <span class="badge" id="cart-count" hidden>0</span>', 'cart')}
       </nav>
     </div></header>`,
  );
  document.body.insertAdjacentHTML('beforeend', `<footer>ShopKit demo · Node.js · Express · SQL · Stripe · PayPal · OAuth</footer>`);
  loadCart().catch(() => {});
  return me;
}

export const tile = (p, extra = '') => `<div class="tile ${extra}" style="background:${esc(p.tint)}" aria-hidden="true">${esc(p.emoji)}</div>`;

export function stockBadge(stock) {
  if (stock === 0) return '<span class="stock out">Out of stock</span>';
  if (stock <= 5) return `<span class="stock low">Only ${stock} left</span>`;
  return '';
}

export function showError(el, err) {
  el.textContent = err.message || String(err);
  el.className = 'alert error';
  el.hidden = false;
}

/** Disables a button while an async action runs. */
export async function busy(button, fn) {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Please wait…';
  try {
    return await fn();
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

/** Simple tabs: buttons with data-tab switch sections with matching data-panel. */
export function setupTabs(onShow = () => {}) {
  const buttons = [...document.querySelectorAll('[data-tab]')];
  const show = (name) => {
    buttons.forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== name));
    onShow(name);
  };
  buttons.forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
  return show;
}

export const statusPill = (s) => `<span class="status ${esc(s)}">${esc(s)}</span>`;
export const date = (sqlDate) => new Date(sqlDate.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
export const providerName = (id) => ({ stripe: 'Stripe', paypal: 'PayPal', demo: 'Test gateway' })[id] || id;
