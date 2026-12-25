// Páginas da loja, montadas no servidor para abrir rápido e aparecer no Google.
import { html, raw, jsonScript, brl } from './util.js';
import { all, settings, categories, listProducts, searchWords, variantsOf, brands, families, endPromos } from './db.js';
import { slugify, normalize } from './util.js';
import { STATUS, itemsOf } from './orders.js';
import { BASE_URL, simulated, PRODUCTION } from './payments.js';
import { asset, STORE_CSS, FONTS, cardSrcset, SPECULATION } from './assets.js';
import { freteReady } from './frete.js';
import { emailReady } from './email.js';

const I = {
  trophy: '<path d="M7 3h10v2h4v3a5 5 0 0 1-4.600 5A5.500 5.500 0 0 1 13.500 15.300V18H17v3H7v-3h3.500v-2.700A5.500 5.500 0 0 1 7.600 13 5 5 0 0 1 3 8V5h4V3Zm0 4H5v1a3 3 0 0 0 2 2.800V7Zm12 0h-2v3.800A3 3 0 0 0 19 8V7Z" fill="currentColor"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 5 5"/>',
  cart: '<path d="M2.500 4H5l2.200 11h11l2.300-8H6"/><circle cx="9" cy="19.500" r="1.500"/><circle cx="17" cy="19.500" r="1.500"/>',
  heart: '<path d="M12 20S3.500 15 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2c0 6-8.500 11-8.500 11Z"/>',
  box: '<path d="m12 2.500 8.500 4.500v10L12 21.500 3.500 17V7zM3.500 7l8.500 4.500L20.500 7M12 11.500v10M7.750 4.750l8.500 4.500"/>',
  lock: '<rect x="4.500" y="10.500" width="15" height="10" rx="1.500"/><path d="M8 10.500V7a4 4 0 0 1 8 0v3.500"/>',
  back: '<path d="M4 9h11a5 5 0 0 1 0 10H8"/><path d="m8 5-4 4 4 4"/>',
  seal: '<path d="m12 2.500 2.600 2 3.300-.200.900 3.100 2.700 1.900-1.200 3.100 1.200 3.100-2.700 1.900-.900 3.100-3.300-.200-2.600 2-2.600-2-3.300.200-.900-3.100-2.700-1.900 1.200-3.100-1.200-3.100 2.700-1.900.900-3.100 3.300.200z"/><path d="m8.500 12 2.500 2.500 4.500-5"/>',
  filter: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  share: '<path d="M12 15V3M8 7l4-4 4 4M5 12v8h14v-8"/>',
  whatsapp: '<path d="M12 2.500A9.400 9.400 0 0 0 3.900 16.700L2.500 21.500l4.900-1.300A9.500 9.500 0 1 0 12 2.500Zm0 1.800a7.700 7.700 0 1 1-4 14.300l-.350-.200-2.700.700.700-2.600-.230-.370A7.700 7.700 0 0 1 12 4.300Zm-3.200 3.600c-.200 0-.500.070-.750.350-.260.280-1 .970-1 2.370s1 2.750 1.170 2.940c.140.190 2 3.180 4.900 4.330 2.420.960 2.900.770 3.430.720.520-.050 1.690-.690 1.930-1.360.240-.670.240-1.240.170-1.360-.070-.120-.260-.190-.550-.330-.280-.140-1.690-.830-1.950-.930-.260-.100-.450-.140-.640.140-.190.290-.740.930-.900 1.120-.170.190-.330.210-.620.070-.280-.140-1.200-.440-2.290-1.410-.850-.760-1.420-1.690-1.590-1.980-.160-.280-.010-.440.130-.580.130-.130.280-.330.430-.500.140-.170.190-.290.280-.480.100-.190.050-.360-.020-.500-.070-.140-.640-1.550-.880-2.120-.230-.550-.470-.480-.640-.490z" fill="currentColor" stroke="none"/>',
  instagram: '<rect x="3.500" y="3.500" width="17" height="17" rx="4.500"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".9" fill="currentColor"/>',
  facebook: '<path d="M13.500 21.500v-8h2.700l.450-3.200H13.500V8.300c0-.950.300-1.500 1.600-1.500h1.700V3.900c-.300 0-1.300-.100-2.500-.100-2.500 0-4.100 1.500-4.100 4.200v2.300H7.500v3.200h2.700v8z" fill="currentColor" stroke="none"/>',
  tiktok: '<path d="M16 2.500c.300 2.300 1.600 3.800 4 4v3c-1.500.100-2.800-.400-4-1.200v6.400c0 7-7.700 8.700-10.800 4.200-2-3-.700-8 5.600-8.300v3.200c-2.600.200-3.500 1.800-2.900 3.300.900 2 4.800 1.800 4.800-2V2.500z" fill="currentColor" stroke="none"/>',
  youtube: '<path d="M3.500 6.500Q12 4.500 20.500 6.500q1.500 5.500 0 11-8.500 2-17 0-1.500-5.500 0-11Zm6.500 2.600v5.800l5-2.900z" fill="currentColor" stroke="none" fill-rule="evenodd"/>',
  x: '<path d="M3 3h5.500l4.200 6L18 3h2.500l-6.600 7.600L21.500 21H16l-4.600-6.500L5.700 21H3.200l7-8.100zm3.500 1.800L16.900 19.200h1.300L7.900 4.800z" fill="currentColor" stroke="none" fill-rule="evenodd"/>',
};
export const icon = (name, cls = 'i') =>
  raw(`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${I[name]}</svg>`);

