---
name: leve
description: Deixa a LiquidaPrime mais leve e rápida sem mudar o visual nem a estrutura. Use na rotina diária de otimização, quando o Ruben pedir "/leve", "skill leve", "deixe o site mais leve/rápido", "otimize o carregamento", e antes de juntar mudanças grandes em public/ ou src/pages.js.
---

# Leve: site mais leve todo dia (LiquidaPrime)

Mede o peso e a velocidade de https://www.liquidaprime.com.br, acha o que pode ficar mais leve e
faz mudanças pequenas que o cliente **não vê**: a loja fica igual, só abre e navega mais rápido.
O Ruben não é programador: o resultado vai em português simples, sem jargão.

Leia antes de mexer:
- `references/metas.md`: as metas (o que é "rápido") e como ler a medição.
- `references/tecnicas.md`: o que pode ser feito, o que é proibido, e as pendências já conhecidas.
- `CLAUDE.md` na raiz: regras do projeto (commits, testes, segurança, sem pacotes).

## A regra de ouro

**O visual e o caminho do cliente não mudam.** Mesmas páginas, mesmos textos, mesmas cores, mesma
ordem, mesmos botões, mesmos endereços, mesmo SEO. Se a melhoria precisa mudar algo que o cliente
vê, ela não é desta skill: anote como sugestão para a `/ux-loja-perfumes` e siga em frente.

Nunca mexa em: preço, estoque, cupom, frete, carrinho, checkout, PagBank (`src/payments.js`),
webhook, painel (`src/admin.js`, `public/admin.*`), login e e-mails. Nunca afrouxe a segurança
(CSP, cabeçalhos, escape de HTML, CSRF). Nunca adicione pacotes nem arquivos de outros sites (CDN).

## Ferramentas

| Comando | O que faz |
|---|---|
| `node leve/medir.mjs` | Mede 6 páginas (início, masculinos, mais vendidos, busca, produto, carrinho) no celular em 4G (3 vezes, vale a mediana) e no computador. Escreve `leve-resultado/relatorio.md` e `medicao.json`; compara com a medição anterior da mesma pasta. ~2 min. Não cria pedidos. |
| `LEVE_URL=http://localhost:3400 LEVE_FOTOS=1 LEVE_SAIDA=<pasta> node leve/medir.mjs` | Mede a loja local e tira fotos de página inteira (celular e computador) para a comparação. |
| `node leve/comparar.mjs <antes>/fotos <depois>/fotos` | Compara as fotos pixel a pixel. Sai com erro se alguma página mudou mais de 0,1%; marca a diferença em vermelho em `<depois>/fotos/diferencas/`. |

Playwright e Chromium já vêm instalados na nuvem; eles rodam de fora da loja e não entram no
`package.json`. O site no ar é alcançável da nuvem (liberado no ambiente).

## Rotina diária

### 1. Medir o site no ar

```bash
git checkout main && git pull
node leve/medir.mjs
```

Se a pasta do projeto existir (`/mnt/project-files/leve/`), copie o `medicao.json` para lá antes
(vira `medicao-anterior` e a comparação com ontem funciona) e guarde o novo depois. Acrescente uma
linha em `/mnt/project-files/leve/historico.csv`: data, e para cada página do celular LCP, peso e CLS.

### 2. Decidir se vale mexer

Leia "Pontos para deixar mais leve" do relatório e as pendências em `references/tecnicas.md`.
Escolha **no máximo 3 melhorias** da lista do que é permitido, as de maior ganho primeiro.
Só vale mexer se o ganho esperado for claro: pelo menos 10 KB a menos numa página, 0,1 s a menos
no LCP do celular, CLS abaixo da meta, ou um arquivo a menos baixado. Se nada passa disso, não
mexa: o relatório do dia é só a linha de números.

Se uma métrica piorou muito desde ontem (LCP +0,5 s, peso +100 KB, CLS acima de 0,25) e não foi
por mudança da skill, descubra o porquê (foto grande nova no painel? commit novo no main?) e conte
ao Ruben.

### 3. Fazer, com prova de que nada mudou para o cliente

```bash
git checkout -b claude/leve-AAAA-MM-DD     # ou a branch que a sessão mandar usar
D=$(mktemp -d); PORT=3400 DATA_DIR=$D/data node src/server.js &   # loja local, banco novo
LEVE_URL=http://localhost:3400 LEVE_FOTOS=1 LEVE_VEZES=1 LEVE_SAIDA=$D/antes node leve/medir.mjs
# ... faz UMA melhoria, reinicia a loja (mesmo DATA_DIR) ...
LEVE_URL=http://localhost:3400 LEVE_FOTOS=1 LEVE_SAIDA=$D/depois node leve/medir.mjs
node leve/comparar.mjs $D/antes/fotos $D/depois/fotos
npm test
```

- A comparação precisa dar **"visual igual"**. Se mudou, conserte ou desista da melhoria.
- Se o "antes" de duas medições seguidas já dá diferença (ruído), conserte o ruído primeiro;
  não aumente o limite para esconder mudança.
- `npm test` passando. Mudança de comportamento ganha teste em `test/loja.test.js`.
- Mexeu em cabeçalhos, CSP ou `src/server.js`? Rode `node seguranca/verificar.js` (e siga a skill
  `/seguranca-loja`).
- **Um commit por melhoria**, mensagem em português dizendo o ganho para quem usa a loja
  (ex.: "Fotos dos cards baixam 60% menos no celular, sem mudar a aparência").

### 4. Entregar e esperar o ok

Abra **um PR** com as melhorias do dia. No texto: tabela antes/depois (LCP, peso, CLS por página,
da medição local), resultado da comparação visual e o que cada commit faz.

**Juntar no main publica a loja: nunca junte sem o ok do Ruben**, mesmo com tudo verde. Peça
o ok com um cartão de decisão ("Publicar as melhorias de hoje?"). Se houver um PR da skill ainda
aberto, não abra outro: acrescente nele ou espere.

Depois do merge e da publicação, rode `node leve/medir.mjs` no site no ar e confira se o ganho apareceu.

### 5. Relatar ao Ruben

- Sem mudança: uma linha ("Leve de hoje: início abre em 0,6 s no celular, 402 KB. Nada a melhorar hoje.").
- Com PR: até 5 linhas: o que fica mais rápido, quanto, e o pedido de ok.
- Guarde na memória do projeto só o que muda de estado (pendência resolvida, piora encontrada).
