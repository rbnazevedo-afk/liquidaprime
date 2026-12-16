import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { normalize, slugify } from './util.js';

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
`);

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
  announcement: 'Outlet de produtos 100% originais, com envio para todo o Brasil',
  about: 'A LiquidaPrime é um outlet de produtos originais, especializado em moda esportiva e perfumes importados. Estamos no mercado desde 2015, com CNPJ ativo e envio para todo o Brasil.',
  whatsapp: '5511959460333',
  email: '', legal_name: '', cnpj: '', address: '',
  instagram: 'https://www.instagram.com/liquidaprime.outlet/',
  facebook: 'https://www.facebook.com/liquidaprimeoficial',
  tiktok: 'https://www.tiktok.com/@liquidaprimeoficial',
  youtube: 'https://youtube.com/c/LIQUIDAPRIME',
  x: 'https://x.com/LIQUIDAPRIME_',
  pix_discount: 0, installments_max: 12, installments_free: 1,
  free_shipping: 0, shipping_reviewed: false,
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
export const searchText = (p, categoryName) => normalize([p.name, p.brand, categoryName, p.description].join(' '));

export function uniqueSlug(table, name, ignoreId = 0) {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; get(`SELECT 1 FROM ${table} WHERE slug = ? AND id <> ?`, slug, ignoreId); i++) slug = `${base}-${i}`;
  return slug;
}

const PRODUCT_COLS = `p.*, c.name AS category, c.slug AS category_slug,
  (SELECT COALESCE(SUM(stock), 0) FROM variants v WHERE v.product_id = p.id) AS stock,
  (SELECT AVG(rating) FROM reviews r WHERE r.product_id = p.id AND r.approved = 1) AS rating,
  (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id AND r.approved = 1) AS rating_count`;
export const hydrate = (p) => p && {
  ...p,
  images: JSON.parse(p.images),
  off: p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0,
};

const SORTS = {
  relevancia: 'stock = 0, p.featured DESC, p.sold DESC, p.created DESC, p.id',
  menor: 'stock = 0, p.price, p.id',
  maior: 'stock = 0, p.price DESC, p.id',
  desconto: 'stock = 0, CASE WHEN p.old_price > p.price THEN 1.0 * p.price / p.old_price ELSE 1 END, p.id',
  novos: 'stock = 0, p.created DESC, p.id DESC',
};
export function listProducts({ category, q, offer, size, min, max, sort = 'relevancia', ids, exclude, limit = 24, offset = 0 } = {}) {
  const where = ['p.active = 1'];
  const params = [];
  if (category) { where.push('c.slug = ?'); params.push(category); }
  for (const word of normalize(q).split(/\s+/).filter(Boolean).slice(0, 6)) {
    where.push("p.search LIKE ? ESCAPE '!'");
    params.push(`%${word.replace(/[!%_]/g, '!$&')}%`);
  }
  if (offer) where.push('p.old_price > p.price');
  if (size) {
    where.push('EXISTS (SELECT 1 FROM variants v WHERE v.product_id = p.id AND v.label = ? AND v.stock > 0)');
    params.push(size);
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
export const variantsOf = (id) => all('SELECT id, label, stock FROM variants WHERE product_id = ? ORDER BY position, id', id);
export const categories = () => all(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.active = 1) AS n
  FROM categories c ORDER BY c.position, c.id`);

// ---------- Carga inicial ----------
// Produtos de exemplo para a loja não nascer vazia. Não são criados em produção e somem com um clique no painel.
if (!get('SELECT 1 FROM categories LIMIT 1')) {
  const M = ['P', 'M', 'G', 'GG'];
  const T = ['38', '39', '40', '41', '42', '43'];
  const seed = [
    ['roupas', 'Camiseta dry fit para treino', 5990, 9990, ['camiseta-16181d', 'camiseta-1f4e9c'], M, 1],
    ['roupas', 'Legging de compressão cintura alta', 8990, 14990, ['legging-5a2a6b', 'legging-16181d'], M, 1],
    ['roupas', 'Short de corrida com bolso', 6490, 8990, ['short-c8102e'], M, 0],
    ['roupas', 'Moletom canguru com capuz', 15990, 24990, ['moletom-5c6470', 'moletom-16181d'], M, 1],
    ['roupas', 'Camiseta de algodão básica', 4990, null, ['camiseta-e9e4d8'], M, 0],
    ['tenis', 'Tênis de corrida com amortecimento', 24990, 44990, ['tenis-c8102e', 'tenis-1f4e9c'], T, 1],
    ['tenis', 'Tênis casual branco', 19990, 29990, ['tenis-f4f4f2'], T, 1],
    ['tenis', 'Tênis de academia preto', 21990, 32990, ['tenis-2a2d33'], T, 0],
    ['tenis', 'Chinelo slide conforto', 7990, 11990, ['chinelo-16181d', 'chinelo-1f4e9c'], T, 0],
    ['perfumes', 'Perfume árabe amadeirado', 18990, 32990, ['perfume-a8681c'], ['100 ml'], 1],
    ['perfumes', 'Perfume importado floral', 22990, 34990, ['perfume-c96a83'], ['50 ml', '100 ml'], 1],
    ['perfumes', 'Perfume unissex cítrico', 16990, null, ['perfume-5f9a7c'], ['100 ml'], 0],
  ];
  tx(() => {
    [['roupas', 'Roupas'], ['tenis', 'Tênis'], ['perfumes', 'Perfumes']].forEach(([slug, name], i) =>
      run('INSERT INTO categories (slug, name, position) VALUES (?, ?, ?)', slug, name, i));
    if (process.env.NODE_ENV !== 'production') seed.forEach(([cat, name, price, old, imgs, labels, featured], n) => {
      const c = get('SELECT id, name FROM categories WHERE slug = ?', cat);
      const description = 'Produto de exemplo, criado só para mostrar como a loja funciona. Troque nome, fotos, preço e descrição no painel.';
      const { lastInsertRowid: id } = run(
        `INSERT INTO products (slug, name, category_id, description, price, old_price, images, featured, example, search, created)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        uniqueSlug('products', name), name, c.id, description, price, old,
        JSON.stringify(imgs.map((i) => `/exemplo/${i}.svg`)), featured,
        searchText({ name }, c.name), Date.now() - n * 60_000);
      labels.forEach((label, i) => run('INSERT INTO variants (product_id, label, stock, position) VALUES (?, ?, ?, ?)', id, label, (n + i * 3) % 7 + (labels.length === 1 ? 4 : 0), i));
    });
  });
}