const NETWORKS = [['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['facebook', 'Facebook'], ['youtube', 'YouTube'], ['x', 'X']];
export const waLink = (message) => `https://wa.me/${settings().whatsapp}?text=${encodeURIComponent(message)}`;

function socialButtons(cls = '') {
  const s = settings();
  return html`<ul class="social ${cls}">
    ${s.whatsapp && html`<li><a class="s-whatsapp" href="${waLink('Olá! Vim pelo site.')}" target="_blank" rel="noopener">${icon('whatsapp')}<span>WhatsApp</span></a></li>`}
    ${NETWORKS.filter(([k]) => s[k]).map(([k, label]) => html`<li><a class="s-${k}" href="${s[k]}" target="_blank" rel="noopener">${icon(k)}<span>${label}</span></a></li>`)}
  </ul>`;
}

export const searchForm = (q = '') => html`<form class="search" action="/busca" role="search">
  <input type="search" name="q" value="${q}" placeholder="Buscar perfumes" aria-label="Buscar produtos" autocomplete="off" maxlength="80">
  <button aria-label="Buscar">${icon('search')}</button>
  <div class="suggest" hidden></div>
</form>`;

// Menu principal: 6 itens no máximo (pedido do Ruben, 17/12). Árabes e Nicho só aparecem se a categoria tiver produto.
// Famílias olfativas, mais vendidos e body splash ficam na home, no rodapé e nos filtros.
const menu = (cats) => {
  const cat = (slug, name) => cats.some((c) => c.slug === slug) && [`/c/${slug}`, name];
  return [['/masculinos', 'Masculinos'], ['/femininos', 'Femininos'], cat('perfumes-arabes', 'Árabes'), cat('nicho', 'Nicho'), ['/marcas', 'Marcas'], ['/ofertas', 'Ofertas']].filter(Boolean);
};

export function layout({ title, description, path = '/', image, body, q = '', noindex = false, jsonld = [], bare = false, current = '' }) {
  const s = settings();
  const full = title ? `${title} | ${s.store_name}` : `${s.store_name}: perfumes árabes, importados e de nicho`;
  const desc = description || s.about;
  const cats = categories().filter((c) => c.n > 0);
  return '<!doctype html>' + html`<html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${full}</title><meta name="description" content="${desc.slice(0, 160)}">
${noindex ? html`<meta name="robots" content="noindex">` : BASE_URL && html`<link rel="canonical" href="${BASE_URL}${path}">`}
<meta property="og:title" content="${full}"><meta property="og:description" content="${desc.slice(0, 160)}">
<meta property="og:type" content="website"><meta property="og:locale" content="pt_BR">
${BASE_URL && html`<meta property="og:url" content="${BASE_URL}${path}"><meta property="og:image" content="${BASE_URL}${image || '/logo-compartilhar.jpg'}">`}
<meta name="theme-color" content="#000000"><link rel="icon" href="${asset('/icone.png')}" type="image/png"><link rel="apple-touch-icon" href="${asset('/icone.png')}">
${FONTS.map((f) => html`<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin>`)}
<style>${raw(STORE_CSS)}</style>${jsonld.map((j) => jsonScript('application/ld+json', j))}
<script src="${asset('/loja.js')}" defer></script>${!bare && raw(`<script type="speculationrules">${SPECULATION}</script>`)}
</head><body>
<a class="skip" href="#conteudo">Pular para o conteúdo</a>
${!PRODUCTION && simulated && html`<p class="testbar">Modo de teste: nada é cobrado</p>`}
${!bare && s.announcement && html`<p class="notice">${s.announcement}</p>`}
<header class="top">
  <div class="wrap top-row">
    <a class="logo" href="/" aria-label="${s.store_name}, página inicial"><img src="${asset('/logo-topo.webp')}" alt="${s.store_name}" width="192" height="192"></a>
    ${!bare && searchForm(q)}
    ${bare ? html`<span class="safe">${icon('lock')} Compra segura</span>` : html`<nav class="actions" aria-label="Sua conta">
      <a href="/rastrear">${icon('box')}<span>Meus pedidos</span></a>
      <a href="/favoritos">${icon('heart')}<span>Favoritos</span></a>
      <a href="/carrinho" class="cart-link">${icon('cart')}<span>Carrinho</span><b class="cart-n" hidden></b></a>
    </nav>`}
  </div>
  ${!bare && html`<nav class="cats" aria-label="Categorias"><div class="wrap">
    ${menu(cats).map(([href, name]) => html`<a href="${href}" ${current === href && raw('aria-current="page"')}>${name}</a>`)}
  </div></nav>`}
</header>
<main id="conteudo">${body}</main>
${bare ? html`<footer class="foot foot-min"><div class="wrap">${legalLine()}</div></footer>` : footer(cats)}
${!bare && s.whatsapp && html`<a class="wa-float" href="${waLink('Olá! Vim pelo site e preciso de ajuda.')}" target="_blank" rel="noopener" aria-label="Falar no WhatsApp">${icon('whatsapp')}</a>`}
<div class="toast" role="status" aria-live="polite"></div>
</body></html>`;
}

function legalLine() {
  const s = settings();
  const parts = [s.legal_name || s.store_name, s.cnpj && `CNPJ ${s.cnpj}`, s.address, s.email].filter(Boolean);
  return html`<p class="legal">${parts.join('. ')}. Preços e estoque podem mudar sem aviso. Vale o preço mostrado ao fechar o pedido.</p>`;
}

const footer = (cats) => html`<footer class="foot"><div class="wrap">
  <div class="foot-grid">
    <div class="foot-social"><img class="foot-logo" src="${asset('/logo.webp')}" alt="${settings().store_name}, desde 2015" width="364" height="360" loading="lazy"><h2>Siga a ${settings().store_name}</h2><p>Novidades e ofertas saem primeiro nas redes.</p>${socialButtons()}</div>
    <div><h3>Comprar</h3><ul><li><a href="/ofertas">Ofertas</a></li><li><a href="/mais-vendidos">Mais vendidos</a></li>${cats.map((c) => html`<li><a href="/c/${c.slug}">${c.name}</a></li>`)}<li><a href="/marcas">Marcas</a></li><li><a href="/familias">Famílias olfativas</a></li></ul></div>
    <div><h3>Ajuda</h3><ul><li><a href="/rastrear">Acompanhar pedido</a></li><li><a href="/trocas-e-devolucoes">Trocas e devoluções</a></li><li><a href="/entrega-e-pagamento">Entrega e pagamento</a></li></ul></div>
    <div><h3>A loja</h3><ul><li><a href="/sobre">Quem somos</a></li><li><a href="/privacidade">Privacidade</a></li><li><a href="/termos">Termos de uso</a></li></ul></div>
  </div>${legalLine()}</div></footer>`;

// ---------- Peças ----------
export function installmentText(price) {
  const s = settings();
  const n = Math.min(s.installments_free, Math.floor(price / 500));
  // Só parcela sem juros com valor; nunca "até 12x" sem valor (pedido do Ruben, rodada 4 de UX).
  return n > 1 ? `${n}x de ${brl(Math.ceil(price / n))} sem juros` : '';
}
const pixPrice = (price) => Math.round(price * (1 - settings().pix_discount / 100));
// Tamanhos do card: "100 ml" ou "50, 100 e 200 ml" (pedido do Ruben: o card mostra o ml).
export function sizesText(labels) {
  if (!labels.length) return '';
  // "100 ml (sem caixa)" conta como 100 ml; tamanhos repetidos aparecem uma vez só.
  const found = labels.map((l) => l.match(/^(\d+(?:[.,]\d+)?)\s*ml\b/i)?.[1]);
  const ml = [...new Set(found)];
  if (found.every(Boolean)) return ml.length === 1 ? `${ml[0]} ml` : `${ml.slice(0, -1).join(', ')} e ${ml.at(-1)} ml`;
  return labels.join(' · ');
}
// Linha de pagamento do card: só o Pix. Sem desconto no Pix, só a parcela sem juros com valor. Nunca "até 12x" sem valor.
function cardTerms(price) {
  const s = settings();
  if (s.pix_discount > 0) return html`<b>${brl(pixPrice(price))} no Pix</b>`;
  const n = Math.min(s.installments_free, Math.floor(price / 500));
  return n > 1 ? `${n}x de ${brl(Math.ceil(price / n))} sem juros` : '';
}
// Preço da página do produto; troca sozinho quando o cliente escolhe outro tamanho.
const priceBlock = (price, old, s, from = false) => html`<p class="price xl">${from && html`<small>A partir de</small>`}${old > price && html`<s>${brl(old)}</s>`}<strong>${brl(price)}</strong>${old > price && html` <span class="off-inline">-${Math.round((1 - price / old) * 100)}%</span>`}</p>
    <p class="terms">${s.pix_discount > 0 && html`<b>${brl(pixPrice(price))} no Pix (${s.pix_discount}% de desconto)</b>`}${s.pix_discount > 0 && installmentText(price) && html`<br>`}${installmentText(price)}</p>`;

const stars = (r, n) => html`<span class="stars" aria-label="Nota ${r.toFixed(1).replace('.', ',')} de 5, ${n} ${n === 1 ? 'avaliação' : 'avaliações'}"><i aria-hidden="true">${'★'.repeat(Math.round(r))}${'☆'.repeat(5 - Math.round(r))}</i> (${n})</span>`;

export function card(p, eager = false) {
  return html`<article class="card${p.stock ? '' : ' out'}">
    <div class="pic"><img src="${p.images[0] ?? '/icone.svg'}" ${cardSrcset(p.images[0]) && html`srcset="${cardSrcset(p.images[0])}" sizes="(max-width: 599px) 50vw, (max-width: 900px) 33vw, 300px"`} alt="" width="400" height="400" ${!eager && raw('loading="lazy"')}>
      ${p.off > 0 && html`<span class="off">-${p.off}%</span>`}
      <button class="fav" data-fav="${p.id}" aria-label="Favoritar ${p.name}" aria-pressed="false">${icon('heart')}</button></div>
    ${p.families?.length > 0 && html`<p class="fams">${p.families.slice(0, 2).join(' · ')}</p>`}
    ${p.brand && html`<p class="brand">${p.brand}</p>`}
    <h3><a href="/p/${p.slug}">${p.name}</a></h3>
    ${p.sizes?.length > 0 && html`<p class="ml">${sizesText(p.sizes)}</p>`}
    ${p.rating_count > 0 && stars(p.rating, p.rating_count)}
    ${p.stock ? html`<p class="price">${p.price_max > p.price && html`<small>A partir de</small>`}${p.off > 0 && html`<s>${brl(p.old_price)}</s>`}<strong>${brl(p.price)}</strong></p>
    ${cardTerms(p.price) && html`<p class="terms">${cardTerms(p.price)}</p>`}` : html`<p class="soldout">Esgotado</p>`}
  </article>`;
}
export const grid = (items, eager = 0) => html`<div class="grid">${items.map((p, i) => card(p, i < eager))}</div>`;

// ---------- Início ----------
// Até 12 perfumes com estoque para a faixa de promoções (anotados em seen, para não repetir nas prateleiras).
const take12 = (list, seen) => { const items = list.filter((p) => p.stock).slice(0, 12); items.forEach((p) => seen.add(p.id)); return items; };
const dayMonth = (ms) => new Date(ms - 1).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
// Prazo da faixa: só fala em data quando todos os perfumes acabam no mesmo dia (sem inventar urgência).
const promoNote = (items) => {
  const ends = new Set(items.map((p) => p.promo_until));
  return ends.size === 1 && !ends.has(0) ? `Preços válidos até ${dayMonth(items[0].promo_until)} ou enquanto durar o estoque` : 'Enquanto durar o estoque';
};
const promoStrip = (items, title) => html`<section class="promo" aria-labelledby="promo-h"><div class="wrap">
  <div class="promo-h"><div><h2 id="promo-h">${title}</h2><p>${promoNote(items)}</p></div>
  <div class="promo-go"><span class="promo-nav"><button type="button" data-rail-go="-1" aria-label="Voltar" hidden>‹</button><button type="button" data-rail-go="1" aria-label="Ver mais" hidden>›</button></span><a href="/promocoes">Ver todas</a></div></div>
  <div class="rail" data-rail>${items.map((p, i) => card(p, i < 3))}</div>
</div></section>`;
// Nomes curtos das categorias nos atalhos da home. O nome completo continua no título da página da categoria.
const SHORT_CAT = { 'perfumes-arabes': 'Árabes', nicho: 'Nicho', importados: 'Importados', 'body-splash-e-hidratantes': 'Body splash e hidratantes' };

export function home() {
  endPromos(); // promoção vencida sai na hora, sem esperar a rotina de cada minuto
  const cats = categories().filter((c) => c.n > 0);
  const s = settings();
  // No máximo 4 prateleiras e nenhum perfume repetido entre elas (pedido do Ruben, 17/12).
  const seen = new Set();
  const take = (list) => { const items = list.filter((p) => p.stock && !seen.has(p.id)).slice(0, 4); items.forEach((p) => seen.add(p.id)); return items; };
  const shelves = [];
  const add = (title, href, items) => { if (shelves.length < 4 && items.length) shelves.push({ title, href, items }); };
  // Faixa de promoções escolhidas no painel, logo abaixo do título. Sem nenhuma escolhida, fica a prateleira Ofertas de antes.
  const promos = take12(listProducts({ promo: true, sort: 'promo', limit: 24 }).items, seen);
  if (!promos.length) add('Ofertas', '/ofertas', take(listProducts({ offer: true, sort: 'desconto', limit: 16 }).items));
  add('Mais vendidos', '/mais-vendidos', take(listProducts({ sort: 'vendidos', limit: 16 }).items));
  for (const c of cats) add(c.name, `/c/${c.slug}`, take(listProducts({ category: c.slug, limit: 16 }).items));
  return layout({
    path: '/',
    jsonld: BASE_URL ? [{
      '@context': 'https://schema.org', '@type': 'OnlineStore', name: s.store_name, url: BASE_URL,
      sameAs: NETWORKS.map(([k]) => s[k]).filter(Boolean),
    }, {
      '@context': 'https://schema.org', '@type': 'WebSite', url: BASE_URL, name: s.store_name,
      potentialAction: { '@type': 'SearchAction', target: `${BASE_URL}/busca?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
    }] : [],
    body: html`
<section class="hero"><div class="wrap hero-in">
  <h1>Perfumes originais, preço de outlet</h1>
  ${cats.length > 0 && html`<ul class="chips quick" aria-label="Categorias">${cats.map((c) => html`<li><a href="/c/${c.slug}">${SHORT_CAT[c.slug] ?? c.name}</a></li>`)}<li><a href="/familias">Famílias olfativas</a></li></ul>`}
</div></section>
${promos.length > 0 && promoStrip(promos, s.promo_title || 'Promoções da semana')}
${cats.length > 0 && html`<section class="wrap facts"><ul>
  <li>${icon('seal')}<span><b>100% originais</b></span></li>
  <li>${icon('trophy')}<span><b>Satisfação garantida</b> desde 2015</span></li>
  <li>${icon('lock')}<span>${s.pix_discount > 0 ? html`<b>${s.pix_discount}% de desconto</b> no Pix` : html`<b>Pix ou cartão</b> pelo PagBank`}</span></li>
  <li>${icon('back')}<span><b>7 dias</b> para devolver</span></li>
</ul></section>`}
${!cats.length && html`<section class="wrap empty"><h2>A loja abre em breve</h2><p>Os primeiros produtos estão a caminho. Enquanto isso, fale com a gente ou siga as redes.</p>${s.whatsapp && html`<a class="btn dark" href="${waLink('Olá! Vim pelo site.')}" target="_blank" rel="noopener">Falar no WhatsApp</a>`}</section>`}
${shelves.map((sh, i) => html`<section class="wrap shelf"><div class="shelf-h"><h2>${sh.title}</h2><a href="${sh.href}">Ver todos</a></div>${grid(sh.items, i === 0 && !promos.length ? 4 : 0)}</section>`)}
${cats.length > 0 && html`<section class="wrap shelf"><div class="shelf-h"><h2>Escolha pela família olfativa</h2><a href="/familias">Ver todas</a></div><ul class="chips">${families().map((f) => html`<li><a href="/familia/${slugify(f.name)}">${f.name}</a></li>`)}</ul></section>
<section class="wrap shelf"><div class="shelf-h"><h2>Marcas</h2><a href="/marcas">Ver todas</a></div><ul class="chips">${brands().map((b) => html`<li><a href="/marca/${slugify(b.name)}">${b.name}</a></li>`)}</ul></section>`}`,
  });
}

// ---------- Listagem com filtros ----------
const PAGE = 24;
const SORT_NAMES = { relevancia: 'Mais relevantes', vendidos: 'Mais vendidos', menor: 'Menor preço', maior: 'Maior preço', desconto: 'Maior desconto', novos: 'Novidades' };
const GENDERS = { masculinos: 'Masculino', femininos: 'Feminino' };
// O que cada família olfativa quer dizer, para quem não entende de perfume.
export const FAMILY_TEXT = {
  'Amadeirado': 'Madeiras como cedro, sândalo e vetiver. Elegante, seco e marcante.',
  'Âmbar': 'Antigo "oriental": quente e envolvente, com resinas, baunilha e especiarias.',
  'Aquático': 'Lembra mar, brisa e roupa limpa. Leve e fresco, ótimo para o calor.',
  'Aromático': 'Ervas como lavanda, alecrim e sálvia. Fresco e versátil, bom para o dia a dia.',
  'Chipre': 'Contraste de cítricos com musgo de carvalho e patchouli. Sofisticado e clássico.',
  'Cítrico': 'Limão, bergamota e laranja. Alegre e refrescante, ideal para o verão.',
  'Especiado': 'Pimenta, canela, cardamomo e açafrão. Quente e cheio de personalidade.',
  'Floral': 'Rosa, jasmim, flor de laranjeira e outras flores. Delicado ou intenso, conforme a combinação.',
  'Frutado': 'Frutas como abacaxi, maçã e frutas vermelhas. Suculento e moderno.',
  'Gourmand': 'Notas que lembram doces: baunilha, caramelo, café e chocolate. Aconchegante.',
};

// preset: páginas prontas como /marca/lattafa, /familia/floral, /masculinos e /mais-vendidos.
export function listing({ url, category, offer, preset = {} }) {
  const sp = url.searchParams;
  const q = (sp.get('q') ?? '').slice(0, 80);
  const money = (k) => { const n = Math.round(Number((sp.get(k) ?? '').replace(',', '.')) * 100); return n > 0 && n < 1e9 ? n : 0; };
  const pick = (k, list) => { const v = sp.get(k) ?? ''; return list.includes(v) ? v : undefined; };
  // Marca, família e tamanho: mais de uma escolha (?marca=A&marca=B).
  const picks = (k, ok) => [...new Set(sp.getAll(k))].filter(ok).slice(0, 20);
  const allBrands = brands().map((b) => b.name);
  const allFamilies = families().map((f) => f.name);
  const f = {
    category: category?.slug ?? (sp.get('categoria') || undefined), q, offer: offer || sp.get('oferta') === '1', promo: preset.promo,
    size: picks('tamanho', (v) => v && v.length <= 40), min: money('de'), max: money('ate'),
    brand: preset.brand ? [preset.brand] : picks('marca', (v) => allBrands.includes(v)),
    family: preset.family ? [preset.family] : picks('familia', (v) => allFamilies.includes(v)),
    gender: preset.gender ?? pick('genero', Object.values(GENDERS)),
    sort: Object.hasOwn(SORT_NAMES, sp.get('ordem') ?? '') ? sp.get('ordem') : preset.sort ?? (offer ? 'desconto' : 'relevancia'),
  };
  const page = Math.min(1000, Math.max(1, Math.floor(Number(sp.get('pagina'))) || 1));
  const { items, total } = listProducts({ ...f, limit: PAGE, offset: (page - 1) * PAGE });
  const pages = Math.ceil(total / PAGE);
  // Busca corrigida (erro de digitação): avisa qual palavra a loja procurou.
  const fixed = q && (() => { const w = searchWords(q).join(' '); return w !== normalize(q).split(/\s+/).filter(Boolean).slice(0, 6).join(' ') ? w : ''; })();
  const title = preset.title ?? category?.name ?? (offer ? 'Ofertas' : q ? `Resultados para "${q}"` : 'Todos os perfumes');
  const sizes = all(`SELECT DISTINCT v.label FROM variants v JOIN products p ON p.id = v.product_id JOIN categories c ON c.id = p.category_id
    WHERE p.active = 1 AND v.stock > 0 AND (? = '' OR c.slug = ?) ORDER BY v.position, v.label LIMIT 40`, f.category ?? '', f.category ?? '').map((r) => r.label);
  const link = (n) => { const u = new URLSearchParams(sp); u.set('pagina', n); return `${url.pathname}?${u}`; };
  const filtered = Boolean(f.size.length || f.min || f.max || (!offer && f.offer) || (!category && f.category) || (!preset.brand && f.brand.length) || (!preset.family && f.family.length) || (!preset.gender && f.gender));
  // Nada encontrado e nenhum filtro escolhido: sem contagem, filtros e ordenação sobre a lista vazia.
  const bare = total === 0 && !filtered;
  // Filtros escolhidos viram etiquetas com X: cada uma tira só aquele filtro (como na Sephora).
  const without = (key, value) => { const u = new URLSearchParams(sp); value === undefined ? u.delete(key) : u.delete(key, value); u.delete('pagina'); const t = String(u); return t ? `${url.pathname}?${t}` : url.pathname; };
  const clearAll = `${url.pathname}${q ? `?q=${encodeURIComponent(q)}` : ''}`;
  const catName = !category && f.category && categories().find((c) => c.slug === f.category)?.name;
  const chips = [
    catName && [catName, without('categoria')],
    !preset.gender && f.gender && [f.gender, without('genero')],
    ...(preset.brand ? [] : f.brand.map((v) => [v, without('marca', v)])),
    ...(preset.family ? [] : f.family.map((v) => [v, without('familia', v)])),
    ...f.size.map((v) => [v, without('tamanho', v)]),
    f.min && [`De ${brl(f.min)}`, without('de')],
    f.max && [`Até ${brl(f.max)}`, without('ate')],
    !offer && f.offer && ['Só ofertas', without('oferta')],
  ].filter(Boolean);
  // Cada filtro é uma seção que abre e fecha (como na Sephora), com a quantidade de perfumes de cada opção.
  const count = (extra) => listProducts({ ...f, ...extra, limit: 0 }).total;
  // value em lista (marca, família, tamanho) vira caixas de marcar; senão, escolha única com "Todas".
  // wide: aberta já de cara no computador (Para quem, Marca e Preço, como nas grandes lojas).
  const section = ([name, key], label, value, options, all = 'Todas', wide = false) => {
    const multi = Array.isArray(value);
    const on = (v) => (multi ? value.includes(v) : v === value);
    const opts = options.map(([v, t]) => [v, t, count({ [key]: multi ? [v] : v })]).filter(([v, , n]) => n > 0 || on(v));
    if (!opts.length) return '';
    const chosen = opts.filter(([v]) => on(v)).map(([, t]) => t).join(', ');
    // Lista longa (mais de 12 marcas, por exemplo) ganha um campo para achar a opção digitando.
    const find = multi && opts.length > 12;
    return html`<details class="fsec" ${chosen && raw('open')} ${wide && raw('data-wide')}><summary>${label}${chosen && html`<small>${chosen}</small>`}</summary>${find && html`<input type="search" class="ffind" data-ffind placeholder="Buscar ${label.toLowerCase()}" aria-label="Buscar ${label.toLowerCase()}" autocomplete="off">`}<div class="opts">
      ${!multi && html`<label class="opt"><input type="radio" name="${name}" value="" ${!value && raw('checked')}><span>${all}</span></label>`}
      ${opts.map(([v, t, n]) => html`<label class="opt"><input type="${multi ? 'checkbox' : 'radio'}" name="${name}" value="${v}" ${on(v) && raw('checked')}><span>${t}</span><small>${n}</small></label>`)}
    </div></details>`;
  };
  const priceOpen = Boolean(f.min || f.max);
  return layout({
    title: page > 1 ? `${title}, página ${page}` : title, path: url.pathname, q, noindex: Boolean(q || filtered), current: category ? `/c/${category.slug}` : offer ? '/ofertas' : url.pathname,
    description: preset.description ?? (category && `${category.name} originais na ${settings().store_name}. Pague com Pix ou cartão e receba em todo o Brasil.`),
    body: html`<div class="wrap list">
<div class="list-h" data-total="${total}"><h1>${title}</h1>${!bare && html`<p>${total} ${total === 1 ? 'produto' : 'produtos'}</p>`}</div>
${preset.intro && html`<p class="list-intro">${preset.intro}</p>`}
${fixed && total > 0 && html`<p class="list-intro">Mostrando resultados para "${fixed}".</p>`}
<div class="${bare ? 'list-solo' : 'list-body'}">
${!bare && html`<form class="filters" method="get" data-filters>
  ${q && html`<input type="hidden" name="q" value="${q}">`}
  <label class="sort"><span>Ordenar por</span><select name="ordem">${Object.entries(SORT_NAMES).map(([k, v]) => html`<option value="${k}" ${f.sort === k && raw('selected')}>${v}</option>`)}</select></label>
  <details class="fbox" data-fbox>
    <summary>Filtros${chips.length > 0 && html` <b class="fcount">${chips.length}</b>`}</summary>
    <div class="fsheet" role="group" aria-label="Filtros">
      <div class="fsheet-h"><strong>Filtros</strong>${filtered && html`<a href="${clearAll}">Limpar tudo</a>`}<button type="button" data-fclose aria-label="Fechar filtros">${icon('close')}</button></div>
      ${!preset.gender && section(['genero', 'gender'], 'Para quem', f.gender, Object.values(GENDERS).map((g) => [g, g]), 'Todos', true)}
      ${!preset.brand && allBrands.length > 1 && section(['marca', 'brand'], 'Marca', f.brand, allBrands.map((b) => [b, b]), 'Todas', true)}
      <details class="fsec" ${priceOpen && raw('open')} data-wide><summary>Preço${priceOpen && html`<small>${[f.min && `de ${brl(f.min)}`, f.max && `até ${brl(f.max)}`].filter(Boolean).join(' ')}</small>`}</summary>
        <div class="opts price-f"><input name="de" inputmode="decimal" placeholder="De R$" aria-label="Preço mínimo" value="${f.min ? f.min / 100 : ''}"><input name="ate" inputmode="decimal" placeholder="Até R$" aria-label="Preço máximo" value="${f.max ? f.max / 100 : ''}"><button class="btn line">Aplicar</button></div></details>
      ${!preset.family && allFamilies.length > 1 && section(['familia', 'family'], 'Família olfativa', f.family, allFamilies.map((b) => [b, b]))}
      ${sizes.length > 0 && section(['tamanho', 'size'], 'Tamanho', f.size, sizes.map((l) => [l, l]), 'Todos')}
      ${!category && section(['categoria', 'category'], 'Categoria', f.category, categories().filter((c) => c.n > 0).map((c) => [c.slug, c.name]))}
      ${!offer && html`<details class="fsec" ${f.offer && raw('open')}><summary>Desconto</summary><div class="opts"><label class="opt"><input type="checkbox" name="oferta" value="1" ${f.offer && raw('checked')}><span>Só ofertas</span><small>${count({ offer: true })}</small></label></div></details>`}
      <div class="fsheet-f"><button class="btn dark" data-fsee>Ver ${total} ${total === 1 ? 'produto' : 'produtos'}</button></div>
    </div>
  </details>
</form>`}
<div class="list-main">
${chips.length > 0 && html`<ul class="fchips" aria-label="Filtros escolhidos">${chips.map(([t, href]) => html`<li><a href="${href}" aria-label="Tirar filtro ${t}">${t} ${icon('close')}</a></li>`)}<li><a class="clear" href="${clearAll}">Limpar tudo</a></li></ul>`}
${items.length ? grid(items, 4) : html`<div class="empty"><h2>${q ? `Não achamos "${q}"` : 'Nenhum perfume encontrado'}</h2><p>${filtered ? 'Tire algum filtro para ver mais opções.' : q ? 'Confira a escrita ou fale no WhatsApp.' : 'Veja as marcas ou fale no WhatsApp.'}</p>
  <p class="empty-acts"><a class="btn line" href="/marcas">Ver as marcas</a>${settings().whatsapp && html`<a class="btn dark" href="${waLink(q ? `Olá! Vocês têm ${q}?` : 'Olá! Procuro um perfume.')}" target="_blank" rel="noopener">Fale no WhatsApp</a>`}</p></div>
  ${!filtered && html`<section class="shelf"><div class="shelf-h"><h2>Mais vendidos</h2><a href="/mais-vendidos">Ver todos</a></div>${grid(listProducts({ sort: 'vendidos', limit: 4 }).items.filter((p) => p.stock))}</section>`}`}
${pages > 1 && html`<nav class="pages" aria-label="Páginas">${page > 1 && html`<a href="${link(page - 1)}">Anterior</a>`}<span>Página ${page} de ${pages}</span>${page < pages && html`<a href="${link(page + 1)}">Próxima</a>`}</nav>`}
</div>
</div>
</div>` });
}

// Páginas prontas de vitrine. Devolve null se o endereço não existe (marca ou família sem produto).
export function presetListing(url) {
  const path = url.pathname;
  const name = settings().store_name;
  if (path === '/promocoes') {
    const preset = { title: settings().promo_title || 'Promoções da semana', description: `Perfumes originais em promoção na ${name}.` };
    // Sem perfume escolhido no painel, a página mostra as ofertas (como a home), e não "Nenhum perfume encontrado".
    if (!listProducts({ promo: true, limit: 0 }).total) return listing({ url, offer: true, preset });
    return listing({ url, preset: { ...preset, promo: true, sort: 'promo' } });
  }
  if (path === '/mais-vendidos') return listing({ url, preset: { title: 'Mais vendidos', sort: 'vendidos', description: `Os perfumes mais vendidos da ${name}.` } });
  const g = path.match(/^\/(masculinos|femininos)$/);
  if (g) {
    const gender = GENDERS[g[1]];
    return listing({ url, preset: { title: `Perfumes ${g[1]}`, gender, description: `Perfumes ${g[1]} originais na ${name}, incluindo os unissex.`, intro: 'Inclui os unissex.' } });
  }
  let m = path.match(/^\/marca\/([a-z0-9-]+)$/);
  if (m) {
    const brand = brands().find((b) => slugify(b.name) === m[1]);
    return brand ? listing({ url, preset: { title: brand.name, brand: brand.name, description: `Perfumes ${brand.name} originais na ${name}.` } }) : null;
  }
  m = path.match(/^\/familia\/([a-z0-9-]+)$/);
  if (m) {
    const fam = families().find((x) => slugify(x.name) === m[1]);
    return fam ? listing({ url, preset: { title: `Família ${fam.name.toLowerCase()}`, family: fam.name, intro: FAMILY_TEXT[fam.name], description: `Perfumes da família olfativa ${fam.name.toLowerCase()}: ${FAMILY_TEXT[fam.name] ?? ''}` } }) : null;
  }
  return null;
}

export function brandsPage() {
  const list = brands();
  return layout({ title: 'Marcas', path: '/marcas', current: '/marcas', description: `Todas as marcas de perfume da ${settings().store_name}.`, body: html`<div class="wrap list">
<div class="list-h"><h1>Marcas</h1><p>${list.length} ${list.length === 1 ? 'marca' : 'marcas'}</p></div>
<ul class="index brands">${list.map((b) => html`<li><a href="/marca/${slugify(b.name)}"><b>${b.name}</b><span>${b.n} ${b.n === 1 ? 'produto' : 'produtos'}</span></a></li>`)}</ul></div>` });
}

export function familiesPage() {
  const list = families();
  return layout({ title: 'Famílias olfativas', path: '/familias', current: '/familias', description: 'Entenda as famílias olfativas e encontre o perfume com a sua cara.', body: html`<div class="wrap list">
<div class="list-h"><h1>Famílias olfativas</h1></div>
<p class="list-intro">A família olfativa diz o "jeitão" do perfume. Se você já gosta de um perfume, procure outros da mesma família.</p>
<ul class="index fam-index">${list.map((x) => html`<li><a href="/familia/${slugify(x.name)}"><b>${x.name}</b><span>${FAMILY_TEXT[x.name] ?? ''}</span><small>${x.n} ${x.n === 1 ? 'produto' : 'produtos'}</small></a></li>`)}</ul></div>` });
}

// ---------- Produto ----------
export function productPage(p) {
  const s = settings();
  const vs = variantsOf(p.id);
  const reviews = all('SELECT name, rating, text, created FROM reviews WHERE product_id = ? AND approved = 1 ORDER BY created DESC LIMIT 30', p.id);
  const related = listProducts({ category: p.category_slug, exclude: p.id, limit: 4 }).items;
  const path = `/p/${p.slug}`;
  const only = vs.length === 1;
  const firstFree = vs.find((v) => v.stock > 0)?.id;
  // Uma linha acima do nome: marca (link) e para quem. A família aparece em "Como é o cheiro".
  const kicker = [p.brand && html`<a href="/marca/${slugify(p.brand)}">${p.brand}</a>`, p.gender].filter(Boolean);
  return layout({
    title: p.name, description: `${p.name}${p.brand ? ` ${p.brand}` : ''} por ${brl(p.price)}. ${p.description}`, path, image: p.images[0], current: `/c/${p.category_slug}`, noindex: !p.active,
    jsonld: BASE_URL ? [{
      '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.description, image: p.images.map((i) => BASE_URL + i), sku: String(p.id),
      ...(p.brand && { brand: { '@type': 'Brand', name: p.brand } }),
      offers: { '@type': 'Offer', url: BASE_URL + path, priceCurrency: 'BRL', price: (p.price / 100).toFixed(2), availability: `https://schema.org/${p.stock ? 'InStock' : 'OutOfStock'}` },
      ...(p.rating_count > 0 && { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating.toFixed(1), reviewCount: p.rating_count } }),
    }] : [],
    body: html`<div class="wrap product" data-product="${p.id}">
<nav class="crumbs" aria-label="Você está em"><a href="/">Início</a><span aria-hidden="true">/</span><a href="/c/${p.category_slug}">${p.category}</a></nav>
<div class="pdp">
  <div class="gallery"><div class="pic big"><img id="foto" src="${p.images[0] ?? '/icone.svg'}" alt="${p.name}" width="800" height="800">${p.off > 0 && html`<span class="off">-${p.off}%</span>`}</div>
    ${p.images.length > 1 && html`<div class="thumbs">${p.images.map((src, i) => html`<button data-thumb="${src}" aria-label="Ver foto ${i + 1}" ${i === 0 && raw('aria-current="true"')}><img src="${src}" alt="" width="80" height="80"></button>`)}</div>`}</div>
  <div class="buy">
    ${kicker.length > 0 && html`<p class="brand">${kicker.map((k, i) => (i ? html` · ${k}` : k))}</p>`}<h1>${p.name}</h1>
    ${p.rating_count > 0 && html`<a class="to-reviews" href="#avaliacoes">${stars(p.rating, p.rating_count)}</a>`}
    <div data-price-box>${priceBlock(p.price, p.old_price, s, p.price_max > p.price)}</div>
    ${p.stock ? html`<form data-buy>
      <fieldset class="sizes"><legend>${only ? 'Tamanho' : 'Escolha o tamanho'}</legend>${vs.map((v) => {
        const price = v.price ?? p.price;
        const old = v.price == null ? p.old_price : v.old_price;
        return html`<label><input type="radio" name="v" value="${v.id}" data-stock="${v.stock}" data-price-html="${String(priceBlock(price, old, s))}" ${!v.stock && raw('disabled')} ${v.id === firstFree && raw('checked')}><span>${v.label}${!only && vs.some((x) => x.price != null) && html`<small>${brl(price)}</small>`}</span></label>`;
      })}</fieldset>
      <p class="stock-note" data-stock-note aria-live="polite"></p>
      <div class="buy-row"><label class="qty">Quantidade<select name="q">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => html`<option>${n}</option>`)}</select></label></div>
      <div class="buy-btns"><button class="btn gold" name="go" value="1">Comprar agora</button><button class="btn line">Adicionar ao carrinho</button></div>
    </form>` : html`<p class="soldout">Esgotado no momento</p>`}
    <div class="side-acts"><button data-fav="${p.id}" aria-pressed="false">${icon('heart')}<span>Favoritar</span></button><button data-share>${icon('share')}<span>Compartilhar</span></button>
      ${s.whatsapp && html`<a href="${waLink(`Olá! Tenho uma dúvida sobre: ${p.name}`)}" target="_blank" rel="noopener">${icon('whatsapp')}<span>Dúvidas? Fale no WhatsApp</span></a>`}</div>
    <form class="ship" data-ship="${p.price}"><label for="cep">Calcule o frete e o prazo</label><div><input id="cep" name="cep" inputmode="numeric" autocomplete="postal-code" placeholder="Seu CEP" maxlength="9" required><button class="btn line">Calcular</button></div><p aria-live="polite"></p></form>
    <ul class="promises"><li>${icon('back')} Devolva em até 7 dias depois de receber. <a href="/trocas-e-devolucoes">Como funciona</a></li><li>${icon('lock')} Pagamento processado pelo PagBank.</li></ul>
  </div>
</div>
${(p.notes || p.families.length > 0) && html`<section class="desc scent"><h2>Como é o cheiro</h2>
  ${p.families.length > 0 && html`<div class="fam-list">${p.families.map((f) => html`<a class="fam" href="/familia/${slugify(f)}"><b>${f}</b><span>${FAMILY_TEXT[f] ?? ''}</span></a>`)}</div>`}
  ${p.notes && html`<dl class="pyramid">${[['topo', 'Notas de saída', 'os primeiros minutos'], ['coracao', 'Notas de coração', 'depois de meia hora'], ['fundo', 'Notas de fundo', 'o que fica por horas']]
    .filter(([k]) => p.notes[k]?.length).map(([k, t, when]) => html`<div><dt>${t} <small>${when}</small></dt><dd>${p.notes[k].join(', ')}</dd></div>`)}</dl>`}
</section>`}
${p.description && html`<section class="desc"><h2>Sobre o produto</h2>${p.description.split(/\n{2,}/).map((t) => html`<p>${t.split('\n').flatMap((l, i) => i ? [raw('<br>'), l] : [l])}</p>`)}</section>`}
${reviews.length > 0 && html`<section class="reviews" id="avaliacoes"><h2>Avaliações</h2><ul>${reviews.map((r) => html`<li><span class="stars"><i aria-label="Nota ${r.rating} de 5">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</i></span>${r.text && html`<p>${r.text}</p>`}<small>${r.name}, compra verificada em ${new Date(r.created).toLocaleDateString('pt-BR')}</small></li>`)}</ul></section>`}
${related.length > 0 && html`<section class="shelf"><div class="shelf-h"><h2>Veja também</h2><a href="/c/${p.category_slug}">Ver todos</a></div>${grid(related)}</section>`}
</div>
${p.stock > 0 && html`<div class="buybar"><span>${p.price_max > p.price && html`<small>A partir de</small>`}<strong>${brl(p.price)}</strong>${cardTerms(p.price) && html`<small class="bar-pay">${cardTerms(p.price)}</small>`}</span><button class="btn gold" data-buybar>Comprar agora</button></div>`}` });
}

