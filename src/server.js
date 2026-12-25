import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { brotliCompressSync, gzipSync, constants as zlib } from 'node:zlib';
import { join, extname } from 'node:path';
import { all, get, run, settings, categories, listProducts, productBy, brands, families, endPromos, UPLOAD_DIR } from './db.js';
import { checkEmail } from './email-valido.js';
import { emailAccess } from './email.js';
import { UserError, rateLimit, normalize, slugify } from './util.js';
import * as pages from './pages.js';
import { quote, createOrder, shippingFor, orderByToken, itemsOf, markPaid, syncOrder, paymentNotice, expireOrders } from './orders.js';
import { simulated, paymentsReady, pagbankAccess, validSignature, noticeOrderId, WEBHOOK_PATH, BASE_URL, PRODUCTION } from './payments.js';
import { adminRoutes, isAdmin, announceSetup, cleanPhotos } from './admin.js';
import { illustration } from './illustrations.js';
import { staticFile, asset, STORE_CSS_HASH, SPECULATION_HASH, FONTS } from './assets.js';

if (PRODUCTION && !BASE_URL.startsWith('https://')) {
  console.error('Em produção, BASE_URL precisa ser o endereço https da loja. Confira o arquivo .env.');
  process.exit(1);
}

const BASE_HOST = BASE_URL ? new URL(BASE_URL).host : '';
const TYPES = { '.woff2': 'font/woff2', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' };

const SECURITY = {
  'Content-Security-Policy': `default-src 'self'; script-src 'self' ${SPECULATION_HASH}; style-src 'self' ${STORE_CSS_HASH}; font-src 'self'; img-src 'self' data: blob:; connect-src 'self' https://viacep.com.br; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Navegadores antigos que não entendem frame-ancestors; e nada de câmera, microfone ou localização.
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), usb=(), interest-cohort=()',
  ...(BASE_URL.startsWith('https://') && { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' }),
};

// Texto (HTML, CSS, JS, SVG) vai comprimido quando o navegador aceita: bem menos dados no 4G.
function send(res, status, headers, body) {
  const accept = String(res.req.headers['accept-encoding'] ?? '');
  const type = String(headers['Content-Type'] ?? '');
  let encoding;
  if (body.length > 1024 && /^(text\/|image\/svg|application\/(json|xml))/.test(type)) {
    if (/\bbr\b/.test(accept)) { body = brotliCompressSync(body, { params: { [zlib.BROTLI_PARAM_QUALITY]: 5 } }); encoding = 'br'; }
    else if (/\bgzip\b/.test(accept)) { body = gzipSync(body); encoding = 'gzip'; }
    headers = { ...headers, Vary: 'Accept-Encoding', ...(encoding && { 'Content-Encoding': encoding }) };
  }
  res.writeHead(status, { ...headers, 'Content-Length': Buffer.byteLength(body) });
  res.end(res.req.method === 'HEAD' ? undefined : body);
}

const page = (res, body, status = 200, headers = {}) => send(res, status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...headers }, body);
const json = (res, data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
const redirect = (res, to) => { res.writeHead(303, { Location: to }); res.end(); };
const notFound = (res) => page(res, pages.messagePage('Página não encontrada', 'O endereço pode ter mudado ou o produto saiu da loja.'), 404);

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new UserError('O arquivo é grande demais.', 413);
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

// Barreira contra pedidos forjados por outros sites (CSRF).
function sameOrigin(req) {
  const site = req.headers['sec-fetch-site'];
  if (site) return site === 'same-origin' || site === 'none';
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return [req.headers.host, BASE_HOST].includes(new URL(origin).host); } catch { return false; }
}

// TRUST_PROXY: nome do cabeçalho em que a hospedagem informa o IP do cliente, ou 1 para X-Forwarded-For.
const PROXY = (process.env.TRUST_PROXY ?? '').toLowerCase();
const IP_HEADER = PROXY === '1' ? 'x-forwarded-for' : PROXY;
const clientIp = (req) => (IP_HEADER && String(req.headers[IP_HEADER] ?? '').split(',').pop().trim()) || req.socket.remoteAddress;
const orderOr404 = (token) => orderByToken(token) ?? (() => { throw new UserError('Pedido não encontrado.', 404); })();

async function refresh(order) {
  if (paymentsReady && order.status === 'pendente' && Date.now() - order.checked > 8000) {
    try { await syncOrder(order); } catch (e) { console.error(`[consulta] ${order.code}:`, e.message); }
    return orderByToken(order.token);
  }
  return order;
}

const shopApi = [
  ['POST', /^\/api\/carrinho$/, ({ body }) => quote(body)],
  ['GET', /^\/api\/frete$/, async ({ url }) => {
    // Página do produto: frete do tamanho escolhido (v) na quantidade (q).
    const v = Number(url.searchParams.get('v'));
    const item = Number.isSafeInteger(v) && v > 0 ? (await quote({ items: [{ v, q: url.searchParams.get('q') || 1 }] })).lines[0] : null;
    const total = item ? item.price * item.qty : Number(url.searchParams.get('total')) || 0;
    const r = await shippingFor(url.searchParams.get('cep'), total, item ? [{ label: item.label, qty: item.qty }] : []);
    if (!r) throw new UserError('CEP não encontrado. Confira os 8 números.');
    return r;
  }],
  ['GET', /^\/api\/sugestoes$/, ({ url }) => {
    const q = (url.searchParams.get('q') ?? '').slice(0, 80);
    return normalize(q).length < 2 ? [] : listProducts({ q, limit: 6 }).items.map((p) => ({ name: p.name, slug: p.slug, price: p.price, image: p.images[0] }));
  }],
  ['GET', /^\/api\/cards$/, ({ url }) => {
    const ids = (url.searchParams.get('ids') ?? '').split(',').map(Number).filter((n) => Number.isSafeInteger(n) && n > 0).slice(0, 48);
    const found = new Map(listProducts({ ids, limit: 48 }).items.map((p) => [p.id, p]));
    const items = ids.map((i) => found.get(i)).filter(Boolean);
    return { ids: items.map((p) => p.id), html: String(pages.grid(items)) };
  }],
  ['POST', /^\/api\/email$/, ({ body, ip }) => {
    rateLimit(`email:${ip}`, 40, 10 * 60_000);
    return checkEmail(body.email);
  }],
  ['POST', /^\/api\/pedidos$/, async ({ body, ip }) => {
    rateLimit(`pedido:${ip}`, 12, 10 * 60_000);
    const o = await createOrder(body);
    return { url: `/pedido/${o.token}` };
  }],
  ['GET', /^\/api\/pedido\/([\w-]{32})$/, async ({ params }) => ({ status: (await refresh(orderOr404(params[0]))).status })],
  ['POST', /^\/api\/pedido\/([\w-]{32})\/simular$/, ({ params }) => {
    if (!simulated) throw new UserError('Disponível só no modo de teste.', 403);
    markPaid(orderOr404(params[0]).id, 'teste');
    return { ok: true };
  }],
  ['POST', /^\/api\/pedido\/([\w-]{32})\/avaliar$/, ({ params, body }) => {
    const o = orderOr404(params[0]);
    const productId = Number(body.product_id);
    const rating = Number(body.rating);
    if (o.status !== 'entregue' || !itemsOf(o.id).some((i) => i.product_id === productId)) throw new UserError('Você poderá avaliar depois de receber o produto.', 403);
    if (![1, 2, 3, 4, 5].includes(rating)) throw new UserError('Escolha uma nota de 1 a 5.');
    if (!get('SELECT 1 FROM products WHERE id = ?', productId)) throw new UserError('Este produto saiu da loja.', 410);
    run('INSERT OR IGNORE INTO reviews (product_id, order_id, name, rating, text, created) VALUES (?, ?, ?, ?, ?, ?)',
      productId, o.id, o.name.split(' ')[0], rating, String(body.text ?? '').trim().slice(0, 600), Date.now());
    return { ok: true };
  }],
];

async function handleApi(ctx, routes, admin) {
  const { req, res, url } = ctx;
  for (const [method, pattern, fn, open] of routes) {
    const m = method === req.method && url.pathname.match(pattern);
    if (!m) continue;
    if (admin && !open && !isAdmin(req)) throw new UserError('Sua sessão terminou. Entre de novo.', 401);
    if (method !== 'GET') {
      if (!sameOrigin(req)) throw new UserError('Pedido recusado.', 403);
      if (url.pathname === '/api/admin/fotos') ctx.buffer = await readBody(req, 8_000_000);
      else {
        const text = (await readBody(req, 200_000)).toString('utf8');
        try { ctx.body = text ? JSON.parse(text) : {}; } catch { throw new UserError('Dados inválidos.'); }
        if (ctx.body === null || typeof ctx.body !== 'object') throw new UserError('Dados inválidos.');
      }
    }
    ctx.params = m.slice(1);
    const out = await fn(ctx);
    if (!res.headersSent) json(res, out);
    return;
  }
  throw new UserError('Endereço não encontrado.', 404);
}

async function serveFile(res, path, cache) {
  try {
    const data = await readFile(path);
    send(res, 200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'Cache-Control': cache }, data);
  } catch { notFound(res); }
}

function sitemap() {
  const urls = ['/', '/ofertas', '/mais-vendidos', '/masculinos', '/femininos', '/marcas', '/familias', ...categories().filter((c) => c.n).map((c) => `/c/${c.slug}`),
    ...brands().map((b) => `/marca/${slugify(b.name)}`), ...families().map((f) => `/familia/${slugify(f.name)}`),
    ...all('SELECT slug FROM products WHERE active = 1').map((p) => `/p/${p.slug}`), ...pages.INFO.map((s) => `/${s}`)];
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${BASE_URL}${u}</loc></url>`).join('')}</urlset>`;
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://loja');
  const path = url.pathname;
  const ctx = { req, res, url, ip: clientIp(req), body: {} };
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);

  if (path === '/saude') { get('SELECT 1 AS ok'); return json(res, { ok: true }); }
  // Se o PagBank já liberou a conta para vender (sem cobrar nada). Usado para acompanhar a homologação.
  // Aberto a todos, diz só "liberado" ou "bloqueado"; o motivo (bloqueado, token inválido...) fica no Resumo do painel.
  if (path === '/saude/email') return json(res, { email: (await emailAccess()).state });
  if (path === '/saude/pagbank') return json(res, { pagbank: (await pagbankAccess()) === 'liberado' ? 'liberado' : 'bloqueado' });
  // Um endereço só: www, sem www e o endereço da hospedagem levam ao domínio oficial.
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '');
  if (PRODUCTION && host !== BASE_HOST && (req.method === 'GET' || req.method === 'HEAD')) {
    res.writeHead(301, { Location: BASE_URL + path.replace(/^\/+/, '/') + url.search, 'Cache-Control': 'no-cache' });
    return res.end();
  }

  if (path.startsWith('/api/admin/')) return handleApi(ctx, adminRoutes, true);
  if (path.startsWith('/api/')) return handleApi(ctx, shopApi, false);

  if (req.method === 'POST' && path === WEBHOOK_PATH) {
    const raw = await readBody(req, 100_000);
    if (!paymentsReady) return json(res, { ok: true });
    if (!validSignature(req, raw)) return json(res, { error: 'assinatura inválida' }, 401);
    let body = {};
    try { body = JSON.parse(raw.toString('utf8') || '{}') ?? {}; } catch { /* aviso sem corpo válido */ }
    const id = noticeOrderId(body);
    if (!id) return json(res, { ok: true });
    try { await paymentNotice(id); } catch (e) {
      console.error('[aviso]', e.message);
      // 404: pedido inexistente no PagBank. Os demais erros pedem nova tentativa.
      if (e.status !== 404) return json(res, { error: 'tente de novo' }, 500);
    }
    return json(res, { ok: true });
  }

  if (req.method === 'POST' && path === '/rastrear') {
    if (!sameOrigin(req)) throw new UserError('Pedido recusado.', 403);
    rateLimit(`rastrear:${ctx.ip}`, 15, 10 * 60_000);
    const f = new URLSearchParams((await readBody(req, 10_000)).toString('utf8'));
    const o = get('SELECT token FROM orders WHERE code = ? AND email = ?', (f.get('code') ?? '').trim().toUpperCase(), (f.get('email') ?? '').trim().toLowerCase());
    return o ? redirect(res, `/pedido/${o.token}`) : page(res, pages.trackPage('Não achamos um pedido com esse número e e-mail. Confira os dois e tente de novo.'), 404);
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }

  const file = staticFile(path);
  if (file) {
    // Com a versão certa no endereço (?v=...), o navegador guarda por um ano; sem ela, confere sempre.
    const fixed = url.searchParams.get('v') === file.version || FONTS.includes(path);
    return send(res, 200, { 'Content-Type': TYPES[extname(path)], 'Cache-Control': fixed ? 'public, max-age=31536000, immutable' : 'no-cache' }, file.data);
  }
  let m;
  if ((m = path.match(/^\/fotos\/([a-f0-9]{32}\.(?:webp|jpg|png))$/))) return serveFile(res, join(UPLOAD_DIR, m[1]), 'public, max-age=31536000, immutable');
  // Fotos do catálogo inicial (imagens de divulgação das marcas), que vêm junto com o código.
  if ((m = path.match(/^\/catalogo\/([a-z0-9-]+\.webp)$/))) return serveFile(res, join(import.meta.dirname, '..', 'public', 'catalogo', m[1]), 'public, max-age=604800');
  if ((m = path.match(/^\/exemplo\/([a-z]+)-([0-9a-f]{6})\.svg$/))) {
    const svg = illustration(m[1], m[2]);
    if (!svg) return notFound(res);
    return send(res, 200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600' }, svg);
  }

  if (path === '/') return page(res, pages.home());
  if (path === '/ofertas') return page(res, pages.listing({ url, offer: true }));
  if (path === '/busca') return page(res, pages.listing({ url }));
  if (path === '/marcas') return page(res, pages.brandsPage());
  if (path === '/familias') return page(res, pages.familiesPage());
  if (/^\/(promocoes|mais-vendidos|masculinos|femininos|marca\/[a-z0-9-]+|familia\/[a-z0-9-]+)$/.test(path)) {
    const html = pages.presetListing(url);
    return html ? page(res, html) : notFound(res);
  }
  if ((m = path.match(/^\/c\/([a-z0-9-]+)$/))) {
    const category = get('SELECT * FROM categories WHERE slug = ?', m[1]);
    return category ? page(res, pages.listing({ url, category })) : notFound(res);
  }
  if ((m = path.match(/^\/p\/([a-z0-9-]+)$/))) {
    const p = productBy('slug', m[1]);
    return p && (p.active || isAdmin(req)) ? page(res, pages.productPage(p)) : notFound(res);
  }
  if (path === '/carrinho') return page(res, pages.cartPage());
  if (path === '/checkout') return page(res, pages.checkoutPage());
  if (path === '/favoritos') return page(res, pages.favoritesPage());
  if (path === '/rastrear') return page(res, pages.trackPage());
  if ((m = path.match(/^\/pedido\/([\w-]{32})$/))) {
    const o = orderByToken(m[1]);
    // O endereço do pedido é secreto: não vai para outros sites nem fica em cache.
    return o ? page(res, pages.orderPage(await refresh(o)), 200, { 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' }) : notFound(res);
  }
  if (path === '/admin') return serveAdmin(res);
  if (path === '/robots.txt') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /carrinho\nDisallow: /checkout\nDisallow: /pedido/\n${BASE_URL ? `Sitemap: ${BASE_URL}/sitemap.xml\n` : ''}`);
  }
  if (path === '/sitemap.xml') { res.writeHead(200, { 'Content-Type': 'application/xml' }); return res.end(sitemap()); }
  const info = pages.infoPage(path.slice(1));
  return info ? page(res, info) : notFound(res);
}

