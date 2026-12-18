# Checklist de UX: passa / não passa

Para cada item: **P** (passa), **N** (não passa) ou **—** (não se aplica). Teste em 360, 390,
768, 1280 e 1440 px, salvo quando o item diz a largura. O código entre parênteses é a regra em
`regras-ux.md`, onde estão o critério completo e a fonte.

## Todas as páginas da vitrine

- [ ] Sem rolagem lateral da página em nenhuma das 5 larguras (R1)
- [ ] Nenhum texto cortado no meio sem sinal de continuação (R1, N2)
- [ ] Campo de busca visível no topo, sem tocar em ícone (B1)
- [ ] Menu com no máximo 6 itens (Masculinos, Femininos, Árabes, Nicho, Marcas, Ofertas); no celular, sinal claro se houver mais (N1, N2)
- [ ] Botões e links de ação com toque de ao menos 44x44 px (R2)
- [ ] Contraste de texto 4.5:1 (3:1 para texto grande) (R3)
- [ ] Tab mostra foco em todo item, e o item focado não fica escondido (R4)
- [ ] WhatsApp flutuante e barras fixas não cobrem nome, preço, favorito, filtro ou compra (R5)
- [ ] Toda `<img>` com width e height; lazy só fora da primeira tela (I2, I3)
- [ ] Foto que falha mostra a imagem padrão da loja (I4)

## Home (`/`)

- [ ] Um só título principal e no máximo um botão de destaque na primeira tela (H1)
- [ ] 360 e 390 px: busca, categorias e topo de um card visíveis sem rolar (H2)
- [ ] Ao menos 30–40% das categorias representadas (H3)
- [ ] No máximo 4 seções de produtos (H4)
- [ ] Nenhum produto repetido entre seções (H4)
- [ ] Selos de confiança logo abaixo do título, antes da primeira prateleira, compactos no celular (H5)

## Categoria e listas (`/c/...`, `/masculinos`, `/femininos`, `/marca/...`, `/familia/...`, `/mais-vendidos`, `/ofertas`)

- [ ] Título e total de produtos no topo
- [ ] Filtros na ordem: gênero, marca, preço, família, tamanho, oferta (F1)
- [ ] Marca, família e tamanho aceitam mais de uma escolha (caixas de seleção) (F2)
- [ ] Cada opção mostra a quantidade; opções com zero somem (F3)
- [ ] Filtros escolhidos aparecem como etiquetas com X e "Limpar tudo" (F4)
- [ ] 1280 px: filtros à esquerda, gênero, marca e preço abertos (F5)
- [ ] 390 px: botão de filtro visível ao rolar; painel com "Ver X produtos" (F6)
- [ ] URL com filtros abre a mesma lista em outra aba (F7)
- [ ] Abrir produto e voltar: mesmos filtros e mesma posição da rolagem (F7)

## Busca (`/busca?q=...` e autocompletar)

- [ ] Sugestões aparecem a partir de 2 letras; setas e Esc funcionam (B2)
- [ ] "latafa", "asad", "dior sauvag" encontram o produto certo (B3)
- [ ] "baunilha", "oud", nome de marca e nome de produto trazem resultado (B4)
- [ ] Busca sem resultado mostra ao menos dois caminhos: categorias, buscas parecidas, populares, WhatsApp (B5)

## Card (em todas as grades)

- [ ] Só imagem, família olfativa, marca, nome, ml, preço, uma linha de Pix ou parcela, desconto se houver (C1)
- [ ] Parcela sempre com valor ("Nx de R$ Y") ou nenhuma (C2)
- [ ] Na mesma linha, imagens, nomes e preços alinhados; nome com até 2 linhas no celular (C3)
- [ ] Foto quadrada, inteira, sem esticar nem cortar, fundo igual nos cards (I1)
- [ ] Favorito tocável (44 px) e não coberto pelo WhatsApp (R2, R5)

## Produto (`/p/...`)

- [ ] 390 px: nome, ml, preço, frete por CEP e compra antes de notas e descrição (P1)
- [ ] Barra de compra fixa ao rolar no celular (P2)
- [ ] Notas de saída, coração e fundo separadas e com título (P3)
- [ ] Trocar o tamanho troca o preço exibido
- [ ] Foto grande sem distorção; miniaturas tocáveis (I1, R2)
- [ ] Barra fixa e WhatsApp não cobrem o botão de compra nem o campo de CEP (R5)

## Carrinho (`/carrinho`)

Mudanças aqui que mexam em frete, cupom ou valores precisam de ok explícito (limite do checkout).

- [ ] Foto, nome, tamanho, quantidade e preço de cada item legíveis em 360 px
- [ ] Trocar quantidade e remover item com toque de 44 px (R2)
- [ ] Frete por CEP e total visíveis antes do botão de finalizar
- [ ] Botão de finalizar não coberto por flutuante (R5)
- [ ] Carrinho vazio sugere caminho (voltar às ofertas ou categorias)