// ---------- Carrinho, finalização e favoritos ----------
// Botão escondido: o navegador mostra quando a compra dá erro, para o cliente terminar pelo WhatsApp.
const waHelp = () => settings().whatsapp && html`<a class="btn wa" data-wa-btn hidden href="${waLink('Olá! Tentei comprar pelo site e deu erro.')}" target="_blank" rel="noopener">${icon('whatsapp')} Compre pelo WhatsApp</a>`;

export const cartPage = () => layout({ title: 'Carrinho', path: '/carrinho', noindex: true, body: html`<div class="wrap cart" data-cart><h1>Carrinho</h1>${waHelp()}<div data-cart-body><p class="loading">Carregando seu carrinho</p></div></div>` });

export function checkoutPage() {
  const s = settings();
  const field = (name, label, attrs, cls = '', hint = '') => html`<label class="${cls}"><span>${label}${hint && html` <small>${hint}</small>`}</span><input name="${name}" ${raw(attrs)}></label>`;
  return layout({ title: 'Finalizar compra', path: '/checkout', noindex: true, bare: true, body: html`<div class="wrap checkout" data-checkout>
<h1 tabindex="-1" data-co-title>Finalizar compra</h1>
<form class="co" novalidate>
  <div class="co-main" data-review hidden>
    <div class="alerta" role="note"><b>Confira tudo antes de pagar</b><p>Um dado errado pode travar o pagamento, atrasar a entrega ou deixar você sem os avisos do pedido.</p></div>
    <div data-review-body></div>
  </div>
  <div class="co-main" data-fill>
    <section><h2>Seus dados</h2><div class="fields">
      ${field('name', 'Nome completo', 'required autocomplete="name" maxlength="100"', 'w2')}
      <div>${field('email', 'E-mail', 'type="email" required autocomplete="email" maxlength="120" aria-describedby="email-tip"', '', 'para avisos da entrega')}
        <div class="tip" id="email-tip" data-email-tip aria-live="polite"></div></div>
      ${field('phone', 'Celular com DDD', 'type="tel" required autocomplete="tel-national" inputmode="tel" maxlength="16" data-mask="phone"', '', 'para avisos da entrega')}
      ${field('cpf', 'CPF', 'required inputmode="numeric" maxlength="14" data-mask="cpf"', '', 'exigido para o pagamento')}
    </div></section>
    <section><h2>Entrega</h2><div class="fields">
      ${field('cep', 'CEP', 'required inputmode="numeric" autocomplete="postal-code" maxlength="9" data-mask="cep"')}
      <p class="addr-ok w2" data-addr hidden><span data-addr-text></span> <button type="button" class="link" data-addr-edit>Alterar</button></p>
      <div class="fields addr w2" data-addr-fields hidden>
        ${field('street', 'Rua', 'required autocomplete="address-line1" maxlength="120"', 'w2')}
        ${field('district', 'Bairro', 'required maxlength="80"')}
        ${field('city', 'Cidade', 'required autocomplete="address-level2" maxlength="80"')}
      </div>
      ${field('number', 'Número', 'required maxlength="20"')}
      <p class="compl-add" data-compl-add><button type="button" class="link" data-compl>+ Adicionar complemento</button></p>
      ${field('complement', 'Complemento', 'autocomplete="address-line2" maxlength="80" placeholder="Apto, bloco, casa"', 'w2', 'opcional')}
    </div></section>
    <section><h2>Pagamento</h2><div class="pay">
      <label><input type="radio" name="method" value="pix" checked><span><b>Pix</b><small>${s.pix_discount > 0 ? `${s.pix_discount}% de desconto. ` : ''}O QR Code aparece na próxima tela e vale por 30 minutos.</small></span></label>
      <label><input type="radio" name="method" value="cartao"><span><b>Cartão de crédito</b><small>${s.installments_max > 1 ? `Em até ${s.installments_max}x. ` : ''}Você digita os dados do cartão no site do PagBank.</small></span></label>
    </div></section>
  </div>
  <aside class="sum"><h2>Resumo</h2><div data-sum></div>
    <p class="form-err" role="alert"></p>${waHelp()}<button class="btn gold" type="submit">Conferir meus dados</button>
    <p class="fine">Ao continuar, você aceita os <a href="/termos">termos de uso</a> e a <a href="/privacidade">política de privacidade</a>.</p></aside>
</form></div>` });
}

