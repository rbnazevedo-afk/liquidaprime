'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const digits = (s) => String(s ?? '').replace(/\D/g, '');

const store = {
  get(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* navegação privada sem armazenamento */ } },
};

async function api(path, body) {
  let res;
  try {
    res = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch { throw new Error('Sem conexão. Confira sua internet e tente de novo.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Algo deu errado. Tente de novo.'), { status: res.status });
  return data;
}

// Topo fixo no computador: o logo diminui ao rolar a página, para sobrar espaço para os produtos.
const topBar = $('.top');
if (topBar) {
  const shrink = () => {
    if (scrollY > 120) topBar.classList.add('encolhido');
    else if (scrollY < 40) topBar.classList.remove('encolhido');
  };
  addEventListener('scroll', shrink, { passive: true });
  shrink();
}

let toastTimer;
function toast(message, link) {
  const t = $('.toast');
  t.innerHTML = esc(message) + (link ? `<a href="${esc(link[0])}">${esc(link[1])}</a>` : '');
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 4000);
}

// ---------- Carrinho no navegador: só código da opção e quantidade ----------
const cart = {
  items: () => store.get('carrinho', []).filter((i) => i && i.v && i.q > 0),
  save(items) { store.set('carrinho', items); this.badge(); },
  add(v, q) {
    const items = this.items();
    const found = items.find((i) => i.v === v);
    if (found) found.q = Math.min(10, found.q + q); else items.push({ v, q });
    this.save(items);
  },
  set(v, q) { this.save(this.items().map((i) => (i.v === v ? { v, q } : i)).filter((i) => i.q > 0)); },
  badge() {
    const n = this.items().reduce((s, i) => s + i.q, 0);
    const b = $('.cart-n');
    if (b) { b.textContent = n; b.hidden = !n; }
  },
};
cart.badge();
addEventListener('storage', () => cart.badge());

// ---------- Favoritos ----------
const favs = () => store.get('favoritos', []);
function paintFavs() {
  const set = new Set(favs());
  $$('[data-fav]').forEach((b) => b.setAttribute('aria-pressed', set.has(Number(b.dataset.fav))));
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-fav]');
  if (!b) return;
  const id = Number(b.dataset.fav);
  const had = favs().includes(id);
  store.set('favoritos', had ? favs().filter((x) => x !== id) : [id, ...favs()].slice(0, 48));
  paintFavs();
  toast(had ? 'Removido dos favoritos.' : 'Salvo nos favoritos.', had ? null : ['/favoritos', 'Ver favoritos']);
});
paintFavs();

const favPage = $('[data-favs]');
if (favPage) {
  const ids = favs();
  const empty = () => { $('.empty', favPage).hidden = false; };
  if (!ids.length) empty();
  else api(`/api/cards?ids=${ids.join(',')}`).then((r) => { if (!r.ids.length) return empty(); $('.grid', favPage).outerHTML = r.html; paintFavs(); }).catch((e) => toast(e.message));
}

const recent = $('[data-recent]');
if (recent) {
  const ids = store.get('vistos', []).slice(0, 4);
  if (ids.length) api(`/api/cards?ids=${ids.join(',')}`).then((r) => { if (r.ids.length) { $('.grid', recent).outerHTML = r.html; recent.hidden = false; paintFavs(); } }).catch(() => {});
}

// ---------- Busca com sugestões ----------
const search = $('.search');
if (search) {
  const input = $('input', search);
  const box = $('.suggest', search);
  let timer;
  let last = 0;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const turn = ++last;
    timer = setTimeout(async () => {
      const q = input.value.trim();
      const items = q.length < 2 ? [] : await api(`/api/sugestoes?q=${encodeURIComponent(q)}`).catch(() => []);
      if (turn !== last) return;
      box.innerHTML = items.map((p) => `<a href="/p/${esc(p.slug)}"><img src="${esc(p.image || '/icone.svg')}" alt="" width="44" height="44"><span>${esc(p.name)}</span><b>${brl(p.price)}</b></a>`).join('');
      box.hidden = !items.length;
    }, 180);
  });
  search.addEventListener('keydown', (e) => {
    const links = $$('a', box);
    if (e.key === 'Escape') { box.hidden = true; input.focus(); }
    if (box.hidden || !links.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const at = links.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
    (links[at] ?? input).focus();
  });
  document.addEventListener('click', (e) => { if (!search.contains(e.target)) box.hidden = true; });
}

