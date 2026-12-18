// Verificação de segurança da LiquidaPrime. Roda todo dia no GitHub (.github/workflows/seguranca.yml)
// e também no computador: npm run seguranca  (ou: node seguranca/verificar.js --site https://www.liquidaprime.com.br)
//
// Parte 1, o código: arquivos e segredos que não podem estar no GitHub (hoje e no histórico),
// pacotes de terceiros, e as proteções da loja que não podem sumir.
// Parte 2, o site no ar (com --site): certificado, domínio, DNS, cabeçalhos, painel, limites de tentativa,
// aviso de pagamento falso e pagamento simulado. Teste leve: ~45 pedidos, nada é apagado nem comprado.
//
// Resultado: relatório em português (tela e resumo do GitHub). Sai com erro se houver FALHA.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, appendFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { connect } from 'node:tls';
import { promises as dns } from 'node:dns';
import { randomBytes } from 'node:crypto';

const ROOT = join(import.meta.dirname, '..');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const SITE = (opt('--site') ?? '').replace(/\/+$/, '');
const OUT = opt('--saida');

const results = [];
const add = (area, status, item, detail = '') => results.push({ area, status, item, detail });
const ok = (area, item, detail) => add(area, 'ok', item, detail);
const warn = (area, item, detail) => add(area, 'atencao', item, detail);
const fail = (area, item, detail) => add(area, 'falha', item, detail);
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });

// ---------- Parte 1: código ----------

