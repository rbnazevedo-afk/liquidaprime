---
name: seguranca-loja
description: Verificação e revisão de segurança da LiquidaPrime (site, painel, pagamentos, credenciais e contas). Use no resumo diário de segurança, quando o Ruben pedir "verifique a segurança", "pentest", "/seguranca-loja", ao revisar mudanças em login, painel, pagamento, webhook, upload ou cabeçalhos, e se houver suspeita de invasão, senha vazada ou fraude.
---

# Segurança da LiquidaPrime

O Ruben não é programador: responda em português simples, diga o que fazer e onde clicar.
Leia também o `CLAUDE.md` da raiz (regras 4 a 8 são de segurança).

Referências desta skill:
- `references/ameacas.md`: o que pode dar prejuízo e como a loja já se defende.
- `references/contas.md`: checklist das contas (Google, e-mail, GitHub, Railway, Cloudflare, registro.br, PagBank, Brevo, SuperFrete, WhatsApp, celular).
- `references/revisao-codigo.md`: o que conferir em cada mudança de código.

## Regras que nunca mudam

1. **Nunca leia, peça, digite ou repita senha, token ou código.** Nem no chat, nem em arquivo, nem em commit.
   Se o Ruben colar um, avise que deve ser trocado no site de origem e não o reproduza.
2. **Teste só o site da própria loja** (`www.liquidaprime.com.br` e `liquidaprime.com.br`). Nunca PagBank,
   Railway, Cloudflare, registro.br ou outro site.
3. **Nada destrutivo nem de carga no site no ar:** no máximo ~1 pedido por segundo, sem criar pedido real,
   sem tentar a senha do painel (`/api/admin/entrar`), sem apagar ou mudar dados. Ataques de verdade
   (XSS, injeção, upload malicioso, "../") só contra uma cópia local: `PORT=3500 DATA_DIR=$(mktemp -d) node src/server.js`.
4. **Pergunte antes** de mudar qualquer configuração de conta, trocar credencial, publicar ou mexer no PagBank real.
5. **Não remova proteção** (escape de HTML, CSRF, limites, cabeçalhos, assinatura e valor do pagamento,
   2 etapas, registro de acessos). Se uma mudança precisar, explique e peça ok.

## As três camadas

| Camada | Onde | Quando |
|---|---|---|
| Verificação automática | `.github/workflows/seguranca.yml` roda `seguranca/verificar.js` | Todo dia 6h (Brasília), a cada push no main e em cada PR |
| Resumo diário | esta skill, em uma tarefa agendada do Claude | Todo dia, depois das 6h |
| Revisão profunda (pentest) | esta skill, a pedido | Mensal ou após mudança grande |

O site não abre de dentro do ambiente da nuvem do Claude (rede bloqueada); o que toca o site no ar
roda no GitHub Actions. Do Claude, leia o resultado pela API do GitHub.

## Rotina diária (resumo)

1. **Resultado da verificação de hoje:**
   ```bash
   R=rbnazevedo-afk/liquidaprime
   gh api "repos/$R/actions/workflows/seguranca.yml/runs?branch=main&per_page=3" --jq '.workflow_runs[] | [.id, .event, .status, .conclusion, .created_at, .html_url] | @tsv'
   gh api "repos/$R/actions/runs/<id>/jobs" --jq '.jobs[] | [.id, .name, .conclusion] | @tsv'
   gh api "repos/$R/check-runs/<job_id>/annotations" --jq '.[] | [.annotation_level, .title, .message] | @tsv'
   ```
   `failure` + anotações `failure` = falha; anotações `warning` = atenção. Se não houver execução de hoje
   (o agendamento do GitHub atrasa ou pula em dias cheios), dispare uma e leia o resultado ~3 min depois:
   `gh api -X POST repos/$R/actions/workflows/seguranca.yml/dispatches -f ref=main`.
   Após 60 dias sem commits o GitHub desliga o agendamento: reative em Actions > Verificação de segurança.
   Execução de `push` que falhou logo após um merge com "fora do ar", 502 ou "(0)": é a Railway publicando
   a versão nova (a loja fica segundos fora do ar). Confirme com a execução seguinte antes de alarmar.
