# Loja LiquidaPrime

## Abrir no computador

1. Dê dois cliques em `iniciar-loja.cmd`. A loja abre em http://localhost:3000.
2. Deixe a janela preta aberta: ela é o servidor. Fechar a janela desliga a loja.
3. No primeiro acesso ao painel, em http://localhost:3000/admin, digite o código de 8 números que aparece na janela preta e crie a senha.

Sem o Mercado Pago conectado, a loja fica em modo de teste e os pagamentos são simulados.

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

## Conectar o Mercado Pago

A conta precisa ser a da loja, com uma chave Pix cadastrada.

1. Em mercadopago.com.br/developers, abra **Suas integrações** e crie uma aplicação.
2. Copie o arquivo `.env.example` com o nome `.env`.
3. Cole o **Access Token** em `MP_ACCESS_TOKEN`. Comece pelo token de teste.
4. Depois de publicar, abra **Webhooks** na aplicação, marque o evento **Pagamentos** e informe `https://SEU-DOMINIO/webhooks/mercadopago`.
5. Copie a assinatura secreta para `MP_WEBHOOK_SECRET` e reinicie a loja.

O Access Token dá acesso à conta. Não envie por mensagem nem coloque em site público.

Antes de divulgar, faça uma compra real de valor baixo no Pix e outra no cartão. Confira se as duas aparecem como pagas no painel e peça o reembolso no Mercado Pago.

## Publicar na internet

A loja está preparada para a Railway, com o domínio `liquidaprime.com.br`. O `Dockerfile` define a versão do Node e só deixa a loja iniciar com um disco permanente em `/data`.

Variáveis do serviço:

| Variável | Valor |
|---|---|
| `BASE_URL` | o endereço oficial, com https |
| `TRUST_PROXY` | `x-real-ip` |
| `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET` | do Mercado Pago, digitados no painel da Railway |

- A loja publicada começa sem produtos. Os de exemplo só existem no computador.
- Todo outro endereço, como o `www`, leva para o de `BASE_URL`.
- O código do primeiro acesso ao painel aparece nos registros (logs) da Railway.
- Use apenas uma cópia da loja rodando por vez.

Para outra hospedagem: Node.js 26 ou Docker, https e disco permanente. Hospedagem só de PHP não serve.

## Cópia de segurança

Pare a loja e copie a pasta `data` inteira, ou a pasta de `DATA_DIR`. Ela guarda produtos, fotos, pedidos e dados de clientes, então mantenha a cópia em lugar seguro.

## Limites desta versão

- A loja não envia e-mail. O cliente acompanha pela página do pedido, e o painel abre o WhatsApp com a mensagem pronta.
- O frete é uma tabela por região, sem integração com Correios ou transportadora.
- O reembolso é feito no Mercado Pago. O pedido muda para "Reembolsado" quando o aviso chega.
- A nota fiscal é emitida fora da loja.
- O cliente compra sem criar conta.

## Para quem for programar

`npm test` sobe a loja com dados temporários e um Mercado Pago falso, e testa compra, estoque, pagamento e painel.

`src/server.js` (rotas), `src/pages.js` (páginas), `src/orders.js` (pedidos e estoque), `src/payments.js` (Mercado Pago), `src/admin.js` (painel), `src/db.js` (banco), `public/` (estilos e scripts).
