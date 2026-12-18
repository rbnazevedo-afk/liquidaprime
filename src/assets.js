// Arquivos de public/ lidos uma vez ao ligar a loja, com uma "versão" (hash) para o
// navegador guardar em cache sem risco de usar arquivo velho depois de uma atualização.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const PUBLIC_DIR = join(import.meta.dirname, '..', 'public');
const hash = (data, enc = 'hex') => createHash('sha256').update(data).digest(enc);

const files = new Map();
for (const name of ['loja.css', 'loja.js', 'admin.css', 'admin.js', 'icone.svg', 'icone.png', 'logo-topo.webp', 'logo.webp', 'logo-compartilhar.jpg', 'fontes/sofia-sans.woff2', 'fontes/sofia-sans-extra-condensed.woff2']) {
  const data = readFileSync(join(PUBLIC_DIR, name));
  files.set('/' + name, { data, version: hash(data).slice(0, 10) });
}

export const staticFile = (path) => files.get(path);

// Endereço com versão: /loja.js?v=abc123
export const asset = (path) => `${path}?v=${files.get(path).version}`;

// O CSS da vitrine vai dentro do HTML: o celular desenha a página sem esperar outro arquivo.
export const STORE_CSS = files.get('/loja.css').data.toString('utf8');
// Hash exigido pela política de segurança (CSP) para aceitar esse <style> e nenhum outro.
export const STORE_CSS_HASH = `'sha256-${hash(STORE_CSS, 'base64')}'`;

export const FONTS = ['/fontes/sofia-sans.woff2', '/fontes/sofia-sans-extra-condensed.woff2'];

// Fotos do catálogo com versão de 400 px (public/catalogo/<nome>-400.webp, skill /leve): os cards
// pedem a menor e o navegador só baixa a de 800 px quando a tela precisa (computador com tela de alta definição).
const CATALOGO_DIR = join(PUBLIC_DIR, 'catalogo');
const SMALL = new Set(readdirSync(CATALOGO_DIR).filter((f) => f.endsWith('-400.webp')).map((f) => `/catalogo/${f.replace('-400.webp', '.webp')}`));
export const cardSrcset = (src) => (SMALL.has(src) ? `${src.replace(/\.webp$/, '-400.webp')} 400w, ${src} 800w` : '');

// Navegação mais rápida (skill /leve): quando o dedo ou o mouse para sobre um link da vitrine, o navegador
// já baixa a próxima página. Só páginas de vitrine (nada de carrinho, checkout, pedido, painel ou API).
// Vai dentro do HTML e é liberado na CSP pelo hash, como o CSS.
export const SPECULATION = JSON.stringify({
  prefetch: [{
    where: { or: ['/', '/p/*', '/c/*', '/marca/*', '/familia/*', '/masculinos', '/femininos', '/mais-vendidos', '/ofertas', '/marcas', '/familias', '/busca'].map((href_matches) => ({ href_matches })) },
    eagerness: 'moderate',
  }],
});
export const SPECULATION_HASH = `'sha256-${hash(SPECULATION, 'base64')}'`;
