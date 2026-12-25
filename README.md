# Legends of Eldoria

> **Remake completo disponível:** jogo reescrito e jogável de ponta a ponta
> (Capítulo I + Capítulo II + chefão + final) em [`remake/`](remake/) —
> veja o [README do remake](README-REMAKE.md). A raiz do site redireciona
> para ele. O texto abaixo descreve a versão anterior, preservada no repo.

**Capítulo I · A Casa do Limiar** — aventura 2D em português para celular na horizontal e computador. Versão alfa jogável no navegador.

Um menino de nove anos acorda em Brumavale. O cobertor continua quente, o pão está na mesa e um passarinho parou no meio do voo. Por que a casa inteira está em silêncio?

[**Baixar o jogo completo desta branch em ZIP**](https://github.com/Jean4488/LegendsOfEldoria/archive/refs/heads/feat/casa-do-limiar.zip) · [Como jogar](docs/JOGAR.md) · [Bugs e soluções](docs/BUGS.md) · [Guia do projeto](docs/CONTINUIDADE.md) · [Testes](docs/TESTES.md)

![O menino ao lado do poço de Brumavale, entre as casas e as bancas do largo](docs/imagens/brumavale.webp)

*Largo do poço, renderizado com o código e as pinturas do jogo. A captura mostra o Canvas sem os botões da página.*

## A história (sem spoiler além do prólogo)

Na **Noite Estilhaçada**, o Véu que separava Eldoria do desconhecido se rompeu, e as sombras levaram vidas e lembranças. Para conter o que vazava pela fenda, os magos acenderam as **Sete Chamas da Vigília**. Séculos depois, uma dessas chamas está enfraquecendo — e é na vila de **Brumavale**, numa casa de porta azul, que um menino de nove anos acorda numa manhã em que tudo parece parado no tempo.

O **Capítulo I — A Casa do Limiar** é esse começo: explorar a casa, perceber o que está errado no silêncio, investigar as sete marcas e sair para o largo da vila. O que vem depois do prólogo ainda está sendo construído.

É um RPG medieval 2D feito em HTML, CSS e JavaScript com Canvas, pensado primeiro para o celular na horizontal (toque) e jogável também no computador com teclado. Não há etapa de compilação: os arquivos da pasta são o jogo.

## Qual versão baixar

A aventura do menino está em [`feat/casa-do-limiar`](https://github.com/Jean4488/LegendsOfEldoria/tree/feat/casa-do-limiar), em revisão no [PR #3](https://github.com/Jean4488/LegendsOfEldoria/pull/3). A última alteração no jogo desta revisão é [`a37a51d`](https://github.com/Jean4488/LegendsOfEldoria/commit/a37a51dd225a928524551798b698f0b3d2a71b13). A documentação e os testes podem ter um commit mais novo.

**Se apareceu um adulto com botão de espada**, confira a pasta e o save. A `main` ainda abre a fase técnica. Até na versão certa, **Continuar** pode carregar o adulto se só houver um checkpoint dele. [Como identificar a cópia aberta sem apagar o progresso](docs/BUGS.md#apareceu-o-adulto).

## Primeira partida no Android

**Com o ZIP e o Acode** — extraia tudo em uma pasta nova. No Acode, abra a pasta que contém `Index.html`, `game`, `menu`, `systems` e `cutscene` juntos. Selecione **Index.html** com **I maiúsculo** e use a prévia. Se ela só baixar o arquivo ou ficar em branco, use o Termux.

**Com Termux e Chrome** — na primeira vez, cole o bloco inteiro no Termux. Ele baixa uma cópia independente na pasta pessoal do aplicativo. Não precisa baixar o ZIP antes.

```sh
pkg install -y git python &&
git clone --single-branch --branch feat/casa-do-limiar https://github.com/Jean4488/LegendsOfEldoria.git "$HOME/eldoria-cap1" &&
cd "$HOME/eldoria-cap1" &&
git log -1 --oneline &&
grep 'viewHeight: 380' game/prologue/layout.js &&
python -m http.server 8096 --bind 127.0.0.1
```

Quando aparecer `Serving HTTP`, deixe o Termux aberto e cole este endereço no Chrome do mesmo celular.

```text
http://127.0.0.1:8096/Index.html
```

Se já instalou, [use o comando para reabrir](docs/JOGAR.md#reabrir-no-termux). O endereço só funciona enquanto o servidor estiver ligado. [Também dá para jogar no computador](docs/JOGAR.md#computador).

## O primeiro minuto

1. Para começar do zero, escolha **Novo Jogo → Sim, Iniciar**. Isso substitui o progresso do capítulo ao entrar no quarto. Use **Continuar** para retomar.
2. Assista à abertura de 78 segundos ou toque em **Pular**. Se começar sem áudio, toque em **Ativar som** quando aparecer.
3. Toque na fala “Vô…?” para completá-la e avance. Espere o menino descer da cama. **Segure a direita e toque em Pular** para passar pelo banquinho. Só andar deixa o menino preso nesse espaço.
4. Chegue perto da janela, espere o botão mostrar **Janela** e toque nele. Abra o **Diário** para consultar o objetivo.

| Ação | Celular | Teclado |
| --- | --- | --- |
| Andar e depois correr | Segure ‹ ou › | Segure ← ou →, A ou D |
| Pular | Pular | Espaço, ↑ ou W |
| Examinar, falar ou atravessar | Botão com o nome do alvo | E ou Enter |
| Completar a frase e avançar | Toque no balão | E, Enter ou Espaço |

## Até onde dá para jogar

Já dá para explorar os três cômodos da casa, investigar as sete marcas, encontrar o avô, sair para o largo, ajudar uma moradora, receber a broa prometida, entregá-la ao avô e ver o gancho da chama no largo. A exploração continua livre depois disso. O próximo trecho da história, a magia e o combate da criança ainda estão em desenvolvimento. A fase do adulto continua separada da história, mas já tem combate jogável (ver abaixo).

- **Para jogar** — [instalação, controles, saves e solução opcional do capítulo](docs/JOGAR.md).
- **Para relatar um problema** — [o que já foi reproduzido, como contornar e como abrir um relato](docs/BUGS.md).
- **Para continuar o desenvolvimento** — [história, arquitetura, regras de progresso, branches e prioridades](docs/CONTINUIDADE.md).
- **Para revisar uma alteração** — [testes automatizados, validação no Android e limites dos resultados](docs/TESTES.md).

A fluidez, o uso de dois dedos, o áudio e a orientação da tela ainda precisam de nova conferência em Android físico.

## Rodar localmente no computador

Qualquer servidor estático serve — o jogo não tem build nem dependências para jogar. Na raiz do repositório:

```sh
python3 -m http.server 8096 --bind 127.0.0.1
```

Depois abra `http://127.0.0.1:8096/Index.html` no navegador (o **I** de `Index.html` é maiúsculo). Servir por HTTP, em vez de abrir o arquivo direto, evita bloqueios do navegador ao carregar áudios, imagens e o progresso salvo. Para parar o servidor, `Ctrl+C` no terminal. No Android, veja [Primeira partida no Android](#primeira-partida-no-android) acima e o [guia completo](docs/JOGAR.md).

## Estrutura de pastas

| Pasta | O que tem |
| --- | --- |
| `Index.html` + `menu/` | Menu principal panorâmico, nova partida, configurações e créditos. |
| `cutscene/` | A abertura “A Noite Estilhaçada” (78 s): cenas, narração, trilha e legendas. |
| `game/prologue/` | O Capítulo I jogável: casa, largo de Brumavale, história, Diário e testes. |
| `game/` (raiz) | Fase adulta separada da história do menino: terreno, câmera, quadros do herói, combate contra três Sombras, HUD de vida e game over com Retentar. |
| `assets/` | Artes e quadros de animação: criança, herói adulto, efeitos e imagens do menu. |
| `systems/` | Tela cheia/orientação (com aviso dispensável para girar o aparelho) e o sistema de combate da fase adulta (`combate.js`); câmera e inventário seguem em desenvolvimento. |
| `docs/` | Guias: [jogar](docs/JOGAR.md), [bugs](docs/BUGS.md), [continuidade](docs/CONTINUIDADE.md) e [testes](docs/TESTES.md). |
| `tools/` | Scripts de apoio para gerar/embutir artes. Não são carregados pelo jogo. |

Copiar só uma pasta deixa o jogo incompleto: o capítulo, por exemplo, usa artes de `cutscene/art/`. Baixe ou clone o repositório inteiro.

## Estado atual do desenvolvimento

- **Jogável:** menu, abertura, os três cômodos da casa, as sete marcas, o encontro com o avô, o largo de Brumavale, a ajuda à moradora, a entrega da broa ao avô e o gancho da chama, com exploração livre depois disso. Controles por toque no celular e por teclado no prólogo (setas/A-D, Espaço, E — ver a tabela acima). Em retrato aparece um aviso dispensável para girar o aparelho, e o jogo continua jogável sem girar.
- **Fase adulta (separada da história):** combate pronto contra três Sombras, com HUD de vida, placar de Sombras derrotadas, game over com Retentar/respawn e teclado completo (setas/A-D andam, Espaço/W/↑ pulam, J/K/F/E ou clique atacam), além dos botões de toque. Ela ainda não faz parte da sequência da história do menino.
- **Em desenvolvimento:** a continuação da história depois do gancho da chama, a magia e o combate da criança.
- **Pendente de conferência:** fluidez, dois dedos, áudio e rotação em Android físico (ver [bugs conhecidos](docs/BUGS.md)).

## Como testar

Resumo rápido; o passo a passo completo, com limites de cada resultado, está em [docs/TESTES.md](docs/TESTES.md).

1. **Manual:** suba o servidor estático acima, abra o menu, comece um **Novo Jogo**, pule ou assista à abertura e jogue o primeiro minuto (janela, Diário, banquinho). Confira o console do navegador: não deve aparecer erro novo nem arquivo faltando (404).
2. **Diagnóstico sem navegador** (Node.js): roda o capítulo simulado e gera capturas — comando pronto em [TESTES.md](docs/TESTES.md#repetir-o-diagnóstico-sem-navegador).
3. **Chromium/Playwright:** os roteiros em `game/prologue/tests/` cobrem percurso, portas e enquadramento em vários formatos de tela — ver [TESTES.md](docs/TESTES.md#repetir-no-chromium).
4. **Android físico:** checklist em [TESTES.md](docs/TESTES.md#checklist-para-android-físico). Resultado em emulador ou desktop não substitui essa conferência.

## Performance e tamanho do repositório

- A arte do menu (`assets/imagens/menu_eldoria_panorama.webp`, ~2,3 MB) é o maior arquivo da primeira tela; ela é pré-carregada (`preload` + `fetchpriority="high"`) para o menu não abrir sem fundo. Se um dia ela for recomprimida, manter o formato WebP e conferir o enquadramento dos botões, que segue a mesma proporção da imagem.
- Dois ZIPs grandes foram removidos da árvore por duplicação comprovada: o pacote de 94 quadros do herói (idêntico, arquivo a arquivo, aos PNGs soltos na mesma pasta) e um plugin de editor que não faz parte do jogo. Isso corta o download de uma cópia nova, mas **não** apaga o histórico do Git — quem já clonou continua com os objetos antigos até reclonar.
- Recomendações futuras, ainda não aplicadas: recomprimir a panorâmica do menu e os WebP grandes da abertura; avaliar a imagem `menu_eldoria.webp`, que existe em duas pastas idênticas (`menu/` e `assets/imagens/`) sem ser referenciada pelo código atual — mantida por ser arte original, remover só com decisão do autor; e considerar quadros do herói em WebP no lugar de PNG quando a fase adulta avançar.
- Antes de versionar um arquivo grande novo, confira se ele já não existe solto no repositório. O `.gitignore` cobre sistema, editores e temporários, mas de propósito não ignora assets do jogo.
