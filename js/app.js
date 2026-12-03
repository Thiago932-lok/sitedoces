'use strict';

/* ============================================================
   NM Doceria — Aplicação da loja (SPA)
   Rotas: #/  #/cardapio  #/carrinho  #/pedido/CODIGO  #/pedidos
   ============================================================ */

/* ====================== Estado ====================== */

const state = {
  config: null,
  products: [],
  cart: loadCart(),
  coupon: loadCoupon(),
  route: '/',
  menuFilter: 'todos',
  menuSearch: '',
  menuSort: 'relevancia',
  checkoutStep: 1,
  deliveryMode: 'entrega',
  payment: 'pix',
  sheet: { pid: null, sizeId: null, flavorId: null, qty: 1, editKey: null },
};

let pollTimer = null;

/* HTML estático da home, vindo do index.html (importante para SEO).
   O app restaura esse conteúdo e preenche apenas os blocos dinâmicos. */
const STATIC_HOME_HTML = document.getElementById('app').innerHTML;
const STATIC_ANCHORS = ['inicio', 'como-encomendar', 'embalagens', 'identidade', 'entrega', 'contato'];

/* ====================== Utilitários ====================== */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const money = (v) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

function itemKey(item) {
  return `${item.pid}|${item.sizeId || ''}|${item.flavorId || ''}`;
}

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem('nm_cart'));
    return Array.isArray(saved) ? saved.filter((i) => i && i.pid && i.qty > 0) : [];
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem('nm_cart', JSON.stringify(state.cart));
}

function loadCoupon() {
  try {
    return JSON.parse(localStorage.getItem('nm_coupon')) || null;
  } catch {
    return null;
  }
}

function saveCoupon() {
  if (state.coupon) localStorage.setItem('nm_coupon', JSON.stringify(state.coupon));
  else localStorage.removeItem('nm_coupon');
}

function productById(pid) {
  return state.products.find((p) => p.id === pid);
}

function selectionOf(product, item) {
  if (!product) return null;
  const size = (product.sizes || []).find((s) => s.id === item.sizeId);
  const flavor = (product.flavors || []).find((f) => f.id === item.flavorId);
  if (!size || !flavor) return null;
  return { size, flavor };
}

function optionLabel(flavor, size) {
  const flavorName = flavor.detail ? `${flavor.name} (${flavor.detail})` : flavor.name;
  return `${flavorName} · ${size.name}`;
}

function cartDetailed() {
  return state.cart
    .map((item) => {
      const product = productById(item.pid);
      const selection = selectionOf(product, item);
      if (!selection) return null;
      const unitPrice = Number(selection.size.price);
      return {
        ...item,
        product,
        selection,
        extrasDetail: [{ name: optionLabel(selection.flavor, selection.size) }],
        unitPrice,
        subtotal: unitPrice * item.qty,
        key: itemKey(item),
      };
    })
    .filter(Boolean);
}

const cartCount = () => state.cart.reduce((s, i) => s + i.qty, 0);
const cartSubtotal = () => cartDetailed().reduce((s, i) => s + i.subtotal, 0);

function discountValue() {
  if (!state.coupon) return 0;
  return Math.min((cartSubtotal() * state.coupon.percent) / 100, cartSubtotal());
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Erro de comunicação com a loja.');
  return data;
}

let toastTimer;
function toast(message, isError = false) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.toggle('toast--error', isError);
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2400);
}

