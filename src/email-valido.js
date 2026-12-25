// Confere o e-mail digitado na compra: formato, domínio que recebe e-mail (DNS) e erro comum de digitação.
// Não diz se a caixa existe (ex.: "rbb_" no lugar de "rbn_"): isso só a conferência na tela resolve.
import { Resolver } from 'node:dns/promises';

const FORMAT = /^[a-z0-9_%+'-]+(\.[a-z0-9_%+'-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;
const POPULAR = ['gmail.com', 'hotmail.com', 'outlook.com', 'outlook.com.br', 'yahoo.com', 'yahoo.com.br', 'icloud.com', 'uol.com.br', 'bol.com.br', 'terra.com.br', 'globo.com', 'globomail.com', 'protonmail.com'];
// Existem de verdade e são parecidos com os de cima: não avisar.
const REAL = new Set([...POPULAR, 'hotmail.com.br', 'live.com', 'msn.com', 'me.com', 'mac.com', 'ig.com.br', 'oi.com.br', 'r7.com', 'ymail.com', 'mail.com', 'email.com', 'gmx.com', 'proton.me', 'zipmail.com.br']);

// Distância de digitação (letra a mais, a menos, trocada ou invertida).
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

export function suggestDomain(domain) {
  if (REAL.has(domain)) return '';
  if (domain === 'gmail.com.br') return 'gmail.com';
  const [best] = POPULAR.map((p) => [distance(domain, p), p]).filter(([n, p]) => n <= (p.length < 11 ? 1 : 2)).sort((a, b) => a[0] - b[0]);
  return best?.[1] ?? '';
}

let shared;
function dns() {
  if (!shared) {
    shared = new Resolver({ timeout: 1200, tries: 2 });
    if (process.env.EMAIL_DNS) shared.setServers([process.env.EMAIL_DNS]); // só para os testes
  }
  return shared;
}

const lookup = async (r, method, name) => {
  try { return { found: await r[method](name) }; } catch (e) { return { code: e.code }; }
};

// true = recebe e-mail, false = com certeza não recebe, null = não deu para saber (nunca barra a compra).
export async function domainReceives(domain, r = dns()) {
  const mx = await lookup(r, 'resolveMx', domain);
  if (mx.found?.length) return mx.found.some((m) => m.exchange && m.exchange !== '.');
  if (mx.code === 'ENOTFOUND') {
    // Se nem o gmail.com aparece, o problema é a consulta, não o e-mail do cliente.
    return (await lookup(r, 'resolveMx', 'gmail.com')).code === 'ENOTFOUND' ? null : false;
  }
  if (mx.code !== 'ENODATA') return null;
  // Sem registro próprio de e-mail, o endereço do site ainda pode receber.
  const [a, b] = await Promise.all([lookup(r, 'resolve4', domain), lookup(r, 'resolve6', domain)]);
  if (a.found?.length || b.found?.length) return true;
  return [a, b].every((x) => x.code === 'ENODATA' || x.code === 'ENOTFOUND') ? false : null;
}

const cache = new Map();
async function receives(domain) {
  if (POPULAR.includes(domain)) return true;
  const hit = cache.get(domain);
  if (hit && hit.until > Date.now()) return hit.ok;
  let timer;
  const ok = await Promise.race([domainReceives(domain), new Promise((res) => { timer = setTimeout(res, 3000, null); })]).catch(() => null);
  clearTimeout(timer);
  if (ok !== null) {
    if (cache.size >= 500) cache.clear();
    cache.set(domain, { ok, until: Date.now() + 60 * 60_000 });
  }
  return ok;
}

export async function checkEmail(value) {
  const email = String(value ?? '').trim().toLowerCase().slice(0, 120);
  if (!FORMAT.test(email)) return { ok: false, error: 'Confira o e-mail: ele parece incompleto ou tem algo a mais.', suggestion: '' };
  const [user, domain] = email.split('@');
  const near = suggestDomain(domain);
  const suggestion = near && `${user}@${near}`;
  if (await receives(domain) === false) return { ok: false, error: `Informe um e-mail válido: "${domain}" não existe ou não recebe e-mails.`, suggestion };
  return { ok: true, suggestion };
}
