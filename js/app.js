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

  const operating = state.config?.operatingSchedule;
  const opTitle = $('#home-operating-title');
  const opMessage = $('#home-operating-message');
  if (opTitle && operating?.title) opTitle.textContent = operating.title;
  if (opMessage && operating?.message) opMessage.textContent = operating.message;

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
/* ====================== Cardápio ====================== */

function viewMenu() {
  $('#app').innerHTML = `
    <div class="container menu-head">
      <h1 class="page__title">Cardápio</h1>
      <p class="page__sub">Escolha o doce, o sabor e o tamanho.</p>
      <div class="cats">${catPillsHTML(state.menuFilter)}</div>
      <div class="menu-toolbar">
        <label class="toolbar-search">${ICONS.search}
          <input type="search" id="menu-search" placeholder="Buscar doce..." value="${esc(state.menuSearch)}">
        </label>
      </div>
      <div id="menu-grid">${gridHTML(filteredProducts())}</div>
    </div>`;
}

/* ====================== Janela do produto ====================== */

function openProduct(pid) {
  const p = productById(pid);
  if (!p || p.stock <= 0) return;
  state.sheet = { pid, sizeId: p.sizes[0]?.id, flavorId: null, qty: 1, editKey: null };
  renderSheet();
  $('#sheet').classList.add('is-open');
  $('#sheet-overlay').classList.add('is-open');
}

function closeSheet() {
  $('#sheet').classList.remove('is-open');
  $('#sheet-overlay').classList.remove('is-open');
}

function renderSheet() {
  const s = state.sheet;
  const p = productById(s.pid);
  const size = p.sizes.find((x) => x.id === s.sizeId);
  const option = (kind, o, checked, extra) => `
    <label class="extra ${checked ? 'is-active' : ''}">
      <input type="radio" name="${kind}" value="${esc(o.id)}" ${checked ? 'checked' : ''}>
      <span class="extra__name">${esc(o.name)}${o.detail ? `<span class="choice-detail">${esc(o.detail)}</span>` : ''}</span>
      ${extra}
    </label>`;
  const scroll = $('#sheet').scrollTop;
  $('#sheet').innerHTML = `
    <button class="sheet__close" data-action="close-sheet" aria-label="Fechar">&times;</button>
    <div class="sheet__img-wrap"><img class="sheet__img" src="${p.img}" alt="${esc(p.name)}"></div>
    <div class="sheet__body">
      <h2 class="sheet__name" id="sheet-title">${esc(p.name)}</h2>
      <p class="sheet__desc">${esc(p.description)}</p>
      <h3 class="sheet__subtitle">Tamanho</h3>
      <div class="extras">${p.sizes.map((o) => option('sizeId', o, o.id === s.sizeId, `<span class="extra__price">${money(o.price)}</span>`)).join('')}</div>
      <h3 class="sheet__subtitle">Sabor</h3>
      <div class="extras">${p.flavors.map((o) => option('flavorId', o, o.id === s.flavorId, '')).join('')}</div>
    </div>
    <div class="sheet__foot">
      <div class="stepper">
        <button data-action="sheet-qty" data-delta="-1" aria-label="Diminuir">−</button>
        <span>${s.qty}</span>
        <button data-action="sheet-qty" data-delta="1" aria-label="Aumentar">+</button>
      </div>
      <button class="sheet__add" data-action="sheet-add">
        <span>${s.flavorId ? 'Adicionar' : 'Escolha o sabor'}</span><span>${money(size.price * s.qty)}</span>
      </button>
    </div>`;
  $('#sheet').scrollTop = scroll;
}

/* ====================== Sacola e pedido ====================== */

const form = { name: '', phone: '', district: '', street: '', number: '', complement: '', reference: '', changeFor: '', notes: '' };

function field(name, label, type = 'text') {
  return `<div class="field"><label for="f-${name}">${label}</label>
    <input id="f-${name}" name="${name}" type="${type}" value="${esc(form[name])}"></div>`;
}

