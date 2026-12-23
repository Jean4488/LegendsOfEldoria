/* Legends of Eldoria — Remake · Frente A (core + motor visual/game feel)
 *
 * Define window.Game (ver remake/SPEC.md):
 *   state, save/load/newGame/continueGame, goto/register, say,
 *   setObjective, flag/has, toast, fade/fadeTo, checkpoint, input,
 *   audio, art, player (física de plataforma), die/damage/heal,
 *   drawPlayer, shake(dur,amp) [legado], chapterCard, fx (abaixo).
 * Progressão mágica/árvore: js/skills.js (window.EldoriaSkills, G.skills);
 *   H ou 🌟 abre a árvore (pausa o jogo, como o diário), G.openSkills().
 *   Elian começa sem poderes: ⚔/✨ de toque só aparecem ao aprender.
 *
 * === G.fx — API de efeitos (story1/story2 podem usar à vontade) ===
 *   G.fx.burst(x, y, opts)      explosão de partículas em (x,y) lógicos.
 *       opts: {count, color, colors:[], speed, spread(rad), angle(rad),
 *              life(seg), size, gravity, drag, wind, shape, glow, preset}
 *       shape: 'circle'|'spark'|'dust'|'ember'|'petal'|'leaf'|'ring'|'star'
 *       preset: 'impacto'|'fagulha'|'poeira'|'brasa'|'petala'|'folha'|
 *               'anel'|'cura'|'sombra'  (atalhos; opts sobrescreve)
 *   G.fx.ambient(tipo, on, opts)  clima contínuo: 'vagalumes'|'brasas'|
 *       'poeira'|'folhas'|'petalas'|'chuva'|'neve'. on=false desliga.
 *       opts:{rate} partículas/seg. Sem chamar nada, o core liga um clima
 *       padrão por cena (menu/noite=vagalumes, casa=poeira, final=pétalas).
 *   G.fx.shake(forca, dur)      tremor de câmera (forca 0..1, dur seg).
 *   G.fx.hitStop(ms)            congela o mundo por ms (impacto).
 *   G.fx.flash(cor, alpha, dur) clarão de tela (alpha 0..1, dur seg).
 *   G.fx.slowmo(fator, dur)     câmera lenta (fator 0..1, dur seg reais).
 *   G.fx.light(x, y, raio, cor, intensidade)
 *       luz dinâmica aditiva (bloom). Chamar TODO frame (no draw ou no
 *       update da cena); some no frame seguinte se não chamar de novo.
 *   G.fx.transition(tipo, cb, opts)  transição cinematográfica; cb roda
 *       no meio (tela coberta). tipo: 'fade'|'iris'|'cortina'|'wipe'.
 *       opts:{dur, color, x, y} (x,y = centro da íris).
 *   G.fx.cameraZoom(alvo, dur[, x, y[, opts]])  zoom suave (1=normal,
 *       1.25=perto) com foco FIXO capturado na chamada (x,y do mundo ou
 *       posição do player naquele instante; não persegue o player).
 *       Com x,y é pulso: volta a 1 sozinho (opts.hold = espera extra).
 *       Sem x,y, lease de segurança de 20s (opts.hold/opts.lease mudam)
 *       garante o retorno mesmo se a cena esquecer de voltar. Volta a 1
 *       a cada goto. Não remapeia o ponteiro: evite zoom em puzzle de
 *       clique preciso (use G.screenToWorld p/ converter o clique).
 *   G.fx.letterbox(on, altura)  barras de cinema; on=null volta ao auto
 *       (diálogo/cutscene/cartela ligam sozinhos).
 *   G.fx.grade(nome|obj|null)   correção de cor: 'noite'|'casa'|'vila'|
 *       'entardecer'|'limiar'|'chefe'|'amanhecer'|'neutro' ou
 *       {tint:'#rrggbb', alpha, vignette, grain}. null = automático
 *       (pela cena/música). Transição suave entre grades.
 *   G.fx.chapterCard(titulo, subtitulo, cb)  cartela cinematográfica;
 *       cb roda quando a cartela começa a revelar a cena seguinte.
 *   G.fx.setQuality('auto'|'alta'|'media'|'baixa'), G.fx.quality (leitura)
 *   G.fx.tween(obj, vars)       tween numérico (GSAP se houver CDN,
 *       senão motor interno idêntico). vars:{dur,delay,ease,onComplete,
 *       ...propriedadesNuméricas}. ease:'outCubic'|'outBack'|'outExpo'|
 *       'inOut'|'inQuad'|'outElastic'.
 * Cena pode declarar: grade, ambient:'vagalumes'|[...], cinematic:true,
 * letterbox:44 — o core aplica ao entrar (enter pode sobrescrever via fx).
 *
 * Convenções (inalteradas):
 * - Canvas lógico 960x540; coordenadas de desenho sempre nesse espaço.
 *   O backing store escala por devicePixelRatio (teto 2, adaptativo).
 * - player.x = centro, player.y = pés (mesma âncora de Art.drawBoy).
 *   player.squash: >0 flexão de pouso, <0 impulsão do pulo — valor
 *   minúsculo e com teto (±0,03): é só um tempero de peso, quem conta a
 *   história é a POSE (quadros do atlas + inclinação), nunca deformação
 *   de escala gelatinosa. O core já passa p/ Art.drawBoy; cena com
 *   manualPlayer pode passar também:
 *   Art.drawBoy(ctx,x,y,dir,frame,{action,squash:G.player.squash,t}).
 * - Cena: { enter(G,opts), exit(G), update(G,dt), draw(G,ctx,w,h),
 *           groundY, platforms:[{x,y,w}], spawn:{x,y,dir}, noPlayer,
 *           music:'vila', bounds:{minX,maxX}, hideObjective, manualPlayer }
 * - input.pressed.X é "apertou neste frame"; input.X é "segurando".
 * - G.camera = {x,y} legado: desloca o MUNDO TODO (cena, NPCs, player,
 *   partículas), nunca só o player. Zerado a cada goto.
 *
 * === Câmera: UMA transformação mundo->tela (sem overscan) ===
 *   tela = foco + lookahead + shake + zoom * R(rot) * (mundo - G.camera - foco)
 *   foco: centro da tela ou ponto fixo do zoom; lookahead: deslocamento
 *   limitado (±8x/±4y) com deadzone — congela em diálogo/parada (sem
 *   deriva), velocidade limitada e sem overshoot; shake: ruído suave
 *   contínuo (sem senos de alta frequência/aliasing); rot: tremor leve.
 *   G.worldToScreen(x,y) / G.screenToWorld(x,y): mesma fórmula do draw.
 *   G.dialogue: {current:{who,text,portrait},queue,chars} (leitura);
 *   G.say(linhas,onDone,{onLine}) chama onLine(linha) a cada linha —
 *   o medalhão de retrato da caixa segue dialogue.current.who por linha.
 *   G.setObjectiveTarget(x,y[,rótulo]|null): marcador discreto do
 *   objetivo (some perto/em diálogo); cena pode declarar
 *   objectiveTarget(G)->{x,y,label}|null (tem prioridade).
 *   G.labelPos(x,y,w,h[,margem]): centro da etiqueta (âncora no mundo)
 *   clampado em espaço de tela; G.drawWorldLabel(ctx,texto,x,y,opts)
 *   desenha a etiqueta já clampada. G.debugCamera(): estado p/ testes.
 *   Parallax é só decorativo distante (arte); objetos/NPCs/etiquetas
 *   vivem no mundo e seguem esta transformação.
 * Tudo com guarda: sem GSAP/audio/art/story o jogo abre no menu.
 */
