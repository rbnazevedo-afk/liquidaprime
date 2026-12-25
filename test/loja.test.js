// Testes de ponta a ponta. Sobem a loja com dados temporários e um PagBank falso.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createSocket } from 'node:dgram';
import { createHash, createHmac } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { inflateRawSync } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { checkEmail, domainReceives, suggestDomain } from '../src/email-valido.js';

const SERVER = join(import.meta.dirname, '..', 'src', 'server.js');
const running = [];
const dirs = [];
const TOKEN = 'token-de-teste';
const PASSWORD = 'senha-so-de-teste';

// DNS falso: domínios com "inexistente" não existem; os outros dão falha de consulta (que não pode barrar a compra).
const dnsServer = createSocket('udp4');
dnsServer.on('message', (msg, from) => {
  const res = Buffer.from(msg);
  res[2] = 0x81;
  res[3] = msg.includes('inexistente') ? 0x83 : 0x82;
  dnsServer.send(res, from.port, from.address);
});

async function startShop(env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'loja-teste-'));
  dirs.push(dir);
  const port = 20000 + Math.floor(Math.random() * 30000);
  const clean = { ...process.env };
  for (const k of ['PAGBANK_TOKEN', 'PAGBANK_SANDBOX', 'SUPERFRETE_TOKEN', 'SUPERFRETE_SANDBOX', 'SUPERFRETE_API_URL', 'BASE_URL', 'NODE_ENV', 'TRUST_PROXY', 'BREVO_API_KEY', 'BREVO_API_URL', 'EMAIL_FROM']) delete clean[k];
  const child = spawn(process.execPath, [SERVER], { env: { ...clean, DATA_DIR: dir, PORT: String(port), EMAIL_DNS: `127.0.0.1:${dnsServer.address().port}`, ...env } });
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
    const raw = Buffer.from(await r.arrayBuffer());
    const text = raw.toString('utf8');
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: r.status, data, headers: r.headers, raw };
  };
  return { call, code: log.match(/código (\d{8})/)[1], logout: () => { cookie = ''; }, log: () => log };
}

const customer = { name: 'Maria Teste', email: 'maria@example.com', phone: '(11) 98888-7777', cpf: '529.982.247-25', cep: '01310-100', street: 'Avenida Paulista', number: '1000', district: 'Bela Vista', city: 'São Paulo' };

// PagBank falso: guarda os pedidos criados; o teste muda o status da cobrança e avisa a loja.
const pb = { orders: new Map(), checkouts: new Map(), bodies: [], down: false, auth: [] };
let pbServer;
let demo;
let live;
let product;
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');

function pbOrder(body, checkout) {
  const id = `ORDE_${String(pb.orders.size + 1).padStart(4, '0')}`;
  const value = body.charges?.[0]?.amount.value ?? body.items.reduce((s, i) => s + i.unit_amount * i.quantity, 0);
  const o = {
    id, reference_id: checkout ? undefined : body.reference_id, items: body.items,
    charges: [{ id: `CHAR_${id}`, status: 'WAITING', amount: { value, currency: 'BRL', summary: { total: value, paid: 0, refunded: 0 } },
      qr_code: { text: 'PIX-COPIA-E-COLA' }, links: [{ rel: 'QRCODE.PNG', href: `${pb.url}/qrcode/${id}/png` }] }],
  };
  pb.orders.set(id, o);
  return o;
}
const charge = (o) => o.charges[0];
const pay = (o, value = charge(o).amount.value) => Object.assign(charge(o), { status: 'PAID' }).amount.summary.paid = value;

before(async () => {
  pbServer = createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const send = (d, s = 200) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
    pb.auth.push(req.headers.authorization);
    if (pb.down) return send({ error_messages: [{ description: 'fora do ar' }] }, 503);
    if (pb.blocked) return send({ error_messages: [{ code: 'ACCESS_DENIED', description: 'whitelist access required. Contact PagSeguro' }] }, 403);
    const url = new URL(req.url, 'http://pb');
    if (url.pathname.startsWith('/qrcode/')) { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(PNG); }
    if (req.method === 'POST') {
      const body = JSON.parse(raw);
      if (!Object.keys(body).length) return send({ error_messages: [{ code: '40002', description: 'invalid_parameter' }] }, 400);
      pb.bodies.push({ path: url.pathname, body });
      if (url.pathname === '/checkouts') {
        const id = `CHEC_${String(pb.checkouts.size + 1).padStart(4, '0')}`;
        pb.checkouts.set(id, { id, body, orders: [] });
        return send({ id, status: 'ACTIVE', links: [{ rel: 'PAY', href: 'https://pagbank.example/pagar', method: 'GET' }] }, 201);
      }
      return send(pbOrder(body), 201);
    }
    const [, kind, id] = url.pathname.split('/');
    if (kind === 'checkouts' && pb.checkouts.has(id)) { const c = pb.checkouts.get(id); return send({ id, status: 'ACTIVE', payments: c.orders.map((o) => ({ id: o.id })) }); }
    if (kind === 'orders' && pb.orders.has(id)) return send(pb.orders.get(id));
    return send({ error_messages: [{ code: 'NOT_FOUND' }] }, 404);
  });
  await new Promise((r) => dnsServer.bind(0, '127.0.0.1', r));
  await new Promise((r) => pbServer.listen(0, '127.0.0.1', r));
  pb.url = `http://127.0.0.1:${pbServer.address().port}`;
  [demo, live] = await Promise.all([
    startShop(),
    startShop({ PAGBANK_TOKEN: TOKEN, PAGBANK_API_URL: pb.url, BASE_URL: 'https://loja.example' }),
  ]);
  for (const shop of [demo, live]) assert.equal((await shop.call('/api/admin/criar', 'POST', { code: shop.code, password: PASSWORD })).status, 200);
  const { data } = await live.call('/api/admin/produtos', 'POST', { name: 'Camisa <b>X</b>', brand: 'Marca', category_id: 1, price: 10000, old_price: 20000, active: true, description: 'Teste', images: [], variants: [{ label: 'M', stock: 5 }, { label: 'G', stock: 0 }] });
  product = (await live.call(`/api/admin/produtos/${data.id}`)).data;
});
after(() => {
  running.forEach((c) => c.kill());
  pbServer.close();
  dnsServer.close();
  setTimeout(() => dirs.forEach((d) => { try { rmSync(d, { recursive: true, force: true }); } catch { /* o Windows pode segurar o arquivo */ } }), 300);
});

const stock = async () => (await live.call(`/api/admin/produtos/${product.id}`)).data.variants[0].stock;
const buy = (extra = {}) => live.call('/api/pedidos', 'POST', { ...customer, method: 'pix', items: [{ v: product.variants[0].id, q: 1 }], ...extra });
const lastOrder = () => [...pb.orders.values()].at(-1);
// Aviso do PagBank: o corpo é o pedido, assinado com sha256("token-corpo").
function notify(o, token = TOKEN) {
  const body = Buffer.from(JSON.stringify(o));
  const sig = createHash('sha256').update(`${token}-`).update(body).digest('hex');
  return live.call('/webhooks/pagbank', 'POST', body, { 'Content-Type': 'application/json', 'x-authenticity-token': sig });
}
const orderBy = async (url) => (await live.call('/api/admin/pedidos')).data.find((o) => o.link === url);

