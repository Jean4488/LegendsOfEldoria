# Guia para continuar Legends of Eldoria

[Início](../README.md) · [Jogar](JOGAR.md) · [Problemas conhecidos](BUGS.md) · [Testar alterações](TESTES.md)

**Ponto de partida em 23/12/2026** — use a branch `feat/casa-do-limiar` do [PR #3](https://github.com/Jean4488/LegendsOfEldoria/pull/3). A última revisão de jogabilidade deste levantamento é `a37a51d`. Este guia inclui spoilers.

## A história até aqui

Em **A Noite Estilhaçada**, o Véu que separava Eldoria do desconhecido se rompeu. As sombras levaram vidas e lembranças. Os magos acenderam as Sete Chamas da Vigília. Séculos mais tarde, uma das chamas enfraquece. A abertura termina diante de uma casa de porta azul na vila de Brumavale.

O protagonista tem nove anos. É um menino curioso de uma família humilde. Ele reconhece o jeito de dobrar o cobertor, o pedaço de pão que o avô separa e a roda solta do cavalinho Trovão. Ele ainda desconhece a origem do que está acontecendo. Esses detalhes domésticos ajudam o jogador a perceber quando há algo errado.

Na primeira versão da casa, o **Limiar**, um pássaro fica parado com as asas abertas, uma fagulha nunca cai e uma porta devolve o menino ao mesmo corredor. As sete marcas e uma voz distante ligam o cotidiano ao mistério. A natureza do Limiar e sua relação exata com o Véu seguem em aberto.

![O menino e o avô na sala da casa real em Brumavale](imagens/sala.webp)

*Sala da casa real, desenhada pelo Canvas do jogo. O avô está junto da mesa e o banco fica na faixa de circulação.*

O segundo despertar inicia a manhã em Brumavale. O **Avô** cuida do menino e ainda não tem nome definitivo. A avó já faleceu e aparece nas lembranças. A causa e a data da morte permanecem indefinidas. O menino encontra o avô, escuta a história do poço e pode ajudar uma moradora a encher a bilha. Ela promete levar uma broa mais tarde.

A moradora entrega a broa ainda quente ao menino, com o recado de que a primeira fatia é para a janela, como sempre — sem dizer para quem o avô a deixa. O menino entrega a broa ao avô e conta o sonho do disco de sete marcas, uma delas fria. O avô desvia ("sonho de barriga vazia"), mas deixa escapar que, se uma marca esfria, as outras sentem, como diziam os antigos ao acender as chamas da vigília. Ele avisa: se chamarem pelo menino do lado de fora, ele não deve responder de primeira, porque quem conhece a casa bate na porta e nem toda voz que sabe chamá-lo sabe o caminho de volta.

Ao voltar ao largo, o lugar silencia de repente: os moradores param, os pássaros calam, uma chama distante treme na serra e quase apaga, uma sombra comprida espera atrás do poço e uma voz igual à do avô chama "passarinho" de fora. O menino lembra o aviso e não responde; a sombra recua e o largo volta a respirar, mas a chama continua mais fraca. Uma das Sete Chamas enfraqueceu, e algo do outro lado do Véu aprendeu a chamá-lo pelo apelido.

**Limite atual da história** — o trecho termina nesse gancho, com a cartela "Fim do trecho · continua" e o objetivo "A chama que treme" no Diário. Depois disso dá para continuar andando pela casa e pelo largo, com falas de releitura, sem repetir o evento. A próxima etapa na vila está em aberto. A fase do adulto serve para testar mecânicas e fica fora dessa sequência.

## Como o projeto está organizado

HTML, CSS e JavaScript com Canvas 2D. O jogo roda sem compilação. A abertura, o capítulo e a área técnica usam documentos HTML próprios. A navegação recria a página e o contexto de áudio. A persistência entre páginas depende de `localStorage`.

| Onde mexer | Responsabilidade |
| --- | --- |
| [Index.html](../Index.html), [menu/menu.js](../menu/menu.js), [menu/style.css](../menu/style.css) | Menu panorâmico, confirmação de nova partida, seleção do save, configurações e créditos. A inicial maiúscula importa em servidores que diferenciam caixa. |
| [systems/display.js](../systems/display.js), [display.css](../systems/display.css) | Pedido de tela cheia, botão manual e tentativa de orientação horizontal. Cada página tenta no primeiro gesto elegível. |
| [cutscene](../cutscene/README.md) | Seis cenas em 78 s. `timeline.js` define tempos, narração, trilha, legendas e cartelas. `scenes.js` desenha. `player.js` gerencia carregamento, áudio, pausa e navegação. |
| [game/prologue/index.html](../game/prologue/index.html), [house.css](../game/prologue/house.css) | Canvas, vida, Diário, botões, balões, disco e sobreposição de carregamento. |
| [story.js](../game/prologue/story.js) | Objetivos, lista dos objetos e falas principais. Algumas releituras e falas condicionais ficam em `house.js`. |
| [house.js](../game/prologue/house.js) | Estado, salvamento, movimento, interação, portas, eventos do poço, câmera e ordem do desenho. Comece por `examine`, `update`, `place` e `prepareArea`. |
| [layout.js](../game/prologue/layout.js) | Larguras, superfícies sólidas, pontos de interação e destinos internos. Edite a pintura e a geometria em conjunto. |
| [cast.js](../game/prologue/cast.js) | Animações da criança, poses do despertar, avô e pássaro. Os moradores do largo são desenhados em `house.js`. |
| [dialogue.js](../game/prologue/dialogue.js), [vitals.js](../game/prologue/vitals.js), [audio.js](../game/prologue/audio.js) | Escrita progressiva, limites de vida, som ambiente e eventos em Web Audio. |
| [game/game.html](../game/game.html), [game.js](../game/game.js), [player.js](../game/player.js), [hero-frames.js](../game/hero-frames.js) | Protótipo do adulto, carregamento dos quadros, terreno, câmera, ação e checkpoint. Efeitos em `assets/effects/`. |
| [Testes do capítulo](../game/prologue/tests/) | Diagnóstico em Node e roteiros Playwright. [Instruções e limites](TESTES.md). |

Em `game/prologue/index.html`, preserve a ordem dos scripts clássicos. O carregamento de `house.js` utiliza as definições anteriores. Os desenhos de cada cômodo são preparados sob demanda. Em particular, o largo depende de `cutscene/art/moradores.webp`. Copiar só a pasta `game` deixa o jogo incompleto.

## Progressão e portas

`stage` representa o avanço narrativo. `room` identifica o ambiente atual. Um jogador pode voltar a um cômodo sem voltar de etapa.

| stage | O que aparece no Diário | Condição para avançar |
| --- | --- | --- |
| 0 | Explore o quarto | Completar a conversa da janela. |
| 1 | Descubra por que a casa está tão silenciosa | Registrar `fire` e `table` depois da janela, usar a porta azul e concluir as falas. A porta devolve o menino ao corredor. |
| 2 | Investigue as sete marcas | Examinar o disco, girar até `notch === 0` e encaixar. Ele abre em `notch = 1`. |
| 3 | Siga a luz misteriosa | Avançar além de 77% da largura do corredor e terminar a conversa. Ocorre o segundo despertar. |
| 4 | Encontre seu avô | Falar com o avô na sala até o fim. A interação recupera até 12 pontos de vida. |
| 5 | Uma manhã em Brumavale | A porta azul dá acesso ao largo. Examinar o poço, erguer o balde e ajudar a moradora atualiza o Diário. A continuação inteira fica na etapa 5, com o avanço em `seen`: falar de novo com a moradora entrega a broa (`broa`), entregar ao avô na sala fecha o objetivo (`delivered`) e voltar ao largo caminhando até perto do poço dispara o gancho (`hook`), que termina o trecho. O Diário mostra, nessa ordem, "A broa prometida", "Leve a broa ao avô", "Confira o largo" e "A chama que treme · Fim do trecho — continua". |

| room | Ambiente | Largura | Ligações |
| --- | --- | ---: | --- |
| 0 | Quarto | 690 | Direita para a sala. |
| 1 | Sala | 642 | Esquerda para o quarto, direita para o corredor. |
| 2 | Corredor | 628 | Esquerda para a sala. A porta azul obedece à etapa da história. |
| 3 | Largo | 1751 | Porta azul à esquerda para o corredor. |

As soleiras internas funcionam por ação ou ao caminhar pela borda. A porta azul usa **interação**. Os alvos estáticos vêm de `houseLayout.rooms[room].points`, mesmo quando a lista antiga em `story.js` também contém uma fração de largura. O avô e a moradora se movimentam. O botão usa o alvo mais próximo a menos de 48 unidades horizontais.

## Rotas e salvamento

| Entrada no servidor local | Efeito |
| --- | --- |
| `/Index.html` | Ponto de entrada normal. **Continuar** prefere uma partida válida da infância. Se só houver um save técnico legível, tenta abrir o adulto. |
| `/cutscene/index.html` | Abertura. Ao pular ou terminar, segue para o capítulo com `?novo=1`. Use uma origem de teste para assistir sem arriscar progresso. |
| `/game/prologue/index.html` | Tenta restaurar o capítulo. Sem estado válido, inicia e grava uma partida em branco. |
| `/game/prologue/index.html?novo=1` | **Substitui o save narrativo** ao carregar, inclusive se a URL for aberta fora do menu. |
| `/game/prologue/index.html?tecnica=1` | Entrada de desenvolvimento para o adulto. Grava a intenção `continue` e redireciona se houver acesso ao armazenamento. |
| `/game/game.html` | Evite entrar diretamente com progresso importante. Sem intenção `continue` o código remove o checkpoint técnico. Veja B09. |

| Chave | Conteúdo e compatibilidade |
| --- | --- |
| `eldoria_prologue_v1` | JSON com `stage`, `room`, `x`, `woke`, `clues`, `seen`, `journal` e `hp`. A posição no disco de sete marcas é temporária. |
| `eldoria_save_data` | Save independente do adulto. O capítulo o preserva. O checkpoint da fase é `fogueira_01`. |
| `eldoria_session_intent` | `new` ou `continue`. Controla a restauração da fase técnica. |
| `eldoria_music`, `eldoria_sfx` | Valores de 0 a 100. Música da abertura começa em 70, efeitos do capítulo em 80. A narração usa volume próprio. |

- `stage` precisa ser inteiro entre 0 e 5. `room` aceita 0 a 2, ou 3 quando `stage === 5`. `x` deve ser finito. Saves antigos válidos com `ended` migram para a etapa 5.
- A posição gravada é `xLocal * 1152 / larguraDoAmbiente`. A leitura aplica a operação inversa e limita o resultado às bordas. O apoio vertical vem de `surfaceAt`. Usar pixels da tela como posição gravada faz o menino reaparecer no lugar errado.
- `clues` registra lareira e mesa. `seen` distingue `limiar:` de `real:` e usa `real:well`, `water` e `helped` para o poço, mais `broa`, `delivered` e `hook` para a continuação da manhã. Como tudo fica na etapa 5, saves antigos e a validação do menu continuam aceitos sem migração; `broa`, `delivered` e `hook` só gravam no fim de cada conversa, então fechar no meio repete o evento em vez de pular a história. `journal` guarda a visibilidade do objetivo. `hp` fica entre 0 e 100.
- O jogo grava em transições, interações, fim de conversas, mudanças no Diário ou na vida e perda de foco. Fechar no meio de uma fala pode exigir repeti-la. Ao alterar o formato, testar saves anteriores e uma partida nova em origens separadas.

## Arte, física e som

A referência visual é o menino de cabelos castanho-acobreados, camisa clara, colete, calça e botas em tons terrosos. Preserve a paleta e as proporções da arte enviada. [O inventário da casa](../game/prologue/README.md) descreve os arquivos por ambiente.

- **Criança** — [30 PNGs de origem](../assets/character/child/frames/) em cinco grupos de seis. `menino.webp` usa 24 quadros em quatro linhas de células 229 × 229, na ordem espera, caminhada, corrida e salto. Os seis de magia estão reservados. `despertar.webp` traz três poses suplementares em revisão. Faltam poses oficiais de sono, manipulação e expressões.
- **Escala** — 60 unidades por metro, chão em `y=300`, menino com 75 unidades de altura de desenho e avô com 100. A altura de referência da câmera é 380. O Canvas do capítulo é limitado a 1280 × 720. A âncora é a sola dos pés.
- **Colisão** — meia largura de 6. O colchão ocupa x de 124 a 257 com topo em 265, o banquinho de 272 a 300 com topo em 270, o baú de 481 a 566 com topo em 251 e o banco da sala de 267 a 309 com topo em 263. Mesas, poço e lareira ficam atrás do caminho. Testar os dois sentidos, o assento e a descida.
- **Som** — passos, interações e notas são sintetizados. `brasas.mp3` e `largo.mp3` ambientam a sala real e a vila. A voz gravada se concentra na abertura. [O guia da abertura](../cutscene/README.md) explica a preparação dos atlas e a atualização do HTML após mudar as pinturas.
- **Adulto** — mantenha sprites, limites de quadros, ataques, salto duplo, planagem e efeitos independentes da infância. Na fase técnica use os direcionais e ▲. Após o salto duplo, segure o pulo durante a descida para planar. ⚔ aciona ataques e também salva ao encostar na fogueira.

## Histórico e fluxo de trabalho

| Referência | O que contém |
| --- | --- |
| [`main`](https://github.com/Jean4488/LegendsOfEldoria/tree/main) · `58c82d8` | Fase técnica e otimização do carregamento integrada pelo [PR #1](https://github.com/Jean4488/LegendsOfEldoria/pull/1). |
| [`feat/noite-estilhacada`](https://github.com/Jean4488/LegendsOfEldoria/pull/2) · `16fe844` | Abertura e integração do menu. PR #2 com destino à `main`. |
| [`feat/casa-do-limiar`](https://github.com/Jean4488/LegendsOfEldoria/pull/3) | PR #3 com base no PR #2. `4da2160` trouxe a criança oficial e a vila. [`a37a51d`](https://github.com/Jean4488/LegendsOfEldoria/compare/4da2160...a37a51d) revisou escala, interiores, despertar, portas, banco, ave e tela cheia. |
| `perf/carregamento-fase` · `7c42bc0` | Linha de trabalho do carregamento técnico. |
| `backup-eldoria-24-11` · `89bf797` | Histórico divergente. Preservar e comparar alterações específicas de sprites e animações antes de qualquer aproveitamento. |

Para trabalhar em uma nova mudança, comece por uma cópia limpa e confira a base. O exemplo abaixo parte de um clone completo.

```sh
git status --short --branch
git fetch origin
git switch -c revisao/saida-da-cama origin/feat/casa-do-limiar
```

Abra a revisão contra a branch correta e indique o commit de origem, alterações, impacto em saves, comandos de teste, capturas e pendências. Preserve a `main`, o histórico e a branch de backup. Os PRs #2 e #3 dependem de revisão antes de qualquer integração. O antigo `tools/instalar-cutscene.py` instala apenas a abertura de outra branch.

## Próximas prioridades sugeridas

1. ~~**Proteger o progresso**~~ — feito na super atualização: falha ao salvar avisa o jogador (B08) e a entrada direta na fase adulta não apaga o checkpoint (B09). Falta mostrar a identificação da versão no menu para facilitar o diagnóstico.
2. ~~**Destravar o primeiro minuto**~~ — feito: primeiros passos liberados ao sair da cama (B01) e examinar durante o salto não congela mais o menino (B02). Ainda vale testar o fluxo com uma pessoa que desconhece os comandos.
3. **Alinhar imagem e narrativa** — trajetória e releitura da ave (B03, B04), marcador sobre o rosto (B05) e pista da mesa (B06) corrigidos na super atualização. Resta o B07 (fogo da pintura nos dois planos), que é decisão de arte: revisar imagem, iluminação e som antes de decidir.
4. **Validar em Android** — conferir os dois polegares, recortes de tela, retorno de outros aplicativos, fluidez e mixagem segundo [o roteiro](TESTES.md).
5. **Continuar em Brumavale** — a manhã já continua até a entrega da broa e o gancho da chama no largo; planejar o próximo evento a partir daí, preservando o mistério. Novas ruas, decisões de história e combate infantil ainda não estão implementados. A fase adulta, separada da história, já tem combate contra três Sombras, HUD de vida, game over/Retentar e teclado completo (`systems/combate.js`, com teste em `game/tests/combate.test.cjs`).

Atualize [o registro de bugs](BUGS.md) quando reproduzir ou corrigir uma falha. Registre a revisão, o aparelho e como verificar o resultado.
