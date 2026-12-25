// Painel administrativo: acesso e rotas de manutenção.
import { randomBytes, scryptSync, timingSafeEqual, createHash, createHmac, randomInt } from 'node:crypto';
import { writeFile, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { db, all, get, run, tx, settings, saveSettings, DEFAULTS, searchText, uniqueSlug, productBy, variantsOf, hydrate, pricesOf, endPromos, UPLOAD_DIR } from './db.js';
import { UserError, rateLimit, digits, normalize } from './util.js';
import { STATUS, itemsOf, cancelOrder, markPaid, syncOrder } from './orders.js';
import { paymentsReady, pagbankAccess, PRODUCTION, BASE_URL } from './payments.js';
import { freteReady, freteToken } from './frete.js';
import { notifyOrder, resendOrder, emailReady, emailAccess, lastEmailError } from './email.js';
import { backupZip } from './backup.js';
import { homologReady, productionLogReady, homologationLog } from './homologacao.js';

const COOKIE = 'lp_admin';
const SESSION_MS = 7 * 86_400_000;
const sha = (s) => createHash('sha256').update(s).digest('hex');

// O primeiro acesso pede um código mostrado só na janela do servidor.
let setupCode = null;
export function announceSetup() {
  if (get('SELECT 1 FROM admin')) return;
  setupCode = String(randomInt(100_000_000)).padStart(8, '0');
  console.log(`\n  Primeiro acesso ao painel: abra /admin e use o código ${setupCode}\n`);
}

const cookieOf = (req) => String(req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
export function isAdmin(req) {
  const t = cookieOf(req);
  return Boolean(t && get('SELECT 1 FROM sessions WHERE hash = ? AND expires > ?', sha(t), Date.now()));
}
const setCookie = (value, maxAge) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${BASE_URL.startsWith('https://') ? '; Secure' : ''}`;
function openSession(res) {
  const t = randomBytes(32).toString('base64url');
  run('DELETE FROM sessions WHERE expires < ?', Date.now());
  run('INSERT INTO sessions (hash, expires) VALUES (?, ?)', sha(t), Date.now() + SESSION_MS);
  res.setHeader('Set-Cookie', setCookie(t, SESSION_MS / 1000));
}
// Registro de acessos ao painel: o lojista vê no Resumo quem entrou, de onde, e as tentativas recusadas.
function device(ua) {
  const s = String(ua ?? '');
  const os = /Android/.test(s) ? 'Android' : /iPhone|iPad/.test(s) ? 'iPhone' : /Windows/.test(s) ? 'Windows' : /Mac OS/.test(s) ? 'Mac' : /Linux/.test(s) ? 'Linux' : '';
  const app = /Edg\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : '';
  return [app, os].filter(Boolean).join(' no ') || s.slice(0, 40) || 'desconhecido';
}
function logAccess(ctx, event, ok = true) {
  run('INSERT INTO admin_log (at, ip, device, event, ok) VALUES (?, ?, ?, ?, ?)', Date.now(), String(ctx.ip ?? '').slice(0, 64), device(ctx.req?.headers['user-agent']), event, ok ? 1 : 0);
  run('DELETE FROM admin_log WHERE id <= (SELECT MAX(id) - 500 FROM admin_log)');
  if (!ok) console.warn(`[painel] ${event}: IP ${ctx.ip}`);
}

function setPassword(password) {
  if (String(password ?? '').length < 10) throw new UserError('Use uma senha com pelo menos 10 caracteres.');
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(String(password), salt, 64).toString('hex');
  run('INSERT INTO admin (id, salt, hash) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET salt = excluded.salt, hash = excluded.hash', salt, hash);
}
function checkPassword(password) {
  const a = get('SELECT * FROM admin');
  return Boolean(a) && timingSafeEqual(scryptSync(String(password ?? ''), a.salt, 64), Buffer.from(a.hash, 'hex'));
}

// ---------- Verificação em 2 etapas ----------
// Código de 6 números que muda a cada 30 segundos num app do celular (Google Authenticator,
// Microsoft Authenticator...), padrão TOTP (RFC 6238). Quem descobrir a senha ainda precisa do celular.
// Emergência (celular perdido): ADMIN_2FA_OFF=1 nas variáveis da hospedagem desliga a exigência.
const TWO_FA_OFF = process.env.ADMIN_2FA_OFF === '1';
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(buf) {
  let bits = 0, val = 0, out = '';
  for (const b of buf) {
    val = (val << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
    val &= (1 << bits) - 1;
  }
  return bits ? out + B32[(val << (5 - bits)) & 31] : out;
}
function unbase32(s) {
  let bits = 0, val = 0;
  const out = [];
  for (const c of s) {
    val = (val << 5) | B32.indexOf(c); bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
    val &= (1 << bits) - 1;
  }
  return Buffer.from(out);
}
export function totpCode(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', unbase32(secret)).update(counter).digest();
  const o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
// Aceita o código atual e o vizinho (relógio do celular um pouco adiantado ou atrasado), nunca um já usado.
function matchCode(secret, code, lastStep) {
  const c = digits(code);
  if (c.length !== 6) return 0;
  const now = Math.floor(Date.now() / 30_000);
  for (const step of [now - 1, now, now + 1]) {
    if (step > lastStep && timingSafeEqual(Buffer.from(totpCode(secret, step)), Buffer.from(c))) return step;
  }
  return 0;
}
const validSecret = (s) => /^[A-Z2-7]{32}$/.test(String(s ?? ''));

// ---------- Validação ----------
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const int = (v, min, max, label) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new UserError(`Confira o campo "${label}".`);
  return n;
};
const priceOf = (v, label = 'Preço') => int(v, 1, 100_000_000, label);
const oldPriceOf = (v) => (v ? priceOf(v, 'Preço anterior') : null);
const IMAGE = /^\/(fotos\/[a-f0-9]{32}\.(webp|jpg|png)|catalogo\/[a-z0-9-]+\.webp|exemplo\/[a-z]+-[0-9a-f]{6}\.svg)$/;
const GENDERS = ['', 'Masculino', 'Feminino', 'Unissex'];
// Data de fim da promoção (AAAA-MM-DD): vale até o fim do dia, no horário de Brasília. Vazio = sem data.
function promoUntil(v) {
  const d = str(v, 10);
  if (!d) return 0;
  const t = /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(`${d}T23:59:59.999-03:00`) + 1 : NaN;
  if (Number.isNaN(t)) throw new UserError('Confira a data de fim da promoção.');
  if (t <= Date.now()) throw new UserError('A data de fim da promoção já passou.');
  return t;
}
const nextPromo = () => get('SELECT COALESCE(MAX(promo), 0) + 1 AS n FROM products').n;
// Coloca na faixa: guarda os preços de antes (para voltar sozinho no fim) e põe no fim da fila.
function startPromo(id, until, pos) {
  const p = get('SELECT promo FROM products WHERE id = ?', id);
  if (!p) return false;
  if (p.promo) run('UPDATE products SET promo_until = ?, promo = ? WHERE id = ?', until, pos || p.promo, id);
  else run('UPDATE products SET promo = ?, promo_until = ?, promo_back = ? WHERE id = ?', pos || nextPromo(), until, pricesOf(id), id);
  return true;
}
const list = (v, items, len) => (Array.isArray(v) ? v : String(v ?? '').split(',')).map((x) => str(x, len)).filter(Boolean).slice(0, items);

// Com preço em todos os tamanhos, o preço do produto (vitrine, "a partir de") acompanha o tamanho mais barato.
function syncPrice(id) {
  const vs = all('SELECT price, old_price FROM variants WHERE product_id = ?', id);
  if (!vs.length || vs.some((v) => v.price == null)) return;
  const cheapest = vs.reduce((a, v) => (v.price < a.price ? v : a));
  run('UPDATE products SET price = ?, old_price = ? WHERE id = ?', cheapest.price, cheapest.old_price, id);
}

function saveProduct(id, b) {
  const name = str(b.name, 120);
  if (!name) throw new UserError('Dê um nome ao produto.');
  const cat = get('SELECT * FROM categories WHERE id = ?', int(b.category_id, 1, 1e9, 'Categoria'));
  if (!cat) throw new UserError('Escolha uma categoria.');
  const p = {
    name, brand: str(b.brand, 60), description: str(b.description, 5000), price: priceOf(b.price), old: oldPriceOf(b.old_price),
    images: JSON.stringify((Array.isArray(b.images) ? b.images : []).filter((i) => IMAGE.test(i)).slice(0, 8)),
    active: b.active ? 1 : 0, featured: b.featured ? 1 : 0,
    gender: GENDERS.includes(b.gender) ? b.gender : '', family: list(b.family, 4, 30).join(', '),
  };
  const notes = Object.fromEntries(['topo', 'coracao', 'fundo'].map((k) => [k, list(b.notes?.[k], 15, 40)]));
  p.notes = Object.values(notes).some((n) => n.length) ? JSON.stringify(notes) : '';
  if (p.old && p.old <= p.price) throw new UserError('O preço anterior precisa ser maior que o preço atual. Deixe vazio se não houver desconto.');
  const vs = (Array.isArray(b.variants) ? b.variants : []).slice(0, 60)
    .map((v) => ({ id: Number(v.id) || 0, label: str(v.label, 40), stock: int(v.stock, 0, 100_000, 'Estoque'), was: Number(v.was) || 0,
      price: v.price ? priceOf(v.price, 'Preço do tamanho') : null, old: v.old_price ? priceOf(v.old_price, 'Preço anterior do tamanho') : null })).filter((v) => v.label);
  const badOld = vs.find((v) => v.old && (!v.price || v.old <= v.price));
  if (badOld) throw new UserError(`No tamanho "${badOld.label}", o preço anterior precisa ser maior que o preço do tamanho.`);
  if (!vs.length) throw new UserError('Inclua pelo menos um tamanho ou opção, com o estoque.');
  if (new Set(vs.map((v) => normalize(v.label))).size !== vs.length) throw new UserError('Há dois tamanhos com o mesmo nome.');
  const search = searchText(p, cat.name);
  const promo = b.promo ? { until: promoUntil(b.promo_until), pos: b.promo_pos ? int(b.promo_pos, 1, 999, 'Posição na faixa') : 0 } : null;
  return tx(() => {
    // Entrou na faixa agora: os preços de antes ficam guardados antes de salvar os novos.
    if (id && promo) startPromo(id, promo.until, promo.pos);
    if (id && !promo) run("UPDATE products SET promo = 0, promo_until = 0, promo_back = '' WHERE id = ?", id);
    if (id) {
      // Os avisos de exemplo saem quando o lojista edita o produto.
      const r = run('UPDATE products SET name=?, brand=?, category_id=?, description=?, price=?, old_price=?, images=?, active=?, featured=?, example=0, search=?, gender=?, family=?, notes=? WHERE id=?',
        p.name, p.brand, cat.id, p.description, p.price, p.old, p.images, p.active, p.featured, search, p.gender, p.family, p.notes, id);
      if (!r.changes) throw new UserError('Produto não encontrado.', 404);
    } else {
      id = Number(run('INSERT INTO products (slug, name, brand, category_id, description, price, old_price, images, active, featured, search, gender, family, notes, created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        uniqueSlug('products', name), p.name, p.brand, cat.id, p.description, p.price, p.old, p.images, p.active, p.featured, search, p.gender, p.family, p.notes, Date.now()).lastInsertRowid);
    }
    const keep = new Set(vs.map((v) => v.id));
    for (const v of variantsOf(id)) if (!keep.has(v.id)) run('DELETE FROM variants WHERE id = ?', v.id);
    vs.forEach((v, i) => {
      // Soma só a diferença digitada, para não apagar uma venda feita durante a edição.
      const r = v.id ? run('UPDATE variants SET label = ?, stock = MAX(0, stock + ?), position = ?, price = ?, old_price = ? WHERE id = ? AND product_id = ?', v.label, v.stock - v.was, i, v.price, v.old, v.id, id) : { changes: 0 };
      if (!r.changes) run('INSERT INTO variants (product_id, label, stock, position, price, old_price) VALUES (?, ?, ?, ?, ?, ?)', id, v.label, v.stock, i, v.price, v.old);
    });
    syncPrice(id);
    if (promo && !get('SELECT promo FROM products WHERE id = ?', id).promo) startPromo(id, promo.until, promo.pos);
    return id;
  });
}

const idsOf = (b) => (Array.isArray(b.ids) ? b.ids.map(Number).filter(Number.isSafeInteger).slice(0, 5000) : []);
function bulkPrice(b) {
  const pct = int(b.percent, -90, 200, 'Porcentagem');
  if (!pct) throw new UserError('Informe uma porcentagem diferente de zero.');
  const ids = idsOf(b);
  if (!ids.length) throw new UserError('Selecione os produtos que vão mudar de preço.');
  const until = b.promo ? promoUntil(b.promo_until) : null;
  return tx(() => {
    let n = 0;
    for (const id of ids) {
      // Na faixa de promoções junto com a baixa: guarda o preço de antes primeiro.
      if (until !== null) startPromo(id, until, 0);
      const p = get('SELECT price, old_price FROM products WHERE id = ?', id);
      if (!p) continue;
      let price = Math.max(1, Math.round(p.price * (1 + pct / 100)));
      if (b.round90) price = Math.max(90, Math.round((price - 90) / 100) * 100 + 90);
      let old = p.old_price;
      if (pct < 0 && b.keep_old) old = Math.max(p.price, p.old_price ?? 0);
      if (old && old <= price) old = null;
      run('UPDATE products SET price = ?, old_price = ? WHERE id = ?', price, old, id);
      // Preço por tamanho muda na mesma proporção.
      for (const v of all('SELECT id, price, old_price FROM variants WHERE product_id = ? AND price IS NOT NULL', id)) {
        let vp = Math.max(1, Math.round(v.price * (1 + pct / 100)));
        if (b.round90) vp = Math.max(90, Math.round((vp - 90) / 100) * 100 + 90);
        let vo = v.old_price;
        if (pct < 0 && b.keep_old) vo = Math.max(v.price, v.old_price ?? 0);
        if (vo && vo <= vp) vo = null;
        run('UPDATE variants SET price = ?, old_price = ? WHERE id = ?', vp, vo, v.id);
      }
      syncPrice(id);
      n++;
    }
    return n;
  });
}

const TEXTS = { store_name: 60, announcement: 140, promo_title: 40, about: 1500, email: 120, legal_name: 120, address: 200 };
const LINKS = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube', x: 'X' };
function cleanSettings(b) {
  const out = {};
  for (const [k, max] of Object.entries(TEXTS)) if (k in b) out[k] = str(b[k], max);
  if ('store_name' in out && !out.store_name) throw new UserError('Informe o nome da loja.');
  for (const [k, label] of Object.entries(LINKS)) {
    if (!(k in b)) continue;
    const v = str(b[k], 300);
    if (v && !/^https:\/\/[^\s"<>]+$/.test(v)) throw new UserError(`O link do ${label} precisa começar com https://`);
    out[k] = v;
  }
  if ('whatsapp' in b) {
    const w = digits(b.whatsapp);
    if (w && (w.length < 12 || w.length > 13)) throw new UserError('Informe o WhatsApp com 55, DDD e número. Ex.: 5511999998888');
    out.whatsapp = w;
  }
  if ('cnpj' in b) {
    const c = str(b.cnpj, 18).toUpperCase();
    if (c && c.replace(/[^0-9A-Z]/g, '').length !== 14) throw new UserError('O CNPJ precisa ter 14 caracteres.');
    out.cnpj = c;
  }
  if ('pix_discount' in b) out.pix_discount = int(b.pix_discount, 0, 50, 'Desconto no Pix');
  if ('installments_max' in b) out.installments_max = int(b.installments_max, 1, 12, 'Máximo de parcelas');
  if ('installments_free' in b) out.installments_free = int(b.installments_free, 1, 12, 'Parcelas sem juros');
  const max = out.installments_max ?? settings().installments_max;
  if ((out.installments_free ?? settings().installments_free) > max) throw new UserError('As parcelas sem juros não podem passar do máximo de parcelas.');
  if ('origin_cep' in b) {
    const c = digits(b.origin_cep);
    if (c && c.length !== 8) throw new UserError('O CEP de origem precisa ter 8 números.');
    out.origin_cep = c;
  }
  if ('shipping_extra' in b) out.shipping_extra = int(b.shipping_extra, 0, 100_000, 'Valor a mais no frete');
  if ('handling_days' in b) out.handling_days = int(b.handling_days, 0, 30, 'Dias para postar');
  if ('free_shipping' in b) out.free_shipping = int(b.free_shipping, 0, 100_000_000, 'Frete grátis');
  if ('shipping' in b) {
    out.shipping = {};
    for (const k of Object.keys(DEFAULTS.shipping)) out.shipping[k] = { price: int(b.shipping?.[k]?.price, 0, 1_000_000, 'Valor do frete'), days: int(b.shipping?.[k]?.days, 1, 120, 'Prazo do frete') };
    out.shipping_reviewed = true;
  }
  return out;
}

