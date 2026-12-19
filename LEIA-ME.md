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
| Promoções no topo da página inicial | Produtos e preços: ordene por "Mais estoque primeiro", marque os perfumes, digite a % de desconto, marque "Colocar na faixa de promoções" e, se quiser, o último dia. No fim desse dia, o perfume sai da faixa e volta ao preço de antes. "Encerrar promoção" faz isso na hora. Título da faixa em Configurações |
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

**Liberação do PagBank (homologação).** Antes da primeira venda, o PagBank precisa liberar a conta; até lá, o pagamento dá erro e a loja oferece o WhatsApp. Para pedir: crie a conta de testes em portaldev.pagbank.com.br, copie o token da aba Tokens para a variável `PAGBANK_SANDBOX_TOKEN` da Railway, clique em "Gerar arquivo para homologação" no Resumo do painel e anexe o arquivo no formulário da página "Solicitar homologação" do PagBank. O prazo deles é de até 4 dias úteis.

Antes de divulgar, faça uma compra real de valor baixo no Pix e outra no cartão. Confira se as duas aparecem como pagas no painel e peça o reembolso no PagBank.

## Ligar o frete do SuperFrete

O frete é calculado na hora pelo SuperFrete (Correios: PAC, SEDEX e Mini Envios), e o cliente escolhe a forma de envio no carrinho. O peso conta 1 grama para cada ml do perfume (100 ml = 100 g). Itens pequenos (até 10 ml) vão em envelope (24 x 16 x 4 cm) e frascos em caixa (24 x 16 x 12 cm).

1. Crie a conta grátis em superfrete.com. Em **Integrações**, escolha **Desenvolvedores** e clique em **Integrar** para gerar o token.
2. Coloque o token em `SUPERFRETE_TOKEN` nas variáveis da hospedagem (ou no `.env`) e reinicie a loja. Para testar com a conta de testes, use também `SUPERFRETE_SANDBOX=1`.
3. No painel, em Configurações > Frete, preencha o CEP de onde saem as encomendas e os dias que você leva para postar. O campo "Valor a mais em cada envio" (começa em R$ 5,00) é somado ao preço do SuperFrete para cobrir embalagem e outros custos.

Sem o token, sem o CEP de origem ou se o SuperFrete não responder, a loja usa a tabela fixa por região da mesma tela. A etiqueta continua sendo comprada no site do SuperFrete; o pedido no painel mostra a forma de envio que o cliente escolheu.

## Ligar o e-mail automático de pedidos

A loja manda e-mail ao cliente quando o pagamento é aprovado (com itens, total, endereço, link do pedido e botão do WhatsApp) e quando você marca o pedido como enviado (com o código de rastreio). Se o e-mail da loja estiver preenchido em Configurações, você recebe uma cópia de cada pedido pago. O envio é pelo Brevo, grátis até 300 e-mails por dia.

1. Crie a conta grátis em brevo.com.
2. Em **Remetentes, domínios e IPs dedicados > Domínios**, adicione `liquidaprime.com.br` e copie os registros que o Brevo mostrar para o DNS da Cloudflare (todos como "DNS only"). Espere o Brevo marcar o domínio como autenticado.
3. Em **SMTP e API > Chaves de API**, gere uma chave e coloque em `BREVO_API_KEY` nas variáveis da hospedagem (ou no `.env`). O remetente padrão é `pedidos@liquidaprime.com.br`; para trocar, use `EMAIL_FROM`.

Sem a chave, a loja funciona normalmente, só não manda e-mail. Se o Brevo falhar num pedido, aparece um alerta no pedido no painel para você avisar o cliente pelo WhatsApp.

## Publicar na internet

A loja está preparada para a Railway, com o domínio `liquidaprime.com.br`. O `Dockerfile` define a versão do Node e só deixa a loja iniciar com um disco permanente em `/data`.

Variáveis do serviço:

| Variável | Valor |
|---|---|
| `BASE_URL` | o endereço oficial, com https |
| `TRUST_PROXY` | `x-real-ip` |
| `PAGBANK_TOKEN` | do PagBank, digitado no painel da Railway |
| `SUPERFRETE_TOKEN` | do SuperFrete, digitado no painel da Railway |
| `BREVO_API_KEY` | do Brevo, digitado no painel da Railway (e-mail dos pedidos) |

- A loja já vem com 20 produtos cadastrados (fotos, notas, preços por tamanho), também na versão publicada. O estoque começa com 10 unidades em cada tamanho, como o Ruben pediu em 17/12: ajuste no painel quando vender ou receber mercadoria. Desconto no Pix começa em 10% (painel, Configurações). A loja não vende decants: os 7 que existiam ficam desativados no painel, sem aparecer na vitrine.
- Todo outro endereço, como o `www`, leva para o de `BASE_URL`.
- O código do primeiro acesso ao painel aparece nos registros (logs) da Railway.
- Use apenas uma cópia da loja rodando por vez.

