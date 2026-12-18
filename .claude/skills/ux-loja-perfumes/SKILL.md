---
name: ux-loja-perfumes
description: Audita e melhora a experiência (UX) da LiquidaPrime, perfumaria online, no celular e no computador. Use ao revisar ou mudar home, menu, categoria, busca, filtros, card de produto, página de produto, carrinho ou layout responsivo, e quando o Ruben pedir "audite o site", "rodada de UX" ou /ux-loja-perfumes.
---

# UX da loja de perfumes (LiquidaPrime)

Skill para auditar a vitrine em https://www.liquidaprime.com.br e propor melhorias em rodadas
pequenas. O Ruben não é programador: fale em português simples, sem jargão, e mostre fotos de tela.

Leia antes de começar:
- `references/regras-ux.md`: as regras, cada uma com critério verificável e fonte.
- `references/liquidaprime.md`: problemas já conhecidos e decisões do projeto (não reabrir).
- `references/checklist.md`: passa / não passa, página por página.
- `references/voz.md`: tom de voz das redes adaptado ao site (textos curtos e objetivos). Use em todo texto novo.
- `references/redes-sociais.md`: links das redes da loja, o que cada uma diz e os argumentos de venda
  (com o que pode ir para o site). Ponto de partida de todo texto novo.
- `CLAUDE.md` na raiz: regras gerais do projeto (commits, testes, segurança, sem pacotes).

## Princípios, em ordem de prioridade

Quando duas regras brigam, vale a de cima.

1. **Achar o produto rápido.** Busca, menu e filtros levam ao perfume em poucos toques.
2. **Menos elementos.** Na dúvida, remover. Cada seção, selo ou texto precisa de motivo.
3. **Mobile primeiro.** Desenhe e teste no celular (390 px) antes do computador.
4. **Nada quebrado.** Sem rolagem lateral, texto cortado, foto esticada ou botão coberto.
5. **Consistência.** Reutilize o que já existe em `src/pages.js` (`card`, `grid`, `section`,
   `priceBlock`, `searchForm`) e as classes de `public/loja.css`. Não crie componente parecido.

## Onde fica cada coisa no código

| Parte da loja | Onde mexer |
|---|---|
| Topo, menu de categorias, busca, rodapé, WhatsApp flutuante | `layout()` em `src/pages.js` |
| Home (pódio, prateleiras, chips de família e marca) | `home()` em `src/pages.js` |
| Listas, busca, filtros, etiquetas de filtro, vazio | `listing()` e `presetListing()` em `src/pages.js` |
| Card do produto | `card()` em `src/pages.js` |
| Página do produto, barra fixa de compra | `productPage()` em `src/pages.js` |
| Consulta de produtos (filtros, busca por palavra) | `listProducts()` em `src/db.js`; texto buscável em `searchText()` |
| Autocompletar | rota `/api/sugestoes` em `src/server.js` e bloco `.search` em `public/loja.js` |
| Estilo da vitrine | `public/loja.css` (vai embutido no HTML por `src/assets.js`) |
| Comportamento no navegador (filtros no celular, favoritos, carrinho) | `public/loja.js` |
| Testes | `test/loja.test.js` |

As fotos dos perfumes vêm de `public/catalogo/` (catálogo inicial, 800x800 webp) e de
uploads do painel (pasta `data/`, fora do Git).

## Fluxo de cada rodada

### 1. Fotos de antes (5 larguras)

Suba a loja local com banco novo e tire fotos de página inteira em **360, 390, 768, 1280 e 1440 px**.
Playwright e Chromium já vêm instalados no ambiente da nuvem; eles rodam de fora do repositório e
não entram no `package.json` (regra 3 do `CLAUDE.md`: sem pacotes de terceiros na loja).

```bash
PORT=3400 DATA_DIR=$(mktemp -d) node src/server.js &   # loja local em modo de teste
node fotos.cjs http://localhost:3400 <pasta> antes       # script abaixo, salvo FORA do repo
```