function viewCart() {
  const items = cartDetailed();
  if (!items.length) {
    $('#app').innerHTML = `<div class="container page"><div class="empty"><strong>Sua sacola está vazia</strong>
      <p><a class="btn btn--primary" href="#/cardapio">Ver cardápio</a></p></div></div>`;
    return;
  }
  const delivery = state.deliveryMode === 'entrega';
  const areas = state.config.deliveryAreas;
  const area = areas.find((a) => a.name === form.district);
  const subtotal = cartSubtotal();
  const fee = delivery && area && subtotal < state.config.freeShippingAbove ? area.fee : 0;
  const below = delivery && area && subtotal < area.minOrder;

  $('#app').innerHTML = `
    <div class="container page">
      <h1 class="page__title">Sua sacola</h1>
      <p class="page__sub">Confira os itens e preencha seus dados.</p>
      <div class="cart-layout">
        <form class="panel" id="checkout" novalidate>
          <div class="segmented">
            <button type="button" data-action="mode" data-mode="entrega" class="${delivery ? 'is-active' : ''}">Entrega</button>
            <button type="button" data-action="mode" data-mode="retirada" class="${delivery ? '' : 'is-active'}">Retirada</button>
          </div>
          ${field('name', 'Seu nome')}
          ${field('phone', 'Celular com DDD', 'tel')}
          ${delivery ? `
            <div class="field"><label for="f-district">Região</label>
              <select id="f-district" name="district"><option value="">Selecione</option>
              ${areas.map((a) => `<option value="${esc(a.name)}" ${a.name === form.district ? 'selected' : ''}>${esc(a.name)} · ${money(a.fee)} (mínimo ${money(a.minOrder)})</option>`).join('')}
              </select></div>
            ${field('street', 'Rua e bairro')}
            ${field('number', 'Número')}
            ${field('complement', 'Complemento (opcional)')}
            ${field('reference', 'Ponto de referência (opcional)')}` : ''}
          <h2 class="panel__title">Pagamento</h2>
          <div class="pay-options">${state.config.payments.map((id) => `
            <div class="pay-card ${state.payment === id ? 'is-active' : ''}" data-action="pay" data-pay="${id}" role="button" tabindex="0">
              ${PAYMENT_META[id].icon}<div><div class="pay-card__name">${PAYMENT_META[id].label}</div><div class="pay-card__hint">${PAYMENT_META[id].hint}</div></div>
            </div>`).join('')}</div>
          ${state.payment === 'dinheiro' ? field('changeFor', 'Troco para quanto? (opcional)') : ''}
          ${field('notes', 'Observações (opcional)')}
          <button class="btn btn--primary btn--full" type="submit" id="send-order">Finalizar pedido</button>
        </form>
        <div class="panel">
          <h2 class="panel__title">Itens</h2>
          ${items.map((i) => `
            <div class="cart-item">
              <img class="cart-item__img" src="${i.product.img}" alt="">
              <div><div class="cart-item__name">${esc(i.product.name)}</div>
                <div class="cart-item__extras">${esc(i.extrasDetail[0].name)}</div>
                <div class="cart-item__price">${money(i.subtotal)}</div></div>
              <div class="cart-item__side">
                <div class="stepper">
                  <button data-action="qty" data-key="${esc(i.key)}" data-delta="-1" aria-label="Diminuir">−</button>
                  <span>${i.qty}</span>
                  <button data-action="qty" data-key="${esc(i.key)}" data-delta="1" aria-label="Aumentar">+</button>
                </div>
                <button class="link-remove" data-action="remove" data-key="${esc(i.key)}">Remover</button>
              </div>
            </div>`).join('')}
          <a class="add-more" href="#/cardapio">+ Adicionar mais itens</a>
          <div class="summary__row"><span>Produtos</span><span>${money(subtotal)}</span></div>
          ${delivery ? `<div class="summary__row"><span>Entrega</span><span>${area ? (fee ? money(fee) : 'Grátis') : 'Escolha a região'}</span></div>` : ''}
          <div class="summary__row summary__row--total"><span>Total</span><strong>${money(subtotal + fee)}</strong></div>
          ${below ? `<p class="field__error">Faltam ${money(area.minOrder - subtotal)} para o pedido mínimo de ${esc(area.name)}.</p>` : ''}
        </div>
      </div>
    </div>`;
}

