# Legends of Eldoria — Remake (especificação de integração)

Jogo completo em página única: `remake/index.html` carrega, nesta ordem,
`js/audio.js`, `js/art.js`, `js/core.js`, `js/story1.js`, `js/story2.js`.
Scripts clássicos (sem módulos), tudo em pt-BR, sem dependências externas
(fontes do sistema; nada de CDN). Assets existentes via caminho relativo
`../` (ex.: `../cutscene/art/scene-1.webp`, `../game/prologue/art/menino.webp`,
`../assets/imagens/menu_eldoria_panorama.webp`).

## API global (core.js define, story1/story2 usam)

```js
window.Game = {
  state,            // {scene, flags:{}, hp, maxHp, objective, chapter}
  save(), load(), newGame(), continueGame(),
  goto(sceneId),    // troca de cena registrada
  register(id, sceneDef),
  say(lines, onDone),   // lines: [{who, text}] ou strings; avança com E/toque/clique
  setObjective(text),
  flag(name, value), has(name),
  toast(text),
  fade(cb),         // fade out/in
  input,            // {left,right,jump,action,attack,pause} booleanos + pressed{}
  audio,            // de audio.js
  art,              // de art.js
}
```

Cena: `{ enter(G), exit(G), update(G, dt), draw(G, ctx, w, h) }`.
Canvas lógico 960x540, escalado por CSS mantendo proporção; retrato jogável
(canvas menor, HUD adaptado). Coordenadas de desenho sempre em 960x540.

Player padrão (core): `G.player = {x,y,vx,vy,dir,onGround,hp}` com física
simples de plataforma (gravidade, chão por cena via `scene.groundY` ou
plataformas `scene.platforms=[{x,y,w}]`). Cenas podem desligar com
`scene.noPlayer=true` (menu, cutscene, cartelas).

Diálogo: caixa inferior, nome de quem fala, efeito máquina de escrever,
avança com ação/clique/toque; enquanto diálogo ativo, player não anda.
Objetivo: faixa superior discreta. Diário: tecla Tab/Q ou botão 📖 mostra
objetivo atual + resumo dos capítulos (overlay simples do core).

Save: localStorage `eldoria_remake_v1` = {scene, flags, hp, objective,
chapter, checkpoint}. `G.checkpoint(sceneId)` grava ponto de retorno;
morte → tela "Você caiu…" com Retentar (volta ao checkpoint, hp cheio).
Menu: Novo Jogo / Continuar (se houver save) / Como Jogar / Créditos.

Controles: setas/A-D mover, Espaço/W/↑ pular, E interagir/avançar diálogo,
J/K/F atacar (cap. 2), Q diário, M mudo. Toque: botões na tela
(◀ ▶ esquerda; ⬆ pulo, ✋ ação, ⚔ ataque direita), mostrados sempre em
telas de toque. Botão de tela cheia no canto.

## História (nomes novos permitidos)

- Menino: **Elian**, 9 anos. Avô: **Tomás**, ex-guardião da chama.
  Avó falecida: **Lúcia**, guardiã anterior. Moradora: **Dona Marta**.
  Pássaro: **Piu**. Cavalinho: Trovão (mantém).
- Cutscene refeita "A Noite Estilhaçada" (6 painéis, arte existente,
  texto novo, avanço por clique/E + auto, pulável).
- Capítulo I "A Casa do Limiar": despertar no Limiar (quarto/sala/corredor
  congelados, pistas, disco das sete marcas — puzzle girar), segundo
  despertar, manhã em Brumavale (avô, poço, Dona Marta, broa, entrega,
  aviso), gancho no largo (voz imitando o avô) — e desta vez CONTINUA:
  Elian conta ao avô, Tomás revela ser guardião, entrega a **Lanterna da
  Vigília** e parte com ele ao entardecer. Fim do capítulo com cartela.
- Capítulo II "A Chama da Serra": caminho noturno (exploração + plataformas),
  Sombras variadas (Rastejante, Investidora, Tecelã que atira), habilidade
  **Fagulha** (projétil de luz, tecla J / botão ⚔, com recarga) e depois
  **Clarão** (empurra Sombras, tecla K ou ataque carregado — simplificar:
  tecla L/botão ✨ com recarga longa). Santuário da chama, chefão
  **O Chamador** (imita vozes: avô, mãe, o próprio Elian; fases: invoca
  Sombras, investidas, apaga a lanterna e Elian reacende com memórias —
  interações), vitória respondendo com o próprio nome, chama reacendida.
- Final: amanhecer em Brumavale, broa na janela explicada (fatia para
  Lúcia), Tomás passa a vigília a Elian, cartela final + epílogo curto
  jogável ou narrado do Elian adulto guardião. Créditos. "Fim — obrigado
  por jogar", volta ao menu, save marca concluído.

## Frentes

- A (core): remake/index.html, remake/style.css, remake/js/core.js
- B (arte+áudio): remake/js/art.js, remake/js/audio.js
- C (cap.1): remake/js/story1.js (cutscene + capítulo I)
- D (cap.2): remake/js/story2.js (capítulo II + chefão + final)

art.js expõe `window.Art = { img(path), drawRoom(ctx,kind,t), drawBoy(ctx,x,y,dir,frame,opts), drawGrandpa(...), drawMarta(...), drawShadow(ctx,kind,x,y,t,hp), drawFlame(ctx,x,y,s,t), drawPanel(ctx,img,t) }`
usando sprites existentes quando bons (menino.webp atlas 4 linhas de células
229px: espera/caminhada/corrida/salto; avo.webp; pinturas quarto/sala/
corredor/largo.webp como fundos) e Canvas procedural para o resto
(serra, santuário, Sombras, partículas).
audio.js expõe `window.GameAudio = { start(), music(mood), sfx(name), toggleMute(), muted }`
com WebAudio sintetizado (sem arquivos): moods menu/casa/vila/noite/chefe/final;
sfx: passo, pulo, dialogo, item, golpe, dano, fagulha, chama, porta.

## Progressão mágica + árvore de habilidades (js/skills.js)

Elian começa **sem poderes** (botões ⚔/✨ de toque escondidos; J/L antes
de aprender dão explicação diegética). Aprendizado: Fagulha instável no
treino com Tomás (cap2-inicio, 3 acertos, 1ª tentativa sempre apaga),
Clarão instável após o trecho I (1º sai curto), domínio ao reacender a
lanterna no santuário (falha cai pela metade). Falha de feitiço:
Fagulha 38%→~4% e Clarão 30%→~4% conforme a maestria (XP por conjurar/
acertar/errar; níveis Aprendiz/Firme/Seguro/Mestre), menos nós da árvore;
2 falhas seguidas ⇒ próxima garantida. Modos: apagou/torta/estourou
(Fagulha), clarão curto (empurra, não machuca). Árvore (H ou 🌟, também
pelo diário; pausa o jogo): 15 nós, 3 ramos (Fagulha/Clarão/Lanterna),
custo total 21, pontos de memória 14 por jogada (marcos/memórias/chefão).
Estado em `state.flags.prog` (save existente, migração segura em
`EldoriaSkills.ensure`); flags novas: `fagulha_treino_ok`,
`trecho_limpo_1/2/3`, `santuario_entrou`, `lanterna_reacendida_chefe`.
API: `G.skills` / `window.EldoriaSkills` (failChance, rollCast, effects,
canUnlock, unlock, tick, mastery) e `G.openSkills()`. Efeitos dos nós
são lidos em story2 via `effOf(G)` e no core (velocidade).
