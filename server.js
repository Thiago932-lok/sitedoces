'use strict';

/* ============================================================
   NM Doceria — Servidor da loja (Node.js nativo + SQLite)
   Uso:  node server.js          (abre o navegador automaticamente)
         node server.js --no-open
         PORT=8080 node server.js
   ============================================================ */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { exec } = require('child_process');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT) || 3001;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
const DB_PATH = path.join(DATA_DIR, 'store.db');
const AUTO_OPEN = !process.argv.includes('--no-open');

/* ====================== Configuração da loja ====================== */

const DELIVERY_AREAS = [
  { name: 'Zona Leste', fee: 10, minOrder: 50, time: '14:00' },
  { name: 'Zona Sul', fee: 7, minOrder: 30, time: '16:00' },
  { name: 'Timon', fee: 5, minOrder: 30, time: '17:00' },
];

const DEFAULT_CONFIG = {
  storeName: 'NM Doceria',
  slogan: 'Doce é feito com amor',
  whatsapp: '558699612910', // 86 9961-2910 (DDI+DDD+número)
  instagram: 'https://www.instagram.com/n.m.doceria?hvrq=ZHg0ZHNhMzk3dGR0&utm_source=qr', // <-- link do Instagram da loja
  email: 'naylasilva03@gmail.com.br', // <-- e-mail de contato
  address: 'Rua Elesbao veloso 3893 Planalto Bela vista',
  hours: 'Entregas e retiradas aos sábados',
  freeShippingAbove: 120,
  orderInfo: {
    leadTime: 'Faça seu pedido até sábado, às 9h, para receber no mesmo dia.', // <-- confirme o texto
    deliveryDay: 'Sábado',
    deliveryWeekday: 6, // 0 = domingo ... 6 = sábado
    cutoff: '09:00', // horário limite de sábado: pedidos até esse horário valem para o próprio sábado
    pickupFrom: '12:00',
  },
  schedule: {
    headline: 'Pedidos feitos até sábado às 9h são entregues no mesmo dia.',
    pickupFrom: '12:00',
    times: DELIVERY_AREAS.map((a) => ({ time: `${a.name} · a partir ${a.time}`, order: a.minOrder })),
  },
  deliveryAreas: DELIVERY_AREAS,
  coupons: [],
  extras: [],
  payments: ['pix', 'cartao', 'dinheiro'],
  adminPassword: '',
};

function loadConfig() {
  try {
    const saved = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    return {
      ...DEFAULT_CONFIG,
      ...saved,
      ...(process.env.ADMIN_PASSWORD ? { adminPassword: process.env.ADMIN_PASSWORD } : {}),
    };
  } catch {
    return {
      ...DEFAULT_CONFIG,
      ...(process.env.ADMIN_PASSWORD ? { adminPassword: process.env.ADMIN_PASSWORD } : {}),
    };
  }
}

let config = loadConfig();

function saveConfig() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  // A senha vem da variável de ambiente e não é gravada no arquivo.
  const { adminPassword, ...toSave } = config;
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(toSave, null, 2));
}

/* ====================== Banco de dados ====================== */

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    price REAL NOT NULL,
    unit TEXT NOT NULL,
    category TEXT NOT NULL,
    tag TEXT,
    img TEXT NOT NULL,
    rating REAL NOT NULL DEFAULT 5,
    stock INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    sold INTEGER NOT NULL DEFAULT 0,
    sizes_json TEXT NOT NULL DEFAULT '[]',
    flavors_json TEXT NOT NULL DEFAULT '[]'
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE,
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    delivery_mode TEXT NOT NULL,
    street TEXT,
    number TEXT,
    complement TEXT,
    district TEXT,
    reference TEXT,
    payment TEXT NOT NULL,
    change_for TEXT,
    notes TEXT,
    coupon TEXT,
    discount REAL NOT NULL DEFAULT 0,
    subtotal REAL NOT NULL,
    delivery_fee REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'novo',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    product_id TEXT NOT NULL,
    name TEXT NOT NULL,
    unit_price REAL NOT NULL,
    extras_json TEXT NOT NULL DEFAULT '[]',
    qty INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    status TEXT NOT NULL,
    at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(phone);
  CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);
