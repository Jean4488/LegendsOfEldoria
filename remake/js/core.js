/* Legends of Eldoria — Remake · Frente A (core)
 *
 * Define window.Game (ver remake/SPEC.md):
 *   state, save/load/newGame/continueGame, goto/register, say,
 *   setObjective, flag/has, toast, fade, checkpoint, input, audio, art,
 *   player (física de plataforma), die/damage/heal, drawPlayer.
 *
 * Convenções:
 * - Canvas lógico 960x540; coordenadas de desenho sempre nesse espaço.
 * - player.x = centro, player.y = pés (mesma âncora de Art.drawBoy).
 * - Cena: { enter(G,opts), exit(G), update(G,dt), draw(G,ctx,w,h),
 *           groundY, platforms:[{x,y,w}], spawn:{x,y,dir}, noPlayer,
 *           music:'vila', bounds:{minX,maxX}, hideObjective, manualPlayer }
 *   O core desenha o player depois da cena (com câmera e lanterna se a
 *   flag lanterna_recebida estiver ligada). Cena que desenha o próprio
 *   menino usa manualPlayer:true (ou drawsPlayer/autoDrawPlayer:false).
 *   scene.busy / scene.mode (cartela, puzzle) travam o player; em
 *   mode:'card' o menino some atrás da cartela.
 * - input.pressed.X é "apertou neste frame"; input.X é "segurando".
 *   Nomes: left right up down jump action interact confirm cancel attack
 *   fagulha attack2 special clarao diary journal pause mute run click.
 * - input.pointer = {x,y,down,clicked} em coordenadas lógicas.
 * - G.camera = {x,y} (zerada a cada goto; a cena pode mover p/ rolagem).
 * - G.dialogueActive / G.playerLocked travam o player.
 * Tudo com guarda: sem audio.js/art.js/story*.js o jogo abre no menu e
 * cenas ausentes viram uma tela amigável, sem exceção.
 */
