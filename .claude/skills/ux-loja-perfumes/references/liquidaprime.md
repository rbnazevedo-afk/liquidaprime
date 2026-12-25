# LiquidaPrime: problemas conhecidos e decisões

Atualize este arquivo ao fim de cada rodada: marque o que foi resolvido (com o PR) e registre
decisões novas do Ruben. Decisão registrada aqui não se reabre sem ele pedir.

## Problemas já encontrados (17/12/2026)

Lista do Ruben, olhando o site no ar. "Código" diz o que foi conferido no repositório.

| # | Problema | Código (17/12) | Regra |
|---|---|---|---|
| 1 | Produto "Teste 2" (R$ 2,00) e marca "Teste" publicados | Dados de produção (painel). Decisão: fica no ar para a compra de teste do PagBank (ver respostas abaixo) | — |
| 2 | Home com 25 cards e só 17 produtos únicos | `home()` monta pódio + "Mais ofertas" + "Mais vendidos" + uma prateleira por categoria, sem evitar repetição | H4 |
| 3 | Pódio ocupa toda a primeira tela no celular | `.hero` com `.podium` de 3 produtos vem antes de tudo | H1, H2 |
| 4 | Menu com 10 itens, cortado no celular | `layout()` junta Ofertas, Mais vendidos, cada categoria, Masculinos, Femininos, Famílias olfativas, Marcas | N1, N2 |
| 5 | Filtros de marca, família e tamanho com escolha única e recolhidos no computador | `section()` em `listing()` usa `type="radio"`; `<details>` só abre se houver valor escolhido; `listProducts()` aceita um valor por filtro | F2, F5 |
| 6 | Card sem ml e "até 12x" sem valor da parcela | `card()` não mostra tamanho; `installments_free` padrão = 1, então `installmentText()` cai em "ou em até 12x no cartão" | C1, C2 |
| 7 | WhatsApp flutuante cobre nome de produto e favorito | `.wa-float` fixo no canto inferior direito; só some com a barra de compra ou o painel de filtros abertos | R5 |

Achados extras na leitura do código (17/12, ainda não conferidos no site no ar):
- Busca procura palavra por palavra com `LIKE` (`listProducts()`): não tolera erro de digitação
  (B3). Já procura em nome, marca, categoria, gênero, família, notas e descrição (`searchText()`).
- Busca sem resultado oferece só o WhatsApp; faltam categorias ou produtos populares (B5).
- Ordem atual dos filtros: categoria, para quem, marca, família, tamanho, preço, desconto (F1 pede
  gênero, marca, preço, família, tamanho, oferta).
- No celular o botão "Filtros" não fica fixo ao rolar, e o botão do painel diz "Ver produtos" sem
  a quantidade (F6).
- Foto que falha ao carregar não tem substituta (I4): só há `/icone.svg` quando o produto não tem foto.

## Como a loja é feita (o que limita as soluções)

- Node.js puro, sem pacotes; HTML montado no servidor (`src/pages.js`), pouco JavaScript no
  navegador (`public/loja.js`). Filtros são formulário GET: cada filtro vira parte da URL e a lista
  é uma página nova. Isso já preserva filtros na URL; o navegador costuma devolver a rolagem ao
  voltar, mas é preciso conferir (F7).
- CSS da vitrine vai dentro do HTML e é liberado na CSP por hash calculado sozinho
  (`src/assets.js`): pode mudar o CSS à vontade, sem mexer na CSP.
- Meta de abrir em até 2 s no 4G: evite imagens grandes novas, fontes externas e scripts pesados.
- Fotos do catálogo: imagens de divulgação das marcas, 800x800 webp, fundo claro, em
  `public/catalogo/`. Fotos novas entram pelo painel.
- Produção: https://www.liquidaprime.com.br, Railway, publica sozinha quando o `main` muda.

## Decisões do projeto que valem para UX

- Só perfumes: árabes, importados, nicho, body splash e hidratantes. Decants saíram em 17/12.
- Preço riscado "de" copiado da King of Parfums: o Ruben decidiu manter (17/12). Não remover nem
  questionar de novo.
- Pix com 10% de desconto (`pix_discount`). Parcelas sem juros dependem do PagBank: hoje
  `installments_free` = 1 (nenhuma sem juros) e `installments_max` = 12.
