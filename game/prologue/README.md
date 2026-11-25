# Capítulo I — A Casa do Limiar

Fase de exploração em três interiores, da cama em Brumavale até a mesa do café. O capítulo começa tanto ao terminar quanto ao pular a abertura. A conclusão oferece a fase técnica e o menu.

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

## Como jogar e retomar

Use as setas ou A/D para andar, espaço para pular e E para examinar ou avançar falas. No celular, segure as setas com o polegar esquerdo e use os botões da direita. Toque na caixa de diálogo para avançar. Caminhe até a extremidade de cada ambiente para passar ao próximo. O piso contínuo fica à frente dos móveis. Cada objetivo depende de uma descoberta:

1. Examine a janela do quarto. A cama e o cavalinho guardam lembranças opcionais.
2. Confira a mesa e a lareira e tente sair pela porta azul. A porta devolve o menino ao início do mesmo corredor.
3. Volte à mesa do corredor e examine as sete marcas.
4. Caminhe em direção à luz e responda ao chamado. O menino desperta na posição inicial.
5. Na casa real, siga até a avó e descubra o objeto na mesa.

A posição é gravada nas trocas de ambiente, conversas, perda de foco e saída. O capítulo usa `eldoria_prologue_v1`. **Continuar** prioriza o checkpoint técnico existente em `eldoria_save_data` e, se não houver um, retoma o capítulo. Quem tem os dois pode retomar diretamente por `game/prologue/index.html`. Novo Jogo inicia uma nova investigação após a cutscene. A opção de entrar na fase técnica abre o checkpoint legado, se existir. Saves pertencem à origem e ao navegador usados.

## Arquivos e recursos

| Arquivo | Conteúdo |
| --- | --- |
| index.html, house.css | Tela, controles por toque, diálogo, área segura e encerramento |
| story.js | Objetivos, posições de interação e falas em português |
| house.js | Eventos, movimento, piso e limites, câmera, luz, persistência e navegação |
| dialogue.js | Sequência manual com nome, texto e retrato opcional por fala |
| cast.js | Manifesto de recortes, ciclos e âncoras dos personagens |
| audio.js | Síntese Web Audio de pássaros, estalos e chamado |
| art/quarto.webp, art/sala.webp, art/corredor.webp | Três pinturas originais dos interiores |
| art/familia.webp | Atlas de revisão do menino e da avó |
| tests/percurso.cjs | Percurso de ponta a ponta em dois formatos de tela |

Os quadros infantis feitos no Android não foram encontrados no PR #2 nem na branch de backup consultada. O atlas de revisão é arte provisória própria, criada para este capítulo. Para integrar o desenho oficial, forneça idle, passos laterais, salto e pose deitado, de perfil para a direita, com transparência e referência comum da sola. Em cast.js, altere o caminho, a lista de retângulos em pixels e os índices por pose. Preserve os dois recortes da avó ou substitua-os juntos. A escala no mundo e a colisão ficam em house.js. Nenhum sprite adulto é necessário para a casa.

**Sons utilizados:** canto curto e canto duplo, crepitação e duas notas no chamado. As vozes são apresentadas por texto. Gravações opcionais para a direção final seriam ambiente matinal, lareira e voz distante; esta versão não exige arquivos de som adicionais.

## Validação

Com um servidor servindo a raiz do projeto e Playwright com Chromium disponível no ambiente de desenvolvimento:

```sh
ELDORIA_URL=http://127.0.0.1:8094/ node game/prologue/tests/percurso.cjs
```

Pode-se definir CHROMIUM_PATH para um navegador já instalado. O teste usa contextos temporários e verifica o percurso em 640 × 360 e 800 × 360. No Android físico, conferir especialmente toque simultâneo de direção e pulo, fontes com a escala de texto do aparelho, retomada após trocar de aplicativo e áudio após o primeiro toque. A meta de quatro a seis minutos deve ser avaliada com jogadores em primeira exploração. O avanço manual permite um percurso mais rápido.
