'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
// Data da promoção: o painel guarda o fim do dia (Brasília); o campo mostra o próprio dia.
const promoDate = (ms) => (ms ? new Date(ms - 1).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) : '');
const promoDay = (ms) => new Date(ms - 1).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
const toInput = (c) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');
// Aceita "1.299,90", "1299,90", "1299.90" e "R$ 59". Devolve centavos, 0 se vazio e NaN se inválido.
function toCents(v) {
  let s = String(v ?? '').replace(/[R$\s]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN;
}
const date = (t) => new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const app = $('#app');

async function api(path, method = 'GET', body) {
  let res;
  try {
    res = await fetch(`/api/admin/${path}`, {
      method, ...(body instanceof Blob ? { body } : body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch { throw new Error('Sem conexão com a loja. Tente de novo.'); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { login(); throw new Error(data.error); }
  if (!res.ok) throw new Error(data.error || 'Algo deu errado. Tente de novo.');
  return data;
}
let timer;
function toast(message, bad = false) {
  const t = $('.toast');
  t.textContent = message;
  t.className = `toast on${bad ? ' bad' : ''}`;
  clearTimeout(timer);
  timer = setTimeout(() => { t.className = 'toast'; }, bad ? 6000 : 3000);
}
const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, true); return undefined; } };

// ---------- Acesso ----------
function login(setup = false) {
  app.innerHTML = setup
    ? `<form class="login"><h1>Crie a senha do painel</h1><p>O código aparece na janela preta do servidor da loja.</p>
      <label>Código<input name="code" inputmode="numeric" autocomplete="one-time-code" required></label>
      <label>Nova senha<input type="password" name="password" autocomplete="new-password" minlength="10" required><small>Pelo menos 10 caracteres.</small></label>
      <p class="err" role="alert"></p><button class="btn main">Criar senha e entrar</button></form>`
    : `<form class="login"><h1>Painel da loja</h1><label>Senha<input type="password" name="password" autocomplete="current-password" required></label>
      <label hidden data-code>Código do app do celular<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}"><small>Abra o app autenticador e digite os 6 números de LiquidaPrime.</small></label>
      <p class="err" role="alert"></p><button class="btn main">Entrar</button></form>`;
  $('input').focus();
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    try {
      const r = await api(setup ? 'criar' : 'entrar', 'POST', { code: f.code?.value, password: f.password.value });
      // Senha certa e verificação em 2 etapas ligada: falta o código do celular.
      if (r.need_code) { $('[data-code]').hidden = false; f.code.required = true; f.code.focus(); $('.err').textContent = ''; return; }
      shell();
    } catch (ex) { $('.err').textContent = ex.message; }
  });
}

const TABS = { resumo: ['Resumo', overview], produtos: ['Produtos e preços', products], pedidos: ['Pedidos', orders], cupons: ['Cupons', coupons], avaliacoes: ['Avaliações', reviews], config: ['Configurações', config] };
let dirty = false;
function shell() {
  app.innerHTML = `<header class="bar"><div><b>Painel da loja</b><nav>${Object.entries(TABS).map(([k, [n]]) => `<button data-tab="${k}">${n}</button>`).join('')}</nav><a href="/" target="_blank">Ver loja</a><button class="out">Sair</button></div></header><main></main>`;
  $('.bar nav').addEventListener('click', (e) => { if (e.target.dataset.tab) go(e.target.dataset.tab); });
  $('.out').addEventListener('click', guard(async () => { await api('sair', 'POST', {}); login(); }));
  go(location.hash.slice(1) in TABS ? location.hash.slice(1) : 'resumo');
}
function go(tab, arg) {
  if (dirty && !confirm('Sair sem salvar as mudanças deste produto?')) return;
  dirty = false;
  $$('[data-tab]').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  history.replaceState(null, '', `#${tab}`);
  // Um <main> novo a cada tela descarta os eventos da tela anterior.
  const main = document.createElement('main');
  $('main').replaceWith(main);
  scrollTo(0, 0);
  guard(TABS[tab][1])(main, arg);
}
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

// ---------- Resumo ----------
async function overview(main) {
  const r = await api('resumo');
  const left = r.checklist.filter((c) => !c.ok).length;
  main.innerHTML = `<div class="head"><h1>Resumo</h1></div>
  ${r.alerts.map((a) => `<div class="alert"><span><b>Pedido ${esc(a.code)}:</b> ${esc(a.alert)}</span><button class="btn sm" data-ok="${a.id}">Já resolvi</button></div>`).join('')}
  <div class="stats"><div><strong>${brl(r.sales.total)}</strong>vendidos em 30 dias</div><div><strong>${r.sales.orders}</strong>pedidos pagos em 30 dias</div>
  <button data-go="pedidos" data-arg="pago"><strong>${r.to_ship}</strong><span>para enviar</span></button><button data-go="pedidos" data-arg="pendente"><strong>${r.waiting}</strong><span>aguardando pagamento</span></button><button data-go="avaliacoes"><strong>${r.reviews}</strong><span>avaliações para aprovar</span></button></div>
  <div class="cols"><section><h2>${left ? 'Antes de vender de verdade' : 'Tudo pronto para vender'}</h2><ul class="todo">${r.checklist.map((c) => `<li class="${c.ok ? 'ok' : ''}"><i aria-hidden="true">${c.ok ? '✓' : '○'}</i><span>${esc(c.text)}${c.ok ? ' (feito)' : ''}${!c.ok && c.help ? `<small class="hint">${esc(c.help)}</small>` : ''}</span>${!c.ok && c.tab ? `<button class="btn sm" data-go="${c.tab}">Abrir</button>` : ''}</li>`).join('')}</ul></section>
  <section><h2>Estoque baixo</h2>${r.low.length ? `<ul class="rows">${r.low.map((l) => `<li><button class="name" data-edit="${l.id}">${esc(l.name)}, ${esc(l.label)}</button><span class="${l.stock ? '' : 'zero'}">${l.stock ? `${l.stock} un.` : 'Esgotado'}</span></li>`).join('')}</ul>` : '<p class="empty">Nenhum produto com 2 unidades ou menos.</p>'}</section></div>
  <section class="backup access"><h2>Acessos ao painel</h2>
  ${r.access.refused_24h ? `<p class="warn"><b>${r.access.refused_24h} ${r.access.refused_24h > 1 ? 'tentativas recusadas' : 'tentativa recusada'} nas últimas 24 horas.</b> Se não foi você, troque a senha em Configurações e clique em "Sair de todos os aparelhos".</p>` : ''}
  ${r.access.recent.length ? `<ul class="rows">${r.access.recent.map((a) => `<li class="${a.ok ? '' : 'refused'}"><span>${esc(date(a.at))} · ${esc(a.event)}</span><small class="hint">${esc(a.device)} · IP ${esc(a.ip)}</small></li>`).join('')}</ul>` : '<p class="empty">Nenhum acesso registrado ainda.</p>'}
  <small class="hint">Não reconhece um acesso? Saia de todos os aparelhos e troque a senha.</small>
  <button class="btn" data-out-all>Sair de todos os aparelhos</button></section>
  <section class="backup"><h2>Cópia de segurança</h2>
  <p>${r.last_backup ? `Última cópia baixada em ${esc(date(r.last_backup))}.` : 'Nenhuma cópia baixada ainda.'}${!r.last_backup || Date.now() - r.last_backup > 7 * 86_400_000 ? ' <b>Baixe uma agora.</b>' : ''}
  <small class="hint">Um arquivo .zip com produtos, pedidos, clientes, cupons, configurações e fotos. Baixe uma vez por semana e guarde no computador, em lugar seguro.</small></p>
  <button class="btn main" data-backup>Baixar cópia de segurança</button></section>
  <section class="backup"><h2>E-mail dos pedidos</h2>
  ${r.email_access ? `<p><b>E-mail automático (Brevo):</b> ${esc({ ligado: 'ligado, o Brevo aceita a chave', desligado: 'desligado: falta BREVO_API_KEY na Railway', bloqueado: 'o Brevo recusou a chave', sem_resposta: 'o Brevo não respondeu agora' }[r.email_access.state] ?? r.email_access.state)}.${r.email_access.reason ? ` <small class="hint">${esc(r.email_access.reason)}</small>` : ''}</p>` : ''}
  ${r.email_error ? `<p class="hint">Último erro de envio (${date(r.email_error.at)}): ${esc(r.email_error.message)}</p>` : ''}
  ${r.email_access?.events?.length ? `<details><summary>Últimos e-mails no Brevo</summary><ul>${r.email_access.events.map((e) => `<li>${esc(e.date.slice(0, 16).replace('T', ' '))}: ${esc(e.event)}, ${esc(e.email)}${e.subject ? `, "${esc(e.subject)}"` : ''}${e.reason ? ` <small class="hint">${esc(e.reason)}</small>` : ''}</li>`).join('')}</ul></details>` : ''}
  </section>
  <section class="backup"><h2>Homologação PagBank</h2>
  <p><b>Situação no PagBank:</b> ${esc({ liberado: 'conta liberada para vender', bloqueado: 'aguardando a liberação (homologação) do PagBank', token_invalido: 'o PagBank recusou o token: gere outro e troque na Railway', sem_token: 'falta PAGBANK_TOKEN na Railway', sem_resposta: 'o PagBank não respondeu agora; tente mais tarde' }[r.pagbank_access] ?? r.pagbank_access)}.</p>
  <p>${r.homolog_ready ? 'Faz um Pix e um cartão de teste no ambiente de testes do PagBank e baixa o arquivo para anexar no formulário de homologação. Nada é cobrado.' : 'Para liberar o botão, coloque o token de testes do PagBank (portaldev.pagbank.com.br, aba Tokens) na variável PAGBANK_SANDBOX_TOKEN da Railway.'}</p>
  ${r.homolog_ready ? '<button class="btn" data-homolog>Gerar arquivo para homologação</button>' : ''}
  ${r.prodlog_ready && r.pagbank_access !== 'liberado' ? '<p>Para o suporte do PagBank: tenta um Pix e um cartão com o token real e baixa o pedido e a resposta de erro, com data e hora. O token não aparece e nada é cobrado.</p><button class="btn" data-prodlog>Gerar evidência do erro em produção</button>' : ''}</section>`;
  main.addEventListener('click', guard(async (e) => {
    const d = e.target.closest('button')?.dataset ?? {};
    if (d.go) go(d.go, d.arg);
    if (d.edit) { go('produtos', Number(d.edit)); }
    if (d.ok) { await api(`pedidos/${d.ok}/ok`, 'POST', {}); go('resumo'); }
    if ('backup' in d) await downloadBackup(e.target.closest('button'));
    if ('outAll' in d && confirm('Sair do painel em todos os aparelhos, inclusive neste?')) { await api('sair-de-todos', 'POST', {}); login(); }
    if ('prodlog' in d) await downloadFile(e.target.closest('button'), '/api/admin/homologacao?ambiente=producao', 'Gerar evidência do erro em produção', 'Arquivo baixado. Envie para o PagBank no chamado.');
    if ('homolog' in d) await downloadFile(e.target.closest('button'), '/api/admin/homologacao', 'Gerar arquivo para homologação', 'Arquivo baixado. Anexe no formulário de homologação do PagBank.');
  }));
}

async function downloadBackup(btn) {
  btn.disabled = true;
  btn.textContent = 'Preparando...';
  try {
    let res;
    try { res = await fetch('/api/admin/backup'); } catch { throw new Error('Sem conexão com a loja. Tente de novo.'); }
    if (res.status === 401) { login(); return; }
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Não deu para gerar a cópia. Tente de novo.');
    const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'liquidaprime-backup.zip';
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await res.blob()), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    toast('Cópia baixada. Guarde o arquivo em lugar seguro.');
    go('resumo');
  } finally { btn.disabled = false; btn.textContent = 'Baixar cópia de segurança'; }
}

