import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { normalize, slugify } from './util.js';
import { CATEGORIES, PERFUMES } from './catalogo.js';
import { PERFUMES_ATLANTICO } from './catalogo-atlantico.js';

export const DATA_DIR = resolve(process.env.DATA_DIR || join(import.meta.dirname, '..', 'data'));
export const UPLOAD_DIR = join(DATA_DIR, 'fotos');
if (process.env.REQUIRE_VOLUME === '1' && !readFileSync('/proc/mounts', 'utf8').split('\n').some((l) => l.split(' ')[1] === DATA_DIR)) {
  console.error(`Nenhum disco permanente em ${DATA_DIR}. Sem ele, produtos e pedidos sumiriam a cada atualização. Crie o volume e publique de novo.`);
  process.exit(1);
}
mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(join(DATA_DIR, 'loja.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admin (id INTEGER PRIMARY KEY CHECK (id = 1), salt TEXT NOT NULL, hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL, brand TEXT NOT NULL DEFAULT '',
  category_id INTEGER NOT NULL REFERENCES categories(id), description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL CHECK (price > 0), old_price INTEGER, images TEXT NOT NULL DEFAULT '[]',
  active INTEGER NOT NULL DEFAULT 1, featured INTEGER NOT NULL DEFAULT 0, example INTEGER NOT NULL DEFAULT 0,
  search TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, sold INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS variants (
  id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  label TEXT NOT NULL, stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0), position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS variants_product ON variants(product_id);

CREATE TABLE IF NOT EXISTS coupons (
  code TEXT PRIMARY KEY, percent INTEGER NOT NULL CHECK (percent BETWEEN 1 AND 90),
  min_total INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, token TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL, method TEXT NOT NULL,
  name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, cpf TEXT NOT NULL, address TEXT NOT NULL,
  subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, shipping INTEGER NOT NULL, total INTEGER NOT NULL,
  shipping_days INTEGER NOT NULL, coupon TEXT,
  payment_id TEXT, payment_url TEXT, pix_code TEXT, pix_image TEXT,
  stock_held INTEGER NOT NULL DEFAULT 1, tracking TEXT NOT NULL DEFAULT '', alert TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL, expires INTEGER NOT NULL, paid_at INTEGER, checked INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status, expires);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER, variant_id INTEGER, name TEXT NOT NULL, label TEXT NOT NULL, image TEXT NOT NULL,
  price INTEGER NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0)
);
CREATE INDEX IF NOT EXISTS items_order ON order_items(order_id);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), text TEXT NOT NULL DEFAULT '',
  approved INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, UNIQUE (order_id, product_id)
);
CREATE TABLE IF NOT EXISTS admin_log (
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, ip TEXT NOT NULL, device TEXT NOT NULL, event TEXT NOT NULL, ok INTEGER NOT NULL
);
`);

// Colunas novas da perfumaria, acrescentadas sem perder os dados de quem já usa a loja.
function addColumn(table, column, type) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}
addColumn('products', 'gender', "TEXT NOT NULL DEFAULT ''"); // Masculino, Feminino ou Unissex
addColumn('products', 'family', "TEXT NOT NULL DEFAULT ''"); // famílias olfativas separadas por vírgula
addColumn('products', 'notes', "TEXT NOT NULL DEFAULT ''"); // pirâmide olfativa em JSON: { topo, coracao, fundo }
addColumn('variants', 'price', 'INTEGER'); // preço do tamanho; vazio = preço do produto
addColumn('variants', 'old_price', 'INTEGER');
addColumn('orders', 'emailed', "TEXT NOT NULL DEFAULT ''"); // avisos já mandados por e-mail, ex.: "pago;enviado;"
addColumn('admin', 'totp', "TEXT NOT NULL DEFAULT ''"); // chave da verificação em 2 etapas (app autenticador); vazio = desligada
addColumn('admin', 'totp_step', 'INTEGER NOT NULL DEFAULT 0'); // último código aceito, para não aceitar o mesmo duas vezes
addColumn('orders', 'shipping_service', "TEXT NOT NULL DEFAULT ''"); // PAC, SEDEX ou Mini Envios (frete pelo SuperFrete)
addColumn('orders', 'qa', 'INTEGER NOT NULL DEFAULT 0'); // 1 = pedido do robô de QA diário (escondido do painel)
// Faixa de promoções da página inicial, escolhida no painel (pedido do Ruben, 19/12).
addColumn('products', 'promo', 'INTEGER NOT NULL DEFAULT 0'); // 0 = fora da faixa; 1, 2, 3... = posição na faixa
addColumn('products', 'promo_until', 'INTEGER NOT NULL DEFAULT 0'); // quando a promoção acaba (ms); 0 = sem data
addColumn('products', 'promo_back', "TEXT NOT NULL DEFAULT ''"); // preços de antes da promoção (JSON), para voltar sozinho no fim

const cache = new Map();
export function prep(sql) {
  let s = cache.get(sql);
  if (!s) cache.set(sql, (s = db.prepare(sql)));
  return s;
}
export const all = (sql, ...p) => prep(sql).all(...p);
export const get = (sql, ...p) => prep(sql).get(...p);
export const run = (sql, ...p) => prep(sql).run(...p);

export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// ---------- Configurações ----------
export const DEFAULTS = {
  store_name: 'LiquidaPrime',
  announcement: '100% originais · Desde 2015 · Envio para todo o Brasil',
  promo_title: 'Promoções da semana', // título da faixa de promoções da página inicial
  about: 'Desde 2015 vendendo só perfumes originais: árabes, importados, de nicho e body splash. CNPJ ativo e envio para todo o Brasil.',
  whatsapp: '5511959460333',
  email: '', legal_name: '', cnpj: '', address: '',
  instagram: 'https://www.instagram.com/liquidaprime.outlet/',
  facebook: 'https://www.facebook.com/liquidaprimeoficial',
  tiktok: 'https://www.tiktok.com/@liquidaprimeoficial',
  youtube: 'https://youtube.com/c/LIQUIDAPRIME',
  x: 'https://x.com/LIQUIDAPRIME_',
  pix_discount: 10, installments_max: 12, installments_free: 1,
  free_shipping: 0, shipping_reviewed: false,
  last_backup: 0, // quando a última cópia de segurança foi baixada pelo painel
  origin_cep: '', handling_days: 1, shipping_extra: 500, // valor somado à cotação do SuperFrete (embalagem e custos) // frete pelo SuperFrete: CEP de onde sai a encomenda e dias para postar
  shipping: {
    sp: { price: 1990, days: 4 }, sudeste: { price: 2490, days: 6 }, sul: { price: 2690, days: 7 },
    centro: { price: 2990, days: 8 }, nordeste: { price: 3490, days: 10 }, norte: { price: 3990, days: 14 },
  },
};
let settingsCache;
export function settings() {
  if (!settingsCache) {
    settingsCache = { ...DEFAULTS };
    for (const r of all('SELECT key, value FROM settings')) settingsCache[r.key] = JSON.parse(r.value);
  }
  return settingsCache;
}
export function saveSettings(patch) {
  tx(() => {
    for (const [k, v] of Object.entries(patch)) {
      run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', k, JSON.stringify(v));
    }
  });
  settingsCache = null;
}

// ---------- Produtos ----------
const notesText = (n) => (typeof n === 'string' ? (n ? Object.values(JSON.parse(n)).flat().join(' ') : '') : n ? Object.values(n).flat().join(' ') : '');
// Texto usado pela busca: nome, marca, categoria, família e notas ("baunilha" acha os perfumes com baunilha).
export const searchText = (p, categoryName) => normalize([p.name, p.brand, categoryName, p.gender, p.family, notesText(p.notes), p.description].join(' '));

export function uniqueSlug(table, name, ignoreId = 0) {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; get(`SELECT 1 FROM ${table} WHERE slug = ? AND id <> ?`, slug, ignoreId); i++) slug = `${base}-${i}`;
  return slug;
}

const PRODUCT_COLS = `p.*, c.name AS category, c.slug AS category_slug,
  (SELECT COALESCE(SUM(stock), 0) FROM variants v WHERE v.product_id = p.id) AS stock,
  (SELECT MAX(COALESCE(v.price, p.price)) FROM variants v WHERE v.product_id = p.id) AS price_max,
  (SELECT GROUP_CONCAT(v.label, '|' ORDER BY v.position, v.id) FROM variants v WHERE v.product_id = p.id) AS sizes,
  (SELECT AVG(rating) FROM reviews r WHERE r.product_id = p.id AND r.approved = 1) AS rating,
  (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id AND r.approved = 1) AS rating_count`;
export const hydrate = (p) => p && {
  ...p,
  images: JSON.parse(p.images),
  families: p.family ? p.family.split(',').map((f) => f.trim()).filter(Boolean) : [],
  sizes: p.sizes ? p.sizes.split('|') : [],
  notes: p.notes ? JSON.parse(p.notes) : null,
  off: p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0,
};

const SORTS = {
  relevancia: 'stock = 0, p.featured DESC, p.sold DESC, p.created DESC, p.id',
  menor: 'stock = 0, p.price, p.id',
  maior: 'stock = 0, p.price DESC, p.id',
  desconto: 'stock = 0, CASE WHEN p.old_price > p.price THEN 1.0 * p.price / p.old_price ELSE 1 END, p.id',
  novos: 'stock = 0, p.created DESC, p.id DESC',
  vendidos: 'stock = 0, p.sold DESC, p.featured DESC, p.id',
  promo: 'stock = 0, p.promo, p.id',
};
// Busca tolerante a erro de digitação: palavra que não aparece em nenhum perfume é trocada pela
// palavra mais parecida do catálogo ("latafa" vira "lattafa", "armanni" vira "armani").
// Vale para palavras com 4 letras ou mais: 1 letra de diferença, ou 2 com 7 letras ou mais.
let vocab = null;
const vocabulary = () => {
  // Refeito quando o catálogo muda (produto novo, editado ou desativado) ou a cada minuto.
  const key = JSON.stringify(get('SELECT COUNT(*) AS n, TOTAL(LENGTH(search)) AS t, MAX(id) AS m FROM products WHERE active = 1'));
  if (vocab && vocab.key === key && Date.now() - vocab.at < 60_000) return vocab;
  const texts = all('SELECT search FROM products WHERE active = 1').map((r) => r.search);
  const freq = new Map();
  for (const w of texts.join(' ').split(/[^a-z0-9]+/)) if (w.length >= 3) freq.set(w, (freq.get(w) ?? 0) + 1);
  vocab = { key, at: Date.now(), texts, freq };
  return vocab;
};
// Distância entre palavras (letra a mais, a menos, trocada ou invertida), parando cedo acima do limite.
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      cur.push(d);
      best = Math.min(best, d);
    }
    if (best > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[b.length];
}
export function searchWords(q) {
  const words = normalize(q).split(/\s+/).filter(Boolean).slice(0, 6);
  if (!words.length) return words;
  const { texts, freq } = vocabulary();
  return words.map((w) => {
    const max = w.length >= 7 ? 2 : w.length >= 4 ? 1 : 0;
    if (!max || texts.some((t) => t.includes(w))) return w;
    let pick = w, bestD = max + 1, bestN = 0;
    for (const [t, n] of freq) {
      // Também compara com o começo da palavra, para quem ainda está digitando ("latafa" em "lattafa").
      const d = Math.min(distance(w, t, max), t.length > w.length ? distance(w, t.slice(0, w.length + 1), max) : max + 1);
      if (d <= max && (d < bestD || (d === bestD && n > bestN))) { pick = t; bestD = d; bestN = n; }
    }
    return pick;
  });
}

export function listProducts({ category, q, offer, promo, size, min, max, brand, family, gender, sort = 'relevancia', ids, exclude, limit = 24, offset = 0 } = {}) {
  const where = ['p.active = 1'];
  const params = [];
  if (category) { where.push('c.slug = ?'); params.push(category); }
  // Marca, família e tamanho aceitam mais de uma escolha (lista): vale o perfume que tiver qualquer uma delas.
  const many = (v) => [].concat(v ?? []).filter(Boolean).slice(0, 20);
  const marks = (n) => Array(n).fill('?').join(',');
  if (many(brand).length) { where.push(`p.brand IN (${marks(many(brand).length)})`); params.push(...many(brand)); }
  if (many(family).length) {
    where.push(`(${many(family).map(() => "(',' || REPLACE(p.family, ', ', ',') || ',') LIKE ?").join(' OR ')})`);
    params.push(...many(family).map((x) => `%,${x},%`));
  }
  // Unissex aparece tanto em masculinos quanto em femininos.
  if (gender) { where.push("p.gender IN (?, 'Unissex')"); params.push(gender); }
  for (const word of searchWords(q)) {
    where.push("p.search LIKE ? ESCAPE '!'");
    params.push(`%${word.replace(/[!%_]/g, '!$&')}%`);
  }
  if (offer) where.push('p.old_price > p.price');
  if (promo) where.push('p.promo > 0');
  if (many(size).length) {
    where.push(`EXISTS (SELECT 1 FROM variants v WHERE v.product_id = p.id AND v.label IN (${marks(many(size).length)}) AND v.stock > 0)`);
    params.push(...many(size));
  }
  if (min) { where.push('p.price >= ?'); params.push(min); }
  if (max) { where.push('p.price <= ?'); params.push(max); }
  if (exclude) { where.push('p.id <> ?'); params.push(exclude); }
  if (ids) {
    if (!ids.length) return { items: [], total: 0 };
    where.push(`p.id IN (${ids.map(() => '?').join(',')})`);
    params.push(...ids);
  }
  const from = `FROM products p JOIN categories c ON c.id = p.category_id WHERE ${where.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(*) AS n ${from}`).get(...params).n;
  const items = db.prepare(`SELECT ${PRODUCT_COLS} ${from} ORDER BY ${SORTS[sort] ?? SORTS.relevancia} LIMIT ? OFFSET ?`)
    .all(...params, limit, offset).map(hydrate);
  return { items, total };
}
export const productBy = (field, value) => {
  if (field !== 'slug' && field !== 'id') throw new Error('campo inválido');
  return hydrate(get(`SELECT ${PRODUCT_COLS} FROM products p JOIN categories c ON c.id = p.category_id WHERE p.${field} = ?`, value));
};
export const variantsOf = (id) => all('SELECT id, label, stock, price, old_price FROM variants WHERE product_id = ? ORDER BY position, id', id);
// Marcas e famílias com produto à venda, para os menus e filtros.
export const brands = () => all(`SELECT brand AS name, COUNT(*) AS n FROM products WHERE active = 1 AND brand <> '' GROUP BY brand ORDER BY brand COLLATE NOCASE`);
export function families() {
  const count = new Map();
  for (const r of all("SELECT family FROM products WHERE active = 1 AND family <> ''")) {
    for (const f of r.family.split(',').map((x) => x.trim()).filter(Boolean)) count.set(f, (count.get(f) ?? 0) + 1);
  }
  return [...count].map(([name, n]) => ({ name, n })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
export const categories = () => all(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.active = 1) AS n
  FROM categories c ORDER BY c.position, c.id`);