export const favoritesPage = () => layout({ title: 'Favoritos', path: '/favoritos', noindex: true, body: html`<div class="wrap list" data-favs><div class="list-h"><h1>Favoritos</h1></div><div class="grid"></div>
<div class="empty" hidden><h2>Você ainda não tem favoritos</h2><p>Toque no coração de um produto para guardar aqui.</p><a class="btn dark" href="/ofertas">Ver ofertas</a></div></div>` });

export const trackPage = (error = '') => layout({ title: 'Acompanhar pedido', path: '/rastrear', body: html`<div class="wrap narrow"><h1>Acompanhar pedido</h1><p>Informe o número que aparece na tela do pedido e o e-mail usado na compra.</p>
<form class="track" method="post" action="/rastrear">${error && html`<p class="form-err" role="alert">${error}</p>`}<label>Número do pedido<input name="code" placeholder="LP-" required maxlength="12" autocapitalize="characters"></label><label>E-mail<input type="email" name="email" required autocomplete="email"></label><button class="btn dark">Ver pedido</button></form></div>` });

// ---------- Pedido ----------
export function orderPage(o) {
  const a = JSON.parse(o.address);
  const items = itemsOf(o.id);
  const reviewed = new Set(all('SELECT product_id FROM reviews WHERE order_id = ?', o.id).map((r) => r.product_id));
  const flow = ['pendente', 'pago', 'enviado', 'entregue'];
  const at = flow.indexOf(o.status);
  const heads = {
    pendente: o.method === 'pix' ? 'Falta pagar o Pix' : 'Falta pagar com o cartão', pago: 'Pagamento aprovado', enviado: 'Seu pedido está a caminho',
    entregue: 'Pedido entregue', cancelado: 'Pedido cancelado', reembolsado: 'Pedido reembolsado',
  };
  const date = (t) => new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
  return layout({ title: `Pedido ${o.code}`, path: '/pedido', noindex: true, body: html`<div class="wrap order" data-order="${o.token}" data-status="${o.status}">
<h1>${heads[o.status]}</h1><p>Pedido <b>${o.code}</b>, feito em ${date(o.created)}. Salve esta página ou guarde o número para acompanhar.</p>
${at >= 0 && html`<ol class="flow">${flow.map((f, i) => html`<li class="${i <= at ? 'done' : ''}" ${i === at && raw('aria-current="step"')}>${STATUS[f]}</li>`)}</ol>`}
<div class="order-grid"><div>
${o.status === 'pendente' && html`<section class="paybox">
  ${simulated ? html`<h2>Modo de teste</h2><p>Com a conta do PagBank ativada, ${o.method === 'pix' ? 'o QR Code do Pix aparece aqui' : 'o cliente é levado ao site do PagBank para digitar o cartão'}. Por enquanto, use o botão para simular a aprovação.</p><button class="btn dark" data-simulate>Simular pagamento aprovado</button>`
    : o.method === 'pix' ? html`<h2>Pague ${brl(o.total)} com Pix</h2><div class="pix">${o.pix_image && html`<img src="data:image/png;base64,${o.pix_image}" alt="QR Code do Pix" width="220" height="220">`}<div><p>Abra o aplicativo do seu banco, escolha Pix e leia o QR Code ou cole o código.</p><textarea readonly rows="4" aria-label="Código Pix">${o.pix_code}</textarea><button class="btn gold" data-copy>Copiar código Pix</button><p>Vale até ${date(o.expires)}. Esta página atualiza sozinha quando o pagamento cair.</p></div></div>`
      : html`<h2>Pague ${brl(o.total)} com cartão</h2><p>Você vai para o site do PagBank. O link vale até ${date(o.expires)}.</p><a class="btn gold" href="${o.payment_url}">Pagar no PagBank</a>`}
</section>`}
${o.status === 'pago' && html`<section><h2>Próximo passo</h2><p>A loja vai separar e enviar seu pedido. O prazo é de até ${o.shipping_days} dias úteis depois da aprovação.${emailReady && ` Mandamos a confirmação para ${o.email}, de pedidos@liquidaprime.com.br. Não chegou em alguns minutos? Olhe o lixo eletrônico e marque como "Não é lixo eletrônico".`}</p></section>`}
${o.status === 'cancelado' && html`<section><h2>O que aconteceu</h2><p>O pagamento não foi confirmado no prazo. Se você pagou, fale com a loja e informe o número do pedido.</p><a class="btn dark" href="/">Voltar às compras</a></section>`}
${o.tracking && html`<section><h2>Rastreamento</h2><p class="track-code">${o.tracking}</p></section>`}
<section><h2>Itens</h2><ul class="lines">${items.map((i) => html`<li><img src="${i.image || '/icone.svg'}" alt="" width="72" height="72"><div><b>${i.name}</b><span>${i.label}, ${i.qty} ${i.qty === 1 ? 'unidade' : 'unidades'}</span>
${o.status === 'entregue' && (reviewed.has(i.product_id) ? html`<span>Avaliação enviada. Obrigado!</span>` : html`<form class="rate" data-rate="${i.product_id}"><label>Nota<select name="rating">${[5, 4, 3, 2, 1].map((n) => html`<option value="${n}">${'★'.repeat(n)}</option>`)}</select></label><label>O que achou?<textarea name="text" maxlength="600" rows="2"></textarea></label><button class="btn line">Enviar avaliação</button></form>`)}</div><strong>${brl(i.price * i.qty)}</strong></li>`)}</ul></section>
</div><aside class="sum"><h2>Valores</h2><dl><div><dt>Produtos</dt><dd>${brl(o.subtotal)}</dd></div>${o.discount > 0 && html`<div><dt>Desconto</dt><dd>-${brl(o.discount)}</dd></div>`}<div><dt>Frete${o.shipping_service && ` (${o.shipping_service})`}</dt><dd>${o.shipping ? brl(o.shipping) : 'Grátis'}</dd></div><div class="tot"><dt>Total</dt><dd>${brl(o.total)}</dd></div></dl>
<h2>Entrega</h2><p>${o.name}<br>${a.street}, ${a.number}${a.complement && `, ${a.complement}`}<br>${a.district}, ${a.city}, ${a.uf}<br>CEP ${a.cep.replace(/(\d{5})/, '$1-')}</p>
${settings().whatsapp && html`<a class="btn line" href="${waLink(`Olá! Sou ${o.name.split(' ')[0]} e tenho uma dúvida sobre o pedido ${o.code}.`)}" target="_blank" rel="noopener">${icon('whatsapp')} Falar no WhatsApp</a>`}</aside></div></div>` });
}

