import { api, renderShell, money, esc, params, busy, $ } from '../app.js';

await renderShell();
const box = $('#gw');
const id = params.get('order');

try {
  const o = await api(`/checkout/demo/${encodeURIComponent(id)}`);
  if (o.status !== 'pending') location.replace(`/order.html?id=${o.id}`);
  box.innerHTML = `
    <p class="muted small" style="margin:18px 0 0">Paying ShopKit for order ${esc(o.number)}</p>
    <div class="amount">${money(o.total, o.currency)}</div>
    <label>Card number</label><input value="4242 4242 4242 4242" readonly>
    <div class="field-row"><div><label>Expiry</label><input value="12 / 34" readonly></div><div><label>CVC</label><input value="123" readonly></div></div>
    <button class="btn block" style="margin-top:18px" id="pay">Pay ${money(o.total, o.currency)}</button>
    <div style="display:flex;gap:10px;margin-top:10px">
      <button class="btn secondary block" id="fail">Simulate a declined card</button>
      <a class="btn ghost block" href="/cart.html?cancelled=1">Cancel</a>
    </div>`;
  const finish = (outcome) => async (e) =>
    busy(e.currentTarget, async () => {
      await api(`/checkout/demo/${o.id}`, { method: 'POST', body: { outcome } });
      location.href = `/order.html?id=${o.id}`;
    });
  $('#pay').addEventListener('click', finish('success'));
  $('#fail').addEventListener('click', finish('fail'));
} catch (err) {
  box.innerHTML = `<div class="alert error">${esc(err.message)}</div>`;
}