const filters = $('[data-filters]');
if (filters) {
  // No celular os filtros abrem num painel que sobe de baixo: só aplicam no botão "Ver produtos".
  // No computador ficam sempre à esquerda e cada escolha já filtra.
  const fbox = $('[data-fbox]', filters);
  const phone = matchMedia('(max-width: 900px)');
  // No computador, Para quem, Marca e Preço já vêm abertos (data-wide); no celular o painel abre fechado.
  const fit = () => {
    if (fbox) fbox.open = !phone.matches;
    if (!phone.matches) $$('.fsec[data-wide]', filters).forEach((d) => { d.open = true; });
  };
  fit();
  phone.addEventListener('change', fit);
  $('[data-fclose]', filters)?.addEventListener('click', () => { fbox.open = false; });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && phone.matches && fbox?.open) fbox.open = false; });
  // Celular: o botão do painel diz quantos perfumes vão aparecer ("Ver 14 produtos") a cada escolha.
  const see = $('[data-fsee]', filters);
  let asked = 0;
  const recount = async () => {
    const n = ++asked;
    const params = new URLSearchParams([...new FormData(filters)].filter(([, v]) => v !== ''));
    params.delete('pagina');
    try {
      const page = await (await fetch(`${location.pathname}?${params}`)).text();
      const total = Number(page.match(/data-total="(\d+)"/)?.[1]);
      if (n === asked && see && Number.isFinite(total)) see.textContent = `Ver ${total} ${total === 1 ? 'produto' : 'produtos'}`;
    } catch { /* sem internet: o botão continua com o número anterior */ }
  };
  filters.addEventListener('change', (e) => {
    if (phone.matches && e.target.closest('.fsheet')) { recount(); return; }
    if (e.target.matches('select, [type=checkbox], [type=radio]')) filters.requestSubmit();
  });
  // Campo "Buscar marca": esconde as opções que não combinam com o que foi digitado (sem acento e sem maiúscula).
  const plain = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  $$('[data-ffind]', filters).forEach((find) => {
    const opts = $$('.opt', find.nextElementSibling);
    find.addEventListener('input', () => {
      const q = plain(find.value.trim());
      opts.forEach((o) => { o.hidden = Boolean(q) && !plain(o.textContent).includes(q) && !$('input', o).checked; });
    });
    find.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  });
  filters.addEventListener('submit', () => $$('input, select', filters).forEach((i) => { if (!i.value) i.disabled = true; }));
  addEventListener('pageshow', () => $$('input, select', filters).forEach((i) => { i.disabled = false; }));
}

// ---------- Máscaras ----------
const MASKS = {
  cep: (d) => d.slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2'),
  cpf: (d) => d.slice(0, 11).replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2').replace(/(\.\d{3})(\d{1,2})$/, '$1-$2'),
  phone: (d) => d.slice(0, 11).replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4,5})(\d{4})$/, '$1-$2'),
};
document.addEventListener('input', (e) => {
  const mask = MASKS[e.target.dataset?.mask ?? (e.target.name === 'cep' ? 'cep' : '')];
  if (mask && e.inputType !== 'deleteContentBackward') e.target.value = mask(digits(e.target.value));
});

const shipText = (s) => (s.options?.length > 1
  ? `Para ${s.uf}: ${s.options.map((o) => `${o.name} ${o.price ? brl(o.price) : 'grátis'} (até ${o.days} dias úteis)`).join(', ')}`
  : `${s.price ? brl(s.price) : 'Frete grátis'} para ${s.uf}, em até ${s.days} dias úteis`);
