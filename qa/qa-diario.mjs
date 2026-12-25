// QA diário da LiquidaPrime: um robô navega no site como um cliente e confere se tudo funciona.
// Uso: node qa/qa-diario.mjs
// Variáveis (todas opcionais):
//   QA_URL     endereço da loja (padrão https://www.liquidaprime.com.br; para testar no PC: http://localhost:3000)
//   QA_COMPRA  "pix" = cria um pedido de teste até o QR do Pix, sem pagar (padrão); "nao" = para na tela de pagar
//   QA_SAIDA   pasta do relatório e das fotos de tela (padrão qa-resultado)
//   QA_CPF     CPF usado no pedido de teste (padrão: um CPF válido de teste)
// Precisa do Playwright (só para o QA; a loja continua sem pacotes). Sai com código 1 se algo falhar.
//
// O pedido de teste usa o e-mail qa@liquidaprime.com.br: a loja o esconde do painel e das vendas,
// e o cancela sozinho em 2 minutos, devolvendo o estoque. Nenhum dinheiro é cobrado.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = (process.env.QA_URL || 'https://www.liquidaprime.com.br').replace(/\/+$/, '');
const COMPRA = process.env.QA_COMPRA === 'nao' ? 'nao' : 'pix';
const OUT = process.env.QA_SAIDA || 'qa-resultado';
const QA_EMAIL = 'qa@liquidaprime.com.br';
const CLIENTE = {
  name: 'Teste Automatico QA', email: QA_EMAIL, phone: '11987654321', cpf: process.env.QA_CPF || '52998224725',
  cep: '01310100', street: 'Avenida Paulista', number: '1000', district: 'Bela Vista', city: 'São Paulo',
};
// Playwright instalado de forma global (como nas sessões na nuvem): require acha pelo NODE_PATH.
const { chromium } = createRequire(import.meta.url)('playwright');
mkdirSync(OUT, { recursive: true });

const results = []; // { area, step, ok, detail }
const consoleErrors = [];
const started = Date.now();
let area = 'Geral';
const brl = (t) => Number(String(t).replace(/[^\d,]/g, '').replace(',', '.')) || 0;

async function check(step, fn) {
  try {
    const detail = await fn();
    results.push({ area, step, ok: true, detail: detail ?? '' });
  } catch (e) {
    results.push({ area, step, ok: false, detail: String(e?.message || e).split('\n')[0].slice(0, 300) });
  }
}
const must = (cond, msg) => { if (!cond) throw new Error(msg); };

// Atrás de um proxy (sessões na nuvem), as consultas diretas do robô também passam por ele.
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
async function newPage(label, opts) {
  const ctx = await browser.newContext({ ...opts, locale: 'pt-BR' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => consoleErrors.push(`[${label}] ${page.url()} erro de script: ${e.message}`));
  page.on('console', (m) => { // ViaCEP fora da lista do ambiente na nuvem não é defeito da loja.
    if (m.type() === 'error' && !/viacep|ERR_TUNNEL_CONNECTION_FAILED|status of 5\d\d/i.test(m.text())) consoleErrors.push(`[${label}] ${page.url()} ${m.text().slice(0, 200)}`); });
  page.on('response', (r) => {
    // Erros de /api/ já aparecem na etapa que os causou.
    if (!r.url().includes('/api/') && (r.status() >= 500 || (r.status() >= 400 && r.url().startsWith(BASE)))) consoleErrors.push(`[${label}] HTTP ${r.status()} ${r.url()}`);
  });
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: join(OUT, `${name}.png`), fullPage: false }).catch(() => {});