// ---------- Textos institucionais ----------
const LEGAL_UPDATED = '17/12/2026'; // mude ao alterar termos, privacidade ou trocas
export function infoPage(slug) {
  const s = settings();
  const contact = html`<a href="${waLink('Olá! Preciso de ajuda.')}" target="_blank" rel="noopener">WhatsApp</a>${s.email && html` ou <a href="mailto:${s.email}">${s.email}</a>`}`;
  const seller = html`${s.legal_name || s.store_name}${s.cnpj && `, CNPJ ${s.cnpj}`}`;
  const names = { sp: 'São Paulo', sudeste: 'Rio de Janeiro, Minas Gerais e Espírito Santo', sul: 'Sul', centro: 'Centro-Oeste', nordeste: 'Nordeste', norte: 'Norte' };
  const P = {
    'sobre': ['Quem somos', html`<p>${s.about}</p><p>Fale com a gente por ${contact}.</p><h2>Siga a ${s.store_name}</h2>${socialButtons('dark')}`],
    'trocas-e-devolucoes': ['Trocas e devoluções', html`<h2>Desistência em 7 dias</h2><p>Você pode desistir da compra em até 7 dias corridos, contados do dia em que recebe o pedido, sem precisar explicar o motivo. É um direito garantido pelo artigo 49 do Código de Defesa do Consumidor. A loja paga o frete de volta e devolve tudo o que você pagou, inclusive o frete de entrega.</p>
      <h2>Como o produto deve voltar</h2><p>Perfume é um produto de uso pessoal. Por isso, pedimos que ele volte como chegou: sem uso, na caixa original e, nos frascos lacrados, com o plástico de fábrica. Ao receber, confira o lacre antes de abrir. Se ele chegar rompido, não abra e fale com a gente.</p>
      <h2>Chegou quebrado, vazando ou diferente do pedido</h2><p>Avise o quanto antes, de preferência com fotos. Você escolhe entre receber outro igual, trocar por outro produto ou receber o dinheiro de volta, sem custo de frete.</p>
      <h2>Defeito</h2><p>Para perfumes, body splash e hidratantes, avise em até 30 dias. O prazo conta da entrega ou, se o problema não era visível, do dia em que apareceu.</p>
      <h2>Como pedir</h2><p>Chame no ${contact} com o número do pedido. A loja envia as instruções e o código de postagem pago.</p>
      <h2>Quando o dinheiro volta</h2><ul><li><b>Pix:</b> devolvemos por Pix, na conta que fez o pagamento, em até 5 dias úteis depois de recebermos o produto.</li><li><b>Cartão:</b> pedimos o estorno ao PagBank no mesmo dia em que aprovamos a devolução. O valor aparece na fatura em até duas faturas, conforme o seu banco.</li></ul>`],
    'entrega-e-pagamento': ['Entrega e pagamento', html`<h2>Frete e prazo</h2><p>O prazo conta em dias úteis, depois da aprovação do pagamento.${s.free_shipping > 0 && ` O frete é grátis em compras a partir de ${brl(s.free_shipping)}.`}</p>
      ${freteReady() ? html`<p>O frete é calculado na hora pelos Correios, a partir do seu CEP e do peso dos produtos. No carrinho e na finalização da compra você escolhe entre PAC, SEDEX e, para pacotes pequenos, Mini Envios, vendo o preço e o prazo de cada um.</p>` : html`<table><thead><tr><th>Região</th><th>Frete</th><th>Prazo</th></tr></thead><tbody>${Object.entries(names).map(([k, n]) => html`<tr><td>${n}</td><td>${s.shipping[k].price ? brl(s.shipping[k].price) : 'Grátis'}</td><td>até ${s.shipping[k].days} dias úteis</td></tr>`)}</tbody></table>`}
      <h2>Pix</h2><p>O QR Code vale por 30 minutos.${s.pix_discount > 0 && ` Pagando com Pix você tem ${s.pix_discount}% de desconto.`} Se o prazo passar, o pedido é cancelado e nada é cobrado.</p>
      <h2>Cartão</h2><p>O pagamento acontece no site do PagBank${s.installments_max > 1 && `, em até ${s.installments_max}x no crédito`}. O valor das parcelas e os juros, se houver, aparecem lá antes de você confirmar. A loja não recebe os dados do seu cartão.</p>`],
    'privacidade': ['Política de privacidade', html`<h2>Quem cuida dos seus dados</h2><p>${seller} é a responsável pelos dados tratados neste site. Fale sobre privacidade pelo ${contact}.</p>
      <h2>O que coletamos e por quê</h2><ul><li>Nome, e-mail, celular, CPF e endereço, que você informa ao fechar o pedido: para cobrar, entregar, emitir nota e atender você.</li><li>Dados do pedido e do pagamento: para cumprir obrigações fiscais e para prevenir fraudes.</li><li>Não recebemos nem guardamos os dados do seu cartão. Eles são digitados no site do PagBank.</li></ul>
      <h2>Com quem compartilhamos</h2><ul><li>PagBank, que processa o pagamento.</li><li>SuperFrete, que recebe o CEP de entrega e o peso do pacote para calcular o frete, e os Correios ou a transportadora, que fazem a entrega.</li><li>ViaCEP, que recebe só o CEP para preencher o endereço.</li><li>Brevo, que envia os e-mails de confirmação e de envio do pedido (recebe seu nome, e-mail e os dados do pedido).</li><li>Se você nos chamar no WhatsApp, a conversa passa pelo aplicativo da Meta.</li></ul><p>Não vendemos seus dados.</p>
      <h2>Onde ficam guardados</h2><p>Em servidor contratado da Railway, que pode ficar fora do Brasil, com acesso protegido por senha e conexão segura (https).</p>
      <h2>Avaliações</h2><p>Se você avaliar um produto, a nota, o texto e o seu primeiro nome aparecem na página do produto.</p>
      <h2>O que fica no seu aparelho</h2><p>Carrinho, favoritos e produtos vistos ficam guardados no seu navegador. O site não usa cookies de publicidade nem de rastreamento.</p>
      <h2>Por quanto tempo</h2><p>Guardamos os dados do pedido pelo prazo que a lei fiscal exige (em geral, 5 anos). Depois, apagamos.</p>
      <h2>Seus direitos</h2><p>Pela Lei Geral de Proteção de Dados (LGPD), você pode pedir para saber quais dados temos, corrigir, apagar ou receber uma cópia deles. Respondemos em até 15 dias. Você também pode reclamar na Autoridade Nacional de Proteção de Dados (ANPD).</p>
      <h2>Mudanças</h2><p>Se esta política mudar, a data abaixo é atualizada. Última atualização: ${LEGAL_UPDATED}.</p>`],
    'termos': ['Termos de uso', html`<h2>Quem vende</h2><p>Este site é operado por ${seller}${s.address && `, ${s.address}`}. Contato: ${contact}.</p>
      <h2>Produtos</h2><p>Vendemos perfumes originais. As fotos são ilustrativas: a caixa e o frasco podem mudar conforme o lote do fabricante.</p>
      <h2>Preços</h2><p>Vale o preço mostrado ao fechar o pedido. O desconto do Pix vale só para pagamento com Pix. Se um preço aparecer com erro evidente (por exemplo, um perfume por R$ 1), a loja pode cancelar o pedido e devolver todo o valor pago.</p>
      <h2>Pagamento e reserva</h2><p>O pagamento é feito pelo PagBank, por Pix ou cartão. Os produtos ficam reservados enquanto o prazo de pagamento não vence (30 minutos no Pix e 60 minutos no cartão). Depois disso, o pedido é cancelado e nada é cobrado.</p>
      <h2>Pedidos e entrega</h2><p>O pedido é confirmado quando o pagamento é aprovado. O prazo de entrega conta em dias úteis a partir da aprovação. Se faltar um produto depois disso, você escolhe entre outro item ou o dinheiro de volta.</p>
      <h2>Trocas e devoluções</h2><p>Seguem a página <a href="/trocas-e-devolucoes">Trocas e devoluções</a> e o Código de Defesa do Consumidor.</p>
      <h2>Avaliações</h2><p>Só quem recebeu o produto pode avaliar. A loja pode deixar de publicar textos ofensivos ou que não falem do produto.</p>
      <h2>Marcas</h2><p>As marcas pertencem aos seus donos e aparecem apenas para identificar o que está à venda. A ${s.store_name} não é representante oficial das marcas.</p>
      <h2>Dúvidas e conflitos</h2><p>Fale primeiro com a gente. Se precisar, vale a lei brasileira e o foro da cidade onde você mora.</p>
      <p>Última atualização: ${LEGAL_UPDATED}.</p>`],
  };
  if (!Object.hasOwn(P, slug)) return null;
  const [title, body] = P[slug];
  return layout({ title, path: `/${slug}`, body: html`<article class="wrap narrow info"><h1>${title}</h1>${body}</article>` });
}
export const INFO = ['sobre', 'trocas-e-devolucoes', 'entrega-e-pagamento', 'privacidade', 'termos'];

export const messagePage = (title, message) => layout({ title, noindex: true, body: html`<div class="wrap empty"><h1>${title}</h1><p>${message}</p><a class="btn dark" href="/">Ir para o início</a></div>` });
