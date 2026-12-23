// Arquivo para o pedido de homologação do PagBank (liberar a conta em produção).
// Faz, no ambiente de testes (sandbox), um Pix e um Checkout de cartão iguais aos da loja,
// consulta os dois e devolve pedidos e respostas num JSON, sem o token.
// Em "producao" faz o mesmo com o token real, para mostrar ao PagBank o erro que a conta recebe
// (hoje 403 de liberação). Usa um cliente fictício; se a conta já estiver liberada, o Pix e o Checkout
// ficam só criados, sem pagamento, e vencem sozinhos em 30 minutos.
import { randomBytes } from 'node:crypto';
import { get, settings } from './db.js';
import { pixBody, checkoutBody, BASE_URL } from './payments.js';

const ENVS = {
  sandbox: { token: process.env.PAGBANK_SANDBOX_TOKEN || '', api: process.env.PAGBANK_SANDBOX_API_URL || 'https://sandbox.api.pagseguro.com' },
  producao: { token: process.env.PAGBANK_TOKEN || '', api: process.env.PAGBANK_API_URL || 'https://api.pagseguro.com' },
};
export const homologReady = Boolean(ENVS.sandbox.token);
export const productionLogReady = Boolean(ENVS.producao.token);

// Cliente fictício com CPF válido, só para o sandbox.
const testCustomer = { name: 'Cliente Teste Homologacao', email: 'cliente.teste@example.com', phone: '11988887777', cpf: '52998224725' };

async function call({ token: TOKEN, api: API }, method, path, body) {
  const headers = { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json', 'Content-Type': 'application/json' };
  const started = new Date().toISOString();
  let status = 0;
  let data, resHeaders = {}, finished;
  try {
    const res = await fetch(API + path, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
    status = res.status;
    finished = new Date().toISOString();
    for (const [k, v] of res.headers) if (k !== 'set-cookie') resHeaders[k] = v;
    const text = await res.text();
    try { data = JSON.parse(text); } catch { data = text; }
  } catch (e) { data = { erro_de_conexao: e.message }; }
  const hide = (v) => JSON.parse(JSON.stringify(v ?? null).replaceAll(TOKEN, '***'));
  return {
    request: { date: started, method, url: API + path, headers: { ...headers, Authorization: 'Bearer ***' }, ...(body && { body }) },
    response: { date: finished ?? new Date().toISOString(), status, headers: hide(resHeaders), body: hide(data) },
  };
}

export async function homologationLog(ambiente = 'sandbox') {
  const env = ENVS[ambiente];
  const s = settings();
  const p = get(`SELECT p.name, v.id AS variant_id, v.label, COALESCE(v.price, p.price) AS price
    FROM products p JOIN variants v ON v.product_id = p.id WHERE p.active = 1 ORDER BY p.id, v.position LIMIT 1`)
    ?? { name: 'Produto de teste', variant_id: 1, label: 'Único', price: 100 };
  const items = [{ variant_id: p.variant_id, name: p.name, label: p.label, qty: 1, price: p.price }];
  const order = (method) => ({
    ...testCustomer, method, code: `${ambiente === 'producao' ? 'EVID' : 'HOM'}-${randomBytes(3).toString('hex').toUpperCase()}`, token: randomBytes(16).toString('hex'),
    total: p.price, discount: 0, shipping: 0, expires: Date.now() + 30 * 60_000,
  });

  const calls = [];
  const pix = await call(env, 'POST', '/orders', pixBody(order('pix'), items, s));
  calls.push({ descricao: 'Pix: criar pedido com QR Code (API de Pedidos)', ...pix });
  if (pix.response.body?.id) calls.push({ descricao: 'Pix: consultar o pedido', ...await call(env, 'GET', `/orders/${pix.response.body.id}`) });
  const card = await call(env, 'POST', '/checkouts', checkoutBody(order('cartao'), items, s));
  calls.push({ descricao: 'Cartão de crédito: criar Checkout PagBank', ...card });
  if (card.response.body?.id) calls.push({ descricao: 'Cartão de crédito: consultar o Checkout', ...await call(env, 'GET', `/checkouts/${card.response.body.id}`) });

  return {
    loja: s.store_name, site: BASE_URL, ambiente, api: env.api, gerado_em: new Date().toISOString(),
    integracao: 'Desenvolvimento próprio: API de Pedidos (Pix com QR Code na loja), Checkout PagBank (cartão de crédito) e notificações em /webhooks/pagbank',
    chamadas: calls,
  };
}
