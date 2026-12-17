// Medidor de peso e velocidade da LiquidaPrime (skill /leve).
// Abre as páginas principais como um celular em 4G e como um computador, e mede:
// quanto a página pesa, quantos arquivos baixa, quando aparece o conteúdo principal (LCP),
// se algo pula na tela (CLS), quanto o navegador fica travado (TBT), fotos maiores que o necessário
// e quanto do CSS/JS baixado não é usado.
// Uso: node leve/medir.mjs
// Variáveis (todas opcionais):
//   LEVE_URL    endereço da loja (padrão https://www.liquidaprime.com.br; no PC: http://localhost:3000)
//   LEVE_SAIDA  pasta do relatório (padrão leve-resultado)
//   LEVE_FOTOS  "1" = tira fotos de tela de cada página (para comparar antes/depois com leve/comparar.mjs)
//   LEVE_VEZES  quantas vezes medir cada página no celular (padrão 3; vale a mediana)
// Precisa do Playwright (só para a medição; a loja continua sem pacotes). Não cria pedidos.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const BASE = (process.env.LEVE_URL || 'https://www.liquidaprime.com.br').replace(/\/+$/, '');
const OUT = process.env.LEVE_SAIDA || 'leve-resultado';
const FOTOS = process.env.LEVE_FOTOS === '1';
const VEZES = Math.max(1, Number(process.env.LEVE_VEZES) || 3);
const { chromium } = createRequire(import.meta.url)('playwright');
mkdirSync(OUT, { recursive: true });

// Metas (as mesmas de references/metas.md).
const META = { lcpCel: 2500, clsMax: 0.1, tbtMax: 200, pesoCel: 500 * 1024, arquivos: 30 };

const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const isLocal = /localhost|127\.0\.0\.1/.test(BASE);
const browser = await chromium.launch(proxy && !isLocal ? { proxy: { server: proxy } } : {});

// Celular médio em 4G (mesmo perfil do Lighthouse "Slow 4G": 150 ms, 1,6 Mbps, CPU 4x mais lenta).
const CEL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 13; moto g) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' };
const PC = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 };

// Descobre um produto e uma marca reais na página inicial.
async function descobrirPaginas() {
  const ctx = await browser.newContext(PC);
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  const produto = await page.$eval('a[href^="/p/"]', (a) => a.getAttribute('href')).catch(() => null);
  await ctx.close();
  return [
    ['Início', '/'],
    ['Masculinos', '/masculinos'],
    ['Mais vendidos', '/mais-vendidos'],
    ['Busca', '/busca?q=perfume'],
    ...(produto ? [['Produto', produto]] : []),
    ['Carrinho', '/carrinho'],
  ];
}

