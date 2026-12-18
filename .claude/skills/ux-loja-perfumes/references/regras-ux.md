# Regras de UX da LiquidaPrime

Cada regra tem um **critério verificável** (dá para dizer passa / não passa olhando a tela ou o
código) e a **fonte**. Onde a fonte é "decisão do Ruben", a regra vem do pedido dele de 17/12/2026
e não de pesquisa. Números citados foram lidos nas páginas das fontes em 17/12/2026.

Sobre as fontes:
- Baymard Institute publica resumos gratuitos; o detalhe de várias diretrizes é pago. Só foi usado
  o que estava aberto. Onde o conteúdo era pago, está marcado "não verificado".
- Alguns artigos são antigos (NN/g de 2015 e 2016). Valem como princípio; os números podem ter mudado.

## H. Home

**H1. Uma mensagem principal.** Critério: a primeira tela tem um só título (h1) e no máximo um
botão de destaque. Fonte: decisão do Ruben.

**H2. Celular: busca, categorias e começo dos produtos na primeira tela.** Critério: em 360 e
390 px de largura (altura 800), sem rolar, aparecem o campo de busca, ao menos parte do menu de
categorias e o topo de ao menos um card de produto. Fonte: decisão do Ruben; apoio: Baymard
relata que 70% dos usuários de celular rolam a home para "ter uma visão geral" do catálogo e que
42% das homes de celular podem passar ideia errada do que a loja vende
([Baymard, mobile homepage](https://baymard.com/blog/mobile-homepage-usability)).

**H3. Representar as categorias.** Critério: ao menos 30–40% das categorias principais aparecem
na home, direto ou por link. Fonte: regra prática da Baymard no mesmo artigo acima.

**H4. No máximo 4 seções de produtos, sem repetir produto.** Critério: contar as prateleiras com
cards; nenhum produto aparece em duas delas. Fonte: decisão do Ruben (princípio "menos elementos").

**H5. Selos de confiança antes dos produtos.** Critério: a faixa de selos (100% originais,
satisfação garantida desde 2015, desconto no Pix, 7 dias para devolver) fica logo abaixo do
título da home, antes da primeira prateleira, em uma linha no computador e compacta (2x2) no
celular, sem tirar o topo do primeiro card da primeira tela (H2). Selo no meio ou no fim da
página quase não é visto: o cliente precisa da garantia antes de olhar preço. Fonte: decisão do
Ruben (18/12/2026).

## N. Navegação

**N1. Até 6 itens principais no menu.** Critério: o menu de categorias tem no máximo 6 links.
Fonte: decisão do Ruben; apoio: NN/g recomenda navegação visível quando há poucas opções no topo
("4-5 top-level choices") ([NN/g, navegação no celular](https://www.nngroup.com/articles/find-navigation-mobile-even-hamburger/)).

**N2. Nada cortado sem aviso no celular.** Critério: em 360 px, se o menu rola para o lado, há
sinal visível de que há mais (item cortado pela metade, seta ou sombra); nenhum texto de item
aparece cortado no meio sem esse sinal. Fonte: decisão do Ruben; apoio: NN/g pede que menus
escondidos tenham rótulo visível e cara de tocável (mesmo artigo).

## B. Busca

**B1. Busca sempre visível.** Critério: o campo de busca aparece no topo de todas as páginas da
vitrine, em todas as larguras, sem precisar tocar num ícone. Fonte: decisão do Ruben.

**B2. Autocompletar.** Critério: ao digitar 2 letras ou mais, aparecem sugestões de produto;
setas e Esc funcionam. Fonte: decisão do Ruben.

**B3. Tolerar erro de digitação.** Critério: buscar "latafa", "lataffa", "asad", "dior sauvag"
encontra o produto certo. Fonte: Baymard: 69% dos sites não dão sugestões para termos com
pequeno erro de digitação, e o problema é pior no celular
([Baymard, erros de digitação](https://baymard.com/blog/offer-autocomplete-suggestions-for-misspellings)).

**B4. Buscar por nome, marca e nota.** Critério: "baunilha", "oud", "lattafa" e um nome de
produto trazem resultado. Fonte: decisão do Ruben.

**B5. Resultado vazio sugere alternativas.** Critério: a tela sem resultado mostra ao menos dois
destes: categorias, buscas parecidas, produtos populares, contato (WhatsApp). Fonte: Baymard:
50% dos sites não oferecem caminhos para sair de uma busca sem resultado; dicas de busca sozinhas
não bastam ([Baymard, "sem resultados"](https://baymard.com/research-articles/no-results-page)).

## F. Filtros

**F1. Ordem.** Critério: gênero, marca, preço, família olfativa, tamanho, em oferta.
Fonte: decisão do Ruben.

**F2. Múltipla escolha em marca, família e tamanho.** Critério: dá para marcar duas marcas ao
mesmo tempo (caixas de seleção, não bolinhas); dentro do mesmo filtro vale "ou", entre filtros
vale "e". Fonte: Baymard: 15% dos sites não deixam combinar valores do mesmo filtro; recomenda
"OU" dentro do tipo e caixas de seleção
([Baymard, valores múltiplos](https://baymard.com/blog/allow-applying-of-multiple-filter-values)).

**F3. Quantidade por opção.** Critério: cada opção mostra quantos produtos tem; opções com zero
somem (a não ser que estejam escolhidas). Fonte: decisão do Ruben.

**F4. Filtros aplicados visíveis e removíveis.** Critério: acima da lista, etiquetas com cada
filtro escolhido, cada uma com X que tira só aquele, e "Limpar tudo". Fonte: Baymard: 28% dos
sites não mostram um resumo dos filtros aplicados; no celular é pior porque os filtros ficam
escondidos ([Baymard, filtros aplicados](https://baymard.com/blog/how-to-design-applied-filters)).

**F5. Computador: coluna lateral, principais abertos.** Critério: em 1280 px, filtros à
esquerda; ao menos gênero, marca e preço já abertos. Fonte: decisão do Ruben.

**F6. Celular: botão fixo, painel e "Ver X produtos".** Critério: em 390 px o botão de filtros
fica visível ao rolar; o painel aplica só no botão, e o botão diz quantos produtos vai mostrar.
Fonte: NN/g recomenda aplicar em lote com botão no celular e manter visível o total de
resultados no painel ([NN/g, aplicar filtros](https://www.nngroup.com/articles/applying-filters/);
[NN/g, filtros no celular](https://www.nngroup.com/articles/mobile-faceted-search/)). Baymard tem
diretriz sobre botão "Aplicar" no celular, mas o conteúdo é pago: não verificado.

**F7. Filtro na URL e volta ao mesmo ponto.** Critério: copiar a URL com filtros e abrir em
outra aba mostra a mesma lista; abrir um produto e voltar mantém filtros e posição da rolagem.
Fonte: Baymard: 13% dos sites voltam ao topo da lista ao sair do produto
([Baymard, voltar ao mesmo lugar](https://baymard.com/blog/return-same-place)); NN/g: "salve a
posição da rolagem quase sempre" na mesma sessão
([NN/g, posição da rolagem](https://www.nngroup.com/articles/saving-scroll-position/)).

## C. Card do produto

**C1. Só o essencial.** Critério: o card tem apenas imagem, família olfativa (exceção pedida pelo
Ruben em 17/12), marca, nome, ml, preço principal, uma linha de Pix ou parcela com valor real, e
desconto se houver. Nada de selos extras ou texto de descrição. Fonte: decisão do Ruben. Observação: a Baymard lista
avaliação média com número de avaliações entre os 5 atributos essenciais
([Baymard, informação na lista](https://baymard.com/blog/product-listing-information)); a loja
ainda não tem avaliações, então as estrelas só aparecem quando houver avaliação real.

**C2. Parcela com valor.** Critério: nada de "até 12x" sem o valor da parcela; ou mostra
"Nx de R$ Y" verdadeiro, ou mostra só a linha do Pix. Enquanto não houver parcela sem juros
configurada, só a linha do Pix (decisão do Ruben, 17/12). Fonte: decisão do Ruben.

**C3. Grade alinhada.** Critério: na mesma linha da grade, imagens, nomes e preços começam na
mesma altura (nome com no máximo 2 linhas no celular). Fonte: decisão do Ruben; apoio: Baymard
diz que títulos longos (mais de 3–4 linhas no celular) são lidos como descrição (mesmo artigo).

## I. Imagens

**I1. Proporção fixa e sem distorção.** Critério: todas as fotos de card em quadrado
(`aspect-ratio: 1`), `object-fit: contain`, fundo uniforme; nenhuma esticada, cortada ou ampliada
além do tamanho original. Fonte: decisão do Ruben.

**I2. Largura e altura definidas.** Critério: toda `<img>` tem `width` e `height`. Fonte: web.dev,
para evitar que a página "pule" ao carregar
([web.dev, imagens](https://web.dev/learn/images/performance-issues)).

**I3. Lazy loading só fora da primeira tela.** Critério: imagens da primeira tela sem
`loading="lazy"`; as de baixo com. Fonte: web.dev: nunca usar `loading="lazy"` em imagem da
primeira tela (mesmo artigo) e
[web.dev, excesso de lazy loading](https://web.dev/articles/lcp-lazy-loading).

**I4. Placeholder próprio para falha.** Critério: se a foto não carrega, aparece a imagem padrão
da loja, não o ícone de imagem quebrada. Fonte: decisão do Ruben.

## P. Página do produto

**P1. Essencial antes do conteúdo longo.** Critério: em 390 px, nome, ml (tamanho), preço,
frete por CEP e botão de compra vêm antes de notas, descrição e avaliações. Fonte: decisão do
Ruben; frete: Baymard: 64% dos usuários procuram o frete na página do produto antes de pôr no
carrinho, e 43% dos sites não mostram
([Baymard, frete na página do produto](https://baymard.com/blog/show-shipping-costs-on-product-pages)).

**P2. Compra fixa no celular.** Critério: ao rolar a página do produto em 390 px, uma barra com
preço e "Comprar" fica visível. Fonte: decisão do Ruben.

**P3. Notas fáceis de escanear.** Critério: notas de saída, coração e fundo em blocos separados
com título; família olfativa com explicação curta. Fonte: decisão do Ruben.

## R. Responsivo e acessibilidade

**R1. Cinco larguras.** Critério: 360, 390, 768, 1280 e 1440 px sem rolagem lateral da página
(`scrollWidth <= innerWidth`) e sem texto cortado. Fonte: decisão do Ruben; apoio: WCAG 2.2
critério 1.4.10 Reflow (AA) ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/reflow)).

**R2. Toque de 44 px.** Critério: botões e links de ação com área de toque de ao menos 44x44 px.
Fonte: decisão do Ruben. O mínimo da WCAG 2.2 é 24x24 CSS px (critério 2.5.8, nível AA), e a
W3C recomenda mirar 44x44 (critério 2.5.5) para controles importantes
([W3C, tamanho do alvo](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)).

**R3. Contraste AA.** Critério: texto normal com contraste de 4.5:1; texto grande (24 px, ou
19 px em negrito) com 3:1. Fonte: WCAG 2.2 critério 1.4.3
([W3C](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum)).

**R4. Foco visível.** Critério: navegando com Tab, todo link e botão mostra contorno de foco, e o
item focado não fica totalmente escondido atrás de barra fixa ou botão flutuante. Fonte: WCAG 2.2
critérios 2.4.7 Focus Visible (AA) e 2.4.11 Focus Not Obscured (AA)
([W3C, novidades da 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)).

**R5. Flutuantes não cobrem nada.** Critério: em 360 e 390 px, o botão do WhatsApp e a barra de
compra não ficam por cima de nome de produto, preço, favorito, botão de filtro ou botão de
compra em nenhuma posição de rolagem (deixar espaço no fim da página ou esconder quando cobre).
Fonte: decisão do Ruben; apoio: WCAG 2.4.11 (acima).

## O que não foi verificado

- Diretriz paga da Baymard sobre botão "Aplicar" em filtros no celular (#1125).
- Artigo da Baymard sobre consistência das fotos em listas (o link devolveu outra página).
- Os sites de referência (Amazon, Mercado Livre, Sephora, Época, Beleza na Web) não foram
  abertos nesta pesquisa. Na hora de usar um como exemplo, abra pelo Claude in Chrome e confira.
