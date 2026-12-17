---
name: qa-loja
description: QA (teste de qualidade) da LiquidaPrime no site real. Use todo dia na tarefa agendada, quando o Ruben pedir "teste o site", "a loja está funcionando?", "rode o QA" ou /qa-loja, e às segundas para a compra real semanal.
---

# QA da loja (LiquidaPrime)

Confere, como um cliente, se https://www.liquidaprime.com.br está funcionando: páginas, fotos, informações
dos produtos, busca, filtros, tamanho e preço, carrinho, frete, tela de pagamento, Pix e celular.
O Ruben não é programador: o resultado vai em português simples, sem jargão.

Não mexe no código da loja. Problema achado vira relato para o Ruben (e, se for defeito no código,
pedido ao coordenador para abrir uma thread de correção). Segurança (cabeçalhos, certificado, /admin,
segredos) é da verificação diária de segurança, não desta skill: não use `/api/admin/*` no site no ar.

## 1. Teste diário (robô)

```
node qa/qa-diario.mjs
```

- Leva uns 30 s. Escreve `qa-resultado/relatorio.md` (resumo), `relatorio.json` e fotos de tela.
- Sai com código 1 se algo falhou. A seção "O que falhou" diz onde.
- `QA_COMPRA=pix` (padrão): cria um pedido de teste até o QR do Pix, **sem pagar**. O e-mail
  `qa@liquidaprime.com.br` marca o pedido como de teste: a loja o esconde do painel e das vendas e o
  cancela em 2 minutos, devolvendo o estoque. Isso só vale com o código de `QA_EMAIL` em `src/orders.js`
  já publicado (main). Se não estiver, rode com `QA_COMPRA=nao` (para na tela de pagar).
- `QA_URL=http://localhost:3000` testa a loja no computador (modo de teste: a etapa do Pix acusa
  "modo de teste", o que é esperado ali).
- Precisa do Playwright. Nas sessões na nuvem ele já vem instalado; não adicione ao `package.json`.

### Como ler o resultado

| Falha | O que costuma ser |
|---|---|
| "Loja responde" ou "Página inicial" | Site fora do ar: ver a Railway (deploy, volume) e avisar o Ruben na hora |
| "Pix: pedido de teste gera o QR Code" com "Não conseguimos iniciar o pagamento" | PagBank recusou. Antes da homologação é esperado (403 `allowlist_access_required`); depois, é urgente |
| "modo de teste" no Pix do site real | `PAGBANK_TOKEN` sumiu da Railway: urgente |
| Frete sem valor ou sem PAC/SEDEX | SuperFrete fora; a loja cai na tabela fixa. Avisar, não é urgente |
| Foto quebrada, produto sem preço ou descrição | Cadastro no painel. Dizer qual produto |
| Filtro/busca com resultado errado | Defeito de código: pedir thread de correção |
| Erro de script no navegador | Defeito de código: pedir thread de correção |

Uma falha isolada de rede (tempo esgotado) pede uma segunda rodada antes de avisar.

### Como relatar ao Ruben

- Tudo ok: uma linha ("QA de hoje: 27 verificações, tudo funcionando").
- Com falha: o que o cliente sentiria, onde, e o que fazer. No máximo 5 linhas, a foto de tela da falha
  anexada. Não repita o relatório inteiro.
- Guarde em memória só mudança de estado (algo quebrou, algo voltou), não cada rodada.

## 2. Compra real semanal (segundas)

Testa o que o robô não alcança: pagamento aprovado, e-mail ao cliente, pedido no painel e reembolso.
**Quem paga e quem reembolsa é o Ruben.** Claude nunca paga, nunca digita dados de pagamento e nunca
pede reembolso.

1. Rode o teste diário antes. Se o Pix falhou, não faça a compra semanal: avise o motivo.
2. Crie o pedido no site real como um cliente: o produto mais barato com estoque, frete PAC, Pix, nome
   "Compra Teste Semanal", e-mail de atendimento da loja (Configurações do painel; se vazio, pergunte ao
   Ruben qual usar). Não use `qa@liquidaprime.com.br` aqui: esse pedido precisa durar 30 minutos e
   aparecer no painel.
3. Mande ao Ruben o valor e o código Pix copia-e-cola (o link do pedido também serve), e peça que pague
   no app do banco em até 30 minutos.
4. Depois que ele disser que pagou (ou em ~10 min), abra a página do pedido e confira "Pagamento aprovado".
5. Peça ao Ruben para confirmar: o e-mail "Pedido LP-... confirmado" chegou ao e-mail usado, e a cópia
   "Novo pedido pago" chegou ao e-mail da loja.
6. Peça que ele faça o reembolso no PagBank e, depois, confira se o pedido virou "Reembolsado".
7. Relate em uma mensagem curta: pago ok/não, e-mail ok/não, reembolso ok/não, e o custo (taxa do PagBank,
   se ele informar).

Se algo falhar, a compra para no passo que falhou e o resto vira pendência, sem nova tentativa no mesmo dia.