async function medir(nome, path, perfil, { fotos = false, cobertura = false } = {}) {
  const ctx = await browser.newContext({ ...perfil, locale: 'pt-BR' });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  if (perfil === CEL) {
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  const arquivos = new Map(); // requestId -> { url, tipo, bytes }
  cdp.on('Network.responseReceived', (e) => arquivos.set(e.requestId, { url: e.response.url, tipo: e.type, bytes: 0, status: e.response.status, enc: e.response.headers['content-encoding'] || e.response.headers['Content-Encoding'] || '', cache: e.response.headers['cache-control'] || e.response.headers['Cache-Control'] || '' }));
  cdp.on('Network.loadingFinished', (e) => { const a = arquivos.get(e.requestId); if (a) a.bytes = e.encodedDataLength; });

  await page.addInitScript(() => {
    window.__leve = { lcp: 0, cls: 0, tbt: 0, lcpEl: '', pulos: [] };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__leve.lcp = e.startTime; window.__leve.lcpEl = e.element ? (e.element.tagName + (e.element.className ? '.' + String(e.element.className).split(' ')[0] : '')) : ''; } }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) {
      window.__leve.cls += e.value;
      // Quem pulou: guarda os elementos dos pulos que contam (acima de 0,01).
      if (e.value > 0.01) for (const src of e.sources || []) { const n = src.node; if (n && n.nodeType === 1) window.__leve.pulos.push(n.tagName.toLowerCase() + (typeof n.className === 'string' && n.className ? '.' + n.className.split(' ')[0] : '')); }
    } }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__leve.tbt += Math.max(0, e.duration - 50); }).observe({ type: 'longtask', buffered: true });
  });
  if (cobertura) await Promise.all([page.coverage.startCSSCoverage(), page.coverage.startJSCoverage({ resetOnNavigation: false })]);

  const t0 = Date.now();
  const resp = await page.goto(BASE + path, { waitUntil: 'load', timeout: 60000 });
  const carregou = Date.now() - t0;
  await page.waitForTimeout(1500);
  // Rola até o fim e volta, como quem olha a página (carrega as fotos "preguiçosas").
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } window.scrollTo(0, 0); });
  await page.waitForTimeout(800);

  const m = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
    // Fotos baixadas maiores que o dobro do tamanho mostrado (2x por causa das telas de alta definição).
    const dpr = window.devicePixelRatio || 1;
    const fotosGrandes = [...document.images].filter((i) => i.complete && i.naturalWidth && i.clientWidth)
      .filter((i) => i.naturalWidth > i.clientWidth * Math.max(2, dpr) * 1.15)
      .map((i) => `${i.currentSrc.replace(location.origin, '')} (${i.naturalWidth}px para ${i.clientWidth}px na tela)`);
    const semTamanho = [...document.images].filter((i) => !i.getAttribute('width') || !i.getAttribute('height')).map((i) => i.currentSrc.replace(location.origin, '') || i.outerHTML.slice(0, 80));
    const dobra = window.innerHeight;
    const preguicaNaDobra = [...document.images].filter((i) => i.loading === 'lazy' && i.getBoundingClientRect().top < dobra && i.clientWidth > 0).map((i) => i.currentSrc.replace(location.origin, ''));
    return { ...window.__leve, fcp, ttfb: nav ? nav.responseStart : 0, html: nav ? nav.encodedBodySize : 0, htmlAberto: nav ? nav.decodedBodySize : 0,
      dom: document.getElementsByTagName('*').length, fotosGrandes: [...new Set(fotosGrandes)], semTamanho: [...new Set(semTamanho)], preguicaNaDobra };
  });

  let sobra = null;
  if (cobertura) {
    const [css, js] = await Promise.all([page.coverage.stopCSSCoverage(), page.coverage.stopJSCoverage()]);
    const conta = (lista) => lista.filter((e) => e.url.startsWith(BASE) || e.url === '' || e.url.startsWith(page.url())).reduce((acc, e) => {
      const total = e.text?.length ?? e.source?.length ?? 0;
      const usado = e.ranges ? e.ranges.reduce((s, r) => s + r.end - r.start, 0) : (e.functions || []).flatMap((f) => f.ranges).filter((r) => r.count > 0).reduce((s, r) => s + r.endOffset - r.startOffset, 0);
      return { total: acc.total + total, usado: acc.usado + Math.min(usado, total) };
    }, { total: 0, usado: 0 });
    sobra = { css: conta(css), js: conta(js) };
  }
  if (fotos) {
    const sufixo = perfil === CEL ? 'celular' : 'computador';
    // Espera todas as fotos terminarem de carregar, para o "antes" e o "depois" saírem iguais.
    await page.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 5000); }); })));
    await page.waitForTimeout(300);
    const arq = `${nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${sufixo}.png`;
    await page.screenshot({ path: join(OUT, 'fotos', arq), fullPage: true, animations: 'disabled' }).catch(() => {});
  }
  const lista = [...arquivos.values()];
  const porTipo = {};
  for (const a of lista) porTipo[a.tipo] = (porTipo[a.tipo] || 0) + a.bytes;
  const daLoja = lista.filter((a) => a.url.startsWith(BASE));
  const semCompressao = daLoja.filter((a) => /Document|Stylesheet|Script|Fetch|XHR/.test(a.tipo) && a.bytes > 1024 && !a.enc).map((a) => a.url.replace(BASE, ''));
  const semCache = daLoja.filter((a) => /Image|Font|Stylesheet|Script/.test(a.tipo) && !/max-age=[1-9]/.test(a.cache)).map((a) => a.url.replace(BASE, ''));
  const deFora = lista.filter((a) => !a.url.startsWith(BASE) && !a.url.startsWith('data:')).map((a) => a.url);
  await ctx.close();
  return { nome, path, status: resp?.status(), carregou, ...m, peso: lista.reduce((s, a) => s + a.bytes, 0), arquivos: lista.length, porTipo,
    maiores: lista.sort((a, b) => b.bytes - a.bytes).slice(0, 5).map((a) => ({ url: a.url.replace(BASE, ''), kb: +(a.bytes / 1024).toFixed(1) })),
    semCompressao, semCache: [...new Set(semCache)], deFora, sobra };
}

const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

const paginas = await descobrirPaginas();
const resultado = { quando: new Date().toISOString(), site: BASE, celular: [], computador: [] };
if (FOTOS) mkdirSync(join(OUT, 'fotos'), { recursive: true });
for (const [nome, path] of paginas) {
  const rodadas = [];
  for (let i = 0; i < VEZES; i++) rodadas.push(await medir(nome, path, CEL, { fotos: FOTOS && i === 0, cobertura: i === 0 }));
  const base = rodadas[0];
  for (const k of ['lcp', 'fcp', 'tbt', 'ttfb', 'carregou', 'cls']) base[k] = mediana(rodadas.map((r) => r[k]));
  resultado.celular.push(base);
  resultado.computador.push(await medir(nome, path, PC, { fotos: FOTOS }));
  process.stdout.write('.');
}
await browser.close();
console.log();

// Compara com a medição anterior, se houver.
const anteriorArq = join(OUT, 'medicao.json');
const anterior = existsSync(anteriorArq) ? JSON.parse(readFileSync(anteriorArq, 'utf8')) : null;
if (anterior) writeFileSync(join(OUT, 'medicao-anterior.json'), JSON.stringify(anterior, null, 2));
writeFileSync(anteriorArq, JSON.stringify(resultado, null, 2));