function fmtDateTime(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${mi}`;
}

/* ====================== Ícones ====================== */

const ICONS = {
  search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  truffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="14" r="7"/><path d="M9 7.5c0-2 1.3-3 3-3s3 1 3 3"/></svg>',
  cake: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 21h16"/><path d="M5 21v-7h14v7"/><path d="M8 14v-3a4 4 0 0 1 8 0v3"/><path d="M12 8V5"/><path d="M12 5a1.2 1.2 0 1 0-.01 0"/></svg>',
  cupcake: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 21h10l-1.2-8H8.2L7 21z"/><path d="M6 13a6 6 0 0 1 12 0"/><path d="M12 7V5"/><circle cx="12" cy="4" r="0.5"/></svg>',
  candy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M4 9.5 8 11.5 4 14.5M20 9.5 16 11.5l4 3"/></svg>',
  gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="10" width="16" height="10" rx="1.5"/><path d="M12 10v10"/><path d="M4 14h16"/><path d="M12 10c-2 0-4.5.4-4.5-1.7C7.5 6 10 5.6 12 10Zm0 0c2 0 4.5.4 4.5-1.7C16.5 6 14 5.6 12 10Z"/></svg>',
  pix: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 8v8l8 5 8-5V8l-8-5z"/><path d="M8.5 12.5 11 15l5-6"/></svg>',
  card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20"/><path d="M6 15h4"/></svg>',
  cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="6" width="20" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M5.5 9.5h.01M18.5 14.5h.01"/></svg>',
  store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 9 5 3h14l2 6"/><path d="M3 9v11a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V9"/><path d="M3 9h18"/><path d="M9 21v-6h6v6"/></svg>',
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  box: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>',
  bike: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="17" r="3.2"/><circle cx="18.5" cy="17" r="3.2"/><path d="M8.5 17h6l-2.5-7h-3"/><path d="M11 6.5h3"/><path d="m13 10 3 7"/></svg>',
  home: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/></svg>',
  plus: '+',
  back: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>',
};

const CATEGORY_ICONS = {
  todos: ICONS.grid,
  'bolo-no-pote': ICONS.cupcake,
  'bolo-quadrado': ICONS.cake,
  fatia: ICONS.candy,
};

const CATEGORIES = [
  { id: 'todos', label: 'Todos' },
  { id: 'bolo-no-pote', label: 'Bolo no pote' },
  { id: 'bolo-quadrado', label: 'Bolo quadrado' },
  { id: 'fatia', label: 'Fatia' },
];

const STATUS_LABELS = {
  novo: 'Pedido recebido',
  confirmado: 'Pedido confirmado',
  preparo: 'Em preparo',
  saiu: 'Saiu para entrega',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

const STATUS_FLOW = ['novo', 'confirmado', 'preparo', 'saiu', 'entregue'];

const PAYMENT_META = {
  pix: { label: 'Pix', hint: 'Pagamento instantâneo', icon: ICONS.pix },
  cartao: { label: 'Cartão na entrega', hint: 'Crédito ou débito', icon: ICONS.card },
  dinheiro: { label: 'Dinheiro', hint: 'Pague na entrega/retirada', icon: ICONS.cash },
};

/* ====================== Carrinho: ações ====================== */

function addToCart(pid, selection, qty = 1, editKey = null) {
  const product = productById(pid);
  if (!product || !selectionOf(product, selection)) return;

  const inCartQty = state.cart
    .filter((i) => i.pid === pid)
    .reduce((s, i) => s + i.qty, 0);
  if (inCartQty + qty - (editKey ? cartDetailed().find((i) => i.key === editKey)?.qty || 0 : 0) > product.stock) {
    toast(`Estoque máximo de ${product.name}: ${product.stock} un.`, true);
    return;
  }

  if (editKey) {
    state.cart = state.cart.filter((i) => itemKey(i) !== editKey);
  }

  const next = { pid, sizeId: selection.sizeId, flavorId: selection.flavorId, qty };
  const existing = state.cart.find((i) => itemKey(i) === itemKey(next));
  if (existing) existing.qty += qty;
  else state.cart.push(next);

  saveCart();
  updateCartUI();
  toast(editKey ? 'Item atualizado ♥' : `${product.name} adicionado ♥`);
}

function changeCartQty(key, delta) {
  const item = state.cart.find((i) => itemKey(i) === key);
  if (!item) return;
  const product = productById(item.pid);
  if (delta > 0 && product && item.qty + 1 > product.stock) {
    toast(`Estoque máximo: ${product.stock} un.`, true);
    return;
  }
  item.qty += delta;
  if (item.qty <= 0) state.cart = state.cart.filter((i) => itemKey(i) !== key);
  saveCart();
  updateCartUI();
  if (state.route === '/carrinho') viewCart();
}

function removeFromCart(key) {
  state.cart = state.cart.filter((i) => itemKey(i) !== key);
  saveCart();
  updateCartUI();
  if (state.route === '/carrinho') viewCart();
}

function clearCart() {
  state.cart = [];
  state.coupon = null;
  saveCart();
  saveCoupon();
  updateCartUI();
}

function updateCartUI() {
  const count = cartCount();
  const badge = $('#cart-count');
  badge.textContent = count;
  badge.classList.toggle('is-visible', count > 0);

  const bar = $('#cart-bar');
  $('#cart-bar-count').textContent = `${count} ${count === 1 ? 'item' : 'itens'}`;
  $('#cart-bar-total').textContent = money(cartSubtotal() - discountValue());

  const hiddenRoutes = state.route === '/carrinho' || state.route.startsWith('/pedido');
  bar.classList.toggle('is-visible', count > 0 && !hiddenRoutes);
}

/* ====================== Componentes ====================== */

function priceHTML(p) {
  const from = (p.sizes || []).length > 1;
  return `${from ? '<small>a partir de </small>' : ''}${money(p.price)}`;
}

function scheduleListHTML(schedule) {
  if (!schedule) return '';
  const times = (schedule.times || [])
    .map((slot) => `<li><span>${esc(slot.time)}</span>${slot.order ? `<strong>pedido ${money(slot.order)}</strong>` : ''}</li>`)
    .join('');
  return `<ul class="schedule">${times}</ul>`;
}

function ratingHTML(rating) {
  return `<span class="card__rating">★ ${rating.toFixed(1)}</span>`;
}

function productCardHTML(p, delay = 0) {
  const out = p.stock <= 0;
  const low = !out && p.stock < 6;
  return `
    <article class="card" style="animation-delay:${delay}s" data-action="open-product" data-pid="${p.id}" role="button" tabindex="0">
      <div class="card__img-wrap">
        <img class="card__img" src="${p.img}" alt="${esc(p.name)}" loading="lazy">
        ${p.tag ? `<span class="card__tag">${esc(p.tag)}</span>` : ''}
        ${out ? '<div class="card__stockout">Esgotado</div>' : ''}
      </div>
      <div class="card__body">
        <h3 class="card__name">${esc(p.name)}</h3>
        <div class="card__meta">${ratingHTML(p.rating)}<span>•</span><span>${esc(p.unit)}</span>${low ? `<span>•</span><span>só ${p.stock} un.</span>` : ''}</div>
        <p class="card__desc">${esc(p.description)}</p>
        <div class="card__foot">
          <div class="card__price">${priceHTML(p)}<small>/${esc(p.unit)}</small></div>
          <button class="qadd" data-action="quick-add" data-pid="${p.id}" ${out ? 'disabled' : ''} aria-label="Adicionar ${esc(p.name)}">${ICONS.plus}</button>
        </div>
      </div>
    </article>`;
}

function featuredCardHTML(p) {
  const out = p.stock <= 0;
  return `
    <article class="fcard" data-action="open-product" data-pid="${p.id}" role="button" tabindex="0">
      ${p.tag ? `<span class="fcard__badge">${esc(p.tag)}</span>` : ''}
      <img class="fcard__img" src="${p.img}" alt="${esc(p.name)}" loading="lazy">
      <div class="fcard__body">
        <h3 class="fcard__name">${esc(p.name)}</h3>
        <div class="fcard__meta">${ratingHTML(p.rating)}<span>•</span><span>${esc(p.unit)}</span></div>
        <div class="fcard__row">
          <span class="fcard__price">${priceHTML(p)}</span>
          <button class="qadd" data-action="quick-add" data-pid="${p.id}" ${out ? 'disabled' : ''} aria-label="Adicionar ${esc(p.name)}">${ICONS.plus}</button>
        </div>
      </div>
    </article>`;
}

function catPillsHTML(active) {
  return CATEGORIES.map(
    (c) => `
    <button class="cat-pill ${c.id === active ? 'is-active' : ''}" data-action="cat" data-cat="${c.id}">
      ${CATEGORY_ICONS[c.id]}
      <span>${c.label}</span>
    </button>`
  ).join('');
}

function filteredProducts() {
  let list = [...state.products];
  if (state.menuFilter !== 'todos') list = list.filter((p) => p.category === state.menuFilter);
  const q = state.menuSearch.trim().toLowerCase();
  if (q) list = list.filter((p) => `${p.name} ${p.description}`.toLowerCase().includes(q));
  switch (state.menuSort) {
    case 'menor': list.sort((a, b) => a.price - b.price); break;
    case 'maior': list.sort((a, b) => b.price - a.price); break;
    case 'avaliacao': list.sort((a, b) => b.rating - a.rating); break;
    default: list.sort((a, b) => b.sold - a.sold);
  }
  return list;
}

function gridHTML(list) {
  if (list.length === 0) {
    return `<div class="empty"><strong>Nada por aqui...</strong>Nenhum doce encontrado. Tente outra busca ou categoria.</div>`;
  }
  return `<div class="grid">${list.map((p, i) => productCardHTML(p, i * 0.05)).join('')}</div>`;
}

/* ====================== Views ====================== */

function viewHome() {
  // Restaura o HTML estático (hero + seções) e preenche os blocos dinâmicos
  $('#app').innerHTML = STATIC_HOME_HTML;

  const featured = state.products.slice(0, 6);

  $('#home-cats').innerHTML = catPillsHTML('todos');
  $('#home-featured').innerHTML = featured.length
    ? featured.map(featuredCardHTML).join('')
    : '<div class="empty" style="grid-column:1/-1"><strong>Cardápio carregando...</strong></div>';

  const schedule = state.config.schedule;
  const note = $('#home-order-note');
  if (note && schedule?.headline) note.textContent = schedule.headline;
  const scheduleEl = $('#home-schedule');
  if (scheduleEl && schedule) {
    scheduleEl.outerHTML = scheduleListHTML(schedule).replace('<ul class="schedule"', '<ul class="schedule" id="home-schedule"');
  }
  const pickup = $('#home-pickup');
  if (pickup && schedule?.pickupFrom) pickup.textContent = `A partir das ${schedule.pickupFrom}.`;
  $('#home-bairros').innerHTML = state.config.deliveryAreas
    .map((a) => `<span class="chip">${esc(a.name)} · ${money(a.fee)}</span>`)
    .join('');
}

function viewMenu() {
  $('#app').innerHTML = `
    <div class="container page menu-head">
      <h1 class="page__title">Cardápio</h1>
      <p class="page__sub">Bolo no pote, bolo quadrado e fatia. Escolha o sabor e monte sua encomenda.</p>

      <div class="menu-toolbar">
        <div class="toolbar-search">
          ${ICONS.search}
          <input type="text" id="menu-search" placeholder="Buscar no cardápio..." value="${esc(state.menuSearch)}" data-input="menu-search">
        </div>
        <select class="sort-select" data-input="menu-sort" aria-label="Ordenar por">
          <option value="relevancia" ${state.menuSort === 'relevancia' ? 'selected' : ''}>Mais pedidos</option>
          <option value="menor" ${state.menuSort === 'menor' ? 'selected' : ''}>Menor preço</option>
          <option value="maior" ${state.menuSort === 'maior' ? 'selected' : ''}>Maior preço</option>
          <option value="avaliacao" ${state.menuSort === 'avaliacao' ? 'selected' : ''}>Melhor avaliados</option>
        </select>
      </div>

      <div class="cats" style="padding-top:0">${catPillsHTML(state.menuFilter)}</div>

      <div id="menu-grid" style="margin-top:20px">${gridHTML(filteredProducts())}</div>
    </div>`;
}

function summaryHTML() {
  const subtotal = cartSubtotal();
  const discount = discountValue();
  const c = state.config;

  const freeAbove = Number(c.freeShippingAbove) || 0;
  let feeRow = '';
  let total = subtotal - discount;
  if (state.checkoutStep === 2) {
    if (state.deliveryMode === 'entrega') {
      const district = $('#f-district')?.value || '';
      const area = c.deliveryAreas.find((a) => a.name === district);
      const freeShip = freeAbove > 0 && subtotal >= freeAbove;
      const fee = freeShip ? 0 : area ? area.fee : null;
      feeRow = `
        <div class="summary__row"><span>Taxa de entrega</span><span>${fee === null ? 'Selecione a região' : fee === 0 ? '<strong style="color:var(--green)">Grátis</strong>' : money(fee)}</span></div>`;
      if (fee !== null) total += fee;
    } else {
      feeRow = `<div class="summary__row"><span>Retirada</span><span style="color:var(--green)"><strong>Grátis</strong></span></div>`;
    }
  }

  const missing = freeAbove - subtotal;
  const shippingBar =
    freeAbove > 0 && state.deliveryMode === 'entrega' && missing > 0
      ? `<div class="shipping-progress">
           <p>Faltam <strong>${money(missing)}</strong> para ganhar entrega grátis</p>
           <div class="bar"><span style="width:${Math.min(100, (subtotal / freeAbove) * 100)}%"></span></div>
         </div>`
      : freeAbove > 0 && state.deliveryMode === 'entrega' && subtotal > 0
      ? `<div class="shipping-progress"><p style="color:var(--green);font-weight:500">Você ganhou entrega grátis!</p></div>`
      : '';

  return `
    ${shippingBar}
    <div class="summary__row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
    ${state.coupon ? `<div class="summary__row summary__row--discount"><span>Cupom ${esc(state.coupon.code)} (−${state.coupon.percent}%)</span><span>−${money(discount)}</span></div>` : ''}
    ${feeRow}
    <div class="summary__row summary__row--total"><span>Total</span><strong>${money(total)}</strong></div>`;
}

function cartItemHTML(item) {
  const extrasLabel = item.extrasDetail.length
    ? `<div class="cart-item__extras">${item.extrasDetail.map((e) => esc(e.name)).join(', ')}</div>`
    : '';
  return `
    <div class="cart-item">
      <img class="cart-item__img" src="${item.product.img}" alt="${esc(item.product.name)}" data-action="cart-edit" data-key="${item.key}">
      <div>
        <div class="cart-item__name">${esc(item.product.name)}</div>
        ${extrasLabel}
        <div class="cart-item__price">${money(item.unitPrice)}</div>
        <div style="margin-top:8px">
          <button class="link-remove" data-action="cart-remove" data-key="${item.key}">remover</button>
        </div>
      </div>
      <div class="cart-item__side">
        <div class="stepper">
          <button data-action="cart-dec" data-key="${item.key}" aria-label="Diminuir">−</button>
          <span>${item.qty}</span>
          <button data-action="cart-inc" data-key="${item.key}" aria-label="Aumentar">+</button>
        </div>
        <strong style="font-size:0.9rem">${money(item.subtotal)}</strong>
      </div>
    </div>`;
}

function viewCart() {
  const items = cartDetailed();
  const app = $('#app');

  if (items.length === 0) {
    app.innerHTML = `
      <div class="container page">
        <div class="empty" style="padding-top:90px">
          <strong>Sua sacola está vazia</strong>
          Que tal começar escolhendo um docinho?
          <div style="margin-top:22px"><a class="btn btn--primary" href="#/cardapio">Ver cardápio</a></div>
        </div>
      </div>`;
    return;
  }

  const step = state.checkoutStep;
  const c = state.config;

  const stepsHTML = `
    <div class="steps">
      <span class="steps__item ${step === 1 ? 'is-active' : 'is-done'}"><span class="steps__dot">${step === 1 ? '1' : '✓'}</span> Sacola</span>
      <span class="steps__sep"></span>
      <span class="steps__item ${step === 2 ? 'is-active' : step > 2 ? 'is-done' : ''}"><span class="steps__dot">2</span> Entrega e pagamento</span>
    </div>`;

  if (step === 1) {
    app.innerHTML = `
      <div class="container page">
        <h1 class="page__title">Sua sacola</h1>
        <p class="page__sub">Revise seus itens ou adicione mais docinhos.</p>
        ${stepsHTML}
        <div class="cart-layout">
          <div class="panel">
            ${items.map(cartItemHTML).join('')}
            <button class="add-more" data-action="goto" data-href="#/cardapio">${ICONS.plus} Adicionar mais itens</button>
          </div>
          <div class="panel">
            <h2 class="panel__title">Resumo</h2>
            <div class="coupon">
              <input type="text" id="coupon-input" placeholder="Cupom de desconto" value="${state.coupon ? esc(state.coupon.code) : ''}">
              <button data-action="coupon-apply">${state.coupon ? 'Remover' : 'Aplicar'}</button>
            </div>
            <div id="summary-box">${summaryHTML()}</div>
            <button class="btn btn--primary btn--full" style="margin-top:18px" data-action="to-step2">Continuar</button>
          </div>
        </div>
      </div>`;
    return;
  }

  // Etapa 2 — entrega e pagamento
  const savedPhone = localStorage.getItem('nm_phone') || '';
  app.innerHTML = `
    <div class="container page">
      <h1 class="page__title">Entrega e pagamento</h1>
      <p class="page__sub">Quase lá! A taxa muda conforme a região. Retirada a partir das ${esc(c.schedule?.pickupFrom || '12:00')}.</p>
      ${stepsHTML}
      <div class="cart-layout">
        <div>
          <div class="panel" style="margin-bottom:20px">
            <h2 class="panel__title">Seus dados</h2>
            <div class="field-row">
              <div class="field">
                <label for="f-name">Nome completo</label>
                <input type="text" id="f-name" placeholder="Seu nome" autocomplete="name">
                <div class="field__error" id="err-name"></div>
              </div>
              <div class="field">
                <label for="f-phone">Celular com DDD</label>
                <input type="tel" id="f-phone" placeholder="(00) 00000-0000" value="${esc(savedPhone)}" inputmode="tel" autocomplete="tel">
                <div class="field__error" id="err-phone"></div>
              </div>
            </div>
            <div class="field">
              <label for="f-notes">Observações (opcional)</label>
              <textarea id="f-notes" placeholder="Alguma observação para o seu pedido?"></textarea>
            </div>
          </div>

          <div class="panel" style="margin-bottom:20px">
            <h2 class="panel__title">Como você quer receber?</h2>
            <p class="delivery-card__text"><strong>Para encomenda.</strong> ${esc(c.schedule?.headline || '')}</p>
            ${scheduleListHTML(c.schedule)}
            <div class="segmented">
              <button class="${state.deliveryMode === 'entrega' ? 'is-active' : ''}" data-action="segment" data-value="entrega">Entrega</button>
              <button class="${state.deliveryMode === 'retirada' ? 'is-active' : ''}" data-action="segment" data-value="retirada">Retirada</button>
            </div>

            <div id="block-entrega" ${state.deliveryMode === 'entrega' ? '' : 'hidden'}>
              <div class="field-row--31 field-row">
                <div class="field">
                  <label for="f-street">Rua / Avenida</label>
                  <input type="text" id="f-street" placeholder="Nome da rua" autocomplete="street-address">
                  <div class="field__error" id="err-street"></div>
                </div>
                <div class="field">
                  <label for="f-number">Número</label>
                  <input type="text" id="f-number" placeholder="123">
                  <div class="field__error" id="err-number"></div>
                </div>
              </div>
              <div class="field-row">
                <div class="field">
                  <label for="f-complement">Complemento (opcional)</label>
                  <input type="text" id="f-complement" placeholder="Apto, bloco...">
                </div>
                <div class="field">
                  <label for="f-district">Região</label>
                  <select id="f-district" data-input="district">
                    <option value="">Selecione a região</option>
                    ${c.deliveryAreas.map((a) => `<option value="${esc(a.name)}">${esc(a.name)} — ${money(a.fee)}</option>`).join('')}
                  </select>
                  <div class="field__error" id="err-district"></div>
                </div>
              </div>
              <div class="field">
                <label for="f-reference">Ponto de referência (opcional)</label>
                <input type="text" id="f-reference" placeholder="Ex.: perto da padaria">
              </div>
            </div>

            <div id="block-retirada" ${state.deliveryMode === 'retirada' ? '' : 'hidden'}>
              <p style="font-size:0.9rem;color:var(--muted)">
                <strong style="color:var(--ink)">${esc(c.storeName)}</strong><br>
                ${esc(c.address)}<br>
                Retirada a partir das ${esc(c.schedule?.pickupFrom || '12:00')}.
              </p>
            </div>
          </div>

          <div class="panel">
            <h2 class="panel__title">Pagamento</h2>
            <div class="pay-options">
              ${c.payments.map((pay) => {
                const meta = PAYMENT_META[pay];
                return `
                  <button class="pay-card ${state.payment === pay ? 'is-active' : ''}" data-action="pay" data-value="${pay}">
                    ${meta.icon}
                    <span style="flex:1;text-align:left">
                      <span class="pay-card__name">${meta.label}</span><br>
                      <span class="pay-card__hint">${meta.hint}</span>
                    </span>
                  </button>`;
              }).join('')}
            </div>
            <div class="field" id="field-change" ${state.payment === 'dinheiro' ? '' : 'hidden'}>
              <label for="f-change">Troco para quanto? (opcional)</label>
              <input type="text" id="f-change" placeholder="Ex.: R$ 100,00">
            </div>
          </div>
        </div>

        <div class="panel" style="position:sticky;top:calc(var(--header-h) + 16px)">
          <h2 class="panel__title">Resumo do pedido</h2>
          <div id="summary-box">${summaryHTML()}</div>
          <button class="btn btn--primary btn--full" style="margin-top:18px" id="place-order-btn" data-action="place-order">
            Fazer pedido • ${money(cartSubtotal() - discountValue())}
          </button>
          <button class="btn btn--ghost btn--full" style="margin-top:10px" data-action="back-step1">Voltar para a sacola</button>
        </div>
      </div>
    </div>`;
}

async function placeOrder() {
  const get = (id) => $(id)?.value.trim() || '';
  const setErr = (id, msg) => { const el = $(id); if (el) el.textContent = msg; };
  ['#err-name', '#err-phone', '#err-street', '#err-number', '#err-district'].forEach((s) => setErr(s, ''));

  const name = get('#f-name');
  const phoneDigits = get('#f-phone').replace(/\D/g, '');
  const payload = {
    customer: { name, phone: phoneDigits },
    delivery: {
      mode: state.deliveryMode,
      street: get('#f-street'),
      number: get('#f-number'),
      complement: get('#f-complement'),
      district: get('#f-district'),
      reference: get('#f-reference'),
    },
    payment: { method: state.payment, changeFor: get('#f-change') },
    notes: get('#f-notes'),
    coupon: state.coupon?.code || '',
    items: cartDetailed().map((i) => ({ productId: i.pid, qty: i.qty, sizeId: i.sizeId, flavorId: i.flavorId })),
  };

  let valid = true;
  if (!name) { setErr('#err-name', 'Informe seu nome.'); valid = false; }
  if (phoneDigits.length < 10) { setErr('#err-phone', 'Informe um celular válido com DDD.'); valid = false; }
  if (state.deliveryMode === 'entrega') {
    if (!payload.delivery.street) { setErr('#err-street', 'Informe a rua.'); valid = false; }
    if (!payload.delivery.number) { setErr('#err-number', 'Informe o número.'); valid = false; }
    if (!payload.delivery.district) { setErr('#err-district', 'Selecione a região.'); valid = false; }
  }
  if (!valid) {
    toast('Confira os campos destacados.', true);
    return;
  }

  const btn = $('#place-order-btn');
  btn.disabled = true;
  btn.textContent = 'Enviando pedido...';

  try {
    const { order } = await api('/api/orders', { method: 'POST', body: JSON.stringify(payload) });
    localStorage.setItem('nm_phone', phoneDigits);
    clearCart();
    state.checkoutStep = 1;
    toast('Pedido enviado com sucesso!');
    location.hash = `#/pedido/${order.code}`;
  } catch (err) {
    toast(err.message, true);
    btn.disabled = false;
    btn.textContent = 'Fazer pedido';
    if (err.message.includes('Estoque')) refreshProducts(true);
  }
}

