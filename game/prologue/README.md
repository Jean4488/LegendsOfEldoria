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

O kit não contém poses desenhadas de sono, sentar, manipular o disco ou conjuntos de expressões faciais. O despertar usa composição e rotação da arte oficial. A revisão artística dessas poses e da aparência proposta do avô continua com Jean. As vozes do capítulo são texto. O som doméstico é produzido, sem gravações de campo. O largo é a primeira área externa. Novas ruas, história posterior, dano em combate e respawn infantil ficam para etapas futuras.

## Validação

Com a raiz servida via HTTP e Playwright instalado no ambiente de desenvolvimento:

```sh
ELDORIA_URL=http://127.0.0.1:8094/ node game/prologue/tests/percurso.cjs
```

Defina CHROMIUM_PATH para usar um Chromium já instalado. O teste percorre quarto, sala, corredor e largo em 640 × 360 e 800 × 360. No aparelho, conferir resposta simultânea dos polegares, escrita e retomada após trocar de aplicativo, volume dos passos em relação à voz da abertura, legibilidade ao sol e fluidez nas trocas de cômodo. A duração da primeira exploração e o desempenho físico são medições a fazer com Jean.
