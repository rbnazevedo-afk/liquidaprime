# O que pode, o que não pode e o que já se sabe

## Pode (não muda o que o cliente vê)

**Fotos**
- Versão menor da mesma foto para lugares pequenos (cards, miniaturas), com `srcset` e `sizes`
  para o navegador escolher. A loja não tem pacote de imagem: gere as versões com o Chromium do
  Playwright (canvas, `toBlob('image/webp', 0.85)`) **fora da loja**, e grave o arquivo pronto em
  `public/catalogo/` (ex.: `aventus-400.webp`). Nada de redimensionar no servidor em tempo real.
- `width`/`height` em toda `<img>`; `loading="lazy"` só no que fica abaixo da primeira tela;
  `fetchpriority="high"` na foto principal da página do produto e na 1ª do pódio/lista;
  `decoding="async"` nas demais.
- Recomprimir uma foto pesada se a comparação visual continuar "igual".

**Fontes**
- Fonte de reserva com as mesmas medidas da Sofia Sans (`@font-face` local com `size-adjust`,
  `ascent-override`, `descent-override`), para o texto não pular quando a fonte carrega.
- Cortar caracteres que a loja não usa da fonte (subconjunto), se a comparação continuar igual.

**CSS e JS**
- Remover regra de `public/loja.css` que **nenhuma** página usa. Antes de apagar uma classe,
  procure em `src/` e `public/loja.js` (`grep -rn "nome-da-classe" src public`): classe montada
  por JS ou por texto (`'is-' + x`) conta como usada. Na dúvida, não apague.
- Remover código morto de `public/loja.js` (função que nada chama).
- Encurtar o CSS embutido (espaços, regras repetidas). O hash da CSP é recalculado sozinho em
  `src/assets.js`; não mexa nele à mão.

**Servidor e navegação**
- Cabeçalhos de cache dos arquivos fixos, compressão (brotli/gzip), `ETag`/304.
- Navegação mais rápida sem mudar a tela: pré-carregar a próxima página quando o dedo ou o mouse
  para sobre um link (regras de especulação do navegador, `<script type="speculationrules">`,
  liberado na CSP por hash, nunca por `unsafe-inline`). Só para vitrine: nunca `/carrinho`,
  `/checkout`, `/pedido`, `/api/`, `/admin`, `/webhooks`, links com `?` de ação.
- Deixar a página pronta para o "voltar" instantâneo do navegador (bfcache): sem `unload`, sem
  `no-store` em páginas da vitrine que não precisam.
- Página mais curta no HTML (menos elementos repetidos), desde que a aparência fique igual.

## Não pode

- Mudar layout, cores, textos, ordem, menu, filtros, quantidade de produtos por página, endereços,
  título, descrição, `canonical` ou dados estruturados (SEO).
- Mexer em preço, estoque, cupom, frete, carrinho, checkout, PagBank, webhook, e-mails, painel e login.
- Guardar em cache página com preço/estoque por mais tempo (o cliente veria preço velho).
- Afrouxar a CSP (`unsafe-inline`, `*`), tirar cabeçalho de segurança, escape `html```, CSRF.
- Pacotes de terceiros, CDN, Google Fonts, serviço de imagem externo.
- Juntar no main sem o ok do Ruben (publica a loja).

## Pendências já conhecidas (medição de 17/12/2026, site no ar)

Atualize esta lista quando resolver uma ou achar outra.

1. ~~Tela pula no celular~~ (resolvido 18/12): fontes de reserva "Sofia Sans Reserva" e "Sofia Cond Reserva"
   em `public/loja.css`, medidas tiradas comparando com Arial (Liberation Sans) no Chromium. Se a fonte
   da loja mudar, refaça as medidas (largura de um texto de amostra e ascent/descent com `measureText`).
2. ~~Fotos dos cards em 800 px~~ (resolvido 18/12 para o catálogo): `public/catalogo/<nome>-400.webp` +
   `srcset` em `card()` via `cardSrcset()` de `src/assets.js`. Foto nova no catálogo precisa da versão
   `-400` (gerar com canvas do Chromium, qualidade 0,85). Fotos enviadas pelo painel (`/fotos/`) seguem
   grandes: versão menor no envio mexe no painel e precisa do ok do Ruben. A comparação visual dá até
   ~0,12% de pixels diferentes nas bordas dos frascos (só o redimensionamento, invisível a olho nu).
3. **Logo do topo e do rodapé**: medido em 18/12, versões menores economizam só ~6 KB (2,5 + 3,6). Abaixo do mínimo; não vale.
4. **CSS único de 29 KB** embutido em toda página; cada página usa só 20 a 37% dele. Primeiro passo:
   achar regras que nenhuma página usa.
5. `/icone.svg` (foto de reserva) sai sem cache longo.
6. No carrinho (página curta), o logo do rodapé aparece na primeira tela com `loading="lazy"`.
7. ~~Navegação~~ (feito 18/12): regras de pré-carregamento (`SPECULATION` em `src/assets.js`, hash na CSP
   em `src/server.js`). Só vitrine. Só Chrome/Edge usam; Safari e Firefox ignoram sem erro. Se criar página
   nova de vitrine, acrescente o endereço na lista; nunca acrescente carrinho, checkout, pedido, painel ou API.