`);

// Bancos criados por versões antigas ganham as colunas de tamanhos e sabores.
const productCols = db.prepare('PRAGMA table_info(products)').all().map((c) => c.name);
if (!productCols.includes('sizes_json')) db.exec("ALTER TABLE products ADD COLUMN sizes_json TEXT NOT NULL DEFAULT '[]'");
if (!productCols.includes('flavors_json')) db.exec("ALTER TABLE products ADD COLUMN flavors_json TEXT NOT NULL DEFAULT '[]'");

/* ---------------- CARDÁPIO ----------------
   São 3 produtos. Cada um tem tamanhos (sizes) e sabores (flavors) que o cliente
   escolhe na tela do produto. Para incluir um sabor novo, acrescente uma linha em
   `flavors` e mude o MENU_VERSION. */
const SEED_PRODUCTS = [
  {
    id: 'bolo-no-pote',
    name: 'Colheradas de Amor',
    description: 'Bolo no pote em dois tamanhos. Escolha o tamanho e o seu sabor favorito.',
    unit: 'pote',
    category: 'bolo-no-pote',
    tag: null,
    img: 'assets/img/novas/colherada-do-amor.jpg',
    sizes: [
      { id: '240ml', name: '240 ml', price: 12 },
      { id: '440ml', name: '440 ml', price: 18 },
    ],
    flavors: [
      { id: 'chocolove', name: 'Chocolove', detail: 'chocolate' },
      { id: 'doce-dengo', name: 'Doce Dengo', detail: 'doce de leite' },
      { id: 'beijo-de-coco', name: 'Beijo de Coco', detail: 'coco' },
    ],
  },
  {
    id: 'bolo-quadrado',
    name: 'Almofadinha',
    description: 'Bolo quadrado de 15 cm de comprimento, 9 cm de largura e 10 cm de altura.',
    unit: 'unidade',
    category: 'bolo-quadrado',
    tag: null,
    img: 'assets/img/novas/almofadinha.jpg',
    sizes: [{ id: 'unico', name: '15 × 9 × 10 cm', price: 25 }],
    flavors: [
      { id: 'cafezudo', name: 'Cafezudo', detail: 'Bolo de café com muito recheio' },
      { id: 'cenoure', name: 'Cenourê', detail: 'Bolo de cenoura com muito recheio' },
      { id: 'ninhoca', name: 'ninhoca', detail: 'Bolo de ninho com muito recheio' },
    ],
  },
  {
    id: 'fatia',
    name: 'Fatias de Afeto',
    description: 'Fatia de bolo de 15 cm de comprimento, 10 cm de largura e 4 cm de altura.',
    unit: 'fatia',
    category: 'fatia',
    tag: null,
    img: 'assets/img/novas/fatia-de-afeto.jpg',
    sizes: [{ id: 'unico', name: '15 × 10 × 4 cm', price: 25 }],
    flavors: [
      { id: 'doce-contraste', name: 'Doce Contraste', detail: 'maracujá + chocolate' },
      { id: 'suspiro-rose', name: 'Suspiro Rosé', detail: 'chantininho + geleia de morango' },
      { id: 'pecado-de-cacau', name: 'Pecado de Cacau', detail: 'chocolate amargo' },
    ],
  },
];

// Sempre que mudar o cardápio acima, mude esta versão: o catálogo é recarregado
// no próximo início do servidor (os pedidos já feitos são mantidos).
const MENU_VERSION = '2026-12-03-cardapio-v9';
db.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)');
const savedVersion = db.prepare("SELECT value FROM meta WHERE key = 'menu_version'").get();
if (!savedVersion || savedVersion.value !== MENU_VERSION) {
  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM products');
    const insert = db.prepare(
      `INSERT INTO products (id, name, description, price, unit, category, tag, img, rating, stock, sizes_json, flavors_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const p of SEED_PRODUCTS) {
      const minPrice = Math.min(...p.sizes.map((x) => x.price));
      insert.run(
        p.id, p.name, p.description, minPrice, p.unit, p.category, p.tag, p.img, 5, 100,
        JSON.stringify(p.sizes), JSON.stringify(p.flavors)
      );
    }
    db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('menu_version', ?)").run(MENU_VERSION);
    db.exec('COMMIT');
    console.log(`Catálogo atualizado com ${SEED_PRODUCTS.length} produtos.`);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/* ====================== Utilidades ====================== */