const serveAdmin = (res) => page(res, `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Painel da loja</title><link rel="icon" href="${asset('/icone.png')}" type="image/png">
<link rel="stylesheet" href="${asset('/admin.css')}"><script src="${asset('/admin.js')}" defer></script></head><body><div id="app"></div><div class="toast" role="status" aria-live="polite"></div></body></html>`);

const server = createServer((req, res) => {
  handle(req, res).catch((e) => {
    const known = e instanceof UserError;
    if (!known) console.error('[erro]', req.method, req.url.split('?')[0], e);
    if (res.headersSent) return res.destroy();
    const status = known ? e.status : 500;
    const message = known ? e.message : 'Algo deu errado do nosso lado. Tente de novo em instantes.';
    if (status === 413) res.setHeader('Connection', 'close');
    if (req.url.startsWith('/api/')) json(res, { error: message }, status);
    else page(res, pages.messagePage('Não deu certo', message), status);
  });
});

const port = Number(process.env.PORT) || 3000;
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `\n  A loja já está aberta em outra janela: http://localhost:${port}\n` : e);
  process.exit(1);
});
// No computador, só a própria máquina acessa. Na hospedagem, aceita conexões de fora.
server.listen(port, PRODUCTION ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`\n  ${settings().store_name} no ar: http://localhost:${server.address().port}`);
  console.log(`  Painel: http://localhost:${server.address().port}/admin`);
  if (simulated) console.log('  Modo de teste: os pagamentos são simulados.');
  if (PRODUCTION && !paymentsReady) console.log('  ATENÇÃO: falta PAGBANK_TOKEN. A loja não consegue receber pagamentos.');
  announceSetup();
});

let expiring = false;
setInterval(async () => {
  if (expiring) return;
  expiring = true;
  try { await expireOrders(); } finally { expiring = false; }
}, 60_000).unref();
// Promoção com data de fim vencida: sai da faixa da página inicial e volta ao preço de antes.
setInterval(() => { try { endPromos(); } catch (e) { console.error('[promoções]', e.message); } }, 60_000).unref();
setInterval(() => cleanPhotos().catch((e) => console.error('[fotos]', e.message)), 6 * 3_600_000).unref();

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(); process.exit(0); });