try {
  const { page, ctx } = await newPage('computador', { viewport: { width: 1366, height: 900 } });

  // ---------- 1. Site no ar ----------
  area = 'Site no ar';
  await check('Loja responde (/saude)', async () => {
    const r = await page.request.get(`${BASE}/saude`);
    must(r.ok(), `respondeu ${r.status()}`);
  });
  await check('Página inicial abre com produtos', async () => {
    const t0 = Date.now();
    const r = await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    must(r.status() === 200, `respondeu ${r.status()}`);
    const n = await page.locator('article.card').count();
    must(n >= 4, `só ${n} produtos na página inicial`);
    await shot(page, '01-inicio');
    return `${n} produtos, abriu em ${Date.now() - t0} ms`;
  });

  // ---------- 2. Todas as páginas e fotos ----------
  area = 'Páginas e fotos';
  const sitemap = await (await page.request.get(`${BASE}/sitemap.xml`)).text();
  const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  const productPaths = paths.filter((p) => p.startsWith('/p/'));
  await check('Todas as páginas do mapa do site abrem', async () => {
    must(paths.length > 10, `mapa do site com só ${paths.length} endereços`);
    const bad = [];
    for (let i = 0; i < paths.length; i += 6) {
      await Promise.all(paths.slice(i, i + 6).map(async (p) => {
        const r = await page.request.get(BASE + p);
        if (r.status() !== 200) bad.push(`${p} (${r.status()})`);
      }));
    }
    must(!bad.length, `com erro: ${bad.join(', ')}`);
    return `${paths.length} páginas, ${productPaths.length} produtos`;
  });

  // ---------- 3. Informações de cada produto ----------
  area = 'Produtos';
  const products = [];
  for (const p of productPaths) {
    await page.goto(BASE + p, { waitUntil: 'domcontentloaded' });
    const info = await page.evaluate(() => {
      const sizes = [...document.querySelectorAll('form[data-buy] input[name=v]')];
      return {
        name: document.querySelector('h1')?.textContent.trim() ?? '',
        brand: (document.querySelector('.brand a') ?? document.querySelector('.brand, [itemprop=brand]'))?.textContent.split(' · ')[0].trim() ?? '',
        price: document.querySelector('main .price.xl strong, main .price strong')?.textContent ?? '',
        desc: (document.querySelector('.desc, [itemprop=description], .about, main')?.innerText ?? '').length,
        img: document.querySelector('main img')?.getAttribute('src') ?? '',
        sizes: sizes.length, inStock: sizes.some((s) => !s.disabled), soldOut: /esgotad/i.test(document.querySelector('main')?.innerText ?? ''),
      };
    });
    products.push({ path: p, ...info });
  }
  await check('Cada produto tem nome, marca, preço, descrição e tamanho', async () => {
    const bad = products.filter((x) => !x.name || !x.brand || (!x.soldOut && !(brl(x.price) > 0)) || x.desc < 80 || (!x.soldOut && !x.sizes))
      .map((x) => `${x.path} (${[!x.name && 'sem nome', !x.brand && 'sem marca', !(brl(x.price) > 0) && 'sem preço', x.desc < 80 && 'sem descrição', !x.sizes && 'sem tamanho'].filter(Boolean).join(', ')})`);
    must(!bad.length, bad.join('; '));
    return `${products.length} produtos conferidos`;
  });
  await check('Fotos dos produtos carregam', async () => {
    const imgs = [...new Set(products.map((x) => x.img).filter(Boolean))];
    const bad = [];
    await Promise.all(imgs.map(async (src) => {
      const r = await page.request.get(new URL(src, BASE).href);
      if (!r.ok() || !(r.headers()['content-type'] ?? '').startsWith('image/')) bad.push(src);
    }));
    must(imgs.length >= products.length * 0.9, `só ${imgs.length} fotos para ${products.length} produtos`);
    must(!bad.length, `fotos quebradas: ${bad.join(', ')}`);
    return `${imgs.length} fotos`;
  });
  await check('Há produtos com estoque para vender', async () => {
    const n = products.filter((x) => x.inStock).length;
    must(n >= Math.min(5, products.length), `só ${n} produtos com estoque`);
    return `${n} de ${products.length} com estoque`;
  });

  // ---------- 4. Busca e filtros ----------
  area = 'Busca e filtros';
  const listed = async (path) => {
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    return page.$$eval('article.card', (cards) => cards.map((c) => ({
      name: c.querySelector('h3')?.textContent.trim(), brand: c.querySelector('.brand')?.textContent.trim() ?? '',
      fams: c.querySelector('.fams')?.textContent ?? '', price: c.querySelector('.price strong')?.textContent ?? '',
    })));
  };
  await check('Busca por nome acha o perfume', async () => {
    const r = await listed('/busca?q=yara');
    must(r.some((x) => /yara/i.test(x.name)), 'busca "yara" não achou o Yara');
  });
  await check('Busca ignora acento ("arabe" acha árabes)', async () => {
    const r = await listed('/busca?q=arabe');
    must(r.length > 0, 'busca "arabe" não achou nada');
    return `${r.length} resultados`;
  });
  await check('Busca por nota olfativa ("baunilha")', async () => {
    const r = await listed('/busca?q=baunilha');
    must(r.length > 0, 'busca "baunilha" não achou nada');
    return `${r.length} resultados`;
  });
  await check('Busca sem resultado mostra aviso', async () => {
    await listed('/busca?q=zzzqwerty');
    // Desde 18/12 a busca vazia diz 'Não achamos "<busca>"' e mostra os mais vendidos abaixo.
    must(await page.locator('.empty h2').count(), 'não apareceu o aviso de busca sem resultado');
  });
  const brand = products.find((x) => x.inStock)?.brand;
  await check(`Filtro de marca (${brand}) mostra só essa marca`, async () => {
    const r = await listed(`/busca?marca=${encodeURIComponent(brand)}`);
    must(r.length > 0, 'filtro de marca sem resultado');
    const wrong = r.filter((x) => x.brand !== brand);
    must(!wrong.length, `apareceram de outra marca: ${wrong.map((x) => x.name).join(', ')}`);
    return `${r.length} produtos`;
  });
  await check('Filtro de família olfativa (Floral)', async () => {
    const r = await listed('/busca?familia=Floral');
    must(r.length > 0, 'filtro Floral sem resultado');
    return `${r.length} produtos`;
  });
  await check('Filtro de preço (até R$ 300)', async () => {
    const r = await listed('/busca?ate=300');
    must(r.length > 0, 'filtro de preço sem resultado');
    const wrong = r.filter((x) => brl(x.price) > 300);
    must(!wrong.length, `acima de R$ 300: ${wrong.map((x) => `${x.name} ${x.price}`).join(', ')}`);
    return `${r.length} produtos`;
  });
  await check('Ordenar por menor preço', async () => {
    const r = (await listed('/busca?ordem=menor')).map((x) => brl(x.price)).filter(Boolean);
    must(r.length > 1, 'lista vazia');
    must(r.every((v, i) => i === 0 || v >= r[i - 1]), `fora de ordem: ${r.join(', ')}`);
  });
  await check('Masculinos, femininos, marcas, famílias e mais vendidos abrem com produtos', async () => {
    const empty = [];
    for (const p of ['/masculinos', '/femininos', '/mais-vendidos']) if (!(await listed(p)).length) empty.push(p);
    for (const p of ['/marcas', '/familias']) {
      await page.goto(BASE + p);
      if (!(await page.locator('main a[href^="/marca/"], main a[href^="/familia/"]').count())) empty.push(p);
    }
    must(!empty.length, `vazias: ${empty.join(', ')}`);
  });
  await check('Filtro pelo botão na tela (clique)', async () => {
    await page.goto(`${BASE}/busca`);
    const sel = page.locator('form[data-filters] select[name=ordem]');
    if (await sel.count()) {
      await sel.selectOption('maior');
      const btn = page.locator('form[data-filters] button').first();
      if (await btn.isVisible()) await Promise.all([page.waitForURL(/ordem=maior/, { timeout: 8000 }), btn.click()]);
      else await page.waitForURL(/ordem=maior/, { timeout: 8000 });
    } else {
      await page.locator('form[data-filters] input, form[data-filters] a').first().click();
      await page.waitForLoadState('domcontentloaded');
    }
    await shot(page, '02-filtro');
    return page.url().replace(BASE, '');
  });

  // ---------- 5. Produto, carrinho e frete ----------
  area = 'Carrinho e frete';
  const multi = products.find((x) => x.inStock && x.sizes > 1) ?? products.find((x) => x.inStock);
  await check(`Trocar o tamanho troca o preço (${multi.name})`, async () => {
    await page.goto(BASE + multi.path);
    const radios = page.locator('form[data-buy] input[name=v]:not([disabled])');
    const n = await radios.count();
    if (n < 2) return 'produto com um tamanho só';
    const prices = [];
    for (let i = 0; i < n; i++) { await radios.nth(i).check({ force: true }); await page.waitForTimeout(150); prices.push(await page.locator('main .price.xl strong, main .price strong').first().textContent()); }
    must(new Set(prices).size > 1, `o preço não mudou: ${prices.join(' / ')}`);
    return prices.map((p) => p.replace(/\s+/g, ' ').trim()).join(' / ');
  });
  await check('Frete na página do produto', async () => {
    await page.fill('form.ship input[name=cep]', '01310-100');
    await page.click('form.ship button');
    await page.waitForFunction(() => (document.querySelector('form.ship p')?.textContent ?? '').trim().length > 0, null, { timeout: 15000 });
    const t = (await page.textContent('form.ship p')).replace(/\s+/g, ' ').trim();
    must(/R\$|grátis/i.test(t), `frete sem valor: ${t}`);
    return t.slice(0, 120);
  });
  await check('Adicionar ao carrinho', async () => {
    await page.locator('form[data-buy] input[name=v]:not([disabled])').first().check({ force: true });
    await page.click('form[data-buy] .buy-btns button.line');
    await page.waitForFunction(() => Number(document.querySelector('.cart-n')?.textContent) > 0, null, { timeout: 5000 });
    await page.goto(`${BASE}/carrinho`);
    await page.waitForSelector('[data-next]', { timeout: 8000 });
    await shot(page, '03-carrinho');
  });
  await check('Frete no carrinho', async () => {
    await page.fill('#c-cep', '01310100');
    await page.click('form[data-cep] button');
    await page.waitForFunction(() => /R\$|Grátis/.test(document.querySelector('form[data-cep]')?.textContent ?? ''), null, { timeout: 15000 });
    return (await page.textContent('form[data-cep]')).replace(/\s+/g, ' ').trim().slice(0, 150);
  });
  await check('Cupom inválido mostra aviso', async () => {
    // Depois do frete o carrinho ainda se redesenha uma vez (escolha de PAC/SEDEX); esperar evita digitar no campo que vai sumir.
    await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(1000);
    await page.fill('#c-cup', 'NAOEXISTE123');
    await page.click('form[data-coupon] button');
    await page.waitForSelector('form[data-coupon] .err', { timeout: 8000 });
    await page.fill('#c-cup', ''); await page.click('form[data-coupon] button'); await page.waitForTimeout(500);
  });

  // ---------- 6. Pagamento ----------
  area = 'Pagamento';
  let orderUrl = '';
  await check('Tela de pagamento abre com o resumo', async () => {
    await page.goto(`${BASE}/checkout`);
    await page.waitForSelector('[data-sum] *', { timeout: 10000 });
    for (const [k, v] of Object.entries(CLIENTE)) await page.fill(`form.co input[name=${k}]`, v);
    await page.waitForTimeout(800);
    await shot(page, '04-checkout');
    const sum = (await page.textContent('[data-sum]')).replace(/\s+/g, ' ');
    must(/Total/i.test(sum) && /R\$/.test(sum), `resumo sem total: ${sum.slice(0, 120)}`);
    return sum.slice(0, 160);
  });
  if (COMPRA === 'pix') {
    await check('Pix: pedido de teste gera o QR Code do PagBank (sem pagar)', async () => {
      await page.locator('form.co input[name=method][value=pix]').check({ force: true });
      await page.click('form.co button[type=submit]');
      // Etapa de conferência: os dados digitados aparecem na tela e o pedido só nasce no segundo botão.
      await page.waitForFunction(() => document.querySelector('[data-review]')?.hidden === false || (document.querySelector('form.co .form-err')?.textContent ?? '').trim(), null, { timeout: 10000 });
      if (await page.locator('[data-review]').isVisible()) {
        must((await page.textContent('[data-review]')).includes(QA_EMAIL), 'a conferência não mostra o e-mail digitado');
        await shot(page, '04-conferencia');
        await page.click('form.co button[type=submit]');
      }
      // Ou a loja vai para a página do pedido, ou mostra o erro na própria tela de pagamento.
      await page.waitForFunction(() => location.pathname.startsWith('/pedido/') || (document.querySelector('form.co .form-err')?.textContent ?? '').trim(), null, { timeout: 30000 });
      if (!page.url().includes('/pedido/')) {
        await shot(page, '05-pix-erro');
        throw new Error(`a loja respondeu: "${(await page.textContent('form.co .form-err')).trim()}"`);
      }
      orderUrl = page.url();
      await page.waitForLoadState('domcontentloaded');
      await shot(page, '05-pix');
      const simulated = await page.locator('[data-simulate]').count();
      must(!simulated, 'o site está em modo de teste (pagamento simulado ligado)');
      const code = await page.locator('textarea[aria-label="Código Pix"]').inputValue().catch(() => '');
      must(code.startsWith('000201'), 'o código Pix não apareceu');
      const qr = await page.locator('img[alt="QR Code do Pix"]').count();
      return `código Pix ok${qr ? ' e QR Code na tela' : ', mas sem a imagem do QR Code'}`;
    });
    await check('Acompanhar pedido acha o pedido de teste', async () => {
      if (!orderUrl) return 'pulado: o Pix não gerou pedido';
      const code = (await page.textContent('main')).match(/LP-[A-Z0-9]+/)?.[0];
      must(code, 'o número do pedido não aparece');
      await page.goto(`${BASE}/rastrear`);
      await page.fill('input[name=code]', code);
      await page.fill('input[name=email]', QA_EMAIL);
      await Promise.all([page.waitForLoadState('domcontentloaded'), page.click('form.track button')]);
      must((await page.textContent('main')).includes(code), 'o rastreio não mostrou o pedido');
      return code;
    });
  }
  await ctx.close();

  // ---------- 7. Celular ----------
  area = 'Celular';
  const m = await newPage('celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await check('Início no celular sem rolagem para o lado', async () => {
    await m.page.goto(`${BASE}/`);
    const wide = await m.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await shot(m.page, '06-celular-inicio');
    must(wide <= 2, `a página é ${wide}px mais larga que a tela`);
  });
  await check('Produto no celular: botão de comprar visível', async () => {
    await m.page.goto(BASE + multi.path);
    must(await m.page.locator('[data-buybar], form[data-buy] button[name=go]').first().isVisible(), 'botão Comprar não aparece');
    await shot(m.page, '07-celular-produto');
  });
  await check('Filtros no celular abrem e aplicam', async () => {
    await m.page.goto(`${BASE}/busca`);
    const open = m.page.locator('[data-fbox] > summary').first();
    must(await open.count(), 'não achei o botão de filtros');
    await open.click();
    await m.page.waitForTimeout(400);
    must(await m.page.locator('.fsheet').isVisible(), 'a tela de filtros não abriu');
    await shot(m.page, '08-celular-filtros');
    const opt = m.page.locator('.fsheet input[type=checkbox], .fsheet input[type=radio]').first();
    if (!(await opt.count())) return 'abriu (sem opções para marcar)';
    await opt.check({ force: true });
    await Promise.all([m.page.waitForLoadState('domcontentloaded'), m.page.locator('.fsheet-f button').click()]);
    must(m.page.url().includes('?'), 'o filtro não foi aplicado');
    return m.page.url().replace(BASE, '');
  });
  await m.ctx.close();
} catch (e) {
  results.push({ area, step: 'O robô parou no meio', ok: false, detail: String(e?.message || e).split('\n')[0] });
} finally {
  await browser.close();
}

