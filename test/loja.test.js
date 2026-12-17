// Testes de ponta a ponta. Sobem a loja com dados temporários e um Mercado Pago falso.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHmac, createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SERVER = join(import.meta.dirname, '..', 'src', 'server.js');
const running = [];
const dirs = [];
const SECRET = 'segredo-de-teste';
const PASSWORD = 'senha-so-de-teste';

async function startShop(env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'loja-teste-'));
  dirs.push(dir);
  const port = 20000 + Math.floor(Math.random() * 30000);
  const clean = { ...process.env };
  for (const k of ['MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET', 'BASE_URL', 'NODE_ENV', 'TRUST_PROXY']) delete clean[k];
  const child = spawn(process.execPath, [SERVER], { env: { ...clean, DATA_DIR: dir, PORT: String(port), ...env } });
  running.push(child);
  let log = '';
  await new Promise((ok, no) => {
    const see = (d) => { log += d; if (/código \d{8}/.test(log)) ok(); };
    child.stdout.on('data', see); child.stderr.on('data', see);
    child.on('exit', () => no(new Error(log)));
  });
  const base = `http://127.0.0.1:${port}`;
  let cookie = '';
  const call = async (path, method = 'GET', body, headers = {}) => {
    const r = await fetch(base + path, { method, redirect: 'manual', headers: { ...(cookie && { cookie }), ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers }, body: body instanceof Buffer ? body : body === undefined ? undefined : JSON.stringify(body) });
    if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    const text = await r.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: r.status, data, headers: r.headers };
  };
  return { call, code: log.match(/código (\d{8})/)[1], logout: () => { cookie = ''; }, log: () => log };
}

const customer = { name: 'Maria Teste', email: 'maria@example.com', phone: '(11) 98888-7777', cpf: '529.982.247-25', cep: '01310-100', street: 'Avenida Paulista', number: '1000', district: 'Bela Vista', city: 'São Paulo' };

const mp = { payments: new Map(), bodies: [], down: false };
let mpServer;
let demo;
let live;
let product;

before(async () => {
  mpServer = createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const send = (d, s = 200) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
    if (mp.down) return send({ message: 'fora do ar' }, 503);
    const url = new URL(req.url, 'http://mp');
    if (req.method === 'POST') {
      const body = JSON.parse(raw);
      mp.bodies.push({ path: url.pathname, body });
      if (url.pathname === '/checkout/preferences') return send({ id: 'pref', init_point: 'https://mp.example/pagar' }, 201);
      const id = 1000 + mp.payments.size;
      mp.payments.set(String(id), { id, status: 'pending', currency_id: 'BRL', transaction_amount: body.transaction_amount, external_reference: body.external_reference });
      return send({ id, point_of_interaction: { transaction_data: { qr_code: 'PIX-COPIA-E-COLA', qr_code_base64: 'iVBORw0KGgo=' } } }, 201);
    }
    if (url.pathname === '/v1/payments/search') return send({ results: [...mp.payments.values()].filter((p) => p.external_reference === url.searchParams.get('external_reference')) });
    const p = mp.payments.get(url.pathname.split('/').pop());
    return p ? send(p) : send({ message: 'Payment not found' }, 404);
  });
  await new Promise((r) => mpServer.listen(0, '127.0.0.1', r));
  [demo, live] = await Promise.all([
    startShop(),
    startShop({ MP_ACCESS_TOKEN: 'TEST-falso', MP_WEBHOOK_SECRET: SECRET, MP_API_URL: `http://127.0.0.1:${mpServer.address().port}`, BASE_URL: 'https://loja.example' }),
  ]);
  for (const shop of [demo, live]) assert.equal((await shop.call('/api/admin/criar', 'POST', { code: shop.code, password: PASSWORD })).status, 200);
  const { data } = await live.call('/api/admin/produtos', 'POST', { name: 'Camisa <b>X</b>', brand: 'Marca', category_id: 1, price: 10000, old_price: 20000, active: true, description: 'Teste', images: [], variants: [{ label: 'M', stock: 5 }, { label: 'G', stock: 0 }] });
  product = (await live.call(`/api/admin/produtos/${data.id}`)).data;
});
after(() => {
  running.forEach((c) => c.kill());
  mpServer.close();
  setTimeout(() => dirs.forEach((d) => { try { rmSync(d, { recursive: true, force: true }); } catch { /* o Windows pode segurar o arquivo */ } }), 300);
});

