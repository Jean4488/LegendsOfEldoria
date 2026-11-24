# A Noite Estilhaçada

Abertura de 78 segundos para jogar em paisagem. No menu, confirme **Novo Jogo** e toque em **Assistir à abertura**. Esse segundo gesto libera o áudio no documento da cutscene no Android. **Pular** e o fim do filme abrem a fase atual. **Continuar** segue diretamente para o checkpoint. A casa em Brumavale marca o futuro início da infância. Quando essa fase existir, altere o destino do link `#skip` em `index.html`. O encerramento automático usa o mesmo destino.

## Instalar a atualização no Termux e abrir no Acode

1. Salve as abas abertas no Acode e baixe o arquivo [instalar-cutscene.py](../tools/instalar-cutscene.py) como arquivo original na pasta **Download** do celular.
2. No Termux, execute os comandos abaixo. Na primeira configuração, conceda acesso ao armazenamento quando o Android solicitar.

   ```sh
   pkg install git python
   termux-setup-storage
   python /storage/emulated/0/Download/instalar-cutscene.py
   ```

   O script procura `/storage/emulated/0/LegendsOfEldoria`. Para outra pasta, passe o caminho entre aspas como argumento. O clone temporário usa a autenticação Git do Termux. Se o repositório privado pedir autenticação, configure sua conta no Termux (por exemplo, com `gh auth login` e `gh auth setup-git`) e rode o instalador novamente.
3. Aguarde **Sucesso** e confira o commit informado. O instalador guarda cópias completas das pastas locais `cutscene/` (quando existente) e `menu/` em `~/eldoria-backups/`. Confere os arquivos com os objetos Git da branch e faz uma segunda comparação byte a byte após instalar. Atualiza os 15 arquivos de execução da abertura e o destino de `startNewGame` em `menu/menu.js`. Outros arquivos da pasta local ficam preservados. Um formato de menu desconhecido interrompe a instalação antes da cópia.
4. No explorador do Acode, abra **LegendsOfEldoria → cutscene → index.html** e toque em **Prévia**. Reabra a prévia se já estava aberta. Confira o castelo antes de tocar em **Assistir à abertura**, a praça durante a ruptura e as sete chamas no santuário. A pintura do castelo já deve aparecer antes de iniciar. Para assistir até o fim ou usar **Pular**, prefira um perfil de teste: os dois caminhos entram na fase, que usa a intenção de sessão existente. Para verificar o fluxo do menu, abra o **Index.html** da raiz nesse perfil. Confirmar **Novo Jogo** usa o comportamento original de substituição de progresso.
5. Para comparar com o navegador, execute `python -m http.server 8080 --directory /storage/emulated/0/LegendsOfEldoria` no Termux e abra `http://127.0.0.1:8080/cutscene/index.html`. Na mesma prévia que apresentar problema, abra também `art/planos-1.webp` relativo à pasta da cutscene. O erro do filme identifica o arquivo e permite tentar de novo ou pular. Para acessar checkpoints existentes, use a mesma origem e perfil usados para salvar.

Os seis cenários em camadas e as duas folhas de personagens vêm embutidos no HTML. As extensões panorâmicas da praça e do santuário já fazem parte de seus cenários. No Acode, abrir uma nova cena não exige outro pedido de imagem ao servidor. O navegador prepara apenas a cena atual e a próxima. Se a prévia bloquear imagens embutidas, o carregador usa os WebP da pasta `art/`. Os comandos de preparação da arte estão na seção de inventário abaixo.

## Storyboard e direção de som