async function submitOrder() {
  const button = $('#send-order');
  button.disabled = true;
  button.textContent = 'Enviando...';
  try {
    const data = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customer: { name: form.name, phone: form.phone },
        delivery: { mode: state.deliveryMode, district: form.district, street: form.street, number: form.number, complement: form.complement, reference: form.reference },
        payment: { method: state.payment, changeFor: form.changeFor },
        notes: form.notes,
        items: cartDetailed().map((i) => ({ productId: i.pid, sizeId: i.sizeId, flavorId: i.flavorId, qty: i.qty })),
      }),
    });
    clearCart();
    location.hash = `#/pedido/${data.order.code}`;
    loadProducts().catch(() => {});
  } catch (error) {
    toast(error.message, true);
    button.disabled = false;
    button.textContent = 'Finalizar pedido';
  }
}

/* ====================== Acompanhamento ====================== */

async function viewOrder(code) {
  try {
    const { order } = await api(`/api/orders/${encodeURIComponent(code)}`);
    if (state.route !== `/pedido/${code}`) return;
    const flow = order.status === 'cancelado' ? ['cancelado'] : STATUS_FLOW;
    const current = flow.indexOf(order.status);
    $('#app').innerHTML = `
      <div class="container page"><div class="confirm">
        <h1 class="page__title">Pedido ${esc(order.code)}</h1>
        <p class="confirm__text">Total ${money(order.total)}</p>
        <div class="timeline">${flow.map((s, i) => `
          <div class="tl-item ${i < current ? 'is-done' : i === current ? 'is-current' : 'is-pending'}">
            <span class="tl-dot">${i < current ? ICONS.check : i + 1}</span>
            <span class="tl-title">${STATUS_LABELS[s]}</span>
          </div>`).join('')}</div>
        <div class="confirm__actions"><a class="btn btn--ghost" href="#/pedidos">Meus pedidos</a>
          <a class="btn btn--primary" href="#/cardapio">Voltar ao cardápio</a></div>
      </div></div>`;
  } catch (error) {
    $('#app').innerHTML = `<div class="container page"><div class="empty"><strong>Não encontramos</strong>${esc(error.message)}</div></div>`;
  }
}

function viewOrders() {
  $('#app').innerHTML = `
    <div class="container page">
      <h1 class="page__title">Acompanhar pedido</h1>
      <p class="page__sub">Digite o celular usado no pedido.</p>
      <form class="lookup" id="lookup"><input type="tel" name="phone" placeholder="(86) 90000-0000" required>
        <button class="btn btn--primary btn--sm" type="submit">Buscar</button></form>
      <div id="lookup-result"></div>
    </div>`;
}

async function lookupOrders(phone) {
  try {
    const { orders } = await api(`/api/orders/lookup?phone=${encodeURIComponent(phone)}`);
    $('#lookup-result').innerHTML = orders.length
      ? orders.map((o) => `<a class="order-row" style="text-decoration:none" href="#/pedido/${esc(o.code)}">
          <div><div class="order-row__code">${esc(o.code)}</div><div class="order-row__meta">${fmtDateTime(o.created_at)} · ${STATUS_LABELS[o.status]}</div></div>
          <span class="order-row__total">${money(o.total)}</span></a>`).join('')
      : '<div class="empty">Nenhum pedido para esse número.</div>';
  } catch (error) {
    toast(error.message, true);
  }
}

/* ====================== Rotas ====================== */

function closeNav() {
  $('#nav').classList.remove('is-open');
  $('#nav-toggle').classList.remove('is-open');
}

function updateHeader() {
  $('#header').classList.toggle('is-solid', state.route !== '/' || window.scrollY > 40);
}

