# Capítulo I · Do Limiar ao largo de Brumavale

A casa é o primeiro trecho jogável. Depois do segundo despertar, o avô oferece pão, a porta azul leva ao largo e a investigação pode dar lugar a uma atividade com o balde do poço.

## Instalação de revisão no Termux

O procedimento cria uma cópia independente em uma pasta nova de Download. A instalação de trabalho em `/storage/emulated/0/LegendsOfEldoria` pode continuar com as alterações feitas pelo Acode. Com permissão de armazenamento já concedida, cole no prompt do Termux:

```sh
pkg install git python
pasta=$(mktemp -d "/storage/emulated/0/Download/Eldoria-Limiar-XXXXXX") &&
git clone --single-branch --branch feat/casa-do-limiar https://github.com/Jean4488/LegendsOfEldoria.git "$pasta" &&
cd "$pasta" &&
pwd &&
python -m http.server 8094 --bind 127.0.0.1
```

Se o Android ainda pedir acesso ao armazenamento, execute `termux-setup-storage` em separado e conclua o diálogo antes de colar o bloco. No Chrome, abra `http://127.0.0.1:8094/Index.html`. No Acode, abra a pasta indicada por `pwd`, selecione `Index.html` e toque em Prévia. Para testar diretamente o quarto, abra `game/prologue/index.html`. A porta 8094 mantém os saves de teste separados de um servidor na porta 8080. Após baixar a cópia, as imagens e o áudio funcionam localmente.

Para voltar à versão anterior, encerre o servidor de revisão com Ctrl+C e abra sua pasta e porta habituais. Para isolar também os saves de um teste anterior na porta 8094, use outra porta livre. No Acode, confira a pasta do projeto selecionada antes de iniciar a prévia.

## Controles e percurso

Setas ou A/D para mover, espaço para pular, E para examinar. Segurar a direção acelera a criança até a corrida. No celular, direção e pulo podem ser usados juntos. Toque no balão para completar a frase, depois para avançar. O Diário recolhe e guarda a preferência.

1. Observe a janela. Investigue a mesa e a lareira. O banco da sala pode ser transposto com um pulo.
2. Atravesse a porta azul e reconheça o corredor. Examine o disco. Gire até alinhar a marca luminosa com o risco no aro. Encaixe o disco e siga o chamado.
3. Depois de acordar, procure o avô na sala. Atravesse a porta azul para visitar o largo. Examine o poço, erga o balde e converse com a moradora. A porta permite voltar para casa.

## Salvamentos

O slot narrativo continua sendo `eldoria_prologue_v1`. Guarda cômodo, posição, etapa, pistas, observações por plano, eventos do poço, HP e preferência do Diário. Uma antiga partida marcada como encerrada migra para a etapa com a porta liberada. Continuar prioriza uma posição narrativa válida. Com apenas o checkpoint técnico, o fluxo legado continua disponível. Para desenvolvimento, `game/prologue/index.html?tecnica=1` abre a fase técnica com intenção de continuar. Novo Jogo conserva a confirmação do menu. A área e as interações importantes gravam o estado sem escrever a cada frame.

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
| menu/menu.js, cutscene/index.html, player.js, style.css | Seleção de save e início automático da abertura. Se o navegador bloquear áudio, aparece Ativar som. Pular e o fim natural levam ao quarto |

A arte de referência mostra cabeça grande em relação ao tronco infantil, cabelo castanho-acobreado volumoso com mechas em ponta, olhos escuros, pele clara com sombras quentes, camisa clara, colete e calça em tons terrosos, cinto e botas marrons. Os PNGs preservam a pintura, roupas, contornos e luz fornecidos. O instalador incluído no kit não é necessário para esta versão.

O kit não contém poses desenhadas de sono, sentar, manipular o disco ou conjuntos de expressões faciais. O despertar usa três ilustrações suplementares baseadas no menino oficial, deitado, apoiado nos braços e sentado. Em seguida o menino usa os quadros oficiais para andar sobre o colchão e descer pela beira. As poses suplementares aguardam revisão de Jean. As vozes do capítulo são texto. O som doméstico é produzido, sem gravações de campo. O largo é a primeira área externa. Novas ruas, história posterior, dano em combate e respawn infantil ficam para etapas futuras.

## Escala, interiores e tela cheia

O palco usa 60 unidades por metro. A célula do menino mede 75 unidades e o avô usa 100. O enquadramento horizontal típico tem 380 unidades de altura visível. A física e as coordenadas de interação independem do DPR; o Canvas tem limite de 1280 × 720 pixels. Os saves conservam a posição horizontal proporcional dentro do cômodo.

| Ambiente | Apoio, profundidade e passagem |
| --- | --- |
| Quarto | O menino começa com a cabeça sobre o travesseiro. Colchão, banquinho e baú têm superfícies físicas. A janela é a única vista sobre o exterior. A passagem iluminada conduz à sala. |
| Sala | O banco tem faces laterais e assento a 37 unidades do chão. Lareira, retrato e mesa estão atrás da faixa de circulação. As soleiras permitem voltar ao quarto ou entrar no corredor. |
| Corredor | O disco está na mesa junto à parede. A porta azul repete o corredor no Limiar. Depois do segundo despertar e da conversa com o avô, ela abre para o largo. |
| Largo | Poço e casas ficam atrás da rua percorrida pelo menino e pelos moradores. O balde tem uma camada presa à corda. A porta azul retorna ao corredor. |

As coordenadas ficam em `layout.js`. Os recursos `leito.webp`, `colcha.webp`, `banco.webp`, `balde.webp`, `passaro.webp` e `despertar.webp` são carregados no ambiente onde aparecem. O pássaro tem quatro desenhos, com voo curto e pouso no vão da janela da casa real.

O menu, a abertura, a infância e a fase técnica usam `systems/display.js` e `systems/display.css`. Novo Jogo e Continuar solicitam tela cheia no gesto do jogador. Cada novo documento pode tentar novamente no primeiro gesto válido. A trava horizontal depende de suporte a `screen.orientation.lock`. Quando o navegador permite o recurso, o botão ⛶ oferece ativação manual. A saída de tela cheia recalcula o enquadramento.

## Validação

Com a raiz servida via HTTP e Playwright instalado no ambiente de desenvolvimento:

```sh
ELDORIA_URL=http://127.0.0.1:8094/ node game/prologue/tests/percurso.cjs
ELDORIA_URL=http://127.0.0.1:8094/ node game/prologue/tests/enquadramento.cjs /tmp/capturas-eldoria
ELDORIA_URL=http://127.0.0.1:8094/ node game/prologue/tests/portas.cjs
```

Defina CHROMIUM_PATH para usar um Chromium já instalado. O teste percorre quarto, sala, corredor e largo em 16:9, 18:9, 20:9 e 21:9. No aparelho, conferir resposta simultânea dos polegares, escrita e retomada após trocar de aplicativo, volume dos passos em relação à voz da abertura, legibilidade ao sol e fluidez nas trocas de cômodo. A duração da primeira exploração e o desempenho físico são medições a fazer com Jean.