/* ====================== Rastreio ====================== */

function timelineHTML(order) {
  if (order.status === 'cancelado') {
    return `<div class="timeline"><div style="text-align:center;color:var(--red);font-weight:500">Este pedido foi cancelado. Fale conosco pelo WhatsApp para mais informações.</div></div>`;
  }
  const events = {};
  order.events.forEach((e) => { if (!events[e.status]) events[e.status] = e.at; });
  const currentIdx = STATUS_FLOW.indexOf(order.status);
  const icons = { novo: ICONS.check, confirmado: ICONS.check, preparo: ICONS.box, saiu: ICONS.bike, entregue: ICONS.home };

  return `
    <div class="timeline">
      ${STATUS_FLOW.map((status, idx) => {
        const done = idx < currentIdx || order.status === 'entregue';
        const current = idx === currentIdx && order.status !== 'entregue';
        const cls = done ? 'is-done' : current ? 'is-current' : 'is-pending';
        return `
          <div class="tl-item ${cls}">
            <div class="tl-dot">${done || current ? icons[status] : ''}</div>
            <div class="tl-title">${STATUS_LABELS[status]}</div>
            <div class="tl-time">${events[status] ? fmtDateTime(events[status]) : ''}</div>
          </div>`;
      }).join('')}
    </div>`;
}

