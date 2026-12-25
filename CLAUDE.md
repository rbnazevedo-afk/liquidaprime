# LiquidaPrime: regras e guia do projeto

Perfumaria online (desde 17/12/2026 só perfumes: árabes, importados, nicho, body splash e hidratantes; decants saíram em 17/12 a pedido do Ruben). O dono do projeto, Ruben, escreve em português
e não é programador: responda em português simples, sem jargão.

Este arquivo fica curto (no máximo 200 linhas). Detalhe longo vai em outro arquivo,
e aqui fica só a referência.

## Regras do projeto

1. **Todo recurso novo vira commit no GitHub.** Ao terminar uma funcionalidade ou correção,
   rode os testes, faça o commit e envie para `rbnazevedo-afk/liquidaprime`.
   Um commit por mudança, com mensagem em português que diga o que mudou para quem usa a loja.
2. **Testes passando antes de cada commit:** `npm test`. Mudança de comportamento ganha teste
   em `test/loja.test.js`.
3. **Sem pacotes de terceiros.** Só Node.js puro (`node:http`, `node:sqlite`, `node:crypto`...).
   Não crie `node_modules` nem adicione dependências sem o Ruben pedir.
4. **Nunca suba segredos nem dados.** Ficam fora do Git: `.env`, a pasta `data/`
   (banco SQLite, fotos, pedidos e dados de clientes), `cloudflared.exe`, logs,
   códigos de primeiro acesso ao painel, token do PagBank. Confira `git status` antes do commit.
5. **Credenciais só nas variáveis da hospedagem** (Railway) ou no `.env` local.
   Nunca peça ao Ruben para colar token no chat.
6. **Pergunte antes** de qualquer coisa que não dá para desfazer: publicar em produção,
   apagar dados, mexer no PagBank real, enviar mensagens a clientes.
7. **Textos da loja em português do Brasil**, no tom que já existe nas páginas.
8. **Segurança já embutida, não remova:** escape de HTML (`html```), checagem de origem (CSRF),
   limite de tentativas, cabeçalhos de segurança, conferência de assinatura e valor do pagamento,
   verificação em 2 etapas e registro de acessos do painel. Mudou login, painel, pagamento ou cabeçalhos?
   Use a skill `/seguranca-loja` (`.claude/skills/seguranca-loja/`) e rode `node seguranca/verificar.js`.

## Como rodar

| O quê | Comando |
|---|---|
| Abrir a loja no computador | `npm start` (ou dois cliques em `iniciar-loja.cmd` no Windows) |
| Testes | `npm test` |
| Painel | http://localhost:3000/admin (código de 8 números aparece no terminal no 1º acesso) |

- Node.js 24 ou mais novo (produção usa Node 26, ver `Dockerfile`).
- Sem `PAGBANK_TOKEN` e fora de produção, a loja fica em modo de teste:
  pagamentos simulados.
- Variáveis de ambiente: veja `.env.example`.

## Estrutura

