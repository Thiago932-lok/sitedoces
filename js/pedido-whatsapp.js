/* ============================================================
   NM Doceria — sacola com pedido direto pelo WhatsApp
   Carregue DEPOIS do app.js.
   O cliente monta a sacola normalmente. Na sacola, o botão
   "Pedir pelo WhatsApp" abre a conversa com todos os itens,
   sem formulário. Para voltar ao fluxo antigo (formulário +
   acompanhamento), remova este arquivo do index.html.
   ============================================================ */
(function () {
  'use strict';

  // Esconde só o "Encomendas" (acompanhamento), que não é mais usado.
  var style = document.createElement('style');
  style.textContent =
    '.nav__link[data-nav="/pedidos"],.bottom-nav__item[data-nav="/pedidos"]{display:none!important}';
  document.head.appendChild(style);

  // Troca o texto do botão "Continuar" da sacola.
  var LABEL = 'Pedir pelo WhatsApp';
  function relabel() {
    var btn = document.querySelector('[data-action="to-step2"]');
    if (btn && btn.textContent !== LABEL) btn.textContent = LABEL;
  }
  var appEl = document.getElementById('app');
  if (appEl) new MutationObserver(relabel).observe(appEl, { childList: true, subtree: true });
  relabel();

  // Clique no botão da sacola: abre o WhatsApp direto com todos os itens.
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-action="to-step2"]');
    if (!btn) return;
    e.preventDefault();
    e.stopImmediatePropagation();

    var items = cartDetailed();
    if (!items.length) { toast('Sua sacola está vazia.', true); return; }

    var lines = ['Olá! Vim pelo site da NM Doceria e quero fazer um pedido:', ''];
    items.forEach(function (it) {
      var flavor = it.selection.flavor;
      var flavorLabel = flavor.detail ? flavor.name + ' (' + flavor.detail + ')' : flavor.name;
      lines.push('🍰 ' + it.qty + 'x ' + it.product.name);
      lines.push('• Sabor: ' + flavorLabel);
      lines.push('• Tamanho: ' + it.selection.size.name);
      lines.push('• Valor: ' + money(it.subtotal));
      lines.push('');
    });

    lines.push('Subtotal: ' + money(cartSubtotal()));
    if (state.coupon) {
      lines.push('Cupom ' + state.coupon.code + ': -' + money(discountValue()));
    }
    lines.push('*TOTAL: ' + money(cartSubtotal() - discountValue()) + '*');
    lines.push('');
    lines.push('Pode me passar os detalhes de entrega ou retirada? 💗');

    var number = String(state.config.whatsapp).replace(/\D/g, '');
    var url = 'https://wa.me/' + number + '?text=' + encodeURIComponent(lines.join('\n'));
    var win = window.open(url, '_blank');
    if (!win) window.location.href = url;
    toast('Abrindo o WhatsApp com o seu pedido ♥');
  }, true);
})();