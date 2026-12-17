# Checklist das contas

Marque com o Ruben e registre na memória do projeto (arquivo de segurança) o que já foi conferido.
Situação em 17/12/2026: 2FA ativo na Cloudflare e no GitHub; falta na Railway; conferir registro.br, Brevo e PagBank.

## Base de tudo
- **Google** (login do GitHub e da Cloudflare): 2FA com app ou chave de acesso (passkey), telefone e e-mail
  de recuperação certos. myaccount.google.com/security > "Seus dispositivos" e "Atividade de segurança recente".
- **E-mail da conta PagBank** (e contato técnico): 2FA no provedor do e-mail e atividade recente da conta.
- **Celular**: PIN do chip na operadora (evita troca de chip), bloqueio de tela, app autenticador com backup.
- **Senhas**: uma diferente por site, guardadas num gerenciador (Google Senhas ou Bitwarden). Nunca em bloco de notas.
- **WhatsApp da loja**: Configurações > Conta > Confirmação em duas etapas (PIN de 6 números).

## Contas da loja
| Conta | Conferir |
|---|---|
| **GitHub** | 2FA; Settings > Sessions; SSH keys e Personal access tokens (apagar os que não usa); Applications (apps autorizados); no repositório: Collaborators só o Ruben, Deploy keys vazio, Secrets vazio, Code security > Secret scanning e Push protection ligados; GitHub Pages desligado se não usa |
| **Railway** | **2FA (falta)**: Account > Security; membros do projeto só o Ruben; Account > Tokens vazio; variáveis só as esperadas (`BASE_URL`, `TRUST_PROXY`, `PAGBANK_TOKEN`, `PAGBANK_SANDBOX_TOKEN`, `SUPERFRETE_TOKEN`, `BREVO_API_KEY`, `EMAIL_FROM`); deploy só do `main`; `ADMIN_2FA_OFF` não deve existir |
| **Cloudflare** | 2FA; Members só o Ruben; API Tokens vazio; DNS igual ao esperado (raiz e www → Railway, TXT da Railway e do Brevo); Audit log |
| **registro.br** | 2FA; contatos do domínio certos; vencimento (17/12/2028); servidores DNS da Cloudflare |
| **PagBank** | Verificação em 2 etapas no login; app com biometria; notificações de venda, saque e acesso; **limites de Pix baixos** (principalmente noturno); conta bancária de saque só a da empresa; usuários/operadores extras: nenhum; tokens: um só, o da Railway (se vazar, gerar outro em Venda online > Integrações) |
| **Brevo** | 2FA; usuários; chaves de API: só a da loja; domínio autenticado (SPF, DKIM, DMARC) para ninguém mandar e-mail falso em nome da loja |
| **SuperFrete** | 2FA se houver; pouco saldo; token só na Railway |
| **Mercado Pago, Itaú/Rede** | A loja não usa. 2FA, aparelho autorizado (iToken), limites baixos; apagar credenciais de API não usadas |

## Revisão mensal (dia 1)
1. Painel: Resumo > Acessos ao painel. Algum acesso que não foi você?
2. Baixar a cópia de segurança e guardar fora do computador (pendrive ou nuvem com 2FA).
3. App do PagBank: estornos, saques e Pix que você não fez?
4. GitHub, Railway, Cloudflare: membros e tokens (tabela acima).
5. Senhas: alguma repetida ou que vazou? (Google Senhas > Verificação de senha.)