| Arquivo | Função |
|---|---|
| `src/server.js` | Servidor HTTP e todas as rotas da loja, API e webhook |
| `src/pages.js` | HTML das páginas da vitrine (renderizado no servidor) |
| `src/orders.js` | Carrinho, frete, cupons, pedidos, estoque, expiração |
| `src/email.js` | E-mails ao cliente pelo Brevo: pedido pago (cópia para a loja) e pedido enviado, uma vez só (`orders.emailed`) |
| `src/email-valido.js` | Confere o e-mail na compra: formato, domínio que recebe e-mail (DNS) e sugestão para erro de digitação; consulta que falha não barra a compra |
| `src/frete.js` | Cotação no SuperFrete (PAC, SEDEX, Mini Envios), peso = ml, caixa ou envelope |
| `src/homologacao.js` | Arquivo para homologação do PagBank: Pix e Checkout no sandbox (`PAGBANK_SANDBOX_TOKEN`), pedidos e respostas sem token, baixado no Resumo do painel; com `?ambiente=producao`, as mesmas chamadas com o token real (evidência do erro para o suporte) |
| `src/payments.js` | PagBank: Pix direto (QR na loja) e cartão via Checkout PagBank, assinatura do aviso |
| `src/admin.js` | Painel: login, produtos, fotos, pedidos, cupons, configurações |
| `src/db.js` | SQLite (`node:sqlite`): tabelas, configurações padrão, carga do catálogo inicial |
| `src/catalogo.js` | Catálogo inicial de perfumes (preços de referência: The King of Parfums/Decants) |
| `src/catalogo-atlantico.js` | Perfumes da Atlântico Stor acima de R$ 200 (18/12/2026): preço = custo + 30%, estoque = o da Atlântico até 10. Montado a partir da Atlântico e da Fragrantica (fotos e notas) |
| `public/catalogo/` | Fotos dos frascos do catálogo inicial (imagens de divulgação das marcas, 800x800 webp) |
| `src/backup.js` | Cópia de segurança: .zip com `loja.db` (retrato por `VACUUM INTO`) e fotos, baixado no Resumo do painel (`GET /api/admin/backup`); data em `last_backup` |
| `src/util.js` | HTML seguro, dinheiro, CPF, CEP para estado/região, limite de tentativas |
| `seguranca/verificar.js` | Verificação de segurança (código, histórico do Git, site no ar); roda todo dia 6h em `.github/workflows/seguranca.yml`, em cada PR e com `npm run seguranca` |
| `src/assets.js` | Arquivos de `public/` com versão no endereço (cache longo) e o CSS da vitrine embutido no HTML |
| `src/illustrations.js` | Desenhos SVG antigos de exemplo (não usados no catálogo atual) |
| `public/` | CSS e JS do navegador (`loja.*` vitrine, `admin.*` painel), `fontes/` (Sofia Sans, servida pela loja) e o logo oficial (`logo-topo.webp` no topo, `logo.webp` no rodapé, `logo-compartilhar.jpg` para WhatsApp/redes, `icone.png` na aba) |
| `test/loja.test.js` | Testes de ponta a ponta com PagBank falso |
| `LEIA-ME.md` | Manual para o Ruben: painel, PagBank, publicação, backup |
| `qa/qa-diario.mjs` | Robô de QA no site real (Playwright, só para o QA): páginas, fotos, busca, filtros, carrinho, frete, Pix sem pagar, celular |
| `.claude/skills/qa-loja/` | Skill de QA (`/qa-loja`): teste diário com o robô e compra real semanal (o Ruben paga e reembolsa) |
| `leve/medir.mjs`, `leve/comparar.mjs` | Medidor de peso e velocidade (celular 4G e computador) e comparação visual antes/depois, só para a skill `/leve` (Playwright) |
| `.claude/skills/leve/` | Skill `/leve`: rotina diária que deixa o site mais leve sem mudar visual nem estrutura; metas, o que pode e o que não pode, pendências |
| `.claude/skills/ux-loja-perfumes/` | Skill de auditoria de UX da vitrine (`/ux-loja-perfumes`): regras com fonte, problemas conhecidos, checklist por página |

## Como funciona

- **Pagamento (PagBank, desde 17/12/2026; antes era Mercado Pago):** Pix gera QR Code na própria loja;
  cartão de crédito vai para o Checkout PagBank (o cartão nunca passa pela loja). O status é sempre confirmado consultando o PagBank,
  e o pedido só vira "pago" se o valor e o número do pedido baterem.
- **Webhook:** `POST /webhooks/pagbank` (endereço enviado em cada cobrança), assinatura `x-authenticity-token` = SHA-256 de `token-corpo`.
  Ambiente de testes: `PAGBANK_SANDBOX=1`.
  Formato da API seguido pela documentação do PagBank; ainda falta conferir no sandbox (Pix em `charges[].payment_method`, QR em `qr_code.text`).
