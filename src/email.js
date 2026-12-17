// E-mails automáticos para o cliente, enviados pelo Brevo (plano grátis: 300 e-mails por dia).
// Sem BREVO_API_KEY, nada é enviado: a loja só anota no terminal o que mandaria.
// Cada aviso sai uma vez só por pedido (coluna orders.emailed).
import { get, run, settings } from './db.js';
import { html, brl, raw } from './util.js';
import { BASE_URL } from './payments.js';

const KEY = process.env.BREVO_API_KEY || '';
const API = process.env.BREVO_API_URL || 'https://api.brevo.com/v3';
const FROM = process.env.EMAIL_FROM || 'pedidos@liquidaprime.com.br';
export const emailReady = Boolean(KEY);

export async function sendEmail({ to, name, subject, htmlBody, text, replyTo }) {
  if (!KEY) {
    console.log(`[e-mail] (desligado, falta BREVO_API_KEY) para ${to}: ${subject}`);
    return false;
  }
  const res = await fetch(`${API}/smtp/email`, {
    method: 'POST',
    headers: { 'api-key': KEY, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: { name: settings().store_name, email: FROM },
      to: [{ email: to, ...(name && { name }) }],
      ...(replyTo && { replyTo: { email: replyTo } }),
      subject, htmlContent: String(htmlBody), textContent: text,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Brevo respondeu ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return true;
}

const waLink = (msg) => `https://wa.me/${settings().whatsapp}?text=${encodeURIComponent(msg)}`;
const orderUrl = (o) => `${BASE_URL || `http://localhost:${process.env.PORT || 3000}`}/pedido/${o.token}`;

function layout(o, title, intro, extra = '') {
  const s = settings();
  const items = JSON.parse(o.items_json ?? '[]');
  const a = JSON.parse(o.address);
  const td = 'padding:8px 0;border-bottom:1px solid #eee';
  return html`<!DOCTYPE html><html lang="pt-BR"><body style="margin:0;background:#f6f4f0;font-family:Arial,Helvetica,sans-serif;color:#222">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<p style="font-size:22px;font-weight:bold;letter-spacing:1px;margin:0 0 16px">${s.store_name}</p>
<div style="background:#fff;border-radius:8px;padding:24px">
<h1 style="font-size:20px;margin:0 0 8px">${title}</h1>
<p style="margin:0 0 16px">Olá, ${o.name.split(' ')[0]}! ${intro}</p>
<p style="margin:0 0 16px">Pedido <b>${o.code}</b></p>
${raw(extra)}
<table style="width:100%;border-collapse:collapse;font-size:14px">${items.map((i) => html`<tr><td style="${td}">${i.name}<br><span style="color:#777">${i.label}, ${i.qty} ${i.qty === 1 ? 'unidade' : 'unidades'}</span></td><td style="${td};text-align:right;white-space:nowrap">${brl(i.price * i.qty)}</td></tr>`)}
<tr><td style="padding:6px 0">Produtos</td><td style="text-align:right">${brl(o.subtotal)}</td></tr>
${o.discount > 0 && html`<tr><td style="padding:6px 0">Desconto</td><td style="text-align:right">-${brl(o.discount)}</td></tr>`}
<tr><td style="padding:6px 0">Frete${o.shipping_service && ` (${o.shipping_service})`}</td><td style="text-align:right">${o.shipping ? brl(o.shipping) : 'Grátis'}</td></tr>
<tr><td style="padding:6px 0;font-weight:bold">Total</td><td style="text-align:right;font-weight:bold">${brl(o.total)}</td></tr></table>
<p style="font-size:14px;margin:16px 0"><b>Entrega</b><br>${o.name}<br>${a.street}, ${a.number}${a.complement && `, ${a.complement}`}<br>${a.district}, ${a.city}, ${a.uf}<br>CEP ${a.cep.replace(/(\d{5})/, '$1-')}</p>
<p style="margin:24px 0 8px"><a href="${orderUrl(o)}" style="display:inline-block;background:#222;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px">Acompanhar pedido</a></p>
${s.whatsapp && html`<p style="margin:8px 0"><a href="${waLink(`Olá! Tenho uma dúvida sobre o pedido ${o.code}.`)}" style="display:inline-block;background:#25d366;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px">Falar no WhatsApp</a></p>`}
</div>
<p style="font-size:12px;color:#777;margin:16px 0 0">Você recebeu este e-mail porque fez um pedido em ${s.store_name}. Se não foi você, responda este e-mail${s.whatsapp ? ' ou fale com a gente no WhatsApp' : ''}.</p>
</div></body></html>`;
}

const plain = (o, lines) => [
  `Olá, ${o.name.split(' ')[0]}!`, ...lines, '', `Pedido ${o.code}, total ${brl(o.total)}.`,
  `Acompanhe: ${orderUrl(o)}`, settings().whatsapp ? `WhatsApp: ${waLink(`Olá! Tenho uma dúvida sobre o pedido ${o.code}.`)}` : '',
].filter((l) => l !== undefined).join('\n');

const MESSAGES = {
  pago: (o) => ({
    subject: `Pedido ${o.code} confirmado`,
    htmlBody: layout(o, 'Pagamento aprovado!', `Recebemos o pagamento do seu pedido. Agora vamos separar e enviar em até ${o.shipping_days} dias úteis.`),
    text: plain(o, ['Recebemos o pagamento do seu pedido.', `Agora vamos separar e enviar em até ${o.shipping_days} dias úteis.`]),
  }),
  enviado: (o) => ({
    subject: `Pedido ${o.code} enviado`,
    htmlBody: layout(o, 'Seu pedido está a caminho!', 'Seu pedido foi postado.',
      o.tracking ? String(html`<p style="margin:0 0 16px">Código de rastreio: <b>${o.tracking}</b><br><a href="https://rastreamento.correios.com.br/app/index.php">Rastrear nos Correios</a></p>`) : ''),
    text: plain(o, ['Seu pedido foi postado.', o.tracking ? `Código de rastreio: ${o.tracking}` : '']),
  }),
};

// Manda o aviso de um momento do pedido ('pago' ou 'enviado'), uma vez só. Nunca derruba a loja.
export async function notifyOrder(orderId, kind) {
  try {
    const claimed = run(`UPDATE orders SET emailed = emailed || ? WHERE id = ? AND instr(emailed, ?) = 0`, `${kind};`, orderId, `${kind};`);
    if (claimed.changes !== 1) return false;
    const o = get(`SELECT o.*, (SELECT json_group_array(json_object('name', name, 'label', label, 'qty', qty, 'price', price))
      FROM order_items WHERE order_id = o.id) AS items_json FROM orders o WHERE o.id = ?`, orderId);
    const s = settings();
    const sent = await sendEmail({ to: o.email, name: o.name, ...MESSAGES[kind](o), replyTo: s.email || undefined });
    // Cópia para a loja de cada pedido pago, no e-mail das configurações.
    if (kind === 'pago' && s.email) {
      await sendEmail({ to: s.email, subject: `Novo pedido pago: ${o.code} (${brl(o.total)})`, ...(({ htmlBody, text }) => ({ htmlBody, text }))(MESSAGES.pago(o)) });
    }
    return sent;
  } catch (e) {
    console.error(`[e-mail] pedido ${orderId} (${kind}):`, e.message);
    // Aparece no painel, para a loja avisar o cliente por outro caminho.
    const note = kind === 'pago' ? 'O e-mail de confirmação não saiu. Avise o cliente pelo WhatsApp.' : 'O e-mail de envio não saiu. Mande o rastreio pelo WhatsApp.';
    run(`UPDATE orders SET alert = CASE WHEN alert = '' THEN ? ELSE alert || ' ' || ? END WHERE id = ?`, note, note, orderId);
    return false;
  }
}
