import { api, renderShell, getConfig, money, esc, tile, loadCart, setQty, toast, params, busy, showError, $ } from '../app.js';

const me = await renderShell();
const config = await getConfig();
if (params.get('cancelled')) $('#notice').innerHTML = '<div class="alert warn">Payment was cancelled. Your cart is still here.</div>';

async function render(cart) {
  const lines = $('#lines');
  const summary = $('#summary');
  if (!cart.items.length) {
    lines.innerHTML = `<div class="empty"><div class="big">🛒</div><p>Your cart is empty.</p><a class="btn" href="/">Browse products</a></div>`;
    summary.hidden = true;
    return;
  }
  summary.hidden = false;
  lines.innerHTML = cart.items
    .map(
      (i) => `
    <div class="line">
      ${tile(i)}
      <div>
        <a class="name" href="/product.html?slug=${encodeURIComponent(i.slug)}">${esc(i.name)}</a>
        <div class="muted small">${money(i.price)} each</div>
        ${i.warning ? `<div class="alert warn small" style="margin:6px 0 0;padding:6px 10px">${esc(i.warning)}</div>` : ''}
        <div class="controls">
          <div class="qty"><button data-id="${i.productId}" data-q="${i.qty - 1}" aria-label="Less">−</button><span>${i.qty}</span><button data-id="${i.productId}" data-q="${i.qty + 1}" aria-label="More">+</button></div>
          <button class="btn ghost sm" data-id="${i.productId}" data-q="0">Remove</button>
        </div>
      </div>
      <strong>${money(i.lineTotal)}</strong>
    </div>`,
    )
    .join('');

  const toFree = cart.freeShippingFrom - cart.subtotal;
  summary.innerHTML = `
    <h2>Summary</h2>
    <div class="sum"><span>Subtotal</span><span>${money(cart.subtotal)}</span></div>
    <div class="sum"><span>Shipping</span><span>${cart.shipping ? money(cart.shipping) : 'Free'}</span></div>
    ${cart.shipping ? `<div class="muted small">Add ${money(toFree)} more for free shipping</div>` : ''}
    <div class="sum total"><span>Total</span><span>${money(cart.total)}</span></div>
    ${me ? checkoutForm(cart) : `<a class="btn block" style="margin-top:16px" href="/login.html?next=/cart.html">Log in to check out</a><p class="small muted">Your cart will be kept.</p>`}`;
  if (me) wireCheckout();
}

function checkoutForm(cart) {
  const options = config.payments
    .map(
      (p, idx) => `
      <label class="pay-option ${p.enabled ? '' : 'disabled'}">
        <input type="radio" name="provider" value="${p.id}" ${p.enabled ? '' : 'disabled'} ${p.enabled && idx === config.payments.findIndex((x) => x.enabled) ? 'checked' : ''}>
        ${esc(p.label)} ${p.enabled ? '' : '<small>add API keys to enable</small>'}
      </label>`,
    )
    .join('');
  return `
    <form id="checkout" method="post" novalidate>
      <h3 style="margin-top:20px">Shipping</h3>
      <div class="alert" id="co-msg" hidden></div>
      <label for="name">Full name</label><input id="name" required value="${esc(me.name)}">
      <label for="phone">Phone</label><input id="phone" inputmode="tel" value="${esc(me.phone || '')}">
      <label for="address">Address</label><textarea id="address" required placeholder="House, street, city, PIN">${esc(me.address || '')}</textarea>
      <h3 style="margin-top:18px">Payment</h3>
      ${options}
      <button class="btn block" style="margin-top:16px" ${cart.canCheckout ? '' : 'disabled'}>Pay ${money(cart.total)}</button>
      ${cart.canCheckout ? '' : '<p class="small muted">Fix the items marked above to continue.</p>'}
    </form>`;
}

function wireCheckout() {
  const form = $('#checkout');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    busy(form.querySelector('button'), async () => {
      try {
        const { redirectUrl } = await api('/checkout', {
          method: 'POST',
          body: { provider: form.provider.value, name: $('#name').value, phone: $('#phone').value, address: $('#address').value },
        });
        location.href = redirectUrl;
      } catch (err) {
        showError($('#co-msg'), err);
      }
    });
  });
}

$('#lines').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-q]');
  if (!btn) return;
  try {
    render(await setQty(Number(btn.dataset.id), Math.max(0, Number(btn.dataset.q))));
  } catch (err) {
    toast(err.message, 'error');
  }
});

render(await loadCart());