// ---------- Promoções da página inicial ----------
// Guarda os preços de antes (produto e tamanhos), para a promoção poder voltar ao normal sozinha.
export const pricesOf = (id) => {
  const p = get('SELECT price, old_price FROM products WHERE id = ?', id);
  return p && JSON.stringify({ price: p.price, old: p.old_price, variants: all('SELECT id, price, old_price AS old FROM variants WHERE product_id = ?', id) });
};
// Encerra promoções: saem da faixa e voltam aos preços de antes delas.
// Sem ids, encerra só as que passaram da data de fim.
export function endPromos(ids, now = Date.now()) {
  const due = ids
    ? ids.map((id) => get('SELECT id, promo_back FROM products WHERE id = ? AND promo > 0', id)).filter(Boolean)
    : all('SELECT id, promo_back FROM products WHERE promo > 0 AND promo_until > 0 AND promo_until <= ?', now);
  if (!due.length) return 0;
  tx(() => {
    for (const p of due) {
      const back = p.promo_back ? JSON.parse(p.promo_back) : null;
      if (back) {
        run('UPDATE products SET price = ?, old_price = ? WHERE id = ?', back.price, back.old, p.id);
        for (const v of back.variants ?? []) run('UPDATE variants SET price = ?, old_price = ? WHERE id = ? AND product_id = ?', v.price, v.old, v.id, p.id);
      }
      run("UPDATE products SET promo = 0, promo_until = 0, promo_back = '' WHERE id = ?", p.id);
    }
  });
  return due.length;
}