async function viewOrder(code) {
  const app = $('#app');
  app.innerHTML = `<div class="container page"><div class="empty"><strong>Carregando pedido...</strong></div></div>`;

  let order;
  try {
    ({ order } = await api(`/api/orders/${encodeURIComponent(code)}`));
  } catch (err) {
    app.innerHTML = `<div class="container page"><div class="empty"><strong>Pedido não encontrado</strong>Verifique o código e tente novamente.<div style="margin-top:20px"><a class="btn btn--primary" href="#/pedidos">Meus pedidos</a></div></div></div>`;
    return;
  }

  const itemsRows = order.items
    .map((i) => {
      const extras = (i.extras || []).map((e) => esc(e.name)).join(', ');
      return `<div class="summary__row"><span>${i.qty}x ${esc(i.name)}${extras ? ` <small style="color:var(--muted)">(${extras})</small>` : ''}</span><span>${money(i.unit_price * i.qty)}</span></div>`;
    })
    .join('');

  const addressText =
    order.delivery_mode === 'entrega'
      ? `${esc(order.street)}, ${esc(order.number)}${order.complement ? ` — ${esc(order.complement)}` : ''} · ${esc(order.district)}`
      : `Retirada no local — ${esc(state.config.address)}`;

  const payLabel = PAYMENT_META[order.payment]?.label || order.payment;

  app.innerHTML = `
    <div class="container page">
      <div class="confirm">
        <div class="confirm__check">
          <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
        </div>
        <h1 class="page__title">Pedido confirmado!</h1>
        <div class="confirm__code">${esc(order.code)}</div>
        <p class="confirm__text">Acompanhe o status do seu pedido em tempo real aqui nesta página.</p>
      </div>

      <div id="timeline-box">${timelineHTML(order)}</div>

      <div class="panel order-card">
        <h2 class="panel__title">Detalhes do pedido</h2>
        ${itemsRows}
        <div class="summary__row"><span>Subtotal</span><span>${money(order.subtotal)}</span></div>
        ${order.discount > 0 ? `<div class="summary__row summary__row--discount"><span>Cupom ${esc(order.coupon || '')}</span><span>−${money(order.discount)}</span></div>` : ''}
        <div class="summary__row"><span>${order.delivery_mode === 'entrega' ? 'Entrega' : 'Retirada'}</span><span>${order.delivery_fee === 0 ? 'Grátis' : money(order.delivery_fee)}</span></div>
        <div class="summary__row summary__row--total"><span>Total</span><strong>${money(order.total)}</strong></div>
        <div style="margin-top:14px;font-size:0.86rem;color:var(--muted)">
          <p><strong style="color:var(--ink)">${order.delivery_mode === 'entrega' ? 'Entrega em:' : 'Retirada em:'}</strong> ${addressText}</p>
          <p style="margin-top:4px"><strong style="color:var(--ink)">Pagamento:</strong> ${payLabel}${order.payment === 'dinheiro' && order.change_for ? ` (troco para ${esc(order.change_for)})` : ''}</p>
          ${order.notes ? `<p style="margin-top:4px"><strong style="color:var(--ink)">Observações:</strong> ${esc(order.notes)}</p>` : ''}
        </div>
      </div>

      <div class="confirm__actions">
        <a class="btn btn--primary" target="_blank" rel="noopener"
           href="https://wa.me/${state.config.whatsapp}?text=${encodeURIComponent(`Olá! Fiz o pedido ${order.code} no site e gostaria de falar sobre ele.`)}">
          Falar no WhatsApp
        </a>
        <a class="btn btn--ghost" href="#/cardapio">Fazer novo pedido</a>
      </div>
    </div>`;

  stopPolling();
  pollTimer = setInterval(async () => {
    try {
      const data = await api(`/api/orders/${encodeURIComponent(code)}`);
      const box = $('#timeline-box');
      if (box && data.order.status !== order.status) {
        order.status = data.order.status;
        order.events = data.order.events;
        box.innerHTML = timelineHTML(order);
        if (data.order.status === 'entregue') toast('Pedido entregue. Bom apetite!');
      }
    } catch { /* ignora erros de rede no polling */ }
  }, 10000);
}