// ---------- Relatório ----------
const failed = results.filter((r) => !r.ok);
area = 'Erros no navegador';
if (consoleErrors.length) results.push({ area, step: 'Erros de script ou páginas com erro', ok: false, detail: [...new Set(consoleErrors)].slice(0, 10).join(' | ') });
const fails = results.filter((r) => !r.ok);
const when = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
const lines = [
  `# QA diário da LiquidaPrime: ${fails.length ? `${fails.length} problema(s)` : 'tudo funcionando'}`,
  '', `${when} (Brasília) · ${BASE} · ${results.length} verificações · ${Math.round((Date.now() - started) / 1000)} s · compra: ${COMPRA === 'pix' ? 'até o QR do Pix, sem pagar' : 'até a tela de pagar'}`, '',
];
if (fails.length) lines.push('## O que falhou', '', ...fails.map((r) => `- **${r.area}: ${r.step}.** ${r.detail}`), '');
lines.push('## Tudo o que foi verificado', '', '| Área | Verificação | Resultado |', '|---|---|---|',
  ...results.map((r) => `| ${r.area} | ${r.step} | ${r.ok ? 'ok' : 'FALHOU'}${r.detail ? `: ${String(r.detail).replace(/\|/g, '/').slice(0, 160)}` : ''} |`));
const md = lines.join('\n');
writeFileSync(join(OUT, 'relatorio.md'), md + '\n');
writeFileSync(join(OUT, 'relatorio.json'), JSON.stringify({ base: BASE, when, compra: COMPRA, ok: !fails.length, results }, null, 2));
console.log(md);
process.exit(failed.length || fails.length ? 1 : 0);