| Tempo | Plano e acontecimento | Som e corte |
|---|---|---|
| 00–15,3 s | Travessia lenta do vale à noite. O castelo domina a margem esquerda. Guardas cruzam a ponte, bandeiras ondulam e a folhagem próxima desloca-se mais que a paisagem. | Cordas graves e notas dedilhadas com intervalos de silêncio. Escurecimento curto para a praça. |
| 15,3–32,2 s | Contraplongée da praça. A primeira rachadura se alonga e se ramifica. No impacto, a câmera treme, as fachadas recebem luz lilás e os habitantes atravessam a rua em fuga. | Impacto principal aos 19,8 s. Nova reverberação aos 23,3 s. A voz anuncia a ruptura. |
| 32,2–44,6 s | Três figuras firmam posição no terraço. Os três conjuradores têm trajes próprios e gestos escalonados. Os magos levantam os braços em sequência, os feixes convergem num selo e a frente de sombra recua. | Dois pulsos graves marcam a concentração e a resposta do selo. |
| 44,6–57 s | Plano geral do santuário. Sete braseiros formam um arco. A ignição começa aos 46 s, com 1,35 s entre chamas. Ondas atravessam o piso enquanto a fissura perde brilho. | Cada ignição tem uma nota própria. A sétima completa o motivo da Vigília. |
| 57–66,5 s | Corte para a pedra envelhecida. As trepadeiras avançam no arco, há mato no antigo recinto e a chama isolada à direita quase se apaga. | O motivo retorna em registro mais baixo. A pausa final deixa a ameaça em aberto. |
| 66,5–78 s | Ocre e verde substituem o azul. Pássaros cruzam Brumavale, a fumaça sobe e moradores passam na estrada. A câmera se aproxima da casa de porta azul, onde dorme o menino. | Chamados de pássaros e acorde sustentado. A última cartela termina aos 76,8 s, deixando espaço para o escurecimento. |

## Roteiro definitivo e gravação

As treze legendas em [timeline.js](timeline.js) acompanham a gravação **Voz 2.mp3**. A montagem conserva a velocidade da fala e reserva espaço instrumental para o acendimento das chamas e a chegada à vila.

1. Há muitos séculos, Eldoria florescia sob um céu sereno. Seus reinos prosperavam, suas torres iluminavam a noite, e ninguém temia o que existia além das estrelas.
2. Mas, em uma única noite, tudo mudou. O céu se partiu. Das fendas surgiu uma escuridão antiga. O Véu, que separava nosso mundo do desconhecido, havia sido rompido.
3. As sombras avançaram sobre cidades e florestas. E, por onde passavam, não levavam apenas vidas. Levavam também as lembranças.
4. O instrumental acompanha os sete acendimentos. A cartela identifica a ordem dos magos e as chamas.
5. Mas nenhuma chama arde para sempre. Nas profundezas do reino, uma das sete começa a se apagar.
6. A música acompanha a chegada a Brumavale. Duas cartelas situam a vila e o menino.

Os moradores em `art/moradores.webp` têm quatro poses de caminhada por figurino. Em `art/magos.webp`, a linha superior contém os corpos dos três conjuradores e a inferior contém os braços. Os pés, os ombros e a origem dos feixes usam as coordenadas de `scenes.js`.

## Inventário e substituição

| Arquivo | Conteúdo e especificação | Estado |
|---|---|---|
| `art/scene-1.webp` a `art/scene-6.webp` | Seis pinturas independentes criadas para o projeto, 1280 × 720, 16:9. | Incluídas |
| `art/planos-1.webp` a `art/planos-6.webp` | Cada atlas guarda o horizonte, o terreno e uma borda próxima recortada da pintura. | Incluídos |
| `scenes.js` | Câmera, figuras pintadas articuladas, caminhada, oclusões e efeitos em um palco de 960 × 540. | Incluídas |
| `audio/vigilia.mp3` | Música instrumental e efeitos originais sintetizados para a abertura, em uma mixagem mono de 78 s. | Incluída |
| `audio/narracao.mp3` | Voz fornecida para o projeto, mono, 96 kbps, montada desde o instante zero. | Incluída |

Para substituir uma pintura, conserve o nome e a proporção da fonte em `art/scene-N.webp`. Ajuste em `tools/gerar-planos.py` os contornos do horizonte e da borda próxima quando a composição mudar. Na máquina de edição com OpenCV, NumPy e Pillow, execute `python tools/gerar-planos.py` e depois `python tools/embutir-artes.py`. O jogo usa Canvas 2D e os atlas já preparados. Alinhe as coordenadas em `scenes.js` se a ponte, o plinto ou a casa mudar de posição. Para trocar a trilha, substitua o MP3 ou altere `opening.score`, mantendo os sete ataques sonoros nas marcas da montagem.

