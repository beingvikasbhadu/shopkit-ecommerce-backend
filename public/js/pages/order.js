import { api, renderShell, money, esc, params, statusPill, date, providerName, $ } from '../app.js';

const me = await renderShell();
const box = $('#order');
const id = params.get('id');

if (!me) location.replace(`/login.html?next=${encodeURIComponent(location.pathname + location.search)}`);
else {
  try {
    // Coming back from Stripe: confirm the payment with Stripe in case the webhook hasn't arrived yet.
    if (params.get('check')) await api('/checkout/stripe/confirm', { method: 'POST', body: { orderId: Number(id) } }).catch(() => {});
    render((await api(`/orders/${encodeURIComponent(id)}`)).order);
  } catch (err) {
    box.innerHTML = `<div class="empty"><div class="big">🔍</div><p>${esc(err.message)}</p></div>`;
  }
}

function render(o) {
  const steps = ['paid', 'shipped', 'delivered'];
  const reached = steps.indexOf(o.status);
  const ok = reached >= 0;
  const headline = ok
    ? `<div class="alert ok">✅ Payment received. A confirmation email was sent (see <a href="/account.html">Email inbox</a>).</div>`
    : o.status === 'pending'
      ? '<div class="alert warn">Waiting for payment confirmation…</div>'
      : `<div class="alert error">This order was ${esc(o.status)}. You have not been charged. <a href="/cart.html">Back to cart</a></div>`;

  box.innerHTML = `
    <div class="split">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
          <h1 style="margin:0">Order ${o.number}</h1>${statusPill(o.status)}
        </div>
        <p class="muted small">Placed ${date(o.created_at)} · via ${esc(providerName(o.provider))}</p>
        ${headline}
        ${ok ? `<div class="timeline">${steps.map((s, i) => `<div class="${i <= reached ? 'done' : ''}">${s[0].toUpperCase() + s.slice(1)}</div>`).join('')}</div>` : ''}
        <div style="margin-top:12px">${o.items
          .map((i) => `<div class="sum"><span>${esc(i.name)} × ${i.qty}</span><span>${money(i.unitPrice * i.qty, o.currency)}</span></div>`)
          .join('')}
          <div class="sum"><span>Shipping</span><span>${o.shipping_fee ? money(o.shipping_fee, o.currency) : 'Free'}</span></div>
          <div class="sum total"><span>Total</span><span>${money(o.total, o.currency)}</span></div>
        </div>
      </div>
      <aside class="card">
        <h3>Shipping to</h3>
        <p>${esc(o.ship_name)}<br>${esc(o.ship_address).replace(/\n/g, '<br>')}${o.ship_phone ? `<br>${esc(o.ship_phone)}` : ''}</p>
        <a class="btn secondary block" href="/">Continue shopping</a>
      </aside>
    </div>`;
}
