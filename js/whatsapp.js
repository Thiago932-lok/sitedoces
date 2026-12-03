/* ============================================================
   NM Doceria — envio do pedido por WhatsApp
   Este arquivo observa a criação do pedido (POST /api/orders).
   Quando o servidor confirma, abre o WhatsApp com a mensagem pronta
   e mostra um botão caso o navegador bloqueie a abertura automática.
   Carregue ANTES do app.js.
   ============================================================ */
(function () {
  'use strict';

  var originalFetch = window.fetch;
  if (!originalFetch) return;

  window.fetch = function (input, init) {
    var promise = originalFetch.apply(this, arguments);
    try {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      if (method === 'POST' && /\/api\/orders\/?$/.test(url.split('?')[0])) {
        promise.then(function (res) {
          if (res.status !== 201) return;
          res.clone().json().then(function (data) {
            if (data && data.order && data.whatsappUrl) {
              sendToWhatsApp(data.order.code, data.whatsappUrl);
            }
          }).catch(function () {});
        }).catch(function () {});
      }
    } catch (e) { /* nunca atrapalha o pedido */ }
    return promise;
  };

  function sendToWhatsApp(code, waUrl) {
    var opened = null;
    try { opened = window.open(waUrl, '_blank'); } catch (e) { opened = null; }
    showConfirmation(code, waUrl, !!opened);
  }

  function showConfirmation(code, waUrl, autoOpened) {
    var old = document.getElementById('wa-confirm');
    if (old) old.remove();

    var overlay = document.createElement('div');
    overlay.id = 'wa-confirm';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(82,21,26,.55);font-family:Nunito,sans-serif';

    var box = document.createElement('div');
    box.style.cssText = 'background:#FFF4F5;border-radius:20px;max-width:380px;width:100%;padding:28px 24px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.25);color:#52151A';

    var title = document.createElement('h2');
    title.style.cssText = 'margin:0 0 8px;font-family:"Playfair Display",serif;font-size:1.4rem;color:#A20222';
    title.textContent = 'Pedido ' + code + ' criado!';

    var text = document.createElement('p');
    text.style.cssText = 'margin:0 0 20px;line-height:1.5;font-size:.95rem';
    text.textContent = autoOpened
      ? 'Abrimos o WhatsApp com o seu pedido pronto. É só tocar em enviar. Se não abriu, use o botão abaixo.'
      : 'Falta só um passo: toque no botão abaixo para enviar o pedido pelo WhatsApp.';

    var btn = document.createElement('a');
    btn.href = waUrl;
    btn.target = '_blank';
    btn.rel = 'noopener';
    btn.textContent = 'Enviar pedido pelo WhatsApp';
    btn.style.cssText = 'display:block;background:#25D366;color:#fff;text-decoration:none;font-weight:700;padding:14px 18px;border-radius:999px;margin-bottom:10px';

    var close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Fechar';
    close.style.cssText = 'background:none;border:0;color:#A20222;font-weight:600;cursor:pointer;padding:8px;font-size:.95rem';
    close.addEventListener('click', function () { overlay.remove(); });

    box.appendChild(title);
    box.appendChild(text);
    box.appendChild(btn);
    box.appendChild(close);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  }
})();