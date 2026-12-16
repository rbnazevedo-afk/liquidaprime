// Páginas da loja, montadas no servidor para abrir rápido e aparecer no Google.
import { html, raw, jsonScript, brl } from './util.js';
import { all, settings, categories, listProducts, variantsOf } from './db.js';
import { STATUS, itemsOf } from './orders.js';
import { BASE_URL, simulated, PRODUCTION } from './payments.js';

const I = {
  trophy: '<path d="M7 3h10v2h4v3a5 5 0 0 1-4.600 5A5.500 5.500 0 0 1 13.500 15.300V18H17v3H7v-3h3.500v-2.700A5.500 5.500 0 0 1 7.600 13 5 5 0 0 1 3 8V5h4V3Zm0 4H5v1a3 3 0 0 0 2 2.800V7Zm12 0h-2v3.800A3 3 0 0 0 19 8V7Z" fill="currentColor"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 5 5"/>',
  cart: '<path d="M2.500 4H5l2.200 11h11l2.300-8H6"/><circle cx="9" cy="19.500" r="1.500"/><circle cx="17" cy="19.500" r="1.500"/>',
  heart: '<path d="M12 20S3.500 15 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2c0 6-8.500 11-8.500 11Z"/>',
  truck: '<path d="M2 6h12v10H2zM14 10h4l4 3.500V16h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="17.500" cy="18" r="2"/>',
  lock: '<rect x="4.500" y="10.500" width="15" height="10" rx="1.500"/><path d="M8 10.500V7a4 4 0 0 1 8 0v3.500"/>',
  back: '<path d="M4 9h11a5 5 0 0 1 0 10H8"/><path d="m8 5-4 4 4 4"/>',
  seal: '<path d="m12 2.500 2.600 2 3.300-.200.900 3.100 2.700 1.900-1.200 3.100 1.200 3.100-2.700 1.900-.900 3.100-3.300-.200-2.600 2-2.600-2-3.300.200-.900-3.100-2.700-1.900 1.200-3.100-1.200-3.100 2.700-1.900.900-3.100 3.300.200z"/><path d="m8.500 12 2.500 2.500 4.500-5"/>',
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
    ${s.whatsapp && html`<li><a href="${waLink('Olá! Vim pelo site.')}" target="_blank" rel="noopener">${icon('whatsapp')}<span>WhatsApp</span></a></li>`}
    ${NETWORKS.filter(([k]) => s[k]).map(([k, label]) => html`<li><a href="${s[k]}" target="_blank" rel="noopener">${icon(k)}<span>${label}</span></a></li>`)}
  </ul>`;
}

export const searchForm = (q = '') => html`<form class="search" action="/busca" role="search">
  <input type="search" name="q" value="${q}" placeholder="Buscar roupas, tênis e perfumes" aria-label="Buscar produtos" autocomplete="off" maxlength="80">
  <button aria-label="Buscar">${icon('search')}</button>
  <div class="suggest" hidden></div>
</form>`;

export function layout({ title, description, path = '/', image, body, q = '', noindex = false, jsonld = [], bare = false, current = '' }) {
  const s = settings();
  const full = title ? `${title} | ${s.store_name}` : `${s.store_name}: outlet de moda esportiva, tênis e perfumes`;
  const desc = description || s.about;
  const cats = categories().filter((c) => c.n > 0);
  return '<!doctype html>' + html`<html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${full}</title><meta name="description" content="${desc.slice(0, 160)}">
${noindex ? html`<meta name="robots" content="noindex">` : BASE_URL && html`<link rel="canonical" href="${BASE_URL}${path}">`}
<meta property="og:title" content="${full}"><meta property="og:description" content="${desc.slice(0, 160)}">
<meta property="og:type" content="website"><meta property="og:locale" content="pt_BR">
${BASE_URL && html`<meta property="og:url" content="${BASE_URL}${path}"><meta property="og:image" content="${BASE_URL}${image || '/icone.svg'}">`}
<meta name="theme-color" content="#000000"><link rel="icon" href="/icone.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sofia+Sans:wght@400;600;700&family=Sofia+Sans+Extra+Condensed:wght@700;800;900&display=swap">
<link rel="stylesheet" href="/loja.css">${jsonld.map((j) => jsonScript('application/ld+json', j))}
<script src="/loja.js" defer></script>
</head><body>
<a class="skip" href="#conteudo">Pular para o conteúdo</a>
${!PRODUCTION && simulated && html`<p class="testbar">Modo de teste: nada é cobrado</p>`}
<header class="top">
  <div class="wrap top-row">
    <a class="logo" href="/" aria-label="${s.store_name}, página inicial">${icon('trophy', 'logo-i')}<span>${s.store_name}</span></a>
    ${!bare && searchForm(q)}
    ${bare ? html`<span class="safe">${icon('lock')} Compra segura</span>` : html`<nav class="actions" aria-label="Sua conta">
      <a href="/rastrear">${icon('truck')}<span>Meu pedido</span></a>
      <a href="/favoritos">${icon('heart')}<span>Favoritos</span></a>
      <a href="/carrinho" class="cart-link">${icon('cart')}<span>Carrinho</span><b class="cart-n" hidden></b></a>
    </nav>`}
  </div>
  ${!bare && html`<nav class="cats" aria-label="Categorias"><div class="wrap">
    <a href="/ofertas" ${current === 'ofertas' && raw('aria-current="page"')}>Ofertas</a>
    ${cats.map((c) => html`<a href="/c/${c.slug}" ${current === c.slug && raw('aria-current="page"')}>${c.name}</a>`)}
    ${s.announcement && html`<p>${s.announcement}</p>`}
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
    <div class="foot-social"><h2>Siga a ${settings().store_name}</h2><p>Novidades e ofertas saem primeiro nas redes.</p>${socialButtons()}</div>
    <div><h3>Comprar</h3><ul><li><a href="/ofertas">Ofertas</a></li>${cats.map((c) => html`<li><a href="/c/${c.slug}">${c.name}</a></li>`)}</ul></div>
    <div><h3>Ajuda</h3><ul><li><a href="/rastrear">Acompanhar pedido</a></li><li><a href="/trocas-e-devolucoes">Trocas e devoluções</a></li><li><a href="/entrega-e-pagamento">Entrega e pagamento</a></li></ul></div>
    <div><h3>A loja</h3><ul><li><a href="/sobre">Quem somos</a></li><li><a href="/privacidade">Privacidade</a></li><li><a href="/termos">Termos de uso</a></li></ul></div>
  </div>${legalLine()}</div></footer>`;

// ---------- Peças ----------
export function installmentText(price) {
  const s = settings();
  const n = Math.min(s.installments_free, Math.floor(price / 500));
  if (n > 1) return `${n}x de ${brl(Math.ceil(price / n))} sem juros`;
  return s.installments_max > 1 ? `ou em até ${s.installments_max}x no cartão` : '';
}
const pixPrice = (price) => Math.round(price * (1 - settings().pix_discount / 100));

const stars = (r, n) => html`<span class="stars" aria-label="Nota ${r.toFixed(1).replace('.', ',')} de 5, ${n} ${n === 1 ? 'avaliação' : 'avaliações'}"><i aria-hidden="true">${'★'.repeat(Math.round(r))}${'☆'.repeat(5 - Math.round(r))}</i> (${n})</span>`;

export function card(p, eager = false) {
  const s = settings();
  return html`<article class="card${p.stock ? '' : ' out'}">
    <div class="pic"><img src="${p.images[0] ?? '/icone.svg'}" alt="" width="400" height="400" ${!eager && raw('loading="lazy"')}>
      ${p.off > 0 && html`<span class="off">-${p.off}%</span>`}
      <button class="fav" data-fav="${p.id}" aria-label="Favoritar ${p.name}" aria-pressed="false">${icon('heart')}</button></div>
    ${p.brand && html`<p class="brand">${p.brand}</p>`}
    <h3><a href="/p/${p.slug}">${p.name}</a></h3>
    ${p.rating_count > 0 && stars(p.rating, p.rating_count)}
    ${p.stock ? html`<p class="price">${p.off > 0 && html`<s>${brl(p.old_price)}</s>`}<strong>${brl(p.price)}</strong></p>
    <p class="terms">${s.pix_discount > 0 ? html`<b>${brl(pixPrice(p.price))} no Pix</b> ` : ''}${installmentText(p.price)}</p>` : html`<p class="soldout">Esgotado</p>`}
  </article>`;
}
export const grid = (items, eager = 0) => html`<div class="grid">${items.map((p, i) => card(p, i < eager))}</div>`;

// ---------- Início ----------
export function home() {
  const deals = listProducts({ offer: true, sort: 'desconto', limit: 11 }).items.filter((p) => p.stock);
  const podium = deals.length >= 3 ? deals.slice(0, 3) : [];
  const onPodium = new Set(podium.map((p) => p.id));
  const cats = categories().filter((c) => c.n > 0);
  const s = settings();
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
  <div class="hero-text"><h1>${podium.length ? 'Os maiores descontos no pódio' : 'Esporte e perfume por preço de outlet'}</h1>
    <p>Moda esportiva, tênis e perfumes importados, 100% originais, com preço de outlet.</p>
    ${cats.length > 0 && html`<a class="btn dark" href="${deals.length ? '/ofertas' : '/busca'}">${deals.length ? 'Ver todas as ofertas' : 'Ver produtos'}</a>`}</div>
  ${podium.length > 0 && html`<ol class="podium">${podium.map((p, i) => html`<li class="p${i + 1}">
    <a href="/p/${p.slug}"><span class="pod-pic"><img src="${p.images[0] ?? '/icone.svg'}" alt="" width="400" height="400"></span>
    <span class="step"><b class="place" aria-label="${i + 1}º lugar">${i + 1}</b><span class="pod-off">${p.off}% off</span><span class="pod-name">${p.name}</span><strong>${brl(p.price)}</strong></span></a></li>`)}</ol>`}
</div></section>
<section class="wrap facts"><ul>
  <li>${icon('seal')}<span><b>Produtos originais</b> de marcas conhecidas</span></li>
  <li>${icon('lock')}<span><b>Pix ou cartão</b> processados pelo Mercado Pago</span></li>
  <li>${icon('back')}<span><b>7 dias para devolver</b> depois de receber</span></li>
  <li>${icon('truck')}<span><b>Todo o Brasil</b>, com prazo calculado pelo CEP</span></li>
</ul></section>
${deals.length > podium.length && html`<section class="wrap shelf"><div class="shelf-h"><h2>Mais ofertas</h2><a href="/ofertas">Ver todas</a></div>${grid(deals.filter((p) => !onPodium.has(p.id)).slice(0, 4))}</section>`}
${!cats.length && html`<section class="wrap empty"><h2>A loja abre em breve</h2><p>Os primeiros produtos estão a caminho. Enquanto isso, fale com a gente ou siga as redes.</p>${s.whatsapp && html`<a class="btn dark" href="${waLink('Olá! Vim pelo site.')}" target="_blank" rel="noopener">Falar no WhatsApp</a>`}</section>`}
${cats.map((c) => {
    const items = listProducts({ category: c.slug, limit: 4 }).items;
    return html`<section class="wrap shelf"><div class="shelf-h"><h2>${c.name}</h2><a href="/c/${c.slug}">Ver tudo em ${c.name}</a></div>${grid(items)}</section>`;
  })}
<section class="wrap shelf" data-recent hidden><div class="shelf-h"><h2>Vistos por você</h2></div><div class="grid"></div></section>`,
  });
}

// ---------- Listagem com filtros ----------
const PAGE = 24;
const SORT_NAMES = { relevancia: 'Mais relevantes', menor: 'Menor preço', maior: 'Maior preço', desconto: 'Maior desconto', novos: 'Novidades' };
export function listing({ url, category, offer }) {
  const sp = url.searchParams;
  const q = (sp.get('q') ?? '').slice(0, 80);
  const money = (k) => { const n = Math.round(Number((sp.get(k) ?? '').replace(',', '.')) * 100); return n > 0 && n < 1e9 ? n : 0; };
  const f = {
    category: category?.slug ?? (sp.get('categoria') || undefined), q, offer: offer || sp.get('oferta') === '1',
    size: (sp.get('tamanho') ?? '').slice(0, 40) || undefined, min: money('de'), max: money('ate'),
    sort: Object.hasOwn(SORT_NAMES, sp.get('ordem') ?? '') ? sp.get('ordem') : offer ? 'desconto' : 'relevancia',
  };
  const page = Math.min(1000, Math.max(1, Math.floor(Number(sp.get('pagina'))) || 1));
  const { items, total } = listProducts({ ...f, limit: PAGE, offset: (page - 1) * PAGE });
  const pages = Math.ceil(total / PAGE);
  const title = category?.name ?? (offer ? 'Ofertas' : q ? `Resultados para "${q}"` : 'Todos os produtos');
  const sizes = all(`SELECT DISTINCT v.label FROM variants v JOIN products p ON p.id = v.product_id JOIN categories c ON c.id = p.category_id
    WHERE p.active = 1 AND v.stock > 0 AND (? = '' OR c.slug = ?) ORDER BY v.position, v.label LIMIT 40`, f.category ?? '', f.category ?? '').map((r) => r.label);
  const link = (n) => { const u = new URLSearchParams(sp); u.set('pagina', n); return `${url.pathname}?${u}`; };
  const filtered = f.size || f.min || f.max || (!offer && f.offer) || (!category && f.category);
  return layout({
    title: page > 1 ? `${title}, página ${page}` : title, path: url.pathname, q, noindex: Boolean(q || filtered), current: category?.slug ?? (offer ? 'ofertas' : ''),
    description: category && `${category.name} com preço de outlet na ${settings().store_name}. Pague com Pix ou cartão e receba em todo o Brasil.`,
    body: html`<div class="wrap list">
<div class="list-h"><h1>${title}</h1><p>${total} ${total === 1 ? 'produto' : 'produtos'}</p></div>
<form class="filters" method="get" data-filters>
  ${q && html`<input type="hidden" name="q" value="${q}">`}
  <label>Ordenar<select name="ordem">${Object.entries(SORT_NAMES).map(([k, v]) => html`<option value="${k}" ${f.sort === k && raw('selected')}>${v}</option>`)}</select></label>
  ${!category && html`<label>Categoria<select name="categoria"><option value="">Todas</option>${categories().map((c) => html`<option value="${c.slug}" ${f.category === c.slug && raw('selected')}>${c.name}</option>`)}</select></label>`}
  ${sizes.length > 0 && html`<label>Tamanho<select name="tamanho"><option value="">Todos</option>${sizes.map((l) => html`<option ${f.size === l && raw('selected')}>${l}</option>`)}</select></label>`}
  <fieldset><legend>Preço</legend><input name="de" inputmode="decimal" placeholder="De" aria-label="Preço mínimo" value="${f.min ? f.min / 100 : ''}"><input name="ate" inputmode="decimal" placeholder="Até" aria-label="Preço máximo" value="${f.max ? f.max / 100 : ''}"></fieldset>
  ${!offer && html`<label class="check"><input type="checkbox" name="oferta" value="1" ${f.offer && raw('checked')}> Só ofertas</label>`}
  <button class="btn line">Filtrar</button>${filtered && html`<a href="${url.pathname}${q ? `?q=${encodeURIComponent(q)}` : ''}">Limpar filtros</a>`}
</form>
${items.length ? grid(items, 4) : html`<div class="empty"><h2>Nenhum produto encontrado</h2><p>${filtered ? 'Tire algum filtro para ver mais opções.' : 'Tente outra palavra ou pergunte no WhatsApp: pode haver peças que ainda não estão no site.'}</p><a class="btn dark" href="${waLink(q ? `Olá! Vocês têm ${q}?` : 'Olá! Procuro um produto.')}" target="_blank" rel="noopener">Perguntar no WhatsApp</a></div>`}
${pages > 1 && html`<nav class="pages" aria-label="Páginas">${page > 1 && html`<a href="${link(page - 1)}">Anterior</a>`}<span>Página ${page} de ${pages}</span>${page < pages && html`<a href="${link(page + 1)}">Próxima</a>`}</nav>`}
</div>` });
}

// ---------- Produto ----------
export function productPage(p) {
  const s = settings();
  const vs = variantsOf(p.id);
  const reviews = all('SELECT name, rating, text, created FROM reviews WHERE product_id = ? AND approved = 1 ORDER BY created DESC LIMIT 30', p.id);
  const related = listProducts({ category: p.category_slug, exclude: p.id, limit: 4 }).items;
  const path = `/p/${p.slug}`;
  const only = vs.length === 1;
  return layout({
    title: p.name, description: `${p.name}${p.brand ? ` ${p.brand}` : ''} por ${brl(p.price)}. ${p.description}`, path, image: p.images[0], current: p.category_slug, noindex: !p.active,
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
    ${p.brand && html`<p class="brand">${p.brand}</p>`}<h1>${p.name}</h1>
    ${p.rating_count > 0 && html`<a class="to-reviews" href="#avaliacoes">${stars(p.rating, p.rating_count)}</a>`}
    <p class="price xl">${p.off > 0 && html`<s>${brl(p.old_price)}</s>`}<strong>${brl(p.price)}</strong></p>
    <p class="terms">${s.pix_discount > 0 && html`<b>${brl(pixPrice(p.price))} no Pix (${s.pix_discount}% de desconto)</b><br>`}${installmentText(p.price)}</p>
    ${p.stock ? html`<form data-buy>
      <fieldset class="sizes"><legend>${only ? 'Opção' : 'Escolha o tamanho'}</legend>${vs.map((v) => html`<label><input type="radio" name="v" value="${v.id}" data-stock="${v.stock}" ${!v.stock && raw('disabled')} ${only && raw('checked')}><span>${v.label}</span></label>`)}</fieldset>
      <p class="stock-note" data-stock-note aria-live="polite"></p>
      <div class="buy-row"><label class="qty">Quantidade<select name="q">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => html`<option>${n}</option>`)}</select></label></div>
      <div class="buy-btns"><button class="btn gold" name="go" value="1">Comprar agora</button><button class="btn line">Adicionar ao carrinho</button></div>
    </form>` : html`<p class="soldout">Esgotado no momento</p>`}
    <div class="side-acts"><button data-fav="${p.id}" aria-pressed="false">${icon('heart')}<span>Favoritar</span></button><button data-share>${icon('share')}<span>Compartilhar</span></button>
      ${s.whatsapp && html`<a href="${waLink(`Olá! Tenho uma dúvida sobre: ${p.name}`)}" target="_blank" rel="noopener">${icon('whatsapp')}<span>Tirar dúvida</span></a>`}</div>
    <form class="ship" data-ship="${p.price}"><label for="cep">Calcule o frete e o prazo</label><div><input id="cep" name="cep" inputmode="numeric" autocomplete="postal-code" placeholder="Seu CEP" maxlength="9" required><button class="btn line">Calcular</button></div><p aria-live="polite"></p></form>
    <ul class="promises"><li>${icon('back')} Devolva em até 7 dias depois de receber. <a href="/trocas-e-devolucoes">Como funciona</a></li><li>${icon('lock')} Pagamento processado pelo Mercado Pago.</li></ul>
  </div>
</div>
${p.description && html`<section class="desc"><h2>Sobre o produto</h2>${p.description.split(/\n{2,}/).map((t) => html`<p>${t.split('\n').flatMap((l, i) => i ? [raw('<br>'), l] : [l])}</p>`)}</section>`}
<section class="reviews" id="avaliacoes"><h2>Avaliações</h2>${reviews.length ? html`<ul>${reviews.map((r) => html`<li><span class="stars"><i aria-label="Nota ${r.rating} de 5">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</i></span>${r.text && html`<p>${r.text}</p>`}<small>${r.name}, compra verificada em ${new Date(r.created).toLocaleDateString('pt-BR')}</small></li>`)}</ul>` : html`<p>Ninguém avaliou ainda. Só quem comprou e recebeu o produto pode avaliar.</p>`}</section>
${related.length > 0 && html`<section class="shelf"><div class="shelf-h"><h2>Veja também</h2><a href="/c/${p.category_slug}">Ver tudo em ${p.category}</a></div>${grid(related)}</section>`}
</div>
${p.stock > 0 && html`<div class="buybar"><span><strong>${brl(p.price)}</strong><small>${installmentText(p.price)}</small></span><button class="btn gold" data-buybar>Comprar agora</button></div>`}` });
}

