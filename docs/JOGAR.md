# Como jogar Legends of Eldoria

[Início](../README.md) · [Problemas frequentes](BUGS.md) · [Testes](TESTES.md)

O jogo roda em uma página local. Para a primeira partida, escolha **uma** das opções abaixo. O ZIP contém o projeto inteiro. Depois do download, o caminho normal do menu ao largo usa imagens, scripts e áudio locais.

## Termux e Chrome

O [bloco de primeira instalação](../README.md#primeira-partida-no-android) baixa a branch `feat/casa-do-limiar` em `$HOME/eldoria-cap1`. Ela fica dentro do Termux. A pasta antiga do Android e os arquivos que você editou no Acode ficam intactos.

### Reabrir no Termux

Cole este bloco quando o servidor estiver parado. Ele serve exatamente a pasta instalada, mesmo que o terminal tenha aberto em outra.

```sh
cd "$HOME/eldoria-cap1" &&
pwd &&
git branch --show-current &&
git log -1 --oneline &&
grep 'viewHeight: 380' game/prologue/layout.js &&
python -m http.server 8096 --bind 127.0.0.1
```

Com `Serving HTTP` na tela, vá ao Chrome e abra o menu pelo endereço completo.

```text
http://127.0.0.1:8096/Index.html
```

- Deixe o Termux em execução. As linhas com `GET` e `200` mostram pedidos atendidos. Para parar o servidor, volte ao Termux e use **Ctrl+C**.
- Se aparecer `Address already in use`, já existe um processo nessa porta. Pare seu servidor anterior na aba em que ele foi iniciado ou use `8097` tanto no comando quanto no endereço. A outra porta tem seu próprio save.
- Se o Git avisar que a pasta já existe, confira a branch no bloco acima. Se tiver outra cópia, use um novo nome de pasta em todos os comandos da instalação. Evite apagar uma pasta que possa ter trabalho seu.
- Se aparecer `No such file or directory`, o caminho indicado não existe naquela cópia. [Veja como localizar a pasta certa](BUGS.md#apareceu-o-adulto).

### Atualizar uma cópia feita com Git

Pare o servidor. Confira se a branch é `feat/casa-do-limiar` e se não há alterações locais com o primeiro bloco.

```sh
cd "$HOME/eldoria-cap1" && git status --short --branch
```

Se estiver em outra branch ou houver arquivos modificados, conserve essa cópia e instale em outra pasta. Se estiver na branch certa e a cópia estiver limpa, o comando abaixo aceita apenas avanço direto do histórico.

```sh
cd "$HOME/eldoria-cap1" &&
test "$(git branch --show-current)" = feat/casa-do-limiar &&
test -z "$(git status --porcelain)" &&
git pull --ff-only &&
git log -1 --oneline
```

Use o bloco de [reabertura](#reabrir-no-termux). Para testar outra revisão em paralelo, mantenha pastas e portas diferentes. Para voltar, encerre a sessão de teste e reabra a cópia anterior no endereço dela. Trocar de versão do código não desfaz alterações no save.

## Acode e ZIP no Android

1. [Baixe a aventura do menino em ZIP](https://github.com/Jean4488/LegendsOfEldoria/archive/refs/heads/feat/casa-do-limiar.zip). **O link do ZIP inicia um download.** Extraia o conteúdo em uma pasta nova, fora de instalações anteriores.
2. No Acode, abra a pasta extraída. Se houver uma pasta dentro da outra, entre até encontrar `Index.html` ao lado de `assets`, `cutscene`, `game`, `menu` e `systems`. Confira se existe `game/prologue/layout.js`.
3. Selecione o `Index.html` dessa raiz e use a prévia que serve o projeto por HTTP. Abrir só o HTML pelo gerenciador de arquivos pode impedir o carregamento de imagens e áudio.
4. Se a prévia limitar som ou tela cheia, use o Chrome com o servidor do Termux. A prévia do Acode pode ter armazenamento próprio.

**Já extraiu o ZIP e quer usar o Termux sem baixar de novo?** Conceda acesso com `termux-setup-storage` se necessário. O comando abaixo procura a assinatura desta versão nas pastas de Download e lista os caminhos completos.

```sh
find "$HOME/storage/downloads/" -type f -path '*/game/prologue/layout.js' -exec grep -l 'viewHeight: 380' {} +
```

Copie apenas a parte do caminho que vem **antes** de `/game/prologue/layout.js`. No próximo bloco, cole essa parte quando o Termux pedir a pasta e pressione Enter. Use o mesmo endereço do Chrome da seção anterior.

```sh
printf 'Pasta do jogo: '
IFS= read -r pasta &&
test -f "$pasta/Index.html" &&
grep 'viewHeight: 380' "$pasta/game/prologue/layout.js" &&
python -m http.server 8096 --bind 127.0.0.1 --directory "$pasta"
```

## Computador

Extraia o mesmo ZIP e abra um terminal na pasta de `Index.html`. Com Python 3, execute o comando abaixo. No Windows, se necessário, substitua `python3` por `py -3`.

```sh
python3 -m http.server 8096 --bind 127.0.0.1
```

Abra [http://127.0.0.1:8096/Index.html](http://127.0.0.1:8096/Index.html) no próprio computador. O endereço `127.0.0.1` sempre aponta para o aparelho onde o navegador está aberto. Não há etapa de compilação nem instalação de Node para jogar.

## Controles e preferências

| Quero… | Como fazer |
| --- | --- |
| Começar | **Novo Jogo → Sim, Iniciar**. A abertura começa sozinha quando os recursos estiverem prontos. **Pular** leva ao quarto. |
| Retomar | Use **Continuar** no menu. Se a abertura pausou ao trocar de aplicativo, use **Retomar abertura**. |
| Andar, correr e pular | Use ‹ e ›, ← e → ou A e D. Segurar uma direção por cerca de 0,85 s faz o menino correr. Combine direção com **Pular**, Espaço, W ou ↑. |
| Examinar ou conversar | Aproxime-se até o losango aparecer. Toque no botão com o nome do alvo ou use E. Enter também funciona quando o foco está fora dos botões e links. |
| Ler uma fala | Toque no balão ou use E, Enter ou Espaço. Se a frase ainda estiver sendo escrita, o primeiro toque completa e o seguinte avança. Com movimento reduzido ela pode aparecer inteira. |
| Consultar o objetivo | Toque em **Diário**. O jogo lembra se estava aberto. Uma segunda observação curta pode aparecer enquanto você anda. |
| Controlar o som | Ajuste música e efeitos em **Configurações** e toque em **Voltar ao Menu**. A voz da abertura é uma faixa separada. Se o navegador bloquear o áudio, use **Ativar som**. Os diálogos da casa são escritos. |
| Usar a tela toda | Gire o celular na horizontal. O jogo tenta entrar em tela cheia ao iniciar ou continuar. Após mudar de página pode ser necessário outro toque. Use **⛶** quando disponível. A trava de orientação depende do navegador. |

## O que fica salvo

O progresso fica no navegador, por aparelho, perfil e origem. Para voltar à sua partida, use **o mesmo navegador, endereço e porta**. `localhost` e `127.0.0.1` são origens diferentes. Duas pastas servidas no mesmo endereço e porta compartilham o mesmo armazenamento. Limpar dados do site ou encerrar uma sessão anônima pode apagar a partida. Não há sincronização pela conta do GitHub.

O capítulo registra cômodo, posição horizontal, etapa, pistas, observações, vida, Diário e atividade do poço. Termine as falas antes de sair. A retomada não guarda o instante exato de um salto, da abertura ou da rotação do disco. Para testar do zero sem tocar no progresso habitual, use uma **porta ainda sem partida**.

## Ajuda para avançar

<details>
<summary>Mostrar percurso completo com a solução das sete marcas</summary>

1. **Quarto** — termine “Vô…?” e espere o menino chegar ao chão. Segure a direita e pule o banquinho. Examine a **Janela** e termine as falas. Cama e brinquedo dão contexto. Pule o baú e siga pela passagem à direita.
2. **Sala** — investigue **Lareira** e **Mesa** depois da janela. Pule o banco para chegar ao outro lado. O retrato é opcional. O Diário passa a indicar “Experimente a porta azul”.
3. **Corredor** — use a **Porta azul** e termine a conversa. Reaparecer no mesmo corredor faz parte do mistério. Caminhe para a direita até **Sete marcas**, na mesa do corredor.
4. **Disco** — toque em **Girar** até ler “A luz alcança o risco.” e depois em **Encaixar**. Partindo de “Marca 2 de sete”, são seis giros. **Soltar** fecha o disco. Ao reabri-lo, ele volta à posição inicial.
5. **Luz** — avance para a direita, em direção ao clarão, e termine as falas. No segundo despertar, espere sair da cama, pule de novo e procure o **Avô** na sala. Termine a conversa para liberar a saída.
6. **Largo** — use a porta azul no corredor. Vá à direita, examine **Poço** e use **Erguer balde** no mesmo lugar. Fale com a **Moradora** mais à direita. Quando o Diário disser “A moradora encheu a bilha”, você chegou ao último evento desta versão.
7. **Volta** — caminhe para a esquerda até a porta azul do largo. O retorno passa por corredor, sala e quarto. Dá para continuar explorando.

</details>

[Relatar um bug ou conferir um bloqueio](BUGS.md) · [Voltar ao início](../README.md)
