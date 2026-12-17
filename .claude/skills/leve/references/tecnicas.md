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

1. **Tela pula no celular** (CLS 0,23 a 0,32 em Masculinos, Mais vendidos e Produto; meta 0,1).
   No computador chegou a 0,7 em uma medição. Elementos: `header.top`, `main`, `footer.foot`, cards.
   Causa provável: troca da fonte de reserva pela Sofia Sans (`font-display: swap`) muda a largura do
   texto. Solução provável: fonte de reserva com medidas iguais (ver "Fontes").
2. **Fotos dos cards em 800 px** mostradas em ~118 px (celular) e ~300 px (computador): cada card
   baixa 3 a 4 vezes mais que o necessário. Solução: versão de 400 px do catálogo + `srcset`.
   Fotos enviadas pelo painel (pasta `/fotos/`) também são grandes; uma versão menor no envio
   mexe no painel e precisa do ok do Ruben antes.
3. **Logo do topo** em 192 px para 56 px na tela; **logo do rodapé** 364 px para 144 px. Ganho pequeno (~15 KB).
4. **CSS único de 29 KB** embutido em toda página; cada página usa só 20 a 37% dele. Primeiro passo:
   achar regras que nenhuma página usa.
5. `/icone.svg` (foto de reserva) sai sem cache longo.
6. No carrinho (página curta), o logo do rodapé aparece na primeira tela com `loading="lazy"`.