Para outra hospedagem: Node.js 26 ou Docker, https e disco permanente. Hospedagem só de PHP não serve.

## Cópia de segurança

O plano Hobby da Railway não faz cópia do disco da loja. Por isso a cópia sai pelo painel:

1. Entre no painel (`/admin`). Na tela **Resumo**, no fim da página, clique em **Baixar cópia de segurança**.
2. O navegador baixa `liquidaprime-backup-AAAA-MM-DD.zip`. Guarde em lugar seguro (por exemplo, numa pasta do OneDrive ou Google Drive): ele tem dados de clientes.
3. Faça isso **uma vez por semana**, e também antes de mudanças grandes. O Resumo mostra a data da última cópia e avisa quando passou de 7 dias.

O arquivo traz `loja.db` (produtos, preços, estoque, pedidos, clientes, cupons, configurações e a senha do painel, guardada embaralhada) e a pasta `fotos` (fotos enviadas pelo painel). As fotos do catálogo inicial já ficam no GitHub.

**Para restaurar:** no computador, pare a loja, descompacte o .zip dentro da pasta `data` (substituindo `loja.db` e `fotos`) e ligue de novo. Na Railway, peça ajuda ao Claude: é preciso enviar os arquivos para o disco `/data` do serviço com a loja parada.

No computador, também dá para parar a loja e copiar a pasta `data` inteira.

## Segurança

**Verificação automática.** Todo dia às 6h o GitHub confere a loja sozinho: senhas ou chaves esquecidas no código,
certificado do cadeado, vencimento do domínio, DNS, painel sem senha, limite de tentativas, aviso de pagamento falso
e pagamento simulado. Veja em github.com/rbnazevedo-afk/liquidaprime > **Actions** > **Verificação de segurança**:
check verde é tudo certo, X vermelho é falha (o resumo diz o que fazer). No computador: `npm run seguranca`.
O Claude também tem a skill `/seguranca-loja`: resumo diário, revisão profunda (pentest) e checklist das contas.

**Verificação em 2 etapas do painel (recomendado).** Painel > **Configurações** > **Verificação em 2 etapas** > **Ligar**.
Instale o Google Authenticator ou o Microsoft Authenticator no celular, digite a chave que aparece e confirme com o
código de 6 números. Daí em diante o painel pede a senha e o código do celular.

**Perdeu o celular?** Na Railway, em Variables, crie `ADMIN_2FA_OFF` com o valor `1` e espere a loja reiniciar.
Entre só com a senha, desligue e ligue de novo as 2 etapas com o celular novo, e **apague a variável**.

**Acessos ao painel.** O Resumo mostra os últimos acessos (data, navegador, IP) e as senhas erradas. Não reconhece
um acesso? Clique em **Sair de todos os aparelhos** e troque a senha em Configurações.

**Regras de ouro:** nunca cole senha ou token em chat, e-mail ou WhatsApp; só envie um pedido quando o painel
mostrar **Pago** (print de comprovante não vale); 2FA em Google, GitHub, Railway, Cloudflare, registro.br e PagBank.

## Teste diário do site (QA)

Todo dia às 7h um robô entra no site como um cliente e confere páginas, fotos, preços, busca, filtros, carrinho, frete, a tela de pagamento e o celular. Ele vai até o QR do Pix sem pagar: esse pedido de teste (e-mail qa@liquidaprime.com.br) não aparece no painel e é cancelado sozinho em 2 minutos, devolvendo o estoque. O resultado sai na conversa do projeto.

Às segundas há uma compra real pequena: o Claude cria o pedido e manda o Pix; você paga no app do banco, confere se o e-mail chegou e faz o reembolso no PagBank. Para rodar na hora, peça "rode o QA".

## Limites desta versão

- A loja manda só os e-mails de pagamento aprovado e de envio. O WhatsApp não é automático: a página do pedido e o e-mail têm o botão "Falar no WhatsApp" com o número do pedido escrito, e a conversa segue no seu WhatsApp Business.
- O frete é cotado no SuperFrete, mas a etiqueta é comprada à mão no site dele.
- O reembolso é feito no PagBank. O pedido muda para "Reembolsado" quando o aviso chega.
- A nota fiscal é emitida fora da loja.
- O cliente compra sem criar conta.

## Para quem for programar

`npm test` sobe a loja com dados temporários e um PagBank falso, e testa compra, estoque, pagamento e painel.

`src/server.js` (rotas), `src/pages.js` (páginas), `src/orders.js` (pedidos e estoque), `src/payments.js` (PagBank), `src/admin.js` (painel), `src/db.js` (banco), `public/` (estilos e scripts).