const stock = async () => (await live.call(`/api/admin/produtos/${product.id}`)).data.variants[0].stock;
const buy = (extra = {}) => live.call('/api/pedidos', 'POST', { ...customer, method: 'pix', items: [{ v: product.variants[0].id, q: 1 }], ...extra });
const lastPayment = () => [...mp.payments.values()].at(-1);
function notify(id, secret = SECRET, ts = String(Date.now())) {
  const v1 = createHmac('sha256', secret).update(`id:${id};request-id:req-1;ts:${ts};`).digest('hex');
  return live.call(`/webhooks/mercadopago?data.id=${id}&type=payment`, 'POST', { type: 'payment', data: { id } }, { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': 'req-1' });
}
const orderBy = async (url) => (await live.call('/api/admin/pedidos')).data.find((o) => o.link === url);

test('páginas públicas abrem e o nome do produto é escapado', async () => {
  for (const p of ['/', '/ofertas', '/c/perfumes-arabes', '/c/decants', '/busca?q=baunilha', '/mais-vendidos', '/masculinos', '/femininos', '/marcas', '/familias', '/marca/lattafa', '/familia/amadeirado', '/catalogo/asad.webp', '/carrinho', '/checkout', '/favoritos', '/rastrear', '/sobre', '/privacidade', '/termos', '/trocas-e-devolucoes', '/entrega-e-pagamento', '/sitemap.xml', '/robots.txt', '/admin', '/loja.css', '/exemplo/tenis-c8102e.svg']) {
    assert.equal((await demo.call(p)).status, 200, p);
  }
  assert.equal((await demo.call('/nao-existe')).status, 404);
  assert.equal((await demo.call('/marca/nao-existe')).status, 404);
  assert.equal((await demo.call('/catalogo/../db.js')).status, 404);
  const { data } = await live.call(`/p/${product.slug}`);
  assert.ok(!data.includes('<b>X</b>'));
});

test('vitrine rápida no celular: CSS no HTML liberado pela CSP, fontes próprias, texto comprimido e cache longo', async () => {
  const { data, headers } = await demo.call('/', 'GET', undefined, { 'accept-encoding': 'br, gzip' });
  assert.equal(headers.get('content-encoding'), 'br');
  assert.ok(!data.includes('fonts.googleapis.com'));
  const css = data.match(/<style>([\s\S]*?)<\/style>/)[1];
  const hash = createHash('sha256').update(css).digest('base64');
  assert.ok(headers.get('content-security-policy').includes(`'sha256-${hash}'`));
  const js = data.match(/src="(\/loja\.js\?v=[0-9a-f]+)"/)[1];
  assert.match((await demo.call(js)).headers.get('cache-control'), /immutable/);
  assert.equal((await demo.call('/loja.js?v=velha')).headers.get('cache-control'), 'no-cache');
  const font = await demo.call('/fontes/sofia-sans.woff2');
  assert.equal(font.status, 200);
  assert.equal(font.headers.get('content-type'), 'font/woff2');
});

test('perfumaria: catálogo inicial, famílias, marcas, gênero e preço por tamanho', async () => {
  const { products } = (await demo.call('/api/admin/produtos')).data;
  assert.ok(products.length >= 20, 'pelo menos 20 produtos');
  assert.ok(products.every((p) => p.images[0]?.startsWith('/catalogo/') && p.stock > 0 && p.description && p.family));
  assert.ok(!(await demo.call('/')).data.includes('Tênis'), 'nada de roupas e tênis');
  const gg = products.find((p) => p.name === 'Good Girl Eau de Parfum');
  const full = (await demo.call(`/api/admin/produtos/${gg.id}`)).data;
  const big = full.variants.find((v) => v.label === '80 ml');
  assert.equal(big.price, 72900);
  const q = (await demo.call('/api/carrinho', 'POST', { items: [{ v: big.id, q: 1 }, { v: full.variants[0].id, q: 2 }] })).data;
  assert.equal(q.subtotal, 72900 + 2 * 39900, 'cada tamanho cobra o próprio preço');
  const page = (await demo.call(`/p/${gg.slug}`)).data;
  assert.match(page, /Entenda o perfume/);
  assert.match(page, /Tuberosa/);
  const fem = (await demo.call('/femininos')).data;
  assert.ok(fem.includes('Good Girl') && fem.includes('Hacivat') && !fem.includes('Cool Water'), 'femininos inclui unissex e não masculinos');
  const gourmand = (await demo.call('/familia/gourmand')).data;
  assert.ok(gourmand.includes('Yara') && !gourmand.includes('Nautica Voyage'));
  const decants = (await demo.call('/c/decants')).data;
  assert.match(decants, /A partir de/);

  // Painel: preço por tamanho, família, gênero e notas.
  const saved = await demo.call('/api/admin/produtos', 'POST', { name: 'Perfume Teste', brand: 'Marca Teste', category_id: full.category_id, price: 10000, active: true, images: [], gender: 'Feminino',
    family: ['Floral', 'Inventada <b>'], notes: { topo: 'Pera, Limão', coracao: '', fundo: 'Baunilha' },
    variants: [{ label: '30 ml', stock: 2, price: 15000, old_price: 18000 }, { label: '100 ml', stock: 2, price: 30000 }] });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  const t = (await demo.call(`/api/admin/produtos/${saved.data.id}`)).data;
  assert.deepEqual([t.price, t.old_price, t.gender, t.notes.topo], [15000, 18000, 'Feminino', ['Pera', 'Limão']], 'a vitrine mostra o tamanho mais barato');
  assert.equal((await demo.call(`/api/admin/produtos/${t.id}`, 'PATCH', { price: 1000 })).status, 400, 'preço por tamanho só muda dentro do produto');
  assert.equal((await demo.call('/api/admin/produtos', 'POST', { ...t, id: undefined, variants: [{ label: '30 ml', stock: 1, price: 15000, old_price: 9000 }] })).status, 400);
  await demo.call('/api/admin/reajuste', 'POST', { ids: [t.id], percent: 10 });
  assert.deepEqual((await demo.call(`/api/admin/produtos/${t.id}`)).data.variants.map((v) => v.price), [16500, 33000]);
  await demo.call(`/api/admin/produtos/${t.id}`, 'DELETE');
});

test('busca ignora acentos e trata % como texto', async () => {
  assert.ok((await demo.call('/api/sugestoes?q=arabe')).data.length > 0);
  assert.ok((await demo.call('/api/sugestoes?q=BAUNÍLHA')).data.some((p) => p.name.startsWith('Asad')), 'acha pelas notas do perfume');
  assert.equal((await demo.call('/api/sugestoes?q=%25%25')).data.length, 0);
});

test('painel exige sessão e recusa pedidos vindos de outro site', async () => {
  const other = await startShop();
  assert.equal((await other.call('/api/admin/produtos')).status, 401);
  assert.equal((await other.call('/api/admin/config', 'PUT', {})).status, 401);
  assert.equal((await other.call('/api/admin/criar', 'POST', { code: '00000000x', password: PASSWORD })).status, 403);
  assert.equal((await live.call('/api/admin/config', 'PUT', {}, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
});

test('Pix: reserva estoque, confirma pelo aviso assinado e não confirma duas vezes', async () => {
  const before = await stock();
  const r = await buy({ expected_total: 10990 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(await stock(), before - 1);
  const pay = lastPayment();
  assert.equal(pay.transaction_amount, 109.9, 'R$ 100 com 10% de desconto no Pix e R$ 19,90 de frete');
  assert.ok((await live.call(r.data.url)).data.includes('PIX-COPIA-E-COLA'));

  pay.status = 'approved';
  assert.equal((await notify(pay.id, 'errado')).status, 401);
  assert.equal((await notify(pay.id, SECRET, '1704908010')).status, 401, 'aviso antigo é recusado');
  assert.equal((await orderBy(r.data.url)).status, 'pendente');
  assert.equal((await notify(pay.id)).status, 200);
  await notify(pay.id);
  const o = await orderBy(r.data.url);
  assert.equal(o.status, 'pago');
  assert.equal(await stock(), before - 1);

  pay.status = 'refunded';
  await notify(pay.id);
  assert.equal((await orderBy(r.data.url)).status, 'reembolsado');
});

test('pagamento com valor menor não libera o pedido', async () => {
  const r = await buy();
  const pay = lastPayment();
  Object.assign(pay, { status: 'approved', transaction_amount: 1 });
  await notify(pay.id);
  const o = await orderBy(r.data.url);
  assert.equal(o.status, 'pendente');
  assert.match(o.alert, /valor diferente/);
  await live.call(`/api/admin/pedidos/${o.id}/cancelar`, 'POST', {});
});

test('cancelamento devolve estoque e pagamento atrasado reserva de novo', async () => {
  const before = await stock();
  const r = await buy();
  const pay = lastPayment();
  const id = (await orderBy(r.data.url)).id;
  await live.call(`/api/admin/pedidos/${id}/cancelar`, 'POST', {});
  assert.equal(await stock(), before);
  pay.status = 'approved';
  await notify(pay.id);
  const o = await orderBy(r.data.url);
  assert.equal(o.status, 'pago');
  assert.match(o.alert, /depois do prazo/);
  assert.equal(await stock(), before - 1);
});

test('cartão: envia ao Mercado Pago com total correto e cupom', async () => {
  await live.call('/api/admin/cupons', 'POST', { code: 'dez', percent: 10, min_total: 0 });
  const r = await buy({ method: 'cartao', coupon: 'DEZ' });
  const { path, body } = mp.bodies.at(-1);
  assert.equal(path, '/checkout/preferences');
  assert.equal(body.items.reduce((s, i) => s + i.unit_price * i.quantity, 0), 109.9);
  assert.equal(body.back_urls.success, `https://loja.example${r.data.url}`);
  assert.ok((await live.call(r.data.url)).data.includes('https://mp.example/pagar'));
});

test('o preço vem do servidor, e total divergente é recusado', async () => {
  const r = await buy({ expected_total: 100, price: 1 });
  assert.equal(r.status, 409);
});

test('não vende mais do que há no estoque nem com dados inválidos', async () => {
  const n = await stock();
  assert.equal((await buy({ items: [{ v: product.variants[0].id, q: n + 1 }] })).status, 409);
  assert.equal((await buy({ items: [{ v: product.variants[1].id, q: 1 }] })).status, 409);
  assert.equal((await buy({ items: [{ v: product.variants[0].id, q: -3 }] })).status, 400);
  assert.equal((await buy({ cpf: '111.111.111-11' })).status, 400);
  assert.equal(await stock(), n);
});

test('falha do Mercado Pago não deixa estoque preso', async () => {
  const before = await stock();
  mp.down = true;
  const r = await buy();
  mp.down = false;
  assert.equal(r.status, 502);
  assert.equal(await stock(), before);
});

test('simulação de pagamento não existe com o Mercado Pago ligado', async () => {
  const token = 'a'.repeat(32);
  assert.equal((await live.call(`/api/pedido/${token}/simular`, 'POST', {})).status, 403);
});

test('modo de teste: compra, envio, entrega e avaliação', async () => {
  const p = (await demo.call('/api/admin/produtos')).data.products.find((x) => x.stock > 0);
  const v = (await demo.call(`/api/admin/produtos/${p.id}`)).data.variants.find((x) => x.stock > 0);
  const { url } = (await demo.call('/api/pedidos', 'POST', { ...customer, method: 'cartao', items: [{ v: v.id, q: 1 }] })).data;
  const token = url.split('/').pop();
  assert.equal((await demo.call(`/api/pedido/${token}/avaliar`, 'POST', { product_id: p.id, rating: 5 })).status, 403);
  await demo.call(`/api/pedido/${token}/simular`, 'POST', {});
  const o = (await demo.call('/api/admin/pedidos')).data[0];
  await demo.call(`/api/admin/pedidos/${o.id}/enviar`, 'POST', { tracking: 'BR123' });
  assert.ok((await demo.call(url)).data.includes('BR123'));
  await demo.call(`/api/admin/pedidos/${o.id}/entregar`, 'POST', {});
  assert.equal((await demo.call(`/api/pedido/${token}/avaliar`, 'POST', { product_id: p.id, rating: 5, text: 'Muito bom' })).status, 200);
  assert.ok(!(await demo.call(`/p/${p.slug}`)).data.includes('Muito bom'));
  const rev = (await demo.call('/api/admin/avaliacoes')).data[0];
  await demo.call(`/api/admin/avaliacoes/${rev.id}`, 'PATCH', { approved: true });
  assert.ok((await demo.call(`/p/${p.slug}`)).data.includes('Muito bom'));
});

test('manutenção de preços: individual, em lote e regras', async () => {
  const patch = (b) => live.call(`/api/admin/produtos/${product.id}`, 'PATCH', b);
  const now = async () => { const p = (await live.call(`/api/admin/produtos/${product.id}`)).data; return [p.price, p.old_price]; };
  await patch({ price: 8000 });
  assert.deepEqual(await now(), [8000, 20000]);
  assert.equal((await patch({ price: 0 })).status, 400);
  assert.equal((await patch({ old_price: 5000 })).status, 400);
  await patch({ old_price: null });
  await live.call('/api/admin/reajuste', 'POST', { ids: [product.id], percent: -10, keep_old: true, round90: true });
  assert.deepEqual(await now(), [7190, 8000]);
  await live.call('/api/admin/reajuste', 'POST', { ids: [product.id], percent: 50 });
  assert.deepEqual(await now(), [10785, null]);
});

test('foto: aceita imagem de verdade e recusa outro arquivo', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const ok = await live.call('/api/admin/fotos', 'POST', png);
  assert.equal(ok.status, 200);
  assert.equal((await live.call(ok.data.url)).headers.get('content-type'), 'image/png');
  assert.equal((await live.call('/api/admin/fotos', 'POST', Buffer.from('<svg onload=alert(1)>'))).status, 400);
});

test('editar produto não apaga venda feita durante a edição', async () => {
  const p = (await live.call(`/api/admin/produtos/${product.id}`)).data;
  const was = p.variants[0].stock;
  await buy();
  await live.call(`/api/admin/produtos/${p.id}`, 'PUT', { ...p, variants: p.variants.map((v, i) => ({ ...v, was: v.stock, stock: v.stock + (i ? 0 : 10) })) });
  assert.equal(await stock(), was + 9);
});

test('rastreio exige número e e-mail corretos', async () => {
  const o = (await live.call('/api/admin/pedidos')).data[0];
  const form = (code, email) => live.call('/rastrear', 'POST', Buffer.from(new URLSearchParams({ code, email }).toString()), { 'Content-Type': 'application/x-www-form-urlencoded' });
  assert.equal((await form(o.code, 'outra@example.com')).status, 404);
  assert.equal((await form(o.code.toLowerCase(), customer.email)).status, 303);
});

test('senha errada é recusada e tentativas são limitadas', async () => {
  demo.logout();
  const codes = [];
  for (let i = 0; i < 9; i++) codes.push((await demo.call('/api/admin/entrar', 'POST', { password: 'errada' })).status);
  assert.equal(codes[0], 403);
  assert.equal(codes.at(-1), 429);
});

test('produção: sem exemplos, endereço único e IP informado pela hospedagem', async () => {
  const prod = await startShop({ NODE_ENV: 'production', BASE_URL: 'https://loja.example', TRUST_PROXY: 'x-real-ip' });
  const at = (path, host, method, body, extra) => prod.call(path, method, body, { 'X-Forwarded-Host': host, ...extra });
  assert.equal((await at('/saude', 'healthcheck.example')).status, 200);
  const r = await at('/ofertas?x=1', 'www.loja.example');
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), 'https://loja.example/ofertas?x=1');
  assert.equal((await at('//outro.example/x', 'www.loja.example')).headers.get('location'), 'https://loja.example/x');
  const home = await at('/', 'loja.example');
  assert.match(home.data, /Mais vendidos/, 'o catálogo de perfumes também entra em produção');
  assert.ok(!home.data.includes('Modo de teste'));
  const order = await at('/api/pedidos', 'loja.example', 'POST', { ...customer, method: 'pix', items: [{ v: 99999, q: 1 }] });
  assert.equal(order.status, 400);
  const tryLogin = (ip) => at('/api/admin/entrar', 'loja.example', 'POST', { password: 'x' }, { 'X-Real-IP': ip });
  for (let i = 0; i < 9; i++) await tryLogin('198.51.100.1');
  assert.equal((await tryLogin('198.51.100.1')).status, 429);
  assert.equal((await tryLogin('198.51.100.2')).status, 403);
  // Limite geral: muitas tentativas de endereços diferentes também são barradas.
  for (let i = 3; i < 60; i++) await tryLogin(`198.51.100.${i}`);
  assert.equal((await tryLogin('198.51.100.250')).status, 429);
});