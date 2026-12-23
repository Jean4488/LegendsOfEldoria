# Legends of Eldoria

**Capítulo I · A Casa do Limiar** — aventura 2D em português para celular na horizontal e computador. Versão alfa jogável no navegador.

Um menino de nove anos acorda em Brumavale. O cobertor continua quente, o pão está na mesa e um passarinho parou no meio do voo. Por que a casa inteira está em silêncio?

[**Baixar o jogo completo desta branch em ZIP**](https://github.com/Jean4488/LegendsOfEldoria/archive/refs/heads/feat/casa-do-limiar.zip) · [Como jogar](docs/JOGAR.md) · [Bugs e soluções](docs/BUGS.md) · [Guia do projeto](docs/CONTINUIDADE.md) · [Testes](docs/TESTES.md)

![O menino ao lado do poço de Brumavale, entre as casas e as bancas do largo](docs/imagens/brumavale.webp)

*Largo do poço, renderizado com o código e as pinturas do jogo. A captura mostra o Canvas sem os botões da página.*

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

Já dá para explorar os três cômodos da casa, investigar as sete marcas, encontrar o avô, sair para o largo, ajudar uma moradora e voltar. A exploração continua livre depois dessa atividade. O próximo trecho da história, a magia e o combate da criança ainda estão em desenvolvimento. O protótipo com o adulto continua separado.

- **Para jogar** — [instalação, controles, saves e solução opcional do capítulo](docs/JOGAR.md).
- **Para relatar um problema** — [o que já foi reproduzido, como contornar e como abrir um relato](docs/BUGS.md).
- **Para continuar o desenvolvimento** — [história, arquitetura, regras de progresso, branches e prioridades](docs/CONTINUIDADE.md).
- **Para revisar uma alteração** — [testes automatizados, validação no Android e limites dos resultados](docs/TESTES.md).

A fluidez, o uso de dois dedos, o áudio e a orientação da tela ainda precisam de nova conferência em Android físico.