function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

/* ====================== Meus pedidos ====================== */

function viewOrders(orders = null, phone = '') {
  const savedPhone = phone || localStorage.getItem('nm_phone') || '';
  $('#app').innerHTML = `
    <div class="container page">
      <h1 class="page__title" style="text-align:center">Acompanhar pedido</h1>
      <p class="page__sub" style="text-align:center">Informe o celular usado na compra para ver os status dos seus pedidos.</p>
      <div class="lookup">
        <input type="tel" id="lookup-phone" placeholder="(00) 00000-0000" value="${esc(savedPhone)}" inputmode="tel">
        <button class="btn btn--primary" data-action="orders-lookup">Buscar</button>
      </div>
      <div id="orders-result" style="max-width:560px;margin:0 auto">
        ${orders ? ordersResultHTML(orders) : ''}
      </div>
    </div>`;
}

function ordersResultHTML(orders) {
  if (orders.length === 0) {
    return `<div class="empty"><strong>Nenhum pedido encontrado</strong>Com esse celular ainda não há pedidos.</div>`;
  }
  return orders
    .map(
      (o) => `
      <button class="order-row" data-action="order-row" data-code="${esc(o.code)}">
        <span>
          <span class="order-row__code">${esc(o.code)}</span>
          <div class="order-row__meta">${fmtDateTime(o.created_at)} · ${o.itemCount} ${o.itemCount === 1 ? 'item' : 'itens'}</div>
        </span>
        <span class="order-row__total">${money(o.total)}</span>
        <span class="status-chip status-chip--${o.status}">${STATUS_LABELS[o.status]}</span>
      </button>`
    )
    .join('');
}