async function downloadFile(btn, url, label, done) {
  btn.disabled = true;
  btn.textContent = 'Preparando...';
  try {
    let res;
    try { res = await fetch(url); } catch { throw new Error('Sem conexão com a loja. Tente de novo.'); }
    if (res.status === 401) { login(); return; }
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Não deu para gerar o arquivo. Tente de novo.');
    const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'arquivo';
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await res.blob()), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    toast(done);
  } finally { btn.disabled = false; btn.textContent = label; }
}

// ---------- Produtos ----------
const view = { q: '', cat: '', show: '', sort: '' };
async function products(main, editId) {
  const data = await api('produtos');
  if (editId) return editor(main, data.categories, await api(`produtos/${editId}`));
  const chosen = new Set();
  const examples = data.products.filter((p) => p.example).length;
  main.innerHTML = `<div class="head"><h1>Produtos e preços</h1><div class="tools"><button class="btn" data-cats>Categorias</button><button class="btn main" data-new>Novo produto</button></div></div>
  ${examples ? `<div class="alert"><span>A loja tem ${examples} produtos de exemplo. Edite ou apague antes de vender.</span><button class="btn sm bad" data-clear>Apagar exemplos</button></div>` : ''}
  <div class="tools"><input type="search" placeholder="Buscar por nome ou marca" aria-label="Buscar produto" data-q value="${esc(view.q)}">
  <select data-cat aria-label="Categoria"><option value="">Todas as categorias</option>${data.categories.map((c) => `<option value="${c.id}" ${view.cat == c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
  <select data-show aria-label="Situação">${[['', 'Todas as situações'], ['on', 'Na loja'], ['off', 'Ocultos'], ['deal', 'Em oferta'], ['promo', 'Na faixa de promoções'], ['out', 'Esgotados']].map(([v, n]) => `<option value="${v}" ${view.show === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
  <select data-sort aria-label="Ordem">${[['', 'Mais recentes primeiro'], ['stock', 'Mais estoque primeiro'], ['promo', 'Ordem da faixa de promoções']].map(([v, n]) => `<option value="${v}" ${view.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <form class="bulk" hidden><b data-count></b><select class="dir" name="dir" aria-label="Tipo de ajuste"><option value="-1">Baixar preço em</option><option value="1">Subir preço em</option></select>
  <label><input class="pct" name="pct" inputmode="numeric" aria-label="Porcentagem"> %</label><label><input type="checkbox" name="keep" checked> Mostrar o preço atual como "de"</label><label><input type="checkbox" name="round"> Terminar em ,90</label>
  <label><input type="checkbox" name="promo"> Colocar na faixa de promoções da página inicial</label><label>até <input type="date" name="until" aria-label="Último dia da promoção"> <small>(opcional)</small></label>
  <button class="btn">Aplicar</button><button type="button" class="btn sm" data-promo-end>Encerrar promoção</button>
  <p class="hint">Com data, no fim desse dia o perfume sai da faixa e volta ao preço de antes. Para só colocar na faixa sem mudar o preço, deixe a porcentagem vazia. "Encerrar promoção" tira da faixa e volta ao preço de antes na hora.</p></form>
  <p class="hint">Para mudar um preço, digite o novo valor na tabela e aperte Enter.</p>
  <div class="scroll"><table class="products"><thead><tr><th><input type="checkbox" data-all aria-label="Selecionar todos"></th><th></th><th>Produto</th><th>Preço</th><th>Preço anterior</th><th>Estoque</th><th>Na loja</th></tr></thead><tbody></tbody></table></div>`;
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const visible = () => data.products.filter((p) => norm(`${p.name} ${p.brand}`).includes(norm(view.q)) && (!view.cat || p.category_id == view.cat)
    && ({ on: p.active, off: !p.active, deal: p.old_price > p.price, promo: p.promo > 0, out: !p.stock }[view.show] ?? true))
    .sort({ stock: (a, b) => b.stock - a.stock, promo: (a, b) => (a.promo || 1e9) - (b.promo || 1e9) }[view.sort] ?? (() => 0));
  const draw = () => {
    const list = visible();
    for (const id of chosen) if (!list.some((p) => p.id === id)) chosen.delete(id);
    $('tbody', main).innerHTML = list.map((p) => `<tr data-id="${p.id}" class="${p.active ? '' : 'off'}"><td><input type="checkbox" data-pick ${chosen.has(p.id) ? 'checked' : ''} aria-label="Selecionar ${esc(p.name)}"></td><td><img src="${esc(p.images[0] || '/icone.svg')}" alt="" loading="lazy"></td>
      <td><button class="name" data-edit="${p.id}">${esc(p.name)}</button><small class="hint">${esc([p.brand, p.category].filter(Boolean).join(', '))} ${p.example ? '<span class="tag">exemplo</span>' : ''}${p.promo ? `<span class="tag">faixa de promoções nº ${p.promo}${p.promo_until ? `, até ${promoDay(p.promo_until)}` : ''}</span>` : ''}</small></td>
      ${p.sized ? `<td data-l="Preço" colspan="2"><button class="link" data-edit="${p.id}">A partir de ${brl(p.price)}, preço por tamanho</button></td>` : `<td data-l="Preço"><input class="money" data-f="price" inputmode="decimal" value="${toInput(p.price)}" aria-label="Preço de ${esc(p.name)}"></td><td data-l="Preço anterior"><input class="money" data-f="old_price" inputmode="decimal" value="${toInput(p.old_price)}" placeholder="Sem oferta" aria-label="Preço anterior de ${esc(p.name)}"></td>`}
      <td data-l="Estoque"><span class="${p.stock ? '' : 'zero'}">${p.stock ? `${p.stock} un.` : 'Esgotado'}</span></td><td data-l="Na loja"><input type="checkbox" data-active ${p.active ? 'checked' : ''} aria-label="Mostrar ${esc(p.name)} na loja"></td></tr>`).join('') || `<tr><td colspan="7" class="empty">${data.products.length ? 'Nenhum produto com esses filtros.' : 'Cadastre o primeiro produto em "Novo produto".'}</td></tr>`;
    bulkBar();
  };
  const bulkBar = () => {
    $('.bulk', main).hidden = !chosen.size;
    $('[data-count]', main).textContent = `${chosen.size} ${chosen.size === 1 ? 'selecionado' : 'selecionados'}`;
    $('[data-all]', main).checked = chosen.size > 0 && chosen.size === visible().length;
  };
  draw();
  $('[data-q]', main).addEventListener('input', (e) => { view.q = e.target.value; draw(); });
  main.addEventListener('change', guard(async (e) => {
    const t = e.target;
    if (t.matches('[data-cat]')) { view.cat = t.value; return draw(); }
    if (t.matches('[data-show]')) { view.show = t.value; return draw(); }
    if (t.matches('[data-sort]')) { view.sort = t.value; return draw(); }
    if (t.matches('[data-all]')) { visible().forEach((p) => (t.checked ? chosen.add(p.id) : chosen.delete(p.id))); return draw(); }
    const row = t.closest('tr[data-id]');
    if (!row) return undefined;
    const p = data.products.find((x) => x.id === Number(row.dataset.id));
    if (t.matches('[data-pick]')) { if (t.checked) chosen.add(p.id); else chosen.delete(p.id); return bulkBar(); }
    if (t.matches('[data-active]')) {
      try { await api(`produtos/${p.id}`, 'PATCH', { active: t.checked }); } catch (ex) { t.checked = !t.checked; throw ex; }
      p.active = t.checked ? 1 : 0;
      row.className = p.active ? '' : 'off';
      return toast(p.active ? 'Produto visível na loja.' : 'Produto oculto da loja.');
    }
    const f = t.dataset.f;
    if (!f) return undefined;
    const cents = toCents(t.value);
    t.classList.remove('saved', 'wrong');
    if (Number.isNaN(cents) || (f === 'price' && !cents)) { t.classList.add('wrong'); throw new Error('Digite um preço como 59,90.'); }
    const patch = { [f]: cents || null };
    // Preço novo maior ou igual ao "de": a oferta deixa de existir.
    if (f === 'price' && p.old_price && p.old_price <= cents) patch.old_price = null;
    try { await api(`produtos/${p.id}`, 'PATCH', patch); } catch (ex) { t.classList.add('wrong'); throw ex; }
    Object.assign(p, patch);
    if ('old_price' in patch) $('[data-f=old_price]', row).value = toInput(p.old_price);
    t.value = toInput(p[f]);
    t.classList.add('saved');
    return toast('Preço salvo.');
  }));
  main.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.f) e.target.blur(); });
  main.addEventListener('click', guard(async (e) => {
    const t = e.target;
    if (t.dataset.edit) go('produtos', Number(t.dataset.edit));
    if (t.matches('[data-new]')) editor(freshMain(), data.categories, null);
    if (t.matches('[data-cats]')) categoriesView(freshMain(), data);
    if (t.matches('[data-promo-end]') && confirm(`Encerrar a promoção de ${chosen.size} ${chosen.size === 1 ? 'produto' : 'produtos'}? Saem da faixa e voltam ao preço de antes da promoção.`)) {
      const r = await api('promocao', 'POST', { ids: [...chosen], end: true });
      toast(r.n ? `Promoção encerrada em ${r.n} ${r.n === 1 ? 'produto' : 'produtos'}.` : 'Nenhum dos escolhidos estava na faixa.');
      go('produtos');
    }
    if (t.matches('[data-clear]') && confirm(`Apagar os ${examples} produtos de exemplo? Não dá para desfazer.`)) { await api('produtos/exemplos', 'DELETE'); toast('Exemplos apagados.'); go('produtos'); }
  }));
  $('.bulk', main).addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const many = `${chosen.size} ${chosen.size === 1 ? 'produto' : 'produtos'}`;
    const promo = f.promo.checked ? { promo: true, promo_until: f.until.value } : {};
    if (!f.pct.value.trim() && promo.promo) {
      const r = await api('promocao', 'POST', { ids: [...chosen], promo_until: f.until.value });
      toast(`${r.n} ${r.n === 1 ? 'produto colocado' : 'produtos colocados'} na faixa de promoções.`);
      return go('produtos');
    }
    const pct = Number(f.pct.value.replace(',', '.'));
    if (!Number.isInteger(pct) || pct < 1) throw new Error('Digite a porcentagem em número inteiro. Ex.: 10');
    const down = f.dir.value === '-1';
    if (!confirm(`${down ? 'Baixar' : 'Subir'} em ${pct}% o preço de ${many}${promo.promo ? ' e colocar na faixa de promoções' : ''}?`)) return undefined;
    const r = await api('reajuste', 'POST', { ids: [...chosen], percent: pct * (down ? -1 : 1), keep_old: f.keep.checked, round90: f.round.checked, ...promo });
    toast(`Preço mudado em ${r.n} ${r.n === 1 ? 'produto' : 'produtos'}${promo.promo ? ', já na faixa de promoções' : ''}.`);
    go('produtos');
  }));
  return undefined;
}
function freshMain() { const m = document.createElement('main'); $('main').replaceWith(m); scrollTo(0, 0); return m; }

function categoriesView(main, data) {
  main.innerHTML = `<div class="head"><h1>Categorias</h1><button class="btn" data-back>Voltar aos produtos</button></div><ul class="rows">${data.categories.map((c) => `<li><input value="${esc(c.name)}" data-cat-id="${c.id}" aria-label="Nome da categoria" maxlength="40"><button class="btn bad" data-del="${c.id}">Apagar</button></li>`).join('')}</ul>
  <form class="tools"><input name="name" placeholder="Nova categoria" aria-label="Nova categoria" maxlength="40" required><button class="btn main">Criar categoria</button></form>`;
  const reload = async () => categoriesView(freshMain(), await api('produtos'));
  main.addEventListener('change', guard(async (e) => { if (e.target.dataset.catId) { await api(`categorias/${e.target.dataset.catId}`, 'PUT', { name: e.target.value }); toast('Categoria salva.'); } }));
  main.addEventListener('click', guard(async (e) => {
    if (e.target.matches('[data-back]')) go('produtos');
    if (e.target.dataset.del && confirm('Apagar esta categoria?')) { await api(`categorias/${e.target.dataset.del}`, 'DELETE'); toast('Categoria apagada.'); reload(); }
  }));
  $('form', main).addEventListener('submit', guard(async (e) => { e.preventDefault(); await api('categorias', 'POST', { name: e.target.elements.name.value }); toast('Categoria criada.'); reload(); }));
}

// Reduz a foto no navegador antes de enviar: site mais rápido e menos dados no celular.
async function shrink(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error(`Não foi possível abrir "${file.name}". Use JPG, PNG ou WebP.`); }
  const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Não foi possível preparar a foto.'))), 'image/webp', 0.85));
}

const PRESETS = { '100 ml': ['100 ml'], '30, 50 e 100 ml': ['30 ml', '50 ml', '100 ml'], 'Body splash 250 ml': ['250 ml'], 'Tamanho único': ['Único'] };
const FAMILIES = ['Amadeirado', 'Âmbar', 'Aquático', 'Aromático', 'Chipre', 'Cítrico', 'Especiado', 'Floral', 'Frutado', 'Gourmand'];
function editor(main, cats, p) {
  const s = { images: [...(p?.images ?? [])], variants: (p?.variants ?? []).map((v) => ({ ...v, price: toInput(v.price), old_price: toInput(v.old_price), was: v.stock })) };
  const fams = (p?.family ?? '').split(',').map((x) => x.trim());
  const note = (k) => esc((p?.notes?.[k] ?? []).join(', '));
  main.innerHTML = `<div class="head"><h1>${p ? 'Editar produto' : 'Novo produto'}</h1>${p ? `<a href="/p/${esc(p.slug)}" target="_blank">Ver na loja</a>` : ''}</div>
  <form novalidate><div class="form"><div>
    <label>Nome<input name="name" maxlength="120" value="${esc(p?.name)}"></label>
    <div class="two"><label>Marca<input name="brand" maxlength="60" value="${esc(p?.brand)}"></label><label>Categoria<select name="category_id">${cats.map((c) => `<option value="${c.id}" ${p?.category_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label></div>
    <div class="two"><label>Preço (R$)<input name="price" inputmode="decimal" placeholder="59,90" value="${toInput(p?.price)}"><small>Vale para os tamanhos sem preço próprio.</small></label><label>Preço anterior (R$)<input name="old_price" inputmode="decimal" placeholder="Sem oferta" value="${toInput(p?.old_price)}"><small>Aparece riscado. Use só um preço que a loja praticou de verdade.</small></label></div>
    <div class="two"><label>Para quem<select name="gender">${['', 'Masculino', 'Feminino', 'Unissex'].map((g) => `<option value="${g}" ${(p?.gender ?? '') === g ? 'selected' : ''}>${g || 'Não informar'}</option>`).join('')}</select></label>
    <fieldset class="fams"><legend>Família olfativa</legend>${FAMILIES.map((f) => `<label class="check"><input type="checkbox" name="family" value="${f}" ${fams.includes(f) ? 'checked' : ''}><span>${f}</span></label>`).join('')}</fieldset></div>
    <div><h3>Notas do perfume</h3><p class="hint">Separe por vírgula. Ex.: Bergamota, Limão.</p>
    <label>Notas de saída<input name="n_topo" maxlength="500" value="${note('topo')}"></label><label>Notas de coração<input name="n_coracao" maxlength="500" value="${note('coracao')}"></label><label>Notas de fundo<input name="n_fundo" maxlength="500" value="${note('fundo')}"></label></div>
    <div><h3>Tamanhos, preços e estoque</h3><div class="quick">${Object.keys(PRESETS).map((k) => `<button type="button" class="btn sm" data-preset="${k}">${k}</button>`).join('')}</div><div data-vars></div><button type="button" class="btn sm" data-add>Adicionar tamanho</button><p class="hint">Cada tamanho pode ter preço próprio (ex.: 30 ml mais barato que 100 ml). Deixe vazio para usar o preço do produto.</p></div>
    <label>Descrição<textarea name="description" rows="7" maxlength="5000">${esc(p?.description)}</textarea></label>
  </div><div>
    <h3>Fotos</h3><div class="photos"></div><label class="drop">Escolher fotos<small>A primeira foto é a capa. Até 8 fotos, de preferência com fundo branco.</small><input type="file" accept="image/jpeg,image/png,image/webp" multiple></label>
    <label class="check"><input type="checkbox" name="active" ${!p || p.active ? 'checked' : ''}><span>Mostrar na loja</span></label>
    <label class="check"><input type="checkbox" name="featured" ${p?.featured ? 'checked' : ''}><span>Destacar<small>Aparece primeiro na página inicial e na categoria.</small></span></label>
    <fieldset class="promo-box"><legend>Faixa de promoções da página inicial</legend>
    <label class="check"><input type="checkbox" name="promo" ${p?.promo ? 'checked' : ''}><span>Mostrar na faixa de promoções<small>Fica logo abaixo do título da página inicial. Marque junto com a mudança de preço: o preço de antes fica guardado.</small></span></label>
    <div class="two"><label>Posição na faixa<input name="promo_pos" type="number" min="1" max="999" value="${p?.promo || ''}" placeholder="No fim"><small>1 = primeiro.</small></label>
    <label>Último dia (opcional)<input name="promo_until" type="date" value="${promoDate(p?.promo_until)}"><small>No fim do dia, sai da faixa e volta ao preço de antes.</small></label></div></fieldset>
  </div></div><div class="foot-actions"><button class="btn main">Salvar produto</button><button type="button" class="btn" data-back>Cancelar</button>${p ? '<button type="button" class="btn bad" data-del>Apagar produto</button>' : ''}<p class="err" role="alert"></p></div></form>`;
  const form = $('form', main);
  const err = $('.err', main);
  const vars = () => { $('[data-vars]', main).innerHTML = s.variants.map((v, i) => `<div class="var"><input data-i="${i}" data-k="label" value="${esc(v.label)}" placeholder="Tamanho" aria-label="Tamanho" maxlength="40"><input data-i="${i}" data-k="price" class="money" inputmode="decimal" value="${esc(v.price)}" placeholder="Preço" aria-label="Preço de ${esc(v.label)}"><input data-i="${i}" data-k="old_price" class="money" inputmode="decimal" value="${esc(v.old_price)}" placeholder="Anterior" aria-label="Preço anterior de ${esc(v.label)}"><input data-i="${i}" data-k="stock" type="number" min="0" value="${v.stock}" aria-label="Estoque de ${esc(v.label)}"><button type="button" class="btn sm" data-rm="${i}" aria-label="Remover ${esc(v.label)}">Remover</button></div>`).join('') || '<p class="hint">Escolha uma grade pronta acima ou adicione um por um.</p>'; };
  const photos = () => { $('.photos', main).innerHTML = s.images.map((src, i) => `<div><img src="${esc(src)}" alt="Foto ${i + 1}"><div class="acts">${i ? `<button type="button" class="btn sm" data-first="${i}">Capa</button>` : ''}<button type="button" class="btn sm" data-drop="${i}" aria-label="Remover foto ${i + 1}">Remover</button></div></div>`).join(''); };
  vars(); photos();
  form.addEventListener('input', (e) => { dirty = true; const { i, k } = e.target.dataset; if (i) s.variants[i][k] = k === 'stock' ? Number(e.target.value) : e.target.value; });
  main.addEventListener('click', guard(async (e) => {
    const d = e.target.dataset;
    if (d.preset) { for (const l of PRESETS[d.preset]) if (!s.variants.some((v) => v.label === l)) s.variants.push({ label: l, stock: 0, was: 0 }); vars(); dirty = true; }
    if ('add' in d) { s.variants.push({ label: '', stock: 0, was: 0 }); vars(); $('[data-vars] .var:last-child input', main).focus(); dirty = true; }
    if (d.rm) { s.variants.splice(d.rm, 1); vars(); dirty = true; }
    if (d.first) { s.images.unshift(...s.images.splice(d.first, 1)); photos(); dirty = true; }
    if (d.drop) { s.images.splice(d.drop, 1); photos(); dirty = true; }
    if ('back' in d) go('produtos');
    if ('del' in d && confirm(`Apagar "${p.name}"? Não dá para desfazer. Para tirar da loja sem perder os dados, desmarque "Mostrar na loja".`)) { await api(`produtos/${p.id}`, 'DELETE'); dirty = false; toast('Produto apagado.'); go('produtos'); }
  }));
  $('[type=file]', main).addEventListener('change', guard(async (e) => {
    const files = [...e.target.files].slice(0, 8 - s.images.length);
    e.target.value = '';
    if (!files.length) throw new Error('O limite é de 8 fotos por produto.');
    for (const f of files) { toast('Enviando foto.'); s.images.push((await api('fotos', 'POST', await shrink(f))).url); photos(); dirty = true; }
    toast('Fotos prontas. Falta salvar o produto.');
  }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    const f = form.elements;
    const price = toCents(f.price.value);
    const old = toCents(f.old_price.value);
    if (!price || Number.isNaN(old)) { err.textContent = 'Digite os preços como 59,90.'; (price ? f.old_price : f.price).focus(); return; }
    const variants = s.variants.map((v) => ({ ...v, price: toCents(v.price ?? ''), old_price: toCents(v.old_price ?? '') }));
    if (variants.some((v) => Number.isNaN(v.price) || Number.isNaN(v.old_price))) { err.textContent = 'Digite os preços dos tamanhos como 59,90.'; return; }
    const btn = $('.main', form);
    btn.disabled = true;
    try {
      await api(p ? `produtos/${p.id}` : 'produtos', p ? 'PUT' : 'POST', { name: f.name.value, brand: f.brand.value, category_id: Number(f.category_id.value), description: f.description.value, price, old_price: old || null, active: f.active.checked, featured: f.featured.checked, images: s.images, variants,
        promo: f.promo.checked, promo_pos: f.promo_pos.value, promo_until: f.promo_until.value,
        gender: f.gender.value, family: [...form.querySelectorAll('[name=family]:checked')].map((x) => x.value), notes: { topo: f.n_topo.value, coracao: f.n_coracao.value, fundo: f.n_fundo.value } });
      dirty = false;
      toast('Produto salvo.');
      go('produtos');
    } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
  });
}

// ---------- Pedidos ----------
const STATUS = { '': 'Todos', pago: 'Para enviar', pendente: 'Aguardando pagamento', enviado: 'Enviados', entregue: 'Entregues', cancelado: 'Cancelados', reembolsado: 'Reembolsados' };
async function orders(main, status = '') {
  main.innerHTML = `<div class="head"><h1>Pedidos</h1></div><div class="tools"><input type="search" data-q placeholder="Número, nome ou e-mail" aria-label="Buscar pedido"><select data-s aria-label="Situação">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === status ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div data-list></div>`;
  const one = (o, open) => {
    const a = o.address;
    const wa = (m) => `https://wa.me/55${o.phone}?text=${encodeURIComponent(m)}`;
    const first = o.name.split(' ')[0];
    const link = location.origin + o.link;
    const actions = {
      pendente: `${o.payment_id || o.payment_url ? `<button class="btn" data-do="conferir">Conferir no PagBank</button>` : ''}<button class="btn" data-do="aprovar" data-ask="Marcar como pago? Faça isso só se o dinheiro já entrou.">Marcar como pago</button><button class="btn bad" data-do="cancelar" data-ask="Cancelar o pedido e devolver os itens ao estoque?">Cancelar</button>`,
      pago: `<input name="tracking" placeholder="Código ou link de rastreio" aria-label="Código de rastreio" maxlength="200"><button class="btn main" data-do="enviar">Marcar como enviado</button>`,
      enviado: `<a class="btn" target="_blank" rel="noopener" href="${esc(wa(`Olá, ${first}! Seu pedido ${o.code} foi enviado.${o.tracking ? ` Rastreio: ${o.tracking}.` : ''} Acompanhe em ${link}`))}">Avisar no WhatsApp</a><button class="btn" data-do="entregar">Marcar como entregue</button>`,
      cancelado: `<button class="btn" data-do="aprovar" data-ask="Reativar como pago? Faça isso só se o dinheiro já entrou.">Cliente pagou, reativar</button>`,
    }[o.status] ?? '';
    return `<details class="order" data-id="${o.id}" ${open ? 'open' : ''}><summary><b>${esc(o.code)}</b><span>${esc(o.name)}<small class="hint">${date(o.created)}</small></span><span class="st ${o.status}">${esc(o.status_name)}</span><b>${brl(o.total)}</b></summary><div class="in">
    ${o.alert ? `<div class="alert do"><span>${esc(o.alert)}</span></div>` : ''}
    <div><h3>Itens</h3><ul>${o.items.map((i) => `<li>${i.qty}x ${esc(i.name)} (${esc(i.label)}), ${brl(i.price * i.qty)}</li>`).join('')}</ul><p class="hint">Produtos ${brl(o.subtotal)}${o.discount ? `, desconto ${brl(o.discount)}` : ''}${o.coupon ? ` (cupom ${esc(o.coupon)})` : ''}, frete ${brl(o.shipping)}${o.shipping_service ? ` (${esc(o.shipping_service)})` : ''}. Pagamento: ${o.method === 'pix' ? 'Pix' : 'cartão'}.</p></div>
    <div><h3>Entrega</h3><p>${esc(o.name)}, CPF ${esc(o.cpf)}<br>${esc(a.street)}, ${esc(a.number)}${a.complement ? `, ${esc(a.complement)}` : ''}<br>${esc(a.district)}, ${esc(a.city)}, ${esc(a.uf)}, CEP ${esc(a.cep)}<br>${esc(o.email)}</p>${o.tracking ? `<p>Rastreio: ${esc(o.tracking)}</p>` : ''}</div>
    ${['pago', 'enviado', 'entregue'].includes(o.status) ? `<div class="do"><input name="email" type="email" value="${esc(o.email)}" aria-label="E-mail do cliente" maxlength="120"><button class="btn" data-do="reenviar" data-ask="Mandar de novo o e-mail do pedido para este endereço?">Reenviar e-mail</button><span class="hint">${o.emailed.includes('pago;') ? 'Confirmação já enviada uma vez. Corrija o e-mail se o cliente não recebeu.' : 'A confirmação ainda não foi enviada.'}</span></div>` : ''}
    <div class="do">${actions}<a class="btn" target="_blank" rel="noopener" href="${esc(wa(`Olá, ${first}! Sobre o seu pedido ${o.code}:`))}">WhatsApp do cliente</a><a href="${esc(o.link)}" target="_blank">Ver como o cliente</a></div></div></details>`;
  };
  const list = $('[data-list]', main);
  const load = guard(async () => {
    const r = await api(`pedidos?status=${$('[data-s]', main).value}&q=${encodeURIComponent($('[data-q]', main).value)}`);
    list.innerHTML = r.map((o) => one(o)).join('') || '<p class="empty">Nenhum pedido aqui.</p>';
  });
  let t;
  $('[data-q]', main).addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 250); });
  $('[data-s]', main).addEventListener('change', load);
  list.addEventListener('click', guard(async (e) => {
    const d = e.target.dataset;
    if (!d.do || (d.ask && !confirm(d.ask))) return;
    const box = e.target.closest('.order');
    e.target.disabled = true;
    try {
      const o = await api(`pedidos/${box.dataset.id}/${d.do}`, 'POST', { tracking: $('[name=tracking]', box)?.value, email: $('[name=email]', box)?.value });
      box.outerHTML = one(o, true);
      toast(d.do === 'conferir' && o.status === 'pendente' ? 'O PagBank ainda não confirmou este pagamento.' : d.do === 'reenviar' ? `E-mail enviado para ${o.email}.` : 'Pedido atualizado.');
    } finally { e.target.disabled = false; }
  }));
  await load();
}

// ---------- Cupons e avaliações ----------
async function coupons(main) {
  const r = await api('cupons');
  main.innerHTML = `<div class="head"><h1>Cupons</h1></div><form class="tools"><input name="code" placeholder="Código. Ex.: PRIME10" aria-label="Código" required maxlength="30"><input name="percent" class="num" type="number" min="1" max="90" placeholder="%" aria-label="Desconto em %" required><input name="min" class="money" inputmode="decimal" placeholder="Mínimo R$" aria-label="Compra mínima"><button class="btn main">Criar cupom</button></form>
  ${r.length ? `<ul class="rows">${r.map((c) => `<li><span><b>${esc(c.code)}</b>: ${c.percent}% de desconto${c.min_total ? `, a partir de ${brl(c.min_total)}` : ''}</span><span class="tools"><label class="check"><input type="checkbox" data-c="${esc(c.code)}" ${c.active ? 'checked' : ''}> Ativo</label><button class="btn sm bad" data-del="${esc(c.code)}">Apagar</button></span></li>`).join('')}</ul>` : '<p class="empty">Crie um cupom para divulgar nas redes sociais.</p>'}`;
  $('form', main).addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const min = toCents(f.min.value);
    if (Number.isNaN(min)) throw new Error('Digite a compra mínima como 100,00.');
    await api('cupons', 'POST', { code: f.code.value, percent: Number(f.percent.value), min_total: min });
    toast('Cupom criado.'); go('cupons');
  }));
  main.addEventListener('change', guard(async (e) => { const c = r.find((x) => x.code === e.target.dataset.c); if (c) { await api('cupons', 'POST', { ...c, active: e.target.checked }); toast('Cupom salvo.'); } }));
  main.addEventListener('click', guard(async (e) => { if (e.target.dataset.del && confirm('Apagar este cupom?')) { await api(`cupons/${e.target.dataset.del}`, 'DELETE'); go('cupons'); } }));
}
async function reviews(main) {
  const r = await api('avaliacoes');
  main.innerHTML = `<div class="head"><h1>Avaliações</h1></div><p class="hint">Só quem recebeu o produto pode avaliar. Oculte apenas ofensas, dados pessoais ou propaganda: esconder críticas verdadeiras engana o consumidor.</p>
  ${r.length ? `<ul class="rows">${r.map((v) => `<li><span><b>${'★'.repeat(v.rating)}${'☆'.repeat(5 - v.rating)} ${esc(v.product)}</b><br>${esc(v.text) || '<em>Sem comentário</em>'}<small class="hint">${esc(v.name)}, ${date(v.created)}</small></span><label class="check"><input type="checkbox" data-r="${v.id}" ${v.approved ? 'checked' : ''}> Publicada</label></li>`).join('')}</ul>` : '<p class="empty">Nenhuma avaliação ainda.</p>'}`;
  main.addEventListener('change', guard(async (e) => { await api(`avaliacoes/${e.target.dataset.r}`, 'PATCH', { approved: e.target.checked }); toast(e.target.checked ? 'Avaliação publicada.' : 'Avaliação oculta.'); }));
}