(function () {
  'use strict';

  var W = 960, H = 540;
  var SAVE_KEY = 'eldoria_remake_v1';
  var DEFAULT_GROUND = 468; // Art.GROUND, se a arte estiver presente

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
    spawn: null,       // {x,y} do checkpoint, se houver
    completed: false
  };

  var scenes = {};
  var current = null;          // definição da cena atual
  var currentId = null;
  var missingId = null;        // id pedido que ainda não foi registrado
  var time = 0;
  var dead = false;
  var diaryOpen = false;
  var paused = false;
  var hurtFlash = 0;
  var shakeT = 0, shakeAmp = 0;
  var objectiveBannerT = 0;
  var memorySave = null;       // reserva se localStorage falhar

  /* ================= áudio / arte (com guarda) ================= */
  function audio() {
    return (typeof window !== 'undefined' && window.GameAudio) || null;
  }
  function art() {
    return (typeof window !== 'undefined' && window.Art) || null;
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
    if (!audioStarted) { moodPlaying = false; return; } // toca no primeiro gesto
    try { a.music(mood); moodPlaying = true; } catch (e) { moodPlaying = false; }
  }

  /* ================= input ================= */
  var input = {
    left: false, right: false, up: false, down: false,
    jump: false, action: false, interact: false, confirm: false, cancel: false,
    attack: false, fagulha: false, attack2: false,
    special: false, clarao: false,
    diary: false, journal: false, pause: false, mute: false, run: false,
    pressed: {},
    pointer: { x: W / 2, y: H / 2, down: false, clicked: false },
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
    Tab: ['diary', 'journal'],
    KeyM: ['mute'],
    Escape: ['pause', 'cancel'],
    ShiftLeft: ['run'], ShiftRight: ['run']
  };
  var heldCodes = {};   // code -> true (teclado)
  var heldTouch = {};   // nome -> true (botões de toque)

  function recomputeInput() {
    var names = ['left', 'right', 'up', 'down', 'jump', 'action', 'interact',
      'confirm', 'cancel', 'attack', 'fagulha', 'attack2', 'special', 'clarao',
      'diary', 'journal', 'pause', 'mute', 'run'];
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
    input.wheel = 0;
  }

  /* ================= player ================= */
  var player = {
    x: 480, y: DEFAULT_GROUND, vx: 0, vy: 0,
    dir: 1, onGround: true,
    w: 36, h: 68,
    frame: 0, anim: 'idle', animTime: 0, moving: false,
    coyote: 0, jumpBuffer: 0, invuln: 0, dead: false
  };
  Object.defineProperty(player, 'hp', {
    get: function () { return state.hp; },
    set: function (v) { state.hp = v; }
  });
  Object.defineProperty(player, 'maxHp', {
    get: function () { return state.maxHp; },
    set: function (v) { state.maxHp = v; }
  });

  var camera = { x: 0, y: 0 };

  /* ================= save / load ================= */
  function save() {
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
  }
  function newGame() {
    state.flags = {};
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

  /* ================= flags / objetivo ================= */
  function flag(name, value) {
    if (value === undefined) return state.flags[name];
    state.flags[name] = value;
    return value;
  }
  function has(name) { return !!state.flags[name]; }
  function setObjective(text) {
    state.objective = text || '';
    if (state.objective) objectiveBannerT = 3.2;
  }
  function setChapter(c) { state.chapter = c; }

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

  /* ================= toast / fade ================= */
  var toasts = []; // {text, t}
  function toast(text) {
    if (!text) return;
    toasts.push({ text: String(text), t: 0 });
    if (toasts.length > 3) toasts.shift();
  }

  var fadeState = { phase: 'idle', t: 0, dur: 0.35, cb: null, queue: [] };
  function fade(cb, dur) {
    if (fadeState.phase !== 'idle') { fadeState.queue.push({ cb: cb, dur: dur }); return; }
    fadeState.phase = 'out';
    fadeState.t = 0;
    fadeState.dur = dur || 0.35;
    fadeState.cb = cb || null;
  }
  function fadeTo(sceneId, opts) {
    fade(function () { goto(sceneId, opts); });
  }
  function updateFade(dt) {
    if (fadeState.phase === 'idle') return;
    fadeState.t += dt;
    if (fadeState.t < fadeState.dur) return;
    if (fadeState.phase === 'out') {
      var cb = fadeState.cb;
      fadeState.cb = null;
      fadeState.phase = 'in';
      fadeState.t = 0;
      if (cb) { try { cb(); } catch (e) { console.error('[Eldoria] fade:', e); } }
    } else {
      fadeState.phase = 'idle';
      fadeState.t = 0;
      var next = fadeState.queue.shift();
      if (next) fade(next.cb, next.dur);
    }
  }
  function fadeAlpha() {
    if (fadeState.phase === 'out') return Math.min(1, fadeState.t / fadeState.dur);
    if (fadeState.phase === 'in') return Math.max(0, 1 - fadeState.t / fadeState.dur);
    return 0;
  }

  /* ================= diálogo ================= */
  var dialogue = {
    queue: [],        // falas esperando: {who, text}
    current: null,    // fala na tela
    chars: 0,         // caracteres revelados (máquina de escrever)
    onDone: null
  };
  function normalizeLines(lines) {
    if (!lines) return [];
    if (typeof lines === 'string') lines = [lines];
    return lines.map(function (l) {
      if (typeof l === 'string') return { who: '', text: l };
      return { who: l.who || l.name || '', text: String(l.text == null ? '' : l.text) };
    }).filter(function (l) { return l.text.length > 0; });
  }
  function say(lines, onDone) {
    var norm = normalizeLines(lines);
    if (!norm.length) { if (onDone) onDone(); return; }
    if (dialogue.current || dialogue.queue.length) {
      // já há conversa: enfileira e encadeia o callback
      dialogue.queue = dialogue.queue.concat(norm);
      var prev = dialogue.onDone;
      dialogue.onDone = function () { if (prev) prev(); if (onDone) onDone(); };
      return;
    }
    dialogue.queue = norm;
    dialogue.onDone = onDone || null;
    nextLine();
  }
  function nextLine() {
    dialogue.current = dialogue.queue.shift() || null;
    dialogue.chars = 0;
    if (!dialogue.current) {
      var cb = dialogue.onDone;
      dialogue.onDone = null;
      if (cb) { try { cb(); } catch (e) { console.error('[Eldoria] say onDone:', e); } }
    }
  }
  function dialogueActive() { return !!dialogue.current; }
  function advanceDialogue() {
    if (!dialogue.current) return;
    var full = dialogue.current.text.length;
    if (dialogue.chars < full) { dialogue.chars = full; return; } // completa a fala
    sfx('dialogo');
    nextLine();
  }
  function updateDialogue(dt) {
    if (!dialogue.current) return;
    // conversando, ninguém ataca: a cena não vê esses apertos
    delete input.pressed.attack;
    delete input.pressed.fagulha;
    delete input.pressed.attack2;
    delete input.pressed.special;
    delete input.pressed.clarao;
    var full = dialogue.current.text.length;
    if (dialogue.chars < full) dialogue.chars = Math.min(full, dialogue.chars + dt * 48);
    if (input.pressed.action || input.pressed.confirm || input.pointer.clicked) {
      // consome o avanço: a cena não vê esse mesmo aperto/clique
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
    'Dona Marta': '#f0a6c0', 'Lúcia': '#cdbcf5', 'Lucia': '#cdbcf5',
    'Piu': '#8fd4f2', 'O Chamador': '#b48cf2', 'Voz': '#b48cf2',
    'Narrador': '#b9b4a0'
  };
  function drawDialogue(ctx) {
    if (!dialogue.current) return;
    var who = dialogue.current.who;
    var shown = dialogue.current.text.slice(0, Math.floor(dialogue.chars));
    ctx.font = '21px ' + FONT_SERIF;
    var lines = wrapText(ctx, shown, 716);
    var boxW = 800, boxX = (W - boxW) / 2;
    var boxH = Math.max(96, 44 + lines.length * 28);
    var boxY = H - boxH - 18;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 12, 34, 0.88)';
    roundRect(ctx, boxX, boxY, boxW, boxH, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(232, 201, 138, 0.65)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, boxX, boxY, boxW, boxH, 16); ctx.stroke();
    if (who) {
      ctx.font = 'bold 17px ' + FONT_UI;
      var nameW = ctx.measureText(who).width + 28;
      ctx.fillStyle = 'rgba(38, 32, 78, 0.95)';
      roundRect(ctx, boxX + 22, boxY - 15, nameW, 30, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(232, 201, 138, 0.65)';
      roundRect(ctx, boxX + 22, boxY - 15, nameW, 30, 9); ctx.stroke();
      ctx.fillStyle = SPEAKER_COLORS[who] || '#f3e9c8';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(who, boxX + 36, boxY);
    }
    ctx.font = '21px ' + FONT_SERIF;
    ctx.fillStyle = '#f5efdb';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    for (var i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], boxX + 34, boxY + 26 + i * 28);
    }
    var done = dialogue.chars >= dialogue.current.text.length;
    if (done && Math.floor(time * 2.4) % 2 === 0) {
      ctx.font = '15px ' + FONT_UI;
      ctx.fillStyle = '#e8c98a';
      ctx.textAlign = 'right';
      ctx.fillText('E ▸', boxX + boxW - 24, boxY + boxH - 28);
    }
    ctx.restore();
  }

  /* ================= cenas ================= */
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
    if (!opts.keepDialogue) {
      dialogue.queue.length = 0; dialogue.current = null; dialogue.onDone = null;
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
    playMusic(opts.music || current.music);
    if (!opts.noSave && sceneId !== 'menu') save();
    else if (!opts.noSave && state.completed) save(); // fim de jogo: sem "Continuar"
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
        drawStars(ctx, time);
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

  /* ================= física do player ================= */
  var GRAVITY = 1650, MOVE_SPEED = 262, JUMP_VEL = 640;
  function groundOf(scene) {
    if (scene && typeof scene.groundY === 'number') return scene.groundY;
    var a = art();
    return (a && typeof a.GROUND === 'number') ? a.GROUND : DEFAULT_GROUND;
  }
  function updatePlayer(dt) {
    if (!current || current.noPlayer) return;
    var locked = dialogueActive() || Game.playerLocked || dead ||
      current.busy || current.mode || current.lockPlayer;
    var speed = MOVE_SPEED * (input.run ? 1.45 : 1);
    var targetVx = 0;
    if (!locked) {
      if (input.left) targetVx -= speed;
      if (input.right) targetVx += speed;
    }
    // aceleração suave no chão, um pouco menos de controle no ar
    var accel = player.onGround ? 2600 : 1700;
    if (player.vx < targetVx) player.vx = Math.min(targetVx, player.vx + accel * dt);
    else if (player.vx > targetVx) player.vx = Math.max(targetVx, player.vx - accel * dt);
    if (targetVx !== 0) player.dir = targetVx > 0 ? 1 : -1;
    player.moving = Math.abs(player.vx) > 12;

    if (!locked && input.pressed.jump) player.jumpBuffer = 0.12;
    else player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
    player.coyote = player.onGround ? 0.1 : Math.max(0, player.coyote - dt);
    if (!locked && player.jumpBuffer > 0 && player.coyote > 0) {
      player.vy = -JUMP_VEL;
      player.onGround = false;
      player.coyote = 0;
      player.jumpBuffer = 0;
      sfx('pulo');
    }
    if (!input.jump && player.vy < -240) player.vy = -240; // pulo mais curto ao soltar

    var prevY = player.y;
    player.vy = Math.min(980, player.vy + GRAVITY * dt);
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // chão da cena + plataformas (só por cima: dá para pular através)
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
    if (landed) { player.vy = 0; player.onGround = true; }
    else if (player.y < floor - 1 || player.vy < 0) player.onGround = false;
    if (player.onGround && player.vy > 0) player.vy = 0;

    if (current.bounds) {
      if (typeof current.bounds.minX === 'number') player.x = Math.max(current.bounds.minX, player.x);
      if (typeof current.bounds.maxX === 'number') player.x = Math.min(current.bounds.maxX, player.x);
    }

    if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);

    // animação por frame (atlas do menino: 6 colunas)
    player.animTime += dt;
    if (!player.onGround) {
      player.anim = player.vy < 0 ? 'jump' : 'fall';
      player.frame = player.vy < 0 ? 2 : 4;
    } else if (player.moving) {
      player.anim = input.run ? 'run' : 'walk';
      player.frame = Math.floor(player.animTime * (input.run ? 13 : 10)) % 6;
    } else {
      player.anim = 'idle';
      player.frame = Math.floor(player.animTime * 1.6) % 2;
    }
  }

  function drawPlayer(ctx, opts) {
    opts = opts || {};
    var x = (typeof opts.x === 'number' ? opts.x : player.x) - camera.x;
    var y = (typeof opts.y === 'number' ? opts.y : player.y) - camera.y;
    ctx.save();
    if (player.invuln > 0 && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.35;
    var a = art();
    var drawn = false;
    if (a && typeof a.drawBoy === 'function') {
      try {
        a.drawBoy(ctx, x, y, player.dir, player.frame, {
          anim: player.anim, moving: player.moving, onGround: player.onGround,
          vx: player.vx, vy: player.vy, t: time,
          lantern: !!opts.lantern, scale: opts.scale
        });
        drawn = true;
      } catch (e) { drawn = false; }
    }
    if (!drawn) {
      // menino de reserva, caso a arte não tenha chegado
      ctx.translate(x, y);
      ctx.scale(player.dir, 1);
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
  }

  /* ================= dano / morte ================= */
  function damage(n, opts) {
    opts = opts || {};
    if (dead) return false;
    if (player.invuln > 0 && !opts.force) return false;
    state.hp -= (typeof n === 'number' ? n : 1);
    player.invuln = opts.invuln == null ? 0.9 : opts.invuln;
    hurtFlash = 0.45;
    shake(0.25, 5);
    sfx('dano');
    if (state.hp <= 0) { state.hp = 0; die(); }
    return true;
  }
  function heal(n) {
    state.hp = Math.min(state.maxHp, state.hp + (typeof n === 'number' ? n : 1));
    return state.hp;
  }
  function die() {
    if (dead) return;
    dead = true;
    player.dead = true;
    dialogue.queue.length = 0; dialogue.current = null; dialogue.onDone = null;
    sfx('dano');
  }
  function retry() {
    dead = false;
    player.dead = false;
    player.invuln = 1;
    state.hp = state.maxHp;
    var target = state.checkpoint || (currentId && currentId !== 'menu' ? currentId : 'cutscene');
    goto(target);
    if (state.spawn && state.checkpoint === target) {
      player.x = state.spawn.x;
      player.y = state.spawn.y;
    }
  }
  function shake(dur, amp) { shakeT = Math.max(shakeT, dur || 0.3); shakeAmp = amp || 6; }

  /* ================= HUD / objetivo / toast ================= */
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
    ctx.globalAlpha = prominent ? 1 : 0.82;
    ctx.fillStyle = 'rgba(10, 12, 34, 0.72)';
    roundRect(ctx, (W - tw) / 2, 12, tw, 32, 16); ctx.fill();
    if (prominent) {
      ctx.strokeStyle = 'rgba(232, 201, 138, ' + (0.35 + 0.4 * Math.abs(Math.sin(time * 3))) + ')';
      roundRect(ctx, (W - tw) / 2, 12, tw, 32, 16); ctx.stroke();
    }
    ctx.fillStyle = '#f3e9c8';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // corta com reticências se o objetivo for comprido demais p/ a faixa
    var shown = text;
    while (ctx.measureText(shown).width > tw - 30 && shown.length > 4) {
      shown = shown.slice(0, -2).trim() + '…';
    }
    ctx.fillText(shown, W / 2, 29);
    ctx.restore();
  }
  function drawHp(ctx) {
    if (!state.showHp || currentId === 'menu') return;
    ctx.save();
    var frac = Math.max(0, Math.min(1, state.hp / (state.maxHp || 100)));
    ctx.fillStyle = 'rgba(8,10,26,0.72)';
    roundRect(ctx, 16, 14, 196, 30, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(232,201,138,0.5)'; ctx.lineWidth = 1.2;
    roundRect(ctx, 16, 14, 196, 30, 10); ctx.stroke();
    ctx.font = '16px ' + FONT_UI; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffb84d'; ctx.fillText('🔥', 24, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, 50, 22, 118, 14, 7); ctx.fill();
    ctx.fillStyle = frac > 0.3 ? '#ffb84d' : '#e05252';
    if (frac > 0) { roundRect(ctx, 50, 22, Math.max(10, 118 * frac), 14, 7); ctx.fill(); }
    ctx.fillStyle = '#f5efdb'; ctx.font = 'bold 13px ' + FONT_UI;
    ctx.fillText(String(Math.ceil(state.hp)), 176, 30);
    ctx.restore();
  }
  function drawToasts(ctx) {
    ctx.save();
    ctx.font = '16px ' + FONT_UI;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (var i = 0; i < toasts.length; i++) {
      var toastItem = toasts[i];
      var alpha = toastItem.t < 0.25 ? toastItem.t / 0.25
        : toastItem.t > 2.4 ? Math.max(0, (3 - toastItem.t) / 0.6) : 1;
      var tw = ctx.measureText(toastItem.text).width + 40;
      var y = (dialogueActive() ? 368 : 478) - i * 42;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(10, 12, 34, 0.85)';
      roundRect(ctx, (W - tw) / 2, y - 18, tw, 36, 18); ctx.fill();
      ctx.strokeStyle = 'rgba(232, 201, 138, 0.5)';
      roundRect(ctx, (W - tw) / 2, y - 18, tw, 36, 18); ctx.stroke();
      ctx.fillStyle = '#f5efdb';
      ctx.fillText(toastItem.text, W / 2, y + 1);
    }
    ctx.restore();
  }

  /* ================= diário / pausa / morte ================= */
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
    var x = (W - w) / 2, y = (H - h) / 2;
    ctx.fillStyle = 'rgba(4, 6, 20, 0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(14, 16, 42, 0.96)';
    roundRect(ctx, x, y, w, h, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(232, 201, 138, 0.7)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 18); ctx.stroke();
    ctx.font = '30px ' + FONT_SERIF;
    ctx.fillStyle = '#f3e9c8';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(title, W / 2, y + 42);
    return { x: x, y: y, w: w, h: h };
  }
  function drawDiary(ctx) {
    var p = panel(ctx, 660, 440, '📖 Diário de Elian');
    var reached = chapterReached();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    var y = p.y + 84;
    ctx.font = 'bold 16px ' + FONT_UI;
    ctx.fillStyle = '#e8c98a';
    ctx.fillText('Objetivo agora', p.x + 44, y); y += 24;
    ctx.font = '17px ' + FONT_SERIF;
    ctx.fillStyle = '#f5efdb';
    var objLines = wrapText(ctx, state.objective || '— nenhum por enquanto —', p.w - 88);
    for (var i = 0; i < objLines.length; i++) { ctx.fillText(objLines[i], p.x + 44, y); y += 23; }
    y += 14;
    var chapters = [
      { n: 1, title: 'Capítulo I — A Casa do Limiar',
        text: 'Elian acorda numa casa congelada no tempo, gira o disco das sete marcas e, na manhã de Brumavale, descobre que o avô Tomás guarda uma chama antiga. Recebe a Lanterna da Vigília.' },
      { n: 2, title: 'Capítulo II — A Chama da Serra',
        text: 'Caminho noturno entre Sombras que imitam vozes. Com a Fagulha e o Clarão, Elian sobe ao santuário e encara O Chamador.' },
      { n: 3, title: 'Final — O Amanhecer',
        text: 'A chama reacende, a broa na janela ganha explicação e a vigília passa de avô para neto.' }
    ];
    for (var c = 0; c < chapters.length; c++) {
      var ch = chapters[c];
      var known = reached >= ch.n || (ch.n === 1 && reached >= 0 && currentId !== 'menu');
      ctx.font = 'bold 16px ' + FONT_UI;
      ctx.fillStyle = known ? '#e8c98a' : '#6f6a58';
      ctx.fillText(known ? ch.title : ch.title.split('—')[0] + '— ainda por vir', p.x + 44, y);
      y += 23;
      if (known) {
        ctx.font = '15px ' + FONT_SERIF;
        ctx.fillStyle = '#d9d2ba';
        var lines = wrapText(ctx, ch.text, p.w - 88);
        for (var j = 0; j < lines.length; j++) { ctx.fillText(lines[j], p.x + 44, y); y += 20; }
      }
      y += 12;
    }
    ctx.font = '14px ' + FONT_UI;
    ctx.fillStyle = '#a9a58f';
    ctx.textAlign = 'center';
    ctx.fillText('Q / Esc / toque para fechar', W / 2, p.y + p.h - 34);
  }
  function drawPaused(ctx) {
    var p = panel(ctx, 420, 240, 'Pausa');
    ctx.font = '17px ' + FONT_SERIF;
    ctx.fillStyle = '#d9d2ba';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('A chama espera, quietinha.', W / 2, p.y + 110);
    ctx.font = '14px ' + FONT_UI;
    ctx.fillStyle = '#a9a58f';
    ctx.fillText('P / Esc para continuar', W / 2, p.y + p.h - 40);
  }
  function drawDeath(ctx) {
    ctx.save();
    var g = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 620);
    g.addColorStop(0, 'rgba(30, 4, 10, 0.55)');
    g.addColorStop(1, 'rgba(8, 0, 4, 0.92)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '54px ' + FONT_SERIF;
    ctx.fillStyle = '#f0d9c8';
    ctx.fillText('Você caiu…', W / 2, H / 2 - 52);
    ctx.font = '18px ' + FONT_SERIF;
    ctx.fillStyle = '#c9b8a6';
    ctx.fillText('Mas a lanterna ainda lembra o caminho de volta.', W / 2, H / 2 + 2);
    var bw = 220, bx = (W - bw) / 2, by = H / 2 + 44;
    ctx.fillStyle = 'rgba(38, 32, 78, 0.95)';
    roundRect(ctx, bx, by, bw, 52, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(232, 201, 138, ' + (0.55 + 0.4 * Math.abs(Math.sin(time * 3))) + ')';
    ctx.lineWidth = 2;
    roundRect(ctx, bx, by, bw, 52, 14); ctx.stroke();
    ctx.font = 'bold 21px ' + FONT_UI;
    ctx.fillStyle = '#f7efD2';
    ctx.fillText('↩ Retentar', W / 2, by + 27);
    ctx.font = '14px ' + FONT_UI;
    ctx.fillStyle = '#a9a58f';
    ctx.fillText('Enter ou toque', W / 2, by + 82);
    ctx.restore();
  }

  /* ================= menu inicial ================= */
  var menuImg = null;
  if (typeof Image !== 'undefined') {
    menuImg = new Image();
    menuImg.src = '../cutscene/art/scene-1.webp';
  }
  var menu = { sel: 0, sub: null, rects: [] }; // sub: 'ajuda' | 'creditos' | null
  function menuOptions() {
    var opts = [{ id: 'novo', label: '✦  Novo Jogo' }];
    if (hasSave()) opts.push({ id: 'continuar', label: '↩  Continuar' });
    opts.push({ id: 'ajuda', label: '❓  Como Jogar' });
    opts.push({ id: 'creditos', label: '🌙  Créditos' });
    return opts;
  }
  function menuActivate(id) {
    if (fadeState.phase !== 'idle') return;
    startAudio();
    if (id === 'novo') { sfx('item'); fade(function () { newGame(); }); }
    else if (id === 'continuar') { sfx('item'); fade(function () { continueGame(); }); }
    else if (id === 'ajuda') { menu.sub = 'ajuda'; sfx('dialogo'); }
    else if (id === 'creditos') { menu.sub = 'creditos'; sfx('dialogo'); }
  }
  var HELP_LINES = [
    ['Mover', 'Setas ◀ ▶ ou A / D  ·  botões ◀ ▶ no toque'],
    ['Pular', 'Espaço, W ou ⬆'],
    ['Interagir / conversar', 'E ou ✋  (também avança os diálogos)'],
    ['Fagulha (cap. II)', 'J ou F ou ⚔ — projétil de luz'],
    ['Clarão (cap. II)', 'L ou ✨ — empurra as Sombras'],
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
    var y = p.y + 92;
    if (isHelp) {
      for (var i = 0; i < HELP_LINES.length; i++) {
        ctx.font = 'bold 16px ' + FONT_UI;
        ctx.fillStyle = '#e8c98a';
        ctx.textAlign = 'left';
        ctx.fillText(HELP_LINES[i][0], p.x + 48, y);
        ctx.font = '16px ' + FONT_SERIF;
        ctx.fillStyle = '#f5efdb';
        ctx.fillText(HELP_LINES[i][1], p.x + 250, y);
        y += 36;
      }
    } else {
      ctx.textAlign = 'center';
      for (var j = 0; j < CREDIT_LINES.length; j++) {
        ctx.font = (j === 0 ? '26px ' : '18px ') + FONT_SERIF;
        ctx.fillStyle = j === 0 ? '#f3e9c8' : '#d9d2ba';
        ctx.fillText(CREDIT_LINES[j], W / 2, y);
        y += j === 0 ? 44 : 30;
      }
    }
    ctx.font = '14px ' + FONT_UI;
    ctx.fillStyle = '#a9a58f';
    ctx.textAlign = 'center';
    ctx.fillText('E / Esc / toque para voltar', W / 2, p.y + p.h - 34);
  }
  var menuScene = {
    noPlayer: true,
    music: 'menu',
    enter: function () { menu.sub = null; if (menu.sel >= menuOptions().length) menu.sel = 0; },
    update: function () {
      var opts = menuOptions();
      if (menu.sub) {
        if (input.pressed.action || input.pressed.confirm || input.pressed.cancel ||
            input.pointer.clicked) {
          menu.sub = null;
          input.pointer.clicked = false;
        }
        return;
      }
      if (input.pressed.up) { menu.sel = (menu.sel + opts.length - 1) % opts.length; sfx('dialogo'); }
      if (input.pressed.down) { menu.sel = (menu.sel + 1) % opts.length; sfx('dialogo'); }
      // mouse / toque: passar por cima seleciona, clicar ativa
      for (var i = 0; i < menu.rects.length && i < opts.length; i++) {
        var r = menu.rects[i];
        var px = input.pointer.x, py = input.pointer.y;
        if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
          if (input.pointer.clicked) { menu.sel = i; menuActivate(opts[i].id); return; }
          if (input.pointer.moved) menu.sel = i;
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
        try { a.drawPanorama(ctx, time); drewArt = true; } catch (e) { drewArt = false; }
      }
      if (!drewArt) {
        if (menuImg && menuImg.complete && menuImg.naturalWidth > 0) {
          var scale = Math.max(W / menuImg.naturalWidth, H / menuImg.naturalHeight) * 1.05;
          var dw = menuImg.naturalWidth * scale, dh = menuImg.naturalHeight * scale;
          var drift = Math.sin(time * 0.05) * 22;
          ctx.drawImage(menuImg, (W - dw) / 2 + drift, (H - dh) / 2, dw, dh);
        } else {
          var g = ctx.createLinearGradient(0, 0, 0, H);
          g.addColorStop(0, '#0a1030'); g.addColorStop(0.6, '#1a1c4a'); g.addColorStop(1, '#0a0e24');
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
          drawStars(ctx, time);
          ctx.fillStyle = '#f5efdb';
          ctx.beginPath(); ctx.arc(790, 96, 34, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#141a44';
          ctx.beginPath(); ctx.arc(776, 86, 30, 0, Math.PI * 2); ctx.fill();
        }
        var shade = ctx.createLinearGradient(0, H * 0.42, 0, H);
        shade.addColorStop(0, 'rgba(4,6,16,0)');
        shade.addColorStop(1, 'rgba(4,6,16,0.72)');
        ctx.fillStyle = shade; ctx.fillRect(0, H * 0.42, W, H * 0.58);
      }
      // vaga-lumes
      ctx.save();
      for (var f = 0; f < 22; f++) {
        var fx = (f * 173.3 + Math.sin(time * 0.4 + f * 2.1) * 26) % W;
        var fy = 300 + ((f * 67.7) % 200) + Math.cos(time * 0.6 + f) * 12;
        ctx.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(time * 1.3 + f * 1.9));
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 18;
      ctx.font = '64px ' + FONT_SERIF;
      ctx.fillStyle = '#f7efD2';
      ctx.fillText('Legends of Eldoria', W / 2, 104);
      ctx.font = 'italic 21px ' + FONT_SERIF;
      ctx.fillStyle = '#e8c98a';
      ctx.fillText('A Casa do Limiar  ·  A Chama da Serra', W / 2, 152);
      ctx.restore();

      var opts = menuOptions();
      menu.rects = [];
      var bw = 320, bh = 50, bx = (W - bw) / 2;
      var by = 212 + (4 - opts.length) * 30;
      for (var i = 0; i < opts.length; i++) {
        var y = by + i * 62;
        menu.rects.push({ x: bx, y: y, w: bw, h: bh });
        var sel = i === menu.sel;
        ctx.fillStyle = sel ? 'rgba(58, 46, 110, 0.92)' : 'rgba(10, 12, 34, 0.66)';
        roundRect(ctx, bx, y, bw, bh, 14); ctx.fill();
        ctx.strokeStyle = sel ? '#e8c98a' : 'rgba(232, 201, 138, 0.35)';
        ctx.lineWidth = sel ? 2 : 1.2;
        roundRect(ctx, bx, y, bw, bh, 14); ctx.stroke();
        ctx.font = (sel ? 'bold ' : '') + '21px ' + FONT_UI;
        ctx.fillStyle = sel ? '#fff6da' : '#ddd6bd';
        ctx.fillText(opts[i].label, W / 2, y + bh / 2 + 1);
        if (sel) {
          ctx.fillStyle = '#ffd98a';
          ctx.font = '18px ' + FONT_UI;
          ctx.fillText('✦', bx + 26 + Math.sin(time * 4) * 3, y + bh / 2 + 1);
        }
      }
      ctx.font = '14px ' + FONT_UI;
      ctx.fillStyle = 'rgba(221, 214, 189, 0.85)';
      ctx.fillText('↑ ↓ e Enter · ou toque numa opção', W / 2, H - 24);
      if (menu.sub) drawMenuSub(ctx);
    }
  };
  scenes.menu = menuScene;

  /* ================= API pública ================= */
  var Game = {
    W: W, H: H,
    state: state,
    player: player,
    camera: camera,
    input: input,
    playerLocked: false,
    hidePlayer: false,
    canvas: null,
    ctx: null,
    time: 0,
    register: register,
    goto: goto,
    say: say,
    setObjective: setObjective,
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
    die: die,
    retry: retry,
    shake: shake,
    drawPlayer: drawPlayer,
    sfx: sfx,
    music: playMusic,
    startAudio: startAudio
  };
  Object.defineProperty(Game, 'audio', { get: audio });
  Object.defineProperty(Game, 'art', { get: art });
  Object.defineProperty(Game, 'dialogueActive', { get: dialogueActive });
  Object.defineProperty(Game, 'scene', { get: function () { return currentId; } });
  Object.defineProperty(Game, 'dead', { get: function () { return dead; } });
  window.Game = Game;

  /* ================= loop ================= */
  var canvas = null, ctx = null, lastTs = 0, running = false;

  function update(dt) {
    time += dt;
    Game.time = time;
    updateFade(dt);
    if (objectiveBannerT > 0) objectiveBannerT = Math.max(0, objectiveBannerT - dt);
    if (hurtFlash > 0) hurtFlash = Math.max(0, hurtFlash - dt);
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    for (var i = toasts.length - 1; i >= 0; i--) {
      toasts[i].t += dt;
      if (toasts[i].t > 3) toasts.splice(i, 1);
    }

    if (input.pressed.mute) toggleMute();

    // diário (Q / Tab / 📖) — fora do menu e da tela de morte
    if (input.pressed.diary && currentId !== 'menu' && !dead) {
      diaryOpen = !diaryOpen;
      delete input.pressed.diary;
      delete input.pressed.journal;
      sfx('dialogo');
    }
    if (diaryOpen) {
      if (input.pressed.cancel || input.pressed.action || input.pressed.confirm ||
          input.pointer.clicked) diaryOpen = false;
      return;
    }
    // pausa (P; Esc só fecha overlays p/ não brigar com o navegador)
    if (input.pressed.pause && !input.pressed.cancel && currentId !== 'menu' && !dead) {
      paused = !paused;
    }
    if (paused) {
      if (input.pressed.cancel) paused = false;
      return;
    }
    // morte: Enter / E / clique volta ao checkpoint
    if (dead) {
      if (input.pressed.confirm || input.pressed.action || input.pressed.space ||
          input.pointer.clicked) retry();
      return;
    }

    updateDialogue(dt);
    updatePlayer(dt);
    if (current && typeof current.update === 'function') {
      try { current.update(Game, dt); }
      catch (e) { console.error('[Eldoria] update ' + currentId + ':', e); }
    }
    if (!dead && state.showHp && state.hp <= 0) die();
  }

  function draw() {
    if (!ctx) return;
    ctx.save();
    ctx.fillStyle = '#060a18';
    ctx.fillRect(0, 0, W, H);
    if (shakeT > 0) {
      var a = shakeAmp * Math.min(1, shakeT / 0.3);
      ctx.translate((Math.random() * 2 - 1) * a, (Math.random() * 2 - 1) * a);
    }
    if (current && typeof current.draw === 'function') {
      try { current.draw(Game, ctx, W, H); }
      catch (e) { console.error('[Eldoria] draw ' + currentId + ':', e); }
    }
    if (current && !current.noPlayer && !current.manualPlayer && !current.drawsPlayer &&
        current.autoDrawPlayer !== false && !current.hidePlayer && !Game.hidePlayer &&
        current.mode !== 'card') {
      drawPlayer(ctx, {
        lantern: current.lantern != null ? current.lantern
          : !!(state.flags.lanterna_recebida || state.flags.lanterna)
      });
    }
    ctx.restore();

    drawObjective(ctx);
    drawHp(ctx);
    drawDialogue(ctx);
    drawToasts(ctx);
    if (hurtFlash > 0) {
      var hg = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 640);
      hg.addColorStop(0, 'rgba(200,30,30,0)');
      hg.addColorStop(1, 'rgba(200,30,30,' + (0.45 * Math.min(1, hurtFlash / 0.45)) + ')');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, W, H);
    }
    if (diaryOpen) drawDiary(ctx);
    if (paused) drawPaused(ctx);
    if (dead) drawDeath(ctx);
    var fa = fadeAlpha();
    if (fa > 0) {
      ctx.fillStyle = 'rgba(2, 3, 10, ' + fa + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function frame(ts) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    try {
      update(dt);
      draw();
    } catch (e) {
      console.error('[Eldoria] frame:', e);
    }
    clearPressed();
    input.pointer.moved = false;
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

    // botões de toque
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

    var diaryBtn = document.getElementById('btn-diary');
    if (diaryBtn) diaryBtn.addEventListener('click', function () {
      startAudio();
      if (currentId !== 'menu' && !dead) { diaryOpen = !diaryOpen; sfx('dialogo'); }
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
