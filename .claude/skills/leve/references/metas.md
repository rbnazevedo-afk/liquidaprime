# Metas de velocidade e como ler a medição

Meta do projeto: **abrir em até 2 s no celular em 4G** (CLAUDE.md, "Velocidade no celular").

| Medida | O que é, em palavras simples | Meta (celular 4G) | Fonte |
|---|---|---|---|
| LCP (conteúdo aparece) | Quando a maior coisa da tela (foto ou título) termina de aparecer | até 2,5 s ("bom" do Google); objetivo da loja: 2 s | web.dev/articles/lcp |
| CLS (tela pula) | Quanto o conteúdo se mexe sozinho enquanto carrega (o cliente erra o toque) | até 0,1 | web.dev/articles/cls |
| INP / TBT (travado) | Quanto o navegador fica ocupado sem responder ao toque. A medição usa o TBT, que anda junto do INP | TBT até 200 ms | web.dev/articles/inp, web.dev/articles/tbt |
| Primeira pintura (FCP) | Quando aparece a primeira coisa na tela | até 1,8 s | web.dev/articles/fcp |
| Peso da página | Tudo o que o celular baixa para mostrar a página (inclui fotos ao rolar) | até 500 KB | referência interna |
| Arquivos | Quantos arquivos a página baixa | até 30 | referência interna |

## Como o medidor simula o celular

Perfil "Slow 4G" do Lighthouse: 150 ms de atraso, 1,6 Mbps, processador 4 vezes mais lento,
tela de 390 px com densidade 2x, sem cache (primeira visita). É o pior caso comum; um celular bom
em 4G de verdade é mais rápido. O computador usa 1280 px, sem limite de rede.

- O LCP e o TBT variam de uma medição para outra: use a mediana (padrão: 3 medições).
- O peso e a contagem de arquivos são estáveis: servem para comparar dias.
- Da nuvem, a rede tem um intermediário (proxy): o tempo absoluto do site no ar é aproximado.
  O que importa é a comparação entre dias e entre antes/depois na mesma máquina.

## Como ler "Pontos para deixar mais leve"

| Ponto | O que costuma resolver |
|---|---|
| Fotos maiores que o necessário | Versão menor da foto para cards (`srcset`/`sizes`), ver `tecnicas.md` |
| Fotos sem largura/altura | Pôr `width` e `height` na `<img>` |
| Foto da primeira tela com carregamento adiado | Tirar `loading="lazy"` da foto que aparece sem rolar; `fetchpriority="high"` na principal |
| Arquivo sem compressão / sem cache | Cabeçalhos em `src/server.js` (rodar a verificação de segurança depois) |
| Elementos que pulam na tela | Ver quais são; comum: troca de fonte (fonte de reserva com o mesmo tamanho) ou conteúdo que o JS coloca depois |
| CSS/JS não usado | Normal em parte (cada página usa um pedaço do CSS único). Só remover regra que nenhuma página usa (ver `tecnicas.md`) |
| Arquivos de outros sites | A loja não usa nenhum. Se aparecer, descobrir de onde veio |