// ---------- Configurações ----------
async function config(main) {
  const s = await api('config');
  const f = (k, label, help = '', attrs = '') => `<label>${label}<input name="${k}" value="${esc(s[k])}" ${attrs}>${help ? `<small>${help}</small>` : ''}</label>`;
  const regions = { sp: 'São Paulo', sudeste: 'RJ, MG e ES', sul: 'Sul', centro: 'Centro-Oeste', nordeste: 'Nordeste', norte: 'Norte' };
  main.innerHTML = `<div class="head"><h1>Configurações</h1></div><div class="config">
  <form data-set><section><h2>Dados da empresa</h2><p class="hint">Aparecem no rodapé e nos termos. A lei exige razão social, CNPJ, endereço e contato.</p><div class="two">${f('store_name', 'Nome da loja')}${f('legal_name', 'Razão social')}${f('cnpj', 'CNPJ')}${f('email', 'E-mail de atendimento', '', 'type="email"')}</div>${f('address', 'Endereço completo')}${f('announcement', 'Aviso no topo do site')}${f('promo_title', 'Título da faixa de promoções', 'Ex.: Promoções da semana, Queima de estoque. Os perfumes da faixa se escolhem em Produtos.', 'maxlength="40"')}<label>Quem somos<textarea name="about" rows="4">${esc(s.about)}</textarea></label><button class="btn main">Salvar dados</button></section></form>
  <form data-set><section><h2>Redes sociais e WhatsApp</h2><p class="hint">Deixe vazio para esconder o botão.</p><div class="two">${f('whatsapp', 'WhatsApp', 'Com 55 e DDD, só números.')}${f('instagram', 'Instagram')}${f('tiktok', 'TikTok')}${f('facebook', 'Facebook')}${f('youtube', 'YouTube')}${f('x', 'X')}</div><button class="btn main">Salvar redes</button></section></form>
  <form data-set data-ship><section><h2>Frete</h2><p class="hint">${s.frete_ready ? 'SuperFrete ligado: o cliente escolhe PAC, SEDEX ou Mini Envios, com o preço calculado na hora. Peso: 1 ml = 1 g.' : s.frete_token ? 'Falta o CEP de origem para ligar o SuperFrete.' : 'SuperFrete desligado: falta colocar SUPERFRETE_TOKEN na hospedagem (veja o LEIA-ME). Enquanto isso vale a tabela abaixo.'}</p><div class="two">${f('origin_cep', 'CEP de onde saem as encomendas', '', 'inputmode="numeric" maxlength="9"')}${f('handling_days', 'Dias para postar', 'Somados ao prazo dos Correios.', 'type="number" min="0" max="30"')}<label>Valor a mais em cada envio (R$)<input name="shipping_extra" class="money" inputmode="decimal" value="${toInput(s.shipping_extra)}" placeholder="0,00"><small>Somado ao preço do SuperFrete, para embalagem e outros custos.</small></label></div><h3>Tabela fixa por região</h3><p class="hint">Usada só quando o SuperFrete está desligado ou não responde.</p><table><thead><tr><th>Região</th><th>Valor (R$)</th><th>Prazo (dias úteis)</th></tr></thead><tbody>${Object.entries(regions).map(([k, n]) => `<tr><td>${n}</td><td><input class="money" name="p_${k}" inputmode="decimal" value="${(s.shipping[k].price / 100).toFixed(2).replace('.', ',')}" aria-label="Frete ${n}"></td><td><input class="num" name="d_${k}" type="number" min="1" value="${s.shipping[k].days}" aria-label="Prazo ${n}"></td></tr>`).join('')}</tbody></table><label>Frete grátis a partir de (R$)<input name="free" class="money" inputmode="decimal" value="${toInput(s.free_shipping)}" placeholder="Não oferecer"></label><button class="btn main">Salvar frete</button></section></form>
  <form data-set><section><h2>Pagamento</h2><p class="hint">${s.payments_ready ? 'PagBank conectado.' : 'O PagBank ainda não está conectado. Veja o passo a passo no LEIA-ME.'}</p><div class="two">${f('pix_discount', 'Desconto no Pix (%)', 'Use 0 para não dar desconto.', 'type="number" min="0" max="50"')}${f('installments_max', 'Máximo de parcelas', '', 'type="number" min="1" max="12"')}${f('installments_free', 'Parcelas sem juros', 'Até este número de parcelas, os juros ficam por conta da loja no PagBank. 1 = cliente paga os juros.', 'type="number" min="1" max="12"')}</div><button class="btn main">Salvar pagamento</button></section></form>
  <section data-2fa><h2>Verificação em 2 etapas</h2>${s.two_factor_off ? '<p class="warn"><b>Desligada pela variável ADMIN_2FA_OFF na hospedagem.</b> Apague essa variável na Railway assim que recuperar o acesso.</p>' : ''}
  ${s.two_factor
    ? `<p class="hint">Ligada: além da senha, o painel pede o código do app do celular.</p><form data-2fa-off><div class="two"><label>Senha<input type="password" name="password" autocomplete="current-password" required></label><label>Código do app<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label></div><button class="btn">Desligar</button></form>`
    : '<p class="hint">Além da senha, o painel passa a pedir um código de 6 números que muda a cada 30 segundos no seu celular. Quem descobrir a senha não consegue entrar.</p><button class="btn main" data-2fa-start>Ligar</button><div data-2fa-steps></div>'}</section>
  <form data-pass><section><h2>Senha do painel</h2><div class="two"><label>Senha atual<input type="password" name="current" autocomplete="current-password" required></label><label>Nova senha<input type="password" name="password" autocomplete="new-password" minlength="10" required><small>Pelo menos 10 caracteres.</small></label></div><button class="btn">Trocar senha</button></section></form></div>`;
  $$('[data-set]', main).forEach((form) => form.addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    let patch = d;
    if ('ship' in form.dataset) {
      patch = { origin_cep: d.origin_cep, handling_days: Number(d.handling_days), shipping_extra: toCents(d.shipping_extra) || 0, free_shipping: toCents(d.free), shipping: Object.fromEntries(Object.keys(regions).map((k) => [k, { price: toCents(d[`p_${k}`]), days: Number(d[`d_${k}`]) }])) };
      if (Number.isNaN(patch.free_shipping) || Object.values(patch.shipping).some((r) => Number.isNaN(r.price))) throw new Error('Digite os valores como 19,90.');
    }
    await api('config', 'PUT', patch);
    toast('Configurações salvas.');
  })));
  $('[data-2fa-start]', main)?.addEventListener('click', guard(async (e) => {
    const k = await api('2etapas/chave', 'POST', {});
    e.target.hidden = true;
    $('[data-2fa-steps]', main).innerHTML = `<ol class="steps"><li>No celular, instale o <b>Google Authenticator</b> ou o <b>Microsoft Authenticator</b>.</li>
      <li>No app, toque em <b>+</b> e escolha <b>Inserir chave de configuração</b> (ou "Digitar chave"). Nome: <b>LiquidaPrime</b>. Chave: <code class="key">${esc(k.secret.match(/.{4}/g).join(' '))}</code> Tipo: <b>baseado em tempo</b>. No celular, este link também abre o app: <a href="${esc(k.uri)}">adicionar ao autenticador</a>.</li>
      <li>Digite abaixo o código de 6 números que aparece no app e a senha do painel.</li></ol>
      <form data-2fa-on><div class="two"><label>Código do app<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label><label>Senha do painel<input type="password" name="password" autocomplete="current-password" required></label></div><button class="btn main">Confirmar e ligar</button></form>`;
    $('[data-2fa-on]', main).addEventListener('submit', guard(async (ev) => {
      ev.preventDefault();
      const x = ev.target.elements;
      await api('2etapas/ligar', 'POST', { secret: k.secret, code: x.code.value, password: x.password.value });
      toast('Verificação em 2 etapas ligada. Guarde o celular com cuidado.');
      go('config');
    }));
  }));
  $('[data-2fa-off]', main)?.addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    const x = e.target.elements;
    await api('2etapas/desligar', 'POST', { password: x.password.value, code: x.code.value });
    toast('Verificação em 2 etapas desligada.');
    go('config');
  }));
  $('[data-pass]', main).addEventListener('submit', guard(async (e) => { e.preventDefault(); const x = e.target.elements; await api('senha', 'POST', { current: x.current.value, password: x.password.value }); e.target.reset(); toast('Senha trocada. Outros aparelhos precisam entrar de novo.'); }));
}

api('estado').then((s) => (s.logged ? shell() : login(s.setup))).catch((e) => toast(e.message, true));