const tokens = new Set();

function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1_000_000) {
        reject(new Error('body_too_large'));
        req.destroy();
        return;
      }
      data += chunk;
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('invalid_json'));
      }
    });
    req.on('error', reject);
  });
}

const onlyDigits = (s) => String(s || '').replace(/\D/g, '');

function isAuthed(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  return token && tokens.has(token);
}

function getAuthToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

const now = () => new Date().toISOString();

function orderWithItems(row) {
  const items = db
    .prepare('SELECT product_id, name, unit_price, extras_json, qty FROM order_items WHERE order_id = ?')
    .all(row.id)
    .map((i) => ({ ...i, extras: JSON.parse(i.extras_json) }));
  const events = db
    .prepare('SELECT status, at FROM order_events WHERE order_id = ? ORDER BY at ASC, id ASC')
    .all(row.id);
  const { extras_json, ...rest } = row;
  return { ...rest, items, events };
}

/* ====================== Regras de negócio ====================== */

function computeOrder(body) {
  const errors = [];

  const customerName = String(body.customer?.name || '').trim();
  const phone = onlyDigits(body.customer?.phone);
  if (!customerName) errors.push('Informe seu nome.');
  if (phone.length < 10 || phone.length > 13) errors.push('Informe um celular válido com DDD.');

  const deliveryMode = body.delivery?.mode === 'retirada' ? 'retirada' : 'entrega';
  let district = null;
  let deliveryFee = 0;
  let deliveryArea = null;
  if (deliveryMode === 'entrega') {
    district = String(body.delivery?.district || '').trim();
    const area = config.deliveryAreas.find((a) => a.name === district);
    if (!area) errors.push('Selecione o bairro de entrega.');
    else {
      deliveryFee = area.fee;
      deliveryArea = area;
    }
  }

  const payment = String(body.payment?.method || '');
  if (!config.payments.includes(payment)) errors.push('Selecione a forma de pagamento.');
  const changeFor = payment === 'dinheiro' ? String(body.payment?.changeFor || '').trim() : null;

  if (!Array.isArray(body.items) || body.items.length === 0) errors.push('Seu carrinho está vazio.');

  const getProduct = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1');

  const items = [];
  let subtotal = 0;

  if (Array.isArray(body.items)) {
    for (const raw of body.items.slice(0, 50)) {
      const product = getProduct.get(String(raw.productId || ''));
      const qty = Math.floor(Number(raw.qty));
      if (!product) {
        errors.push('Um dos produtos não está mais disponível.');
        continue;
      }
      if (!Number.isFinite(qty) || qty < 1 || qty > 20) {
        errors.push(`Quantidade inválida para ${product.name}.`);
        continue;
      }
      if (product.stock < qty) {
        errors.push(`Estoque insuficiente para ${product.name} (restam ${product.stock}).`);
        continue;
      }
      const sizes = JSON.parse(product.sizes_json || '[]');
      const flavors = JSON.parse(product.flavors_json || '[]');
      const size = sizes.find((x) => x.id === String(raw.sizeId || ''));
      const flavor = flavors.find((x) => x.id === String(raw.flavorId || ''));
      if (!size || !flavor) {
        errors.push(`Escolha o sabor e o tamanho de ${product.name}.`);
        continue;
      }
      const unitPrice = Number(size.price);
      const flavorLabel = flavor.detail ? `${flavor.name} (${flavor.detail})` : flavor.name;
      const extraList = [
        { id: `${size.id}|${flavor.id}`, name: `${flavorLabel} · ${size.name}`, price: 0, flavor: flavorLabel, size: size.name },
      ];
      subtotal += unitPrice * qty;
      items.push({ product, qty, extras: extraList, unitPrice });
    }
  }

  // Pedido mínimo por região de entrega
  if (deliveryArea && deliveryArea.minOrder && subtotal < deliveryArea.minOrder) {
    errors.push(`Para entrega em ${deliveryArea.name}, o pedido mínimo é de R$ ${deliveryArea.minOrder.toFixed(2).replace('.', ',')}.`);
  }

  // Cupom
  let discount = 0;
  let couponCode = null;
  const rawCoupon = String(body.coupon || '').trim().toUpperCase();
  if (rawCoupon) {
    const coupon = config.coupons.find((c) => c.code === rawCoupon);
    if (!coupon) {
      errors.push('Cupom inválido.');
    } else if (subtotal < coupon.minSubtotal) {
      errors.push(`O cupom ${coupon.code} exige pedido mínimo de R$ ${coupon.minSubtotal.toFixed(2).replace('.', ',')}.`);
    } else {
      discount = (subtotal * coupon.percent) / 100;
      couponCode = coupon.code;
    }
  }

  if (subtotal - discount + deliveryFee < 0) errors.push('Valor do pedido inválido.');

  // Frete grátis acima do valor mínimo de compra
  if (subtotal >= config.freeShippingAbove) deliveryFee = 0;

  return {
    errors,
    customerName,
    phone,
    deliveryMode,
    street: deliveryMode === 'entrega' ? String(body.delivery?.street || '').trim() : null,
    number: deliveryMode === 'entrega' ? String(body.delivery?.number || '').trim() : null,
    complement: deliveryMode === 'entrega' ? String(body.delivery?.complement || '').trim() : null,
    district,
    reference: deliveryMode === 'entrega' ? String(body.delivery?.reference || '').trim() : null,
    payment,
    changeFor,
    notes: String(body.notes || '').trim().slice(0, 300),
    couponCode,
    discount: Math.round(discount * 100) / 100,
    subtotal: Math.round(subtotal * 100) / 100,
    deliveryFee,
    total: Math.round((subtotal - discount + deliveryFee) * 100) / 100,
    items,
  };
}