2. **Código atual:** `git pull` e `node seguranca/verificar.js` (parte do código, sem `--site`).
3. **Mudanças das últimas 24 h:** `git log --since="26 hours ago" origin/main --stat`. Para cada uma que toque
   `src/`, `public/*.js`, `Dockerfile` ou `.github/`, aplique `references/revisao-codigo.md`.
4. **GitHub:** quem tem acesso e o que mudou.
   ```bash
   gh api repos/$R/collaborators --jq '.[].login'          # esperado: só rbnazevedo-afk
   gh api repos/$R/keys --jq 'length'                      # chaves de deploy: esperado 0
   gh api repos/$R/hooks --jq '.[].config.url'             # webhooks: esperado nenhum ou só Railway
   gh api repos/$R --jq '.security_and_analysis'           # varredura de segredos ligada
   gh api "repos/$R/secret-scanning/alerts?state=open" --jq 'length'
   ```
   Se algum comando for recusado por permissão, diga "não consegui conferir" e siga.
5. **Relatório** (curto, no formato abaixo). Dias 1 de cada mês: inclua o lembrete mensal de contas
   (`references/contas.md`, seção "Revisão mensal").

### Formato do resumo

```
Segurança da loja, <data>: <Tudo certo | N pontos de atenção | N FALHAS>
- <item>: <o que aconteceu> → <o que fazer, em uma frase, com o link>
(Até 5 itens. Com tudo certo, uma linha só e o link da execução.)
```

Falha de segurança (❌) vem primeiro, com o passo a passo. Exemplos de ação: "troque o token do PagBank
em Venda online > Integrações e cole o novo na Railway"; "renove o domínio no registro.br".

## Revisão profunda (pentest) a pedido

1. Rode a verificação do site no ar no GitHub (Actions > Verificação de segurança > Run workflow) e leia o resultado.
2. Na cópia local, tente de verdade (anote o que tentou e o resultado):
   - **XSS:** `<script>`, `"><img src=x onerror=alert(1)>` em nome do cliente, endereço, busca, avaliação,
     cupom, rastreio, nome de produto e configurações; confira que sai escapado na loja, no painel e no e-mail.
   - **Injeção SQL:** `' OR 1=1--`, `%`, `_` na busca, cupom, rastrear pedido. Todas as consultas usam `?`.
   - **Acesso indevido:** pedido de outro cliente (`/pedido/<token>`, `/api/pedido/<token>`), rotas do
     painel sem cookie, com cookie velho, depois de "Sair de todos os aparelhos".
   - **Pagamento:** aviso sem assinatura, com assinatura de outro corpo, com valor menor, de outro pedido,
     em dólar, repetido; pedido com preço alterado no navegador (`expected_total`), quantidade negativa,
     cupom acima do limite, estoque zero.
   - **Upload de foto:** arquivo que não é imagem, imagem com HTML dentro, arquivo de 50 MB, nome com "../".
   - **Painel:** limite de tentativas da senha e do código do celular, código reaproveitado, CSRF com
     `Sec-Fetch-Site: cross-site`, cookie com `HttpOnly`, `Secure`, `SameSite=Strict`.
3. Confira as contas pelo Chrome do Ruben (só olhar, sem mudar nada sem ok): `references/contas.md`.
4. Entregue um relatório: o que foi testado, o que passou, o que corrigir (por gravidade), e abra PR
   para as correções de código (uma por commit, com teste em `test/loja.test.js`).

## Se houver suspeita de invasão ou vazamento

Ordem do que fazer, rápido:
1. Painel: Resumo > "Sair de todos os aparelhos"; trocar a senha; ligar as 2 etapas.
2. Token vazado: gerar outro no site de origem (PagBank, SuperFrete, Brevo), colar na Railway, apagar o antigo.
3. Conta invadida (Google, GitHub, Railway, Cloudflare): trocar senha, encerrar sessões, conferir 2FA,
   membros, tokens e DNS.
4. Pagamento estranho: não enviar o produto; conferir no app do PagBank se o dinheiro está lá.
5. Registrar o que aconteceu na memória do projeto e avisar o Ruben com o passo a passo.