const kb = (b) => `${(b / 1024).toFixed(0)} KB`;
const s = (ms) => `${(ms / 1000).toFixed(1)} s`;
const ok = (cond) => (cond ? 'ok' : '**acima da meta**');
const antes = (nome, campo) => anterior?.celular.find((p) => p.nome === nome)?.[campo];
const delta = (nome, campo, atual, fmt) => { const a = antes(nome, campo); return a == null ? '' : ` (antes ${fmt(a)})`; };

const L = [];
L.push(`# Medição de peso e velocidade: ${BASE}`, '', `${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} (horário de Brasília). Celular médio em 4G, mediana de ${VEZES} medições.`, '');
L.push('## Celular (4G)', '', '| Página | Conteúdo aparece (LCP) | Primeira pintura | Peso | Arquivos | Tela pula (CLS) | Travado (TBT) |', '|---|---|---|---|---|---|---|');
for (const p of resultado.celular) L.push(`| ${p.nome} | ${s(p.lcp)} ${ok(p.lcp <= META.lcpCel)}${delta(p.nome, 'lcp', p.lcp, s)} | ${s(p.fcp)} | ${kb(p.peso)} ${ok(p.peso <= META.pesoCel)}${delta(p.nome, 'peso', p.peso, kb)} | ${p.arquivos} | ${p.cls.toFixed(3)} ${ok(p.cls <= META.clsMax)} | ${Math.round(p.tbt)} ms ${ok(p.tbt <= META.tbtMax)} |`);
L.push('', '## Computador', '', '| Página | LCP | Peso | Arquivos | CLS |', '|---|---|---|---|---|');
for (const p of resultado.computador) L.push(`| ${p.nome} | ${s(p.lcp)} | ${kb(p.peso)} | ${p.arquivos} | ${p.cls.toFixed(3)} |`);

L.push('', '## Pontos para deixar mais leve', '');
// Agrupa por tipo de problema: cada arquivo aparece uma vez, com as páginas onde foi visto.
const grupos = new Map(); // tipo -> Map(item -> Set(onde))
const anota = (tipo, item, onde) => { if (!grupos.has(tipo)) grupos.set(tipo, new Map()); const g = grupos.get(tipo); if (!g.has(item)) g.set(item, new Set()); g.get(item).add(onde); };
for (const lista of [resultado.celular, resultado.computador]) for (const p of lista) {
  const onde = `${p.nome} (${lista === resultado.celular ? 'celular' : 'computador'})`;
  for (const f of p.fotosGrandes) anota('Fotos maiores que o necessário (baixa mais do que mostra)', f.replace(/ \(.*/, ''), onde);
  for (const f of p.semTamanho) anota('Fotos sem largura/altura no HTML (a tela pode pular)', f, onde);
  for (const f of p.preguicaNaDobra) anota('Fotos da primeira tela com carregamento adiado (atrasa o conteúdo principal)', f, onde);
  for (const f of p.semCompressao) anota('Arquivos sem compressão', f, onde);
  for (const f of p.semCache) anota('Arquivos sem cache no navegador', f, onde);
  for (const f of p.deFora) anota('Arquivos de outros sites', f, onde);
  if (p.cls > META.clsMax) for (const el of new Set(p.pulos)) anota(`Elementos que pulam na tela (CLS acima de ${META.clsMax})`, el, onde);
  if (p.sobra) {
    const pc = (x) => (x.total ? Math.round((1 - x.usado / x.total) * 100) : 0);
    if (pc(p.sobra.css) > 60) anota('CSS baixado e não usado na página', `${pc(p.sobra.css)}% de ${kb(p.sobra.css.total)}`, onde);
    if (pc(p.sobra.js) > 60 && p.sobra.js.total > 8192) anota('JS baixado e não usado na página', `${pc(p.sobra.js)}% de ${kb(p.sobra.js.total)}`, onde);
  }
  if (p.dom > 1500) anota('Páginas com muitos elementos (meta: até 1.500)', `${p.dom} elementos`, onde);
  if (p.status >= 400) anota('Páginas com erro', `resposta ${p.status}`, onde);
}
if (!grupos.size) L.push('- Nenhum ponto automático encontrado.');
for (const [tipo, itens] of grupos) {
  L.push(`### ${tipo} (${itens.size})`, '');
  const linhas = [...itens].map(([item, ondes]) => `- ${item}: ${[...ondes].join(', ')}`);
  L.push(...linhas.slice(0, 10), ...(linhas.length > 10 ? [`- e mais ${linhas.length - 10}`] : []), '');
}
L.push('', '## Maiores arquivos (celular)', '');
for (const p of resultado.celular) L.push(`- ${p.nome}: ${p.maiores.map((a) => `${a.url.slice(0, 60)} ${a.kb} KB`).join('; ')}`);
L.push('', 'Metas: conteúdo em até 2,5 s no celular 4G (objetivo do projeto: abrir em até 2 s), peso até 500 KB, CLS até 0,1, TBT até 200 ms.');
writeFileSync(join(OUT, 'relatorio.md'), L.join('\n') + '\n');
console.log(L.join('\n'));
