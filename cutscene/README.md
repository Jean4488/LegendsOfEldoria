# A Noite Estilhaçada

Abertura de 78 segundos para jogar em paisagem. No menu, confirme **Novo Jogo** e toque em **Assistir à abertura**. Esse segundo gesto libera o áudio no documento da cutscene no Android. **Pular** e o fim do filme abrem a fase atual. **Continuar** segue diretamente para o checkpoint. A casa em Brumavale marca o futuro início da infância. Quando essa fase existir, altere o destino do link `#skip` em `index.html`. O encerramento automático usa o mesmo destino.

## Storyboard e direção de som

| Tempo | Plano e acontecimento | Som e corte |
|---|---|---|
| 00–12 s | Travessia lenta do vale à noite. O castelo domina a margem esquerda. Guardas cruzam a ponte, bandeiras ondulam e a folhagem próxima desloca-se mais que a paisagem. | Cordas graves e notas dedilhadas com intervalos de silêncio. Escurecimento curto para a praça. |
| 12–25 s | Contraplongée da praça. A primeira rachadura se alonga e se ramifica. No impacto, a câmera treme, as fachadas recebem luz lilás e os habitantes atravessam a rua em fuga. | Impacto principal aos 16,5 s. Nova reverberação aos 20 s. A fala dá nome à noite depois da ruptura. |
| 25–38 s | Três figuras firmam posição no terraço. O vento arrasta as capas. Os magos levantam os braços em sequência, os feixes convergem num selo e a frente de sombra recua. | Dois pulsos graves marcam a concentração e a resposta do selo. |
| 38–52 s | Plano geral do santuário. Sete braseiros formam um arco. A ignição começa aos 39,4 s, com 1,35 s entre chamas. Ondas atravessam o piso enquanto a fissura perde brilho. | Cada ignição tem uma nota própria. A sétima completa o motivo da Vigília. |
| 52–64 s | Corte para a pedra envelhecida. As trepadeiras avançam no arco, há mato no antigo recinto e a chama isolada à direita quase se apaga. | O motivo retorna em registro mais baixo. A pausa final deixa a ameaça em aberto. |
| 64–78 s | Ocre e verde substituem o azul. Pássaros cruzam Brumavale, a fumaça sobe e moradores passam na estrada. A câmera se aproxima da casa de porta azul, onde dorme o menino. | Chamados de pássaros e acorde sustentado. A última legenda termina aos 76,8 s, deixando espaço para o escurecimento. |

## Roteiro definitivo e gravação

O texto e os tempos de cada fala estão em [timeline.js](timeline.js), no campo `opening.cues`. Abaixo, as barras separam as tomadas da gravação.

1. Há muitos séculos, Eldoria adormecia ao som dos rios. / Nas torres do vale, a última luz esperava o último viajante.
2. Até que, numa noite sem trovão, o céu se partiu. / Pela ferida, algo atravessou a fronteira que os antigos chamavam de Véu. / Foi a Noite Estilhaçada.
3. Quando a sombra alcançou as muralhas, uma antiga ordem de magos respondeu. / Firmaram os pés na pedra. E, juntos, ergueram as mãos.
4. Uma a uma, acenderam as Sete Chamas da Vigília. / De colina em colina, a luz fechou a ferida. Eldoria voltou a respirar.
5. Os séculos cobriram as pedras. O que fora lembrança virou lenda. / Até que uma das sete chamas começou a vacilar.
6. Longe dali, amanhece na Vila de Brumavale. / Nesta casa, um menino de nove anos ainda dorme. Sua história começa aqui.

**Direção de voz.** Voz masculina madura de registro grave, português brasileiro. Começar como quem conta uma lembrança à luz do fogo. Na ruptura, baixar o volume antes de “o céu se partiu”. Dar peso a “uma a uma”. Na vila, aproximar a voz e suavizar o final. Preservar as pausas entre tomadas e o silêncio depois da última frase.

## Inventário e substituição

| Arquivo | Conteúdo e especificação | Estado |
|---|---|---|
| `art/scene-1.webp` a `art/scene-6.webp` | Seis pinturas independentes criadas para o projeto, 1280 × 720, 16:9. | Incluídas |
| `scenes.js` | Camadas procedurais de habitantes, magos, chamas, energia, ambiente e câmera, em coordenadas de 960 × 540. | Incluídas |
| `audio/vigilia.mp3` | Música instrumental e efeitos originais sintetizados para a abertura, em uma mixagem mono de 78 s. | Incluída |
| `audio/narracao.mp3` | Uma faixa de voz seca e autorizada, mono, de preferência 96–128 kbps. Exportar desde o instante zero, com os silêncios da montagem. | Gravação pendente |

Para substituir uma pintura, conserve o nome, a proporção e o enquadramento, ou atualize o caminho em `opening.scenes`. Alinhe as coordenadas em `scenes.js` se a ponte, o plinto ou a casa mudar de posição. Para trocar a trilha, substitua o MP3 ou altere `opening.score`, mantendo os sete ataques sonoros nas marcas da montagem.

Para integrar a voz, copie a gravação para `audio/narracao.mp3` e defina `opening.narration` como `'audio/narracao.mp3'`. Ajuste os pares início/fim das legendas ao primeiro e último fonema de cada tomada. A voz assume o relógio do filme. Sem gravação, a montagem segue o áudio instrumental. Se o áudio falhar ou ficar travado, as imagens e as legendas podem seguir pelo relógio do navegador. Mantenha as pausas na própria gravação.

## Validação no Android e no Acode

1. No Termux, na raiz do projeto, execute `python -m http.server 8080`. Abra `http://127.0.0.1:8080/Index.html` no Chrome em paisagem. Use um perfil de teste, pois **Novo Jogo** mantém a confirmação de substituição de progresso do menu original.
2. Abra também pela prévia do Acode. Com o servidor local ativo, desligue Wi-Fi e dados móveis. Confirme que filme, música, efeitos e legendas funcionam.
3. Confira a ruptura aos 16,5 s, os sete acendimentos e a nota de cada um. Observe se a fumaça parte da chaminé e se a legenda permanece inteira em telas 16:9 e ultralargas.
4. Silencie e reative o som. Mande o navegador para segundo plano, volte e toque em **Retomar abertura**. Confira se tempo, imagem e áudio retomam juntos.
5. Teste **Pular** antes de iniciar, no meio e no fim. Assista uma vez até o fim. Confirme que a fase abre uma única vez e que o carregador otimizado continua ativo. Em outro perfil de teste com checkpoint, **Continuar** deve abrir a fase sem passar pelo filme.
6. Com a gravação instalada, teste novamente as treze legendas com fones de ouvido. Verifique inteligibilidade sobre os impactos e as sete notas. Em aparelho de entrada, use o painel Performance do Chrome remoto para verificar quedas de quadros, memória ao trocar de cena e redução do uso após sair.

O desenho tem limite de 30 quadros/s e de 1280 × 720 pixels de superfície. O carregador conserva a pintura atual e antecipa a seguinte. Os arquivos da abertura só são solicitados dentro da cutscene.