// ---------- Carrinho, finalização e favoritos ----------
export const cartPage = () => layout({ title: 'Carrinho', path: '/carrinho', noindex: true, body: html`<div class="wrap cart" data-cart><h1>Carrinho</h1><div data-cart-body><p class="loading">Carregando seu carrinho</p></div></div>` });

export function checkoutPage() {
  const s = settings();
  const field = (name, label, attrs, cls = '') => html`<label class="${cls}">${label}<input name="${name}" ${raw(attrs)}></label>`;
  return layout({ title: 'Finalizar compra', path: '/checkout', noindex: true, bare: true, body: html`<div class="wrap checkout" data-checkout>
<h1>Finalizar compra</h1>
<form class="co" novalidate>
  <div class="co-main">
    <section><h2>Seus dados</h2><div class="fields">
      ${field('name', 'Nome completo', 'required autocomplete="name" maxlength="100"', 'w2')}
      ${field('email', 'E-mail', 'type="email" required autocomplete="email" maxlength="120"')}
      ${field('phone', 'Celular com DDD', 'type="tel" required autocomplete="tel-national" inputmode="tel" maxlength="16" data-mask="phone"')}
      ${field('cpf', 'CPF', 'required inputmode="numeric" maxlength="14" data-mask="cpf"')}
    </div></section>
    <section><h2>Entrega</h2><div class="fields">
      ${field('cep', 'CEP', 'required inputmode="numeric" autocomplete="postal-code" maxlength="9" data-mask="cep"')}
      ${field('street', 'Rua', 'required autocomplete="address-line1" maxlength="120"', 'w2')}
      ${field('number', 'Número', 'required maxlength="20"')}
      ${field('complement', 'Complemento (opcional)', 'autocomplete="address-line2" maxlength="80"')}
      ${field('district', 'Bairro', 'required maxlength="80"')}
      ${field('city', 'Cidade', 'required autocomplete="address-level2" maxlength="80"')}
    </div></section>
    <section><h2>Pagamento</h2><div class="pay">
      <label><input type="radio" name="method" value="pix" checked><span><b>Pix</b><small>${s.pix_discount > 0 ? `${s.pix_discount}% de desconto. ` : ''}O QR Code aparece na próxima tela e vale por 30 minutos.</small></span></label>
      <label><input type="radio" name="method" value="cartao"><span><b>Cartão de crédito ou débito</b><small>${s.installments_max > 1 ? `Crédito em até ${s.installments_max}x. ` : ''}Você digita os dados do cartão no site do Mercado Pago.</small></span></label>
    </div></section>
  </div>
  <aside class="sum"><h2>Resumo</h2><div data-sum></div>
    <p class="form-err" role="alert"></p><button class="btn gold" type="submit">Pagar com Pix</button>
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
  ${simulated ? html`<h2>Modo de teste</h2><p>Com a conta do Mercado Pago ativada, ${o.method === 'pix' ? 'o QR Code do Pix aparece aqui' : 'o cliente é levado ao site do Mercado Pago para digitar o cartão'}. Por enquanto, use o botão para simular a aprovação.</p><button class="btn dark" data-simulate>Simular pagamento aprovado</button>`
    : o.method === 'pix' ? html`<h2>Pague ${brl(o.total)} com Pix</h2><div class="pix">${o.pix_image && html`<img src="data:image/png;base64,${o.pix_image}" alt="QR Code do Pix" width="220" height="220">`}<div><p>Abra o aplicativo do seu banco, escolha Pix e leia o QR Code ou cole o código.</p><textarea readonly rows="4" aria-label="Código Pix">${o.pix_code}</textarea><button class="btn gold" data-copy>Copiar código Pix</button><p>Vale até ${date(o.expires)}. Esta página atualiza sozinha quando o pagamento cair.</p></div></div>`
      : html`<h2>Pague ${brl(o.total)} com cartão</h2><p>Você vai para o site do Mercado Pago. O link vale até ${date(o.expires)}.</p><a class="btn gold" href="${o.payment_url}">Pagar no Mercado Pago</a>`}
</section>`}
${o.status === 'pago' && html`<section><h2>Próximo passo</h2><p>A loja vai separar e enviar seu pedido. O prazo é de até ${o.shipping_days} dias úteis depois da aprovação.</p></section>`}
${o.status === 'cancelado' && html`<section><h2>O que aconteceu</h2><p>O pagamento não foi confirmado no prazo. Se você pagou, fale com a loja e informe o número do pedido.</p><a class="btn dark" href="/">Voltar às compras</a></section>`}
${o.tracking && html`<section><h2>Rastreamento</h2><p class="track-code">${o.tracking}</p></section>`}
<section><h2>Itens</h2><ul class="lines">${items.map((i) => html`<li><img src="${i.image || '/icone.svg'}" alt="" width="72" height="72"><div><b>${i.name}</b><span>${i.label}, ${i.qty} ${i.qty === 1 ? 'unidade' : 'unidades'}</span>
${o.status === 'entregue' && (reviewed.has(i.product_id) ? html`<span>Avaliação enviada. Obrigado!</span>` : html`<form class="rate" data-rate="${i.product_id}"><label>Nota<select name="rating">${[5, 4, 3, 2, 1].map((n) => html`<option value="${n}">${'★'.repeat(n)}</option>`)}</select></label><label>O que achou?<textarea name="text" maxlength="600" rows="2"></textarea></label><button class="btn line">Enviar avaliação</button></form>`)}</div><strong>${brl(i.price * i.qty)}</strong></li>`)}</ul></section>
</div><aside class="sum"><h2>Valores</h2><dl><div><dt>Produtos</dt><dd>${brl(o.subtotal)}</dd></div>${o.discount > 0 && html`<div><dt>Desconto</dt><dd>-${brl(o.discount)}</dd></div>`}<div><dt>Frete</dt><dd>${o.shipping ? brl(o.shipping) : 'Grátis'}</dd></div><div class="tot"><dt>Total</dt><dd>${brl(o.total)}</dd></div></dl>
<h2>Entrega</h2><p>${o.name}<br>${a.street}, ${a.number}${a.complement && `, ${a.complement}`}<br>${a.district}, ${a.city}, ${a.uf}<br>CEP ${a.cep.replace(/(\d{5})/, '$1-')}</p>
${settings().whatsapp && html`<a class="btn line" href="${waLink(`Olá! Preciso de ajuda com o pedido ${o.code}.`)}" target="_blank" rel="noopener">${icon('whatsapp')} Ajuda com este pedido</a>`}</aside></div></div>` });
}

// ---------- Textos institucionais ----------
export function infoPage(slug) {
  const s = settings();
  const contact = html`<a href="${waLink('Olá! Preciso de ajuda.')}" target="_blank" rel="noopener">WhatsApp</a>${s.email && html` ou <a href="mailto:${s.email}">${s.email}</a>`}`;
  const names = { sp: 'São Paulo', sudeste: 'Rio de Janeiro, Minas Gerais e Espírito Santo', sul: 'Sul', centro: 'Centro-Oeste', nordeste: 'Nordeste', norte: 'Norte' };
  const P = {
    'sobre': ['Quem somos', html`<p>${s.about}</p><p>Fale com a gente por ${contact}.</p>${socialButtons('dark')}`],
    'trocas-e-devolucoes': ['Trocas e devoluções', html`<h2>Desistência em 7 dias</h2><p>Você pode desistir da compra em até 7 dias corridos depois de receber, sem explicar o motivo. Devolvemos tudo o que você pagou, inclusive o frete. É um direito garantido pelo artigo 49 do Código de Defesa do Consumidor.</p>
      <h2>Produto com defeito</h2><p>Avise em até 30 dias para produtos não duráveis, como perfumes, ou 90 dias para duráveis, como roupas e tênis. O prazo conta da entrega ou, se o defeito não era visível, do dia em que apareceu.</p>
      <h2>Como pedir</h2><p>Chame no ${contact} com o número do pedido. A loja explica como enviar o produto de volta. O valor volta pelo mesmo meio de pagamento.</p>`],
    'entrega-e-pagamento': ['Entrega e pagamento', html`<h2>Frete e prazo</h2><p>O prazo conta em dias úteis, depois da aprovação do pagamento.${s.free_shipping > 0 && ` O frete é grátis em compras a partir de ${brl(s.free_shipping)}.`}</p>
      <table><thead><tr><th>Região</th><th>Frete</th><th>Prazo</th></tr></thead><tbody>${Object.entries(names).map(([k, n]) => html`<tr><td>${n}</td><td>${s.shipping[k].price ? brl(s.shipping[k].price) : 'Grátis'}</td><td>até ${s.shipping[k].days} dias úteis</td></tr>`)}</tbody></table>
      <h2>Pix</h2><p>O QR Code vale por 30 minutos.${s.pix_discount > 0 && ` Pagando com Pix você tem ${s.pix_discount}% de desconto.`} Se o prazo passar, o pedido é cancelado e nada é cobrado.</p>
      <h2>Cartão</h2><p>O pagamento acontece no site do Mercado Pago${s.installments_max > 1 && `, em até ${s.installments_max}x no crédito`}. O valor das parcelas e os juros, se houver, aparecem lá antes de você confirmar. A loja não recebe os dados do seu cartão.</p>`],
    'privacidade': ['Política de privacidade', html`<h2>O que coletamos</h2><p>Nome, e-mail, celular, CPF e endereço, informados por você ao fechar um pedido. Usamos esses dados para cobrar, emitir nota, entregar e atender você.</p>
      <h2>Com quem compartilhamos</h2><p>Com o Mercado Pago, que processa o pagamento, e com a transportadora, que faz a entrega. O CEP é consultado no serviço ViaCEP para preencher o endereço. As fontes do site são carregadas do Google, que recebe o endereço IP do seu aparelho. Não vendemos seus dados.</p>
      <h2>O que fica no seu aparelho</h2><p>Carrinho, favoritos e produtos vistos ficam guardados no seu navegador. O site não usa cookies de publicidade nem de rastreamento.</p>
      <h2>Seus direitos</h2><p>Pela Lei Geral de Proteção de Dados (LGPD), você pode pedir acesso, correção ou exclusão dos seus dados por ${contact}. Dados de compras podem ser mantidos pelo prazo que a lei fiscal exige.</p>`],
    'termos': ['Termos de uso', html`<h2>Quem vende</h2><p>Este site é operado por ${s.legal_name || s.store_name}${s.cnpj && `, CNPJ ${s.cnpj}`}${s.address && `, ${s.address}`}.</p>
      <h2>Preços e estoque</h2><p>Vale o preço mostrado ao fechar o pedido. Os produtos ficam reservados para você enquanto o prazo de pagamento não vence.</p>
      <h2>Pedidos</h2><p>O pedido é confirmado quando o pagamento é aprovado. Se faltar um produto depois disso, você escolhe entre outro item ou o dinheiro de volta.</p>
      <h2>Marcas</h2><p>As marcas dos produtos pertencem aos seus donos e aparecem apenas para identificar o que está à venda.</p>`],
  };
  if (!Object.hasOwn(P, slug)) return null;
  const [title, body] = P[slug];
  return layout({ title, path: `/${slug}`, body: html`<article class="wrap narrow info"><h1>${title}</h1>${body}</article>` });
}
export const INFO = ['sobre', 'trocas-e-devolucoes', 'entrega-e-pagamento', 'privacidade', 'termos'];

export const messagePage = (title, message) => layout({ title, noindex: true, body: html`<div class="wrap empty"><h1>${title}</h1><p>${message}</p><a class="btn dark" href="/">Ir para o início</a></div>` });