async function lookupOrders() {
  const input = $('#lookup-phone');
  const phone = input.value.replace(/\D/g, '');
  if (phone.length < 10) {
    toast('Informe o celular com DDD.', true);
    return;
  }
  try {
    const data = await api(`/api/orders/lookup?phone=${phone}`);
    localStorage.setItem('nm_phone', phone);
    $('#orders-result').innerHTML = ordersResultHTML(data.orders);
  } catch (err) {
    toast(err.message, true);
  }
}

/* ====================== Folha de produto ====================== */

function choiceGroupHTML(title, name, options, selected, inputName) {
  return `
    <h3 class="sheet__subtitle">${title}</h3>
    <div class="extras">
      ${options.map((option) => `
        <label class="extra ${option.id === selected ? 'is-active' : ''}">
          <input type="radio" name="${name}" data-input="${inputName}" value="${esc(option.id)}" ${option.id === selected ? 'checked' : ''}>
          <span class="extra__name">${esc(option.name)}${option.detail ? `<span class="choice-detail">${esc(option.detail)}</span>` : ''}</span>
          ${option.price != null && options.length > 1 ? `<span class="extra__price">${money(option.price)}</span>` : ''}
        </label>`).join('')}
    </div>`;
}

function openSheet(pid, editKey = null) {
  const p = productById(pid);
  if (!p) return;

  let sizeId = (p.sizes || [])[0]?.id || null;
  let flavorId = null;
  let qty = 1;
  if (editKey) {
    const item = cartDetailed().find((i) => i.key === editKey);
    if (item) {
      sizeId = item.sizeId;
      flavorId = item.flavorId;
      qty = item.qty;
    }
  }

  state.sheet = { pid, sizeId, flavorId, qty, editKey };
  const currentSize = (p.sizes || []).find((s) => s.id === sizeId);

  const sheet = $('#sheet');
  sheet.innerHTML = `
    <button class="sheet__close" data-action="sheet-close" aria-label="Fechar">×</button>
    <div class="sheet__img-wrap">
      <img class="sheet__img" src="${p.img}" alt="${esc(p.name)}">
    </div>
    <div class="sheet__body">
      <div class="sheet__head">
        <div>
          ${p.tag ? `<p class="sheet__line">${esc(p.tag)}</p>` : ''}
          <h2 class="sheet__name" id="sheet-title">${esc(p.name)}</h2>
        </div>
        <div class="sheet__price" id="sheet-unit">${money(currentSize ? currentSize.price : p.price)}</div>
      </div>
      <div class="sheet__meta"><span>${esc(p.unit)}</span><span>•</span><span>${p.stock > 0 ? `${p.stock} disponíveis` : 'Esgotado'}</span></div>
      <p class="sheet__desc">${esc(p.description)}</p>

      ${(p.sizes || []).length > 1 ? choiceGroupHTML('Tamanho', 'sheet-size', p.sizes, sizeId, 'sheet-size') : ''}
      ${choiceGroupHTML('Sabor', 'sheet-flavor', p.flavors || [], flavorId, 'sheet-flavor')}
    </div>
    <div class="sheet__foot">
      <div class="stepper">
        <button data-action="sheet-minus" aria-label="Diminuir quantidade">−</button>
        <span id="sheet-qty">${qty}</span>
        <button data-action="sheet-plus" aria-label="Aumentar quantidade">+</button>
      </div>
      <button class="sheet__add" data-action="sheet-add" ${p.stock <= 0 ? 'disabled' : ''}>
        <span>${editKey ? 'Atualizar item' : 'Adicionar'}</span>
        <span id="sheet-total">${money(sheetUnitPrice() * qty)}</span>
      </button>
    </div>`;

  $('#sheet-overlay').classList.add('is-open');
  sheet.classList.add('is-open');
  document.body.style.overflow = 'hidden';

  // Move o foco para dentro do dialog (acessibilidade)
  requestAnimationFrame(() => {
    const closeBtn = sheet.querySelector('.sheet__close');
    if (closeBtn) closeBtn.focus();
  });
}

