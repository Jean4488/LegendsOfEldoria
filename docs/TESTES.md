# Testes do Capítulo I

[Início](../README.md) · [Como jogar](JOGAR.md) · [Bugs conhecidos](BUGS.md) · [Guia técnico](CONTINUIDADE.md)

## Resultados desta revisão

Referência de jogo em 23/12/2026 — [`a37a51d`](https://github.com/Jean4488/LegendsOfEldoria/commit/a37a51dd225a928524551798b698f0b3d2a71b13). Esta entrega acrescenta documentação, imagens de referência e um diagnóstico de desenvolvimento. Nenhum script carregado pela partida mudou.

| Verificação | Resultado e limite |
| --- | --- |
| Integridade dos arquivos consultados | 100 arquivos de origem conferidos pelos identificadores de objeto do Git, incluindo os 30 PNGs infantis. A conferência cobre a seleção usada na revisão. |
| Sintaxe | `node --check` passou nos 21 arquivos JS e CJS consultados, incluindo o novo diagnóstico. |
| Servidor local | 90 arquivos de HTML, CSS, JS, PNG, WebP e MP3 retornaram HTTP 200 com o conteúdo esperado em `127.0.0.1:8096`. Os oito WebP embutidos na abertura coincidiram com os arquivos de origem. |
| Node e Canvas | Passou em 640 × 360, 720 × 360, 800 × 360 e 840 × 360. Os quatro formatos também reproduziram os avisos B01 a B04. |
| Chromium nesta revisão | Os três roteiros Playwright pararam na inicialização por falta do executável do Chromium no ambiente. Nenhum resultado novo de navegador foi obtido. |
| Android físico | Pendente em Chrome e na prévia do Acode. Desempenho, toque, som e rotação continuam sem validação nesta revisão. |

O [histórico do PR #3](https://github.com/Jean4488/LegendsOfEldoria/pull/3) registra validação anterior no Chromium, incluindo o percurso e as capturas nos quatro formatos, as seis passagens, tela cheia e redimensionamento. A abertura completa também foi testada em uma revisão anterior. Trate esses resultados como histórico.

## Repetir o diagnóstico sem navegador

Use um computador com Node.js e npm. Os comandos abaixo são para um terminal compatível com Bash na raiz do repositório. O diretório temporário mantém as dependências de teste e as capturas fora do jogo. Quem só vai jogar pode ignorar esta seção.

```sh
qa=$(mktemp -d) &&
npm install --prefix "$qa" --no-save --package-lock=false @napi-rs/canvas@0.1.100 &&
NODE_PATH="$qa/node_modules" node game/prologue/tests/diagnostico.cjs "$qa/capturas" &&
printf 'Capturas em %s\n' "$qa/capturas"
```

O [diagnóstico](../game/prologue/tests/diagnostico.cjs) usa os scripts originais e os WebP locais, com Node 24.24.0 e `@napi-rs/canvas` 0.1.100 nesta execução. Ele simula a página, os botões, o armazenamento e um relógio a 30 passos por segundo. Executa o menu para conferir as decisões de navegação e entra diretamente no capítulo. Confere o destino de **Pular** no HTML, sem reproduzir o filme.

- Verifica o menu sem save, o checkpoint técnico isolado, a preferência pelo capítulo, o formato antigo com `ended` e o limite superior de vida.
- Exercita as poses do despertar, a janela, o brinquedo, a lareira, as duas laterais e o assento do banco, a mesa, o retrato, a repetição do corredor e uma tentativa errada e outra correta no disco.
- Segue a luz, passa pelo segundo despertar, fala com o avô, chega ao poço, ajuda a moradora, testa o Diário, redimensiona a tela, restaura a partida e volta para casa.
- **PASS** indica que as verificações obrigatórias passaram. **AVISO** indica um sintoma que foi observado no mesmo percurso. Uma falha de asserção encerra o comando com erro. A ausência de um aviso isolado ainda exige teste reproduzindo os passos do [registro de bugs](BUGS.md).

O argumento final é opcional. Ele grava [despertar](imagens/despertar.webp), [quarto](imagens/quarto.webp), [sala](imagens/sala.webp) e [largo](imagens/brumavale.webp) no formato 20:9. As imagens registram o Canvas. Botões, falas e cabeçalho pertencem ao HTML. O ensaio não mede FPS, não toca áudio e não reproduz permissões, gestos físicos ou CSS de navegador.

## Repetir no Chromium

No primeiro terminal, a partir da raiz de uma cópia de teste, use uma porta livre. Evite uma origem onde exista uma partida importante.

```sh
python3 -m http.server 8097 --bind 127.0.0.1
```

No segundo terminal, também na raiz, instale o Playwright localmente para o teste. A instalação das ferramentas requer internet.

```sh
qa=$(mktemp -d) &&
npm install --prefix "$qa" --no-save --package-lock=false playwright &&
"$qa/node_modules/.bin/playwright" install chromium
```

Se já houver um Chromium compatível, defina `CHROMIUM_PATH` com o caminho do executável e dispense a última linha de instalação, retirando também o `&&` que a precede. Confira se a URL termina com a barra.

```sh
export NODE_PATH="$qa/node_modules"
export ELDORIA_URL=http://127.0.0.1:8097/
node game/prologue/tests/percurso.cjs
node game/prologue/tests/portas.cjs
node game/prologue/tests/enquadramento.cjs "$qa/capturas"
```

| Roteiro | O que cobre |
| --- | --- |
| [percurso.cjs](../game/prologue/tests/percurso.cjs) | Menu, abertura pulada, investigação, disco, vila, retomada e convivência dos saves. O roteiro usa pulos automáticos ao andar. Teste também o primeiro passo sem pular. |
| [portas.cjs](../game/prologue/tests/portas.cjs) | Quatro destinos internos e duas travessias da porta azul, com recusa simulada de tela cheia e tentativa manual. |
| [enquadramento.cjs](../game/prologue/tests/enquadramento.cjs) | Capturas da página em 16:9, 18:9, 20:9 e 21:9. Inspecione as imagens para conferir pés, escala, câmera, ave e controles. |

Os roteiros usam páginas de teste locais e iniciam o Chromium com `--no-sandbox`. Use um ambiente isolado para esse repositório. Fazer os testes diretamente no navegador do celular continua necessário.

## Checklist para Android físico

Registre modelo, Android, aplicativo e versão, orientação, porta, revisão do Git ou ZIP e estado inicial do save. Repita em Chrome e Acode. Ao comparar versões use pastas e portas separadas.

- [ ] Começar com uma origem sem save. Confirmar a versão pelo `layout.js` e conferir o carregamento com Wi-Fi e dados móveis desligados depois da instalação.
- [ ] Assistir aos 78 segundos sem pular. Conferir voz, música, legendas, transição única para o quarto e retorno após trocar de aplicativo. Em outro teste, usar **Pular**.
- [ ] Permitir e recusar tela cheia, usar **⛶**, girar o aparelho e verificar se a câmera, os controles e os recortes de tela preservam a posição.
- [ ] Observar o travesseiro, o colchão e a descida nos dois despertares. Tentar andar sem pular e depois usar dois dedos. Repetir a interação no ar de B02.
- [ ] Verificar os pés ao parar dos dois lados de cada sólido, pousar em cima e descer. Comparar as laterais dos interiores e o tamanho relativo do menino e do avô.
- [ ] Conferir se uma fala parcial se completa antes de avançar. Testar toque rápido, texto com acentos, movimento reduzido, Diário e nova observação andando.
- [ ] Observar a ave no Limiar e depois por oito segundos na casa real. Examinar a janela duas vezes. Conferir texto, movimento e som.
- [ ] Completar a investigação. Tentar encaixar o disco fora de posição, soltar, abrir de novo e resolver. Conferir corredor, clarão, avô e as seis passagens de ida e volta.
- [ ] Examinar o poço, erguer o balde e ajudar a moradora. Voltar ao menu e usar **Continuar**. Confirmar local, vida, Diário e estado da bilha.
- [ ] Em origens de teste, conferir save técnico sozinho, ambos os saves, ausência de save, bloqueio de armazenamento e recuperação após uma imagem indisponível. Evitar apagar a partida pessoal.
- [ ] Anotar tempo de carregamento, engasgos em cada troca de ambiente, resposta dos polegares, volume no alto-falante e legibilidade. Registrar em [um relato reproduzível](BUGS.md#como-relatar).

Considere uma correção verificada no aparelho quando os passos originais funcionarem na revisão identificada. Registre também o que ficou sem testar.
