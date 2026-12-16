// Integração com o Mercado Pago por HTTP.
// Pix: cobrança direta, com QR Code exibido na loja.
// Cartão: Checkout Pro. O cliente digita o cartão no site do Mercado Pago, nunca aqui.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { UserError, digits } from './util.js';

const API = process.env.MP_API_URL || 'https://api.mercadopago.com';
const TOKEN = process.env.MP_ACCESS_TOKEN || '';
export const PRODUCTION = process.env.NODE_ENV === 'production';
export const BASE_URL = (process.env.BASE_URL || '').replace(/\/+$/, '');
const PUBLIC = BASE_URL.startsWith('https://');

export const paymentsReady = Boolean(TOKEN);
// Pagamento simulado só existe fora de produção e sem credencial configurada.
export const simulated = !TOKEN && !PRODUCTION;

async function mp(method, path, body, idempotencyKey) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      ...(idempotencyKey && { 'X-Idempotency-Key': idempotencyKey }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`Mercado Pago respondeu ${res.status} em ${path.split('?')[0]}: ${data.message ?? 'sem detalhes'}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const reais = (cents) => Math.round(cents) / 100;
const isoDate = (ms) => new Date(ms).toISOString().replace('Z', '+00:00');

export async function startPayment(order, items, settings) {
  if (simulated) return {};
  if (!paymentsReady) throw new UserError('O pagamento on-line ainda não foi ativado. Fale com a loja pelo WhatsApp.', 503);

  const [first, ...rest] = order.name.split(' ');
  const payer = {
    email: order.email, first_name: first, last_name: rest.join(' ') || first,
    identification: { type: 'CPF', number: digits(order.cpf) },
  };
  const notification = PUBLIC ? { notification_url: `${BASE_URL}/webhooks/mercadopago` } : {};

  if (order.method === 'pix') {
    const p = await mp('POST', '/v1/payments', {
      transaction_amount: reais(order.total),
      description: `Pedido ${order.code} - ${settings.store_name}`,
      payment_method_id: 'pix',
      external_reference: order.code,
      date_of_expiration: isoDate(order.expires),
      payer, ...notification,
    }, order.token);
    const t = p.point_of_interaction?.transaction_data;
    if (!t?.qr_code) throw new Error('Mercado Pago não devolveu o código Pix');
    return { payment_id: String(p.id), pix_code: t.qr_code, pix_image: t.qr_code_base64 ?? '' };
  }

  // Com desconto, uma linha única garante que a cobrança bate com o total do pedido.
  const line = (id, title, quantity, cents) => ({ id: String(id), title, quantity, unit_price: reais(cents), currency_id: 'BRL' });
  const lines = order.discount > 0
    ? [line(order.code, `Pedido ${order.code}`, 1, order.total)]
    : items.map((i) => line(i.variant_id, `${i.name} (${i.label})`, i.qty, i.price));
  if (!order.discount && order.shipping > 0) lines.push(line('frete', 'Frete', 1, order.shipping));

  const back = `${BASE_URL}/pedido/${order.token}`;
  const pref = await mp('POST', '/checkout/preferences', {
    items: lines,
    payer: { name: payer.first_name, surname: payer.last_name, email: order.email, identification: payer.identification },
    external_reference: order.code,
    payment_methods: {
      excluded_payment_types: [{ id: 'ticket' }, { id: 'bank_transfer' }],
      installments: settings.installments_max,
    },
    expires: true,
    expiration_date_to: isoDate(order.expires),
    ...(PUBLIC && { back_urls: { success: back, pending: back, failure: back }, auto_return: 'approved' }),
    ...notification,
  }, order.token);
  if (!pref.init_point) throw new Error('Mercado Pago não devolveu o endereço de pagamento');
  return { payment_url: pref.init_point };
}

export const fetchPayment = (id) => mp('GET', `/v1/payments/${encodeURIComponent(id)}`);

export async function findPayments(code) {
  const q = new URLSearchParams({
    sort: 'date_created', criteria: 'desc', external_reference: code,
    range: 'date_created', begin_date: 'NOW-30DAYS', end_date: 'NOW',
  });
  const data = await mp('GET', `/v1/payments/search?${q}`);
  return (Array.isArray(data) ? data[0] : data)?.results ?? [];
}

// Confere a assinatura do aviso. Sem segredo configurado, o aviso ainda é seguro:
// ele só informa um número, e o status sempre é consultado direto no Mercado Pago.
// Avisos com mais de um dia são recusados, para que um aviso copiado não sirva depois.
const MAX_AGE_MS = 86_400_000;
export function validSignature(req, dataId) {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) return true;
  const parts = Object.fromEntries(String(req.headers['x-signature'] ?? '').split(',').map((p) => p.trim().split('=')));
  if (!/^\d{1,16}$/.test(parts.ts ?? '') || !/^[0-9a-f]{64}$/.test(parts.v1 ?? '')) return false;
  const sent = Number(parts.ts) < 1e12 ? Number(parts.ts) * 1000 : Number(parts.ts); // segundos ou milissegundos
  if (Math.abs(Date.now() - sent) > MAX_AGE_MS) return false;
  const manifest = `id:${String(dataId).toLowerCase()};request-id:${req.headers['x-request-id'] ?? ''};ts:${parts.ts};`;
  const expected = createHmac('sha256', secret).update(manifest).digest();
  return timingSafeEqual(expected, Buffer.from(parts.v1, 'hex'));
}