/* Foco preso dentro do dialog enquanto ele está aberto */
function trapSheetFocus(e) {
  if (e.key !== 'Tab' || !state.sheet.pid) return;
  const sheet = $('#sheet');
  const focusables = $$('button:not([disabled]), input, select, textarea, a[href]', sheet)
    .filter((el) => el.offsetParent !== null);
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    last.focus();
    e.preventDefault();
  } else if (!e.shiftKey && document.activeElement === last) {
    first.focus();
    e.preventDefault();
  }
}

function sheetUnitPrice() {
  const p = productById(state.sheet.pid);
  if (!p) return 0;
  const size = (p.sizes || []).find((s) => s.id === state.sheet.sizeId);
  return size ? Number(size.price) : p.price;
}

function updateSheetFooter() {
  const qtyEl = $('#sheet-qty');
  const totalEl = $('#sheet-total');
  const unitEl = $('#sheet-unit');
  if (qtyEl) qtyEl.textContent = state.sheet.qty;
  if (unitEl) unitEl.textContent = money(sheetUnitPrice());
  if (totalEl) totalEl.textContent = money(sheetUnitPrice() * state.sheet.qty);
}

function closeSheet() {
  $('#sheet-overlay').classList.remove('is-open');
  $('#sheet').classList.remove('is-open');
  document.body.style.overflow = '';
  state.sheet = { pid: null, sizeId: null, flavorId: null, qty: 1, editKey: null };
}

/* ====================== Cupom ====================== */

function applyCoupon() {
  if (state.coupon) {
    state.coupon = null;
    saveCoupon();
    viewCart();
    toast('Cupom removido.');
    return;
  }
  const code = ($('#coupon-input')?.value || '').trim().toUpperCase();
  if (!code) return;
  const coupon = state.config.coupons.find((c) => c.code === code);
  if (!coupon) {
    toast('Cupom inválido.', true);
    return;
  }
  if (cartSubtotal() < coupon.minSubtotal) {
    toast(`Este cupom exige pedido mínimo de ${money(coupon.minSubtotal)}.`, true);
    return;
  }
  state.coupon = { code: coupon.code, percent: coupon.percent };
  saveCoupon();
  viewCart();
  toast(`Cupom ${coupon.code} aplicado!`);
}

/* ====================== Router ====================== */

function router() {
  stopPolling();
  closeSheet();

  const hash = location.hash.replace(/^#/, '') || '/';
  const parts = hash.split('/').filter(Boolean);

  // Âncoras de seções estáticas da home (#sobre, #contato...)
  if (parts.length === 1 && STATIC_ANCHORS.includes(parts[0])) {
    const anchor = parts[0];
    if (state.route !== '/' || !$('#home-cats')) viewHome();
    state.route = '/';
    state.checkoutStep = 1;
    renderNav();
    updateHeader();
    requestAnimationFrame(() => {
      const el = document.getElementById(anchor);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    updateCartUI();
    return;
  }

  state.route = '/' + parts.join('/');
  state.checkoutStep = state.route === '/carrinho' ? state.checkoutStep : 1;

  renderNav();
  updateHeader();
  window.scrollTo(0, 0);

  if (parts.length === 0) viewHome();
  else if (parts[0] === 'cardapio') viewMenu();
  else if (parts[0] === 'carrinho') viewCart();
  else if (parts[0] === 'pedido' && parts[1]) viewOrder(parts[1]);
  else if (parts[0] === 'pedidos') viewOrders();
  else viewHome();

  updateCartUI();
}

function renderNav() {
  const current = '/' + (location.hash.replace(/^#/, '').split('/').filter(Boolean)[0] || '');
  $$('[data-nav]').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.nav === current);
  });
}

/* Cabeçalho transparente sobre o hero; sólido ao rolar ou fora da home */
function updateHeader() {
  const header = $('#header');
  const onHome = state.route === '/';
  header.classList.toggle('header--overlay', onHome);
  header.classList.toggle('is-solid', !onHome || window.scrollY > 40);
}

/* ====================== Eventos globais ====================== */

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;

  switch (action) {
    case 'open-product': openSheet(el.dataset.pid); break;
    case 'quick-add': {
      e.stopPropagation();
      openSheet(el.dataset.pid);
      break;
    }
    case 'cat': {
      state.menuFilter = el.dataset.cat;
      state.menuSearch = '';
      location.hash = '#/cardapio';
      if (state.route === '/cardapio') viewMenu();
      break;
    }
    case 'sheet-close': closeSheet(); break;
    case 'sheet-minus':
      if (state.sheet.qty > 1) { state.sheet.qty -= 1; updateSheetFooter(); }
      break;
    case 'sheet-plus':
      state.sheet.qty += 1; updateSheetFooter();
      break;
    case 'sheet-add': {
      const { pid, sizeId, flavorId, qty, editKey } = state.sheet;
      if (!flavorId) {
        toast('Escolha um sabor.', true);
        return;
      }
      if (!sizeId) {
        toast('Escolha o tamanho.', true);
        return;
      }
      closeSheet();
      addToCart(pid, { sizeId, flavorId }, qty, editKey);
      if (state.route === '/carrinho') viewCart();
      break;
    }
    case 'cart-inc': changeCartQty(el.dataset.key, 1); break;
    case 'cart-dec': changeCartQty(el.dataset.key, -1); break;
    case 'cart-remove': removeFromCart(el.dataset.key); break;
    case 'cart-edit': {
      const item = cartDetailed().find((i) => i.key === el.dataset.key);
      if (item) openSheet(item.pid, item.key);
      break;
    }
    case 'goto': location.hash = el.dataset.href; break;
    case 'coupon-apply': applyCoupon(); break;
    case 'to-step2': state.checkoutStep = 2; viewCart(); window.scrollTo(0, 0); break;
    case 'back-step1': state.checkoutStep = 1; viewCart(); window.scrollTo(0, 0); break;
    case 'place-order': placeOrder(); break;
    case 'segment': {
      state.deliveryMode = el.dataset.value;
      $$('.segmented button').forEach((b) => b.classList.toggle('is-active', b === el));
      $('#block-entrega').hidden = state.deliveryMode !== 'entrega';
      $('#block-retirada').hidden = state.deliveryMode !== 'retirada';
      $('#summary-box').innerHTML = summaryHTML();
      break;
    }
    case 'pay': {
      state.payment = el.dataset.value;
      $$('.pay-card').forEach((b) => b.classList.toggle('is-active', b === el));
      $('#field-change').hidden = state.payment !== 'dinheiro';
      break;
    }
    case 'orders-lookup': lookupOrders(); break;
    case 'order-row': location.hash = `#/pedido/${el.dataset.code}`; break;
    case 'copy-code': {
      const code = el.dataset.code;
      if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
      state.coupon = { code, percent: state.config.coupons.find((c) => c.code === code)?.percent || 0 };
      saveCoupon();
      toast(`Cupom ${code} aplicado na sua sacola!`);
      break;
    }
    case 'hero-search-go': {
      state.menuSearch = $('#hero-search')?.value || '';
      location.hash = '#/cardapio';
      if (state.route === '/cardapio') viewMenu();
      break;
    }
  }
});