- Filtros no estilo Sephora (PR #17): no celular, botão preto "FILTROS" abre painel de baixo com
  seções que abrem e fecham e contagem por opção; no computador, coluna à esquerda.
- "Mais vendidos" usa o campo `sold` (ordem copiada da King), sem mostrar números.
- Em qualquer erro no carrinho ou checkout aparece "Finalizar pelo WhatsApp" (pedido do Ruben).
- WhatsApp não é automático: só botão wa.me.
- Unissex aparece em masculinos e femininos.
- Textos da loja em português do Brasil, no tom que já existe.

## Respostas do Ruben (17/12/2026)

- **Parcela no card:** enquanto não houver parcela sem juros configurada, o card mostra só a
  linha do preço no Pix (sem "até 12x").
- **Menu com 6 itens:** Masculinos, Femininos, Árabes, Nicho, Marcas e Ofertas. Famílias
  olfativas e body splash vão para a home e para os filtros.
- **Família olfativa no card:** FICA. É exceção à regra C1. Estrelas só aparecem quando houver
  avaliação real.
- **Produto "Teste" (R$ 2) e marca "Teste":** NÃO desativar. O Ruben vai usá-lo na compra de
  teste quando o PagBank estiver ligado. Não sugerir de novo; ignorar na auditoria até ele avisar.

## Histórico das rodadas

**Rodada 1 (17/12/2026), PR #20, aprovada pelo Ruben (as 5 propostas):**
1. Menu com 6 itens (problema 4). Abaixo de ~390 px rola para o lado com o fim esmaecido.
2. Card com ml e só a linha do Pix (problema 6).
3. Home sem pódio, atalhos de categoria na primeira tela, até 4 prateleiras sem repetir (problemas 2 e 3).
   Saiu "Vistos por você" (o navegador ainda guarda os vistos; o texto de privacidade cita isso).
4. Textos: título da home, selo do Pix, "Ver todos/Ver todas", produto ("Como é o cheiro",
   "Dúvidas? Fale no WhatsApp", avaliações) e busca sem resultado com marcas, WhatsApp e mais vendidos.
   Nomes das categorias no banco não mudaram (títulos das páginas = SEO); só os atalhos da home usam nomes curtos.
5. WhatsApp flutuante só aparece com 1400 px ou mais (problema 7); abaixo disso cobria os cards.

Ficaram para a rodada 2: filtros (problema 5: múltipla escolha, ordem, abertos no computador,
"Ver X produtos"), busca tolerante a erro de digitação (B3) e alinhamento de preços na grade (C3).

**Rodada 2 (18/12/2026), aprovada pelo Ruben (as 5 propostas):**
1. Busca tolerante a erro de digitação (B3): palavra que não existe no catálogo vira a mais parecida
   (`searchWords()` em `src/db.js`, 1 letra de diferença, 2 com 7+ letras); aviso "Mostrando resultados para".
2. Marca, família e tamanho com múltipla escolha (F2): `?marca=A&marca=B`, uma etiqueta por escolha.
   Categoria e "Para quem" seguem com escolha única.
3. Ordem dos filtros (F1): Para quem, Marca, Preço, Família, Tamanho, Categoria, Desconto. No computador
   as 3 primeiras abrem sozinhas (`data-wide`), listas longas rolam dentro da seção (F5).
4. Painel do celular com "Ver X produtos", recontando a cada escolha (F6).
5. Preço no pé do card: preços alinhados em cada linha da grade (C3).

Ideias para a rodada 3 (de outra conversa, não propostas ainda): tablet (600–900 px) com 3 cards por
linha; página do produto com foto e compra lado a lado no tablet; foto do produto acompanhando a
rolagem no computador.

**Rodada 4 (18/12/2026), PR #34, aprovada pelo Ruben (as 5 propostas):**
1. Página do produto e barra fixa sem "até 12x" sem valor (C2 vale também fora do card). `installmentText()` só devolve parcela sem juros com valor.
2. Produto: marca (link) e "para quem" numa linha acima do nome; saíram Para quem / Família / Marca embaixo do preço.
3. Seção Avaliações só aparece com avaliação aprovada.
4. Busca sem resultado e sem filtro escolhido: sem "0 produtos", filtros e ordenação (`bare` em `listing()`).
5. Home: as 4 fotos da primeira prateleira sem `loading="lazy"` (I3 no computador).

Ficaram para a próxima: aviso "Produto no carrinho" cobre texto no meio da tela; "Ver todos", migalhas e
"Como funciona" com toque menor que 44 px (R2); prateleiras com 3 perfumes deixam buraco na grade;
no celular a foto ocupa quase toda a 1ª tela do produto.

**Rodada 5 (21/12/2026), auditoria no site no ar (o site agora abre de dentro da nuvem; não precisa do Chrome):**
1. Sugestões da busca no celular na largura da tela (antes espremidas na largura do campo, nome em 3–4 linhas e preço cortado).
2. Campo "Buscar marca" dentro do filtro Marca quando há mais de 12 opções (eram 61 marcas para rolar). Sem `name`: não vai para o endereço.
3. Produto no celular: a barra fixa (preço, preço no Pix, "Comprar agora") aparece já ao abrir, sempre que os botões de compra estão fora da tela. Sem tamanho escolhido, a compra pede o tamanho e rola até ele.
4. Aviso "Produto no carrinho" no celular vira barra no pé da tela (antes caixa no meio do texto).
5. Toque de 44 px em "Ver todos", migalhas, "Como funciona" e "Remover" (área maior, desenho igual).
6. Página Marcas no celular em 2 colunas.
7. `/promocoes` sem perfume escolhido mostra as ofertas (antes "Nenhum perfume encontrado").

Visto e ok: sem rolagem lateral nas 5 larguras, um h1 por página, fotos com tamanho, home com 4 prateleiras sem
repetir, busca tolerante ("latafa" acha 23), filtros com "Ver X produtos", volta da lista no mesmo ponto.
Fora de UX (avisar o Ruben): buscas por perfumes famosos que a loja não tem ("Dior Sauvage", "212", "One Million") dão zero.
Ficou para depois: prateleiras com 3 perfumes deixam buraco na grade (não aconteceu no catálogo atual).

**Ícone "Meus pedidos" no topo (25/12/2026, pedido do Ruben):** caixa ao lado de Favoritos e Carrinho, também no celular, leva a `/rastrear`
(antes, no celular, só o link do rodapé). No celular a busca em repouso mostra só "Buscar"; ao tocar nela, os ícones saem e ela ocupa a linha.
Não esconder de novo. Área com login e histórico completo: ideia para depois, não pedida.
