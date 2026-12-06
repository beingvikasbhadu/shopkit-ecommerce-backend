import { api, renderShell, getConfig, mergeGuestCart, params, showError, busy, $ } from '../app.js';

// Wire the form first, before any network call, so an early click never falls back to a plain form submit.
const next = (params.get('next') || '').startsWith('/') && !params.get('next').startsWith('//') ? params.get('next') : null;
if (next) $('#login-link').href = `/login.html?next=${encodeURIComponent(next)}`;

$('#form').addEventListener('submit', (e) => {
  e.preventDefault();
  busy(e.target.querySelector('button'), async () => {
    try {
      await api('/auth/signup', { method: 'POST', body: { name: $('#name').value, email: $('#email').value, password: $('#password').value } });
      await mergeGuestCart();
      location.href = next || '/account.html?welcome=1';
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
    a.insertAdjacentHTML('beforeend', ' <span class="muted small">(needs keys)</span>');
  }
});