// ---------- Carga inicial ----------
// A loja virou perfumaria: na primeira vez, sai o que era de roupas e tênis e entra o catálogo de perfumes.
// Roda uma vez só (marca "catalogo_perfumaria" nas configurações) e não apaga produtos cadastrados pelo lojista.
if (!get("SELECT 1 FROM settings WHERE key = 'catalogo_perfumaria'")) {
  tx(() => {
    run('DELETE FROM products WHERE example = 1');
    for (const slug of ['roupas', 'tenis']) {
      const c = get('SELECT id FROM categories WHERE slug = ?', slug);
      if (!c) continue;
      run('UPDATE products SET active = 0 WHERE category_id = ?', c.id);
      if (!get('SELECT 1 FROM products WHERE category_id = ?', c.id)) run('DELETE FROM categories WHERE id = ?', c.id);
    }
    const old = get("SELECT id FROM categories WHERE slug = 'perfumes'");
    if (old && !get('SELECT 1 FROM products WHERE category_id = ?', old.id)) run('DELETE FROM categories WHERE id = ?', old.id);
    CATEGORIES.forEach(([slug, name], i) => {
      if (!get('SELECT 1 FROM categories WHERE slug = ?', slug)) run('INSERT INTO categories (slug, name, position) VALUES (?, ?, ?)', slug, name, i);
    });
    PERFUMES.forEach((p, n) => {
      const c = get('SELECT id, name FROM categories WHERE slug = ?', p.cat);
      const cheapest = p.variants.reduce((a, v) => (v.price < a.price ? v : a));
      const family = p.family.join(', ');
      const { lastInsertRowid: id } = run(
        `INSERT INTO products (slug, name, brand, gender, family, notes, category_id, description, price, old_price, images, featured, sold, search, created)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        uniqueSlug('products', `${p.name} ${p.brand}`), p.name, p.brand, p.gender, family, p.notes ? JSON.stringify(p.notes) : '',
        c.id, p.description, cheapest.price, cheapest.old, JSON.stringify([`/catalogo/${p.key}.webp`]), p.sold >= 85 ? 1 : 0, p.sold,
        searchText({ ...p, family }, c.name), Date.now() - n * 60_000);
      p.variants.forEach((v, i) => run('INSERT INTO variants (product_id, label, stock, price, old_price, position) VALUES (?, ?, ?, ?, ?, ?)',
        id, v.label, v.stock, v.price, v.old, i));
    });
    run("INSERT INTO settings (key, value) VALUES ('catalogo_perfumaria', 'true')");
  });
  settingsCache = null;
}
// 18/12/2026: perfumes da Atlântico acima de R$ 200 (custo + 30%), pedido do Ruben. Cada perfume entra uma vez só:
// a chave dele fica anotada em "catalogo_atlantico", então um apagado no painel não volta, e os que forem
// acrescentados depois em catalogo-atlantico.js entram no próximo início. Perfume que já existe (mesmo nome e marca) não duplica.
{
  const done = new Set(JSON.parse(get("SELECT value FROM settings WHERE key = 'catalogo_atlantico'")?.value || '[]'));
  const novos = PERFUMES_ATLANTICO.filter((p) => !done.has(p.key));
  if (novos.length) tx(() => {
    const has = new Set(all('SELECT name, brand FROM products').map((p) => normalize(`${p.brand} ${p.name}`)));
    novos.forEach((p, n) => {
      done.add(p.key);
      if (has.has(normalize(`${p.brand} ${p.name}`))) return;
      const c = get('SELECT id, name FROM categories WHERE slug = ?', p.cat);
      if (!c) return;
      const cheapest = p.variants.reduce((a, v) => (v.price < a.price ? v : a));
      const family = p.family.join(', ');
      const { lastInsertRowid: id } = run(
        `INSERT INTO products (slug, name, brand, gender, family, notes, category_id, description, price, old_price, images, featured, sold, search, created)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
        uniqueSlug('products', `${p.name} ${p.brand}`), p.name, p.brand, p.gender, family, p.notes ? JSON.stringify(p.notes) : '',
        c.id, p.description, cheapest.price, null, JSON.stringify([`/catalogo/${p.key}.webp`]),
        searchText({ ...p, family }, c.name), Date.now() - 86_400_000 - n * 60_000);
      p.variants.forEach((v, i) => run('INSERT INTO variants (product_id, label, stock, price, old_price, position) VALUES (?, ?, ?, ?, NULL, ?)',
        id, v.label, v.stock, v.price, i));
    });
    run("INSERT INTO settings (key, value) VALUES ('catalogo_atlantico', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      JSON.stringify([...done]));
  });
}
// 17/12/2026: a loja deixou de vender decants. Os que já existem saem da vitrine (ficam no painel, desativados,
// para não perder o histórico de pedidos) e a categoria some do menu. Roda uma vez só.
if (!get("SELECT 1 FROM settings WHERE key = 'sem_decants'")) {
  tx(() => {
    const c = get("SELECT id FROM categories WHERE slug = 'decants'");
    if (c) {
      run('UPDATE products SET active = 0, featured = 0 WHERE category_id = ?', c.id);
      if (!get('SELECT 1 FROM products WHERE category_id = ?', c.id)) run('DELETE FROM categories WHERE id = ?', c.id);
    }
    run("INSERT INTO settings (key, value) VALUES ('sem_decants', 'true')");
  });
  settingsCache = null;
}