function createOrder(calc) {
  const created = now();
  db.exec('BEGIN');
  try {
    const result = db
      .prepare(
        `INSERT INTO orders (customer_name, phone, delivery_mode, street, number, complement, district, reference,
          payment, change_for, notes, coupon, discount, subtotal, delivery_fee, total, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'novo', ?)`
      )
      .run(
        calc.customerName, calc.phone, calc.deliveryMode, calc.street, calc.number, calc.complement,
        calc.district, calc.reference, calc.payment, calc.changeFor, calc.notes, calc.couponCode,
        calc.discount, calc.subtotal, calc.deliveryFee, calc.total, created
      );

    const orderId = Number(result.lastInsertRowid);
    const code = 'NM-' + String(orderId).padStart(4, '0');
    db.prepare('UPDATE orders SET code = ? WHERE id = ?').run(code, orderId);

    const insertItem = db.prepare(
      'INSERT INTO order_items (order_id, product_id, name, unit_price, extras_json, qty) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const decreaseStock = db.prepare('UPDATE products SET stock = stock - ?, sold = sold + ? WHERE id = ?');
    for (const item of calc.items) {
      insertItem.run(orderId, item.product.id, item.product.name, item.unitPrice, JSON.stringify(item.extras), item.qty);
      decreaseStock.run(item.qty, item.qty, item.product.id);
    }

    db.prepare('INSERT INTO order_events (order_id, status, at) VALUES (?, ?, ?)').run(orderId, 'novo', created);
    db.exec('COMMIT');
    return db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/* ====================== Mensagem de WhatsApp ====================== */

const TZ = 'America/Sao_Paulo';
const brl = (n) => 'R$ ' + Number(n).toFixed(2).replace('.', ',');
const LINE = '━━━━━━━━━━━━━━━━━━';

function formatPhone(digits) {
  const d = onlyDigits(digits).replace(/^55(?=\d{10,11}$)/, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return digits;
}

// Data da entrega: o próximo sábado. Pedidos feitos de domingo até sábado no horário
// limite (cutoff, 09:00) valem para o sábado; depois do horário limite, vão para o
// sábado seguinte.
function nextDeliveryDate(createdIso) {
  const info = config.orderInfo || {};
  const weekday = Number.isInteger(info.deliveryWeekday) ? info.deliveryWeekday : 6;
  const [ch, cm] = String(info.cutoff || '09:00').split(':').map(Number);
  const cutoffMinutes = (ch || 0) * 60 + (cm || 0);
  const created = new Date(createdIso);
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(created);
  const [hh, mi] = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(created).split(':').map(Number);
  const [y, m, d] = ymd.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  let diff = (weekday - base.getUTCDay() + 7) % 7;
  // No próprio sábado, vale até o horário limite; depois vai para o sábado seguinte.
  if (diff === 0 && hh * 60 + mi > cutoffMinutes) diff = 7;
  base.setUTCDate(base.getUTCDate() + diff);
  const dd = String(base.getUTCDate()).padStart(2, '0');
  const mm = String(base.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

const PAYMENT_LABELS = {
  pix: 'Pix',
  cartao: 'Cartão na entrega/retirada',
  dinheiro: 'Dinheiro',
};

function buildWhatsAppMessage(order) {
  const info = config.orderInfo || {};
  const day = info.deliveryDay || 'Sábado';
  const when = new Date(order.created_at);
  const dateStr = when.toLocaleDateString('pt-BR', { timeZone: TZ });
  const timeStr = when.toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  const deliveryDate = nextDeliveryDate(order.created_at);

  const L = [];
  L.push('🍰 *NOVO PEDIDO — NM DOCERIA*');
  L.push(LINE);
  L.push(`🧾 *Pedido:* ${order.code}`);
  L.push(`📅 *Feito em:* ${dateStr} às ${timeStr}`);
  L.push('');

  L.push('👤 *CLIENTE*');
  L.push(`• Nome: ${order.customer_name}`);
  L.push(`• Telefone: ${formatPhone(order.phone)}`);
  L.push('');

  L.push('🛍️ *ITENS DO PEDIDO*');
  order.items.forEach((it, i) => {
    const sel = (it.extras || []).find((e) => e.flavor);
    L.push(`*${i + 1}.* ${it.qty}x ${it.name}`);
    if (sel) {
      L.push(`      Sabor: ${sel.flavor}`);
      if (sel.size) L.push(`      Tamanho: ${sel.size}`);
    }
    L.push(`      ${brl(it.unit_price)} cada`);
    L.push(`      *Subtotal do item: ${brl(it.unit_price * it.qty)}*`);
  });
  L.push('');

  L.push('💰 *RESUMO*');
  L.push(`• Produtos: ${brl(order.subtotal)}`);
  if (order.discount > 0) L.push(`• Desconto${order.coupon ? ` (${order.coupon})` : ''}: - ${brl(order.discount)}`);
  if (order.delivery_mode === 'entrega') {
    L.push(`• Entrega: ${order.delivery_fee > 0 ? brl(order.delivery_fee) : 'GRÁTIS 🎉'}`);
  }
  L.push(`✅ *TOTAL: ${brl(order.total)}*`);
  L.push('');

  if (order.delivery_mode === 'entrega') {
    const area = (config.deliveryAreas || []).find((a) => a.name === order.district);
    L.push('🚚 *ENTREGA*');
    L.push(`• Região: ${order.district}`);
    const addr = [order.street, order.number].filter(Boolean).join(', ');
    L.push(`• Endereço: ${addr}${order.complement ? ` — ${order.complement}` : ''}`);
    if (order.reference) L.push(`• Referência: ${order.reference}`);
    L.push(`• Data: *${day}, ${deliveryDate}*`);
    if (area && area.time) L.push(`• Horário: *${area.time}*`);
  } else {
    L.push('🏪 *RETIRADA NA LOJA*');
    if (config.address) L.push(`• Local: ${config.address}`);
    L.push(`• Data: *${day}, ${deliveryDate}*`);
    L.push(`• Horário: *a partir das ${info.pickupFrom || '12:00'}*`);
  }
  L.push('');

  L.push('💳 *PAGAMENTO*');
  L.push(`• Forma: ${PAYMENT_LABELS[order.payment] || order.payment}`);
  if (order.payment === 'dinheiro') {
    const troco = String(order.change_for || '').trim();
    L.push(`• Troco: ${troco ? (/r\$/i.test(troco) ? troco : `para R$ ${troco}`) : 'não precisa'}`);
  }

  if (order.notes) {
    L.push('');
    L.push('📝 *OBSERVAÇÕES*');
    L.push(order.notes);
  }

  L.push('');
  L.push(LINE);
  L.push('Aguardo a confirmação do pedido! 💗');
  return L.join('\n');
}

function whatsappUrlFor(message) {
  return `https://wa.me/${onlyDigits(config.whatsapp)}?text=${encodeURIComponent(message)}`;
}

/* ====================== Rotas da API ====================== */

async function handleApi(req, res, url) {
  const route = url.pathname;
  const method = req.method;

  // Config pública da loja
  if (route === '/api/config' && method === 'GET') {
    const { adminPassword, ...publicConfig } = config;
    return json(res, 200, publicConfig);
  }

  // Catálogo
  if (route === '/api/products' && method === 'GET') {
    const products = db
      .prepare('SELECT id, name, description, price, unit, category, tag, img, rating, stock, sold, sizes_json, flavors_json FROM products WHERE active = 1 ORDER BY sold DESC, name ASC')
      .all()
      .map(({ sizes_json, flavors_json, ...p }) => ({
        ...p,
        sizes: JSON.parse(sizes_json || '[]'),
        flavors: JSON.parse(flavors_json || '[]'),
      }));
    return json(res, 200, { products });
  }

  // Criar pedido
  if (route === '/api/orders' && method === 'POST') {
    let body;
    try {
      body = await readBody(req);
    } catch (e) {
      return json(res, 400, { error: 'Requisição inválida.' });
    }
    const calc = computeOrder(body);
    if (calc.errors.length > 0) return json(res, 400, { error: calc.errors[0], errors: calc.errors });

    const order = orderWithItems(createOrder(calc));
    const whatsappMessage = buildWhatsAppMessage(order);
    return json(res, 201, { order, whatsappMessage, whatsappUrl: whatsappUrlFor(whatsappMessage) });
  }

  // Meus pedidos (por telefone)
  if (route === '/api/orders/lookup' && method === 'GET') {
    const phone = onlyDigits(url.searchParams.get('phone'));
    if (phone.length < 10) return json(res, 400, { error: 'Informe o celular com DDD.' });
    const orders = db
      .prepare('SELECT * FROM orders WHERE phone = ? ORDER BY id DESC LIMIT 50')
      .all(phone)
      .map((o) => {
        const full = orderWithItems(o);
        return {
          code: full.code,
          status: full.status,
          total: full.total,
          created_at: full.created_at,
          itemCount: full.items.reduce((s, i) => s + i.qty, 0),
        };
      });
    return json(res, 200, { orders });
  }

  // Acompanhar pedido pelo código
  if (route.startsWith('/api/orders/') && method === 'GET') {
    const code = decodeURIComponent(route.slice('/api/orders/'.length)).toUpperCase();
    const order = db.prepare('SELECT * FROM orders WHERE code = ?').get(code);
    if (!order) return json(res, 404, { error: 'Pedido não encontrado.' });
    return json(res, 200, { order: orderWithItems(order) });
  }

  // Login admin
  if (route === '/api/admin/login' && method === 'POST') {
    let body;
    try {
      body = await readBody(req);
    } catch {
      return json(res, 400, { error: 'Requisição inválida.' });
    }
    if (!config.adminPassword) {
      return json(res, 503, { error: 'A senha administrativa ainda não foi configurada no servidor.' });
    }
    if (String(body.password || '') !== config.adminPassword) {
      return json(res, 401, { error: 'Senha incorreta.' });
    }
    const token = crypto.randomBytes(24).toString('hex');
    tokens.add(token);
    return json(res, 200, { token });
  }

  if (route === '/api/admin/logout' && method === 'POST') {
    if (!isAuthed(req)) return json(res, 401, { error: 'Não autorizado.' });
    tokens.delete(getAuthToken(req));
    return json(res, 200, { ok: true });
  }

  // Configuração da loja (admin)
  if (route === '/api/admin/config' && method === 'GET') {
    if (!isAuthed(req)) {
      return json(res, 200, { configured: Boolean(config.adminPassword), authenticated: false });
    }
    const { adminPassword, ...safe } = config;
    return json(res, 200, { configured: true, authenticated: true, ...safe });
  }

  if (route === '/api/admin/config' && (method === 'PUT' || method === 'PATCH')) {
    if (!isAuthed(req)) return json(res, 401, { error: 'Não autorizado.' });
    let body;
    try {
      body = await readBody(req);
    } catch {
      return json(res, 400, { error: 'Requisição inválida.' });
    }
    const EDITABLE = [
      'storeName', 'slogan', 'whatsapp', 'instagram', 'email', 'address', 'hours',
      'freeShippingAbove', 'orderInfo', 'schedule', 'deliveryAreas', 'coupons', 'extras', 'payments',
    ];
    for (const key of EDITABLE) {
      if (body[key] !== undefined) config[key] = body[key];
    }
    if (body.whatsapp !== undefined) config.whatsapp = onlyDigits(body.whatsapp);
    saveConfig();
    const { adminPassword, ...safe } = config;
    return json(res, 200, { ok: true, config: safe });
  }

  // Pedidos (admin)
  if (route === '/api/admin/orders' && method === 'GET') {
    if (!isAuthed(req)) return json(res, 401, { error: 'Não autorizado.' });
    const orders = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 200').all().map(orderWithItems);
    return json(res, 200, { orders });
  }

  // Atualizar status (admin)
  const statusMatch = route.match(/^\/api\/admin\/orders\/([A-Za-z0-9-]+)$/);
  if (statusMatch && method === 'PATCH') {
    if (!isAuthed(req)) return json(res, 401, { error: 'Não autorizado.' });
    const ALLOWED = ['novo', 'confirmado', 'preparo', 'saiu', 'entregue', 'cancelado'];
    let body;
    try {
      body = await readBody(req);
    } catch {
      return json(res, 400, { error: 'Requisição inválida.' });
    }
    const status = String(body.status || '');
    if (!ALLOWED.includes(status)) return json(res, 400, { error: 'Status inválido.' });
    const order = db.prepare('SELECT * FROM orders WHERE code = ?').get(statusMatch[1].toUpperCase());
    if (!order) return json(res, 404, { error: 'Pedido não encontrado.' });
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, order.id);
    db.prepare('INSERT INTO order_events (order_id, status, at) VALUES (?, ?, ?)').run(order.id, status, now());
    return json(res, 200, { order: orderWithItems(db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id)) });
  }

  return json(res, 404, { error: 'Rota não encontrada.' });
}

/* ====================== Arquivos estáticos ====================== */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, url) {
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return json(res, 400, { error: 'URL inválida.' });
  }

  if (pathname === '/') pathname = '/index.html';
  else if (pathname === '/admin' || pathname === '/admin/') pathname = '/admin.html';

  const filePath = path.normalize(path.join(ROOT, pathname));

  // Bloqueia acesso a dados internos e fora da pasta do projeto
  if (!filePath.startsWith(ROOT) || filePath.startsWith(DATA_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Página não encontrada.');
    }
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(content);
  });
}

/* ====================== Servidor ====================== */

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return await handleApi(req, res, url);
    }
    if (req.method !== 'GET') {
      res.writeHead(405);
      return res.end('Method Not Allowed');
    }
    serveStatic(req, res, url);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) json(res, 500, { error: 'Erro interno do servidor.' });
  }
});

server.listen(PORT, () => {
  console.log('');
  console.log(`  ♥  ${config.storeName} — loja no ar!`);
  console.log(`     Loja:   http://localhost:${PORT}`);
  console.log(`     Admin:  http://localhost:${PORT}/admin`);
  if (onlyDigits(config.whatsapp).startsWith('5500000000000')) {
    console.warn('     ATENÇÃO: troque o número do WhatsApp em DEFAULT_CONFIG (campo whatsapp).');
  }
  if (!config.adminPassword) {
    console.warn('     Configure a variável ADMIN_PASSWORD para liberar o painel administrativo.');
  }
  console.log('');
  if (AUTO_OPEN) {
    exec(`start http://localhost:${PORT}`);
  }
});