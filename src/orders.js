// Carrinho, pedidos, estoque e conciliação de pagamentos.
import { randomBytes, randomInt } from 'node:crypto';
import { all, get, run, tx, settings } from './db.js';
import { UserError, digits, validCPF, ufFromCep, regionOf } from './util.js';
import { startPayment, fetchPayment, paymentsFor, paymentsReady, PRODUCTION } from './payments.js';
import { freteOptions } from './frete.js';
import { notifyOrder } from './email.js';
import { checkEmail } from './email-valido.js';

export const STATUS = {
  pendente: 'Aguardando pagamento', pago: 'Pagamento aprovado', enviado: 'Enviado',
  entregue: 'Entregue', cancelado: 'Cancelado', reembolsado: 'Reembolsado',
};
const MAX_QTY = 10;
const PIX_MINUTES = 30;
const CARD_MINUTES = 60;
// Pedido do robô de QA diário (qa/qa-diario.mjs): vai até o QR do Pix sem pagar, some do painel
// e das vendas, e é cancelado em 2 minutos, devolvendo o estoque.
export const QA_EMAIL = 'qa@liquidaprime.com.br';
const QA_MINUTES = 2;

// Frete: SuperFrete quando configurado (a pessoa escolhe PAC, SEDEX ou Mini Envios);
// senão, a tabela fixa por região do painel. items: [{ label, qty }].
export async function shippingFor(cep, subtotal, items = [], service) {
  const c = digits(cep);
  const uf = ufFromCep(c);
  if (!uf) return null;
  const s = settings();
  const free = s.free_shipping > 0 && subtotal >= s.free_shipping;
  let options = await freteOptions(c, items.filter((i) => i.qty > 0), subtotal);
  if (options) {
    // Ruben: R$ 5,00 a mais em cada envio, para embalagem e outros custos (editável no painel).
    options = options.map((o) => ({ ...o, price: o.price + (Number(s.shipping_extra) || 0) }));
    const pick = options.find((o) => o.service === Number(service)) ?? options[0];
    return { uf, price: free ? 0 : pick.price, days: pick.days, free, service: pick.service, name: pick.name,
      options: options.map((o) => ({ ...o, price: free ? 0 : o.price })) };
  }
  const rule = s.shipping[regionOf(uf)];
  return { uf, price: free ? 0 : rule.price, days: rule.days, free };
}

// Única fonte dos valores: o navegador só envia quais itens e quantidades.
export async function quote(body) {
  const q = build(body);
  if (!body.cep) return q;
  return build(body, await shippingFor(body.cep, q.subtotal, q.lines.map((l) => ({ label: l.label, qty: l.qty })), body.ship));
}

function build({ items, coupon, method }, shipping = null) {
  const s = settings();
  const wanted = new Map();
  for (const it of Array.isArray(items) ? items.slice(0, 50) : []) {
    const id = Number(it?.v);
    const q = Math.floor(Number(it?.q));
    if (Number.isSafeInteger(id) && q > 0) wanted.set(id, Math.min(MAX_QTY, (wanted.get(id) ?? 0) + q));
  }
  const lines = [];
  for (const [id, qty] of wanted) {
    // Cada tamanho pode ter preço próprio (ex.: 30 ml e 100 ml); sem preço, vale o do produto.
    const r = get(`SELECT v.id AS variant_id, v.label, v.stock, p.id AS product_id, p.slug, p.name,
      COALESCE(v.price, p.price) AS price, CASE WHEN v.price IS NULL THEN p.old_price ELSE v.old_price END AS old_price, p.images, p.example
      FROM variants v JOIN products p ON p.id = v.product_id WHERE v.id = ? AND p.active = 1`, id);
    if (!r) continue;
    const { images, ...rest } = r;
    lines.push({ ...rest, image: JSON.parse(images)[0] ?? '', qty: Math.min(qty, r.stock), wanted: qty });
  }
  const subtotal = lines.reduce((n, l) => n + l.price * l.qty, 0);

  let couponInfo = null;
  const code = String(coupon ?? '').trim().toUpperCase().slice(0, 30);
  if (code) {
    const c = get('SELECT * FROM coupons WHERE code = ? AND active = 1', code);
    if (!c) couponInfo = { code, error: 'Cupom não encontrado ou encerrado.' };
    else if (subtotal < c.min_total) couponInfo = { code, error: `Este cupom vale para compras a partir de R$ ${(c.min_total / 100).toFixed(2).replace('.', ',')}.` };
    else couponInfo = { code, percent: c.percent, value: Math.round(subtotal * c.percent / 100) };
  }
  const couponValue = couponInfo?.value ?? 0;
  const pixValue = method === 'pix' ? Math.round((subtotal - couponValue) * s.pix_discount / 100) : 0;
  return {
    lines, subtotal, coupon: couponInfo, couponValue, pixValue, shipping,
    missing_for_free: s.free_shipping > subtotal ? s.free_shipping - subtotal : 0,
    total: subtotal - couponValue - pixValue + (shipping?.price ?? 0),
  };
}