```js
// fotos.cjs: node fotos.cjs <endereço> <pasta> <antes|depois>
const { chromium } = require('playwright');
const [base, out, tag] = process.argv.slice(2);
const W = [360, 390, 768, 1280, 1440];
(async () => {
  const b = await chromium.launch();
  for (const w of W) {
    const ctx = await b.newContext({ viewport: { width: w, height: w < 768 ? 800 : 900 }, isMobile: w < 768, hasTouch: w < 768 });
    const p = await ctx.newPage();
    await p.goto(base + '/');
    const prod = await p.$eval('a[href^="/p/"]', (a) => a.getAttribute('href'));
    for (const u of ['/', '/masculinos', '/marcas', '/busca?q=lattafa', '/busca?q=xyzzz', prod, '/carrinho']) {
      await p.goto(base + u);
      const lateral = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      if (lateral) console.log(`ROLAGEM LATERAL: ${w}px ${u}`);
      await p.screenshot({ path: `${out}/${tag}-${w}${u.replace(/[^a-z0-9]+/gi, '_')}.png`, fullPage: true });
    }
    await ctx.close();
  }
  await b.close();
})();
```

O site no ar não abre de dentro da nuvem. Para conferir produção, use o Claude in Chrome do
Ruben (autorizado por ele no projeto), só para ler e fotografar: nunca comprar nem mexer no painel.

### 2. Auditar

Passe `references/checklist.md` página por página e o checklist de `references/voz.md` em todo texto
(argumentos de venda: `references/redes-sociais.md`). Para cada "não passa", anote: página,
largura, o que acontece, regra violada (com fonte) e foto. Depois classifique:

| | Esforço baixo | Esforço alto |
|---|---|---|
| **Impacto alto** | fazer primeiro | planejar |
| **Impacto baixo** | se sobrar tempo | não fazer |

Impacto alto = atrapalha achar ou comprar um perfume, ou está quebrado.

### 3. Propor no máximo 10 mudanças e ESPERAR

Mostre ao Ruben, em português simples: o problema (com foto), a mudança proposta, o que sai da
tela e o risco. Use um cartão de decisão ou uma lista numerada. **Não implemente nada antes do ok.**
Se ele aprovar só parte, faça só essa parte.

### 4. Implementar

- Branch separada para a rodada; **um commit por mudança**, mensagem em português dizendo o que
  mudou para quem usa a loja.
- `npm test` passando antes de cada commit. Mudança de comportamento ganha teste em `test/loja.test.js`.
- Mantenha a segurança embutida (`html```, CSRF, cabeçalhos, CSP por hash do CSS).
- Ao mudar `public/`, reinicie a loja (o endereço com `?v=` muda sozinho).

### 5. Fotos de depois e comparação

Rode o mesmo script com `depois`. Compare lado a lado nas 5 larguras. Corrija qualquer regressão
(rolagem lateral, texto cortado, botão coberto, foto deformada) antes de entregar.

### 6. Entregar

Resumo curto para o Ruben: **o que mudou**, **o que foi removido**, **o que falta** (itens que
ficaram para a próxima rodada). Anexe as fotos de antes e depois. Abra o PR e peça o ok dele.
Juntar o PR no `main` publica na Railway: isso é publicar em produção e só acontece com o ok dele.
Atualize `references/liquidaprime.md` com o que foi resolvido e as decisões novas.

## Limites (não fazer sem autorização explícita do Ruben)

- Não alterar preços, estoque, endereços (URLs), SEO (títulos, descrições, dados estruturados),
  pagamento (PagBank) ou checkout.
- Não inventar avaliações, escassez ("últimas unidades"), urgência (contagem regressiva) ou descontos.
- Não adicionar bibliotecas. Se uma parecer indispensável, explique o motivo e pergunte antes.
- Não publicar em produção (juntar PR no `main` = publicar).
- Não copiar layout, textos, marca nem a densidade visual das lojas de referência.

## Lojas de referência: para que serve cada uma

Olhe a referência só para o ponto indicado, e só para entender o padrão:

| Referência | Use só para |
|---|---|
| Amazon e Mercado Livre | busca, filtros, clareza de preço, parcela e frete |
| Sephora | descoberta de fragrância (famílias, notas) e página de produto |
| Época Cosméticos e Beleza na Web | padrões do consumidor brasileiro (Pix, parcelas, frete, tamanhos em ml) |

O Ruben também já usou thekingofparfums.com.br como referência de catálogo e preço, e a Sephora
como referência de filtros (PR #17).
