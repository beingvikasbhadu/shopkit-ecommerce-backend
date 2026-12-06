import { api, renderShell, money, esc, tile, stockBadge, addToCart, mergeGuestCart, toast, $ } from '../app.js';

$('#demo-login').addEventListener('click', async () => {
  await api('/auth/login', { method: 'POST', body: { email: 'demo@shopkit.test', password: 'Demo@12345' } });
  await mergeGuestCart();
  location.reload();
});
$('#demo-login').disabled = false;

const me = await renderShell();
if (me) $('.hint').hidden = true;

const { products } = await api('/products');
const grid = $('#products');
grid.innerHTML = products
  .map(
    (p) => `
  <article class="product-card">
    <a href="/product.html?slug=${encodeURIComponent(p.slug)}" tabindex="-1">${tile(p)}</a>
    <a class="title" href="/product.html?slug=${encodeURIComponent(p.slug)}">${esc(p.name)}</a>
    <div>${stockBadge(p.stock)}</div>
    <div class="row">
      <span class="price">${money(p.price)}</span>
      <button class="btn sm" data-add="${p.id}" ${p.stock === 0 ? 'disabled' : ''}>Add to cart</button>
    </div>
  </article>`,
  )
  .join('');

grid.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-add]');
  if (!btn) return;
  try {
    await addToCart(Number(btn.dataset.add));
    toast('Added to cart');
  } catch (err) {
    toast(err.message, 'error');
  }
});
