// Utilidades compartilhadas: HTML seguro, dinheiro, validações e limites de uso.

class Raw {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

export const raw = (s) => new Raw(String(s));

// html`...` escapa todo valor interpolado, exceto trechos já produzidos por html`` ou raw().
export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => {
    const parts = Array.isArray(v) ? v : [v];
    for (const p of parts) {
      if (p instanceof Raw) out += p.s;
      else if (p !== false && p !== null && p !== undefined) out += esc(p);
    }
    out += strings[i + 1];
  });
  return new Raw(out);
}

// JSON dentro de <script>: "<" escapado para não fechar a tag.
export const jsonScript = (type, data, id = '') =>
  raw(`<script type="${type}"${id ? ` id="${id}"` : ''}>${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`);

export const brl = (cents) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');

export const normalize = (s) =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export const slugify = (s) =>
  normalize(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'item';

export const digits = (s) => String(s ?? '').replace(/\D/g, '');

export class UserError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export function validCPF(value) {
  const c = digits(value);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  for (const len of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(c[i]) * (len + 1 - i);
    if (((sum * 10) % 11) % 10 !== Number(c[len])) return false;
  }
  return true;
}

// O estado sai do próprio CEP, para o frete não depender do que o navegador informa.
const CEP_RANGES = [
  [10, 199, 'SP'], [200, 289, 'RJ'], [290, 299, 'ES'], [300, 399, 'MG'], [400, 489, 'BA'],
  [490, 499, 'SE'], [500, 569, 'PE'], [570, 579, 'AL'], [580, 589, 'PB'], [590, 599, 'RN'],
  [600, 639, 'CE'], [640, 649, 'PI'], [650, 659, 'MA'], [660, 688, 'PA'], [689, 689, 'AP'],
  [690, 692, 'AM'], [693, 693, 'RR'], [694, 698, 'AM'], [699, 699, 'AC'], [700, 727, 'DF'],
  [728, 729, 'GO'], [730, 736, 'DF'], [737, 767, 'GO'], [768, 769, 'RO'], [770, 779, 'TO'],
  [780, 788, 'MT'], [790, 799, 'MS'], [800, 879, 'PR'], [880, 899, 'SC'], [900, 999, 'RS'],
];
export function ufFromCep(cep) {
  const c = digits(cep);
  if (c.length !== 8) return null;
  const p = Number(c.slice(0, 3));
  return CEP_RANGES.find(([a, b]) => p >= a && p <= b)?.[2] ?? null;
}

const REGION_OF = {
  SP: 'sp',
  RJ: 'sudeste', MG: 'sudeste', ES: 'sudeste',
  PR: 'sul', SC: 'sul', RS: 'sul',
  DF: 'centro', GO: 'centro', MT: 'centro', MS: 'centro',
  BA: 'nordeste', SE: 'nordeste', AL: 'nordeste', PE: 'nordeste', PB: 'nordeste',
  RN: 'nordeste', CE: 'nordeste', PI: 'nordeste', MA: 'nordeste',
  PA: 'norte', AP: 'norte', AM: 'norte', RR: 'norte', AC: 'norte', RO: 'norte', TO: 'norte',
};
export const regionOf = (uf) => REGION_OF[uf] ?? null;

// Limite simples por chave (IP + ação), em memória.
const hits = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || entry.until < now) {
    hits.set(key, { n: 1, until: now + windowMs });
    return;
  }
  if (++entry.n > max) throw new UserError('Muitas tentativas. Espere alguns minutos e tente de novo.', 429);
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (v.until < now) hits.delete(k);
}, 60_000).unref();