// Senhas e chaves com formato conhecido. Valem para os arquivos de hoje e para todo o histórico.
const SECRET_PATTERNS = [
  ['chave do Brevo', /xkeysib-[a-f0-9]{64}-[A-Za-z0-9]{16}/],
  ['token JWT (SuperFrete e outros)', /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ['token do GitHub', /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{50,})\b/],
  ['chave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['chave da AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['chave do Google', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['token do Mercado Pago', /\b(?:APP_USR|TEST)-\d{6,}-\d{6}-[a-f0-9]{32}-\d{6,}\b/],
  ['token da Cloudflare', /\b[Cc]loudflare[\w ]{0,20}[=:]\s*['"]?[A-Za-z0-9_-]{40}\b/],
  // Valor comprido logo depois de um nome de variável secreta (PAGBANK_TOKEN=..., "senha": "...", etc.).
  ['valor de variável secreta', /\b[A-Z_]*(?:TOKEN|API_KEY|SECRET|PASSWORD|SENHA)[A-Z_]*\s*[=:]\s*['"]?(?![A-Za-z_]+\b)[A-Za-z0-9+/_.-]{24,}/],
];
// Nomes de arquivo que nunca podem ir para o GitHub.
const FORBIDDEN = [
  [/(^|\/)\.env(\..+)?$/, (f) => !f.endsWith('.env.example'), 'arquivo .env (senhas)'],
  [/(^|\/)data\//, () => true, 'pasta data/ (banco, clientes, pedidos)'],
  [/\.(db|db-wal|db-shm|sqlite3?)$/, () => true, 'banco de dados'],
  [/cloudflared[^/]*\.exe$/, () => true, 'programa cloudflared'],
  [/\.(pem|key|p12|pfx)$|(^|\/)id_(rsa|ed25519)$/, () => true, 'certificado ou chave privada'],
  [/(^|\/)backup[^/]*\.zip$|liquidaprime-backup/, () => true, 'cópia de segurança da loja'],
  [/homologacao-pagbank[^/]*\.json$/, () => true, 'arquivo de homologação do PagBank'],
  [/\.log$/, () => true, 'log'],
];
const BINARY = new Set(['.webp', '.png', '.jpg', '.jpeg', '.gif', '.woff2', '.woff', '.ico', '.zip', '.exe', '.pdf']);

function scanText(text, where) {
  const found = [];
  for (const [name, re] of SECRET_PATTERNS) {
    const m = text.match(re);
    if (m) found.push(`${name} em ${where} ("${m[0].slice(0, 6)}…")`);
  }
  return found;
}

function checkCode() {
  const A = 'Código no GitHub';
  const files = git('ls-files').split('\n').filter(Boolean);

  const bad = files.flatMap((f) => FORBIDDEN.filter(([re, extra]) => re.test(f) && extra(f)).map(([, , why]) => `${f} (${why})`));
  if (bad.length) fail(A, 'Arquivos proibidos no repositório', bad.join('; '));
  else ok(A, 'Nenhum arquivo proibido no repositório', '.env, data/, banco, backups e chaves ficam fora');

  const leaks = files.filter((f) => !BINARY.has(extname(f).toLowerCase()) && existsSync(join(ROOT, f)))
    .flatMap((f) => scanText(readFileSync(join(ROOT, f), 'utf8'), f));
  if (leaks.length) fail(A, 'Senha ou chave escrita no código', `${leaks.join('; ')}. Troque a credencial no site de origem e apague do código.`);
  else ok(A, 'Nenhuma senha ou chave escrita no código', `${files.length} arquivos conferidos`);

  // Histórico: um segredo apagado do código continua visível nos commits antigos (o repositório é público).
  try {
    const shallow = git('rev-parse', '--is-shallow-repository').trim() === 'true';
    const everNames = [...new Set(git('log', '--all', '--name-only', '--format=').split('\n').filter(Boolean))];
    const badHist = everNames.flatMap((f) => FORBIDDEN.filter(([re, extra]) => re.test(f) && extra(f)).map(([, , why]) => `${f} (${why})`));
    const histLeaks = new Set();
    for (const commit of git('rev-list', '--all').split('\n').filter(Boolean)) {
      const diff = git('show', '--format=', '--no-color', '--unified=0', commit);
      for (const l of scanText(diff.split('\n').filter((x) => x.startsWith('+')).join('\n'), `commit ${commit.slice(0, 7)}`)) histLeaks.add(l);
    }
    if (badHist.length || histLeaks.size) {
      fail(A, 'Segredo ou arquivo proibido no histórico do GitHub', `${[...badHist, ...histLeaks].join('; ')}. Considere a credencial vazada: troque no site de origem.`);
    } else ok(A, 'Histórico do GitHub sem segredos', shallow ? 'histórico parcial (cópia rasa)' : 'todos os commits conferidos');
  } catch (e) { warn(A, 'Não consegui ler o histórico do Git', e.message.split('\n')[0]); }

  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.optionalDependencies });
  if (deps.length || files.some((f) => /(^|\/)(node_modules\/|package-lock\.json$|yarn\.lock$|pnpm-lock\.yaml$)/.test(f))) {
    fail(A, 'Pacotes de terceiros na loja', `${deps.join(', ') || 'arquivo de pacotes'}: cada pacote é código de fora que pode ser invadido. Regra 3 do CLAUDE.md.`);
  } else ok(A, 'Sem pacotes de terceiros', 'só Node.js puro: nada de fora para ser invadido');

  // As proteções que a loja já tem. Se uma sumir numa mudança futura, o alarme toca.
  const src = (f) => (existsSync(join(ROOT, f)) ? readFileSync(join(ROOT, f), 'utf8') : '');
  const GUARDS = [
    ['src/util.js', /export function html\(/, 'HTML seguro (escape de tudo o que o cliente digita)'],
    ['src/util.js', /export function rateLimit\(/, 'limite de tentativas'],
    ['src/server.js', /function sameOrigin\(/, 'barreira contra pedidos forjados por outros sites (CSRF)'],
    ['src/server.js', /Content-Security-Policy/, 'política de conteúdo (CSP)'],
    ['src/server.js', /Strict-Transport-Security/, 'https obrigatório (HSTS)'],
    ['src/server.js', /frame-ancestors 'none'/, 'loja não abre dentro de outro site'],
    ['src/server.js', /validSignature\(req, raw\)/, 'conferência da assinatura do aviso do PagBank'],
    ['src/payments.js', /timingSafeEqual\(expected/, 'assinatura do aviso comparada com segurança'],
    ['src/payments.js', /simulated = !TOKEN && !PRODUCTION/, 'pagamento simulado desligado em produção'],
    ['src/orders.js', /p\.refs\.includes\(order\.code\)/, 'pagamento só vale para o próprio pedido'],
    ['src/orders.js', /p\.cents >= order\.total/, 'pagamento só vale com o valor certo'],
    ['src/orders.js', /p\.currency !== 'BRL'/, 'pagamento só vale em reais'],
    ['src/admin.js', /scryptSync\(/, 'senha do painel guardada embaralhada (scrypt)'],
    ['src/admin.js', /HttpOnly; SameSite=Strict/, 'cookie do painel protegido'],
    ['src/admin.js', /rateLimit\(`login:\$\{ip\}`/, 'limite de tentativas de senha do painel'],
    ['src/admin.js', /matchCode\(/, 'verificação em 2 etapas do painel'],
    ['src/admin.js', /logAccess\(/, 'registro de acessos ao painel'],
    ['Dockerfile', /NODE_ENV=production/, 'modo produção na hospedagem'],
    ['.gitignore', /^\.env$/m, '.env fora do GitHub'],
    ['.gitignore', /^data\/$/m, 'pasta data/ fora do GitHub'],
  ];
  const missing = GUARDS.filter(([f, re]) => !re.test(src(f))).map(([f, , what]) => `${what} (${f})`);
  if (missing.length) fail(A, 'Proteção sumiu do código', missing.join('; '));
  else ok(A, `As ${GUARDS.length} proteções da loja continuam no código`, 'escape de HTML, CSRF, assinatura e valor do pagamento, senha, 2 etapas...');
}

// Rotas do painel que abrem sem login: só estas três podem existir.
async function checkAdminRoutes() {
  const A = 'Código no GitHub';
  const dir = mkdtempSync(join(tmpdir(), 'verificacao-'));
  process.env.DATA_DIR = dir;
  for (const k of ['PAGBANK_TOKEN', 'PAGBANK_SANDBOX_TOKEN', 'SUPERFRETE_TOKEN', 'BREVO_API_KEY', 'NODE_ENV', 'BASE_URL']) delete process.env[k];
  try {
    const { adminRoutes } = await import('../src/admin.js');
    const OPEN = ['estado', 'criar', 'entrar'];
    const open = adminRoutes.filter((r) => r[3]).map((r) => r[1].source.match(/admin\\\/([\w-]+)/)?.[1] ?? r[1].source);
    const extra = open.filter((p) => !OPEN.includes(p));
    if (extra.length) fail(A, 'Rota do painel aberta sem senha', `${extra.join(', ')}: só ${OPEN.join(', ')} podem abrir sem login.`);
    else ok(A, 'Painel: só entrar, criar senha e estado abrem sem login', `${adminRoutes.length} rotas conferidas`);
  } catch (e) { warn(A, 'Não consegui conferir as rotas do painel', e.message.split('\n')[0]); }
}

// ---------- Parte 2: site no ar ----------

// Site reiniciando (versão nova sendo publicada): sem resposta ou 502/503/504. Espera e tenta de novo.
const DOWN = (status) => status === 0 || (status >= 502 && status <= 504);
async function req(path, init = {}) {
  const url = path.startsWith('http') ? path : SITE + path;
  let out;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 20_000));
    try {
      const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000), ...init, headers: { 'User-Agent': 'LiquidaPrime-verificacao-de-seguranca', ...init.headers } });
      const text = await r.text().catch(() => '');
      out = { status: r.status, headers: r.headers, text };
    } catch (e) { out = { status: 0, headers: new Headers(), text: '', error: e.cause?.code ?? e.message }; }
    if (!DOWN(out.status) || url.startsWith('http://')) return out;
  }
  return out;
}
const post = (path, body, headers = {}) => req(path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'Content-Type': 'application/json', Origin: SITE, ...headers } });

function certificate(host) {
  return new Promise((resolve) => {
    const s = connect({ host, port: 443, servername: host, timeout: 15_000 }, () => {
      const c = s.getPeerCertificate();
      resolve({ authorized: s.authorized, error: s.authorizationError, until: new Date(c.valid_to), issuer: c.issuer?.O ?? c.issuer?.CN ?? '?', protocol: s.getProtocol(), names: c.subjectaltname ?? '' });
      s.end();
    });
    s.on('error', (e) => resolve({ error: e.code ?? e.message }));
    s.on('timeout', () => { s.destroy(); resolve({ error: 'sem resposta' }); });
  });
}
const days = (d) => Math.floor((d - Date.now()) / 86_400_000);

async function checkSite() {
  const url = new URL(SITE);
  const host = url.hostname;
  const root = host.replace(/^www\./, '');
  const https = url.protocol === 'https:';
  // Loja fora do ar (mesmo depois de 1 minuto): o resto não dá para conferir.
  const alive = await req('/saude');
  if (DOWN(alive.status)) return fail('Endereços', 'Loja fora do ar', `/saude sem resposta (${alive.status || alive.error}) por mais de 1 minuto. Confira a Railway.`);

  // Certificado e domínio
  let A = 'Certificado e domínio';
  if (https) {
    for (const h of [...new Set([host, root])]) {
      const c = await certificate(h);
      if (c.error && !c.until) fail(A, `Certificado de ${h}`, `não consegui conectar com segurança: ${c.error}`);
      else if (!c.authorized) fail(A, `Certificado de ${h} inválido`, String(c.error));
      else {
        const left = days(c.until);
        const info = `válido até ${c.until.toLocaleDateString('pt-BR')} (${left} dias), emitido por ${c.issuer}, ${c.protocol}`;
        if (left < 7) fail(A, `Certificado de ${h} vence em ${left} dias`, `${info}. A Railway renova sozinha; se não renovou, confira o domínio na Railway.`);
        else if (left < 20) warn(A, `Certificado de ${h} vence em ${left} dias`, `${info}. A renovação costuma ser automática.`);
        else ok(A, `Certificado de ${h} válido`, info);
        if (!/TLSv1\.[23]/.test(c.protocol)) warn(A, `Conexão de ${h} usa ${c.protocol}`, 'o ideal é TLS 1.2 ou 1.3');
      }
    }
    try {
      const r = await fetch(`https://rdap.registro.br/domain/${root}`, { signal: AbortSignal.timeout(15_000) });
      const exp = (await r.json()).events?.find((e) => e.eventAction === 'expiration')?.eventDate;
      const left = days(new Date(exp));
      if (!exp) warn(A, 'Não achei a data de vencimento do domínio', 'consulta ao registro.br sem a data');
      else if (left < 15) fail(A, `Domínio ${root} vence em ${left} dias`, 'renove no registro.br agora: sem domínio a loja sai do ar e alguém pode registrá-lo.');
      else if (left < 60) warn(A, `Domínio ${root} vence em ${left} dias`, 'renove no registro.br.');
      else ok(A, `Domínio ${root} pago até ${new Date(exp).toLocaleDateString('pt-BR')}`, `${left} dias`);
    } catch (e) { warn(A, 'Não consegui consultar o vencimento do domínio no registro.br', e.message); }

    // DNS: se alguém trocar, os clientes podem ir parar num site falso.
    A = 'DNS (para onde o endereço aponta)';
    try {
      const ns = await dns.resolveNs(root);
      if (ns.every((n) => n.endsWith('.ns.cloudflare.com'))) ok(A, 'Domínio continua na Cloudflare', ns.join(', '));
      else fail(A, 'Servidores de DNS do domínio mudaram', `${ns.join(', ')}. Esperado: Cloudflare. Se não foi você, entre no registro.br agora.`);
    } catch (e) { warn(A, 'Não consegui consultar o DNS do domínio', e.code ?? e.message); }
    try {
      const cname = await dns.resolveCname(`www.${root}`);
      if (cname.every((c) => c.endsWith('.up.railway.app'))) ok(A, `www.${root} aponta para a Railway`, cname.join(', '));
      else fail(A, `www.${root} não aponta mais para a Railway`, `${cname.join(', ')}. Se não foi você, confira o DNS na Cloudflare agora.`);
    } catch (e) { warn(A, `Não consegui consultar www.${root}`, e.code ?? e.message); }

    A = 'Endereços';
    const plain = await req(`http://${host}/`);
    if ([301, 302, 307, 308].includes(plain.status) && /^https:/.test(plain.headers.get('location') ?? '')) ok(A, 'http:// leva para https://', `${plain.status} → ${plain.headers.get('location')}`);
    else if (plain.status === 0) ok(A, 'http:// não aceita conexão sem cadeado', plain.error);
    else warn(A, 'http:// não leva para https://', `respondeu ${plain.status}`);
    if (root !== host) {
      const r = await req(`https://${root}/`);
      if ([301, 302, 307, 308].includes(r.status) && (r.headers.get('location') ?? '').startsWith(SITE)) ok(A, `${root} leva para ${host}`, `${r.status}`);
      else warn(A, `${root} não leva para ${host}`, `respondeu ${r.status} ${r.error ?? ''}`);
    }
  } else warn('Certificado e domínio', 'Endereço sem https', 'certificado, domínio e DNS não foram conferidos (teste local)');

  // Cabeçalhos de segurança
  A = 'Cabeçalhos de segurança';
  const home = await req('/');
  if (home.status !== 200) fail(A, 'A página inicial não abriu', `respondeu ${home.status} ${home.error ?? ''}`);
  const h = home.headers;
  const csp = h.get('content-security-policy') ?? '';
  const hsts = Number((h.get('strict-transport-security') ?? '').match(/max-age=(\d+)/)?.[1] ?? 0);
  const must = [
    [/frame-ancestors 'none'/.test(csp) && /object-src 'none'/.test(csp) && /default-src 'self'/.test(csp), 'Política de conteúdo (CSP)', 'bloqueia scripts e molduras de outros sites'],
    [h.get('x-content-type-options') === 'nosniff', 'X-Content-Type-Options', 'arquivos não mudam de tipo'],
    [!https || hsts >= 15_552_000, 'HTTPS obrigatório (HSTS)', `max-age=${hsts}`],
  ];
  for (const [good, name, why] of must) (good ? ok : fail)(A, name, good ? why : `faltando ou fraco: ${why}`);
  const nice = [
    [h.get('x-frame-options') === 'DENY', 'X-Frame-Options'],
    [h.get('cross-origin-opener-policy') === 'same-origin', 'Cross-Origin-Opener-Policy'],
    [/camera=\(\)/.test(h.get('permissions-policy') ?? ''), 'Permissions-Policy'],
    [Boolean(h.get('referrer-policy')), 'Referrer-Policy'],
  ];
  const missingNice = nice.filter(([g]) => !g).map(([, n]) => n);
  if (missingNice.length) warn(A, 'Cabeçalhos extras faltando', `${missingNice.join(', ')} (entram quando a versão nova da loja for publicada)`);
  else ok(A, 'Cabeçalhos extras presentes', nice.map(([, n]) => n).join(', '));
  if (h.get('x-powered-by')) warn(A, 'O site conta qual programa usa', `X-Powered-By: ${h.get('x-powered-by')}`);
  if (/Modo de teste|pagamento simulado/i.test(home.text)) fail(A, 'A loja no ar mostra "modo de teste"', 'confira NODE_ENV=production e PAGBANK_TOKEN na Railway');

  // Arquivos que não podem ser baixados por ninguém
  A = 'Arquivos protegidos';
  const SECRET_PATHS = ['/.env', '/.env.example', '/.git/config', '/.git/HEAD', '/data/loja.db', '/loja.db', '/data/', '/package.json', '/Dockerfile',
    '/src/server.js', '/src/payments.js', '/fotos/', '/catalogo/', '/../../etc/passwd', '/%2e%2e/%2e%2e/etc/passwd', '/backup.zip', '/api/admin/../../.env'];
  const open = [];
  for (const p of SECRET_PATHS) {
    const r = await req(p);
    if (r.status === 200 || /PAGBANK_TOKEN=|root:x:0:0|SQLite format/.test(r.text)) open.push(`${p} (${r.status})`);
  }
  if (open.length) fail(A, 'Arquivo interno aberto para qualquer um', open.join(', '));
  else ok(A, `${SECRET_PATHS.length} endereços internos bloqueados`, '.env, .git, banco, código, pastas e tentativas de "../"');

  // Painel
  A = 'Painel /admin';
  const estado = await req('/api/admin/estado');
  try {
    const s = JSON.parse(estado.text);
    if (s.setup) fail(A, 'Painel ainda sem senha', 'crie a senha agora: quem tiver o código do log da Railway cria antes.');
    else ok(A, 'Painel com senha criada');
  } catch { warn(A, 'Não consegui ler o estado do painel', `respondeu ${estado.status}`); }
  const adminPage = await req('/admin');
  const robots = await req('/robots.txt');
  if (/noindex/.test(adminPage.text) && /Disallow: \/admin/.test(robots.text)) ok(A, 'Painel fora do Google', 'noindex e robots.txt');
  else warn(A, 'Painel pode aparecer no Google', 'faltou noindex ou Disallow no robots.txt');

  const PRIVATE = [['GET', '/api/admin/resumo'], ['GET', '/api/admin/backup'], ['GET', '/api/admin/pedidos'], ['GET', '/api/admin/config'],
    ['GET', '/api/admin/produtos'], ['GET', '/api/admin/cupons'], ['GET', '/api/admin/homologacao'], ['POST', '/api/admin/2etapas/chave'],
    ['POST', '/api/admin/produtos'], ['DELETE', '/api/admin/produtos/1'], ['PUT', '/api/admin/config'], ['POST', '/api/admin/pedidos/1/aprovar']];
  const leaked = [];
  const down = [];
  for (const [method, p] of PRIVATE) {
    const r = method === 'GET' ? await req(p) : await req(p, { method, body: '{}', headers: { 'Content-Type': 'application/json', Origin: SITE, Cookie: 'lp_admin=invalido' } });
    // 401 = pediu login; 404 = a função ainda não existe nesta versão do site; fora do ar não é vazamento.
    if (DOWN(r.status)) down.push(`${method} ${p} (${r.status || r.error})`);
    else if (![401, 404].includes(r.status)) leaked.push(`${method} ${p} (${r.status})`);
  }
  if (down.length) warn(A, 'Site fora do ar durante a verificação', `${down.join(', ')}: sem resposta mesmo depois de 1 minuto. Se repetir, confira a Railway.`);
  if (leaked.length) fail(A, 'Parte do painel abre sem login', leaked.join(', '));
  else if (!down.length) ok(A, `${PRIVATE.length} funções do painel pedem login`, 'pedidos, clientes, backup, preços, aprovar pagamento...');

  const csrf = await post('/api/admin/entrar', { password: 'x' }, { Origin: 'https://site-falso.example', 'Sec-Fetch-Site': 'cross-site' });
  if (csrf.status === 403) ok(A, 'Pedido vindo de outro site é recusado (CSRF)');
  else fail(A, 'Pedido vindo de outro site não foi recusado (CSRF)', `respondeu ${csrf.status}`);

  // Limite de tentativas: usa a criação de senha (que já está feita), para não travar o login de verdade.
  const codes = [];
  for (let i = 0; i < 10 && !codes.includes(429); i++) codes.push((await post('/api/admin/criar', { code: '00000000', password: '' })).status);
  if (codes.includes(429)) ok(A, 'Limite de tentativas funcionando', `bloqueou na tentativa ${codes.indexOf(429) + 1}`);
  else fail(A, 'Sem limite de tentativas', `10 tentativas seguidas aceitas (${[...new Set(codes)].join(', ')}). Um robô pode tentar senhas sem parar.`);

  // Pagamento
  A = 'Pagamento';
  const fake = await post('/webhooks/pagbank', { id: 'ORDE_00000000-0000-0000-0000-000000000000' }, { 'x-authenticity-token': '0'.repeat(64), Origin: '' });
  if (fake.status === 401) ok(A, 'Aviso de pagamento falso é recusado', 'assinatura do PagBank conferida');
  else if (fake.status === 200) warn(A, 'PagBank não conectado', 'o aviso falso foi ignorado porque a loja ainda não tem PAGBANK_TOKEN');
  else fail(A, 'Aviso de pagamento falso não foi recusado', `respondeu ${fake.status}`);
  const sim = await post(`/api/pedido/${randomBytes(16).toString('hex')}/simular`, {});
  if (sim.status === 403) ok(A, 'Pagamento simulado desligado', 'ninguém consegue marcar pedido como pago de graça');
  else fail(A, 'Pagamento simulado pode estar ligado no site', `respondeu ${sim.status}. Confira NODE_ENV=production na Railway.`);
  const trace = await req('/', { method: 'TRACE' });
  if (trace.status >= 200 && trace.status < 300) warn(A, 'Método TRACE aceito', `${trace.status}`);

  const saude = await req('/saude');
  (saude.status === 200 ? ok : fail)('Endereços', 'Loja respondendo (/saude)', `${saude.status}`);
}

// ---------- Relatório ----------
const ICON = { ok: '✅', atencao: '⚠️', falha: '❌' };
function report() {
  const n = (s) => results.filter((r) => r.status === s).length;
  const when = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
  const head = n('falha') ? `❌ ${n('falha')} falha(s) de segurança` : n('atencao') ? `⚠️ Sem falhas, ${n('atencao')} ponto(s) de atenção` : '✅ Tudo certo';
  const lines = [`# Verificação de segurança da LiquidaPrime`, '', `**${head}** · ${when} (Brasília)${SITE ? ` · ${SITE}` : ' · só o código'}`, ''];
  for (const area of [...new Set(results.map((r) => r.area))]) {
    lines.push(`## ${area}`, '');
    for (const r of results.filter((x) => x.area === area)) lines.push(`- ${ICON[r.status]} **${r.item}**${r.detail ? `: ${r.detail}` : ''}`);
    lines.push('');
  }
  return lines.join('\n');
}

checkCode();
await checkAdminRoutes();
if (SITE) await checkSite();
const md = report();
console.log(md);
if (OUT) writeFileSync(OUT, md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
// No GitHub, falhas e atenções viram avisos na própria execução (o resumo diário do Claude lê daqui).
if (process.env.GITHUB_ACTIONS) {
  const clean = (s) => String(s).replace(/%/g, '%25').replace(/\r?\n/g, ' ').slice(0, 900);
  for (const r of results.filter((x) => x.status !== 'ok')) console.log(`::${r.status === 'falha' ? 'error' : 'warning'} title=${clean(`${r.area}: ${r.item}`).replace(/[,:]/g, ' ')}::${clean(r.detail)}`);
}
process.exit(results.some((r) => r.status === 'falha') ? 1 : 0);
