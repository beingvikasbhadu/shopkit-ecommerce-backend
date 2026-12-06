import { api, renderShell, getConfig, mergeGuestCart, params, showError, busy, $ } from '../app.js';

// Wire the form first, before any network call, so an early click never falls back to a plain form submit.
const next = (params.get('next') || '').startsWith('/') && !params.get('next').startsWith('//') ? params.get('next') : null;
if (next) $('#signup-link').href = `/signup.html?next=${encodeURIComponent(next)}`;
if (params.get('error')) showError($('#msg'), new Error(params.get('error')));

const DEMO = { customer: ['demo@shopkit.test', 'Demo@12345'], admin: ['admin@shopkit.test', 'Admin@12345'] };
document.querySelectorAll('[data-fill]').forEach((b) =>
  b.addEventListener('click', () => {
    [$('#email').value, $('#password').value] = DEMO[b.dataset.fill];
  }),
);
document.querySelectorAll('[data-fill]').forEach((b) => (b.disabled = false));
if (params.get('admin')) [$('#email').value, $('#password').value] = DEMO.admin;

$('#form').addEventListener('submit', (e) => {
  e.preventDefault();
  busy(e.target.querySelector('button'), async () => {
    try {
      const { user } = await api('/auth/login', { method: 'POST', body: { email: $('#email').value, password: $('#password').value } });
      await mergeGuestCart();
      location.href = next || (user.role === 'admin' ? '/admin.html' : '/account.html');
    } catch (err) {
      showError($('#msg'), err);
    }
  });
});
$('#form button').disabled = false; // enabled only once the handler above is attached

await renderShell();
const config = await getConfig();
document.querySelectorAll('[data-provider]').forEach((a) => {
  if (!config.login[a.dataset.provider]) {
    a.classList.add('disabled');
    a.title = 'Add OAuth keys in .env to enable';
    a.insertAdjacentHTML('beforeend', ' <span class="muted small">(needs keys)</span>');
  }
});
