import { api, renderShell, money, esc, params, setupTabs, statusPill, date, showError, busy, $ } from '../app.js';

const me = await renderShell();
if (!me) location.replace('/login.html?next=/account.html');
else {
  $('#hello').textContent = `Hi, ${me.name.split(' ')[0]}`;
  if (params.get('welcome')) $('#welcome').hidden = false;

  const loaded = {};
  const loaders = { orders: loadOrders, inbox: loadInbox };
  setupTabs((tab) => {
    if (loaders[tab] && !loaded[tab]) loaders[tab]().then(() => (loaded[tab] = true));
  })('orders');

  // Profile
  $('#p-email').value = me.email;
  $('#p-name').value = me.name;
  $('#p-phone').value = me.phone || '';
  $('#p-address').value = me.address || '';
  const linked = Object.entries(me.linked).filter(([, on]) => on).map(([k]) => k);
  $('#linked').textContent = linked.length ? `Linked logins: ${linked.join(', ')}` : '';
  $('#profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    busy(e.target.querySelector('button'), async () => {
      try {
        await api('/account', { method: 'PATCH', body: { name: $('#p-name').value, phone: $('#p-phone').value, address: $('#p-address').value } });
        Object.assign($('#profile-msg'), { className: 'alert ok', textContent: 'Saved.', hidden: false });
      } catch (err) {
        showError($('#profile-msg'), err);
      }
    });
  });

  // Password (social-login users can set one without a current password)
  if (!me.hasPassword) $('#current-wrap').hidden = true;
  $('#pw-form').addEventListener('submit', (e) => {
    e.preventDefault();
    busy(e.target.querySelector('button'), async () => {
      try {
        await api('/account/password', { method: 'POST', body: { currentPassword: $('#current').value, newPassword: $('#new').value } });
        e.target.reset();
        Object.assign($('#pw-msg'), { className: 'alert ok', textContent: 'Password updated.', hidden: false });
      } catch (err) {
        showError($('#pw-msg'), err);
      }
    });
  });

  document.querySelectorAll('form button[disabled]').forEach((b) => (b.disabled = false));

  $('#logout').addEventListener('click', async () => {
    await api('/auth/logout', { method: 'POST' });
    location.href = '/';
  });
}

async function loadOrders() {
  const { orders } = await api('/orders');
  $('#orders').innerHTML = orders.length
    ? `<div class="table-wrap"><table>
        <thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Total</th><th>Status</th></tr></thead>
        <tbody>${orders
          .map(
            (o) => `<tr>
              <td><a href="/order.html?id=${o.id}">${o.number}</a></td>
              <td>${date(o.created_at)}</td>
              <td>${o.item_count}</td>
              <td>${money(o.total, o.currency)}</td>
              <td>${statusPill(o.status)}</td></tr>`,
          )
          .join('')}</tbody></table></div>`
    : `<div class="empty"><div class="big">🧾</div><p>No orders yet.</p><a class="btn" href="/">Start shopping</a></div>`;
}

async function loadInbox() {
  const { emails } = await api('/account/emails');
  $('#emails').innerHTML = emails.length
    ? emails
        .map(
          (m) => `<article class="email"><header><b>${esc(m.subject)}</b><span class="muted">${date(m.created_at)}</span></header><div class="body">${m.html}</div></article>`,
        )
        .join('')
    : '<div class="card empty"><div class="big">📭</div><p>No emails yet. Place an order to get a confirmation.</p></div>';
}