function router() {
  const hash = location.hash.slice(1);
  const anchor = STATIC_ANCHORS.includes(hash) ? hash : null;
  state.route = anchor || !hash ? '/' : hash;
  closeSheet();
  closeNav();

  if (state.route === '/cardapio') viewMenu();
  else if (state.route === '/carrinho') viewCart();
  else if (state.route === '/pedidos') viewOrders();
  else if (state.route.startsWith('/pedido/')) viewOrder(state.route.split('/')[2]);
  else {
    state.route = '/';
    viewHome();
    const op = state.config.operatingSchedule;
    if (op?.message) {
      $('#entrega .container').insertAdjacentHTML('beforeend',
        `<div class="delivery-card" style="max-width:940px;margin:22px auto 0;white-space:pre-line"><h3 class="delivery-card__title">${esc(op.title)}</h3><p class="delivery-card__text">${esc(op.message)}</p></div>`);
    }
  }

  fillConfig();
  $$('[data-nav]').forEach((a) => a.classList.toggle('is-active', a.dataset.nav === state.route));
  updateCartUI();
  updateHeader();
  const target = anchor && document.getElementById(anchor);
  if (target) target.scrollIntoView();
  else window.scrollTo({ top: 0, behavior: 'instant' });
}

function fillConfig() {
  const c = state.config;
  const links = { whatsapp: `https://wa.me/${c.whatsapp}`, instagram: c.instagram, email: `mailto:${c.email}` };
  $$('[data-config-href]').forEach((el) => { el.href = links[el.dataset.configHref]; });
  $$('[data-config-fill]').forEach((el) => { el.textContent = c[el.dataset.configFill] || ''; });
}

/* ====================== Eventos ====================== */

document.addEventListener('click', (event) => {
  if (event.target.closest('#nav-toggle')) {
    $('#nav').classList.toggle('is-open');
    $('#nav-toggle').classList.toggle('is-open');
    return;
  }
  if (event.target.closest('.nav__link')) closeNav();
  if (event.target.closest('#header-cart, #cart-bar')) { location.hash = '#/carrinho'; return; }
  if (event.target.id === 'sheet-overlay') { closeSheet(); return; }

  const el = event.target.closest('[data-action]');
  if (!el) return;
  const d = el.dataset;
  switch (d.action) {
    case 'open-product':
    case 'quick-add': openProduct(d.pid); break;
    case 'close-sheet': closeSheet(); break;
    case 'sheet-qty':
      state.sheet.qty = Math.min(20, Math.max(1, state.sheet.qty + Number(d.delta)));
      renderSheet();
      break;
    case 'sheet-add': {
      const s = state.sheet;
      if (!s.flavorId) { toast('Escolha o sabor.', true); break; }
      addToCart(s.pid, { sizeId: s.sizeId, flavorId: s.flavorId }, s.qty);
      closeSheet();
      break;
    }
    case 'cat':
      state.menuFilter = d.cat;
      if (state.route === '/cardapio') viewMenu();
      else location.hash = '#/cardapio';
      break;
    case 'qty': changeCartQty(d.key, Number(d.delta)); break;
    case 'remove': removeFromCart(d.key); break;
    case 'mode': state.deliveryMode = d.mode; viewCart(); break;
    case 'pay': state.payment = d.pay; viewCart(); break;
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeSheet();
  if (event.key === 'Enter' && event.target.matches('[role="button"][data-action]')) event.target.click();
});

document.addEventListener('input', (event) => {
  const t = event.target;
  if (t.id === 'menu-search') {
    state.menuSearch = t.value;
    $('#menu-grid').innerHTML = gridHTML(filteredProducts());
  } else if (t.closest('#checkout')) {
    form[t.name] = t.value;
  }
});

document.addEventListener('change', (event) => {
  const t = event.target;
  if (t.closest('#sheet')) { state.sheet[t.name] = t.value; renderSheet(); }
  if (t.name === 'district') { form.district = t.value; viewCart(); }
});

document.addEventListener('submit', (event) => {
  event.preventDefault();
  if (event.target.id === 'checkout') submitOrder();
  if (event.target.id === 'lookup') lookupOrders(event.target.phone.value);
});

window.addEventListener('hashchange', router);
window.addEventListener('scroll', updateHeader, { passive: true });

/* ====================== Início ====================== */

async function loadProducts() {
  state.products = (await api('/api/products')).products;
}

(async function init() {
  try {
    state.config = await api('/api/config');
    await loadProducts();
    state.coupon = null;
    router();
  } catch (error) {
    console.error(error);
    $('#app').innerHTML = '<div class="container page"><div class="empty"><strong>Não foi possível carregar a loja</strong>Inicie com "node server.js" e abra http://localhost:3000</div></div>';
  }
})();