document.addEventListener('change', (e) => {
  const choice = e.target.closest('[data-input="sheet-size"], [data-input="sheet-flavor"]');
  if (choice) {
    const group = choice.closest('.extras');
    $$('.extra', group).forEach((label) => label.classList.remove('is-active'));
    choice.closest('.extra').classList.add('is-active');
    if (choice.dataset.input === 'sheet-size') state.sheet.sizeId = choice.value;
    if (choice.dataset.input === 'sheet-flavor') state.sheet.flavorId = choice.value;
    updateSheetFooter();
    return;
  }

  if (e.target.matches('[data-input="district"]')) {
    $('#summary-box').innerHTML = summaryHTML();
  }
});

document.addEventListener('input', (e) => {
  if (e.target.matches('[data-input="menu-search"]')) {
    state.menuSearch = e.target.value;
    $('#menu-grid').innerHTML = gridHTML(filteredProducts());
    return;
  }

  if (e.target.matches('[data-input="hero-search"]') && e.target.value.trim() && e.inputType === undefined) {
    // Enter no campo de busca do hero
  }

  if (e.target.id === 'f-phone' || e.target.id === 'lookup-phone') {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 11);
    let masked = digits;
    if (digits.length > 2) masked = `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    if (digits.length > 7) masked = `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
    e.target.value = masked;
  }
});

document.addEventListener('keydown', (e) => {
  trapSheetFocus(e);
  if (e.key === 'Escape') {
    closeSheet();
    closeMobileNav();
  }
  if (e.key === 'Enter' && e.target.id === 'hero-search') {
    state.menuSearch = e.target.value;
    location.hash = '#/cardapio';
    if (state.route === '/cardapio') viewMenu();
  }
  if (e.key === 'Enter' && e.target.id === 'lookup-phone') {
    lookupOrders();
  }
  if (e.key === 'Enter' && e.target.id === 'coupon-input') {
    applyCoupon();
  }
});

/* ====================== Header / nav estáticos ====================== */

function closeMobileNav() {
  $('#nav').classList.remove('is-open');
  $('#nav-toggle').classList.remove('is-open');
  document.body.style.overflow = '';
}

$('#nav-toggle').addEventListener('click', () => {
  const isOpen = $('#nav').classList.toggle('is-open');
  $('#nav-toggle').classList.toggle('is-open', isOpen);
  document.body.style.overflow = isOpen ? 'hidden' : '';
});

$('#nav').addEventListener('click', (e) => {
  if (e.target.classList.contains('nav__link')) closeMobileNav();
});

$('#header-cart').addEventListener('click', () => {
  location.hash = '#/carrinho';
});

$('#cart-bar').addEventListener('click', () => {
  location.hash = '#/carrinho';
});

$('#sheet-overlay').addEventListener('click', closeSheet);

window.addEventListener('scroll', updateHeader, { passive: true });

/* Preenche elementos que vêm da config da loja (rodapé, WhatsApp, etc.) */
function fillConfigPlaces() {
  const c = state.config;
  const waLink = `https://wa.me/${c.whatsapp}?text=${encodeURIComponent('Olá! Vim pelo site da NM Doceria e quero fazer uma encomenda.')}`;
  $$('[data-config-fill="address"]').forEach((el) => { el.textContent = c.address; });
  $$('[data-config-fill="hours"]').forEach((el) => { el.textContent = c.hours; });
  $$('[data-config-href="whatsapp"]').forEach((el) => { el.href = waLink; });
  $$('[data-config-href="instagram"]').forEach((el) => { el.href = c.instagram; });
  $$('[data-config-href="email"]').forEach((el) => { el.href = `mailto:${c.email}`; });
}

/* ====================== Produtos ====================== */

async function refreshProducts(silent = false) {
  const data = await api('/api/products');
  state.products = data.products.map((p) => ({ ...p }));
  if (!silent) router();
}

/* ====================== Inicialização ====================== */

(async function init() {
  $('#app').innerHTML = `<div class="empty" style="padding-top:120px"><strong>Abrindo a loja...</strong>Preparando os docinhos para você.</div>`;
  try {
    const [configData, productsData] = await Promise.all([api('/api/config'), api('/api/products')]);
    state.config = configData;
    state.products = productsData.products.map((p) => ({ ...p, sizes: p.sizes || [], flavors: p.flavors || [] }));
    state.cart = state.cart.filter((item) => selectionOf(productById(item.pid), item));
    saveCart();
    if (state.coupon && !state.config.coupons.some((coupon) => coupon.code === state.coupon.code)) {
      state.coupon = null;
      saveCoupon();
    }
    fillConfigPlaces();
    updateHeader();
  } catch (err) {
    $('#app').innerHTML = `
      <div class="empty" style="padding-top:100px">
        <strong>Não foi possível carregar a loja</strong>
        Verifique se o servidor está rodando (<code>node server.js</code>) e recarregue a página.
        <div style="margin-top:18px"><button class="btn btn--primary" onclick="location.reload()">Tentar novamente</button></div>
      </div>`;
    return;
  }

  router();
  window.addEventListener('hashchange', router);
})();
