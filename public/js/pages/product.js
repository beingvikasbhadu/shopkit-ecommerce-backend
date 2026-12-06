import { api, renderShell, money, esc, tile, stockBadge, addToCart, toast, params, $ } from '../app.js';

await renderShell();
const box = $('#product');
try {
  const { product: p } = await api(`/products/${encodeURIComponent(params.get('slug') || '')}`);
  document.title = `${p.name} · ShopKit`;
  let qty = 1;
  box.innerHTML = `
    <div class="product-page">
      ${tile(p)}
      <div>
        <h1>${esc(p.name)}</h1>
        <p class="price" style="font-size:24px">${money(p.price)}</p>
        <p>${esc(p.description)}</p>
        <p>${stockBadge(p.stock) || '<span class="muted small">In stock</span>'}</p>
        <div style="display:flex;gap:12px;align-items:center;margin-top:18px">
          <div class="qty"><button data-d="-1" aria-label="Less">−</button><span id="q">1</span><button data-d="1" aria-label="More">+</button></div>
          <button class="btn" id="add" ${p.stock === 0 ? 'disabled' : ''}>Add to cart</button>
        </div>
      </div>
    </div>`;
  $('.qty').addEventListener('click', (e) => {
    const d = Number(e.target.dataset.d || 0);
    qty = Math.max(1, Math.min(qty + d, Math.max(p.stock, 1), 20));
    $('#q').textContent = qty;
  });
  $('#add').addEventListener('click', async () => {
    try {
      await addToCart(p.id, qty);
      toast(`Added ${qty} × ${p.name}`);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
} catch (err) {
  box.innerHTML = `<div class="empty"><div class="big">🔍</div><p>${esc(err.message)}</p><a class="btn" href="/">Back to shop</a></div>`;
}