// Opções de envio (PAC, SEDEX, Mini Envios) para a pessoa escolher; a escolha fica guardada.
const shipChoice = () => store.get('frete', '');
const shipOptionsHtml = (s) => (s?.options?.length > 1 ? `<fieldset class="ship-opts"><legend>Forma de envio</legend>${s.options.map((o) => `<label><input type="radio" name="ship" value="${o.service}" ${o.service === s.service ? 'checked' : ''}> ${esc(o.name)}: ${o.price ? brl(o.price) : 'grátis'}, até ${o.days} dias úteis</label>`).join('')}</fieldset>` : '');

// ---------- Página do produto ----------
const product = $('[data-product]');
if (product) {
  const id = Number(product.dataset.product);
  store.set('vistos', [id, ...store.get('vistos', []).filter((x) => x !== id)].slice(0, 12));
  $$('[data-thumb]').forEach((b) => b.addEventListener('click', () => {
    $('#foto').src = b.dataset.thumb;
    $$('[data-thumb]').forEach((x) => x.removeAttribute('aria-current'));
    b.setAttribute('aria-current', 'true');
  }));
  const form = $('[data-buy]');
  const note = $('[data-stock-note]');
  const refresh = () => {
    const v = $('input[name=v]:checked', form);
    if (!v) return;
    const stock = Number(v.dataset.stock);
    // Cada tamanho tem seu preço: troca o preço mostrado (e o da barra fixa no celular).
    const box = $('[data-price-box]');
    if (box && v.dataset.priceHtml) {
      box.innerHTML = v.dataset.priceHtml;
      const bar = $('.buybar strong');
      if (bar) {
        bar.textContent = $('strong', box).textContent;
        $('.buybar small:not(.bar-pay)')?.remove();
        const pay = $('.buybar .bar-pay'), pix = $('.terms b', box);
        if (pay && pix) pay.textContent = pix.textContent.replace(/ \(.*\)$/, '');
      }
    }
    note.textContent = stock <= 3 ? (stock === 1 ? 'Última unidade' : `Restam ${stock} unidades`) : '';
    $$('option', form).forEach((o) => { o.disabled = Number(o.value) > stock; });
    if (Number(form.q.value) > stock) form.q.value = String(stock);
  };
  form?.addEventListener('change', refresh);
  if (form) refresh();
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('input[name=v]:checked', form);
    if (!v) { note.textContent = 'Escolha um tamanho para continuar.'; form.scrollIntoView({ block: 'center' }); return; }
    cart.add(Number(v.value), Number(form.q.value));
    if (e.submitter?.name === 'go') location.href = '/checkout';
    else toast('Produto no carrinho.', ['/carrinho', 'Ver carrinho']);
  });
  $('[data-buybar]')?.addEventListener('click', () => form.requestSubmit($('[name=go]', form)));
  // Barra de compra no celular: aparece quando os botões de compra estão fora da tela.
  const buybar = $('.buybar'), buyBtns = form && $('.buy-btns', form);
  if (buybar && buyBtns && 'IntersectionObserver' in window) {
    // Fica visível sempre que os botões de compra estão fora da tela, também ao abrir a página no celular
    // (antes só depois de rolar além deles). Sem tamanho escolhido, a compra pede o tamanho e rola até ele.
    new IntersectionObserver(([e]) => buybar.classList.toggle('on', !e.isIntersecting)).observe(buyBtns);
  } else buybar?.classList.add('on');
  $('[data-share]').addEventListener('click', async () => {
    const data = { title: document.title, url: location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(data.url); toast('Link copiado.'); }
    } catch { /* a pessoa fechou a janela de compartilhar */ }
  });
  const ship = $('[data-ship]');
  ship.cep.value = store.get('cep', '');
  ship.addEventListener('submit', async (e) => {
    e.preventDefault();
    const out = $('p', ship);
    try {
      const v = form && $('input[name=v]:checked', form);
      const r = await api(`/api/frete?cep=${digits(ship.cep.value)}&total=${ship.dataset.ship}${v ? `&v=${v.value}&q=${form.q.value}` : ''}`);
      store.set('cep', ship.cep.value);
      out.className = ''; out.textContent = shipText(r);
    } catch (err) { out.className = 'err'; out.textContent = err.message; }
  });
}

