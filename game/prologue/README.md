# Capítulo I · Do Limiar ao largo de Brumavale

A casa é o primeiro trecho jogável. Depois do segundo despertar, o avô oferece pão, a porta azul leva ao largo e a investigação pode dar lugar a uma atividade com o balde do poço.

[Como instalar e jogar](../../docs/JOGAR.md) · [Bugs conhecidos](../../docs/BUGS.md) · [Estado e salvamento](../../docs/CONTINUIDADE.md) · [Testes e capturas](../../docs/TESTES.md)

![O menino acorda no quarto de Brumavale](../../docs/imagens/despertar.webp)

*Quadro do primeiro despertar renderizado no Canvas. A conversa usa a camada HTML da página.*

## Para testar o capítulo

Use a branch `feat/casa-do-limiar` e comece pelo [menu na raiz](../../Index.html) servido por HTTP. [O guia de instalação](../../README.md#primeira-partida-no-android) usa uma cópia isolada no Termux. Para abrir a infância sem passar pelo menu, use `/game/prologue/index.html` na mesma origem do servidor. O capítulo tenta restaurar o progresso dessa origem. A opção `?novo=1` reinicia a aventura e grava sobre o progresso.

Depois da primeira fala, espere o menino descer ao chão e combine direção e **Pular** para passar pelo banquinho. [O guia de jogo](../../docs/JOGAR.md#ajuda-para-avançar) tem o passo a passo sob um aviso de spoilers. A porta azul repete o corredor no Limiar e dá acesso à vila depois da conversa com o avô na casa real.

## Arte, som e integração

| Arquivos | Comportamento |
| --- | --- |
| assets/character/child/frames/ | 30 PNG originais de Jean, seis quadros distintos por ação |
| art/menino.webp, cast.js | Atlas WebP sem perdas das sequências idle, walk, run e jump. Cada célula mede 229 px, alinhada pela base visível. Os quadros de magia permanecem no kit para uso futuro |
| art/avo.webp | Quatro poses de um avô camponês, andando, parando e oferecendo o pão |
| art/quarto.webp, sala.webp, corredor.webp, largo.webp | Interiores rústicos e rua de Brumavale. Cada área carrega a sua pintura ao entrar |
| house.js, story.js | Movimento, colisões do colchão e banco, câmera, disco, observações persistentes, rotinas e conteúdo narrativo |
| vitals.js, index.html, house.css | HP atual e máximo, limites de dano e cura, alimentação, diário e controles de investigação |
| dialogue.js | Escrita progressiva por grafema quando Intl.Segmenter está disponível, pausa em pontuação, avanço manual e suporte a movimento reduzido |
| audio.js, audio/brasas.mp3, audio/largo.mp3 | Passos, madeira, porta e metal sintetizados. Dois ambientes locais produzidos para esta revisão com ruído filtrado, estalos, pássaros e notas dedilhadas |
| menu/menu.js, cutscene/index.html, cutscene/player.js, cutscene/style.css | Seleção de save e início automático da abertura. Se o navegador bloquear áudio, aparece Ativar som. Pular e o fim natural levam ao quarto |

A arte de referência mostra cabeça grande em relação ao tronco infantil, cabelo castanho-acobreado volumoso com mechas em ponta, olhos escuros, pele clara com sombras quentes, camisa clara, colete e calça em tons terrosos, cinto e botas marrons. Os PNGs preservam a pintura, roupas, contornos e luz fornecidos. O instalador incluído no kit não é necessário para esta versão.

O kit não contém poses desenhadas de sono, sentar, manipular o disco ou conjuntos de expressões faciais. O despertar usa três ilustrações suplementares baseadas no menino oficial, deitado, apoiado nos braços e sentado. Em seguida o menino usa os quadros oficiais para andar sobre o colchão e descer pela beira. As poses suplementares aguardam revisão de Jean. As vozes do capítulo são texto. O som doméstico é produzido, sem gravações de campo. O largo é a primeira área externa. Novas ruas, história posterior, dano em combate e respawn infantil ficam para etapas futuras.

## Escala, interiores e tela cheia

O palco usa 60 unidades por metro. A célula do menino mede 75 unidades e o avô usa 100. O enquadramento horizontal típico tem 380 unidades de altura visível. A física e as coordenadas de interação independem da densidade de pixels. O Canvas tem limite de 1280 × 720 pixels. Os saves conservam a posição horizontal proporcional dentro do cômodo.

| Ambiente | Apoio, profundidade e passagem |
| --- | --- |
| Quarto | O menino começa com a cabeça sobre o travesseiro. Colchão, banquinho e baú têm superfícies físicas. A janela é a única vista sobre o exterior. A passagem iluminada conduz à sala. |
| Sala | O banco tem faces laterais e assento a 37 unidades do chão. Lareira, retrato e mesa estão atrás da faixa de circulação. As soleiras permitem voltar ao quarto ou entrar no corredor. |
| Corredor | O disco está na mesa junto à parede. A porta azul repete o corredor no Limiar. Depois do segundo despertar e da conversa com o avô, ela abre para o largo. |
| Largo | Poço e casas ficam atrás da rua percorrida pelo menino e pelos moradores. O balde tem uma camada presa à corda. A porta azul retorna ao corredor. |

As coordenadas ficam em `layout.js`. Os recursos `leito.webp`, `colcha.webp`, `banco.webp`, `balde.webp`, `passaro.webp` e `despertar.webp` são carregados no ambiente onde aparecem. O pássaro tem quatro desenhos, com voo curto e pouso no vão da janela da casa real.

O menu, a abertura, a infância e a fase técnica usam `systems/display.js` e `systems/display.css`. Novo Jogo e Continuar solicitam tela cheia no gesto do jogador. Cada novo documento pode tentar novamente no primeiro gesto válido. A trava horizontal depende de suporte a `screen.orientation.lock`. Quando o navegador permite o recurso, o botão ⛶ oferece ativação manual. A saída de tela cheia recalcula o enquadramento.

## Validação

O [roteiro de testes](../../docs/TESTES.md) reúne o diagnóstico com Canvas, os três testes de navegador e a lista de conferência para Android físico. Consulte [os problemas registrados](../../docs/BUGS.md) ao avaliar a passagem ao lado da cama, os saltos com diálogo, a janela e a tela cheia.
