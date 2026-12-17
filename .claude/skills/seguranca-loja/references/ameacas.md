# O que pode dar prejuízo e como a loja se defende

| Risco | Como aconteceria | Defesa que já existe | O que ainda depende do Ruben |
|---|---|---|---|
| Pedido "pago" sem pagar | Aviso falso de pagamento, valor menor, pagamento de outro pedido | Aviso só com assinatura (`validSignature`); status sempre consultado no PagBank; pedido só vira pago com o número do pedido, valor e moeda certos (`applyPayment` em `src/orders.js`); simulado desligado em produção | Só enviar quando o painel mostrar **Pago**. Nunca confiar em print de comprovante no WhatsApp |
| Cartão roubado / estorno (chargeback) | Compra com cartão de outra pessoa | Cartão digitado só no Checkout PagBank (a loja nunca vê o cartão); "em análise" não vira pago | Desconfiar de pedido caro, endereço diferente do nome, pressa; conferir no PagBank antes de enviar |
| Invasão do painel | Senha descoberta ou repetida de outro site | Senha embaralhada (scrypt), 8 tentativas por 15 min, cookie protegido, verificação em 2 etapas, registro de acessos, "Sair de todos os aparelhos" | Senha única e longa; 2 etapas ligada; olhar "Acessos ao painel" no Resumo |
| Dono do painel marca pedido como pago à mão | Invasor no painel usa "Aprovar" e manda o produto para si | Login com 2 etapas; registro de acessos | Conferir no app do PagBank antes de enviar pedidos aprovados à mão |
| Vazamento do token do PagBank | Token no código, no chat, num print, num computador invadido | Token só na Railway; verificação diária procura tokens no código e no histórico | Railway com 2FA; nunca colar token em chat ou e-mail; se vazar, gerar outro na hora |
| Token do PagBank usado por terceiro | Com o token dá para criar cobranças, consultar e estornar vendas | A loja não usa estorno nem transferência | Conferir no app do PagBank estornos que não pediu |
| Saque ou Pix da conta PagBank | Senha da conta PagBank ou celular roubados | (fora da loja) | 2FA, limites de Pix baixos, conta bancária de saque fixa, notificações ligadas (ver `contas.md`) |
| Saldo do SuperFrete gasto por terceiro | Token do SuperFrete compra etiquetas com o saldo | Token só na Railway | Manter pouco saldo no SuperFrete |
| Loja apontada para site falso | Alguém muda o DNS (Cloudflare) ou os servidores do domínio (registro.br) | Verificação diária confere DNS e vencimento do domínio | 2FA na Cloudflare e no registro.br |
| Código malicioso entra na loja | Pacote de terceiros invadido; commit de alguém com acesso | Sem pacotes; só o Ruben tem acesso ao GitHub; verificação diária e em cada PR | 2FA no GitHub e no Google; revisar PRs antes de juntar |
| Roubo de dados de clientes | Painel invadido, backup perdido, falha no site | Dados fora do GitHub (`data/`), backup só com login | Guardar os .zip de backup em lugar seguro, não em pasta compartilhada |
| Site fora do ar por excesso de pedidos | Robôs | Limites de pedido, rastreio e login por IP | Plano da Railway; Cloudflare pode virar proxy (nuvem laranja) se necessário |
| Golpe do falso suporte | Alguém se passa por PagBank, Railway ou "Claude" e pede senha/código | (fora da loja) | Ninguém legítimo pede senha, token ou código de 6 números. Nunca passar |
| Celular clonado (troca de chip) | Golpista transfere o número e recebe SMS | (fora da loja) | PIN do chip; preferir app autenticador a SMS |
