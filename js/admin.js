'use strict';

const app = document.querySelector('#admin-app');
const toastElement = document.querySelector('#admin-toast');
const statusLabels = {
  novo: 'Pedido recebido',
  confirmado: 'Pedido confirmado',
  preparo: 'Em preparo',
  saiu: 'Saiu para entrega',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};
const statusFlow = ['novo', 'confirmado', 'preparo', 'saiu', 'entregue', 'cancelado'];
const paymentLabels = {
  pix: 'Pix',
  cartao: 'Cartão na entrega',
  dinheiro: 'Dinheiro',
};

let token = sessionStorage.getItem('nm_admin_token') || '';
let orders = [];
let storeConfig = null;
let toastTimer;

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[char]));

const money = (value) => Number(value).toLocaleString('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function showToast(message, isError = false) {
  toastElement.textContent = message;
  toastElement.classList.toggle('toast--error', isError);
  toastElement.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastElement.classList.remove('is-visible'), 2800);
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a solicitação.');
  return data;
}

function renderLogin(error = '') {
  app.innerHTML = `
    <div style="max-width:440px;margin:30px auto 0">
      <form class="panel" id="admin-login">
        <h1 class="page__title" style="font-size:1.6rem;margin-bottom:8px">Área administrativa</h1>
        <p class="page__sub">Acesso restrito à pessoa responsável pela loja.</p>
        <div class="field">
          <label for="admin-password">Senha de acesso</label>
          <input type="password" id="admin-password" name="password" autocomplete="current-password" required>
        </div>
        <p class="admin-login-error" id="admin-error" role="alert">${escapeHtml(error)}</p>
        <button class="btn btn--primary btn--full" type="submit">Entrar</button>
      </form>
    </div>`;
  app.querySelector('#admin-password').focus();
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function renderSchedulePanel() {
  const op = storeConfig?.operatingSchedule || {
    title: 'Dias e horários de funcionamento e entrega',
    message: '',
  };

  return `
    <form class="panel" id="admin-schedule-form" style="margin-bottom:24px">
      <h2 class="panel__title">Dias e horários de funcionamento e entrega</h2>
      <p class="page__sub" style="margin-bottom:14px">Edite abaixo a mensagem exibida na tela de início da loja.</p>
      <div class="field">
        <label for="schedule-title">Título da tabela</label>
        <input type="text" id="schedule-title" value="${escapeHtml(op.title)}" maxlength="120" required>
      </div>
      <div class="field">
        <label for="schedule-message">Mensagem de dias e horários</label>
        <textarea id="schedule-message" rows="4" maxlength="1000" placeholder="Ex.: Funcionamos de segunda a sábado, das 09h às 18h. Entregas a partir das 14h." required>${escapeHtml(op.message)}</textarea>
      </div>
      <button class="btn btn--primary btn--sm" type="submit" id="save-schedule-btn">Salvar horários na tela inicial</button>
    </form>`;
}

function renderDashboard() {
  const headerHTML = `
    <div class="admin-head">
      <div><h1 class="page__title">Painel da loja</h1><p class="page__sub" style="margin-bottom:0">Gerencie os horários da tela inicial e o status dos pedidos.</p></div>
      <div class="admin-actions">
        <button class="btn btn--ghost btn--sm" data-action="refresh">Atualizar</button>
        <button class="btn btn--ghost btn--sm" data-action="logout">Sair</button>
      </div>
    </div>
    ${renderSchedulePanel()}`;

  if (orders.length === 0) {
    app.innerHTML = `
      ${headerHTML}
      <div class="empty"><strong>Nenhum pedido ainda</strong>Os pedidos feitos na loja pública aparecerão aqui.</div>`;
    return;
  }

  app.innerHTML = `
    ${headerHTML}
    <h2 class="panel__title" style="margin-bottom:14px">Pedidos da loja</h2>
    <div id="admin-orders">
      ${orders.map((order) => {
    const items = order.items.map((item) =>
      `${item.qty}x ${escapeHtml(item.name)}${(item.extras || []).length
        ? ` <span>(+ ${item.extras.map((extra) => escapeHtml(extra.name)).join(', ')})</span>`
        : ''}`).join(' · ');
    const address = order.delivery_mode === 'entrega'
      ? `${escapeHtml(order.street)}, ${escapeHtml(order.number)}${order.complement ? ` — ${escapeHtml(order.complement)}` : ''} · ${escapeHtml(order.district)}${order.reference ? ` · Ref: ${escapeHtml(order.reference)}` : ''}`
      : 'Retirada no local';

    return `
      <article class="admin-order">
        <div class="admin-order__top">
          <span class="admin-order__code">${escapeHtml(order.code)}</span>
          <span class="status-chip status-chip--${escapeHtml(order.status)}">${statusLabels[order.status] || escapeHtml(order.status)}</span>
        </div>
        <div class="admin-order__customer"><strong>${escapeHtml(order.customer_name)}</strong> · ${escapeHtml(order.phone)} · ${formatDate(order.created_at)}</div>
        <div class="admin-order__items">${items}</div>
        <div class="admin-order__address">${address}</div>
        <div class="admin-order__totals">
          <span>Subtotal ${money(order.subtotal)}</span>
          ${order.discount > 0 ? `<span>Desconto −${money(order.discount)}</span>` : ''}
          <span>Entrega ${order.delivery_fee === 0 ? 'grátis' : money(order.delivery_fee)}</span>
          <span><strong>Total ${money(order.total)}</strong></span>
          <span>${paymentLabels[order.payment] || escapeHtml(order.payment)}${order.change_for ? ` (troco: ${escapeHtml(order.change_for)})` : ''}</span>
        </div>
        ${order.notes ? `<div class="admin-order__address">Observações: ${escapeHtml(order.notes)}</div>` : ''}
        <div class="status-actions">
          ${statusFlow.map((status) => `
            <button class="${order.status === status ? 'is-current' : ''}" data-action="status" data-code="${escapeHtml(order.code)}" data-status="${status}">${statusLabels[status]}</button>
          `).join('')}
        </div>
      </article>`;
  }).join('')}
    </div>`;
}

async function loadAdminData() {
  try {
    const [ordersData, configData] = await Promise.all([
      api('/api/admin/orders'),
      api('/api/admin/config'),
    ]);
    orders = ordersData.orders;
    storeConfig = configData;
    renderDashboard();
  } catch (error) {
    if (/não autorizado|autorizado/i.test(error.message)) {
      token = '';
      sessionStorage.removeItem('nm_admin_token');
      renderLogin('Sua sessão expirou. Entre novamente.');
      return;
    }
    app.innerHTML = `<div class="empty"><strong>Erro ao carregar o painel</strong>${escapeHtml(error.message)}</div>`;
  }
}

async function saveSchedule() {
  const btn = app.querySelector('#save-schedule-btn');
  const title = app.querySelector('#schedule-title').value.trim();
  const message = app.querySelector('#schedule-message').value.trim();

  if (!message) {
    showToast('Digite a mensagem de dias e horários.', true);
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Salvando...';

  try {
    const data = await api('/api/admin/config', {
      method: 'PUT',
      body: JSON.stringify({
        operatingSchedule: { title, message },
      }),
    });
    storeConfig = data.config;
    renderDashboard();
    showToast('Horários atualizados na tela inicial!');
  } catch (error) {
    showToast(error.message, true);
    btn.disabled = false;
    btn.textContent = 'Salvar horários na tela inicial';
  }
}

async function login(password) {
  try {
    const data = await api('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    token = data.token;
    sessionStorage.setItem('nm_admin_token', token);
    await loadAdminData();
  } catch (error) {
    renderLogin(error.message);
  }
}

async function updateStatus(code, status) {
  try {
    await api(`/api/admin/orders/${encodeURIComponent(code)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    const order = orders.find((item) => item.code === code);
    if (order) order.status = status;
    renderDashboard();
    showToast(`Pedido ${code}: ${statusLabels[status]}`);
  } catch (error) {
    showToast(error.message, true);
  }
}

async function logout() {
  try {
    await api('/api/admin/logout', { method: 'POST' });
  } catch (error) {
    showToast(`Sessão encerrada neste aparelho. ${error.message}`, true);
  } finally {
    token = '';
    orders = [];
    storeConfig = null;
    sessionStorage.removeItem('nm_admin_token');
    renderLogin();
  }
}

app.addEventListener('submit', (event) => {
  if (event.target.id === 'admin-login') {
    event.preventDefault();
    login(app.querySelector('#admin-password').value);
    return;
  }
  if (event.target.id === 'admin-schedule-form') {
    event.preventDefault();
    saveSchedule();
  }
});

app.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'refresh') loadAdminData();
  if (button.dataset.action === 'logout') logout();
  if (button.dataset.action === 'status') updateStatus(button.dataset.code, button.dataset.status);
});

if (token) {
  loadAdminData();
} else {
  renderLogin();
}