test('páginas públicas abrem e o nome do produto é escapado', async () => {
  for (const p of ['/', '/ofertas', '/c/perfumes-arabes', '/busca?q=baunilha', '/mais-vendidos', '/masculinos', '/femininos', '/marcas', '/familias', '/marca/lattafa', '/familia/amadeirado', '/catalogo/asad.webp', '/carrinho', '/checkout', '/favoritos', '/rastrear', '/sobre', '/privacidade', '/termos', '/trocas-e-devolucoes', '/entrega-e-pagamento', '/sitemap.xml', '/robots.txt', '/admin', '/loja.css', '/exemplo/tenis-c8102e.svg']) {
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
  // Skill /leve: cards do catálogo oferecem a foto de 400 px, e ela existe.
  const small = data.match(/srcset="(\/catalogo\/[a-z0-9-]+-400\.webp) 400w, \/catalogo\/[a-z0-9-]+\.webp 800w"/);
  assert.ok(small, 'card sem a versão pequena da foto');
  const foto = await demo.call(small[1]);
  assert.equal(foto.status, 200);
  assert.equal(foto.headers.get('content-type'), 'image/webp');
  // Skill /leve: próxima página da vitrine pré-carregada, regra liberada na CSP só pelo hash.
  const rules = data.match(/<script type="speculationrules">([^<]*)<\/script>/)[1];
  assert.ok(headers.get('content-security-policy').includes(`'sha256-${createHash('sha256').update(rules).digest('base64')}'`));
  assert.doesNotMatch(headers.get('content-security-policy'), /unsafe-inline/);
  assert.doesNotMatch(rules, /carrinho|checkout|pedido|admin|api/);
});

test('perfumaria: catálogo inicial, famílias, marcas, gênero e preço por tamanho', async () => {
  const { products } = (await demo.call('/api/admin/produtos')).data;
  assert.ok(products.length >= 20, 'pelo menos 20 produtos');
  assert.ok(products.every((p) => p.images[0]?.startsWith('/catalogo/') && p.stock > 0 && p.description));
  assert.ok(products.filter((p) => p.family).length > products.length * 0.8, 'quase todos com família olfativa (sem ficha, fica em branco)');
  assert.ok(!(await demo.call('/')).data.includes('Tênis'), 'nada de roupas e tênis');
  const gg = products.find((p) => p.name === 'Good Girl Eau de Parfum');
  const full = (await demo.call(`/api/admin/produtos/${gg.id}`)).data;
  const big = full.variants.find((v) => v.label === '80 ml');
  assert.equal(big.price, 72900);
  assert.ok(full.variants.every((v) => v.stock === 10), 'estoque inicial: 10 em cada tamanho');
  const q = (await demo.call('/api/carrinho', 'POST', { items: [{ v: big.id, q: 1 }, { v: full.variants[0].id, q: 2 }] })).data;
  assert.equal(q.subtotal, 72900 + 2 * 39900, 'cada tamanho cobra o próprio preço');
  const page = (await demo.call(`/p/${gg.slug}`)).data;
  assert.match(page, /Como é o cheiro/);
  assert.match(page, /Tuberosa/);
  const fem = (await demo.call('/femininos')).data;
  assert.ok(fem.includes('Good Girl') && fem.includes('Hacivat') && !fem.includes('Cool Water'), 'femininos inclui unissex e não masculinos');
  const gourmand = (await demo.call('/familia/gourmand')).data;
  assert.ok(gourmand.includes('Yara') && !gourmand.includes('Nautica Voyage'));
  assert.equal((await demo.call('/c/decants')).status, 404, 'a loja não vende decants');
  assert.ok(!products.some((p) => /decant/i.test(p.name)));
  assert.match((await demo.call('/c/importados')).data, /A partir de/);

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

test('faixa de promoções: escolhida no painel, no topo da página inicial, e volta ao preço de antes no fim', async () => {
  const home = async () => (await demo.call('/')).data;
  assert.ok(!(await home()).includes('class="promo"'), 'sem perfume escolhido, não há faixa');
  assert.match(await home(), /<h2>Ofertas<\/h2>/, 'e fica a prateleira Ofertas de antes');
  const empty = (await demo.call('/promocoes')).data;
  assert.ok(!empty.includes('Nenhum perfume encontrado') && /href="\/p\//.test(empty), 'sem escolhidos, /promocoes mostra as ofertas');
  const cat = (await demo.call('/api/admin/produtos')).data.categories[0].id;
  const made = await demo.call('/api/admin/produtos', 'POST', { name: 'Perfume Promo', brand: 'Marca Promo', category_id: cat, price: 10000, active: true, images: [], variants: [{ label: '100 ml', stock: 7 }] });
  const id = made.data.id;
  const tomorrow = new Date(Date.now() + 2 * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  assert.equal((await demo.call('/api/admin/reajuste', 'POST', { ids: [id], percent: -20, keep_old: true, promo: true, promo_until: '2020-01-01' })).status, 400, 'data que já passou');
  assert.equal((await demo.call('/api/admin/reajuste', 'POST', { ids: [id], percent: -20, keep_old: true, promo: true, promo_until: tomorrow })).status, 200);
  let p = (await demo.call(`/api/admin/produtos/${id}`)).data;
  assert.deepEqual([p.price, p.old_price, p.promo > 0, p.promo_until > Date.now()], [8000, 10000, true, true]);
  const page = await home();
  const strip = page.indexOf('class="promo"');
  assert.ok(strip > 0 && strip < page.indexOf('class="wrap facts"'), 'faixa logo abaixo do título, antes dos selos');
  assert.match(page, /Promoções da semana/);
  assert.match(page.slice(strip, page.indexOf('</section>', strip)), /Perfume Promo/);
  assert.match(page, /Preços válidos até \d\d\/\d\d ou enquanto durar o estoque/);
  assert.ok(!/<h2>Ofertas<\/h2>/.test(page), 'a faixa toma o lugar da prateleira Ofertas');
  assert.match((await demo.call('/promocoes')).data, /Perfume Promo/);

  // Perfume com preço por tamanho: entra sem mudar preço, baixa depois, e "Encerrar" volta tudo.
  const gg = (await demo.call('/api/admin/produtos')).data.products.find((x) => x.name === 'Good Girl Eau de Parfum');
  const before = (await demo.call(`/api/admin/produtos/${gg.id}`)).data.variants.map((v) => [v.price, v.old_price]);
  assert.equal((await demo.call('/api/admin/promocao', 'POST', { ids: [gg.id] })).data.n, 1);
  await demo.call('/api/admin/reajuste', 'POST', { ids: [gg.id], percent: -15, keep_old: true });
  assert.notDeepEqual((await demo.call(`/api/admin/produtos/${gg.id}`)).data.variants.map((v) => [v.price, v.old_price]), before);
  const order = await home();
  assert.ok(order.indexOf('Perfume Promo') < order.indexOf('Good Girl Eau de Parfum'), 'ordem de entrada na faixa');
  assert.match(order, /Enquanto durar o estoque/, 'prazos diferentes: sem data');
  assert.equal((await demo.call('/api/admin/promocao', 'POST', { ids: [gg.id], end: true })).data.n, 1);
  const ended = (await demo.call(`/api/admin/produtos/${gg.id}`)).data;
  assert.deepEqual([ended.promo, ended.variants.map((v) => [v.price, v.old_price])], [0, before]);

  // Editor: posição e título da faixa.
  await demo.call(`/api/admin/produtos/${id}`, 'PUT', { ...p, promo: true, promo_pos: 5, promo_until: tomorrow });
  assert.equal((await demo.call(`/api/admin/produtos/${id}`)).data.promo, 5);
  await demo.call('/api/admin/config', 'PUT', { promo_title: 'Queima <de> estoque' });
  assert.match(await home(), /Queima &lt;de&gt; estoque/);

  // Data vencida: sai da faixa e volta ao preço de antes.
  const db = new DatabaseSync(join(dirs[0], 'loja.db'));
  db.prepare('UPDATE products SET promo_until = 1 WHERE id = ?').run(id);
  db.close();
  assert.ok(!(await home()).includes('class="promo"'));
  p = (await demo.call(`/api/admin/produtos/${id}`)).data;
  assert.deepEqual([p.price, p.old_price, p.promo], [10000, null, 0]);
  await demo.call(`/api/admin/produtos/${id}`, 'DELETE');
  await demo.call('/api/admin/config', 'PUT', { promo_title: 'Promoções da semana' });
});

test('perfumes da Atlântico: entram uma vez, com foto oficial, custo + 30% e sem duplicar os que já existiam', async () => {
  const { products } = (await demo.call('/api/admin/produtos')).data;
  assert.ok(products.length >= 200, 'catálogo com os perfumes da Atlântico');
  const nine = products.find((p) => p.brand === 'Afnan' && p.name === '9PM Elixir');
  assert.equal(nine.price, 31070, 'R$ 239,00 de custo + 30%');
  assert.ok(nine.images[0].startsWith('/catalogo/') && nine.description && nine.family);
  assert.equal(products.filter((p) => p.name === 'Liquid Brun Eau de Parfum').length, 1, 'perfume que já estava na loja não é duplicado');
  const ikonik = (await demo.call(`/api/admin/produtos/${products.find((p) => p.name === 'Ikonik Man Eau de Parfum').id}`)).data;
  assert.deepEqual(ikonik.variants.map((v) => v.label), ['60 ml', '100 ml'], 'tamanhos do mesmo perfume viram opções de um produto só');
});

test('filtros no celular: botão Filtrar com contador e etiquetas que tiram um filtro só', async () => {
  const plain = (await demo.call('/ofertas')).data;
  assert.match(plain, /<details class="fbox" data-fbox>/);
  assert.ok(!plain.includes('class="fchips"'), 'sem filtro escolhido, sem etiquetas');
  const page = (await demo.call('/ofertas?genero=Feminino&de=100&ordem=menor')).data;
  assert.match(page, /<b class="fcount">2<\/b>/, 'o botão mostra quantos filtros estão ligados');
  assert.ok(page.includes('href="/ofertas?de=100&amp;ordem=menor" aria-label="Tirar filtro Feminino"'), 'tirar Feminino mantém o resto');
  assert.ok(page.includes('href="/ofertas?genero=Feminino&amp;ordem=menor"'), 'tirar o preço mínimo mantém o resto');
  assert.match(page, /data-fsee>Ver \d+ produtos?<\/button>/, "o botão do painel diz quantos perfumes vão aparecer");
  assert.match(page, /<input type="radio" name="genero" value="Feminino" checked><span>Feminino<\/span><small>\d+<\/small>/, 'cada opção mostra quantos perfumes tem');
});

test('busca ignora acentos e trata % como texto', async () => {
  assert.ok((await demo.call('/api/sugestoes?q=arabe')).data.length > 0);
  assert.ok((await demo.call('/api/sugestoes?q=BAUNÍLHA')).data.some((p) => p.name.startsWith('Asad')), 'acha pelas notas do perfume');
  assert.equal((await demo.call('/api/sugestoes?q=%25%25')).data.length, 0);
});

test('cabeçalhos de segurança em todas as respostas', async () => {
  for (const path of ['/', '/admin', '/api/admin/estado', '/nao-existe']) {
    const h = (await live.call(path)).headers;
    assert.match(h.get('content-security-policy'), /frame-ancestors 'none'/, path);
    assert.equal(h.get('x-content-type-options'), 'nosniff', path);
    assert.equal(h.get('x-frame-options'), 'DENY', path);
    assert.equal(h.get('cross-origin-opener-policy'), 'same-origin', path);
    assert.match(h.get('permissions-policy'), /camera=\(\)/, path);
    assert.match(h.get('strict-transport-security'), /max-age=31536000; includeSubDomains/, path);
  }
});

test('painel exige sessão e recusa pedidos vindos de outro site', async () => {
  const other = await startShop();
  assert.equal((await other.call('/api/admin/produtos')).status, 401);
  assert.equal((await other.call('/api/admin/config', 'PUT', {})).status, 401);
  assert.equal((await other.call('/api/admin/criar', 'POST', { code: '00000000x', password: PASSWORD })).status, 403);
  assert.equal((await live.call('/api/admin/config', 'PUT', {}, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
});

// Código do app autenticador (TOTP, RFC 6238), calculado aqui para conferir o do painel.
function totp(secret, step) {
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', key).update(counter).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

test('verificação em 2 etapas: pede o código do celular e não aceita o mesmo código duas vezes', async () => {
  // Vetor oficial da RFC 6238 (chave "12345678901234567890", 59 s): 287082.
  assert.equal(totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082');
  // Longe da virada dos 30 s, para os códigos -1, 0 e +1 não mudarem no meio do teste.
  if (Date.now() % 30_000 > 25_000) await new Promise((r) => setTimeout(r, 30_000 - (Date.now() % 30_000) + 100));
  const now = Math.floor(Date.now() / 30_000);
  const shop = await startShop();
  await shop.call('/api/admin/criar', 'POST', { code: shop.code, password: PASSWORD });
  const { secret, uri } = (await shop.call('/api/admin/2etapas/chave', 'POST', {})).data;
  assert.match(secret, /^[A-Z2-7]{32}$/);
  assert.ok(uri.startsWith('otpauth://totp/') && uri.includes(secret));
  assert.equal((await shop.call('/api/admin/2etapas/ligar', 'POST', { secret, code: totp(secret, now), password: 'errada-errada' })).status, 403);
  assert.equal((await shop.call('/api/admin/2etapas/ligar', 'POST', { secret, code: '000000', password: PASSWORD })).status, 403);
  assert.equal((await shop.call('/api/admin/2etapas/ligar', 'POST', { secret, code: totp(secret, now - 1), password: PASSWORD })).status, 200);
  assert.equal((await shop.call('/api/admin/config')).data.two_factor, true);
  assert.equal((await shop.call('/api/admin/resumo')).status, 200, 'quem ligou continua conectado');

  shop.logout();
  assert.deepEqual((await shop.call('/api/admin/entrar', 'POST', { password: PASSWORD })).data, { need_code: true });
  assert.equal((await shop.call('/api/admin/resumo')).status, 401, 'só a senha não abre o painel');
  assert.equal((await shop.call('/api/admin/entrar', 'POST', { password: PASSWORD, code: totp(secret, now - 1) })).status, 403, 'código já usado');
  assert.equal((await shop.call('/api/admin/entrar', 'POST', { password: PASSWORD, code: totp(secret, now) })).status, 200);
  assert.equal((await shop.call('/api/admin/resumo')).status, 200);
  assert.ok((await shop.call('/api/admin/resumo')).data.access.recent.some((a) => a.event.startsWith('Código do celular errado')));

  assert.equal((await shop.call('/api/admin/2etapas/desligar', 'POST', { password: PASSWORD, code: totp(secret, now) })).status, 403, 'código já usado');
  assert.equal((await shop.call('/api/admin/2etapas/desligar', 'POST', { password: PASSWORD, code: totp(secret, now + 1) })).status, 200);
  assert.equal((await shop.call('/api/admin/config')).data.two_factor, false);
  // Ligar, entrar e desligar contam no limite de tentativas (8 em 15 min por endereço).
  assert.equal((await shop.call('/api/admin/entrar', 'POST', { password: PASSWORD })).status, 429);
});

test('painel registra acessos e tentativas recusadas, e sai de todos os aparelhos', async () => {
  const shop = await startShop();
  await shop.call('/api/admin/criar', 'POST', { code: shop.code, password: PASSWORD });
  shop.logout();
  assert.equal((await shop.call('/api/admin/entrar', 'POST', { password: 'errada-errada' }, { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0' })).status, 403);
  assert.equal((await shop.call('/api/admin/entrar', 'POST', { password: PASSWORD })).status, 200);
  const { access } = (await shop.call('/api/admin/resumo')).data;
  assert.equal(access.refused_24h, 1);
  assert.deepEqual(access.recent.map((a) => [a.event, a.ok]), [['Entrou no painel', 1], ['Senha errada', 0], ['Senha do painel criada', 1]]);
  assert.equal(access.recent[1].device, 'Chrome no Windows');
  assert.ok(shop.log().includes('[painel] Senha errada'), 'tentativa recusada aparece no log da hospedagem');
  assert.equal((await shop.call('/api/admin/sair-de-todos', 'POST', {})).status, 200);
  assert.equal((await shop.call('/api/admin/resumo')).status, 401);
});

test('pedido do QA diário gera o Pix, some do painel e vence em 2 minutos', async () => {
  // Loja separada: o robô não gasta o limite de pedidos dos outros testes.
  const shop = await startShop({ PAGBANK_TOKEN: TOKEN, PAGBANK_API_URL: pb.url, BASE_URL: 'https://loja.example' });
  await shop.call('/api/admin/criar', 'POST', { code: shop.code, password: PASSWORD });
  const { data } = await shop.call('/api/admin/produtos', 'POST', { name: 'Perfume QA', brand: 'Marca', category_id: 1, price: 10000, active: true, description: 'Teste', images: [], variants: [{ label: '100 ml', stock: 5 }] });
  const v = (await shop.call(`/api/admin/produtos/${data.id}`)).data.variants[0].id;
  const r = await shop.call('/api/pedidos', 'POST', { ...customer, email: 'QA@liquidaprime.com.br', method: 'pix', items: [{ v, q: 1 }] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const expires = Date.parse(pb.bodies.at(-1).body.charges[0].payment_method.pix.expiration_date);
  assert.ok(expires - Date.now() <= 2 * 60_000 + 5_000 && expires - Date.now() > 60_000, 'Pix do QA vale 2 minutos');
  assert.ok((await shop.call(r.data.url)).data.includes('PIX-COPIA-E-COLA'), 'QR do Pix aparece para o robô');
  assert.equal((await shop.call('/api/admin/pedidos')).data.length, 0, 'pedido do QA não aparece na lista do painel');
  assert.equal((await shop.call('/api/admin/resumo')).data.waiting, 0, 'nem no resumo');
  // Um pedido normal continua aparecendo.
  await shop.call('/api/pedidos', 'POST', { ...customer, method: 'pix', items: [{ v, q: 1 }] });
  assert.equal((await shop.call('/api/admin/pedidos')).data.length, 1);
  assert.equal((await shop.call('/api/admin/resumo')).data.waiting, 1);
});

test('Pix: reserva estoque, confirma pelo aviso assinado e não confirma duas vezes', async () => {
  const before = await stock();
  const r = await buy({ expected_total: 10990 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(await stock(), before - 1);
  const o = lastOrder();
  const sent = pb.bodies.at(-1).body;
  assert.equal(sent.charges[0].amount.value, 10990, 'R$ 100 com 10% de desconto no Pix e R$ 19,90 de frete');
  assert.equal(sent.charges[0].payment_method.type, 'PIX');
  assert.deepEqual(sent.notification_urls, ['https://loja.example/webhooks/pagbank']);
  assert.equal(pb.auth.at(-1), `Bearer ${TOKEN}`);
  assert.match(sent.charges[0].payment_method.pix.expiration_date, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d-03:00$/);
  const page = (await live.call(r.data.url)).data;
  assert.ok(page.includes('PIX-COPIA-E-COLA'));
  assert.ok(page.includes(`data:image/png;base64,${PNG.toString('base64')}`), 'QR Code guardado na loja');

  pay(o);
  assert.equal((await notify(o, 'token-errado')).status, 401);
  assert.equal((await live.call('/webhooks/pagbank', 'POST', o)).status, 401, 'aviso sem assinatura é recusado');
  assert.equal((await orderBy(r.data.url)).status, 'pendente');
  // O corpo do aviso não vale nada: o status é sempre consultado no PagBank.
  assert.equal((await notify({ ...o, charges: [] })).status, 200);
  await notify(o);
  const done = await orderBy(r.data.url);
  assert.equal(done.status, 'pago');
  assert.equal(await stock(), before - 1);

  charge(o).amount.summary.refunded = charge(o).amount.value;
  await notify(o);
  assert.equal((await orderBy(r.data.url)).status, 'reembolsado');
});

test('aviso falso com corpo de pago não libera o pedido', async () => {
  const r = await buy();
  const o = lastOrder();
  const fake = structuredClone(o);
  fake.charges[0].status = 'PAID';
  fake.charges[0].amount.summary.paid = fake.charges[0].amount.value;
  assert.equal((await notify(fake)).status, 200);
  assert.equal((await orderBy(r.data.url)).status, 'pendente');
  await live.call(`/api/admin/pedidos/${(await orderBy(r.data.url)).id}/cancelar`, 'POST', {});
});

test('pagamento com valor menor não libera o pedido', async () => {
  const r = await buy();
  const o = lastOrder();
  pay(o, 1);
  await notify(o);
  const order = await orderBy(r.data.url);
  assert.equal(order.status, 'pendente');
  assert.match(order.alert, /valor diferente/);
  await live.call(`/api/admin/pedidos/${order.id}/cancelar`, 'POST', {});
});

test('cancelamento devolve estoque e pagamento atrasado reserva de novo', async () => {
  const before = await stock();
  const r = await buy();
  const o = lastOrder();
  const id = (await orderBy(r.data.url)).id;
  await live.call(`/api/admin/pedidos/${id}/cancelar`, 'POST', {});
  assert.equal(await stock(), before);
  pay(o);
  await notify(o);
  const order = await orderBy(r.data.url);
  assert.equal(order.status, 'pago');
  assert.match(order.alert, /depois do prazo/);
  assert.equal(await stock(), before - 1);
});

test('cartão: envia ao Checkout PagBank com total correto, cupom e parcelas, e confirma pelo aviso', async () => {
  await live.call('/api/admin/cupons', 'POST', { code: 'dez', percent: 10, min_total: 0 });
  const r = await buy({ method: 'cartao', coupon: 'DEZ' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const { path, body } = pb.bodies.at(-1);
  assert.equal(path, '/checkouts');
  assert.equal(body.items.reduce((s, i) => s + i.unit_amount * i.quantity, 0), 10990);
  assert.equal(body.redirect_url, `https://loja.example${r.data.url}`);
  assert.deepEqual(body.payment_methods, [{ type: 'CREDIT_CARD' }]);
  assert.equal(body.payment_methods_configs[0].config_options[0].option, 'INSTALLMENTS_LIMIT');
  assert.equal(body.customer.tax_id, '52998224725');
  // Checkout PagBank: telefone em "phone" (não "phones"), com +55 e celular de 9 dígitos.
  assert.deepEqual(body.customer.phone, { country: '+55', area: '11', number: '988887777' });
  assert.equal(body.customer.phones, undefined);
  assert.ok((await live.call(r.data.url)).data.includes('https://pagbank.example/pagar'));

  // O cliente paga no PagBank: nasce um pedido ligado ao checkout, sem a referência da loja.
  const checkout = [...pb.checkouts.values()].at(-1);
  const o = pbOrder(body, true);
  checkout.orders.push(o);
  pay(o);
  const order = await orderBy(r.data.url);
  assert.equal((await live.call(`/api/admin/pedidos/${order.id}/conferir`, 'POST', {})).status, 200);
  assert.equal((await orderBy(r.data.url)).status, 'pago');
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

test('falha do PagBank não deixa estoque preso', async () => {
  const before = await stock();
  pb.down = true;
  const r = await buy();
  pb.down = false;
  assert.equal(r.status, 502);
  assert.match(r.data.error, /WhatsApp/);
  for (const page of ['/checkout', '/carrinho']) assert.match((await live.call(page)).data, /data-wa-btn hidden href="https:\/\/wa.me\/5511959460333/);
  assert.equal(await stock(), before);
});

test('/saude/pagbank diz se a conta já foi liberada, sem criar cobrança', async () => {
  pb.blocked = true;
  const shop = await startShop({ PAGBANK_TOKEN: TOKEN, PAGBANK_API_URL: pb.url, BASE_URL: 'https://loja.example' });
  const before = pb.bodies.length;
  // Aberto a todos: só "liberado" ou "bloqueado". O motivo fica no Resumo do painel, com login.
  assert.deepEqual((await shop.call('/saude/pagbank')).data, { pagbank: 'bloqueado' });
  assert.equal((await shop.call('/api/admin/resumo')).status, 401);
  await shop.call('/api/admin/criar', 'POST', { code: shop.code, password: PASSWORD });
  assert.equal((await shop.call('/api/admin/resumo')).data.pagbank_access, 'bloqueado');
  pb.blocked = false;
  const other = await startShop({ PAGBANK_TOKEN: TOKEN, PAGBANK_API_URL: pb.url, BASE_URL: 'https://loja.example' });
  assert.deepEqual((await other.call('/saude/pagbank')).data, { pagbank: 'liberado' });
  assert.deepEqual((await demo.call('/saude/pagbank')).data, { pagbank: 'bloqueado' });
  assert.equal((await demo.call('/api/admin/resumo')).data.pagbank_access, 'sem_token');
  assert.equal(pb.bodies.length, before, 'nenhum pedido criado');
});

test('arquivo de homologação: Pix e cartão no sandbox, sem mostrar o token', async () => {
  assert.equal((await live.call('/api/admin/homologacao')).status, 400, 'sem token de sandbox o botão não funciona');
  const SANDBOX = 'sandbox-token-secreto-123';
  const shop = await startShop({ PAGBANK_TOKEN: TOKEN, PAGBANK_API_URL: 'http://127.0.0.1:9', PAGBANK_SANDBOX_TOKEN: SANDBOX, PAGBANK_SANDBOX_API_URL: pb.url, BASE_URL: 'https://loja.example' });
  await shop.call('/api/admin/criar', 'POST', { code: shop.code, password: PASSWORD });
  assert.equal((await shop.call('/api/admin/resumo')).data.homolog_ready, true);
  const before = pb.bodies.length;
  const r = await shop.call('/api/admin/homologacao');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /homologacao-pagbank-.*\.json/);
  assert.ok(!r.raw.toString().includes(SANDBOX), 'o token nunca vai no arquivo');
  assert.equal(pb.auth.at(-1), `Bearer ${SANDBOX}`);
  const log = r.data;
  assert.equal(log.ambiente, 'sandbox');
  assert.deepEqual(log.chamadas.map((c) => `${c.request.method} ${new URL(c.request.url).pathname.replace(/_\d+$/, '_x')}`),
    ['POST /orders', 'GET /orders/ORDE_x', 'POST /checkouts', 'GET /checkouts/CHEC_x']);
  assert.ok(log.chamadas.every((c) => c.request.headers.Authorization === 'Bearer ***' && c.response.status < 300));
  assert.equal(log.chamadas[0].request.body.charges[0].payment_method.type, 'PIX');
  assert.equal(log.chamadas[0].request.body.notification_urls[0], 'https://loja.example/webhooks/pagbank');
  assert.equal(pb.bodies.length, before + 2);
  shop.logout();
  assert.equal((await shop.call('/api/admin/homologacao')).status, 401);
});

test('evidência de produção: mostra o erro do PagBank com o token real, sem expor o token', async () => {
  pb.blocked = true;
  const shop = await startShop({ PAGBANK_TOKEN: TOKEN, PAGBANK_API_URL: pb.url, BASE_URL: 'https://loja.example' });
  await shop.call('/api/admin/criar', 'POST', { code: shop.code, password: PASSWORD });
  assert.equal((await shop.call('/api/admin/resumo')).data.prodlog_ready, true);
  assert.equal((await shop.call('/api/admin/homologacao')).status, 400, 'sem sandbox o arquivo de homologação segue bloqueado');
  const r = await shop.call('/api/admin/homologacao?ambiente=producao');
  pb.blocked = false;
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /evidencia-producao-pagbank-.*\.json/);
  assert.ok(!r.raw.toString().includes(TOKEN), 'o token nunca vai no arquivo');
  assert.equal(pb.auth.at(-1), `Bearer ${TOKEN}`);
  assert.equal(r.data.ambiente, 'producao');
  assert.deepEqual(r.data.chamadas.map((c) => `${c.request.method} ${new URL(c.request.url).pathname} ${c.response.status}`),
    ['POST /orders 403', 'POST /checkouts 403']);
  assert.ok(r.data.chamadas.every((c) => c.response.date && c.response.headers));
});

test('simulação de pagamento não existe com o PagBank ligado', async () => {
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
  const before = (await demo.call(`/p/${p.slug}`)).data;
  assert.ok(!before.includes('Muito bom'));
  assert.ok(!before.includes('id="avaliacoes"') && !before.includes('Ainda sem avaliações'), 'sem avaliação aprovada, a seção não aparece');
  const rev = (await demo.call('/api/admin/avaliacoes')).data[0];
  await demo.call(`/api/admin/avaliacoes/${rev.id}`, 'PATCH', { approved: true });
  const after = (await demo.call(`/p/${p.slug}`)).data;
  assert.ok(after.includes('Muito bom') && after.includes('<h2>Avaliações</h2>'));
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

// Lê um .zip pelo diretório central (suficiente para conferir a cópia de segurança).
function unzip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const files = {};
  for (let i = 0, at = buf.readUInt32LE(end + 16); i < buf.readUInt16LE(end + 10); i++) {
    const method = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20), nameLen = buf.readUInt16LE(at + 28);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLen), local = buf.readUInt32LE(at + 42);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const body = buf.subarray(start, start + size);
    files[name] = method === 8 ? inflateRawSync(body) : body;
    at += 46 + nameLen + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return files;
}

test('cópia de segurança: só com sessão, traz banco e fotos e anota a data', async () => {
  const shop = await startShop();
  assert.equal((await shop.call('/api/admin/backup')).status, 401);
  await shop.call('/api/admin/criar', 'POST', { code: shop.code, password: PASSWORD });
  assert.equal((await shop.call('/api/admin/resumo')).data.last_backup, 0);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const foto = (await shop.call('/api/admin/fotos', 'POST', png)).data.url;
  const r = await shop.call('/api/admin/backup');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'application/zip');
  assert.match(r.headers.get('content-disposition'), /attachment; filename="liquidaprime-backup-\d{4}-\d{2}-\d{2}\.zip"/);
  const files = unzip(r.raw);
  assert.deepEqual(files[foto.slice(1)], png, 'a foto enviada vem igual');
  assert.ok(files['LEIA-ME.txt']);
  const dir = mkdtempSync(join(tmpdir(), 'loja-backup-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'loja.db'), files['loja.db']);
  const copy = new DatabaseSync(join(dir, 'loja.db'));
  assert.ok(copy.prepare('SELECT COUNT(*) AS n FROM products').get().n > 0, 'o banco abre e tem os produtos');
  copy.close();
  assert.ok((await shop.call('/api/admin/resumo')).data.last_backup > Date.now() - 60_000);
});

test('editar produto não apaga venda feita durante a edição', async () => {
  const p = (await live.call(`/api/admin/produtos/${product.id}`)).data;
  const was = p.variants[0].stock;
  await buy();
  await live.call(`/api/admin/produtos/${p.id}`, 'PUT', { ...p, variants: p.variants.map((v, i) => ({ ...v, was: v.stock, stock: v.stock + (i ? 0 : 10) })) });
  assert.equal(await stock(), was + 9);
});

test('textos legais trazem desistência, reembolso e dados da empresa', async () => {
  const text = async (path) => String((await live.call(path)).data);
  const trocas = await text('/trocas-e-devolucoes');
  for (const t of ['7 dias corridos', 'frete de volta', 'estorno ao PagBank', 'confira o lacre']) assert.ok(trocas.includes(t), t);
  assert.ok(!trocas.includes('Decants'));
  const priv = await text('/privacidade');
  for (const t of ['responsável pelos dados', 'Railway', 'primeiro nome', '15 dias', 'ANPD']) assert.ok(priv.includes(t), t);
  const termos = await text('/termos');
  for (const t of ['erro evidente', '30 minutos no Pix', 'foro da cidade onde você mora']) assert.ok(termos.includes(t), t);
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
test('frete pelo SuperFrete: peso em ml, PAC/SEDEX/Mini Envios à escolha e tabela fixa se ele falhar', async () => {
  // SuperFrete falso: preço cresce com o peso; Mini Envios só até 300 g.
  const sf = { bodies: [], headers: [], down: false };
  const sfServer = createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    sf.headers.push(req.headers);
    if (sf.down || req.url !== '/api/v0/calculator') { res.writeHead(500); return res.end('{}'); }
    const body = JSON.parse(raw);
    sf.bodies.push(body);
    const w = body.package.weight;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify([
      { id: 1, name: 'PAC', price: (20 + w * 10).toFixed(2), delivery_time: 5, company: { name: 'Correios' } },
      { id: 2, name: 'SEDEX', price: (35 + w * 10).toFixed(2), delivery_time: 2, company: { name: 'Correios' } },
      w <= 0.3 ? { id: 17, name: 'Mini Envios', price: '12.50', delivery_time: 7 } : { id: 17, name: 'Mini Envios', error: 'Peso excedido', has_error: true },
    ]));
  });
  await new Promise((r) => sfServer.listen(0, '127.0.0.1', r));
  try {
    const shop = await startShop({ SUPERFRETE_TOKEN: 'sf-token-de-teste', SUPERFRETE_API_URL: `http://127.0.0.1:${sfServer.address().port}` });
    assert.equal((await shop.call('/api/admin/criar', 'POST', { code: shop.code, password: PASSWORD })).status, 200);
    const { products } = (await shop.call('/api/admin/produtos')).data;
    const variantsOf = async (name) => (await shop.call(`/api/admin/produtos/${products.find((p) => p.name === name).id}`)).data.variants;
    const [asad] = await variantsOf('Asad Eau de Parfum');
    // Item pequeno (5 ml), cadastrado só para o teste do envelope.
    const small = await shop.call('/api/admin/produtos', 'POST', { name: 'Miniatura Teste', category_id: products[0].category_id, price: 3490, active: true, images: [], variants: [{ label: '5 ml', stock: 10 }] });
    const decant5 = (await shop.call(`/api/admin/produtos/${small.data.id}`)).data.variants[0];
    const cart = (items, ship) => shop.call('/api/carrinho', 'POST', { items, cep: customer.cep, ship, method: 'pix' });

    // Sem CEP de origem, ainda vale a tabela fixa (SP: R$ 19,90).
    let q = (await cart([{ v: asad.id, q: 1 }])).data;
    assert.equal(q.shipping.price, 1990);
    assert.equal(sf.bodies.length, 0);
    assert.equal((await shop.call('/api/admin/config', 'PUT', { origin_cep: '1234' })).status, 400);
    assert.equal((await shop.call('/api/admin/config', 'PUT', { origin_cep: '04538-133', handling_days: 1 })).status, 200);

    // 2 frascos de 100 ml = 200 g, em caixa; o mais barato vem marcado.
    q = (await cart([{ v: asad.id, q: 2 }])).data;
    const sent = sf.bodies.at(-1);
    assert.equal(sent.from.postal_code, '04538133');
    assert.equal(sent.to.postal_code, '01310100');
    assert.equal(sent.package.weight, 0.2);
    assert.equal(sent.package.height, 12);
    assert.equal(sf.headers.at(-1).authorization, 'Bearer sf-token-de-teste');
    assert.match(sf.headers.at(-1)['user-agent'], /^LiquidaPrime/);
    assert.deepEqual(q.shipping.options.map((o) => o.name), ['Mini Envios', 'PAC', 'SEDEX']);
    assert.equal(q.shipping.price, 1250 + 500, 'cotação + R$ 5,00 de embalagem');
    assert.equal(q.shipping.days, 8, 'prazo dos Correios + 1 dia para postar');
    assert.equal(q.total, q.subtotal - q.pixValue + 1750);

    // 4 frascos = 400 g: Mini Envios sai da lista; SEDEX escolhido vale no pedido.
    q = (await cart([{ v: asad.id, q: 4 }], 2)).data;
    assert.deepEqual(q.shipping.options.map((o) => o.name), ['PAC', 'SEDEX']);
    assert.equal(q.shipping.price, 3900 + 500);
    const r = await shop.call('/api/pedidos', 'POST', { ...customer, method: 'pix', items: [{ v: asad.id, q: 4 }], ship: 2, expected_total: q.total });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const order = (await shop.call('/api/admin/pedidos')).data.find((o) => o.link === r.data.url);
    assert.equal(order.shipping, 4400);
    assert.equal(order.shipping_service, 'SEDEX');
    assert.match((await shop.call(r.data.url)).data, /Frete \(SEDEX\)/);

    // Decants vão em envelope: 3 x 5 ml = 15 g.
    await cart([{ v: decant5.id, q: 3 }]);
    assert.equal(sf.bodies.at(-1).package.weight, 0.015);
    assert.equal(sf.bodies.at(-1).package.height, 4);

    // Página do produto calcula pelo tamanho escolhido.
    const f = (await shop.call(`/api/frete?cep=01310100&total=1&v=${decant5.id}&q=1`)).data;
    assert.equal(sf.bodies.at(-1).package.weight, 0.01, 'mínimo de 10 g');
    assert.ok(f.options.length >= 2);

    // SuperFrete fora do ar: a compra segue com a tabela fixa.
    sf.down = true;
    q = (await cart([{ v: asad.id, q: 3 }])).data;
    assert.equal(q.shipping.price, 1990);
    assert.equal(q.shipping.options, undefined);
    assert.match((await shop.call('/entrega-e-pagamento')).data, /calculado na hora pelos Correios/);
  } finally {
    sfServer.close();
  }
});

test('e-mail pelo Brevo: confirmação ao pagar, aviso de envio com rastreio, uma vez só, e botão do WhatsApp', async () => {
  const mails = [];
  let down = false;
  const brevo = createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    if (req.method === 'GET') {
      if (down) { res.writeHead(401); return res.end('{"code":"unauthorized","message":"unrecognised IP address"}'); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ events: [{ date: '2026-12-25T09:08:00Z', event: 'delivered', email: 'maria@example.com', subject: 'Pagamento aprovado: pedido LP-X' }] }));
    }
    if (down || raw.includes('"email":"falha@')) { res.writeHead(400); return res.end('{"message":"invalid"}'); }
    mails.push({ path: req.url, key: req.headers['api-key'], body: JSON.parse(raw) });
    res.writeHead(201, { 'Content-Type': 'application/json' }); res.end('{"messageId":"x"}');
  });
  await new Promise((r) => brevo.listen(0, '127.0.0.1', r));
  try {
    const shop = await startShop({ BREVO_API_KEY: 'chave-teste', BREVO_API_URL: `http://127.0.0.1:${brevo.address().port}/v3` });
    await shop.call('/api/admin/criar', 'POST', { code: shop.code, password: PASSWORD });
    await shop.call('/api/admin/config', 'PUT', { email: 'loja@example.com' });
    const p = (await shop.call('/api/admin/produtos')).data.products.find((x) => x.stock > 0);
    const v = (await shop.call(`/api/admin/produtos/${p.id}`)).data.variants.find((x) => x.stock > 0);
    const { url } = (await shop.call('/api/pedidos', 'POST', { ...customer, method: 'pix', items: [{ v: v.id, q: 1 }] })).data;
    const token = url.split('/').pop();
    assert.equal(mails.length, 0, 'nada sai antes do pagamento');
    const page = (await shop.call(url)).data;
    assert.ok(page.includes('Falar no WhatsApp') && page.includes('wa.me/5511959460333'));
    await shop.call(`/api/pedido/${token}/simular`, 'POST', {});
    await shop.call(`/api/pedido/${token}/simular`, 'POST', {});
    for (let i = 0; i < 50 && mails.length < 2; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(mails.length, 2, 'cliente e cópia para a loja, uma vez só');
    const [client, store] = mails;
    assert.equal(client.path, '/v3/smtp/email');
    assert.equal(client.key, 'chave-teste');
    assert.equal(client.body.to[0].email, 'maria@example.com');
    assert.equal(client.body.sender.email, 'pedidos@liquidaprime.com.br');
    assert.equal(client.body.replyTo.email, 'loja@example.com');
    assert.match(client.body.subject, /^Pagamento aprovado: pedido LP-\w+$/);
    assert.ok(client.body.htmlContent.includes('Número do pedido') && client.body.textContent.includes(client.body.subject.split(' ').pop()), 'número do pedido no corpo');
    assert.ok(client.body.htmlContent.includes(p.name.replace(/&/g, '&amp;')) && client.body.htmlContent.includes(`/pedido/${token}`));
    assert.equal(store.body.to[0].email, 'loja@example.com');
    assert.ok((await shop.call(url)).data.includes('Mandamos a confirmação para maria@example.com'));

    const o = (await shop.call('/api/admin/pedidos')).data[0];
    await shop.call(`/api/admin/pedidos/${o.id}/enviar`, 'POST', { tracking: 'BR<123>' });
    for (let i = 0; i < 50 && mails.length < 3; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(mails.length, 3);
    assert.match(mails[2].body.subject, /enviado$/);
    assert.ok(mails[2].body.htmlContent.includes('BR&lt;123&gt;'), 'rastreio escapado');

    // E-mail do cliente errado: a cópia da loja sai assim mesmo, o painel avisa, e dá para corrigir e reenviar.
    const r3 = (await shop.call('/api/pedidos', 'POST', { ...customer, email: 'falha@example.com', method: 'pix', items: [{ v: v.id, q: 1 }] })).data;
    await shop.call(`/api/pedido/${r3.url.split('/').pop()}/simular`, 'POST', {});
    for (let i = 0; i < 50 && mails.length < 4; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(mails.length, 4);
    assert.equal(mails[3].body.to[0].email, 'loja@example.com', 'cópia da loja sai mesmo com falha no cliente');
    assert.ok(mails[3].body.textContent.includes('falha@example.com'));
    let o3 = (await shop.call('/api/admin/pedidos')).data[0];
    for (let i = 0; i < 50 && !o3.alert; i++) { await new Promise((r) => setTimeout(r, 20)); o3 = (await shop.call('/api/admin/pedidos')).data[0]; }
    assert.match(o3.alert, /Reenviar e-mail/);
    assert.equal((await shop.call(`/api/admin/pedidos/${o3.id}/reenviar`, 'POST', { email: 'nada' })).status, 400);
    const re = await shop.call(`/api/admin/pedidos/${o3.id}/reenviar`, 'POST', { email: 'Certo@Example.com' });
    assert.equal(re.status, 200);
    assert.equal(re.data.email, 'certo@example.com');
    assert.equal(re.data.alert, '');
    assert.equal(mails.length, 5, 'reenvio vai só para o cliente');
    assert.equal(mails[4].body.to[0].email, 'certo@example.com');
    assert.match(mails[4].body.subject, /^Pagamento aprovado: pedido /);

    assert.equal((await shop.call('/saude/email')).data.email, 'ligado');
    let resumo = (await shop.call('/api/admin/resumo')).data;
    assert.equal(resumo.email_access.state, 'ligado');
    assert.equal(resumo.email_access.events[0].event, 'delivered');
    // Se o Brevo falhar, a loja segue e o painel avisa.
    down = true;
    const r2 = (await shop.call('/api/pedidos', 'POST', { ...customer, method: 'pix', items: [{ v: v.id, q: 1 }] })).data;
    assert.equal((await shop.call(`/api/pedido/${r2.url.split('/').pop()}/simular`, 'POST', {})).status, 200);
    let alert = '';
    for (let i = 0; i < 50 && !alert; i++) { await new Promise((r) => setTimeout(r, 20)); alert = (await shop.call('/api/admin/pedidos')).data[0].alert; }
    assert.match(alert, /WhatsApp/);
    // O Resumo do painel mostra por que o Brevo recusou; a página pública só diz bloqueado.
    resumo = (await shop.call('/api/admin/resumo')).data;
    assert.equal(resumo.email_access.state, 'bloqueado');
    assert.match(resumo.email_access.reason, /unrecognised IP/);
    assert.match(resumo.email_error.message, /Brevo respondeu/);
    const pub = (await shop.call('/saude/email')).data;
    assert.deepEqual(pub, { email: 'bloqueado' });
  } finally {
    brevo.close();
  }
});

test('vitrine: menu com 6 itens no máximo', async () => {
  const shop = await startShop();
  const home = (await shop.call('/')).data;
  const menu = [...home.match(/<nav class="cats"[\s\S]*?<\/nav>/)[0].matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]);
  assert.ok(menu.length <= 6, `menu com ${menu.length} itens`);
  assert.deepEqual(menu.map((m) => m[1]), ['Masculinos', 'Femininos', 'Árabes', 'Nicho', 'Marcas', 'Ofertas']);
  assert.match((await shop.call('/c/nicho')).data, /<a href="\/c\/nicho" aria-current="page">Nicho<\/a>/);
});

test('vitrine: card mostra o ml e só a linha do Pix', async () => {
  const shop = await startShop();
  const list = (await shop.call('/masculinos')).data;
  const cards = list.match(/<article class="card[\s\S]*?<\/article>/g);
  assert.ok(cards.length > 0);
  for (const c of cards) {
    assert.match(c, /<p class="ml">[^<]*ml<\/p>/);
    assert.ok(!/até \d+x/.test(c), 'card sem "até 12x" sem valor');
  }
  assert.match(list, /<p class="ml">50, 100 e 200 ml<\/p>/);
  assert.match(cards.join(''), /no Pix<\/b>/);
});

test('produto: preço e barra de compra sem "até 12x" sem valor', async () => {
  const shop = await startShop();
  const href = (await shop.call('/masculinos')).data.match(/href="(\/p\/[^"]+)"/)[1];
  const page = (await shop.call(href)).data;
  assert.ok(!/até \d+x/.test(page), 'nada de "até 12x" sem valor da parcela');
  assert.match(page, /no Pix \(10% de desconto\)<\/b><\/p>/);
  assert.match(page, /<div class="buybar"><span>[\s\S]*?<strong>R\$[^<]+<\/strong><small class="bar-pay"><b>R\$[^<]+ no Pix<\/b><\/small><\/span>/, 'barra fixa com o preço no Pix, que ela cobre ao abrir no celular');
});

test('produto: marca e "para quem" numa linha só, acima do nome', async () => {
  const shop = await startShop();
  const href = (await shop.call('/masculinos')).data.match(/href="(\/p\/[^"]+)"/)[1];
  const page = (await shop.call(href)).data;
  assert.match(page, /<p class="brand"><a href="\/marca\/[^"]+">[^<]+<\/a> · (Masculino|Unissex)<\/p><h1>/);
  assert.ok(!page.includes('Para quem:') && !page.includes('facts-mini'));
});

test('busca sem resultado: sem contagem, filtros e ordenação sobre a lista vazia', async () => {
  const shop = await startShop();
  const empty = (await shop.call('/busca?q=xyzzz')).data;
  assert.match(empty, /Não achamos/);
  assert.ok(!empty.includes('data-filters') && !empty.includes('0 produtos'));
  assert.match(empty, /Mais vendidos/);
  const withFilter = (await shop.call('/busca?q=xyzzz&oferta=1')).data;
  assert.ok(withFilter.includes('data-filters') && withFilter.includes('Limpar tudo'), 'com filtro escolhido, o cliente consegue tirar');
  assert.ok((await shop.call('/busca?q=lattafa')).data.includes('data-filters'));
});

test('home: as 4 fotos da primeira prateleira carregam já (aparecem na 1ª tela do computador)', async () => {
  const shop = await startShop();
  const home = (await shop.call('/')).data;
  const first = home.match(/<div class="grid">[\s\S]*?<\/div>\s*<\/section>/)[0];
  const imgs = first.match(/<div class="pic"><img [^>]*>/g);
  assert.equal(imgs.length, 4);
  assert.ok(imgs.every((i) => !i.includes('loading="lazy"')));
});

test('vitrine: home com no máximo 4 prateleiras e sem perfume repetido', async () => {
  const shop = await startShop();
  const home = (await shop.call('/')).data;
  const grids = home.match(/<div class="grid">[\s\S]*?<\/div>\s*<\/section>/g) ?? [];
  assert.ok(grids.length >= 1 && grids.length <= 4, `${grids.length} prateleiras`);
  const links = [...home.matchAll(/<h3><a href="(\/p\/[^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(links).size, links.length, 'nenhum perfume repetido na home');
  assert.ok(!home.includes('class="podium"'));
});

test('vitrine: busca sem resultado sugere caminhos', async () => {
  const shop = await startShop();
  const page = (await shop.call('/busca?q=xyzzz%3Cb%3E')).data;
  assert.match(page, /Não achamos &quot;xyzzz&lt;b&gt;&quot;/, 'busca aparece escapada');
  assert.match(page, /href="\/marcas">Ver as marcas/);
  assert.match(page, /<h2>Mais vendidos<\/h2>[\s\S]*<article class="card/);
});

test('filtros: marca, família e tamanho aceitam mais de uma escolha', async () => {
  const shop = await startShop();
  const total = (page) => Number(page.match(/data-total="(\d+)"/)[1]);
  const lattafa = total((await shop.call('/busca?q=&marca=Lattafa')).data);
  const armaf = total((await shop.call('/busca?q=&marca=Armaf')).data);
  const page = (await shop.call('/busca?q=&marca=Lattafa&marca=Armaf')).data;
  assert.equal(total(page), lattafa + armaf, 'duas marcas somam os perfumes das duas');
  assert.match(page, /<input type="checkbox" name="marca" value="Lattafa" checked>/);
  assert.match(page, /<input type="checkbox" name="marca" value="Armaf" checked>/);
  assert.ok(page.includes('aria-label="Tirar filtro Lattafa"') && page.includes('href="/busca?q=&amp;marca=Armaf" aria-label="Tirar filtro Lattafa"'), 'etiqueta tira só aquela marca');
  assert.ok(!page.includes('name="marca" value=""'), 'caixas de marcar não têm opção "Todas"');
  const fam = (await shop.call('/masculinos?familia=Aqu%C3%A1tico&familia=Amadeirado')).data;
  assert.match(fam, /name="familia" value="Aquático" checked/);
  assert.match(fam, /name="familia" value="Amadeirado" checked/);
  assert.ok(total((await shop.call('/masculinos?tamanho=100+ml&tamanho=200+ml')).data) > 0, 'dois tamanhos');
});

test('filtros: ordem Para quem, Marca, Preço, Família, Tamanho; os 3 primeiros abertos no computador', async () => {
  const shop = await startShop();
  const page = (await shop.call('/busca?q=')).data;
  const at = (t) => page.indexOf(`<summary>${t}`);
  const order = ['Para quem', 'Marca', 'Preço', 'Família olfativa', 'Tamanho', 'Categoria', 'Desconto'].map(at);
  assert.ok(order.every((n) => n > 0), 'todas as seções aparecem');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'na ordem combinada');
  assert.equal((page.match(/data-wide/g) ?? []).length, 3, 'só Para quem, Marca e Preço abrem sozinhos no computador');
  // Marca tem muitas opções: ganha o campo "Buscar marca", que não vai para o endereço (sem name).
  assert.match(page, /<summary>Marca<\/summary><input type="search" class="ffind" data-ffind placeholder="Buscar marca"/);
  assert.ok(!/data-ffind[^>]* name=/.test(page));
  assert.ok(!page.includes('placeholder="Buscar para quem"'), 'listas curtas ficam sem o campo');
});

test('vitrine: busca acha o perfume mesmo com erro de digitação', async () => {
  const shop = await startShop();
  const names = async (q) => (await shop.call(`/api/sugestoes?q=${encodeURIComponent(q)}`)).data.map((p) => p.name);
  assert.ok((await names('latafa')).some((n) => n.startsWith('Asad')), 'latafa acha Lattafa');
  assert.ok((await names('assad')).some((n) => n.startsWith('Asad')), 'letra a mais');
  assert.ok((await names('armaff club')).some((n) => n.startsWith('Club de Nuit')), 'erro em uma palavra e outra pela metade');
  const page = (await shop.call('/busca?q=latafa')).data;
  assert.match(page, /Mostrando resultados para "lattafa"/);
  assert.match(page, /<article class="card/);
  assert.equal((await names('xyzzz')).length, 0, 'palavra sem parecida continua sem resultado');
  assert.doesNotMatch((await shop.call('/busca?q=lattafa')).data, /Mostrando resultados para/, 'busca certa não mostra aviso');
});

test('checkout: CEP primeiro, endereço para conferir e complemento atrás de link', async () => {
  const shop = await startShop();
  const page = (await shop.call('/checkout')).data;
  const at = (n) => page.indexOf(`name="${n}"`);
  assert.ok(at('cep') < at('street') && at('street') < at('number'), 'CEP antes do endereço, número depois');
  assert.match(page, /<div class="fields addr w2" data-addr-fields hidden>/, 'rua, bairro e cidade só abrem se o CEP não preencher');
  assert.match(page, /data-compl>\+ Adicionar complemento<\/button>/);
  assert.match(page, /E-mail <small>para avisos da entrega<\/small>/);
  assert.match(page, /Celular com DDD <small>para avisos da entrega<\/small>/);
  assert.match(page, /CPF <small>exigido para o pagamento<\/small>/);
  for (const n of ['name', 'email', 'phone', 'cpf', 'cep', 'street', 'number', 'complement', 'district', 'city']) assert.ok(at(n) > 0, `campo ${n} continua no formulário`);
});

test('checkout: etapa de conferência com alerta antes de pagar', async () => {
  const shop = await startShop();
  const page = (await shop.call('/checkout')).data;
  assert.match(page, /data-review hidden>\s*<div class="alerta" role="note"><b>Confira tudo antes de pagar<\/b>/);
  assert.match(page, /type="submit">Conferir meus dados<\/button>/, 'o primeiro botão leva à conferência, não ao pagamento');
});

test('checkout: e-mail que não existe é recusado, com sugestão para erro de digitação', async () => {
  const shop = await startShop(); // separada, para não gastar o limite de pedidos dos outros testes
  const items = [{ v: 1, q: 1 }];
  const r = await shop.call('/api/pedidos', 'POST', { ...customer, email: 'maria@inexistente.com.br', method: 'pix', items });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /não existe ou não recebe e-mails/);
  const ask = async (email) => (await shop.call('/api/email', 'POST', { email })).data;
  assert.equal((await ask('maria@inexistente.com.br')).ok, false);
  assert.deepEqual(await ask('maria@empresa.com.br'), { ok: true, suggestion: '' }, 'consulta que falha não barra a compra');
  assert.deepEqual(await ask('Maria@Hotmial.com'), { ok: true, suggestion: 'maria@hotmail.com' });
  for (const bad of ['', 'maria', 'maria@gmail', 'maria@@gmail.com', 'maria..silva@gmail.com', 'joão@gmail.com', 'maria@gmail,com', 'maria@gmail.com.']) assert.equal((await checkEmail(bad)).ok, false, bad);
  for (const good of ['maria.silva+loja@gmail.com', 'rbn_a@hotmail.com']) assert.deepEqual(await checkEmail(good), { ok: true, suggestion: '' });
  for (const [typed, want] of [['gmial.com', 'gmail.com'], ['gmail.con', 'gmail.com'], ['gmail.com.br', 'gmail.com'], ['outlok.com', 'outlook.com'], ['mail.com', ''], ['liquidaprime.com.br', '']]) assert.equal(suggestDomain(typed), want, typed);
});

test('e-mail: domínio que recebe, que não recebe e consulta sem resposta', async () => {
  const fake = (zones) => {
    const q = (type) => async (name) => { const v = zones[name]; if (typeof v === 'string' || !v) throw Object.assign(new Error(), { code: v || 'ENOTFOUND' }); if (!v[type]) throw Object.assign(new Error(), { code: 'ENODATA' }); return v[type]; };
    return { resolveMx: q('mx'), resolve4: q('a'), resolve6: q('aaaa') };
  };
  const net = { 'gmail.com': { mx: [{ exchange: 'x.google.com' }] }, 'so-site.com': { a: ['1.2.3.4'] }, 'nulo.com': { mx: [{ exchange: '' }] }, 'vazio.com': {}, 'lento.com': 'ETIMEOUT' };
  for (const [d, want] of [['gmail.com', true], ['so-site.com', true], ['nulo.com', false], ['vazio.com', false], ['nada.com', false], ['lento.com', null]]) assert.equal(await domainReceives(d, fake(net)), want, d);
  assert.equal(await domainReceives('nada.com', fake({})), null, 'se nem o gmail aparece, a falha é da consulta');
});

test('vitrine: textos curtos no tom das redes', async () => {
  const shop = await startShop();
  const home = (await shop.call('/')).data;
  assert.match(home, /100% originais · Desde 2015 · Envio para todo o Brasil/);
  assert.match(home, /<b>Satisfação garantida<\/b> desde 2015/);
  // Selos de confiança logo abaixo do título, antes da primeira prateleira de produtos.
  assert.ok(home.indexOf('class="wrap facts"') < home.indexOf('class="wrap shelf"'));
  assert.match((await shop.call('/carrinho')).data, /Compre pelo WhatsApp/);
  assert.match((await shop.call('/sobre')).data, /Desde 2015 vendendo só perfumes originais/);
});

test('vitrine: título da home escolhido pelo Ruben', async () => {
  const shop = await startShop();
  assert.match((await shop.call('/')).data, /<h1>Perfumes originais, preço de outlet<\/h1>/);
});
