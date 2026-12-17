# Loja LiquidaPrime

## Abrir no computador

1. Dê dois cliques em `iniciar-loja.cmd`. A loja abre em http://localhost:3000.
2. Deixe a janela preta aberta: ela é o servidor. Fechar a janela desliga a loja.
3. No primeiro acesso ao painel, em http://localhost:3000/admin, digite o código de 8 números que aparece na janela preta e crie a senha.

Sem o PagBank conectado, a loja fica em modo de teste e os pagamentos são simulados.

## O que fazer no painel

| Tarefa | Onde |
|---|---|
| Mudar um preço | Produtos e preços: digite na tabela e aperte Enter |
| Mudar vários preços em % | Marque os produtos e use a faixa amarela |
| Cadastrar produto, foto, tamanho e estoque | Produtos e preços > Novo produto |
| Esconder um produto sem apagar | Desmarque "Na loja" |
| Enviar pedido e avisar o cliente | Pedidos |
| Cupom de desconto | Cupons |
| Redes sociais, frete, parcelas, desconto no Pix, CNPJ | Configurações |

A tela Resumo mostra o que falta antes de vender de verdade.

## Conectar o PagBank

A conta precisa ser a da loja (PagBank/PagSeguro), com uma chave Pix cadastrada. O Pix aparece com QR Code na própria loja; o cartão de crédito é pago no site do PagBank, e a loja nunca vê o cartão.

1. Entre na conta pelo site do PagBank e gere o **token** em **Venda online > Integrações**. Para testar antes, use o token da conta de testes (sandbox) do site developer.pagbank.com.br e coloque `PAGBANK_SANDBOX=1`.
2. Copie o arquivo `.env.example` com o nome `.env` (ou use as variáveis da hospedagem).
3. Coloque o token em `PAGBANK_TOKEN` e reinicie a loja.

Não é preciso cadastrar endereço de aviso no PagBank: a loja informa `https://SEU-DOMINIO/webhooks/pagbank` em cada cobrança, e o PagBank assina cada aviso com o próprio token. Por isso a loja só recebe avisos depois de publicada com `BASE_URL`.

O token dá acesso à conta. Não envie por mensagem nem coloque em site público.

Parcelas: em Configurações, "Máximo de parcelas" limita o parcelamento, e "Parcelas sem juros" diz até quantas parcelas os juros ficam por conta da loja. O cartão de débito depende de liberação do PagBank e está desligado.

Antes de divulgar, faça uma compra real de valor baixo no Pix e outra no cartão. Confira se as duas aparecem como pagas no painel e peça o reembolso no PagBank.

## Ligar o frete do SuperFrete

O frete é calculado na hora pelo SuperFrete (Correios: PAC, SEDEX e Mini Envios), e o cliente escolhe a forma de envio no carrinho. O peso conta 1 grama para cada ml do perfume (100 ml = 100 g). Decants vão em envelope (24 x 16 x 4 cm) e frascos em caixa (24 x 16 x 12 cm).

1. Crie a conta grátis em superfrete.com. Em **Integrações**, escolha **Desenvolvedores** e clique em **Integrar** para gerar o token.
2. Coloque o token em `SUPERFRETE_TOKEN` nas variáveis da hospedagem (ou no `.env`) e reinicie a loja. Para testar com a conta de testes, use também `SUPERFRETE_SANDBOX=1`.
3. No painel, em Configurações > Frete, preencha o CEP de onde saem as encomendas e os dias que você leva para postar. O campo "Valor a mais em cada envio" (começa em R$ 5,00) é somado ao preço do SuperFrete para cobrir embalagem e outros custos.

Sem o token, sem o CEP de origem ou se o SuperFrete não responder, a loja usa a tabela fixa por região da mesma tela. A etiqueta continua sendo comprada no site do SuperFrete; o pedido no painel mostra a forma de envio que o cliente escolheu.

## Publicar na internet

A loja está preparada para a Railway, com o domínio `liquidaprime.com.br`. O `Dockerfile` define a versão do Node e só deixa a loja iniciar com um disco permanente em `/data`.

Variáveis do serviço:

| Variável | Valor |
|---|---|
| `BASE_URL` | o endereço oficial, com https |
| `TRUST_PROXY` | `x-real-ip` |
| `PAGBANK_TOKEN` | do PagBank, digitado no painel da Railway |
| `SUPERFRETE_TOKEN` | do SuperFrete, digitado no painel da Railway |

- A loja já vem com 27 produtos cadastrados (fotos, notas, preços por tamanho), também na versão publicada. O estoque começa com 10 unidades em cada tamanho (frascos e decants), como o Ruben pediu em 17/12: ajuste no painel quando vender ou receber mercadoria. Desconto no Pix começa em 10% (painel, Configurações).
- Todo outro endereço, como o `www`, leva para o de `BASE_URL`.
- O código do primeiro acesso ao painel aparece nos registros (logs) da Railway.
- Use apenas uma cópia da loja rodando por vez.

Para outra hospedagem: Node.js 26 ou Docker, https e disco permanente. Hospedagem só de PHP não serve.

## Cópia de segurança

Pare a loja e copie a pasta `data` inteira, ou a pasta de `DATA_DIR`. Ela guarda produtos, fotos, pedidos e dados de clientes, então mantenha a cópia em lugar seguro.

## Limites desta versão

- A loja não envia e-mail. O cliente acompanha pela página do pedido, e o painel abre o WhatsApp com a mensagem pronta.
- O frete é cotado no SuperFrete, mas a etiqueta é comprada à mão no site dele.
- O reembolso é feito no PagBank. O pedido muda para "Reembolsado" quando o aviso chega.
- A nota fiscal é emitida fora da loja.
- O cliente compra sem criar conta.

## Para quem for programar

`npm test` sobe a loja com dados temporários e um PagBank falso, e testa compra, estoque, pagamento e painel.

`src/server.js` (rotas), `src/pages.js` (páginas), `src/orders.js` (pedidos e estoque), `src/payments.js` (PagBank), `src/admin.js` (painel), `src/db.js` (banco), `public/` (estilos e scripts).
