// Integração com o PagBank (PagSeguro) por HTTP.
// Pix: pedido com QR Code exibido na própria loja.
// Cartão: Checkout PagBank. O cliente digita o cartão no site do PagBank, nunca aqui.
// Para o resto da loja, todo pagamento vira { id, refs, status, cents, currency }:
// status é 'paid', 'refunded', 'review' (em análise) ou 'other'.
import { createHash, timingSafeEqual } from 'node:crypto';
import { UserError, digits } from './util.js';

const TOKEN = process.env.PAGBANK_TOKEN || '';
const API = process.env.PAGBANK_API_URL
  || (process.env.PAGBANK_SANDBOX === '1' ? 'https://sandbox.api.pagseguro.com' : 'https://api.pagseguro.com');
export const PRODUCTION = process.env.NODE_ENV === 'production';
export const BASE_URL = (process.env.BASE_URL || '').replace(/\/+$/, '');
const PUBLIC = BASE_URL.startsWith('https://');
export const WEBHOOK_PATH = '/webhooks/pagbank';

export const paymentsReady = Boolean(TOKEN);
// Pagamento simulado só existe fora de produção e sem credencial configurada.
export const simulated = !TOKEN && !PRODUCTION;

async function pb(method, path, body, idempotencyKey) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(idempotencyKey && { 'x-idempotency-key': idempotencyKey }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const why = data.error_messages?.map((m) => m.description ?? m.code).join('; ') ?? data.message ?? 'sem detalhes';
    const err = new Error(`PagBank respondeu ${res.status} em ${path.split('?')[0]}: ${why}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// Horário de Brasília (sem horário de verão desde 2019), no formato que o PagBank usa nos exemplos.
const isoDate = (ms) => new Date(ms - 3 * 3_600_000).toISOString().replace(/\.\d{3}Z$/, '-03:00');
const link = (links, rel) => (links ?? []).find((l) => l.rel === rel)?.href;

// A API de Pedidos (Pix) e a de Checkout (cartão) pedem o telefone em formatos diferentes:
// Pedidos usa a lista "phones" com country "55"; Checkout usa um só "phone" com "+55" e celular de 9 dígitos começando com 9.
function customerOf(order, checkout = false) {
  const phone = digits(order.phone).replace(/^55(?=\d{10,11}$)/, '');
  const area = phone.slice(0, 2), number = phone.slice(2);
  const base = { name: order.name, email: order.email, tax_id: digits(order.cpf) };
  if (checkout) return { ...base, ...(/^9\d{8}$/.test(number) && { phone: { country: '+55', area, number } }) };
  return { ...base, ...(phone.length >= 10 && { phones: [{ country: '55', area, number, type: 'MOBILE' }] }) };
}

// Cada item leva o número do pedido da loja, para achar o pedido mesmo que o PagBank troque a referência.
function itemsFor(order, items) {
  const line = (id, name, quantity, cents) => ({ reference_id: `${order.code}:${id}`, name: name.slice(0, 100), quantity, unit_amount: cents });
  // Com desconto, uma linha única garante que a cobrança bate com o total do pedido.
  const lines = order.discount > 0
    ? [line('pedido', `Pedido ${order.code}`, 1, order.total)]
    : items.map((i) => line(i.variant_id, `${i.name} (${i.label})`, i.qty, i.price));
  if (!order.discount && order.shipping > 0) lines.push(line('frete', 'Frete', 1, order.shipping));
  return lines;
}

// A imagem do QR Code vem como endereço; a loja guarda uma cópia para mostrar sem depender de site de fora.
// O token só vai junto se o endereço for do próprio PagBank.
const pagbankHost = (url) => {
  try {
    const h = new URL(url).hostname;
    return h === new URL(API).hostname || /(^|\.)(pagseguro\.com|pagbank\.com\.br)$/.test(h);
  } catch { return false; }
};
async function qrImage(url) {
  if (!url || !/^https?:/.test(url)) return '';
  try {
    const res = await fetch(url, { headers: pagbankHost(url) ? { Authorization: `Bearer ${TOKEN}` } : {}, signal: AbortSignal.timeout(5_000) });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !type.startsWith('image/png')) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length < 200_000 ? buf.toString('base64') : '';
  } catch { return ''; }
}

// Corpo da cobrança Pix (POST /orders) e do Checkout do cartão (POST /checkouts).
// Usados na venda e no arquivo de homologação, para o PagBank ver exatamente o que a loja envia.
const notifyUrl = () => (PUBLIC ? `${BASE_URL}${WEBHOOK_PATH}` : null);
export function pixBody(order, items, settings) {
  const notify = notifyUrl();
  return {
    reference_id: order.code,
    customer: customerOf(order),
    items: itemsFor(order, items),
    charges: [{
      reference_id: order.code,
      description: `Pedido ${order.code} - ${settings.store_name}`.slice(0, 64),
      amount: { value: order.total, currency: 'BRL' },
      payment_method: { type: 'PIX', pix: { expiration_date: isoDate(order.expires) } },
    }],
    ...(notify && { notification_urls: [notify] }),
  };
}
export function checkoutBody(order, items, settings) {
  const notify = notifyUrl();
  const back = `${BASE_URL}/pedido/${order.token}`;
  const cardConfig = [{ option: 'INSTALLMENTS_LIMIT', value: String(settings.installments_max) }];
  if (settings.installments_free > 1) cardConfig.push({ option: 'INTEREST_FREE_INSTALLMENTS', value: String(Math.min(settings.installments_free, settings.installments_max)) });
  return {
    reference_id: order.code,
    expiration_date: isoDate(order.expires),
    customer: customerOf(order, true),
    items: itemsFor(order, items),
    payment_methods: [{ type: 'CREDIT_CARD' }],
    payment_methods_configs: [{ type: 'CREDIT_CARD', config_options: cardConfig }],
    soft_descriptor: settings.store_name.normalize('NFD').replace(/[^A-Za-z0-9 ]/g, '').slice(0, 17),
    ...(PUBLIC && { redirect_url: back, return_url: back }),
    ...(notify && { payment_notification_urls: [notify] }),
  };
}

export async function startPayment(order, items, settings) {
  if (simulated) return {};
  if (!paymentsReady) throw new UserError('O pagamento on-line ainda não foi ativado. Fale com a loja pelo WhatsApp.', 503);

  if (order.method === 'pix') {
    const o = await pb('POST', '/orders', pixBody(order, items, settings), order.token);
    const charge = o.charges?.[0];
    const qr = charge?.qr_code ?? o.qr_codes?.[0];
    if (!o.id || !qr?.text) throw new Error('PagBank não devolveu o código Pix');
    const png = link(charge?.links, 'QRCODE.PNG') ?? link(qr.links, 'QRCODE.PNG');
    return { payment_id: o.id, pix_code: qr.text, pix_image: await qrImage(png) };
  }

  const c = await pb('POST', '/checkouts', checkoutBody(order, items, settings), order.token);
  const url = link(c.links, 'PAY');
  if (!c.id || !url) throw new Error('PagBank não devolveu o endereço de pagamento');
  return { payment_id: c.id, payment_url: url };
}

// A conta já foi liberada em produção? Tenta criar um pedido VAZIO, que o PagBank recusa por falta de dados:
// não cria nada nem cobra. Conta sem liberação recebe 403 "allowlist/whitelist access required";
// liberada, recebe erro de dados (400). (Consultar um pedido inexistente não serve: responde 404 mesmo bloqueada.)
let accessCache = { at: 0, value: null };
export async function pagbankAccess() {
  if (!TOKEN) return 'sem_token';
  if (Date.now() - accessCache.at < 10 * 60_000 && accessCache.value) return accessCache.value;
  let value;
  try { await pb('POST', '/orders', {}); value = 'liberado'; } catch (e) {
    value = e.status === 403 && /allow ?list|white ?list/i.test(e.message) ? 'bloqueado'
      : e.status === 401 ? 'token_invalido'
      : e.status >= 400 && e.status < 500 ? 'liberado'
      : 'sem_resposta';
  }
  accessCache = { at: Date.now(), value };
  return value;
}

// Resume um pedido do PagBank no formato que a loja entende.
function normalize(o) {
  const charges = o.charges ?? [];
  const c = charges.find((x) => x.status === 'PAID') ?? charges.find((x) => ['IN_ANALYSIS', 'AUTHORIZED'].includes(x.status)) ?? charges[0];
  const paid = Number(c?.amount?.summary?.paid ?? c?.amount?.value ?? 0);
  const refunded = Number(c?.amount?.summary?.refunded ?? 0);
  const status = !c ? 'other'
    : refunded > 0 && refunded >= paid ? 'refunded'
    : c.status === 'PAID' ? 'paid'
    : ['IN_ANALYSIS', 'AUTHORIZED'].includes(c.status) ? 'review'
    : 'other';
  const refs = [o.reference_id, c?.reference_id, ...(o.items ?? []).map((i) => String(i.reference_id ?? '').split(':')[0])].filter(Boolean);
  return { id: String(o.id), refs: [...new Set(refs)], status, cents: Math.round(paid), currency: c?.amount?.currency ?? 'BRL' };
}

const validId = (id, prefix) => new RegExp(`^${prefix}_[A-Za-z0-9-]{1,80}$`).test(id);

export async function fetchPayment(id) {
  if (!validId(id, 'ORDE')) throw Object.assign(new Error('número de pedido do PagBank inválido'), { status: 404 });
  return normalize(await pb('GET', `/orders/${id}`));
}

// Procura os ids de pedido (ORDE_...) em qualquer parte da resposta do checkout.
function orderIds(value, found = new Set()) {
  if (typeof value === 'string') { if (validId(value, 'ORDE')) found.add(value); }
  else if (value && typeof value === 'object') for (const v of Object.values(value)) orderIds(v, found);
  return found;
}

// Pagamentos ligados a um pedido da loja: o pedido Pix direto, ou os pedidos gerados pelo checkout do cartão.
export async function paymentsFor(order) {
  const id = order.payment_id ?? '';
  if (validId(id, 'ORDE')) return [await fetchPayment(id)];
  if (!validId(id, 'CHEC')) return [];
  const ids = [...orderIds(await pb('GET', `/checkouts/${id}`))].slice(0, 10);
  return Promise.all(ids.map(fetchPayment));
}

// O PagBank assina o aviso com SHA-256 de "token-corpo", no cabeçalho x-authenticity-token.
// Mesmo com assinatura certa, o status sempre é consultado direto no PagBank.
export function validSignature(req, rawBody) {
  const sent = String(req.headers['x-authenticity-token'] ?? '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sent)) return false;
  const expected = createHash('sha256').update(`${TOKEN}-`).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(sent, 'hex'));
}

// Número do pedido do PagBank citado no aviso (só pedidos; avisos do checkout em si são ignorados).
export const noticeOrderId = (body) => (validId(String(body?.id ?? ''), 'ORDE') ? body.id : null);