(function () {
  'use strict';

  var W = 960, H = 540;
  var SAVE_KEY = 'eldoria_remake_v1';
  var DEFAULT_GROUND = 468;

  /* ================= utilidades ================= */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  var EASES = {
    linear: function (t) { return t; },
    outCubic: function (t) { return 1 - Math.pow(1 - t, 3); },
    outExpo: function (t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); },
    inQuad: function (t) { return t * t; },
    inOut: function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },
    outBack: function (t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    outElastic: function (t) {
      if (t === 0 || t === 1) return t;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1;
    }
  };
  var GSAP_EASES = {
    linear: 'none', outCubic: 'power3.out', outExpo: 'expo.out',
    inQuad: 'power2.in', inOut: 'power2.inOut',
    outBack: 'back.out(1.7)', outElastic: 'elastic.out(1, 0.55)'
  };
  var REDUCED_MOTION = false;
  try {
    REDUCED_MOTION = !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) { REDUCED_MOTION = false; }

  /* Tween: GSAP quando o CDN carregou; senão motor interno equivalente.
     Só propriedades numéricas de objetos simples (estado de UI/câmera). */
  var fallbackTweens = [];
  function hasGsap() {
    return typeof window !== 'undefined' && window.gsap &&
      typeof window.gsap.to === 'function';
  }
  function tween(obj, vars) {
    vars = vars || {};
    var dur = vars.dur == null ? 0.4 : vars.dur;
    if (REDUCED_MOTION) dur = Math.min(dur, 0.05);
    if (hasGsap()) {
      var v = {
        duration: dur, delay: vars.delay || 0,
        ease: GSAP_EASES[vars.ease] || 'power3.out',
        overwrite: 'auto', onComplete: vars.onComplete || null
      };
      for (var k in vars) {
        if (typeof vars[k] === 'number' &&
            k !== 'dur' && k !== 'delay') v[k] = vars[k];
      }
      try { return window.gsap.to(obj, v); } catch (e) { /* cai p/ interno */ }
    }
    // motor interno: mata tweens antigos das mesmas propriedades
    var props = {};
    for (var key in vars) {
      if (typeof vars[key] === 'number' && key !== 'dur' && key !== 'delay') {
        props[key] = vars[key];
      }
    }
    for (var i = fallbackTweens.length - 1; i >= 0; i--) {
      var tw = fallbackTweens[i];
      if (tw.obj !== obj) continue;
      for (var p in props) delete tw.to[p];
      if (!Object.keys(tw.to).length) fallbackTweens.splice(i, 1);
    }
    var from = {};
    for (var q in props) from[q] = typeof obj[q] === 'number' ? obj[q] : 0;
    fallbackTweens.push({
      obj: obj, from: from, to: props, t: -(vars.delay || 0),
      dur: Math.max(0.001, dur), ease: EASES[vars.ease] || EASES.outCubic,
      onComplete: vars.onComplete || null
    });
    return null;
  }
  function killTweensOf(obj) {
    if (hasGsap()) { try { window.gsap.killTweensOf(obj); } catch (e) { /* ok */ } }
    for (var i = fallbackTweens.length - 1; i >= 0; i--) {
      if (fallbackTweens[i].obj === obj) fallbackTweens.splice(i, 1);
    }
  }
  function updateTweens(dt) {
    if (hasGsap() || !fallbackTweens.length) return;
    for (var i = fallbackTweens.length - 1; i >= 0; i--) {
      var tw = fallbackTweens[i];
      tw.t += dt;
      if (tw.t < 0) continue;
      var p = clamp(tw.t / tw.dur, 0, 1);
      var e = tw.ease(p);
      for (var k in tw.to) tw.obj[k] = lerp(tw.from[k], tw.to[k], e);
      if (p >= 1) {
        fallbackTweens.splice(i, 1);
        if (tw.onComplete) { try { tw.onComplete(); } catch (err) { /* ok */ } }
      }
    }
  }

  /* ================= estado ================= */
  var state = {
    scene: 'menu',
    flags: {},
    hp: 5,
    maxHp: 5,
    objective: '',
    chapter: 0,
    showHp: false,
    checkpoint: null,
    spawn: null,
    completed: false,
    difficulty: 'normal'
  };

  /* ================= dificuldade =================
     Multiplicadores lidos pelo combate (story2 via G.difficultyInfo()).
     Normal é o balanceamento de referência (desafiador); Fácil alivia
     vida/dano/velocidade das Sombras e aumenta cura/invencibilidade;
     Difícil aperta tudo e ainda soma Sombras extras nas ondas.
     cd = multiplicador dos tempos de recarga dos ataques inimigos
     (menor = atacam com mais frequência). */
  var DIFFICULTIES = {
    facil:   { id: 'facil',   label: 'Fácil',   hp: 0.72, dmg: 0.65, speed: 0.90,
               cd: 1.35, heal: 1.60, invuln: 1.25, extraWave: -1,
               desc: 'Sombras mais fracas e lentas, mais cura. Para curtir a história.' },
    normal:  { id: 'normal',  label: 'Normal',  hp: 1,    dmg: 1,    speed: 1,
               cd: 1,    heal: 1,    invuln: 0.85, extraWave: 0,
               desc: 'O desafio pensado para a serra: desvie, puna e guarde o Clarão.' },
    dificil: { id: 'dificil', label: 'Difícil', hp: 1.22, dmg: 1.25, speed: 1.12,
               cd: 0.82, heal: 0.60, invuln: 0.70, extraWave: 1,
               desc: 'Sombras rápidas, dano alto, pouca cura e cerco maior. Boa sorte.' }
  };
  var DIFFICULTY_ORDER = ['facil', 'normal', 'dificil'];
  function difficultyInfo(id) {
    var d = DIFFICULTIES[id || state.difficulty] || DIFFICULTIES.normal;
    var out = {};
    for (var k in d) out[k] = d[k];
    return out;
  }
  function setDifficulty(id) {
    if (!DIFFICULTIES[id]) return state.difficulty;
    state.difficulty = id;
    /* persiste já no save existente (sem tocar nos outros campos),
       para o Continuar respeitar a escolha feita no menu */
    var data = load();
    if (data && data.scene && data.scene !== 'menu') {
      data.difficulty = id;
      memorySave = data;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* memória */ }
    }
    return state.difficulty;
  }
  function cycleDifficulty(dir) {
    var i = DIFFICULTY_ORDER.indexOf(state.difficulty);
    if (i < 0) i = 1;
    i = (i + (dir < 0 ? -1 : 1) + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length;
    return setDifficulty(DIFFICULTY_ORDER[i]);
  }

  var scenes = {};
  var current = null;
  var currentId = null;
  var missingId = null;
  var time = 0;          // tempo do mundo (slowmo/hitStop afetam)
  var uiTime = 0;        // tempo real (UI, transições, menu)
  var dead = false;
  var deathT = 0;
  var diaryOpen = false;
  var paused = false;
  var skillsOpen = false;
  var skillsFromDiary = false;
  var diarySkillsRect = null;
  var powerHintT = 0;
  var powerUiKey = '';
  var hurtFlash = 0;
  var objectiveBannerT = 0;
  var memorySave = null;

  /* ================= áudio / arte (com guarda) ================= */
  function audio() {
    return (typeof window !== 'undefined' && window.GameAudio) || null;
  }
  function art() {
    return (typeof window !== 'undefined' && window.Art) || null;
  }
  function skillsApi() {
    return (typeof window !== 'undefined' && window.EldoriaSkills) || null;
  }
  var moveMultCache = { key: -1, value: 1 };
  function moveSpeedMult() {
    var sk = skillsApi();
    if (!sk) return 1;
    try {
      var n = Object.keys(sk.prog(state).nodes).length;
      if (moveMultCache.key !== n) {
        moveMultCache = { key: n, value: sk.effects(state).moveSpeedMult || 1 };
      }
      return moveMultCache.value;
    } catch (e) { return 1; }
  }
  function openSkills(fromDiary) {
    var sk = skillsApi();
    if (!sk || currentId === 'menu' || dead) return false;
    skillsOpen = true;
    skillsFromDiary = !!fromDiary;
    diaryOpen = false;
    paused = false;
    delete input.pressed.skills;
    try { sk.uiReset(Game); } catch (e) { /* árvore é opcional p/ o resto */ }
    sfx('clique');
    return true;
  }
  function closeSkills() {
    skillsOpen = false;
    if (skillsFromDiary) { diaryOpen = true; openPanel(); }
    skillsFromDiary = false;
  }
  /* Botões de toque de poder só existem depois de aprender (diegético:
     Elian começa sem poderes); 🌟 ganha brilho quando há ponto p/ gastar. */
  function syncPowerUi() {
    if (typeof document === 'undefined' || !document.body) return;
    var sk = skillsApi();
    var fagulha = !!(state.flags && state.flags.fagulha_aprendida);
    var clarao = !!(state.flags && state.flags.clarao_aprendido);
    var points = 0;
    if (sk) { try { points = sk.prog(state).points; } catch (e) { points = 0; } }
    var key = (fagulha ? 'f' : '-') + (clarao ? 'c' : '-') + (points > 0 ? 'p' : '-');
    if (key === powerUiKey) return;
    powerUiKey = key;
    document.body.classList.toggle('no-fagulha', !fagulha);
    document.body.classList.toggle('no-clarao', !clarao);
    document.body.classList.toggle('has-points', points > 0);
  }
  function sfx(name) {
    var a = audio();
    if (a && typeof a.sfx === 'function') { try { a.sfx(name); } catch (e) { /* sem som, sem drama */ } }
  }
  var audioStarted = false;
  function startAudio() {
    var a = audio();
    if (!a) return;
    if (!audioStarted && typeof a.start === 'function') {
      try { a.start(); } catch (e) { /* idem */ }
      audioStarted = true;
    }
    if (current && current.music) playMusic(current.music);
  }
  var lastMood = null, moodPlaying = false;
  function playMusic(mood) {
    var a = audio();
    if (!a || !mood || typeof a.music !== 'function') return;
    if (mood === lastMood && moodPlaying) return;
    lastMood = mood;
    if (!audioStarted) { moodPlaying = false; return; }
    try { a.music(mood); moodPlaying = true; } catch (e) { moodPlaying = false; }
  }

  /* ================= input ================= */
  var input = {
    left: false, right: false, up: false, down: false,
    jump: false, action: false, interact: false, confirm: false, cancel: false,
    attack: false, fagulha: false, attack2: false,
    special: false, clarao: false,
    diary: false, journal: false, pause: false, mute: false, run: false,
    skills: false,
    pressed: {},
    pointer: { x: W / 2, y: H / 2, down: false, clicked: false, moved: false },
    wheel: 0
  };
  input.justPressed = input.pressed;

  var KEYMAP = {
    ArrowLeft: ['left'], KeyA: ['left'],
    ArrowRight: ['right'], KeyD: ['right'],
    ArrowUp: ['up', 'jump'], KeyW: ['up', 'jump'],
    ArrowDown: ['down'], KeyS: ['down'],
    Space: ['jump', 'space'],
    KeyE: ['action', 'interact'],
    Enter: ['confirm', 'action', 'interact'],
    NumpadEnter: ['confirm', 'action', 'interact'],
    KeyJ: ['attack', 'fagulha'],
    KeyF: ['attack'],
    KeyK: ['attack', 'attack2'],
    KeyL: ['special', 'clarao'],
    KeyQ: ['diary', 'journal'],
    KeyH: ['skills'],
    Tab: ['diary', 'journal'],
    KeyM: ['mute'],
    Escape: ['pause', 'cancel'],
    KeyP: ['pause'],
    ShiftLeft: ['run'], ShiftRight: ['run']
  };
  var heldCodes = {};
  var heldTouch = {};

  function recomputeInput() {
    var names = ['left', 'right', 'up', 'down', 'jump', 'action', 'interact',
      'confirm', 'cancel', 'attack', 'fagulha', 'attack2', 'special', 'clarao',
      'diary', 'journal', 'pause', 'mute', 'run', 'skills'];
    for (var i = 0; i < names.length; i++) input[names[i]] = false;
    for (var code in heldCodes) {
      var mapped = KEYMAP[code] || [];
      for (var j = 0; j < mapped.length; j++) input[mapped[j]] = true;
    }
    for (var name in heldTouch) {
      if (heldTouch[name]) {
        input[name] = true;
        if (name === 'action') input.interact = true;
        if (name === 'attack') input.fagulha = true;
        if (name === 'special') input.clarao = true;
      }
    }
  }
  function pressNames(names) {
    for (var i = 0; i < names.length; i++) input.pressed[names[i]] = true;
  }
  function clearPressed() {
    input.pressed = {};
    input.justPressed = input.pressed;
    input.pointer.clicked = false;
    input.pointer.moved = false;
    input.wheel = 0;
  }

  /* ================= player / câmera / fx (estado) ================= */
  var player = {
    x: 480, y: DEFAULT_GROUND, vx: 0, vy: 0,
    dir: 1, onGround: true,
    w: 36, h: 68,
    frame: 0, anim: 'idle', animTime: 0, moving: false,
    coyote: 0, jumpBuffer: 0, invuln: 0, dead: false,
    squash: 0, squashVel: 0, lean: 0
  };
  Object.defineProperty(player, 'hp', {
    get: function () { return state.hp; },
    set: function (v) { state.hp = v; }
  });
  Object.defineProperty(player, 'maxHp', {
    get: function () { return state.maxHp; },
    set: function (v) { state.maxHp = v; }
  });

  var camera = { x: 0, y: 0 };            // legado: desloca o mundo todo
  var camOff = { x: 0, y: 0 };            // lookahead (congelado em diálogo/parada)
  var camZoom = { v: 1 };                 // zoom (tweenável)
  var camFocus = { x: W / 2, y: H / 2 };  // foco fixo do zoom (tweenável)
  var camSmoothVx = 0, camSmoothVy = 0;   // velocidade filtrada p/ lookahead
  var camYSettle = 0;                      // assentamento vertical pós-pouso
  var camWasGround = true;
  var zoomLeaseT = 0;                      // seg até o zoom voltar a 1 sozinho
  var trauma = 0;                          // shake 0..1 (decai)
  var shakeDur = 0.4;
  var traumaRate = 0;                      // decaimento (1/seg) do trauma atual
  var shakeTime = 0;                       // relógio contínuo do ruído de shake
  var hitStopT = 0;                        // ms restantes
  var slowmoState = { factor: 1, t: 0, dur: 0 };
  var flashState = { color: '#ffffff', alpha: 0, peak: 0, t: 0, dur: 0.3 };
  var letterbox = { h: 0, manual: null }; // manual: altura fixa ou null=auto
  var arrival = { t: 1, dur: 0.32 };      // fade-in ao trocar de cena

  /* qualidade adaptativa: alta / media / baixa */
  var QUALITY = {
    alta:  { particles: 700, lights: 24, dpr: 2,    grain: 1,   trail: true },
    media: { particles: 380, lights: 14, dpr: 1.5,  grain: 0.7, trail: true },
    baixa: { particles: 160, lights: 8,  dpr: 1,    grain: 0,   trail: false }
  };
  var qualityMode = 'auto';
  var qualityTier = 'alta';
  var pendingTier = null; // troca de tier aguardando momento calmo (sem salto)
  var fpsEma = 60, qualityCooldown = 0, lowFpsT = 0, highFpsT = 0;
  function quality() { return QUALITY[qualityTier]; }

  /* ================= câmera (transformação única) =================
   * tela = foco + lookahead + shake + zoom * R(rot) * (mundo - camera - foco)
   * Sem overscan: quem cobre as bordas sob lookahead/shake é o fundo
   * (pintura com camada de trás ampliada na arte) + preenchimento do core.
   * computeCamState() é a ÚNICA fonte: draw, worldToScreen, screenToWorld
   * e labelPos leem o mesmo estado, então âncora e desenho nunca divergem. */
  var camState = { focusX: W / 2, focusY: H / 2, offX: 0, offY: 0,
    shakeX: 0, shakeY: 0, rot: 0, zoom: 1, legacyX: 0, legacyY: 0 };
  function noiseHash(i, seed) {
    var x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
    return (x - Math.floor(x)) * 2 - 1;
  }
  /* ruído de valor 1D suave (smoothstep entre nós): função contínua do
     tempo, velocidade limitada — sem aliasing/jitter em fps variável,
     ao contrário dos senos de ~90 rad/s de antes. */
  function smoothNoise(seed, t) {
    var i = Math.floor(t), f = t - i;
    var u = f * f * (3 - 2 * f);
    return lerp(noiseHash(i, seed), noiseHash(i + 1, seed), u);
  }
  function computeCamState() {
    var isMenu = currentId === 'menu';
    var amp = (REDUCED_MOTION ? 0.35 : 1) * trauma * trauma;
    camState.focusX = camFocus.x;
    camState.focusY = camFocus.y;
    camState.offX = isMenu ? 0 : camOff.x;
    camState.offY = isMenu ? 0 : camOff.y;
    camState.shakeX = amp * 13 * smoothNoise(1, shakeTime * 5.5);
    camState.shakeY = amp * 10 * smoothNoise(2, shakeTime * 4.8);
    camState.rot = amp * 0.009 * smoothNoise(3, shakeTime * 4.7);
    camState.zoom = isMenu ? 1 : camZoom.v;
    camState.legacyX = camera.x || 0;
    camState.legacyY = camera.y || 0;
    return camState;
  }
  function worldToScreen(x, y) {
    var c = computeCamState();
    var dx = x - c.legacyX - c.focusX, dy = y - c.legacyY - c.focusY;
    var cos = Math.cos(c.rot), sin = Math.sin(c.rot);
    return {
      x: c.focusX + c.offX + c.shakeX + c.zoom * (cos * dx - sin * dy),
      y: c.focusY + c.offY + c.shakeY + c.zoom * (sin * dx + cos * dy)
    };
  }
  function screenToWorld(x, y) {
    var c = computeCamState();
    var dx = (x - c.focusX - c.offX - c.shakeX) / c.zoom;
    var dy = (y - c.focusY - c.offY - c.shakeY) / c.zoom;
    var cos = Math.cos(c.rot), sin = Math.sin(c.rot);
    return {
      x: c.focusX + c.legacyX + (cos * dx + sin * dy),
      y: c.focusY + c.legacyY + (-sin * dx + cos * dy)
    };
  }
  /* Centro (espaço de tela) p/ uma etiqueta de w×h ancorada no mundo,
     clampado com margem: nunca corta nas bordas, mesmo com zoom/shake. */
  function labelPos(x, y, w, h, margin) {
    var m = margin == null ? 10 : margin;
    var s = worldToScreen(x, y);
    var cx = w >= W - 2 * m ? W / 2 : clamp(s.x, m + w / 2, W - m - w / 2);
    var cy = h >= H - 2 * m ? H / 2 : clamp(s.y, m + h / 2, H - m - h / 2);
    return { x: cx, y: cy, clampedX: cx !== s.x, clampedY: cy !== s.y };
  }
  /* Etiqueta ancorada no mundo, desenhada em espaço de tela clampado.
     Pode ser chamada dentro do draw da cena (restaura a transformação). */
  function drawWorldLabel(ctx, text, x, y, opts) {
    opts = opts || {};
    var size = opts.size || 15;
    ctx.save();
    ctx.setTransform(dprEff || 1, 0, 0, dprEff || 1, 0, 0);
    ctx.font = (opts.bold === false ? '' : 'bold ') + size + 'px ' +
      (opts.font || FONT_UI);
    var w = Math.min(ctx.measureText(String(text)).width + 24, W - 16);
    var h = opts.h || 26;
    var pos = labelPos(x, y, w, h, opts.margin);
    ctx.globalAlpha = opts.alpha == null ? 1 : opts.alpha;
    ctx.fillStyle = opts.bg || 'rgba(20,16,10,0.82)';
    roundRect(ctx, pos.x - w / 2, pos.y - h / 2, w, h, h / 2); ctx.fill();
    ctx.strokeStyle = opts.border || 'rgba(255,217,138,0.45)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, pos.x - w / 2, pos.y - h / 2, w, h, h / 2); ctx.stroke();
    ctx.fillStyle = opts.color || '#f2e6cc';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(text), pos.x, pos.y + 1);
    ctx.restore();
    return pos;
  }
  function debugCamera() {
    var c = computeCamState();
    return { focusX: c.focusX, focusY: c.focusY, offX: c.offX, offY: c.offY,
      shakeX: c.shakeX, shakeY: c.shakeY, rot: c.rot, zoom: c.zoom,
      legacyX: c.legacyX, legacyY: c.legacyY, trauma: trauma,
      zoomLeaseT: zoomLeaseT, dpr: dprEff, quality: qualityTier,
      pendingQuality: pendingTier, scene: currentId };
  }
  function resetCamera() {
    killTweensOf(camZoom); killTweensOf(camFocus);
    camZoom.v = 1;
    camFocus.x = W / 2; camFocus.y = H / 2;
    camOff.x = 0; camOff.y = 0;
    camSmoothVx = 0; camSmoothVy = 0;
    camYSettle = 0; camWasGround = true;
    zoomLeaseT = 0;
    trauma = 0; traumaRate = 0;
    camera.x = 0; camera.y = 0;
  }
  /* Lookahead: só anda com o player em movimento sustentado (deadzone de
     velocidade filtrada). Em diálogo, travado, parado ou cutscene o
     deslocamento CONGELA onde está — sem deriva de volta a zero com o
     jogador parado (o defeito antigo: alvo 0 no diálogo = câmera andando
     ~11px sozinha). Inversão atravessa a deadzone e o limite de
     velocidade, sem balanço nem overshoot (passo sempre em direção ao
     alvo, nunca além dele). */
  function updateCamera(dt) {
    if (dt <= 0) return; // hitStop: câmera congela junto com o mundo
    var kVel = 1 - Math.exp(-dt / 0.16);
    camSmoothVx += (player.vx - camSmoothVx) * kVel;
    camSmoothVy += (player.vy - camSmoothVy) * kVel;
    if (camWasGround && !player.onGround) camYSettle = 0;
    if (!camWasGround && player.onGround) camYSettle = 0.4;
    camWasGround = player.onGround;
    var frozen = !current || current.noPlayer || currentId === 'menu' ||
      dialogueActive() || playerLockedNow() || dead ||
      chapterCardState.active || transition.phase !== 'idle';
    if (frozen) return;
    /* catraca (ratchet): na direção do movimento o alvo só avança, nunca
       recua quando a velocidade cai na desaceleração — senão a câmera
       derivava de volta ao parar. Só inverte com movimento contrário
       sustentado além da deadzone. */
    var targetX = camOff.x; // deadzone/parada: mantém (sem deriva)
    if (camSmoothVx > 45) {
      targetX = Math.max(camOff.x, clamp(camSmoothVx * 0.032, 0, 8));
    } else if (camSmoothVx < -45) {
      targetX = Math.min(camOff.x, clamp(camSmoothVx * 0.032, -8, 0));
    }
    var targetY = camOff.y;
    if (!player.onGround && camSmoothVy > 110) {
      targetY = Math.max(camOff.y, clamp(camSmoothVy * 0.008, 0, 5));
    } else if (!player.onGround && camSmoothVy < -110) {
      targetY = Math.min(camOff.y, clamp(camSmoothVy * 0.008, -4, 0));
    } else if (player.onGround && camYSettle > 0) {
      camYSettle -= dt;
      targetY = 0; // assentamento curto do pouso, não deriva em parada
    }
    var k = 1 - Math.exp(-dt * 4);
    var stepX = clamp((targetX - camOff.x) * k, -30 * dt, 30 * dt);
    var stepY = clamp((targetY - camOff.y) * k, -22 * dt, 22 * dt);
    if (Math.abs(stepX) > Math.abs(targetX - camOff.x)) stepX = targetX - camOff.x;
    if (Math.abs(stepY) > Math.abs(targetY - camOff.y)) stepY = targetY - camOff.y;
    camOff.x += stepX;
    camOff.y += stepY;
  }
  /* Zoom com foco estável e retorno garantido (lease). Com x,y é pulso
     (volta sozinho após dur+hold); sem foco, lease longo de segurança. */
  function cameraZoom(alvo, dur, x, y, opts) {
    if (x && typeof x === 'object') { opts = x; x = null; y = null; }
    opts = opts || {};
    var target = clamp(alvo == null ? 1 : alvo, 0.8, 1.6);
    var d = dur == null ? 0.9 : Math.max(0.05, dur);
    var fx, fy;
    if (typeof x === 'number') {
      fx = clamp(x, 120, W - 120);
      fy = clamp(typeof y === 'number' ? y : H / 2, 90, H - 90);
    } else if (target !== 1 && current && !current.noPlayer &&
               currentId !== 'menu') {
      fx = clamp(player.x, 180, W - 180);       // capturado agora, fixo depois
      fy = clamp(player.y - 60, 150, H - 120);
    } else { fx = W / 2; fy = H / 2; }
    killTweensOf(camZoom); killTweensOf(camFocus);
    tween(camZoom, { v: target, dur: d, ease: 'inOut' });
    tween(camFocus, { x: fx, y: fy, dur: d, ease: 'inOut' });
    if (target === 1) zoomLeaseT = 0;
    else if (opts.pulse || typeof x === 'number') {
      zoomLeaseT = d + (opts.hold == null ? 0.18 : opts.hold);
    } else {
      zoomLeaseT = opts.hold != null ? d + opts.hold
        : (opts.lease == null ? 20 : opts.lease);
    }
  }
  function updateZoomLease(realDt) {
    if (zoomLeaseT <= 0) return;
    zoomLeaseT -= realDt;
    if (zoomLeaseT <= 0) cameraZoom(1, 0.7);
  }

  /* ================= save / load ================= */
  function save() {
    var sk = skillsApi();
    if (sk) { try { sk.ensure(state); } catch (e) { /* save segue sem prog */ } }
    var data = {
      scene: state.scene,
      flags: state.flags,
      hp: state.hp,
      maxHp: state.maxHp,
      objective: state.objective,
      chapter: state.chapter,
      checkpoint: state.checkpoint,
      spawn: state.spawn,
      showHp: !!state.showHp,
      completed: !!state.completed,
      difficulty: state.difficulty,
      savedAt: Date.now()
    };
    memorySave = data;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* fica na memória */ }
    return data;
  }
  function load() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        if (data && typeof data === 'object') return data;
      }
    } catch (e) { /* cai para a reserva */ }
    return memorySave;
  }
  function hasSave() {
    var d = load();
    return !!(d && d.scene && d.scene !== 'menu');
  }
  function clearSave() {
    memorySave = null;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ok */ }
  }
  function applySave(data) {
    state.flags = (data.flags && typeof data.flags === 'object') ? data.flags : {};
    state.maxHp = data.maxHp || 5;
    state.hp = (typeof data.hp === 'number' && data.hp > 0) ? data.hp : state.maxHp;
    state.objective = data.objective || '';
    state.chapter = (data.chapter == null ? 0 : data.chapter);
    state.checkpoint = data.checkpoint || null;
    state.spawn = data.spawn || null;
    state.showHp = !!data.showHp;
    state.completed = !!data.completed;
    state.difficulty = DIFFICULTIES[data.difficulty] ? data.difficulty : 'normal';
    var sk = skillsApi();
    if (sk) { try { sk.ensure(state); } catch (e) { /* migração é best-effort */ } }
  }
  function newGame() {
    /* state.difficulty vem do seletor do menu: Novo Jogo não reseta */
    state.flags = {};
    var sk = skillsApi();
    if (sk) { try { sk.ensure(state); } catch (e) { /* idem */ } }
    state.maxHp = 5;
    state.hp = state.maxHp;
    state.objective = '';
    state.chapter = 0;
    state.showHp = false;
    state.checkpoint = null;
    state.spawn = null;
    state.completed = false;
    dead = false; player.dead = false; player.invuln = 0;
    player.x = 480; player.y = DEFAULT_GROUND; player.vx = 0; player.vy = 0; player.dir = 1;
    dialogue.queue.length = 0; dialogue.current = null; dialogue.onDone = null;
    goto('cutscene');
  }
  function continueGame() {
    var data = load();
    if (!data || !data.scene) return false;
    applySave(data);
    dead = false; player.dead = false;
    goto(data.scene === 'menu' ? 'cutscene' : data.scene);
    return true;
  }
  function checkpoint(sceneId, x, y) {
    state.checkpoint = sceneId || state.scene;
    if (typeof x === 'number' && typeof y === 'number') state.spawn = { x: x, y: y };
    save();
  }

  /* ================= flags / objetivo / toast ================= */
  function flag(name, value) {
    if (value === undefined) return state.flags[name];
    state.flags[name] = value;
    return value;
  }
  function has(name) { return !!state.flags[name]; }
  var objectiveAnim = { slide: 1 }; // 0 = fora da tela (acima), 1 = no lugar
  var objectiveTarget = null; // {x,y,label} no mundo ou null
  function setObjectiveTarget(x, y, label) {
    if (x == null) { objectiveTarget = null; return; }
    if (typeof x === 'object') {
      objectiveTarget = { x: x.x, y: x.y, label: x.label || '' };
    } else objectiveTarget = { x: x, y: y, label: label || '' };
  }
  function setObjective(text) {
    var changed = state.objective !== (text || '');
    state.objective = text || '';
    if (state.objective) {
      objectiveBannerT = 3.2;
      if (changed) {
        objectiveAnim.slide = 0;
        tween(objectiveAnim, { slide: 1, dur: 0.65, ease: 'outBack' });
      }
    }
  }
  function setChapter(c) { state.chapter = c; }

  var toasts = []; // {text, t}
  function toast(text) {
    if (!text) return;
    toasts.push({ text: String(text), t: 0 });
    if (toasts.length > 3) toasts.shift();
  }

  /* ================= texto / desenho utilitário ================= */
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function wrapText(ctx, text, maxW) {
    var words = String(text == null ? '' : text).split(/\s+/).filter(Boolean);
    var lines = [], line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = words[i]; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  }
  var FONT_UI = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  var FONT_SERIF = 'Georgia, "Times New Roman", serif';

  /* ================= transições cinematográficas =================
     fade(cb[, dur|opts]) continua igual p/ story; por baixo é a mesma
     máquina de fx.transition(tipo, cb, opts): fase 'out' cobre a tela,
     cb roda coberto, fase 'in' revela. Fila se já houver uma rodando. */
  var transition = {
    phase: 'idle', t: 0, dur: 0.35, type: 'fade',
    color: '#02030a', x: W / 2, y: H / 2, cb: null, queue: []
  };
  function startTransition(type, cb, opts) {
    opts = opts || {};
    if (transition.phase !== 'idle') {
      transition.queue.push({ type: type, cb: cb, opts: opts });
      return;
    }
    transition.type = type || 'fade';
    transition.phase = 'out';
    transition.t = 0;
    transition.dur = opts.dur || (transition.type === 'fade' ? 0.35 : 0.55);
    transition.color = opts.color || '#02030a';
    var irisC = worldToScreen(
      typeof opts.x === 'number' ? opts.x : player.x,
      typeof opts.y === 'number' ? opts.y : player.y - 50);
    transition.x = irisC.x;
    transition.y = irisC.y;
    transition.cb = cb || null;
  }
  function fade(cb, durOrOpts) {
    var opts = (durOrOpts && typeof durOrOpts === 'object')
      ? durOrOpts : { dur: durOrOpts };
    startTransition(opts.type || 'fade', cb, opts);
  }
  function fadeTo(sceneId, opts) {
    opts = opts || {};
    startTransition(opts.type || 'fade', function () { goto(sceneId, opts); }, opts);
  }
  function updateTransition(dt) {
    if (transition.phase === 'idle') return;
    transition.t += dt;
    if (transition.t < transition.dur) return;
    if (transition.phase === 'out') {
      var cb = transition.cb;
      transition.cb = null;
      transition.phase = 'in';
      transition.t = 0;
      if (cb) { try { cb(); } catch (e) { console.error('[Eldoria] transição:', e); } }
    } else {
      transition.phase = 'idle';
      transition.t = 0;
      var next = transition.queue.shift();
      if (next) startTransition(next.type, next.cb, next.opts);
    }
  }
  /* progresso 0..1 de "tela coberta" já com easing */
  function transitionCover() {
    if (transition.phase === 'idle') return 0;
    var p = clamp(transition.t / transition.dur, 0, 1);
    return transition.phase === 'out' ? EASES.inOut(p) : 1 - EASES.inOut(p);
  }
  function drawTransition(ctx) {
    var cover = transitionCover();
    var arrivalA = arrival.t < 1 ? (1 - EASES.outCubic(clamp(arrival.t, 0, 1))) * 0.92 : 0;
    if (cover <= 0 && arrivalA <= 0) return;
    ctx.save();
    if (arrivalA > 0 && cover <= 0) {
      ctx.fillStyle = 'rgba(2,3,10,' + arrivalA + ')';
      ctx.fillRect(0, 0, W, H);
    }
    if (cover > 0) {
      ctx.fillStyle = transition.color;
      if (transition.type === 'iris') {
        var maxR = Math.hypot(Math.max(transition.x, W - transition.x),
                              Math.max(transition.y, H - transition.y)) + 40;
        var r = Math.max(0, (1 - cover) * maxR);
        ctx.beginPath();
        ctx.rect(0, 0, W, H);
        ctx.arc(transition.x, transition.y, r, 0, Math.PI * 2, true);
        ctx.fill('evenodd');
        if (r > 2) { // anel dourado na borda da íris
          ctx.strokeStyle = 'rgba(232,201,138,' + (0.75 * Math.sin(cover * Math.PI)) + ')';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(transition.x, transition.y, r, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (transition.type === 'cortina') {
        var cw = (W / 2 + 30) * cover;
        ctx.fillRect(0, 0, cw, H);
        ctx.fillRect(W - cw, 0, cw, H);
        ctx.fillStyle = 'rgba(232,201,138,' + (0.8 * Math.sin(cover * Math.PI)) + ')';
        ctx.fillRect(cw - 2, 0, 2, H);
        ctx.fillRect(W - cw, 0, 2, H);
      } else if (transition.type === 'wipe') {
        var wx = -W * 0.25 + cover * W * 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(wx, 0);
        ctx.lineTo(wx - W * 0.25, H); ctx.lineTo(0, H);
        ctx.closePath(); ctx.fill();
      } else { // fade
        ctx.globalAlpha = cover;
        ctx.fillRect(0, 0, W, H);
      }
    }
    ctx.restore();
  }

  /* ================= diálogo ================= */
  var dialogue = {
    queue: [], current: null, chars: 0, onDone: null, onLine: null,
    boxT: 0,       // entrada da caixa 0..1
    nameT: 0,      // pop da etiqueta do nome
    blipAt: 0,     // próximo caractere que faz blip
    punctPause: 0, // pausa da máquina de escrever em pontuação
    exit: null     // {who, text, t} caixa saindo
  };
  function normalizeLines(lines) {
    if (!lines) return [];
    if (typeof lines === 'string') lines = [lines];
    return lines.map(function (l) {
      if (typeof l === 'string') return { who: '', text: l };
      return { who: l.who || l.name || '', text: String(l.text == null ? '' : l.text),
        portrait: l.portrait || null, mood: l.mood || null };
    }).filter(function (l) { return l.text.length > 0; });
  }
  function say(lines, onDone, opts) {
    var norm = normalizeLines(lines);
    if (!norm.length) { if (onDone) onDone(); return; }
    if (dialogue.current || dialogue.queue.length) {
      dialogue.queue = dialogue.queue.concat(norm);
      var prev = dialogue.onDone;
      dialogue.onDone = function () { if (prev) prev(); if (onDone) onDone(); };
      if (opts && opts.onLine && !dialogue.onLine) dialogue.onLine = opts.onLine;
      return;
    }
    dialogue.queue = norm;
    dialogue.onDone = onDone || null;
    dialogue.onLine = (opts && opts.onLine) || null;
    dialogue.boxT = 0;
    tween(dialogue, { boxT: 1, dur: 0.45, ease: 'outBack' });
    nextLine();
  }
  function nextLine() {
    var prevLine = dialogue.current;
    dialogue.current = dialogue.queue.shift() || null;
    dialogue.chars = 0;
    dialogue.blipAt = 2;
    dialogue.punctPause = 0;
    if (dialogue.current) {
      dialogue.nameT = 0;
      tween(dialogue, { nameT: 1, dur: 0.35, ease: 'outBack' });
      if (dialogue.onLine) {
        try { dialogue.onLine(dialogue.current); } catch (e) { /* ok */ }
      }
    } else {
      dialogue.onLine = null;
      if (prevLine) dialogue.exit = { who: prevLine.who, text: prevLine.text,
        portrait: prevLine.portrait, mood: prevLine.mood, t: 0 };
      var cb = dialogue.onDone;
      dialogue.onDone = null;
      if (cb) { try { cb(); } catch (e) { console.error('[Eldoria] say onDone:', e); } }
    }
  }
  function dialogueActive() { return !!dialogue.current; }
  function advanceDialogue() {
    if (!dialogue.current) return;
    var full = dialogue.current.text.length;
    if (dialogue.chars < full) { dialogue.chars = full; return; }
    sfx('clique');
    nextLine();
  }
  function updateDialogue(dt) {
    if (dialogue.exit) {
      dialogue.exit.t += dt * 4.5;
      if (dialogue.exit.t >= 1) dialogue.exit = null;
    }
    if (!dialogue.current) return;
    delete input.pressed.attack;
    delete input.pressed.fagulha;
    delete input.pressed.attack2;
    delete input.pressed.special;
    delete input.pressed.clarao;
    var full = dialogue.current.text.length;
    if (dialogue.chars < full) {
      if (dialogue.punctPause > 0) {
        dialogue.punctPause = Math.max(0, dialogue.punctPause - dt);
      } else {
        var before = Math.floor(dialogue.chars);
        dialogue.chars = Math.min(full, dialogue.chars + dt * 54);
        var now = Math.floor(dialogue.chars);
        if (now > before) {
          var ch = dialogue.current.text[now - 1];
          if (ch === '.' || ch === '!' || ch === '?' || ch === '…') dialogue.punctPause = 0.16;
          else if (ch === ',' || ch === ';' || ch === ':') dialogue.punctPause = 0.07;
          if (now >= dialogue.blipAt) {
            dialogue.blipAt = now + 3;
            if (ch && ch !== ' ') sfx('dialogo');
          }
        }
      }
    }
    if (input.pressed.action || input.pressed.confirm || input.pointer.clicked) {
      delete input.pressed.action;
      delete input.pressed.confirm;
      delete input.pressed.interact;
      input.pointer.clicked = false;
      delete input.pressed.click;
      advanceDialogue();
    }
  }
  var SPEAKER_COLORS = {
    'Elian': '#f2c96b', 'Tomás': '#9fd08a', 'Tomas': '#9fd08a',
    'Vô Tomás': '#9fd08a', 'Dona Marta': '#f0a6c0',
    'Lúcia': '#cdbcf5', 'Lucia': '#cdbcf5',
    'Piu': '#8fd4f2', 'O Chamador': '#b48cf2', 'Voz': '#b48cf2',
    'Narrador': '#b9b4a0'
  };
  function speakerColor(who) {
    if (SPEAKER_COLORS[who]) return SPEAKER_COLORS[who];
    if (/chamador|voz|mãe\?|tomás\?|elian\?/i.test(who || '')) return '#b48cf2';
    return '#f3e9c8';
  }
  function portraitIdOf(who, explicit) {
    if (explicit) return explicit;
    var w = String(who || '').toLowerCase();
    if (/chamador|voz/.test(w)) return 'chamador';
    if (/marta/.test(w)) return 'marta';
    if (/tom[aá]s|av[oô]/.test(w)) return 'tomas';
    if (/l[uú]cia/.test(w)) return 'lucia';
    if (/piu/.test(w)) return 'piu';
    if (/elian/.test(w)) return 'elian';
    return null;
  }
  function drawDialogueBox(ctx, who, shownText, alpha, slideY, fullText, line) {
    var hasPortrait = who && who !== 'Narrador';
    ctx.font = '21px ' + FONT_SERIF;
    var textW = hasPortrait ? 640 : 716;
    var lines = wrapText(ctx, shownText, textW);
    var boxW = 800, boxX = (W - boxW) / 2;
    var boxH = Math.max(104, 52 + lines.length * 28);
    var boxY = H - boxH - 18 - letterbox.h + slideY;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 6;
    var bg = ctx.createLinearGradient(0, boxY, 0, boxY + boxH);
    bg.addColorStop(0, 'rgba(18, 20, 52, 0.94)');
    bg.addColorStop(1, 'rgba(8, 10, 30, 0.94)');
    ctx.fillStyle = bg;
    roundRect(ctx, boxX, boxY, boxW, boxH, 16); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(232, 201, 138, 0.65)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, boxX, boxY, boxW, boxH, 16); ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 201, 138, 0.18)';
    roundRect(ctx, boxX + 5, boxY + 5, boxW - 10, boxH - 10, 12); ctx.stroke();

    var textX = boxX + 34;
    if (hasPortrait) {
      var px = boxX + 54, py = boxY + boxH / 2, pr = 32;
      var col = speakerColor(who);
      var pop = 0.6 + 0.4 * dialogue.nameT;
      /* retrato POR LINHA: quem fala agora (dialogue.current.who), recortado
         do sprite pela arte; inicial só como reserva sem Art/sem retrato */
      var pid = portraitIdOf(who, line && line.portrait);
      var drewPortrait = false;
      if (pid && window.Art && typeof window.Art.drawPortrait === 'function') {
        try {
          ctx.save();
          ctx.translate(px, py); ctx.scale(pop, pop); ctx.translate(-px, -py);
          var talkingNow = fullText != null && shownText.length < fullText.length;
          window.Art.drawPortrait(ctx, pid, px, py, pr * 2, uiTime, {
            talking: talkingNow, look: 0.35,
            mood: (line && line.mood) || (pid === 'chamador' ? 'medo'
              : pid === 'elian' ? 'neutro' : 'feliz')
          });
          ctx.restore();
          ctx.save();
          ctx.strokeStyle = col; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
          drewPortrait = true;
        } catch (e) { drewPortrait = false; }
      }
      if (!drewPortrait) {
      ctx.save();
      ctx.translate(px, py); ctx.scale(pop, pop);
      var pg = ctx.createRadialGradient(-8, -10, 4, 0, 0, pr);
      pg.addColorStop(0, 'rgba(70,60,130,0.95)');
      pg.addColorStop(1, 'rgba(16,18,46,0.95)');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(0, 0, pr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, pr, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(232,201,138,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, pr + 4, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = '26px ' + FONT_SERIF;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var initial = /chamador|voz/i.test(who) ? '?' : who.replace(/^(Vô|Dona)\s+/, '').charAt(0);
      ctx.fillText(initial, 0, 1);
      ctx.restore();
      }
      textX = boxX + 104;
    }
    if (who) {
      ctx.font = 'bold 17px ' + FONT_UI;
      var nameW = ctx.measureText(who).width + 28;
      var tagY = boxY - 15 - (1 - dialogue.nameT) * 8;
      ctx.globalAlpha = alpha * clamp(dialogue.nameT * 1.6, 0, 1);
      ctx.fillStyle = 'rgba(38, 32, 78, 0.97)';
      roundRect(ctx, boxX + 22, tagY, nameW, 30, 9); ctx.fill();
      ctx.strokeStyle = speakerColor(who);
      ctx.lineWidth = 1.2;
      roundRect(ctx, boxX + 22, tagY, nameW, 30, 9); ctx.stroke();
      ctx.fillStyle = speakerColor(who);
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(who, boxX + 36, tagY + 15);
      ctx.globalAlpha = alpha;
    }
    ctx.font = (who === 'Narrador' ? 'italic ' : '') + '21px ' + FONT_SERIF;
    ctx.fillStyle = '#f5efdb';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    for (var i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], textX, boxY + 30 + i * 28);
    }
    if (fullText != null && shownText.length >= fullText.length) {
      var bounce = Math.abs(Math.sin(uiTime * 4)) * 4;
      ctx.font = '15px ' + FONT_UI;
      ctx.fillStyle = '#e8c98a';
      ctx.textAlign = 'right';
      ctx.globalAlpha = alpha * (0.55 + 0.45 * Math.sin(uiTime * 4));
      ctx.fillText('E ▸', boxX + boxW - 24, boxY + boxH - 26 - bounce);
    }
    ctx.restore();
  }
  function drawDialogue(ctx) {
    if (dialogue.current) {
      var shown = dialogue.current.text.slice(0, Math.floor(dialogue.chars));
      var slide = (1 - dialogue.boxT) * 34;
      drawDialogueBox(ctx, dialogue.current.who, shown,
        clamp(dialogue.boxT * 1.8, 0, 1), slide, dialogue.current.text,
        dialogue.current);
    } else if (dialogue.exit) {
      var e = dialogue.exit;
      drawDialogueBox(ctx, e.who, e.text, 1 - e.t, e.t * 22, null, e);
    }
  }

  /* ================= partículas (pool, sem alocação por frame) ================= */
  var PMAX = 900;
  var particles = [];
  for (var pi = 0; pi < PMAX; pi++) {
    particles.push({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1,
      size: 2, color: '#fff', shape: 'circle', grav: 0, drag: 0, wind: 0,
      rot: 0, vr: 0, alpha: 1, seed: 0, grow: 0 });
  }
  var particleCursor = 0;
  function spawnParticle(o) {
    if (countAlive() >= quality().particles) return null;
    for (var n = 0; n < PMAX; n++) {
      particleCursor = (particleCursor + 1) % PMAX;
      var p = particles[particleCursor];
      if (!p.alive) {
        p.alive = true;
        p.x = o.x; p.y = o.y; p.vx = o.vx || 0; p.vy = o.vy || 0;
        p.maxLife = p.life = o.life || 1;
        p.size = o.size || 2.5;
        p.color = o.color || '#ffd98a';
        p.shape = o.shape || 'circle';
        p.grav = o.grav || 0; p.drag = o.drag || 0; p.wind = o.wind || 0;
        p.rot = rand(0, Math.PI * 2); p.vr = o.vr == null ? rand(-2, 2) : o.vr;
        p.alpha = o.alpha == null ? 1 : o.alpha;
        p.grow = o.grow || 0;
        p.seed = rand(0, 100);
        return p;
      }
    }
    return null;
  }
  var aliveCount = 0, aliveDirty = true;
  function countAlive() {
    if (!aliveDirty) return aliveCount;
    aliveCount = 0;
    for (var i = 0; i < PMAX; i++) if (particles[i].alive) aliveCount++;
    aliveDirty = false;
    return aliveCount;
  }
  function clearParticles() {
    for (var i = 0; i < PMAX; i++) particles[i].alive = false;
    aliveDirty = true;
  }
  var BURST_PRESETS = {
    impacto: { count: 16, colors: ['#ffd98a', '#fff3d6', '#ffb84d'], speed: 260,
      life: 0.45, size: 2.6, shape: 'spark', drag: 3.2, grav: 500 },
    fagulha: { count: 22, colors: ['#ffe9a8', '#ffd98a', '#fffbe8'], speed: 190,
      life: 0.7, size: 2.4, shape: 'ember', drag: 2.4, grav: -60 },
    poeira:  { count: 10, colors: ['#cfc4a8', '#b8ab8c'], speed: 70,
      life: 0.8, size: 7, shape: 'dust', drag: 2.6, grav: -24, alpha: 0.4, grow: 14 },
    brasa:   { count: 14, colors: ['#ffb84d', '#ff8a3d', '#ffd98a'], speed: 90,
      life: 1.1, size: 2.2, shape: 'ember', drag: 1.4, grav: -110 },
    petala:  { count: 14, colors: ['#f6c8d8', '#f0a6c0', '#fdeef4'], speed: 80,
      life: 1.8, size: 5, shape: 'petal', drag: 1.8, grav: 46, wind: 26 },
    folha:   { count: 12, colors: ['#8fbf6f', '#c9a24d', '#6f9e57'], speed: 90,
      life: 2, size: 5.5, shape: 'leaf', drag: 1.6, grav: 60, wind: 34 },
    anel:    { count: 1, colors: ['#ffd98a'], speed: 0, life: 0.5, size: 8,
      shape: 'ring', grow: 340, alpha: 0.85 },
    cura:    { count: 18, colors: ['#b8f0c0', '#ffe9a8', '#ffffff'], speed: 60,
      life: 1.1, size: 2.6, shape: 'star', drag: 1.6, grav: -120 },
    sombra:  { count: 20, colors: ['#3a2a5e', '#241a42', '#5a3d8a'], speed: 150,
      life: 0.9, size: 8, shape: 'dust', drag: 2.2, grav: -40, alpha: 0.65, grow: 18 }
  };
  function burst(x, y, opts) {
    opts = opts || {};
    var preset = BURST_PRESETS[opts.preset] || {};
    function pick(k, dflt) { return opts[k] != null ? opts[k] : (preset[k] != null ? preset[k] : dflt); }
    var count = Math.round(pick('count', 14));
    var colors = opts.colors || preset.colors ||
      (opts.color ? [opts.color] : ['#ffd98a']);
    var speed = pick('speed', 180), spread = pick('spread', Math.PI * 2);
    var angle = pick('angle', -Math.PI / 2);
    var life = pick('life', 0.7), size = pick('size', 2.6);
    for (var i = 0; i < count; i++) {
      var a = angle + (Math.random() - 0.5) * spread;
      var sp = speed * rand(0.3, 1.05);
      spawnParticle({
        x: x + rand(-3, 3), y: y + rand(-3, 3),
        vx: Math.cos(a) * sp + (opts.vx || 0),
        vy: Math.sin(a) * sp + (opts.vy || 0),
        life: life * rand(0.55, 1.15),
        size: size * rand(0.6, 1.4),
        color: colors[(Math.random() * colors.length) | 0],
        shape: pick('shape', 'circle'),
        grav: pick('gravity', pick('grav', 0)),
        drag: pick('drag', 1.6),
        wind: pick('wind', 0),
        alpha: pick('alpha', 1),
        grow: pick('grow', 0)
      });
    }
    aliveDirty = true;
  }

  /* clima ambiente contínuo */
  var AMBIENT_TYPES = {
    vagalumes: { rate: 2.2, spawn: function () {
      return { x: rand(0, W), y: rand(H * 0.35, H - 30), vx: rand(-14, 14),
        vy: rand(-8, 8), life: rand(3.5, 6), size: rand(1.8, 2.8),
        color: '#ffd98a', shape: 'firefly', drag: 0.1, alpha: 0.95 };
    } },
    brasas: { rate: 5, spawn: function () {
      return { x: rand(0, W), y: H + 6, vx: rand(-16, 16), vy: rand(-52, -26),
        life: rand(2.4, 4.2), size: rand(1.4, 2.6),
        color: Math.random() < 0.5 ? '#ffb84d' : '#ff8a3d',
        shape: 'ember', drag: 0.15, wind: 8, alpha: 0.85 };
    } },
    poeira: { rate: 3.2, spawn: function () {
      return { x: rand(0, W), y: rand(0, H), vx: rand(-9, 9), vy: rand(-5, 7),
        life: rand(3, 6), size: rand(1.2, 2.4), color: '#e8dfc4',
        shape: 'circle', drag: 0.05, alpha: 0.34 };
    } },
    folhas: { rate: 1.6, spawn: function () {
      return { x: rand(-20, W), y: -12, vx: rand(14, 44), vy: rand(24, 48),
        life: rand(4, 7), size: rand(4.5, 7),
        color: ['#8fbf6f', '#c9a24d', '#d98a4d'][(Math.random() * 3) | 0],
        shape: 'leaf', drag: 0.2, grav: 8, wind: 20, alpha: 0.9 };
    } },
    petalas: { rate: 1.8, spawn: function () {
      return { x: rand(-20, W), y: -12, vx: rand(10, 38), vy: rand(20, 42),
        life: rand(4, 7), size: rand(4, 6.5),
        color: ['#f6c8d8', '#f0a6c0', '#fdeef4'][(Math.random() * 3) | 0],
        shape: 'petal', drag: 0.2, grav: 6, wind: 16, alpha: 0.92 };
    } },
    chuva: { rate: 90, spawn: function () {
      return { x: rand(-60, W + 60), y: -16, vx: -70, vy: rand(520, 680),
        life: 1.1, size: 11, color: '#a8c4e8', shape: 'rain', alpha: 0.4 };
    } },
    neve: { rate: 14, spawn: function () {
      return { x: rand(0, W), y: -10, vx: rand(-16, 16), vy: rand(34, 66),
        life: rand(5, 8), size: rand(1.6, 3.2), color: '#f4f8ff',
        shape: 'circle', drag: 0.1, wind: 12, alpha: 0.85 };
    } }
  };
  var ambientState = {}; // tipo -> {on, rate, acc}
  function setAmbient(tipo, on, opts) {
    if (!AMBIENT_TYPES[tipo]) return;
    var st = ambientState[tipo] || (ambientState[tipo] = { on: false, acc: 0 });
    st.on = on !== false;
    st.rate = (opts && opts.rate) || AMBIENT_TYPES[tipo].rate;
  }
  function updateAmbient(dt) {
    for (var tipo in ambientState) {
      var st = ambientState[tipo];
      if (!st.on) continue;
      st.acc += st.rate * dt;
      while (st.acc >= 1) {
        st.acc -= 1;
        spawnParticle(AMBIENT_TYPES[tipo].spawn());
      }
    }
    aliveDirty = true;
  }
  function updateParticles(dt) {
    for (var i = 0; i < PMAX; i++) {
      var p = particles[i];
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; continue; }
      var dragF = Math.max(0, 1 - p.drag * dt);
      p.vx = p.vx * dragF + (p.wind + Math.sin(time * 1.7 + p.seed) * p.wind * 0.7) * dt;
      p.vy = p.vy * dragF + p.grav * dt;
      if (p.shape === 'petal' || p.shape === 'leaf') {
        p.vx += Math.sin(time * 2.6 + p.seed) * 46 * dt;
        p.vy += Math.cos(time * 2.1 + p.seed) * 20 * dt;
      }
      if (p.shape === 'firefly') {
        p.vx += Math.sin(time * 0.9 + p.seed) * 22 * dt;
        p.vy += Math.cos(time * 1.2 + p.seed * 1.3) * 16 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.grow) p.size += p.grow * dt;
      if (p.y > H + 30 || p.x < -60 || p.x > W + 60) p.alive = false;
    }
    aliveDirty = true;
  }
  var glowSprites = {};
  function glowSprite(color) {
    if (glowSprites[color]) return glowSprites[color];
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var g = c.getContext('2d');
    /* perfil suave (antes: cor cheia até 0.35 com alfa 0.55 — o centro
       estourava em branco e lavava o boneco; agora cai desde o centro) */
    var rgb = hexRgb(color);
    function rgba(a) { return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')'; }
    var grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, rgba(0.68));
    grad.addColorStop(0.32, rgba(0.34));
    grad.addColorStop(0.68, rgba(0.11));
    grad.addColorStop(1, rgba(0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    glowSprites[color] = c;
    return c;
  }
  function drawParticles(ctx) {
    ctx.save();
    for (var i = 0; i < PMAX; i++) {
      var p = particles[i];
      if (!p.alive) continue;
      var lifeFrac = p.life / p.maxLife;
      var fadeIn = clamp((1 - lifeFrac) * 6, 0, 1);
      var a = p.alpha * fadeIn * clamp(lifeFrac * 2.2, 0, 1);
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      if (p.shape === 'ember' || p.shape === 'firefly') {
        var pulse = p.shape === 'firefly'
          ? 0.35 + 0.65 * Math.abs(Math.sin(time * 1.6 + p.seed)) : 1;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * pulse;
        var gs = p.size * 9;
        ctx.drawImage(glowSprite(p.color), p.x - gs / 2, p.y - gs / 2, gs, gs);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#fff6da';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2); ctx.fill();
      } else if (p.shape === 'spark' || p.shape === 'rain') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.shape === 'rain' ? 1.2 : Math.max(1, p.size * 0.7);
        ctx.lineCap = 'round';
        var tail = p.shape === 'rain' ? 0.028 : 0.035;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * tail, p.y - p.vy * tail);
        ctx.stroke();
      } else if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * lifeFrac + 0.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.stroke();
      } else if (p.shape === 'dust') {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      } else if (p.shape === 'petal' || p.shape === 'leaf') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot + Math.sin(time * 3 + p.seed) * 0.7);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.shape === 'star') {
        ctx.fillStyle = p.color;
        var s = p.size * (0.7 + 0.5 * Math.abs(Math.sin(time * 5 + p.seed)));
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s * 1.8); ctx.lineTo(p.x + s * 0.45, p.y - s * 0.45);
        ctx.lineTo(p.x + s * 1.8, p.y); ctx.lineTo(p.x + s * 0.45, p.y + s * 0.45);
        ctx.lineTo(p.x, p.y + s * 1.8); ctx.lineTo(p.x - s * 0.45, p.y + s * 0.45);
        ctx.lineTo(p.x - s * 1.8, p.y); ctx.lineTo(p.x - s * 0.45, p.y - s * 0.45);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  /* ================= luz dinâmica / bloom =================
     fx.light() registra p/ ESTE frame; desenhada aditiva após o mundo. */
  var frameLights = [];
  function addLight(x, y, radius, color, intensity) {
    if (frameLights.length >= quality().lights) return;
    frameLights.push({ x: x, y: y, r: radius || 140,
      color: color || '#ffb84d', i: intensity == null ? 0.5 : intensity });
  }
  function drawLights(ctx) {
    if (!frameLights.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < frameLights.length; i++) {
      var l = frameLights[i];
      var flick = 1 + Math.sin(uiTime * 11 + l.x * 0.05) * 0.03 +
                    Math.sin(uiTime * 23 + l.y * 0.07) * 0.02;
      var r = l.r * flick;
      ctx.globalAlpha = clamp(l.i, 0, 1);
      ctx.drawImage(glowSprite(l.color), l.x - r, l.y - r, r * 2, r * 2);
      // núcleo quente (bloom) — contido p/ não lavar quem segura a luz
      ctx.globalAlpha = clamp(l.i * 0.45, 0, 1);
      var cr = r * 0.26;
      ctx.drawImage(glowSprite('#fff3d6'), l.x - cr, l.y - cr, cr * 2, cr * 2);
    }
    ctx.restore();
  }

  /* ================= correção de cor (grade) ================= */
  /* Legibilidade (feedback do Jean: "na luta a luz nem dá pra ver o
     boneco"): noite/chefe/limiar bem menos fechados — a vinheta do pós
     soma com a vinheta pintada no fundo e com o véu de escuridão do
     combate, então cada camada tem que ser leve p/ o Elian não sumir,
     principalmente em tela de celular. Clima noturno vem do fundo azul
     e da lanterna quente, não de apagar a tela. */
  var GRADES = {
    neutro:     { tint: '#000000', alpha: 0,    vignette: 0.24, grain: 0.028 },
    menu:       { tint: '#1b2a6b', alpha: 0.08, vignette: 0.36, grain: 0.032 },
    noite:      { tint: '#24357e', alpha: 0.12, vignette: 0.32, grain: 0.030 },
    casa:       { tint: '#7a4a1e', alpha: 0.11, vignette: 0.30, grain: 0.028 },
    vila:       { tint: '#ffb35c', alpha: 0.09, vignette: 0.24, grain: 0.024 },
    entardecer: { tint: '#e06a2e', alpha: 0.15, vignette: 0.32, grain: 0.032 },
    limiar:     { tint: '#5a7aa8', alpha: 0.17, vignette: 0.42, grain: 0.040 },
    chefe:      { tint: '#4a2078', alpha: 0.14, vignette: 0.38, grain: 0.036 },
    amanhecer:  { tint: '#ffd98a', alpha: 0.12, vignette: 0.20, grain: 0.024 },
    final:      { tint: '#ffd98a', alpha: 0.12, vignette: 0.20, grain: 0.024 }
  };
  function hexRgb(hex) {
    var n = parseInt(String(hex).replace('#', ''), 16);
    if (isNaN(n)) return [0, 0, 0];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  var gradeCur = { r: 27, g: 42, b: 107, alpha: 0.08, vignette: 0.36, grain: 0.032 };
  var gradeTarget = { r: 27, g: 42, b: 107, alpha: 0.08, vignette: 0.36, grain: 0.032 };
  var gradeOverride = null;
  function setGradeTarget(g) {
    var rgb = hexRgb(g.tint || '#000000');
    gradeTarget.r = rgb[0]; gradeTarget.g = rgb[1]; gradeTarget.b = rgb[2];
    gradeTarget.alpha = g.alpha == null ? 0.12 : g.alpha;
    gradeTarget.vignette = g.vignette == null ? 0.4 : g.vignette;
    gradeTarget.grain = g.grain == null ? 0.04 : g.grain;
  }
  function autoGradeFor(id, scene) {
    if (scene && scene.grade) {
      return typeof scene.grade === 'string' ? GRADES[scene.grade] : scene.grade;
    }
    if (id === 'menu') return GRADES.menu;
    if (/limiar|cutscene/.test(id)) return GRADES.limiar;
    if (/santuario|chefe/.test(id)) return GRADES.chefe;
    if (/serra|inicio/.test(id)) return GRADES.noite;
    if (/final/.test(id)) return GRADES.amanhecer;
    if (/largo/.test(id)) return GRADES.vila;
    if (scene && scene.music && GRADES[scene.music]) return GRADES[scene.music];
    return GRADES.casa;
  }
  function updateGrade(dt) {
    var k = 1 - Math.pow(0.02, dt); // ~suave em 1s
    gradeCur.r = lerp(gradeCur.r, gradeTarget.r, k);
    gradeCur.g = lerp(gradeCur.g, gradeTarget.g, k);
    gradeCur.b = lerp(gradeCur.b, gradeTarget.b, k);
    gradeCur.alpha = lerp(gradeCur.alpha, gradeTarget.alpha, k);
    gradeCur.vignette = lerp(gradeCur.vignette, gradeTarget.vignette, k);
    gradeCur.grain = lerp(gradeCur.grain, gradeTarget.grain, k);
  }

  /* ================= cartela de capítulo ================= */
  var chapterCardState = { active: false, t: 0, title: '', sub: '', cb: null, cbDone: false };
  function chapterCard(title, sub, cb) {
    if (typeof sub === 'function') { cb = sub; sub = ''; }
    chapterCardState.active = true;
    chapterCardState.t = 0;
    chapterCardState.title = String(title || '');
    chapterCardState.sub = String(sub || '');
    chapterCardState.cb = cb || null;
    chapterCardState.cbDone = false;
    Game.playerLocked = true;
    sfx('sino');
  }
  var CARD_DUR = 3.6;
  function updateChapterCard(dt) {
    if (!chapterCardState.active) return;
    chapterCardState.t += dt;
    var t = chapterCardState.t;
    var skip = t > 0.9 && (input.pressed.action || input.pressed.confirm ||
      input.pointer.clicked);
    if (skip) {
      chapterCardState.t = Math.max(t, CARD_DUR - 0.65);
      delete input.pressed.action; delete input.pressed.confirm;
      input.pointer.clicked = false;
    }
    if (t >= CARD_DUR - 0.65 && !chapterCardState.cbDone) {
      chapterCardState.cbDone = true;
      var cb = chapterCardState.cb;
      chapterCardState.cb = null;
      if (cb) { try { cb(); } catch (e) { console.error('[Eldoria] chapterCard:', e); } }
    }
    if (chapterCardState.t >= CARD_DUR) {
      chapterCardState.active = false;
      Game.playerLocked = false;
    }
  }
  function drawChapterCard(ctx) {
    if (!chapterCardState.active) return;
    var t = chapterCardState.t;
    var fadeIn = clamp(t / 0.55, 0, 1);
    var fadeOut = clamp((CARD_DUR - t) / 0.65, 0, 1);
    var a = Math.min(fadeIn, fadeOut);
    ctx.save();
    ctx.fillStyle = 'rgba(2,3,10,' + (0.94 * a) + ')';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // ornamento: linha dourada que cresce + losango central
    var lineW = 300 * EASES.outExpo(clamp((t - 0.35) / 0.9, 0, 1));
    ctx.globalAlpha = a;
    ctx.strokeStyle = 'rgba(232,201,138,0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2 - lineW, H / 2 - 74); ctx.lineTo(W / 2 - 16, H / 2 - 74);
    ctx.moveTo(W / 2 + 16, H / 2 - 74); ctx.lineTo(W / 2 + lineW, H / 2 - 74);
    ctx.moveTo(W / 2 - lineW, H / 2 + 74); ctx.lineTo(W / 2 - 16, H / 2 + 74);
    ctx.moveTo(W / 2 + 16, H / 2 + 74); ctx.lineTo(W / 2 + lineW, H / 2 + 74);
    ctx.stroke();
    ctx.fillStyle = '#e8c98a';
    [H / 2 - 74, H / 2 + 74].forEach(function (y) {
      ctx.save(); ctx.translate(W / 2, y); ctx.rotate(Math.PI / 4);
      ctx.fillRect(-5, -5, 10, 10); ctx.restore();
    });
    // título letra a letra subindo
    var title = chapterCardState.title;
    ctx.font = '52px ' + FONT_SERIF;
    var totalW = ctx.measureText(title).width;
    var x = W / 2 - totalW / 2;
    ctx.textAlign = 'left';
    for (var i = 0; i < title.length; i++) {
      var ch = title[i];
      var cw = ctx.measureText(ch).width;
      var p = clamp((t - 0.45 - i * 0.045) / 0.6, 0, 1);
      ctx.globalAlpha = a * p;
      ctx.fillStyle = '#f7efd2';
      ctx.shadowColor = 'rgba(255,190,90,0.5)';
      ctx.shadowBlur = 16 * p;
      ctx.fillText(ch, x, H / 2 - 18 + (1 - EASES.outCubic(p)) * 26);
      x += cw;
    }
    ctx.shadowBlur = 0;
    if (chapterCardState.sub) {
      var sp = clamp((t - 1.1) / 0.8, 0, 1);
      ctx.globalAlpha = a * sp;
      ctx.font = 'italic 22px ' + FONT_SERIF;
      ctx.fillStyle = '#e8c98a';
      ctx.textAlign = 'center';
      ctx.fillText(chapterCardState.sub, W / 2, H / 2 + 36);
    }
    ctx.restore();
  }

  /* ================= API G.fx ================= */
  function fxShake(forca, dur) {
    trauma = clamp(trauma + (forca == null ? 0.35 : forca), 0, 1);
    shakeDur = dur || 0.45;
    /* um shake curto novo não encurta o decaimento de um trauma maior:
       vale a taxa mais lenta entre o atual e o novo */
    var rate = 1 / Math.max(0.05, shakeDur);
    traumaRate = traumaRate > 0 ? Math.min(traumaRate, rate) : rate;
  }
  var fx = {
    burst: burst,
    ambient: setAmbient,
    shake: fxShake,
    hitStop: function (ms) { hitStopT = Math.max(hitStopT, ms || 60); },
    flash: function (color, alpha, dur) {
      flashState.color = color || '#ffffff';
      flashState.peak = alpha == null ? 0.5 : alpha;
      flashState.dur = dur || 0.32;
      flashState.t = 0;
    },
    slowmo: function (factor, dur) {
      slowmoState.factor = clamp(factor == null ? 0.3 : factor, 0.02, 1);
      slowmoState.dur = dur || 0.8;
      slowmoState.t = 0;
    },
    light: addLight,
    transition: function (tipo, cb, opts) { startTransition(tipo, cb, opts); },
    cameraZoom: cameraZoom,
    letterbox: function (on, altura) {
      letterbox.manual = on == null ? null : (on ? (altura || 44) : 0);
    },
    grade: function (g) {
      if (g == null) {
        gradeOverride = null;
        setGradeTarget(autoGradeFor(currentId, current) || GRADES.neutro);
      } else {
        gradeOverride = g;
        setGradeTarget(typeof g === 'string' ? (GRADES[g] || GRADES.neutro) : g);
      }
    },
    chapterCard: chapterCard,
    tween: tween,
    setQuality: function (q) {
      qualityMode = q || 'auto';
      /* nem manual troca tier/DPR em movimento/diálogo (salto visual):
         fica pendente e aplica no primeiro momento calmo ou no goto */
      if (QUALITY[q]) requestTier(q);
    }
  };
  Object.defineProperty(fx, 'quality', { get: function () { return qualityTier; } });
  Object.defineProperty(fx, 'particleCount', { get: countAlive });

  /* ================= cenas ================= */
  function resetFxForScene(id, scene) {
    clearParticles();
    frameLights.length = 0;
    ghosts.length = 0;
    letterbox.manual = (scene && typeof scene.letterbox === 'number')
      ? scene.letterbox : null;
    resetCamera();
    if (pendingTier) applyTier(pendingTier); // troca de cena cobre o salto
    hitStopT = 0;
    slowmoState.factor = 1; slowmoState.t = 0; slowmoState.dur = 0;
    if (!gradeOverride) {
      setGradeTarget(autoGradeFor(id, scene) || GRADES.neutro);
    }
    // clima padrão por cena (enter da cena pode sobrescrever via fx.ambient)
    for (var tipo in ambientState) ambientState[tipo].on = false;
    var amb = scene && scene.ambient;
    if (amb) {
      (Array.isArray(amb) ? amb : [amb]).forEach(function (t) { setAmbient(t, true); });
    } else if (id === 'menu') setAmbient('vagalumes', true);
    else if (/limiar|cutscene/.test(id)) setAmbient('poeira', true, { rate: 2.4 });
    else if (/serra|inicio|santuario/.test(id)) {
      setAmbient('vagalumes', true, { rate: 1.4 });
      setAmbient('brasas', true, { rate: 2.4 });
    } else if (/final/.test(id)) setAmbient('petalas', true);
    else if (/largo/.test(id)) setAmbient('folhas', true, { rate: 1.1 });
    else if (scene && scene.music === 'noite') setAmbient('vagalumes', true, { rate: 1.6 });
    else setAmbient('poeira', true, { rate: 1.6 });
  }
  function register(id, sceneDef) {
    if (!id || !sceneDef) return;
    scenes[id] = sceneDef;
    if (missingId === id) { missingId = null; goto(id); }
  }
  function goto(sceneId, opts) {
    opts = opts || {};
    if (current && typeof current.exit === 'function') {
      try { current.exit(Game); } catch (e) { console.error('[Eldoria] exit ' + currentId + ':', e); }
    }
    diaryOpen = false;
    paused = false;
    skillsOpen = false;
    skillsFromDiary = false;
    if (!opts.keepDialogue) {
      dialogue.queue.length = 0; dialogue.current = null; dialogue.onDone = null;
      dialogue.onLine = null; objectiveTarget = null;
      dialogue.exit = null;
    }
    Game.playerLocked = false;
    Game.hidePlayer = false;
    camera.x = 0; camera.y = 0;
    currentId = sceneId;
    state.scene = sceneId;
    current = scenes[sceneId] || null;
    missingId = current ? null : sceneId;
    if (!current) current = missingScene(sceneId);
    if (current.spawn) {
      player.x = current.spawn.x;
      player.y = current.spawn.y;
      if (current.spawn.dir) player.dir = current.spawn.dir;
    }
    if (typeof opts.x === 'number') player.x = opts.x;
    if (typeof opts.y === 'number') player.y = opts.y;
    if (opts.dir) player.dir = opts.dir;
    player.vx = 0; player.vy = 0;
    player.squash = 0; player.squashVel = 0;
    resetFxForScene(sceneId, current);
    // chegada suave (sem corte seco); se já há transição cobrindo, ela revela
    if (!opts.noArrival && transition.phase === 'idle') arrival.t = 0;
    playMusic(opts.music || current.music);
    if (!opts.noSave && sceneId !== 'menu') save();
    else if (!opts.noSave && state.completed) save();
    if (typeof current.enter === 'function') {
      try { current.enter(Game, opts); } catch (e) { console.error('[Eldoria] enter ' + sceneId + ':', e); }
    }
  }
  function missingScene(id) {
    return {
      noPlayer: true,
      update: function () {
        if (input.pressed.action || input.pressed.confirm || input.pointer.clicked) goto('menu');
      },
      draw: function (G, ctx) {
        ctx.fillStyle = '#0a0e24'; ctx.fillRect(0, 0, W, H);
        drawStars(ctx, uiTime);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '34px ' + FONT_SERIF;
        ctx.fillStyle = '#f3e9c8';
        ctx.fillText('Esta parte da história ainda está sendo tecida…', W / 2, H / 2 - 46);
        ctx.font = '17px ' + FONT_UI;
        ctx.fillStyle = '#a9a58f';
        ctx.fillText('(cena "' + id + '" ainda não chegou)', W / 2, H / 2 + 2);
        ctx.fillStyle = '#e8c98a';
        ctx.fillText('Pressione E ou toque para voltar ao menu', W / 2, H / 2 + 54);
      }
    };
  }

  /* ================= física do player + game feel =================
     Coyote time, jump buffer, altura variável (gravidade extra ao soltar),
     queda mais pesada que a subida, hang-time no ápice, flexão de pouso
     por pose (squash residual ≤2%, mola criticamente amortecida, sem
     oscilação), poeira ao correr/pousar/derrapar, passos, rastro fantasma. */
  var GRAVITY = 1650, MOVE_SPEED = 262, JUMP_VEL = 640;
  var ghosts = [];        // rastros do player {x,y,dir,frame,anim,life}
  var ghostTimer = 0, dustTimer = 0, stepDist = 0, lanternTimer = 0;
  var wasOnGround = true, fallSpeed = 0;
  function groundOf(scene) {
    if (scene && typeof scene.groundY === 'number') return scene.groundY;
    var a = art();
    return (a && typeof a.GROUND === 'number') ? a.GROUND : DEFAULT_GROUND;
  }
  function playerLockedNow() {
    return dialogueActive() || Game.playerLocked || dead || chapterCardState.active ||
      (current && (current.busy || current.mode || current.lockPlayer));
  }
  function updatePlayer(dt) {
    // Mola do "peso" roda sempre (mesmo em cena manualPlayer/cutscene).
    // Criticamente amortecida (C ≈ 2·√K): sobe e volta SEM oscilar — a
    // mola antiga (K190/C13, subamortecida) somada à mola da arte com
    // sinal invertido fazia o Elian parecer gelatina/slime no pulo.
    // Teto duro ±0,03 e velocidade limitada: chute de qualquer cena
    // (story1/story2) nunca vira deformação visível de escala.
    var springK = 260, springC = 32;
    player.squashVel = clamp(player.squashVel, -1.1, 1.1);
    player.squashVel += (-springK * player.squash - springC * player.squashVel) * dt;
    player.squash = clamp(player.squash + player.squashVel * dt, -0.03, 0.03);
    for (var gi = ghosts.length - 1; gi >= 0; gi--) {
      ghosts[gi].life -= dt;
      if (ghosts[gi].life <= 0) ghosts.splice(gi, 1);
    }
    if (!current || current.noPlayer) return;
    var locked = playerLockedNow();
    var speed = MOVE_SPEED * (input.run ? 1.45 : 1) * moveSpeedMult();
    var targetVx = 0;
    if (!locked) {
      if (input.left) targetVx -= speed;
      if (input.right) targetVx += speed;
    }
    var accel = player.onGround ? 2600 : 1750;
    var prevVx = player.vx;
    if (player.vx < targetVx) player.vx = Math.min(targetVx, player.vx + accel * dt);
    else if (player.vx > targetVx) player.vx = Math.max(targetVx, player.vx - accel * dt);
    if (targetVx !== 0) player.dir = targetVx > 0 ? 1 : -1;
    player.moving = Math.abs(player.vx) > 12;
    // derrapagem: virar em velocidade joga poeira
    if (player.onGround && targetVx !== 0 && Math.sign(targetVx) !== Math.sign(prevVx) &&
        Math.abs(prevVx) > 150) {
      burst(player.x, player.y - 2, { preset: 'poeira', count: 6, angle: prevVx > 0 ? 0 : Math.PI, spread: 0.9 });
    }

    if (!locked && input.pressed.jump) player.jumpBuffer = 0.13;
    else player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
    player.coyote = player.onGround ? 0.11 : Math.max(0, player.coyote - dt);
    if (!locked && player.jumpBuffer > 0 && player.coyote > 0) {
      player.vy = -JUMP_VEL;
      player.onGround = false;
      player.coyote = 0;
      player.jumpBuffer = 0;
      player.squashVel -= 0.55; // impulsão: pose de subida, sem esticar o corpo
      burst(player.x, player.y - 2, { preset: 'poeira', count: 5, spread: Math.PI, angle: Math.PI / 2 });
      sfx('pulo');
    }
    // gravidade por fase do pulo: soltar cedo = pulo curto; queda pesada;
    // perto do ápice, flutua um instante (hang-time)
    var grav = GRAVITY;
    if (player.vy < 0 && !input.jump) grav = GRAVITY * 2.35;
    else if (player.vy > 60) grav = GRAVITY * 1.38;
    else if (!player.onGround && Math.abs(player.vy) <= 60) grav = GRAVITY * 0.82;

    var prevY = player.y;
    fallSpeed = player.vy;
    player.vy = Math.min(1020, player.vy + grav * dt);
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    var floor = groundOf(current);
    var landed = false;
    if (player.vy >= 0) {
      var plats = current.platforms || [];
      for (var i = 0; i < plats.length; i++) {
        var p = plats[i];
        if (player.x + player.w / 2 > p.x && player.x - player.w / 2 < p.x + p.w &&
            prevY <= p.y + 1 && player.y >= p.y) {
          if (p.y < floor || player.y > floor) { floor = p.y; landed = true; }
        }
      }
      if (player.y >= floor) { player.y = floor; landed = true; }
    }
    if (landed) {
      if (!wasOnGround && fallSpeed > 180) {
        var impact = clamp((fallSpeed - 180) / 700, 0, 1);
        player.squashVel += 0.35 + impact * 0.55; // peso do pouso (flexão é pose na arte)
        burst(player.x, player.y - 2, { preset: 'poeira',
          count: Math.round(5 + impact * 11), spread: Math.PI, angle: -Math.PI / 2, speed: 60 + impact * 90 });
        if (impact > 0.55) fxShake(0.14, 0.25);
        sfx('passo');
      }
      player.vy = 0; player.onGround = true;
    } else if (player.y < floor - 1 || player.vy < 0) player.onGround = false;
    if (player.onGround && player.vy > 0) player.vy = 0;
    wasOnGround = player.onGround;

    if (current.bounds) {
      if (typeof current.bounds.minX === 'number') player.x = Math.max(current.bounds.minX, player.x);
      if (typeof current.bounds.maxX === 'number') player.x = Math.min(current.bounds.maxX, player.x);
    }
    if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
    player.lean = lerp(player.lean,
      player.onGround ? clamp(player.vx / MOVE_SPEED, -1.4, 1.4) * 0.045 : clamp(player.vx / MOVE_SPEED, -1, 1) * 0.03,
      1 - Math.pow(0.001, dt));

    // animação por frame (atlas do menino: 6 colunas)
    player.animTime += dt;
    if (!player.onGround) {
      player.anim = player.vy < 0 ? 'jump' : 'fall';
      player.frame = clamp((player.vy + JUMP_VEL) / (JUMP_VEL + 900), 0, 0.99);
    } else if (player.moving) {
      player.anim = input.run ? 'run' : 'walk';
      player.frame = Math.floor(player.animTime * (input.run ? 13 : 10)) % 6;
    } else {
      player.anim = 'idle';
      player.frame = Math.floor(player.animTime * 1.6) % 2;
    }

    // poeira + passos ao correr; rastro fantasma em velocidade; lanterna
    if (player.onGround && player.moving && !locked) {
      stepDist += Math.abs(player.vx) * dt;
      var stride = input.run ? 128 : 96;
      if (stepDist >= stride) {
        stepDist = 0;
        sfx('passo');
        burst(player.x - player.dir * 10, player.y - 2,
          { preset: 'poeira', count: 2, speed: 34, size: 5 });
      }
      dustTimer -= dt;
      if (input.run && dustTimer <= 0) {
        dustTimer = 0.09;
        burst(player.x - player.dir * 12, player.y - 3,
          { preset: 'poeira', count: 2, speed: 46, angle: player.dir > 0 ? Math.PI : 0, spread: 0.8 });
      }
    }
    if (quality().trail && (Math.abs(player.vx) > 235 || player.vy > 540)) {
      ghostTimer -= dt;
      if (ghostTimer <= 0) {
        ghostTimer = 0.045;
        ghosts.push({ x: player.x, y: player.y, dir: player.dir,
          frame: player.frame, anim: player.anim, life: 0.26 });
        if (ghosts.length > 9) ghosts.shift();
      }
    }
    if ((state.flags.lanterna_recebida || state.flags.lanterna) && player.moving) {
      lanternTimer -= dt;
      if (lanternTimer <= 0) {
        lanternTimer = 0.07;
        spawnParticle({ x: player.x + player.dir * 34, y: player.y - 50,
          vx: -player.vx * 0.25 + rand(-8, 8), vy: rand(-26, -8),
          life: rand(0.4, 0.8), size: rand(1.4, 2.4),
          color: '#ffb84d', shape: 'ember', drag: 1.2, alpha: 0.8 });
        aliveDirty = true;
      }
    }
  }

  function drawBoyAt(ctx, x, y, dir, frame, anim, alpha, squash, lantern) {
    var a = art();
    var action = anim === 'fall' ? 'jump' : (anim || 'idle');
    if (a && typeof a.drawBoy === 'function') {
      ctx.save();
      if (alpha != null) ctx.globalAlpha *= alpha;
      // Sem escala externa: antes daqui saía um alargamento de até +24%
      // em X que, somado ao Y da arte, era metade do efeito "slime".
      // A arte aplica sozinha o resíduo ≤2% a partir de opts.squash.
      try {
        a.drawBoy(ctx, x, y, dir, frame, {
          action: action, anim: anim, moving: Math.abs(player.vx) > 12,
          onGround: player.onGround, air: !player.onGround,
          vx: player.vx, vy: player.vy, t: time,
          squash: squash || 0,
          hurt: hurtFlash > 0.32,
          lantern: !!lantern
        });
        ctx.restore();
        return true;
      } catch (e) { ctx.restore(); return false; }
    }
    return false;
  }
  function drawGhosts(ctx) {
    for (var i = 0; i < ghosts.length; i++) {
      var g = ghosts[i];
      drawBoyAt(ctx, g.x, g.y, g.dir, g.frame, g.anim,
        0.16 * (g.life / 0.26), 0, false);
    }
  }
  function drawPlayer(ctx, opts) {
    opts = opts || {};
    var x = typeof opts.x === 'number' ? opts.x : player.x;
    var y = typeof opts.y === 'number' ? opts.y : player.y;
    var lantern = !!opts.lantern;
    // Respiração mora na arte (≤0,4%); aqui só o peso do pulo/pouso.
    var squash = clamp(player.squash, -0.03, 0.03);
    ctx.save();
    if (player.invuln > 0 && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.35;
    if (player.lean) {
      ctx.translate(x, y);
      ctx.rotate(player.lean);
      ctx.translate(-x, -y);
    }
    var drawn = drawBoyAt(ctx, x, y, player.dir, player.frame, player.anim,
      null, squash, lantern);
    if (!drawn) {
      ctx.translate(x, y);
      ctx.scale(player.dir * (1 + squash * 0.3), 1 - squash); // resíduo ≤3%/≤1%
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(0, 2, 20, 5, 0, 0, Math.PI * 2); ctx.fill();
      var bob = player.moving && player.onGround ? Math.abs(Math.sin(player.animTime * 10)) * 3 : 0;
      ctx.fillStyle = '#3d5a80';
      roundRect(ctx, -13, -52 - bob, 26, 44, 10); ctx.fill();
      ctx.fillStyle = '#f2c9a0';
      ctx.beginPath(); ctx.arc(2, -62 - bob, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a3220';
      ctx.beginPath(); ctx.arc(0, -68 - bob, 12, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2c2c34';
      ctx.fillRect(-11, -12, 8, 12); ctx.fillRect(4, -12, 8, 12);
    }
    ctx.restore();
    /* luz própria suave: o Elian nunca some no fundo, mesmo sem lanterna
       (raio curto, só descola a silhueta); com lanterna, halo bem mais
       amplo e forte p/ ler o chão e quem vem chegando */
    addLight(x, y - 56, 118, '#ffe2b0', 0.13);
    if (lantern) {
      addLight(x + player.dir * 36, y - 52, 238, '#ffb84d', 0.40);
    }
  }

  /* ================= dano / morte ================= */
  var hpShown = null, hpGhost = null, hpGhostDelay = 0, hpFlash = 0;
  function damage(n, opts) {
    opts = opts || {};
    if (dead) return false;
    if (player.invuln > 0 && !opts.force) return false;
    state.hp -= (typeof n === 'number' ? n : 1);
    player.invuln = opts.invuln == null ? 0.9 : opts.invuln;
    hurtFlash = 0.45;
    hpFlash = 0.5;
    hpGhostDelay = 0.45;
    fxShake(0.38, 0.4);
    fx.hitStop(45);
    fx.flash('#e03030', 0.16, 0.3);
    player.squashVel += 0.5; // tranco do dano: pose/tilt na arte, não achatamento
    if (typeof opts.fromX === 'number') {
      player.vx = (player.x < opts.fromX ? -1 : 1) * 240;
      if (player.onGround) { player.vy = -260; player.onGround = false; }
    }
    burst(player.x, player.y - 46, { preset: 'impacto', count: 12,
      colors: ['#ff9a8a', '#e05252', '#ffd98a'] });
    sfx('dano');
    if (state.hp <= 0) { state.hp = 0; die(); }
    return true;
  }
  function heal(n) {
    var before = state.hp;
    state.hp = Math.min(state.maxHp, state.hp + (typeof n === 'number' ? n : 1));
    if (state.hp > before) {
      burst(player.x, player.y - 40, { preset: 'cura', count: 14 });
      addLight(player.x, player.y - 46, 110, '#b8f0c0', 0.4);
    }
    return state.hp;
  }
  function die() {
    if (dead) return;
    dead = true;
    skillsOpen = false;
    deathT = 0;
    player.dead = true;
    dialogue.queue.length = 0; dialogue.current = null; dialogue.onDone = null;
    fx.slowmo(0.22, 1.0);
    fxShake(0.55, 0.7);
    fx.flash('#30040c', 0.55, 0.9);
    burst(player.x, player.y - 46, { preset: 'sombra', count: 26 });
    sfx('morte');
  }
  function retry() {
    dead = false;
    player.dead = false;
    player.invuln = 1;
    state.hp = state.maxHp;
    hpShown = hpGhost = null;
    var target = state.checkpoint || (currentId && currentId !== 'menu' ? currentId : 'cutscene');
    startTransition('iris', function () {
      goto(target);
      if (state.spawn && state.checkpoint === target) {
        player.x = state.spawn.x;
        player.y = state.spawn.y;
      }
      burst(player.x, player.y - 46, { preset: 'cura', count: 20 });
    }, { dur: 0.5 });
  }
  /* legado: G.shake(dur, amp). Novo: G.fx.shake(forca, dur). */
  function shake(dur, amp) { fxShake(clamp((amp || 6) / 16, 0.08, 0.9), dur || 0.3); }

  /* ================= HUD ================= */
  function drawStars(ctx, t) {
    ctx.save();
    ctx.fillStyle = '#f5efdb';
    for (var i = 0; i < 90; i++) {
      var sx = (i * 137.5) % W, sy = (i * 89.3) % (H * 0.75);
      ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.7 + i * 1.7));
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.restore();
  }
  function drawObjective(ctx) {
    if (!state.objective || currentId === 'menu') return;
    if (current && current.hideObjective) return;
    ctx.save();
    ctx.font = '15px ' + FONT_UI;
    var text = '✦ ' + state.objective;
    var tw = Math.min(ctx.measureText(text).width + 36, 600);
    var prominent = objectiveBannerT > 0;
    var slideY = (1 - objectiveAnim.slide) * -56;
    var y = 12 + letterbox.h + slideY;
    ctx.globalAlpha = (prominent ? 1 : 0.82) * clamp(objectiveAnim.slide * 2, 0, 1);
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = prominent ? 10 : 0;
    ctx.fillStyle = 'rgba(10, 12, 34, 0.74)';
    roundRect(ctx, (W - tw) / 2, y, tw, 32, 16); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = prominent
      ? 'rgba(232, 201, 138, ' + (0.45 + 0.4 * Math.abs(Math.sin(uiTime * 3))) + ')'
      : 'rgba(232, 201, 138, 0.28)';
    roundRect(ctx, (W - tw) / 2, y, tw, 32, 16); ctx.stroke();
    ctx.fillStyle = '#f3e9c8';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var shown = text;
    while (ctx.measureText(shown).width > tw - 30 && shown.length > 4) {
      shown = shown.slice(0, -2).trim() + '…';
    }
    ctx.fillText(shown, W / 2, y + 17);
    ctx.restore();
  }
  /* Marcador de objetivo (v3 item 7): losango discreto + seta na direção
     do alvo quando ele está longe/fora de tela; some quando perto (a
     etiqueta de interação assume), em diálogo, menu ou cartela. Não
     trava exploração nem polui o HUD: alfa baixo, sem texto por padrão
     (rótulo curto só quando o alvo está fora de tela). */
  function drawObjectiveMarker(ctx) {
    if (currentId === 'menu' || dialogueActive() || dead) return;
    if (current && current.hideObjective) return;
    if (chapterCardState && chapterCardState.active) return;
    var tgt = null;
    try {
      if (current && typeof current.objectiveTarget === 'function')
        tgt = current.objectiveTarget(Game);
    } catch (e) { tgt = null; }
    if (!tgt) tgt = objectiveTarget;
    if (!tgt || !isFinite(tgt.x)) return;
    var ty = tgt.y == null ? (current && current.groundY || 468) - 120 : tgt.y;
    var s = worldToScreen(tgt.x, ty);
    var px = player ? player.x : W / 2, py = player ? player.y - 90 : H / 2;
    var dist = Math.hypot(tgt.x - px, ty - py);
    var off = s.x < 30 || s.x > W - 30 || s.y < 60 || s.y > H - 40;
    if (!off && dist < 170) return; // perto: marcador de interação basta
    var mx = clamp(s.x, 40, W - 40), my = clamp(s.y, 84 + letterbox.h, H - 64);
    var ps = worldToScreen(px, py);
    var ang = Math.atan2(s.y - ps.y, s.x - ps.x);
    var pulse = REDUCED_MOTION ? 0.5 : 0.5 + 0.5 * Math.sin(uiTime * 3.4);
    var alpha = (off ? 0.92 : 0.55 + 0.3 * clamp((dist - 170) / 320, 0, 1));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(mx, my + (REDUCED_MOTION ? 0 : Math.sin(uiTime * 2.6) * 3));
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 8;
    ctx.fillStyle = 'rgba(14,16,40,0.78)';
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(232,201,138,' + (0.55 + pulse * 0.4) + ')';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.stroke();
    // losango (✦ do objetivo) + seta apontando o alvo
    ctx.fillStyle = '#f2c96b';
    ctx.save(); ctx.rotate(Math.PI / 4);
    var r = 4.6 + pulse * 1.1; ctx.fillRect(-r / 1.4, -r / 1.4, r * 1.42, r * 1.42);
    ctx.restore();
    ctx.save(); ctx.rotate(ang); ctx.translate(21, 0);
    ctx.fillStyle = 'rgba(242,201,107,' + (0.65 + pulse * 0.35) + ')';
    ctx.beginPath();
    ctx.moveTo(7, 0); ctx.lineTo(-4, -5.5); ctx.lineTo(-1.5, 0); ctx.lineTo(-4, 5.5);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    if (off && tgt.label) {
      ctx.font = 'bold 12px ' + FONT_UI;
      var lw = ctx.measureText(tgt.label).width + 18;
      var lx = clamp(mx - lw / 2, 8, W - lw - 8), ly = my + 20;
      if (ly > H - 44) ly = my - 44;
      ctx.fillStyle = 'rgba(14,16,40,0.82)';
      roundRect(ctx, lx, ly, lw, 22, 11); ctx.fill();
      ctx.strokeStyle = 'rgba(232,201,138,0.4)'; ctx.lineWidth = 1;
      roundRect(ctx, lx, ly, lw, 22, 11); ctx.stroke();
      ctx.fillStyle = '#f3e9c8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(tgt.label, lx + lw / 2, ly + 11.5);
    }
    ctx.restore();
  }
  function updateHpHud(dt) {
    var frac = clamp(state.hp / (state.maxHp || 1), 0, 1);
    if (hpShown == null) { hpShown = frac; hpGhost = frac; }
    hpShown = lerp(hpShown, frac, 1 - Math.pow(0.0001, dt));
    if (Math.abs(hpShown - frac) < 0.002) hpShown = frac;
    if (hpGhostDelay > 0) hpGhostDelay -= dt;
    else if (hpGhost > frac) hpGhost = Math.max(frac, hpGhost - dt * 0.35);
    else hpGhost = frac;
    if (hpFlash > 0) hpFlash = Math.max(0, hpFlash - dt);
  }
  function drawHp(ctx) {
    if (!state.showHp || currentId === 'menu') return;
    ctx.save();
    var frac = clamp(state.hp / (state.maxHp || 1), 0, 1);
    var shown = hpShown == null ? frac : hpShown;
    var ghost = hpGhost == null ? frac : hpGhost;
    var y = 14 + letterbox.h;
    var lowPulse = frac <= 0.3 && frac > 0 ? 0.5 + 0.5 * Math.sin(uiTime * 6) : 0;
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = 'rgba(8,10,26,0.74)';
    roundRect(ctx, 16, y, 196, 30, 10); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = hpFlash > 0
      ? 'rgba(255,120,110,' + (0.4 + hpFlash) + ')'
      : 'rgba(232,201,138,' + (0.5 + lowPulse * 0.4) + ')';
    ctx.lineWidth = 1.2;
    roundRect(ctx, 16, y, 196, 30, 10); ctx.stroke();
    ctx.font = '16px ' + FONT_UI; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    var flameScale = 1 + Math.sin(uiTime * 9) * 0.08 + hpFlash * 0.3;
    ctx.save();
    ctx.translate(32, y + 16); ctx.scale(flameScale, flameScale);
    ctx.textAlign = 'center';
    ctx.fillText('🔥', 0, 0);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, 50, y + 8, 118, 14, 7); ctx.fill();
    if (ghost > shown) { // barra fantasma: dano recente drenando devagar
      ctx.fillStyle = 'rgba(255,240,220,0.75)';
      roundRect(ctx, 50, y + 8, Math.max(8, 118 * ghost), 14, 7); ctx.fill();
    }
    if (shown > 0) {
      var grad = ctx.createLinearGradient(50, 0, 168, 0);
      if (frac > 0.3) { grad.addColorStop(0, '#ff8a3d'); grad.addColorStop(1, '#ffd98a'); }
      else { grad.addColorStop(0, '#c22e2e'); grad.addColorStop(1, '#ff7a5c'); }
      ctx.fillStyle = grad;
      roundRect(ctx, 50, y + 8, Math.max(10, 118 * shown), 14, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      roundRect(ctx, 52, y + 10, Math.max(6, 118 * shown - 4), 5, 2.5); ctx.fill();
    }
    ctx.fillStyle = '#f5efdb'; ctx.font = 'bold 13px ' + FONT_UI;
    ctx.textAlign = 'left';
    ctx.fillText(String(Math.ceil(state.hp)), 176, y + 16);
    ctx.restore();
  }
  function drawToasts(ctx) {
    ctx.save();
    ctx.font = '16px ' + FONT_UI;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (var i = 0; i < toasts.length; i++) {
      var item = toasts[i];
      var inP = clamp(item.t / 0.32, 0, 1);
      var outP = clamp((3 - item.t) / 0.45, 0, 1);
      var alpha = Math.min(inP, outP);
      var scale = 0.86 + 0.14 * EASES.outBack(inP);
      var rise = (1 - EASES.outCubic(inP)) * 18 + (1 - outP) * -10;
      var tw = ctx.measureText(item.text).width + 44;
      var y = (dialogueActive() ? 368 - letterbox.h : 478) - i * 42 + rise;
      ctx.save();
      ctx.translate(W / 2, y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = 'rgba(12, 14, 40, 0.88)';
      roundRect(ctx, -tw / 2, -18, tw, 36, 18); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(232, 201, 138, 0.55)';
      roundRect(ctx, -tw / 2, -18, tw, 36, 18); ctx.stroke();
      ctx.fillStyle = '#ffd98a';
      ctx.fillText('✦', -tw / 2 + 18, 1);
      ctx.fillStyle = '#f5efdb';
      ctx.fillText(item.text, 8, 1);
      ctx.restore();
    }
    ctx.restore();
  }

  /* ================= diário / pausa / morte ================= */
  var panelAnim = { t: 1 };
  function openPanel() {
    panelAnim.t = 0;
    tween(panelAnim, { t: 1, dur: 0.42, ease: 'outBack' });
  }
  function chapterReached() {
    if (state.completed) return 3;
    var c = state.chapter;
    if (typeof c === 'number') return c;
    var s = String(c || '');
    if (/final|ep[ií]logo/i.test(s)) return 3;
    if (/II|2|serra/i.test(s)) return 2;
    if (/I|1|limiar/i.test(s)) return 1;
    return 0;
  }
  function panel(ctx, w, h, title) {
    var t = clamp(panelAnim.t, 0, 1);
    var scale = 0.93 + 0.07 * t;
    ctx.save();
    ctx.fillStyle = 'rgba(4, 6, 20, ' + (0.62 * t) + ')';
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    ctx.translate(-W / 2, -H / 2);
    ctx.globalAlpha = clamp(t * 1.7, 0, 1);
    var x = (W - w) / 2, y = (H - h) / 2;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 30;
    var bg = ctx.createLinearGradient(0, y, 0, y + h);
    bg.addColorStop(0, 'rgba(20, 22, 56, 0.97)');
    bg.addColorStop(1, 'rgba(10, 12, 36, 0.97)');
    ctx.fillStyle = bg;
    roundRect(ctx, x, y, w, h, 18); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(232, 201, 138, 0.7)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 18); ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 201, 138, 0.16)';
    roundRect(ctx, x + 6, y + 6, w - 12, h - 12, 13); ctx.stroke();
    ctx.font = '30px ' + FONT_SERIF;
    ctx.fillStyle = '#f3e9c8';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(title, W / 2, y + 42);
    ctx.strokeStyle = 'rgba(232,201,138,0.4)';
    ctx.beginPath();
    ctx.moveTo(W / 2 - 90, y + 66); ctx.lineTo(W / 2 - 12, y + 66);
    ctx.moveTo(W / 2 + 12, y + 66); ctx.lineTo(W / 2 + 90, y + 66);
    ctx.stroke();
    ctx.save();
    ctx.translate(W / 2, y + 66); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#e8c98a'; ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
    return { x: x, y: y, w: w, h: h, done: function () { ctx.restore(); } };
  }
  function drawDiary(ctx) {
    var p = panel(ctx, 660, 478, '📖 Diário de Elian');
    var reached = chapterReached();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    var y = p.y + 86;
    var lineIdx = 0;
    function stagger() {
      lineIdx++;
      return clamp(panelAnim.t * 2.2 - lineIdx * 0.09, 0, 1);
    }
    ctx.globalAlpha = stagger();
    ctx.font = 'bold 16px ' + FONT_UI;
    ctx.fillStyle = '#e8c98a';
    ctx.fillText('Objetivo agora', p.x + 44, y); y += 24;
    ctx.font = '17px ' + FONT_SERIF;
    ctx.fillStyle = '#f5efdb';
    var objLines = wrapText(ctx, state.objective || '— nenhum por enquanto —', p.w - 88);
    for (var i = 0; i < objLines.length; i++) {
      ctx.globalAlpha = stagger();
      ctx.fillText(objLines[i], p.x + 44, y); y += 23;
    }
    y += 10;
    var sk = skillsApi();
    if (sk) {
      try {
        ctx.font = '14.5px ' + FONT_UI;
        ctx.fillStyle = '#ffd98a';
        sk.summaryLines(state).forEach(function (line) {
          ctx.globalAlpha = stagger();
          ctx.fillText(line, p.x + 44, y); y += 20;
        });
      } catch (e) { /* resumo é enfeite */ }
    }
    y += 8;
    var chapters = [
      { n: 1, title: 'Capítulo I — A Casa do Limiar',
        text: 'Elian acorda numa casa congelada no tempo, gira o disco das sete marcas e, na manhã de Brumavale, descobre que o avô Tomás guarda uma chama antiga. Recebe a Lanterna da Vigília.' },
      { n: 2, title: 'Capítulo II — A Chama da Serra',
        text: 'Caminho noturno entre Sombras que imitam vozes. Elian aprende a Fagulha e o Clarão — que falham no começo — e encara O Chamador no santuário.' },
      { n: 3, title: 'Final — O Amanhecer',
        text: 'A chama reacende, a broa na janela ganha explicação e a vigília passa de avô para neto.' }
    ];
    for (var c = 0; c < chapters.length; c++) {
      var ch = chapters[c];
      var known = reached >= ch.n || (ch.n === 1 && reached >= 0 && currentId !== 'menu');
      ctx.globalAlpha = stagger();
      ctx.font = 'bold 16px ' + FONT_UI;
      ctx.fillStyle = known ? '#e8c98a' : '#6f6a58';
      ctx.fillText(known ? ch.title : ch.title.split('—')[0] + '— ainda por vir', p.x + 44, y);
      y += 23;
      if (known) {
        ctx.font = '15px ' + FONT_SERIF;
        ctx.fillStyle = '#d9d2ba';
        var lines = wrapText(ctx, ch.text, p.w - 88);
        for (var j = 0; j < lines.length; j++) {
          ctx.globalAlpha = stagger();
          ctx.fillText(lines[j], p.x + 44, y); y += 20;
        }
      }
      y += 12;
    }
    ctx.globalAlpha = 1;
    // botão p/ a árvore (clicável/tocável; H também abre daqui)
    diarySkillsRect = { x: W / 2 - 160, y: p.y + p.h - 66, w: 320, h: 38 };
    ctx.fillStyle = 'rgba(84,58,16,0.88)';
    roundRect(ctx, diarySkillsRect.x, diarySkillsRect.y, diarySkillsRect.w, diarySkillsRect.h, 19);
    ctx.fill();
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 1.6;
    roundRect(ctx, diarySkillsRect.x, diarySkillsRect.y, diarySkillsRect.w, diarySkillsRect.h, 19);
    ctx.stroke();
    ctx.font = 'bold 16px ' + FONT_UI;
    ctx.fillStyle = '#ffe9b0';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🌟 Árvore de Habilidades (H)', W / 2, diarySkillsRect.y + 20);
    ctx.font = '13px ' + FONT_UI;
    ctx.fillStyle = '#a9a58f';
    ctx.fillText('Q / Esc para fechar', W / 2, p.y + p.h - 16);
    p.done();
  }
  function drawPaused(ctx) {
    var p = panel(ctx, 420, 240, 'Pausa');
    ctx.font = '17px ' + FONT_SERIF;
    ctx.fillStyle = '#d9d2ba';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('A chama espera, quietinha. 🔥', W / 2, p.y + 118);
    ctx.font = '14px ' + FONT_UI;
    ctx.fillStyle = '#a9a58f';
    ctx.fillText('P / Esc para continuar', W / 2, p.y + p.h - 40);
    p.done();
  }
  function drawDeath(ctx) {
    ctx.save();
    var a = clamp(deathT / 0.9, 0, 1);
    var g = ctx.createRadialGradient(W / 2, H / 2, 110, W / 2, H / 2, 620);
    g.addColorStop(0, 'rgba(30, 4, 10, ' + (0.55 * a) + ')');
    g.addColorStop(1, 'rgba(8, 0, 4, ' + (0.94 * a) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // título letra a letra, descendo devagar
    var title = 'Você caiu…';
    ctx.font = '56px ' + FONT_SERIF;
    var totalW = ctx.measureText(title).width;
    var x = W / 2 - totalW / 2;
    ctx.textAlign = 'left';
    for (var i = 0; i < title.length; i++) {
      var cw = ctx.measureText(title[i]).width;
      var p = clamp((deathT - 0.25 - i * 0.09) / 0.8, 0, 1);
      ctx.globalAlpha = p;
      ctx.fillStyle = '#f0d9c8';
      ctx.shadowColor = 'rgba(224,82,82,0.55)';
      ctx.shadowBlur = 18 * p;
      ctx.fillText(title[i], x, H / 2 - 58 + (1 - EASES.outCubic(p)) * -18);
      x += cw;
    }
    ctx.shadowBlur = 0;
    ctx.textAlign = 'center';
    var subP = clamp((deathT - 1.0) / 0.7, 0, 1);
    ctx.globalAlpha = subP;
    ctx.font = 'italic 18px ' + FONT_SERIF;
    ctx.fillStyle = '#c9b8a6';
    ctx.fillText('Mas a lanterna ainda lembra o caminho de volta.', W / 2, H / 2 + 2);
    var btnP = clamp((deathT - 1.35) / 0.5, 0, 1);
    if (btnP > 0) {
      var bw = 220, bx = (W - bw) / 2, by = H / 2 + 44 + (1 - EASES.outBack(btnP)) * 16;
      ctx.globalAlpha = btnP;
      ctx.fillStyle = 'rgba(38, 32, 78, 0.95)';
      roundRect(ctx, bx, by, bw, 52, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(232, 201, 138, ' + (0.55 + 0.4 * Math.abs(Math.sin(uiTime * 3))) + ')';
      ctx.lineWidth = 2;
      roundRect(ctx, bx, by, bw, 52, 14); ctx.stroke();
      ctx.font = 'bold 21px ' + FONT_UI;
      ctx.fillStyle = '#f7efd2';
      ctx.fillText('↩ Retentar', W / 2, by + 27);
      ctx.font = '14px ' + FONT_UI;
      ctx.fillStyle = '#a9a58f';
      ctx.fillText('Enter ou toque', W / 2, by + 82);
    }
    ctx.restore();
  }

  /* ================= menu inicial ================= */
  var menuImg = null;
  if (typeof Image !== 'undefined') {
    menuImg = new Image();
    menuImg.src = '../cutscene/art/scene-1.webp';
  }
  var menu = { sel: 0, sub: null, rects: [] };
  var menuAnim = { title: 0, sub: 0, hint: 0, btn0: 0, btn1: 0, btn2: 0, btn3: 0, btn4: 0 };
  var menuSelT = [0, 0, 0, 0, 0]; // escala suave do botão selecionado
  function menuOptions() {
    var opts = [{ id: 'novo', label: '✦  Novo Jogo' }];
    if (hasSave()) opts.push({ id: 'continuar', label: '↩  Continuar' });
    opts.push({ id: 'dificuldade',
      label: '⚔  Dificuldade:  ◀ ' + difficultyInfo().label + ' ▶' });
    opts.push({ id: 'ajuda', label: '❓  Como Jogar' });
    opts.push({ id: 'creditos', label: '🌙  Créditos' });
    return opts;
  }
  function menuCycleDifficulty(dir) {
    cycleDifficulty(dir);
    sfx('clique');
    toast('Dificuldade: ' + difficultyInfo().label + ' — ' + difficultyInfo().desc);
  }
  function menuActivate(id) {
    if (transition.phase !== 'idle') return;
    startAudio();
    if (id === 'novo') { sfx('item'); startTransition('iris', function () { newGame(); }, { x: W / 2, y: H / 2, dur: 0.6 }); }
    else if (id === 'continuar') { sfx('item'); startTransition('fade', function () { continueGame(); }); }
    else if (id === 'dificuldade') { menuCycleDifficulty(1); }
    else if (id === 'ajuda') { menu.sub = 'ajuda'; openPanel(); sfx('clique'); }
    else if (id === 'creditos') { menu.sub = 'creditos'; openPanel(); sfx('clique'); }
  }
  var HELP_LINES = [
    ['Mover', 'Setas ◀ ▶ ou A / D  ·  botões ◀ ▶ no toque'],
    ['Pular', 'Espaço, W ou ⬆ (segurar = mais alto)'],
    ['Interagir / conversar', 'E ou ✋  (também avança os diálogos)'],
    ['Fagulha (aprende no cap. II)', 'J ou F ou ⚔ — no começo pode falhar!'],
    ['Clarão (aprende na serra)', 'L ou ✨ — empurra as Sombras'],
    ['Árvore de Habilidades', 'H ou 🌟 — gaste pontos de memória'],
    ['Diário', 'Q ou 📖'],
    ['Som', 'M ou 🔊'],
    ['Pausa', 'P'],
    ['', 'Ouça as vozes com cuidado: nem toda voz é de quem parece.']
  ];
  var CREDIT_LINES = [
    'Legends of Eldoria',
    'A Casa do Limiar · A Chama da Serra',
    '',
    'Uma história de Brumavale, de um avô,',
    'de uma lanterna e de um menino de nove anos',
    'que aprendeu a responder com o próprio nome.',
    '',
    'Feito com carinho para jogar no navegador,',
    'no computador ou no celular. 🌙'
  ];
  function drawMenuSub(ctx) {
    var isHelp = menu.sub === 'ajuda';
    var p = panel(ctx, 680, 440, isHelp ? 'Como Jogar' : 'Créditos');
    ctx.textBaseline = 'top';
    var y = p.y + 96;
    if (isHelp) {
      for (var i = 0; i < HELP_LINES.length; i++) {
        ctx.globalAlpha = clamp(panelAnim.t * 2.2 - i * 0.1, 0, 1);
        ctx.font = 'bold 16px ' + FONT_UI;
        ctx.fillStyle = '#e8c98a';
        ctx.textAlign = 'left';
        ctx.fillText(HELP_LINES[i][0], p.x + 48, y);
        ctx.font = '16px ' + FONT_SERIF;
        ctx.fillStyle = '#f5efdb';
        ctx.fillText(HELP_LINES[i][1], p.x + 252, y);
        y += 36;
      }
    } else {
      ctx.textAlign = 'center';
      for (var j = 0; j < CREDIT_LINES.length; j++) {
        ctx.globalAlpha = clamp(panelAnim.t * 2.2 - j * 0.1, 0, 1);
        ctx.font = (j === 0 ? '26px ' : '18px ') + FONT_SERIF;
        ctx.fillStyle = j === 0 ? '#f3e9c8' : '#d9d2ba';
        ctx.fillText(CREDIT_LINES[j], W / 2, y);
        y += j === 0 ? 44 : 30;
      }
    }
    ctx.globalAlpha = 1;
    ctx.font = '14px ' + FONT_UI;
    ctx.fillStyle = '#a9a58f';
    ctx.textAlign = 'center';
    ctx.fillText('E / Esc / toque para voltar', W / 2, p.y + p.h - 34);
    p.done();
  }
  var menuScene = {
    noPlayer: true,
    music: 'menu',
    grade: 'menu',
    enter: function () {
      menu.sub = null;
      if (menu.sel >= menuOptions().length) menu.sel = 0;
      menuAnim.title = 0; menuAnim.sub = 0; menuAnim.hint = 0;
      menuAnim.btn0 = 0; menuAnim.btn1 = 0; menuAnim.btn2 = 0; menuAnim.btn3 = 0; menuAnim.btn4 = 0;
      tween(menuAnim, { title: 1, dur: 1.15, ease: 'outExpo' });
      tween(menuAnim, { sub: 1, dur: 0.9, delay: 0.45, ease: 'outCubic' });
      tween(menuAnim, { btn0: 1, dur: 0.6, delay: 0.55, ease: 'outBack' });
      tween(menuAnim, { btn1: 1, dur: 0.6, delay: 0.67, ease: 'outBack' });
      tween(menuAnim, { btn2: 1, dur: 0.6, delay: 0.79, ease: 'outBack' });
      tween(menuAnim, { btn3: 1, dur: 0.6, delay: 0.91, ease: 'outBack' });
      tween(menuAnim, { btn4: 1, dur: 0.6, delay: 1.03, ease: 'outBack' });
      tween(menuAnim, { hint: 1, dur: 0.8, delay: 1.15, ease: 'outCubic' });
    },
    update: function (G, dt) {
      var opts = menuOptions();
      for (var s = 0; s < 5; s++) {
        var target = s === menu.sel && !menu.sub ? 1 : 0;
        menuSelT[s] = lerp(menuSelT[s], target, 1 - Math.pow(0.000001, dt));
      }
      if (menu.sub) {
        if (input.pressed.action || input.pressed.confirm || input.pressed.cancel ||
            input.pointer.clicked) {
          menu.sub = null;
          input.pointer.clicked = false;
          sfx('clique');
        }
        return;
      }
      if (input.pressed.up) { menu.sel = (menu.sel + opts.length - 1) % opts.length; sfx('clique'); }
      if (input.pressed.down) { menu.sel = (menu.sel + 1) % opts.length; sfx('clique'); }
      if (opts[menu.sel] && opts[menu.sel].id === 'dificuldade') {
        if (input.pressed.left) menuCycleDifficulty(-1);
        else if (input.pressed.right) menuCycleDifficulty(1);
      }
      for (var i = 0; i < menu.rects.length && i < opts.length; i++) {
        var r = menu.rects[i];
        var px = input.pointer.x, py = input.pointer.y;
        if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
          if (input.pointer.clicked) {
            menu.sel = i;
            if (opts[i].id === 'dificuldade') menuCycleDifficulty(px < r.x + r.w / 2 ? -1 : 1);
            else menuActivate(opts[i].id);
            return;
          }
          if (input.pointer.moved && menu.sel !== i) { menu.sel = i; sfx('clique'); }
        }
      }
      if (input.pressed.confirm || input.pressed.action || input.pressed.space) {
        menuActivate(opts[menu.sel].id);
      }
    },
    draw: function (G, ctx) {
      var a = art();
      var drewArt = false;
      if (a && typeof a.drawPanorama === 'function') {
        try { a.drawPanorama(ctx, uiTime); drewArt = true; } catch (e) { drewArt = false; }
      }
      if (!drewArt) {
        if (menuImg && menuImg.complete && menuImg.naturalWidth > 0) {
          var scale = Math.max(W / menuImg.naturalWidth, H / menuImg.naturalHeight) * 1.06;
          var dw = menuImg.naturalWidth * scale, dh = menuImg.naturalHeight * scale;
          var drift = Math.sin(uiTime * 0.05) * 22;
          ctx.drawImage(menuImg, (W - dw) / 2 + drift, (H - dh) / 2, dw, dh);
        } else {
          var g = ctx.createLinearGradient(0, 0, 0, H);
          g.addColorStop(0, '#0a1030'); g.addColorStop(0.6, '#1a1c4a'); g.addColorStop(1, '#0a0e24');
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
          drawStars(ctx, uiTime);
          ctx.fillStyle = '#f5efdb';
          ctx.beginPath(); ctx.arc(790, 96, 34, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#141a44';
          ctx.beginPath(); ctx.arc(776, 86, 30, 0, Math.PI * 2); ctx.fill();
        }
        var shade = ctx.createLinearGradient(0, H * 0.4, 0, H);
        shade.addColorStop(0, 'rgba(4,6,16,0)');
        shade.addColorStop(1, 'rgba(4,6,16,0.74)');
        ctx.fillStyle = shade; ctx.fillRect(0, H * 0.4, W, H * 0.6);
      }
      addLight(W / 2, 120, 340, '#ffd98a', 0.10 + 0.03 * Math.sin(uiTime * 1.4));

      // título letra a letra, com brilho dourado
      ctx.textBaseline = 'middle';
      var title = 'Legends of Eldoria';
      ctx.font = '64px ' + FONT_SERIF;
      var totalW = ctx.measureText(title).width;
      var tx = W / 2 - totalW / 2;
      ctx.textAlign = 'left';
      ctx.save();
      var tg = ctx.createLinearGradient(0, 66, 0, 140);
      tg.addColorStop(0, '#fff6da');
      tg.addColorStop(0.55, '#f3e2ae');
      tg.addColorStop(1, '#d9a84d');
      for (var pass = 0; pass < 2; pass++) {
        var lx = tx;
        for (var i = 0; i < title.length; i++) {
          var cw = ctx.measureText(title[i]).width;
          var p = clamp(menuAnim.title * 1.7 - i * 0.045, 0, 1);
          ctx.globalAlpha = p * (pass === 0 ? 0.75 : 1);
          ctx.fillStyle = pass === 0 ? 'rgba(2,3,12,0.9)' : tg;
          ctx.fillText(title[i], lx, 104 + (1 - EASES.outCubic(p)) * 30 + (pass === 0 ? 3 : 0));
          lx += cw;
        }
      }
      ctx.restore();
      // linha ornamental sob o título
      var lineP = clamp(menuAnim.sub, 0, 1);
      ctx.save();
      ctx.globalAlpha = lineP;
      ctx.strokeStyle = 'rgba(232,201,138,0.7)';
      ctx.lineWidth = 1.2;
      var lw = 210 * EASES.outExpo(lineP);
      ctx.beginPath();
      ctx.moveTo(W / 2 - lw, 140); ctx.lineTo(W / 2 - 12, 140);
      ctx.moveTo(W / 2 + 12, 140); ctx.lineTo(W / 2 + lw, 140);
      ctx.stroke();
      ctx.translate(W / 2, 140); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#e8c98a'; ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = clamp(menuAnim.sub, 0, 1);
      ctx.textAlign = 'center';
      ctx.font = 'italic 21px ' + FONT_SERIF;
      ctx.fillStyle = '#e8c98a';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 12;
      ctx.fillText('A Casa do Limiar  ·  A Chama da Serra', W / 2, 168 + (1 - menuAnim.sub) * 12);
      ctx.restore();

      var opts = menuOptions();
      menu.rects = [];
      var bw = 320, bh = 50, bx = (W - bw) / 2;
      var by = 212 + (4 - opts.length) * 30;
      for (var b = 0; b < opts.length; b++) {
        var y = by + b * 62;
        menu.rects.push({ x: bx, y: y, w: bw, h: bh });
        var sel = b === menu.sel && !menu.sub;
        var inP = clamp(menuAnim['btn' + b], 0, 1);
        var selT = menuSelT[b];
        ctx.save();
        ctx.globalAlpha = clamp(inP * 1.8, 0, 1);
        ctx.translate(W / 2 + (1 - EASES.outCubic(inP)) * -56, y + bh / 2);
        var bScale = (0.94 + 0.06 * inP) * (1 + selT * 0.045);
        ctx.scale(bScale, bScale);
        ctx.shadowColor = sel ? 'rgba(255,190,90,0.45)' : 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = sel ? 16 : 0;
        var bgrad = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
        if (sel) { bgrad.addColorStop(0, 'rgba(84,66,150,0.95)'); bgrad.addColorStop(1, 'rgba(48,38,104,0.95)'); }
        else { bgrad.addColorStop(0, 'rgba(20,24,60,0.72)'); bgrad.addColorStop(1, 'rgba(10,12,34,0.72)'); }
        ctx.fillStyle = bgrad;
        roundRect(ctx, -bw / 2, -bh / 2, bw, bh, 14); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = sel ? '#ffd98a' : 'rgba(232, 201, 138, 0.35)';
        ctx.lineWidth = sel ? 2 : 1.2;
        roundRect(ctx, -bw / 2, -bh / 2, bw, bh, 14); ctx.stroke();
        ctx.font = (sel ? 'bold ' : '') + '21px ' + FONT_UI;
        ctx.fillStyle = sel ? '#fff6da' : '#ddd6bd';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(opts[b].label, 0, 1);
        if (selT > 0.05) {
          ctx.globalAlpha = clamp(inP * 1.8, 0, 1) * selT;
          ctx.fillStyle = '#ffd98a';
          ctx.font = '18px ' + FONT_UI;
          ctx.fillText('✦', -bw / 2 + 26 + Math.sin(uiTime * 4) * 3, 1);
          ctx.fillText('✦', bw / 2 - 26 - Math.sin(uiTime * 4) * 3, 1);
        }
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = clamp(menuAnim.hint, 0, 1) * 0.9;
      ctx.font = '14px ' + FONT_UI;
      ctx.fillStyle = 'rgba(221, 214, 189, 0.9)';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var selOpt = opts[menu.sel];
      ctx.fillText(selOpt && selOpt.id === 'dificuldade' && !menu.sub
        ? '◀ ▶ muda a dificuldade · fica salva e vale no Novo Jogo e no Continuar'
        : '↑ ↓ e Enter · ou toque numa opção', W / 2, H - 24);
      ctx.restore();
      if (menu.sub) drawMenuSub(ctx);
    }
  };
  scenes.menu = menuScene;

  /* ================= pós-processamento ================= */
  var vignetteSprite = null;
  function makeVignette() {
    var c = document.createElement('canvas');
    c.width = 480; c.height = 270;
    var g = c.getContext('2d');
    /* centro livre maior e borda menos preta: o HUD de habilidades e o
       Elian perto das bordas não podem cair no breu da vinheta */
    var grad = g.createRadialGradient(240, 135, 152, 240, 135, 338);
    grad.addColorStop(0, 'rgba(2,3,12,0)');
    grad.addColorStop(0.62, 'rgba(2,3,12,0.15)');
    grad.addColorStop(1, 'rgba(2,3,12,0.76)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 480, 270);
    return c;
  }
  var grainTiles = [];
  function makeGrain() {
    grainTiles = [];
    for (var n = 0; n < 3; n++) {
      var c = document.createElement('canvas');
      c.width = 240; c.height = 135;
      var g = c.getContext('2d');
      var img = g.createImageData(240, 135);
      for (var i = 0; i < img.data.length; i += 4) {
        var v = (Math.random() * 255) | 0;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      grainTiles.push(c);
    }
  }
  function letterboxTarget() {
    if (letterbox.manual != null) return letterbox.manual;
    if (chapterCardState.active) return 58;
    if (dead) return 46;
    if (dialogueActive()) return 30;
    if (current && current.cinematic) return 44; // cutscene desenha as próprias barras
    return 0;
  }
  function drawPost(ctx) {
    // correção de cor (soft-light) + vinheta + grão
    if (gradeCur.alpha > 0.005) {
      ctx.save();
      if (qualityTier === 'alta') {
        try { ctx.globalCompositeOperation = 'soft-light'; } catch (e) { /* ok */ }
        ctx.globalAlpha = clamp(gradeCur.alpha * 1.7, 0, 0.6);
      } else {
        ctx.globalAlpha = clamp(gradeCur.alpha * 0.45, 0, 0.24);
      }
      ctx.fillStyle = 'rgb(' + (gradeCur.r | 0) + ',' + (gradeCur.g | 0) + ',' + (gradeCur.b | 0) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (!vignetteSprite && typeof document !== 'undefined') vignetteSprite = makeVignette();
    if (vignetteSprite) {
      ctx.save();
      var lowHp = state.showHp && state.hp > 0 && state.hp / (state.maxHp || 1) <= 0.3;
      ctx.globalAlpha = clamp(gradeCur.vignette +
        (lowHp ? 0.10 + 0.07 * Math.sin(uiTime * 5) : 0), 0, 0.8);
      ctx.drawImage(vignetteSprite, 0, 0, W, H);
      ctx.restore();
    }
    var grainA = gradeCur.grain * quality().grain * (REDUCED_MOTION ? 0 : 1);
    if (grainA > 0.004) {
      if (!grainTiles.length && typeof document !== 'undefined') makeGrain();
      if (grainTiles.length) {
        ctx.save();
        ctx.globalAlpha = grainA * 0.4;
        var tile = grainTiles[(uiTime * 24 | 0) % grainTiles.length];
        var ox = -((Math.random() * 24) | 0), oy = -((Math.random() * 14) | 0);
        ctx.drawImage(tile, ox, oy, W + 48, H + 28);
        ctx.restore();
      }
    }
    // letterbox cinematográfico
    if (letterbox.h > 0.5) {
      ctx.save();
      ctx.fillStyle = '#010208';
      ctx.fillRect(0, 0, W, letterbox.h);
      ctx.fillRect(0, H - letterbox.h, W, letterbox.h);
      ctx.fillStyle = 'rgba(232,201,138,0.35)';
      ctx.fillRect(0, letterbox.h - 1, W, 1);
      ctx.fillRect(0, H - letterbox.h, W, 1);
      ctx.restore();
    }
    // clarão (fx.flash)
    if (flashState.t < flashState.dur && flashState.peak > 0) {
      var fp = flashState.t / flashState.dur;
      ctx.save();
      ctx.globalAlpha = flashState.peak * (1 - fp) * (1 - fp);
      ctx.fillStyle = flashState.color;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // dano: vinheta vermelha pulsante nas bordas
    if (hurtFlash > 0) {
      var hg = ctx.createRadialGradient(W / 2, H / 2, 190, W / 2, H / 2, 640);
      hg.addColorStop(0, 'rgba(200,30,30,0)');
      hg.addColorStop(1, 'rgba(200,30,30,' + (0.5 * Math.min(1, hurtFlash / 0.45)) + ')');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ================= API pública ================= */
  var Game = {
    W: W, H: H,
    state: state,
    player: player,
    camera: camera,
    input: input,
    fx: fx,
    playerLocked: false,
    hidePlayer: false,
    canvas: null,
    ctx: null,
    time: 0,
    register: register,
    goto: goto,
    say: say,
    dialogue: dialogue,
    setObjective: setObjective,
    setObjectiveTarget: setObjectiveTarget,
    setChapter: setChapter,
    flag: flag,
    has: has,
    toast: toast,
    fade: fade,
    fadeTo: fadeTo,
    save: save,
    load: load,
    hasSave: hasSave,
    clearSave: clearSave,
    newGame: newGame,
    continueGame: continueGame,
    checkpoint: checkpoint,
    damage: damage,
    heal: heal,
    difficultyInfo: difficultyInfo,
    setDifficulty: setDifficulty,
    cycleDifficulty: cycleDifficulty,
    die: die,
    retry: retry,
    shake: shake,
    chapterCard: chapterCard,
    drawPlayer: drawPlayer,
    worldToScreen: worldToScreen,
    screenToWorld: screenToWorld,
    labelPos: labelPos,
    drawWorldLabel: drawWorldLabel,
    debugCamera: debugCamera,
    sfx: sfx,
    music: playMusic,
    startAudio: startAudio,
    openSkills: function () { return openSkills(false); }
  };
  Object.defineProperty(Game, 'audio', { get: audio });
  Object.defineProperty(Game, 'skills', { get: skillsApi });
  Object.defineProperty(Game, 'art', { get: art });
  Object.defineProperty(Game, 'dialogueActive', { get: dialogueActive });
  Object.defineProperty(Game, 'scene', { get: function () { return currentId; } });
  Object.defineProperty(Game, 'dead', { get: function () { return dead; } });
  Object.defineProperty(Game, 'difficulty', { get: function () { return state.difficulty; } });
  window.Game = Game;

  /* ================= loop ================= */
  var canvas = null, ctx = null, lastTs = 0, running = false;
  var dprEff = 1;

  /* DPR quantizado em passos de 0,25: resize/zoom/orientação que não muda
     o passo não toca no backing store (redimensionar canvas.width limpa e
     pode piscar). A transformação lógica 960×540 nunca muda com resize —
     só a nitidez — então não há salto de câmera. */
  function applyDpr() {
    if (!canvas) return false;
    var deviceDpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    var target = clamp(Math.min(deviceDpr, quality().dpr), 1, 2);
    target = Math.round(target * 4) / 4;
    var bw = Math.round(W * target), bh = Math.round(H * target);
    dprEff = target;
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
      return true;
    }
    return false;
  }
  var dprRafPending = false;
  function scheduleDpr() {
    if (dprRafPending || typeof requestAnimationFrame === 'undefined') {
      applyDpr();
      return;
    }
    dprRafPending = true;
    requestAnimationFrame(function () {
      dprRafPending = false;
      applyDpr();
    });
  }
  /* Troca de tier muda DPR/partículas: nunca em movimento nem em diálogo
     (salto de nitidez no meio da ação). Fica pendente até acalmar/goto. */
  function calmForQuality() {
    return currentId === 'menu' ||
      (!dialogueActive() && !player.moving && Math.abs(player.vx) < 20 &&
       !chapterCardState.active && transition.phase === 'idle' && !dead);
  }
  function applyTier(tier) {
    qualityTier = tier;
    pendingTier = null;
    qualityCooldown = 4;
    applyDpr();
  }
  function requestTier(tier) {
    if (!QUALITY[tier] || tier === qualityTier) { pendingTier = null; return; }
    if (calmForQuality()) applyTier(tier);
    else pendingTier = tier;
  }
  function updateQuality(realDt) {
    /* dt gigante (aba oculta, hitch) não entra na média: não derruba o
       tier por um soluço isolado. EMA por tempo, não por frame. */
    if (realDt > 0 && realDt <= 0.1) {
      var fps = Math.min(240, 1 / realDt);
      fpsEma = lerp(fpsEma, fps, 1 - Math.exp(-realDt / 0.5));
    }
    if (pendingTier && calmForQuality()) applyTier(pendingTier);
    if (qualityMode !== 'auto') return;
    qualityCooldown -= realDt;
    if (fpsEma < 45) { lowFpsT += realDt; highFpsT = 0; }
    else if (fpsEma > 57) { highFpsT += realDt; lowFpsT = 0; }
    else { lowFpsT = 0; highFpsT = 0; }
    if (qualityCooldown > 0 || pendingTier) return;
    if (lowFpsT > 2 && qualityTier !== 'baixa') {
      lowFpsT = 0;
      requestTier(qualityTier === 'alta' ? 'media' : 'baixa');
    } else if (highFpsT > 7 && qualityTier !== 'alta') {
      highFpsT = 0;
      requestTier(qualityTier === 'baixa' ? 'media' : 'alta');
    }
  }
  function worldTimeScale(realDt) {
    if (hitStopT > 0) {
      hitStopT -= realDt * 1000;
      return 0;
    }
    if (slowmoState.dur > 0) {
      slowmoState.t += realDt;
      var p = slowmoState.t / slowmoState.dur;
      if (p >= 1) { slowmoState.dur = 0; return 1; }
      // entra rápido, sai suave nos últimos 35%
      if (p > 0.65) return lerp(slowmoState.factor, 1, EASES.inOut((p - 0.65) / 0.35));
      return slowmoState.factor;
    }
    return 1;
  }

  function update(dt, realDt) {
    // --- relógio de UI (tempo real: transições/diálogo/HUD não travam) ---
    uiTime += realDt;
    updateTransition(realDt);
    if (arrival.t < 1) arrival.t = Math.min(1, arrival.t + realDt / arrival.dur);
    if (objectiveBannerT > 0) objectiveBannerT = Math.max(0, objectiveBannerT - realDt);
    if (hurtFlash > 0) hurtFlash = Math.max(0, hurtFlash - realDt);
    if (flashState.t < flashState.dur) flashState.t += realDt;
    shakeTime += realDt;
    if (trauma > 0) {
      trauma = Math.max(0, trauma - realDt * (traumaRate || 1 / shakeDur));
      if (trauma === 0) traumaRate = 0;
    }
    updateZoomLease(realDt); // retorno do zoom mesmo com cena/diálogo travados
    letterbox.h = lerp(letterbox.h, letterboxTarget(),
      1 - Math.pow(0.001, realDt));
    if (Math.abs(letterbox.h - letterboxTarget()) < 0.4) letterbox.h = letterboxTarget();
    updateGrade(realDt);
    updateHpHud(realDt);
    for (var i = toasts.length - 1; i >= 0; i--) {
      toasts[i].t += realDt;
      if (toasts[i].t > 3) toasts.splice(i, 1);
    }
    if (input.pressed.mute) toggleMute();
    updateChapterCard(realDt);

    // progressão: pontos de memória dos marcos + botões conforme aprendizado
    var skApi = skillsApi();
    if (skApi) {
      try {
        skApi.tick(state, { toast: toast, save: save,
          active: currentId !== 'menu' && !dead && !skillsOpen });
      } catch (e) { /* progressão nunca trava o jogo */ }
    }
    syncPowerUi();
    if (powerHintT > 0) powerHintT -= realDt;

    // árvore de habilidades (H / 🌟) — pausa o mundo, como o diário
    if (input.pressed.skills && !skillsOpen && !diaryOpen &&
        currentId !== 'menu' && !dead) {
      openSkills(false);
    }
    if (skillsOpen) {
      var skResult = null;
      if (skApi) { try { skResult = skApi.uiUpdate(Game, input, realDt); } catch (e) { skResult = 'close'; } }
      if (skResult === 'close' || !skApi) closeSkills();
      return;
    }

    // diário (Q / Tab / 📖) — fora do menu e da tela de morte
    if (input.pressed.diary && currentId !== 'menu' && !dead) {
      diaryOpen = !diaryOpen;
      if (diaryOpen) openPanel();
      delete input.pressed.diary;
      delete input.pressed.journal;
      sfx('clique');
    }
    if (diaryOpen) {
      var diaryBtnHit = input.pointer.clicked && diarySkillsRect &&
        input.pointer.x >= diarySkillsRect.x &&
        input.pointer.x <= diarySkillsRect.x + diarySkillsRect.w &&
        input.pointer.y >= diarySkillsRect.y &&
        input.pointer.y <= diarySkillsRect.y + diarySkillsRect.h;
      if (input.pressed.skills || diaryBtnHit) {
        openSkills(true);
        return;
      }
      if (input.pressed.cancel || input.pressed.action || input.pressed.confirm ||
          input.pointer.clicked) diaryOpen = false;
      return;
    }
    if (input.pressed.pause && !input.pressed.cancel && currentId !== 'menu' && !dead) {
      paused = !paused;
      if (paused) openPanel();
      sfx('clique');
    }
    if (paused) {
      if (input.pressed.cancel) paused = false;
      return;
    }
    if (dead) {
      deathT += realDt;
      updateParticles(dt); // brasas da queda continuam em câmera lenta
      if (deathT > 1.1 && transition.phase === 'idle' &&
          (input.pressed.confirm || input.pressed.action || input.pressed.space ||
           input.pointer.clicked)) retry();
      return;
    }

    // tentar conjurar antes de aprender: explicação diegética (com trava
    // de repetição), nunca um botão morto sem resposta
    if (powerHintT <= 0 && !dialogueActive() &&
        currentId !== 'menu' && currentId !== 'cutscene') {
      if (input.pressed.attack && !state.flags.fagulha_aprendida) {
        toast('Elian ainda não sabe acender a própria luz — isso se aprende, com o vô Tomás.');
        sfx('clique');
        powerHintT = 7;
      } else if (input.pressed.special && !state.flags.clarao_aprendido) {
        toast(state.flags.fagulha_aprendida
          ? 'O Clarão ainda não foi aprendido — Tomás ensina na serra.'
          : 'Nenhum feitiço ainda — Elian começa sem poderes, como todo guardião.');
        sfx('clique');
        powerHintT = 7;
      }
    }

    // --- mundo (tempo escalado: hitStop/slowmo) ---
    time += dt;
    Game.time = time;
    updateDialogue(realDt);
    updatePlayer(dt);
    updateCamera(dt); // lookahead c/ deadzone/hold (ver seção câmera)
    updateAmbient(dt);
    updateParticles(dt);
    if (current && typeof current.update === 'function') {
      try { current.update(Game, dt); }
      catch (e) { console.error('[Eldoria] update ' + currentId + ':', e); }
    }
    if (!dead && state.showHp && state.hp <= 0) die();
  }

  function draw() {
    if (!ctx) return;
    ctx.setTransform(dprEff, 0, 0, dprEff, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    /* preenchimento das bordas sob lookahead/shake: tom escuro da grade
       da cena (a pintura cobre com a camada de trás ampliada; fundos
       procedurais encostam neste tom sem faixa clara) */
    ctx.fillStyle = 'rgb(' + ((gradeCur.r * 0.16) | 0) + ',' +
      ((gradeCur.g * 0.16) | 0) + ',' + ((gradeCur.b * 0.20) | 0) + ')';
    ctx.fillRect(0, 0, W, H);

    /* camada do mundo: transformação ÚNICA (ver cabeçalho), sem overscan.
       tela = foco + lookahead + shake + zoom*R(rot)*(mundo - camera - foco) */
    var cam = computeCamState();
    ctx.save();
    ctx.translate(cam.focusX + cam.offX + cam.shakeX,
                  cam.focusY + cam.offY + cam.shakeY);
    if (cam.rot) ctx.rotate(cam.rot);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.focusX - cam.legacyX, -cam.focusY - cam.legacyY);
    if (current && typeof current.draw === 'function') {
      try { current.draw(Game, ctx, W, H); }
      catch (e) { console.error('[Eldoria] draw ' + currentId + ':', e); }
    }
    if (current && !current.noPlayer && !current.manualPlayer && !current.drawsPlayer &&
        current.autoDrawPlayer !== false && !current.hidePlayer && !Game.hidePlayer &&
        current.mode !== 'card') {
      drawGhosts(ctx);
      drawPlayer(ctx, {
        lantern: current.lantern != null ? current.lantern
          : !!(state.flags.lanterna_recebida || state.flags.lanterna)
      });
    } else if (current && current.manualPlayer) {
      drawGhosts(ctx);
    }
    drawParticles(ctx);
    drawLights(ctx);
    ctx.restore();
    frameLights.length = 0;

    // pós + UI em espaço de tela (transform limpo, mesmo se a cena vazou)
    ctx.setTransform(dprEff, 0, 0, dprEff, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawPost(ctx);
    drawObjective(ctx);
    drawObjectiveMarker(ctx);
    drawHp(ctx);
    drawDialogue(ctx);
    drawToasts(ctx);
    if (diaryOpen) drawDiary(ctx);
    if (paused) drawPaused(ctx);
    if (skillsOpen) {
      var skDraw = skillsApi();
      if (skDraw) { try { skDraw.uiDraw(ctx, Game, uiTime); } catch (e) { /* ok */ } }
    }
    if (dead) drawDeath(ctx);
    drawChapterCard(ctx);
    drawTransition(ctx);
  }

  function frame(ts) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var realDt = clamp((ts - lastTs) / 1000, 0, 0.25); // UI: tempo real
    lastTs = ts;
    try {
      updateQuality(realDt);
      updateTweens(realDt);
      var scale = worldTimeScale(realDt);
      update(Math.min(realDt, 0.05) * scale, realDt); // mundo: dt estável
      draw();
    } catch (e) {
      console.error('[Eldoria] frame:', e);
    }
    clearPressed();
  }

  /* ================= som (mudo) ================= */
  function toggleMute() {
    var a = audio();
    startAudio();
    if (a && typeof a.toggleMute === 'function') {
      try { a.toggleMute(); } catch (e) { /* ok */ }
      toast(a.muted ? '🔇 Som desligado' : '🔊 Som ligado');
    } else {
      toast('🔇 Sem áudio por aqui ainda');
    }
    syncMuteButton();
  }
  function syncMuteButton() {
    var btn = typeof document !== 'undefined' && document.getElementById('btn-mute');
    var a = audio();
    if (btn) btn.textContent = (a && a.muted) ? '🔇' : '🔊';
  }

  /* ================= DOM ================= */
  function pointerPos(ev) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (W / rect.width),
      y: (ev.clientY - rect.top) * (H / rect.height)
    };
  }
  function wireDom() {
    canvas = document.getElementById('game');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    Game.canvas = canvas;
    Game.ctx = ctx;
    // celular fraco começa em 'media' e sobe se aguentar (auto)
    try {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches &&
          (window.devicePixelRatio || 1) > 2) qualityTier = 'media';
    } catch (e) { /* ok */ }
    applyDpr();
    /* resize/orientação/fullscreen/visualViewport: só reagenda a checagem
       de DPR (quantizada, via rAF). A transformação lógica não muda, o
       ponteiro usa getBoundingClientRect a cada evento — sem salto. */
    window.addEventListener('resize', scheduleDpr);
    window.addEventListener('orientationchange', function () {
      scheduleDpr();
      setTimeout(scheduleDpr, 150);
      setTimeout(scheduleDpr, 400);
    });
    document.addEventListener('fullscreenchange', scheduleDpr);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) scheduleDpr();
    });
    if (window.visualViewport &&
        typeof window.visualViewport.addEventListener === 'function') {
      window.visualViewport.addEventListener('resize', scheduleDpr);
    }
    /* troca de monitor/zoom do navegador muda o DPR sem resize: vigia */
    (function watchDpr() {
      try {
        var mq = window.matchMedia('(resolution: ' +
          (window.devicePixelRatio || 1) + 'dppx)');
        var onChange = function () { scheduleDpr(); watchDpr(); };
        if (mq.addEventListener) mq.addEventListener('change', onChange, { once: true });
        else if (mq.addListener) mq.addListener(onChange);
      } catch (e) { /* sem vigia, resize cobre o comum */ }
    })();

    window.addEventListener('keydown', function (ev) {
      var names = KEYMAP[ev.code];
      if (!names) return;
      if (ev.code === 'Space' || ev.code === 'Tab' ||
          ev.code.indexOf('Arrow') === 0) ev.preventDefault();
      startAudio();
      if (!heldCodes[ev.code]) {
        heldCodes[ev.code] = true;
        if (!ev.repeat) pressNames(names);
        recomputeInput();
      }
    });
    window.addEventListener('keyup', function (ev) {
      if (!KEYMAP[ev.code]) return;
      delete heldCodes[ev.code];
      recomputeInput();
    });
    window.addEventListener('blur', function () {
      heldCodes = {}; heldTouch = {}; recomputeInput();
      input.pointer.down = false;
    });

    canvas.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      startAudio();
      var p = pointerPos(ev);
      input.pointer.x = p.x; input.pointer.y = p.y;
      input.pointer.down = true;
      input.pointer.clicked = true;
      input.pressed.click = true;
    });
    canvas.addEventListener('pointermove', function (ev) {
      var p = pointerPos(ev);
      input.pointer.x = p.x; input.pointer.y = p.y;
      input.pointer.moved = true;
    });
    window.addEventListener('pointerup', function () { input.pointer.down = false; });
    canvas.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      input.wheel += ev.deltaY;
    }, { passive: false });
    canvas.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

    var touchBtns = document.querySelectorAll('#touch [data-btn]');
    Array.prototype.forEach.call(touchBtns, function (btn) {
      var name = btn.getAttribute('data-btn');
      function down(ev) {
        ev.preventDefault();
        document.body.classList.add('touch');
        startAudio();
        if (!heldTouch[name]) {
          heldTouch[name] = true;
          pressNames(name === 'action' ? ['action', 'interact']
            : name === 'attack' ? ['attack', 'fagulha']
            : name === 'special' ? ['special', 'clarao'] : [name]);
          recomputeInput();
        }
        btn.classList.add('on');
      }
      function up(ev) {
        ev.preventDefault();
        heldTouch[name] = false;
        recomputeInput();
        btn.classList.remove('on');
      }
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    });
    window.addEventListener('touchstart', function () {
      document.body.classList.add('touch');
    }, { passive: true, once: true });

    var skillsBtn = document.getElementById('btn-skills');
    if (skillsBtn) skillsBtn.addEventListener('click', function () {
      startAudio();
      if (skillsOpen) closeSkills();
      else openSkills(false);
    });
    var diaryBtn = document.getElementById('btn-diary');
    if (diaryBtn) diaryBtn.addEventListener('click', function () {
      startAudio();
      if (currentId !== 'menu' && !dead) {
        diaryOpen = !diaryOpen;
        if (diaryOpen) openPanel();
        sfx('clique');
      }
    });
    var muteBtn = document.getElementById('btn-mute');
    if (muteBtn) muteBtn.addEventListener('click', toggleMute);
    var fullBtn = document.getElementById('btn-full');
    if (fullBtn) fullBtn.addEventListener('click', function () {
      var stage = document.getElementById('stage');
      try {
        if (document.fullscreenElement) document.exitFullscreen();
        else if (stage && stage.requestFullscreen) stage.requestFullscreen();
      } catch (e) { /* tela cheia é opcional */ }
    });
    syncMuteButton();
  }

  function boot() {
    wireDom();
    goto('menu', { noSave: true });
    if (!running) {
      running = true;
      requestAnimationFrame(frame);
    }
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }
})();