const text = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

function validateCustomer(b) {
  const c = {
    name: text(b.name, 100), email: text(b.email, 120).toLowerCase(), phone: digits(b.phone), cpf: digits(b.cpf),
    cep: digits(b.cep), street: text(b.street, 120), number: text(b.number, 20),
    complement: text(b.complement, 80), district: text(b.district, 80), city: text(b.city, 80),
  };
  if (!/\S+ \S+/.test(c.name)) throw new UserError('Informe nome e sobrenome de quem vai receber.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) throw new UserError('Confira o e-mail: ele parece incompleto.');
  if (c.phone.length < 10 || c.phone.length > 11) throw new UserError('Informe o celular com DDD.');
  if (!validCPF(c.cpf)) throw new UserError('Confira o CPF: os números não batem.');
  if (!ufFromCep(c.cep)) throw new UserError('Confira o CEP: ele precisa ter 8 números.');
  for (const [k, label] of [['street', 'a rua'], ['number', 'o número'], ['district', 'o bairro'], ['city', 'a cidade']]) {
    if (!c[k]) throw new UserError(`Informe ${label} da entrega.`);
  }
  return c;
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => 'LP-' + Array.from({ length: 7 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

export async function createOrder(body) {
  const method = body.method;
  if (method !== 'pix' && method !== 'cartao') throw new UserError('Escolha Pix ou cartão.');
  const c = validateCustomer(body);
  const mail = await checkEmail(c.email);
  if (!mail.ok) throw new UserError(mail.error);

  // O frete é consultado antes (pode ir ao SuperFrete); o resto é recalculado dentro da transação.
  const shipping = (await quote({ items: body.items, cep: c.cep, coupon: body.coupon, method, ship: body.ship })).shipping;
  if (!shipping) throw new UserError('Confira o CEP: não conseguimos calcular o frete.');
  const qa = c.email === QA_EMAIL ? 1 : 0;
  const order = tx(() => {
    const q = build({ items: body.items, coupon: body.coupon, method }, shipping);
    if (!q.lines.length) throw new UserError('Seu carrinho está vazio.');
    const short = q.lines.find((l) => l.qty < l.wanted);
    if (short) throw new UserError(`O estoque de "${short.name}" (${short.label}) mudou. Volte ao carrinho para ajustar.`, 409);
    if (PRODUCTION && q.lines.some((l) => l.example)) throw new UserError('Este é um produto de exemplo e não está à venda.');
    if (q.coupon?.error) throw new UserError(q.coupon.error);
    // Evita cobrar um valor diferente do que estava na tela.
    if (Number.isFinite(body.expected_total) && body.expected_total !== q.total) {
      throw new UserError('Os valores mudaram desde que você abriu a página. Confira o novo total e confirme.', 409);
    }
    const now = Date.now();
    const address = { cep: c.cep, street: c.street, number: c.number, complement: c.complement, district: c.district, city: c.city, uf: q.shipping.uf };
    const { lastInsertRowid: id } = run(`INSERT INTO orders
      (code, token, status, method, name, email, phone, cpf, address, subtotal, discount, shipping, total, shipping_days, shipping_service, coupon, created, expires, qa)
      VALUES (?, ?, 'pendente', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newCode(), randomBytes(24).toString('base64url'), method, c.name, c.email, c.phone, c.cpf, JSON.stringify(address),
      q.subtotal, q.couponValue + q.pixValue, q.shipping.price, q.total, q.shipping.days, q.shipping.name ?? '', q.coupon?.code ?? null,
      now, now + (qa ? QA_MINUTES : method === 'pix' ? PIX_MINUTES : CARD_MINUTES) * 60_000, qa);
    for (const l of q.lines) {
      const r = run('UPDATE variants SET stock = stock - ? WHERE id = ? AND stock >= ?', l.qty, l.variant_id, l.qty);
      if (r.changes !== 1) throw new UserError(`"${l.name}" acabou de esgotar.`, 409);
      run('INSERT INTO order_items (order_id, product_id, variant_id, name, label, image, price, qty) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        id, l.product_id, l.variant_id, l.name, l.label, l.image, l.price, l.qty);
    }
    return get('SELECT * FROM orders WHERE id = ?', id);
  });

  try {
    const p = await startPayment(order, itemsOf(order.id), settings());
    run('UPDATE orders SET payment_id = ?, payment_url = ?, pix_code = ?, pix_image = ? WHERE id = ?',
      p.payment_id ?? null, p.payment_url ?? null, p.pix_code ?? null, p.pix_image ?? null, order.id);
  } catch (e) {
    cancelOrder(order.id);
    if (e instanceof UserError) throw e;
    console.error(`[pagamento] pedido ${order.code}:`, e.message);
    throw new UserError('Não conseguimos iniciar o pagamento agora. Nada foi cobrado. Chame a gente no WhatsApp que finalizamos sua compra por lá.', 502);
  }
  return order;
}

export const itemsOf = (orderId) => all('SELECT * FROM order_items WHERE order_id = ?', orderId);
export const orderByToken = (token) => get('SELECT * FROM orders WHERE token = ?', token);

function releaseStock(order) {
  if (!order.stock_held) return;
  for (const i of itemsOf(order.id)) run('UPDATE variants SET stock = stock + ? WHERE id = ?', i.qty, i.variant_id);
  run('UPDATE orders SET stock_held = 0 WHERE id = ?', order.id);
}

export function cancelOrder(id) {
  tx(() => {
    const o = get('SELECT * FROM orders WHERE id = ?', id);
    if (o?.status !== 'pendente') return;
    releaseStock(o);
    run("UPDATE orders SET status = 'cancelado' WHERE id = ?", id);
  });
}

export function markPaid(id, paymentId) {
  const changed = tx(() => {
    const o = get('SELECT * FROM orders WHERE id = ?', id);
    if (o.status !== 'pendente' && o.status !== 'cancelado') return false;
    let alert = '';
    if (!o.stock_held) {
      // Pagamento chegou depois do cancelamento: tenta reservar de novo e avisa a loja.
      const items = itemsOf(id);
      const ok = items.every((i) => (get('SELECT stock FROM variants WHERE id = ?', i.variant_id)?.stock ?? 0) >= i.qty);
      if (ok) for (const i of items) run('UPDATE variants SET stock = stock - ? WHERE id = ?', i.qty, i.variant_id);
      run('UPDATE orders SET stock_held = ? WHERE id = ?', ok ? 1 : 0, id);
      alert = ok ? 'Pago depois do prazo. O estoque foi reservado de novo.' : 'Pago depois do prazo e SEM estoque. Combine troca ou reembolso com o cliente.';
    }
    run("UPDATE orders SET status = 'pago', qa = 0, paid_at = ?, payment_id = COALESCE(?, payment_id), alert = ? WHERE id = ?", Date.now(), paymentId ?? null, alert, id);
    for (const i of itemsOf(id)) run('UPDATE products SET sold = sold + ? WHERE id = ?', i.qty, i.product_id);
    return true;
  });
  // E-mail de confirmação para o cliente (e cópia para a loja), sem segurar a resposta.
  if (changed) notifyOrder(id, 'pago');
}

// Aplica ao pedido o que o PagBank informou. Só aceita pagamento deste pedido, em reais e no valor certo.
function applyPayment(order, p) {
  if (!p.refs.includes(order.code)) return;
  if (p.status === 'paid') {
    if (p.currency !== 'BRL' || !(p.cents >= order.total)) {
      run('UPDATE orders SET alert = ? WHERE id = ?', `Pagamento ${p.id} com valor diferente do pedido. Confira no PagBank.`, order.id);
      return;
    }
    markPaid(order.id, p.id);
  } else if (p.status === 'refunded') {
    // Só vale se for o pagamento que quitou o pedido.
    if (order.payment_id === p.id && ['pago', 'enviado', 'entregue'].includes(order.status)) {
      run("UPDATE orders SET status = 'reembolsado', alert = ? WHERE id = ?", 'Valor devolvido. Ajuste o estoque se o produto voltou.', order.id);
    }
  }
}

export async function syncOrder(order) {
  if (!paymentsReady) return;
  run('UPDATE orders SET checked = ? WHERE id = ?', Date.now(), order.id);
  const payments = await paymentsFor(order);
  const best = payments.find((p) => p.status === 'paid') ?? payments[0];
  if (best) applyPayment(order, best);
  return payments;
}

export async function paymentNotice(pagbankOrderId) {
  const p = await fetchPayment(pagbankOrderId);
  for (const code of p.refs) {
    const order = get('SELECT * FROM orders WHERE code = ?', code);
    if (order) return applyPayment(order, p);
  }
}

// Cancela pedidos vencidos e devolve o estoque, depois de confirmar que ninguém pagou.
export async function expireOrders() {
  const grace = 10 * 60_000;
  // Pedidos do QA não esperam a folga: saem assim que vencem.
  for (const o of all("SELECT * FROM orders WHERE status = 'pendente' AND expires < (CASE WHEN qa = 1 THEN ? ELSE ? END) LIMIT 50", Date.now(), Date.now() - grace)) {
    try {
      const payments = await syncOrder(o);
      const inReview = payments?.some((p) => p.status === 'review');
      if (!inReview) cancelOrder(o.id);
    } catch (e) {
      console.error(`[expiração] pedido ${o.code}:`, e.message);
    }
  }
}