Para trocar a voz, substitua `audio/narracao.mp3` e ajuste `opening.cues` ao novo áudio. A versão atual posiciona os primeiros 43,8 s do original a partir de 0,65 s do filme. O trecho restante entra aos 57,5 s. O corte cai numa pausa. O arquivo se estende até os 78 s para servir de relógio também durante a coda instrumental. As cartelas têm tempos separados em `opening.intertitles`.

## Validação no Android e no Acode

1. No Termux, na raiz do projeto, execute `python -m http.server 8080`. Abra `http://127.0.0.1:8080/Index.html` no Chrome em paisagem. Use um perfil de teste, pois **Novo Jogo** mantém a confirmação de substituição de progresso do menu original.
2. Abra também pela prévia do Acode. Com o servidor local ativo, desligue Wi-Fi e dados móveis. Confirme que filme, música, efeitos e legendas funcionam.
3. Confira a ruptura aos 19,8 s, os sete acendimentos e a nota de cada um. Observe se a fumaça parte da chaminé e se a legenda permanece inteira em telas 16:9 e ultralargas.
4. Silencie e reative o som. Mande o navegador para segundo plano, volte e toque em **Retomar abertura**. Confira se tempo, imagem e áudio retomam juntos.
5. Teste **Pular** antes de iniciar, no meio e no fim. Assista uma vez até o fim. Confirme que a fase abre uma única vez e que o carregador otimizado continua ativo. Em outro perfil de teste com checkpoint, **Continuar** deve abrir a fase sem passar pelo filme.
6. Com a gravação fornecida, confira as treze legendas com fones de ouvido. Verifique inteligibilidade sobre os impactos e as sete notas. Em aparelho de entrada, use o painel Performance do Chrome remoto para verificar quedas de quadros, memória ao trocar de cena e redução do uso após sair.

## Enquadramento e tela cheia

Cada plano tem um foco e um retângulo protegido no palco de 960 × 540. A câmera usa escala uniforme e limita o corte considerando o espaço das legendas e os recortes do dispositivo. O plano do terreno compartilha a transformação com os personagens, os feixes e a cornija que cobre os pés dos habitantes. O horizonte e a borda próxima têm deslocamentos próprios. A névoa distante passa atrás das construções, e pedras e folhagens próximas passam à frente da ação. Na praça e no santuário, dois atlas WebP acrescentam paisagem nas laterais quando a composição pede mais largura. Ao substituir essas pinturas, revise também `art/margens-2.webp` e `art/margens-4.webp`. Cada metade do atlas mede 208 × 720 e inclui 32 pixels de sobreposição na pintura central.

O botão **Assistir à abertura** inicia o áudio e pede tela cheia no mesmo toque. Para revisar o modo de janela, saia da tela cheia durante o filme. Gire o aparelho e volte à orientação horizontal durante uma fala. O tamanho do Canvas e o enquadramento acompanham a tela enquanto a mesma faixa de voz segue tocando.

### Capturas e cobertura da revisão

As colunas mostram os mesmos instantes em 1920 × 1080 e 2400 × 1080. A imagem de revisão fica fora dos recursos carregados pelo filme.

![Comparação das seis cenas em 16:9 e 20:9](revisao/enquadramento.webp)

No Chromium com emulação móvel a 3 pixels físicos por pixel CSS, a revisão cobriu 1920, 2160, 2340, 2400 e 2520 pixels de largura por 1080 de altura. Foram verificados o vale aos 8 s, a ruptura aos 23 s, os magos aos 39 s, as sete chamas aos 55 s, a ruína aos 62 s e Brumavale aos 73 s. O teste adicional em 480 × 270 pixels CSS com recortes simulados verificou as treze falas e as três cartelas em até duas linhas. No aparelho físico, conferir em especial a câmera frontal, a barra de navegação do sistema e a solicitação de tela cheia na prévia do Acode.

O desenho tem limite de 30 quadros/s e de 1280 × 720 pixels de superfície. O carregador conserva a pintura atual e antecipa a seguinte. Os arquivos da abertura só são solicitados dentro da cutscene.