function overview() {
  const s = settings();
  const since = Date.now() - 30 * 86_400_000;
  const paid = "status IN ('pago','enviado','entregue')";
  return {
    sales: get(`SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS total FROM orders WHERE qa = 0 AND ${paid} AND paid_at > ?`, since),
    to_ship: get("SELECT COUNT(*) AS n FROM orders WHERE qa = 0 AND status = 'pago'").n,
    waiting: get("SELECT COUNT(*) AS n FROM orders WHERE qa = 0 AND status = 'pendente'").n,
    reviews: get('SELECT COUNT(*) AS n FROM reviews WHERE approved = 0').n,
    alerts: all("SELECT id, code, alert FROM orders WHERE qa = 0 AND alert <> '' ORDER BY id DESC LIMIT 10"),
    last_backup: s.last_backup,
    access: {
      recent: all('SELECT at, ip, device, event, ok FROM admin_log ORDER BY id DESC LIMIT 8'),
      refused_24h: get('SELECT COUNT(*) AS n FROM admin_log WHERE ok = 0 AND at > ?', Date.now() - 86_400_000).n,
    },
    homolog_ready: homologReady,
    prodlog_ready: productionLogReady,
    low: all(`SELECT p.id, p.name, v.label, v.stock FROM variants v JOIN products p ON p.id = v.product_id
      WHERE p.active = 1 AND v.stock <= 2 ORDER BY v.stock, p.name LIMIT 12`),
    checklist: [
      { ok: paymentsReady, text: 'Conectar a conta do PagBank', help: 'Preencha PAGBANK_TOKEN no arquivo .env ou na hospedagem. O passo a passo está no LEIA-ME.' },
      { ok: !get('SELECT 1 FROM products WHERE example = 1'), text: 'Trocar os produtos de exemplo pelos reais', tab: 'produtos' },
      { ok: Boolean(s.cnpj && s.legal_name && s.address && s.email), text: 'Informar razão social, CNPJ, endereço e e-mail', help: 'A lei do comércio eletrônico exige esses dados no site.', tab: 'config' },
      { ok: freteReady(), text: 'Ligar o frete do SuperFrete', help: 'Coloque SUPERFRETE_TOKEN na hospedagem e o CEP de onde saem as encomendas em Configurações, Frete.', tab: 'config' },
      { ok: Boolean(s.shipping_reviewed), text: 'Conferir a tabela fixa de frete por região', help: 'Ela só é usada se o SuperFrete não responder.', tab: 'config' },
      { ok: emailReady, text: 'Ligar o e-mail automático de pedidos', help: 'Coloque BREVO_API_KEY na hospedagem (conta grátis no Brevo, com o domínio da loja autenticado). O passo a passo está no LEIA-ME.' },
      { ok: Boolean(get('SELECT totp FROM admin')?.totp) && !TWO_FA_OFF, text: 'Ligar a verificação em 2 etapas do painel', help: 'Além da senha, o painel pede um código do app do celular. Quem descobrir a senha não entra.', tab: 'config' },
      { ok: BASE_URL.startsWith('https://') && PRODUCTION, text: 'Publicar em um endereço próprio com https', help: 'Preencha BASE_URL e NODE_ENV=production na hospedagem.' },
    ],
  };
}