function totalsHtml(q, withShipping = true) {
  return `<dl><div><dt>Produtos</dt><dd>${brl(q.subtotal)}</dd></div>
    ${q.couponValue ? `<div class="ok-text"><dt>Cupom ${esc(q.coupon.code)}</dt><dd>-${brl(q.couponValue)}</dd></div>` : ''}
    ${q.pixValue ? `<div class="ok-text"><dt>Desconto no Pix</dt><dd>-${brl(q.pixValue)}</dd></div>` : ''}
    ${withShipping ? `<div><dt>Frete</dt><dd>${q.shipping ? (q.shipping.price ? brl(q.shipping.price) : 'Grátis') : 'Informe o CEP'}</dd></div>` : ''}
    <div class="tot"><dt>Total</dt><dd>${brl(q.total)}</dd></div></dl>`;
}

// Em qualquer erro do carrinho ou da compra, mostra o botão do WhatsApp com o erro e os itens já escritos.
const waShow = (root, error, lines = []) => {
  const btn = $('[data-wa-btn]', root);
  if (!btn) return;
  const items = lines.map((l) => `${l.qty}x ${l.name} (${l.label})`).join(', ');
  const text = `Olá! Tentei comprar pelo site e não consegui finalizar.${items ? ` Itens: ${items}.` : ''} Aviso que apareceu: ${error}`;
  btn.href = `${btn.href.split('?')[0]}?text=${encodeURIComponent(text)}`;
  btn.hidden = false;
};
const waHide = (root) => { const btn = $('[data-wa-btn]', root); if (btn) btn.hidden = true; };