- **Liberação em produção (homologação):** sem ela o PagBank responde 403 `allowlist_access_required`. Pedido pelo formulário de [Solicitar homologação](https://developer.pagbank.com.br/docs/solicitar-homologacao), com o arquivo do botão "Gerar arquivo para homologação" (Resumo do painel).
- **Catálogo:** na 1ª vez que a loja liga (inclusive em produção), `db.js` apaga exemplos de roupas/tênis
  e carrega `catalogo.js` uma vez só (marca `catalogo_perfumaria` nas configurações). Depois, tudo se edita no painel.
  Estoque inicial: 10 em cada tamanho, definido pelo Ruben em 17/12; depois se ajusta no painel.
  Perfumes da Atlântico (`catalogo-atlantico.js`): cada chave entra uma vez só (anotada em `catalogo_atlantico`); perfume novo no arquivo entra no próximo início, apagado no painel não volta.
  Decants: a loja não vende mais. A migração `sem_decants` (uma vez só) desativa os decants já cadastrados e esconde a categoria.
- **Perfumes:** cada produto tem gênero (Unissex aparece em masculinos e femininos), famílias olfativas
  (texto com vírgulas) e notas (JSON topo/coração/fundo). Cada tamanho pode ter preço próprio (`variants.price`);
  com todos os tamanhos com preço, o preço do produto acompanha o mais barato ("a partir de").
  Páginas: `/mais-vendidos` (ordem por `sold`), `/masculinos`, `/femininos`, `/marcas`, `/marca/<x>`, `/familias`, `/familia/<x>`.
- **Estoque:** reservado ao criar o pedido; devolvido se o pedido expira
  (Pix 30 min, cartão 60 min) ou é cancelado.
- **Frete (desde 17/12/2026):** cotado no SuperFrete (`POST /api/v0/calculator`, `SUPERFRETE_TOKEN`, CEP de origem no painel),
  peso 1 ml = 1 g (pedido do Ruben); o cliente escolhe PAC/SEDEX/Mini Envios (`ship` no carrinho e no pedido; fica em `orders.shipping_service`).
  Soma `shipping_extra` (padrão R$ 5,00, pedido do Ruben para embalagem) a cada opção. Cotação guardada 30 min. Sem token/CEP ou com erro, vale a tabela fixa por região. A etiqueta é comprada à mão no SuperFrete.
- **Produção** (`NODE_ENV=production`): exige `BASE_URL` com https, redireciona qualquer
  outro endereço para ele e desliga o pagamento simulado.
- **Velocidade no celular:** meta de abrir em até 2 s no 4G. O CSS da vitrine vai dentro do HTML
  (liberado na CSP por hash, calculado sozinho), fontes são da própria loja (sem Google Fonts),
  texto sai comprimido (brotli/gzip) e JS/CSS têm `?v=` para cache de um ano. Ao mudar `public/`, reinicie a loja.
- **Textos legais** (trocas, privacidade, termos): em `infoPage` de `src/pages.js`, puxam razão social, CNPJ, endereço e e-mail das configurações. Ao mudar, atualize `LEGAL_UPDATED`. Pontos em aberto (decants na Anvisa, importados, fotos das marcas): ver com contador ou advogado.
- **Erro na compra:** no carrinho e no checkout, qualquer erro mostra o botão "Compre pelo WhatsApp" (`data-wa-btn`), já com itens e aviso escritos (pedido do Ruben, 17/12).
- **Conferência antes de pagar (25/12/2026, pedido do Ruben):** no checkout, "Conferir meus dados" valida e troca o formulário por um resumo com alerta
  (`data-review`, `setStep` em `loja.js`); o pedido só é criado no segundo botão. "Alterar" e o voltar do navegador reabrem o formulário preenchido.
- **Faixa de promoções (19/12/2026):** perfumes escolhidos no painel (`products.promo` = posição, `promo_until` = fim, `promo_back` = preços de antes)
  aparecem logo abaixo do título da home, numa fileira que se arrasta (não gira sozinha). No fim da data, `endPromos` (db.js) tira da faixa e volta os preços.
  Sem nenhum escolhido, fica a prateleira Ofertas automática. Página `/promocoes`; título em `promo_title` nas configurações.
- **Painel seguro (desde 17/12/2026):** verificação em 2 etapas opcional (TOTP, `admin.totp`; emergência:
  `ADMIN_2FA_OFF=1` na Railway), registro de acessos (`admin_log`, últimos 500, no Resumo) e "Sair de todos os aparelhos".
- **QA diário:** pedido com e-mail `qa@liquidaprime.com.br` (`QA_EMAIL` em `orders.js`, coluna `orders.qa`) é do robô:
  some do painel e do resumo, vence em 2 minutos (sem a folga de 10) e devolve o estoque. Se for pago, volta a aparecer.
- **Saúde:** `GET /saude` responde `{"ok":true}` (usado como healthcheck). `GET /saude/pagbank` diz só `liberado` ou `bloqueado` (o motivo, como `bloqueado` ou `token_invalido`, fica no Resumo do painel, com login), tentando criar um pedido vazio (o PagBank recusa; não cria nem cobra); guardado 10 min. `GET /saude/email` diz `ligado`, `desligado`, `bloqueado` ou `sem_resposta` consultando os eventos do Brevo (não envia nada); o motivo, o último erro de envio e os últimos e-mails do Brevo ficam no Resumo do painel.
- **E-mail (desde 17/12/2026):** Brevo (`BREVO_API_KEY`, remetente `EMAIL_FROM`), sai quando o pedido vira pago (assunto "Pagamento aprovado: pedido LP-...") e quando é marcado como enviado. A cópia para a loja sai mesmo se a do cliente falhar. Falha vira alerta no painel, e o pedido tem "Reenviar e-mail" (corrige o e-mail do cliente e manda de novo só para ele). WhatsApp não é automático (API paga): só botão wa.me com o número do pedido.
- Limites atuais (sem nota fiscal, sem conta de cliente): ver `LEIA-ME.md`.

## Publicação (decidido, ainda não feito)

- Domínio `liquidaprime.com.br`, hospedagem Railway (plano Hobby, volume em `/data`).
- O `Dockerfile` exige o volume montado em `/data` (`REQUIRE_VOLUME=1`).
- Variáveis na Railway: `BASE_URL`, `TRUST_PROXY=x-real-ip`, `PAGBANK_TOKEN`, `SUPERFRETE_TOKEN`, `BREVO_API_KEY`.
- O DNS do registro.br não aceita CNAME na raiz: usar DNS da Cloudflare (só DNS, nuvem cinza)
  para ter `liquidaprime.com.br` e `www` apontando para a Railway.
- Só uma cópia da loja rodando por vez (SQLite local).

## Pendências para vender

Token do PagBank e compra real de teste (Pix e cartão), estoque real dos perfumes,
token do SuperFrete e CEP de origem, chave do Brevo com domínio autenticado, dados da empresa (razão social, CNPJ, endereço, e-mail),
revisão dos textos legais. A tela Resumo do painel mostra o que falta.
