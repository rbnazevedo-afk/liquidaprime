// Frete calculado pelo SuperFrete (PAC, SEDEX e Mini Envios dos Correios).
// Peso: cada ml do perfume conta como 1 grama (100 ml = 100 g), regra do Ruben.
// Sem SUPERFRETE_TOKEN ou sem CEP de origem, ou se o SuperFrete não responder,
// a loja usa a tabela fixa por região do painel, para nunca travar a compra.
import { settings } from './db.js';
import { digits } from './util.js';

const TOKEN = process.env.SUPERFRETE_TOKEN || '';
const API = (process.env.SUPERFRETE_API_URL
  || (process.env.SUPERFRETE_SANDBOX === '1' ? 'https://sandbox.superfrete.com' : 'https://api.superfrete.com')).replace(/\/+$/, '');
const SERVICES = '1,2,17'; // 1 = PAC, 2 = SEDEX, 17 = Mini Envios
const NAMES = { 1: 'PAC', 2: 'SEDEX', 17: 'Mini Envios' };
const DEFAULT_GRAMS = 100; // item sem "ml" no nome do tamanho
const CACHE_MS = 30 * 60_000;
const cache = new Map();

export const freteToken = Boolean(TOKEN);
export const freteReady = () => Boolean(TOKEN && digits(settings().origin_cep).length === 8);

// "100 ml" = 100 g; "2,5 ml" = 3 g (arredonda para cima).
export function gramsOf(label) {
  const m = String(label ?? '').match(/(\d+(?:[.,]\d+)?)\s*ml/i);
  return m ? Math.max(1, Math.ceil(Number(m[1].replace(',', '.')))) : DEFAULT_GRAMS;
}

// Itens pequenos (até 10 ml, como amostras) vão em envelope; frascos, em caixa.
function packageFor(items) {
  const grams = items.reduce((n, i) => n + gramsOf(i.label) * i.qty, 0);
  const small = items.every((i) => gramsOf(i.label) <= 10);
  const box = small ? { height: 4, width: 16, length: 24 } : { height: 12, width: 16, length: 24 };
  return { ...box, weight: Math.max(grams, 10) / 1000, grams };
}

async function ask(cep, pkg, value) {
  const s = settings();
  const res = await fetch(`${API}/api/v0/calculator`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', Accept: 'application/json',
      // O SuperFrete pede o nome da aplicação e um e-mail de contato.
      'User-Agent': s.email ? `LiquidaPrime (${s.email})` : 'LiquidaPrime',
    },
    body: JSON.stringify({
      from: { postal_code: digits(s.origin_cep) }, to: { postal_code: cep }, services: SERVICES,
      options: { own_hand: false, receipt: false, insurance_value: value / 100, use_insurance_value: value > 0 },
      package: { height: pkg.height, width: pkg.width, length: pkg.length, weight: pkg.weight },
    }),
    signal: AbortSignal.timeout(6_000),
  });
  if (!res.ok) throw new Error(`SuperFrete respondeu ${res.status}`);
  const list = await res.json();
  if (!Array.isArray(list)) throw new Error('resposta inesperada do SuperFrete');
  return list
    .filter((o) => !o.has_error && !o.error && Number(o.price) > 0 && NAMES[o.id])
    .map((o) => ({ service: o.id, name: NAMES[o.id], price: Math.round(Number(o.price) * 100), days: Number(o.delivery_time) || 0 }))
    .sort((a, b) => a.price - b.price);
}

// Opções de envio para o CEP, da mais barata para a mais cara. null = usar a tabela fixa.
// items: [{ label, qty }]; value: valor dos produtos em centavos (para o seguro).
export async function freteOptions(cep, items, value) {
  if (!freteReady() || !items.length) return null;
  const pkg = packageFor(items);
  const key = `${cep}|${pkg.grams}|${pkg.height}|${value}`;
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.options;
  try {
    const extra = Number(settings().handling_days) || 0;
    const options = (await ask(cep, pkg, value)).map((o) => ({ ...o, days: o.days + extra }));
    if (!options.length) return null;
    if (cache.size > 2000) cache.clear();
    cache.set(key, { options, until: Date.now() + CACHE_MS });
    return options;
  } catch (e) {
    console.error('[frete] SuperFrete:', e.message);
    return null;
  }
}