const orderView = (o) => ({ ...o, token: undefined, link: `/pedido/${o.token}`, pix_image: undefined, pix_code: undefined, address: JSON.parse(o.address), items: itemsOf(o.id), status_name: STATUS[o.status] });
const orderOr404 = (id) => get('SELECT * FROM orders WHERE id = ?', Number(id)) ?? (() => { throw new UserError('Pedido não encontrado.', 404); })();

const SIGNATURES = [
  ['jpg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['png', (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ['webp', (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'],
];

// Apaga do disco as fotos que nenhum produto ou pedido usa mais.
export async function cleanPhotos() {
  const { statSync } = await import('node:fs');
  for (const f of await readdir(UPLOAD_DIR)) {
    const path = join(UPLOAD_DIR, f);
    if (Date.now() - statSync(path).mtimeMs < 86_400_000) continue;
    if (!get("SELECT 1 FROM products WHERE instr(images, ?) > 0 UNION ALL SELECT 1 FROM order_items WHERE image = ?", f, `/fotos/${f}`)) await unlink(path);
  }
}

// ---------- Rotas ----------
// [método, caminho, função, pública?]
export const adminRoutes = [
  ['GET', /^\/api\/admin\/estado$/, ({ req }) => ({ setup: !get('SELECT 1 FROM admin'), logged: isAdmin(req) }), true],
  ['POST', /^\/api\/admin\/criar$/, (ctx) => {
    const { body, res, ip } = ctx;
    rateLimit(`setup:${ip}`, 8, 15 * 60_000);
    rateLimit('setup', 50, 15 * 60_000);
    if (get('SELECT 1 FROM admin') || !setupCode) throw new UserError('O painel já tem senha. Entre com ela.', 409);
    if (digits(body.code) !== setupCode) { logAccess(ctx, 'Código de primeiro acesso errado', false); throw new UserError('Código incorreto. Ele aparece na janela preta do servidor.', 403); }
    setPassword(body.password);
    setupCode = null;
    openSession(res);
    logAccess(ctx, 'Senha do painel criada');
    return { ok: true };
  }, true],
  ['POST', /^\/api\/admin\/entrar$/, (ctx) => {
    const { body, res, ip } = ctx;
    rateLimit(`login:${ip}`, 8, 15 * 60_000);
    // Limite geral: barra quem tenta de muitos endereços ao mesmo tempo.
    rateLimit('login', 60, 15 * 60_000);
    if (!checkPassword(body.password)) { logAccess(ctx, 'Senha errada', false); throw new UserError('Senha incorreta.', 403); }
    const a = get('SELECT totp, totp_step FROM admin');
    if (a.totp && !TWO_FA_OFF) {
      if (!digits(body.code)) return { need_code: true };
      const step = matchCode(a.totp, body.code, a.totp_step);
      if (!step) { logAccess(ctx, 'Código do celular errado (senha certa)', false); throw new UserError('Código incorreto. Use o código que aparece agora no app do celular.', 403); }
      run('UPDATE admin SET totp_step = ?', step);
    }
    openSession(res);
    logAccess(ctx, a.totp && !TWO_FA_OFF ? 'Entrou no painel (senha e celular)' : 'Entrou no painel');
    return { ok: true };
  }, true],
  ['POST', /^\/api\/admin\/sair$/, ({ req, res }) => {
    run('DELETE FROM sessions WHERE hash = ?', sha(cookieOf(req) ?? ''));
    res.setHeader('Set-Cookie', setCookie('', 0));
    return { ok: true };
  }],
  // Para quando o lojista desconfia de um acesso: derruba todas as sessões, inclusive a atual.
  ['POST', /^\/api\/admin\/sair-de-todos$/, (ctx) => {
    run('DELETE FROM sessions');
    ctx.res.setHeader('Set-Cookie', setCookie('', 0));
    logAccess(ctx, 'Saiu de todos os aparelhos');
    return { ok: true };
  }],
  ['POST', /^\/api\/admin\/senha$/, (ctx) => {
    const { body, res, ip } = ctx;
    rateLimit(`login:${ip}`, 8, 15 * 60_000);
    rateLimit('login', 60, 15 * 60_000);
    if (!checkPassword(body.current)) { logAccess(ctx, 'Senha atual errada ao trocar a senha', false); throw new UserError('A senha atual está incorreta.', 403); }
    setPassword(body.password);
    run('DELETE FROM sessions');
    openSession(res);
    logAccess(ctx, 'Senha trocada');
    return { ok: true };
  }],

  // Verificação em 2 etapas: gera a chave, liga (com senha e um código do app) e desliga.
  ['POST', /^\/api\/admin\/2etapas\/chave$/, () => {
    const secret = base32(randomBytes(20));
    return { secret, uri: `otpauth://totp/LiquidaPrime:painel?secret=${secret}&issuer=LiquidaPrime&algorithm=SHA1&digits=6&period=30` };
  }],
  ['POST', /^\/api\/admin\/2etapas\/ligar$/, (ctx) => {
    const { body, req, ip } = ctx;
    rateLimit(`login:${ip}`, 8, 15 * 60_000);
    if (!checkPassword(body.password)) { logAccess(ctx, 'Senha errada ao ligar a verificação em 2 etapas', false); throw new UserError('A senha está incorreta.', 403); }
    if (!validSecret(body.secret)) throw new UserError('Chave inválida. Comece de novo.');
    const step = matchCode(body.secret, body.code, 0);
    if (!step) throw new UserError('Código incorreto. Confira se a chave foi digitada certa no app e use o código que aparece agora.', 403);
    run('UPDATE admin SET totp = ?, totp_step = ?', body.secret, step);
    // Quem estava conectado em outro aparelho precisa entrar de novo, agora com o código.
    run('DELETE FROM sessions WHERE hash <> ?', sha(cookieOf(req) ?? ''));
    logAccess(ctx, 'Ligou a verificação em 2 etapas');
    return { ok: true };
  }],
  ['POST', /^\/api\/admin\/2etapas\/desligar$/, (ctx) => {
    const { body, ip } = ctx;
    rateLimit(`login:${ip}`, 8, 15 * 60_000);
    if (!checkPassword(body.password)) { logAccess(ctx, 'Senha errada ao desligar a verificação em 2 etapas', false); throw new UserError('A senha está incorreta.', 403); }
    const a = get('SELECT totp, totp_step FROM admin');
    if (a.totp && !TWO_FA_OFF && !matchCode(a.totp, body.code, a.totp_step)) throw new UserError('Código incorreto. Use o código que aparece agora no app do celular.', 403);
    run("UPDATE admin SET totp = '', totp_step = 0");
    logAccess(ctx, 'Desligou a verificação em 2 etapas');
    return { ok: true };
  }],

  ['GET', /^\/api\/admin\/resumo$/, async () => ({ ...overview(), pagbank_access: await pagbankAccess(), email_access: await emailAccess({ fresh: true }), email_error: lastEmailError })],
  // Baixa o .zip com banco e fotos (a resposta sai daqui mesmo, não em JSON).
  ['GET', /^\/api\/admin\/backup$/, async (ctx) => {
    const { res } = ctx;
    const data = await backupZip();
    logAccess(ctx, 'Baixou a cópia de segurança');
    const day = new Date().toISOString().slice(0, 10);
    res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': data.length, 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="liquidaprime-backup-${day}.zip"` });
    res.end(data);
  }],

  // Arquivo de pedidos e respostas do sandbox do PagBank, para anexar no pedido de homologação.
  // Com ?ambiente=producao, as mesmas chamadas com o token real: evidência do erro para o suporte do PagBank.
  ['GET', /^\/api\/admin\/homologacao$/, async ({ res, url }) => {
    const prod = url.searchParams.get('ambiente') === 'producao';
    if (prod ? !productionLogReady : !homologReady) throw new UserError(`Falta colocar ${prod ? 'PAGBANK_TOKEN' : 'PAGBANK_SANDBOX_TOKEN'} nas variáveis da hospedagem.`, 400);
    rateLimit('homologacao', 10, 60 * 60_000);
    const data = Buffer.from(JSON.stringify(await homologationLog(prod ? 'producao' : 'sandbox'), null, 2));
    const day = new Date().toISOString().slice(0, 10);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': data.length, 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="${prod ? 'evidencia-producao' : 'homologacao'}-pagbank-${day}.json"` });
    res.end(data);
  }],

  ['GET', /^\/api\/admin\/produtos$/, () => ({
    categories: all('SELECT * FROM categories ORDER BY position, id'),
    products: all(`SELECT p.*, c.name AS category, (SELECT COALESCE(SUM(stock),0) FROM variants v WHERE v.product_id = p.id) AS stock,
      (SELECT COUNT(*) FROM variants v WHERE v.product_id = p.id AND v.price IS NOT NULL) AS sized
      FROM products p JOIN categories c ON c.id = p.category_id ORDER BY p.created DESC, p.id DESC`).map((p) => ({ ...hydrate(p), search: undefined })),
  })],
  ['GET', /^\/api\/admin\/produtos\/(\d+)$/, ({ params }) => {
    const p = productBy('id', Number(params[0]));
    if (!p) throw new UserError('Produto não encontrado.', 404);
    return { ...p, variants: variantsOf(p.id) };
  }],
  ['POST', /^\/api\/admin\/produtos$/, ({ body }) => ({ id: saveProduct(0, body) })],
  ['PUT', /^\/api\/admin\/produtos\/(\d+)$/, ({ params, body }) => ({ id: saveProduct(Number(params[0]), body) })],
  ['PATCH', /^\/api\/admin\/produtos\/(\d+)$/, ({ params, body }) => {
    const p = get('SELECT * FROM products WHERE id = ?', Number(params[0]));
    if (!p) throw new UserError('Produto não encontrado.', 404);
    if (('price' in body || 'old_price' in body) && get('SELECT 1 FROM variants WHERE product_id = ? AND price IS NOT NULL', p.id)) {
      throw new UserError('Este produto tem preço por tamanho. Abra o produto para mudar os preços.');
    }
    const price = 'price' in body ? priceOf(body.price) : p.price;
    const old = 'old_price' in body ? oldPriceOf(body.old_price) : p.old_price;
    if (old && old <= price) throw new UserError('O preço anterior precisa ser maior que o preço atual.');
    run('UPDATE products SET price = ?, old_price = ?, active = ? WHERE id = ?', price, old, 'active' in body ? (body.active ? 1 : 0) : p.active, p.id);
    return { ok: true };
  }],
  ['DELETE', /^\/api\/admin\/produtos\/exemplos$/, () => ({ n: Number(run('DELETE FROM products WHERE example = 1').changes) })],
  ['DELETE', /^\/api\/admin\/produtos\/(\d+)$/, ({ params }) => { run('DELETE FROM products WHERE id = ?', Number(params[0])); return { ok: true }; }],
  ['POST', /^\/api\/admin\/reajuste$/, ({ body }) => ({ n: bulkPrice(body) })],
  // Faixa de promoções: coloca sem mudar preço, ou encerra (sai da faixa e volta ao preço de antes).
  ['POST', /^\/api\/admin\/promocao$/, ({ body }) => {
    const ids = idsOf(body);
    if (!ids.length) throw new UserError('Selecione os produtos.');
    if (body.end) return { n: endPromos(ids) };
    const until = promoUntil(body.promo_until);
    return { n: tx(() => ids.filter((id) => startPromo(id, until, 0)).length) };
  }],
  ['POST', /^\/api\/admin\/fotos$/, async ({ buffer }) => {
    const ext = SIGNATURES.find(([, test]) => test(buffer))?.[0];
    if (!ext) throw new UserError('Envie uma foto JPG, PNG ou WebP.');
    const file = `${randomBytes(16).toString('hex')}.${ext}`;
    await writeFile(join(UPLOAD_DIR, file), buffer, { flag: 'wx' });
    return { url: `/fotos/${file}` };
  }],

  ['POST', /^\/api\/admin\/categorias$/, ({ body }) => {
    const name = str(body.name, 40);
    if (!name) throw new UserError('Dê um nome à categoria.');
    const pos = get('SELECT COALESCE(MAX(position), 0) + 1 AS n FROM categories').n;
    return { id: Number(run('INSERT INTO categories (slug, name, position) VALUES (?, ?, ?)', uniqueSlug('categories', name), name, pos).lastInsertRowid) };
  }],
  ['PUT', /^\/api\/admin\/categorias\/(\d+)$/, ({ params, body }) => {
    const name = str(body.name, 40);
    if (!name) throw new UserError('Dê um nome à categoria.');
    tx(() => {
      run('UPDATE categories SET name = ? WHERE id = ?', name, Number(params[0]));
      for (const p of all('SELECT * FROM products WHERE category_id = ?', Number(params[0]))) run('UPDATE products SET search = ? WHERE id = ?', searchText(p, name), p.id);
    });
    return { ok: true };
  }],
  ['DELETE', /^\/api\/admin\/categorias\/(\d+)$/, ({ params }) => {
    if (get('SELECT 1 FROM products WHERE category_id = ?', Number(params[0]))) throw new UserError('Esta categoria ainda tem produtos. Mude-os de categoria antes de apagar.', 409);
    run('DELETE FROM categories WHERE id = ?', Number(params[0]));
    return { ok: true };
  }],

  ['GET', /^\/api\/admin\/pedidos$/, ({ url }) => {
    const status = url.searchParams.get('status') ?? '';
    const q = `%${(url.searchParams.get('q') ?? '').trim().slice(0, 60).replace(/[!%_]/g, '!$&')}%`;
    return db.prepare(`SELECT * FROM orders WHERE qa = 0 AND (? = '' OR status = ?) AND (code LIKE ? ESCAPE '!' OR name LIKE ? ESCAPE '!' OR email LIKE ? ESCAPE '!') ORDER BY id DESC LIMIT 200`)
      .all(status, status, q, q, q).map(orderView);
  }],
  ['POST', /^\/api\/admin\/pedidos\/(\d+)\/(enviar|entregar|cancelar|conferir|aprovar|ok|reenviar)$/, async ({ params, body }) => {
    const o = orderOr404(params[0]);
    const need = (...st) => { if (!st.includes(o.status)) throw new UserError(`Este pedido está como "${STATUS[o.status]}". Atualize a página.`, 409); };
    switch (params[1]) {
      case 'enviar': need('pago', 'enviado'); run("UPDATE orders SET status = 'enviado', tracking = ? WHERE id = ?", str(body.tracking, 200), o.id); notifyOrder(o.id, 'enviado'); break;
      case 'entregar': need('enviado'); run("UPDATE orders SET status = 'entregue' WHERE id = ?", o.id); break;
      case 'cancelar': need('pendente'); cancelOrder(o.id); break;
      case 'aprovar': need('pendente', 'cancelado'); markPaid(o.id); break;
      case 'ok': run("UPDATE orders SET alert = '' WHERE id = ?", o.id); break;
      case 'reenviar': {
        need('pago', 'enviado', 'entregue');
        if (!emailReady) throw new UserError('O e-mail automático ainda não está ligado (falta a chave do Brevo).');
        const email = str(body.email, 120).toLowerCase() || o.email;
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError('Confira o e-mail: ele parece incompleto.');
        run("UPDATE orders SET email = ?, alert = '' WHERE id = ?", email, o.id);
        if (!await resendOrder(o.id)) throw new UserError('O e-mail não saiu. Confira o endereço e tente de novo, ou avise pelo WhatsApp.', 502);
        break;
      }
      case 'conferir':
        if (!paymentsReady) throw new UserError('O PagBank ainda não está conectado.');
        try { await syncOrder(o); } catch (e) { console.error('[conferir]', e.message); throw new UserError('O PagBank não respondeu. Tente de novo em instantes.', 502); }
        break;
    }
    return orderView(orderOr404(o.id));
  }],

  ['GET', /^\/api\/admin\/cupons$/, () => all('SELECT * FROM coupons ORDER BY active DESC, code')],
  ['POST', /^\/api\/admin\/cupons$/, ({ body }) => {
    const code = str(body.code, 30).toUpperCase();
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) throw new UserError('O código precisa ter de 3 a 30 letras ou números, sem espaço nem acento.');
    run('INSERT INTO coupons (code, percent, min_total, active) VALUES (?, ?, ?, ?) ON CONFLICT (code) DO UPDATE SET percent = excluded.percent, min_total = excluded.min_total, active = excluded.active',
      code, int(body.percent, 1, 90, 'Desconto'), int(body.min_total ?? 0, 0, 100_000_000, 'Compra mínima'), body.active === false ? 0 : 1);
    return { ok: true };
  }],
  ['DELETE', /^\/api\/admin\/cupons\/([A-Z0-9_-]+)$/, ({ params }) => { run('DELETE FROM coupons WHERE code = ?', params[0]); return { ok: true }; }],

  ['GET', /^\/api\/admin\/avaliacoes$/, () => all('SELECT r.*, p.name AS product FROM reviews r JOIN products p ON p.id = r.product_id ORDER BY r.approved, r.id DESC LIMIT 200')],
  ['PATCH', /^\/api\/admin\/avaliacoes\/(\d+)$/, ({ params, body }) => { run('UPDATE reviews SET approved = ? WHERE id = ?', body.approved ? 1 : 0, Number(params[0])); return { ok: true }; }],

  ['GET', /^\/api\/admin\/config$/, () => ({ ...settings(), payments_ready: paymentsReady, frete_ready: freteReady(), frete_token: freteToken,
    two_factor: Boolean(get('SELECT totp FROM admin')?.totp), two_factor_off: TWO_FA_OFF })],
  ['PUT', /^\/api\/admin\/config$/, ({ body }) => { saveSettings(cleanSettings(body)); return { ok: true }; }],
];
