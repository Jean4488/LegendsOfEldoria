# Bugs conhecidos e como seguir jogando

[Início](../README.md) · [Instalação e percurso](JOGAR.md) · [Referência técnica](CONTINUIDADE.md) · [Como testar](TESTES.md)

**Revisão de 23/12/2026 (super atualização)** · Base [`2ca260f`](https://github.com/Jean4488/LegendsOfEldoria/commit/2ca260f) da `feat/casa-do-limiar`. **B01–B06, B08 e B09 foram corrigidos** nesta atualização; **B07 continua aberto** por ser decisão de arte. As descrições abaixo ficam como registro do problema original, cada uma com o estado atual. Os relatos anteriores de celular continuam na fila de validação em aparelho físico.

## Apareceu o adulto

Se aparecem uma espada e o herói adulto, você entrou na área técnica. **Antes de começar de novo**, confira de onde o jogo está sendo servido.

1. Com o servidor ativo na porta 8096, abra [http://127.0.0.1:8096/game/prologue/layout.js](http://127.0.0.1:8096/game/prologue/layout.js) no Chrome. É normal ver código nessa página. Procure `viewHeight: 380`. Isso identifica o ajuste da câmera. Um 404 indica que esse arquivo está ausente na raiz servida.
2. Se faltar o arquivo, use **Ctrl+C** no Termux e confira a pasta com os comandos abaixo. A raiz certa tem o menu e os recursos da infância juntos. Uma linha `GET .../hero/frames/walk_08.png 200` só comprova que um desenho do adulto foi servido.
3. Abra [o menu com I maiúsculo](http://127.0.0.1:8096/Index.html). Se só **Continuar** levar ao adulto, pode haver apenas um checkpoint técnico válido nessa origem. Confira onde salvou a aventura do menino antes de iniciar outra. Para experimentar a infância sem afetar essa partida, use uma porta nova.

```sh
pwd
ls -l Index.html game/prologue/layout.js game/prologue/art/despertar.webp systems/display.js
grep 'viewHeight: 380' game/prologue/layout.js
```

Em uma cópia com Git, `git status --short --branch` mostra a branch e `git log -1 --oneline -- game/prologue/house.js` identifica a última alteração no capítulo. Em uma extração do ZIP é normal não haver histórico Git. [Como encontrar a pasta em Download e servir a cópia certa](JOGAR.md#acode-e-zip-no-android).

## Diagnóstico rápido

| O que aconteceu | O que conferir ou fazer |
| --- | --- |
| O link só baixou um ZIP | Extraia a pasta inteira e use a prévia do Acode ou o servidor local. O GitHub entrega os arquivos. |
| O Chrome diz “conexão recusada” | Confirme `Serving HTTP` no Termux do mesmo aparelho. `Keyboard interrupt received, exiting` indica que o servidor parou. [Reabra](JOGAR.md#reabrir-no-termux). |
| Apareceu uma lista de arquivos ou 404 | Use `/Index.html` com I maiúsculo. Se a lista só mostra outra pasta do projeto, suba o servidor dentro dela. O capítulo usa `game/prologue/index.html` com i minúsculo. |
| O Acode abre a cópia anterior | Feche a prévia anterior e confira a pasta selecionada no editor. Use a prévia do arquivo da nova raiz. Compare com a mesma cópia servida pelo Termux. |
| “Não foi possível abrir…” | Anote o arquivo. Confira se a extração terminou e se a pasta `cutscene` veio junto. O largo usa `cutscene/art/moradores.webp`. Reponha a cópia completa em outra pasta e use **Tentar novamente**. |
| Sumiu meu save | Volte ao navegador, perfil, protocolo, endereço e porta usados na partida. Confira o armazenamento do site. Evite limpar dados ou confirmar **Novo Jogo** durante o diagnóstico. |
| Não consigo sair da cama | Avance o balão e espere a animação acabar; os primeiros passos foram liberados na super atualização (B01 corrigido). Se ainda travar, anote a versão. |
| Não consigo fazer a porta abrir | No Limiar, investigue janela, lareira e mesa. A primeira volta ao corredor é intencional. Na casa real, termine a conversa com o avô. |
| Está mudo ou a tela cheia saiu | Toque em **Ativar som** se aparecer. Após uma troca de página, toque no jogo e tente **⛶**. Confira os volumes, a rotação e se a prévia permite tela cheia. |
| Ajudei a moradora e nada novo apareceu | Fale com ela de novo: ela entrega a broa prometida. Leve a broa ao avô e depois volte ao largo, perto do poço, para o gancho da chama — fim do trecho atual. |

## Problemas reproduzidos

### B01 · Pouco espaço para sair da cama — ✅ corrigido na super atualização

Depois do primeiro ou do segundo despertar, tente andar para a direita sem pular. O menino chega ao chão em `x=264`. Entre colchão e banquinho, o centro do corpo só pode ir de `263` a `266`. Parece que o controle falhou. **Segure direita e pule**. O jogador deveria conseguir dar os primeiros passos livremente ou receber uma indicação clara do salto.

[Geometria](../game/prologue/layout.js) · [Posição após o despertar](../game/prologue/house.js)

![O menino entre a cama e o banquinho, com o losango da cama sobre o cabelo](imagens/quarto.webp)

### B02 · Uma fala congela o salto — ✅ corrigido na super atualização

Assim que os controles aparecerem, pule para a direita e examine **Cama** durante a subida, antes que o botão mude para **Janela**. Com a conversa aberta, o menino fica suspenso. A queda volta ao terminar as falas. Isso também explica algumas imagens de menino no ar depois de levantar.

**Para evitar**, espere aterrissar antes de examinar. Em [`house.js`](../game/prologue/house.js), `closest()` mede só a distância horizontal e `update()` pausa a física durante a fala. Uma possível correção é adiar a conversa até o pouso. Conferir também o disco, as portas e o chamado da luz.

### B03 · Janela indica um beiral vazio com o pássaro visível — ✅ corrigido na super atualização

Depois do segundo despertar, examine a **Janela** duas vezes enquanto a ave está pousada. A segunda observação diz “O beiral agora está vazio.” O desenho continua no beiral. A investigação segue normalmente. A fala de releitura em [`house.js`](../game/prologue/house.js) precisa combinar com o estado visível da ave.

### B04 · A ave volta de repente ao início do voo — ✅ corrigido na super atualização

Fique diante da janela na casa real por pelo menos oito segundos. A cada ciclo de sete segundos, a âncora salta de perto de `(344, 197)` para `(327, 186)` e o pouso recomeça. Observar a transição em [`drawRobin`](../game/prologue/cast.js). Um pouso único ou uma decolagem contínua evitaria o salto. **A ave parada no ar no Limiar é uma pista intencional.**

## Outras inconsistências e riscos

| ID | Evidência e impacto | Próxima verificação |
| --- | --- | --- |
| B05 · Marcador — ✅ corrigido | Na imagem de B01, o losango da cama cobre parte do cabelo e do rosto depois da descida. | Reposicionar o indicador e testar os dois lados da cama em quatro formatos. |
| B06 · Pista do corredor — ✅ corrigido (a fala cita a mesa) | Em [`story.js`](../game/prologue/story.js), `doorBack` cita “o banco no corredor”. O banco está na sala. O disco está na **mesa do corredor**. | Rever a fala com a disposição atual e verificar se uma pessoa nova acha o disco. |
| B07 · Fogo — ⚠️ aberto (decisão de arte) | A pintura da sala sugere fogo aceso também no Limiar. A fala menciona brasas e a ausência de estalos. Pode confundir a leitura da pista. | Rever imagem, iluminação e som dos dois planos antes de decidir se a diferença é suficiente. |
| B08 · Gravação local — ✅ corrigido (falha ao salvar avisa o jogador) | O capítulo captura falhas de escrita em `localStorage` sem avisar. O jogador pode avançar sem conseguir retomar. Risco identificado no código. | Testar gravação bloqueada e armazenamento cheio em perfil descartável. Dar prioridade a um aviso visível de falha. |
| B09 · Checkpoint do adulto — ✅ corrigido (entrada direta não apaga o checkpoint) | [`game.js`](../game/game.js) remove `eldoria_save_data` ao entrar diretamente na fase com intenção diferente de `continue`. Risco de perda de progresso. | Para testar o adulto use a [entrada técnica](CONTINUIDADE.md#rotas-e-salvamento) em perfil separado. Proteger o checkpoint antes de alterar o fluxo. |

## O que mudou desde os relatos no celular

O [comparativo de 4da2160 a a37a51d](https://github.com/Jean4488/LegendsOfEldoria/compare/4da2160...a37a51d) mostra as mudanças anteriores. Ainda falta validar essa revisão no aparelho com a pasta correta.

| Relato | Mudança presente | Conferir no aparelho |
| --- | --- | --- |
| Objetos enormes e rua aparecendo nas laterais | Escala de 60 unidades por metro, altura de visão de 380 e interiores ampliados nas bordas | Comparar escala, laterais e botões ao girar e entrar em tela cheia. |
| Despertar no ar | Três poses sobre o colchão e descida ao piso | Ver os dois despertares sem tocar em objetos. Separar o resultado de B02. |
| Menino entra no banco ou em objetos | Banco, colchão, banquinho e baú são sólidos. A mesa, a lareira e o poço ficam atrás do caminho. | Testar laterais, salto, assento e saída. Se houver sobreposição, informar o objeto e a direção. |
| Pássaro estranho | Quatro poses e comportamento diferente em cada plano | Rever B03 e B04 na casa real. |
| Portas levam ao lugar errado | Destinos internos fixos e saída para o largo condicionada à conversa | Percorrer os seis sentidos de passagem e testar **Continuar** no largo. |
| Tela cheia não entra sozinha | Tentativa no gesto de entrada e botão manual quando há suporte | Conferir Chrome e Acode após a navegação, com rotação livre e bloqueada. |

## Como relatar

[Consultar problemas já abertos](https://github.com/Jean4488/LegendsOfEldoria/issues) · [Criar um relato](https://github.com/Jean4488/LegendsOfEldoria/issues/new)

Use um título que diga onde e quando aconteceu, como **Quarto · menino fica no ar ao examinar a cama durante o pulo**. Copie o modelo abaixo. Se enviar vídeo, inclua alguns segundos antes da falha e oculte notificações ou dados pessoais.

```text
Versão ou nome do ZIP e branch
Celular, Android, navegador ou prévia do Acode
Orientação, tela cheia e porta local
Novo Jogo ou Continuar
Lugar, objetivo no Diário e primeiro ou segundo despertar
1. O que fiz
2. Qual botão toquei
3. O que aconteceu
O que eu esperava
Quantas vezes aconteceu em quantas tentativas
Consegui continuar? Como?
Arquivo que falhou, mensagem exata e captura, se houver
```