// ---------- Carrinho ----------
const cartPage = $('[data-cart]');
if (cartPage) {
  const body = $('[data-cart-body]');
  const draw = async () => {
    const items = cart.items();
    const empty = '<div class="empty"><h2>Seu carrinho está vazio</h2><p>Os produtos que você adicionar aparecem aqui.</p><a class="btn dark" href="/ofertas">Ver ofertas</a></div>';
    if (!items.length) { body.innerHTML = empty; return; }
    let q;
    try { q = await api('/api/carrinho', { items, cep: store.get('cep', ''), coupon: store.get('cupom', ''), ship: shipChoice() }); waHide(cartPage); } catch (e) {
      waShow(cartPage, e.message);
      body.innerHTML = `<p class="err">${esc(e.message)}</p><button class="btn line" data-retry>Tentar de novo</button>`;
      $('[data-retry]').addEventListener('click', draw);
      return;
    }
    if (!q.lines.length) { cart.save([]); body.innerHTML = `<p>Os produtos que estavam aqui saíram da loja.</p>${empty}`; return; }
    if (q.lines.length !== items.length) cart.save(q.lines.map((l) => ({ v: l.variant_id, q: l.wanted })));
    body.innerHTML = `<div class="cart-grid"><ul class="lines">${q.lines.map((l) => `<li>
      <img src="${esc(l.image || '/icone.svg')}" alt="" width="88" height="88"><div><b><a href="/p/${esc(l.slug)}">${esc(l.name)}</a></b><span>${esc(l.label)}</span>
      ${!l.stock ? '<span class="warn">Esgotou. Remova para continuar.</span>' : l.qty < l.wanted ? `<span class="warn">Só restam ${l.stock}. Ajuste a quantidade.</span>` : ''}
      <div class="acts">${l.stock ? `<label>Qtd. <select data-q="${l.variant_id}">${l.qty < l.wanted ? `<option selected disabled>${l.wanted}</option>` : ''}${Array.from({ length: Math.min(10, l.stock) }, (_, i) => `<option ${i + 1 === l.wanted ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>` : ''}
      <button class="link" data-del="${l.variant_id}" aria-label="Remover ${esc(l.name)}">Remover</button></div></div>
      <strong>${brl(l.price * (l.qty || 1))}</strong></li>`).join('')}</ul>
      <aside class="sum"><h2>Resumo</h2>${totalsHtml(q)}
      ${q.missing_for_free ? `<p class="fine">Faltam ${brl(q.missing_for_free)} para o frete grátis.</p>` : ''}
      <form data-cep><label for="c-cep">CEP</label><div class="mini"><input id="c-cep" name="cep" inputmode="numeric" maxlength="9" value="${esc(store.get('cep', ''))}"><button class="btn line">Calcular</button></div>${q.shipping ? (shipOptionsHtml(q.shipping) || `<p class="fine">${esc(shipText(q.shipping))}</p>`) : store.get('cep', '') ? '<p class="err">CEP não encontrado.</p>' : ''}</form>
      <form data-coupon><label for="c-cup">Cupom de desconto</label><div class="mini"><input id="c-cup" name="coupon" maxlength="30" value="${esc(store.get('cupom', ''))}"><button class="btn line">Aplicar</button></div>${q.coupon?.error ? `<p class="err">${esc(q.coupon.error)}</p>` : ''}</form>
      <a class="btn gold" href="/checkout" data-next>Continuar para pagamento</a><a class="btn" href="/">Continuar comprando</a></aside></div>`;
    const blocked = q.lines.some((l) => l.qty < l.wanted);
    $('[data-next]').addEventListener('click', (e) => { if (blocked) { e.preventDefault(); toast('Ajuste os itens em vermelho para continuar.'); } });
  };
  body.addEventListener('change', (e) => {
    if (e.target.dataset.q) { cart.set(Number(e.target.dataset.q), Number(e.target.value)); draw(); }
    if (e.target.name === 'ship') { store.set('frete', Number(e.target.value)); draw(); }
  });
  body.addEventListener('click', (e) => { if (e.target.dataset.del) { cart.set(Number(e.target.dataset.del), 0); draw(); } });
  body.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.matches('[data-cep]')) store.set('cep', e.target.cep.value);
    if (e.target.matches('[data-coupon]')) store.set('cupom', e.target.coupon.value.trim().toUpperCase());
    draw();
  });
  draw();
}

// ---------- Finalização ----------
const validCPF = (value) => {
  const c = digits(value);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  return [9, 10].every((len) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(c[i]) * (len + 1 - i);
    return ((sum * 10) % 11) % 10 === Number(c[len]);
  });
};
const checkout = $('[data-checkout]');
if (checkout) {
  const form = $('form', checkout);
  const btn = $('[type=submit]', form);
  const err = $('.form-err', form);
  let quote;
  let turn = 0;
  // Os campos vêm de elements: form.method seria o atributo do formulário.
  const field = (n) => form.elements[n];
  const payMethod = () => $('input[name=method]:checked', form).value;
  const fail = (msg) => { err.textContent = msg; waShow(checkout, msg, quote?.lines); };
  const refresh = async () => {
    const mine = ++turn;
    const items = cart.items();
    if (!items.length) { location.replace('/carrinho'); return; }
    try {
      const q = await api('/api/carrinho', { items, cep: field('cep').value, coupon: store.get('cupom', ''), method: payMethod(), ship: shipChoice() });
      if (mine !== turn) return;
      quote = q;
      $('[data-sum]').innerHTML = q.lines.map((l) => `<p class="line-mini"><span>${l.qty}x ${esc(l.name)} (${esc(l.label)})</span><span>${brl(l.price * l.qty)}</span></p>`).join('') + totalsHtml(q)
        + shipOptionsHtml(q.shipping)
        + (q.shipping ? `<p class="fine">${q.shipping.name ? `${esc(q.shipping.name)}: entrega` : 'Entrega'} em até ${q.shipping.days} dias úteis depois da aprovação.</p>` : '')
        + (q.coupon?.error ? `<p class="err">Cupom ${esc(q.coupon.code)}: ${esc(q.coupon.error)}</p>` : '');
    } catch (e) { fail(e.message); }
    drawStep();
  };
  // Conferência antes de pagar: a mesma página troca o formulário por um resumo dos dados com alerta.
  // O pedido só é criado no segundo botão. "Voltar" do celular leva de volta ao formulário.
  const title = $('[data-co-title]', checkout);
  const review = $('[data-review]', form);
  const fill = $('[data-fill]', form);
  let reviewing = false;
  const drawStep = () => {
    const pix = payMethod() === 'pix';
    btn.textContent = !reviewing ? 'Conferir meus dados' : pix ? 'Está certo, pagar com Pix' : 'Está certo, pagar com cartão';
    if (!reviewing) return;
    const val = (n) => esc(field(n).value.trim());
    const phone = digits(field('phone').value).replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
    const cpf = digits(field('cpf').value).replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
    const cep = digits(field('cep').value).replace(/^(\d{5})(\d{3})$/, '$1-$2');
    const s = quote?.shipping;
    const block = (head, go, body) => `<section><div class="rev-h"><h2>${head}</h2><button type="button" class="link" data-go="${go}" aria-label="Alterar ${head.toLowerCase()}">Alterar</button></div>${body}</section>`;
    const row = (label, value, hint = '') => `<div><dt>${label}</dt><dd>${value}${hint && `<small>${hint}</small>`}</dd></div>`;
    $('[data-review-body]', review).innerHTML = block('Seus dados', 'name', `<dl class="rev">
        ${row('Nome', val('name'))}
        ${row('E-mail', `<b>${val('email')}</b>`, 'Confira letra por letra: a confirmação do pagamento vai para este e-mail.')}
        ${row('Celular', phone)}${row('CPF', cpf)}</dl>`)
      + block('Entrega', 'cep', `<dl class="rev">
        ${row('Endereço', `${val('street')}, <b>${val('number')}</b>${val('complement') && `, ${val('complement')}`}<br>${val('district')}, ${val('city')}${s?.uf ? `/${esc(s.uf)}` : ''}`, val('complement') ? '' : 'Sem complemento. Mora em apartamento? Toque em Alterar e informe.')}
        ${row('CEP', cep)}
        ${s ? row('Envio', `${s.name ? `${esc(s.name)}, até` : 'Até'} ${s.days} dias úteis depois da aprovação`) : ''}</dl>`)
      + block('Pagamento', 'method', `<dl class="rev">${row('Forma', pix ? 'Pix' : 'Cartão de crédito, no site do PagBank')}</dl>`);
  };
  const setStep = (on, focusOn = title) => {
    reviewing = on;
    review.hidden = !on;
    fill.hidden = on;
    title.textContent = on ? 'Confira seus dados' : 'Finalizar compra';
    err.textContent = '';
    waHide(checkout);
    drawStep();
    if (focusOn === title) scrollTo({ top: 0, behavior: 'instant' });
    focusOn.focus({ preventScroll: focusOn === title });
  };
  let goTo;
  addEventListener('popstate', () => {
    if (reviewing && !btn.disabled) setStep(false, goTo);
    goTo = undefined;
  });
  review.addEventListener('click', (e) => {
    const go = e.target.dataset.go;
    if (!go || btn.disabled) return;
    goTo = go === 'method' ? $('input[name=method]:checked', form) : field(go);
    history.back();
  });
  // Endereço pelo CEP: rua, bairro e cidade aparecem prontos numa linha para conferir, com "Alterar".
  // Se o CEP não for achado (ou o ViaCEP não responder), as caixas abrem para digitar.
  const addr = $('[data-addr]', form);
  const addrFields = $('[data-addr-fields]', form);
  const showAddr = (text) => {
    addr.hidden = !text;
    if (text) $('[data-addr-text]', addr).textContent = text;
    addrFields.hidden = Boolean(text);
  };
  $('[data-addr-edit]', form).addEventListener('click', () => { showAddr(''); field('street').focus(); });
  const compl = $('[data-compl-add]', form);
  const complLabel = field('complement').closest('label');
  complLabel.hidden = true;
  $('[data-compl]', form).addEventListener('click', () => { compl.hidden = true; complLabel.hidden = false; field('complement').focus(); });
  let looked = '';
  const lookup = async () => {
    const cep = digits(field('cep').value);
    if (cep.length !== 8) { looked = ''; addr.hidden = true; return; }
    if (cep === looked) return;
    looked = cep;
    store.set('cep', field('cep').value);
    refresh();
    try {
      const a = await (await fetch(`https://viacep.com.br/ws/${cep}/json/`, { referrerPolicy: 'no-referrer' })).json();
      if (cep !== digits(field('cep').value)) return;
      if (a.erro) throw new Error('CEP não achado');
      for (const [k, v] of [['street', a.logradouro], ['district', a.bairro], ['city', a.localidade]]) field(k).value = v || '';
      // CEP de cidade pequena vem sem rua: aí a pessoa digita rua e bairro.
      if (a.logradouro && a.bairro) showAddr(`${a.logradouro}, ${a.bairro}, ${a.localidade}/${a.uf}`);
      else showAddr('');
      if (document.activeElement === field('cep')) field(a.logradouro ? 'number' : 'street').focus();
    } catch {
      // Sem endereço do CEP: caixas vazias para digitar (não deixa a rua de outro CEP).
      if (cep === digits(field('cep').value)) for (const k of ['street', 'district', 'city']) field(k).value = '';
      showAddr('');
    }
  };
  field('cep').value = store.get('cep', '');
  field('cep').addEventListener('input', lookup);
  form.addEventListener('change', (e) => { if (e.target.name === 'method') refresh(); });
  $('[data-sum]').addEventListener('change', (e) => { if (e.target.name === 'ship') { store.set('frete', Number(e.target.value)); refresh(); } });
  form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
  if (field('cep').value) lookup(); else refresh();

  // E-mail: a loja confere se o endereço existe mesmo (domínio que recebe e-mail) e sugere a correção de erro comum.
  // Se a consulta falhar, não atrapalha a compra.
  const tip = $('[data-email-tip]', form);
  const emailOk = new Set(); // e-mails que a pessoa disse estarem certos
  const checks = new Map();
  const mailValue = () => field('email').value.trim().toLowerCase();
  const checkMail = async () => {
    const mail = mailValue();
    if (!checks.has(mail)) checks.set(mail, api('/api/email', { email: mail }).catch(() => { checks.delete(mail); return { ok: true }; }));
    const r = await checks.get(mail);
    if (mail !== mailValue()) return checkMail();
    const doubt = Boolean(r.suggestion) && !emailOk.has(mail);
    if (!r.ok) field('email').setAttribute('aria-invalid', 'true');
    tip.innerHTML = r.ok && !doubt ? '' : `<p>${r.ok ? '' : `${esc(r.error)} `}${r.suggestion ? `Você quis dizer <b>${esc(r.suggestion)}</b>?` : ''}</p>${r.suggestion ? `<button type="button" class="link" data-use="${esc(r.suggestion)}">Usar este</button>` : ''}${r.ok ? ' <button type="button" class="link" data-keep>O meu está certo</button>' : ''}`;
    return r.ok && !doubt ? '' : r.ok ? 'Confira o e-mail antes de continuar.' : r.error;
  };
  field('email').addEventListener('input', () => { tip.innerHTML = ''; });
  field('email').addEventListener('change', () => { if (mailValue()) checkMail(); });
  tip.addEventListener('click', (e) => {
    if (e.target.dataset.use) field('email').value = e.target.dataset.use;
    else if ('keep' in e.target.dataset) emailOk.add(mailValue());
    else return;
    tip.innerHTML = '';
    err.textContent = '';
    waHide(checkout);
    field('email').removeAttribute('aria-invalid');
    field('email').focus();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (btn.disabled) return;
    err.textContent = '';
    waHide(checkout);
    const bad = $$('input', form).filter((i) => !i.checkValidity());
    bad.forEach((i) => i.setAttribute('aria-invalid', 'true'));
    if (bad.some((i) => addrFields.contains(i))) showAddr('');
    if (bad.length) { fail('Preencha os campos marcados em vermelho.'); bad[0].focus(); return; }
    // Mesmas regras do servidor, para o erro aparecer antes da conferência.
    const wrong = [
      ['name', /\S+\s+\S+/.test(field('name').value.trim()), 'Informe nome e sobrenome de quem vai receber.'],
      ['email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field('email').value.trim()), 'Confira o e-mail: ele parece incompleto.'],
      ['phone', /^\d{10,11}$/.test(digits(field('phone').value)), 'Informe o celular com DDD.'],
      ['cpf', validCPF(field('cpf').value), 'Confira o CPF: os números não batem.'],
    ].find(([, ok]) => !ok);
    if (wrong) {
      fail(wrong[2]);
      field(wrong[0]).setAttribute('aria-invalid', 'true');
      field(wrong[0]).focus();
      return;
    }
    if (!quote?.shipping) { fail('Confira o CEP: não conseguimos calcular o frete.'); field('cep').focus(); return; }
    if (!reviewing) {
      btn.disabled = true;
      btn.textContent = 'Conferindo o e-mail';
      const problem = await checkMail();
      btn.disabled = false;
      drawStep();
      if (problem) { fail(problem); field('email').focus(); return; }
      history.pushState({ conferir: 1 }, '');
      setStep(true);
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Criando seu pedido';
    const data = Object.fromEntries(new FormData(form));
    try {
      const r = await api('/api/pedidos', { ...data, items: cart.items(), coupon: quote.coupon?.error ? '' : store.get('cupom', ''), ship: quote.shipping.service ?? '', expected_total: quote.total });
      cart.save([]);
      store.set('cupom', '');
      location.href = r.url;
    } catch (ex) {
      await refresh();
      fail(ex.message);
      btn.disabled = false;
    }
  });
}

// ---------- Pedido ----------
const order = $('[data-order]');
if (order) {
  const base = `/api/pedido/${order.dataset.order}`;
  $('[data-copy]')?.addEventListener('click', async () => {
    const t = $('textarea[readonly]');
    try { await navigator.clipboard.writeText(t.value); } catch { t.select(); document.execCommand('copy'); }
    toast('Código Pix copiado.');
  });
  $('[data-simulate]')?.addEventListener('click', async () => { try { await api(`${base}/simular`, {}); location.reload(); } catch (e) { toast(e.message); } });
  $$('[data-rate]').forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api(`${base}/avaliar`, { product_id: Number(f.dataset.rate), rating: Number(f.elements.rating.value), text: f.elements.text.value });
      f.outerHTML = '<span>Avaliação enviada. Obrigado!</span>';
    } catch (ex) { toast(ex.message); }
  }));
  if (order.dataset.status === 'pendente') {
    const poll = async () => {
      if (!document.hidden) {
        try { if ((await api(base)).status !== 'pendente') return location.reload(); } catch { /* tenta de novo no próximo ciclo */ }
      }
      setTimeout(poll, 10000);
    };
    setTimeout(poll, 10000);
  }
}

// ---------- Faixa de promoções ----------
// Setas no computador (no celular, arrasta com o dedo). Somem quando tudo já cabe na tela.
$$('[data-rail]').forEach((rail) => {
  const btns = $$('[data-rail-go]', rail.closest('section'));
  const update = () => {
    const room = rail.scrollWidth - rail.clientWidth;
    btns.forEach((b) => { b.hidden = room < 4; b.disabled = b.dataset.railGo === '-1' ? rail.scrollLeft < 4 : rail.scrollLeft > room - 4; });
  };
  btns.forEach((b) => b.addEventListener('click', () => rail.scrollBy({ left: Number(b.dataset.railGo) * rail.clientWidth * 0.8, behavior: 'smooth' })));
  rail.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
});
