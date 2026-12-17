# Revisão de segurança de uma mudança

Para cada commit ou PR que toque `src/`, `public/*.js`, `Dockerfile`, `package.json` ou `.github/`:

## Sempre
- [ ] `npm test` e `node seguranca/verificar.js` passam.
- [ ] Nenhum segredo, `.env`, `data/`, backup, log ou arquivo de homologação no `git status`.
- [ ] Nenhum pacote novo no `package.json` (regra 3).

## HTML e navegador
- [ ] Todo valor vindo do cliente ou do banco entra no HTML pelo `html``...`` (servidor) ou `esc()` (`public/*.js`).
      `raw()` e `innerHTML` só com texto já escapado.
- [ ] Nada de `<script>` ou `style=` novo inline (a CSP bloqueia); CSS da vitrine vai em `public/loja.css`.
- [ ] Links externos novos: `rel="noopener"`; domínios novos na CSP só se indispensáveis.

## Servidor
- [ ] Rota nova que muda dados: passa pelo `handleApi` (CSRF `sameOrigin`) e, se for do painel, não é pública
      (4º item da rota ausente). Só `estado`, `criar` e `entrar` são públicas.
- [ ] Consultas SQL com `?`, nunca texto do cliente colado na consulta.
- [ ] Entrada limitada em tamanho (`str(v, max)`, `int(...)`, `readBody(req, limite)`).
- [ ] Ação que um robô pode repetir (login, pedido, rastreio, e-mail): `rateLimit`.
- [ ] Mensagens de erro não mostram detalhes internos, token ou caminho de arquivo.
- [ ] Endereço secreto (pedido) com `Referrer-Policy: no-referrer` e `Cache-Control: no-store`.

## Pagamento (`src/payments.js`, `src/orders.js`)
- [ ] Pedido só vira pago depois de consultar o PagBank, com número do pedido, valor e moeda conferidos.
- [ ] Aviso do PagBank sem assinatura válida é recusado (401).
- [ ] Pagamento simulado só fora de produção e sem token.
- [ ] Preço sempre calculado no servidor; o valor do navegador (`expected_total`) só confere, não decide.
- [ ] Token do PagBank só vai para endereços do próprio PagBank.

## Painel (`src/admin.js`)
- [ ] Senha e código do celular com limite de tentativas; acessos registrados (`logAccess`).
- [ ] Nada que mostre token, chave das 2 etapas depois de ligada, ou hash da senha.
- [ ] Download de dados (backup, homologação) só com login e registrado.
