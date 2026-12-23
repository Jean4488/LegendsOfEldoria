/* Legends of Eldoria — Remake · Frente D
   Capítulo II "A Chama da Serra" + chefão O Chamador + Final.
   Usa somente a API da SPEC (Game/Art/GameAudio), sempre com guardas:
   se arte/áudio de outra frente faltar, desenha procedural e segue o jogo. */
(function () {
  'use strict';

  var W = 960, H = 540, GROUND = 470;
  var PLAYER_MAX_HP = 100;
  /* Fagulha/Clarão: dano de referência com a magia já firme. No começo
     Elian ainda falha e a Fagulha sai fraca (frente de progressão);
     o balanceamento abaixo assume isso — a ameaça vem de agressividade,
     cerco e padrões, não de vida esponja. */
  var FAGULHA_DMG = 22, FAGULHA_CD = 0.38;
  var CLARAO_DMG = 20, CLARAO_CD = 6.5, CLARAO_R = 210, CLARAO_STUN = 1.7;

  /* Dificuldade: fonte da verdade é o core (G.difficultyInfo, seletor no
     menu, persistida no save). Fallback idêntico se o core for antigo. */
  var DIFF_FALLBACK = {
    facil:   { id: 'facil',   hp: 0.72, dmg: 0.65, speed: 0.90, cd: 1.35, heal: 1.60, invuln: 1.25, extraWave: -1 },
    normal:  { id: 'normal',  hp: 1,    dmg: 1,    speed: 1,    cd: 1,    heal: 1,    invuln: 0.85, extraWave: 0 },
    dificil: { id: 'dificil', hp: 1.22, dmg: 1.25, speed: 1.12, cd: 0.82, heal: 0.60, invuln: 0.70, extraWave: 1 }
  };
  function diffOf(G) {
    try {
      if (G && G.difficultyInfo) return G.difficultyInfo();
    } catch (e) {}
    var id = G && G.state && G.state.difficulty;
    return DIFF_FALLBACK[id] || DIFF_FALLBACK.normal;
  }
  /* Escala progressiva: trecho I < II < III da serra (e fases do chefe
     usam tier 1..3 do mesmo jeito). */
  var TIER_SCALE = [
    null,
    { hp: 1,    dmg: 1,    speed: 1,    cd: 1 },
    { hp: 1.14, dmg: 1.08, speed: 1.07, cd: 0.92 },
    { hp: 1.22, dmg: 1.10, speed: 1.08, cd: 0.88 }
  ];
  function tierOf(S, opts) {
    var t = (opts && opts.tier) || (S && S.segment) ||
      (S && S.boss && S.boss.phase) || 1;
    return TIER_SCALE[clamp(t | 0, 1, 3)];
  }

  /* Progressão mágica (js/skills.js): Elian aprende Fagulha/Clarão com
     falhas no começo; maestria e nós da árvore viram números aqui via
     effOf(). Sem skills.js, tudo cai nos padrões (jogo segue igual). */
  var EFF_PADRAO = {
    fagulhaDmgMult: 1, fagulhaCdMult: 1, fagulhaFailAdd: 0, fagulhaFailCap: 1,
    fagulhaDouble: false, claraoRadiusMult: 1, claraoCdMult: 1,
    claraoFailAdd: 0, claraoFailCap: 1, claraoShortFrac: 0.45,
    claraoStunAdd: 0, claraoDmgMult: 1, claraoPushMult: 1, claraoHeal: 0,
    lanternRadiusMult: 1, maxHpBonus: 0, moveSpeedMult: 1, invulnAdd: 0,
    memoryHealMult: 1, masteryMult: 1, darkCap: 1, dmgTakenMult: 1
  };
  function skillsOf(G) {
    return (G && G.skills) ||
      (typeof window !== 'undefined' && window.EldoriaSkills) || null;
  }
  function effOf(G) {
    var sk = skillsOf(G);
    if (sk && G && G.state) {
      try { return sk.effects(G.state); } catch (e) { /* padrão abaixo */ }
    }
    return EFF_PADRAO;
  }
  function maxHpOf(G) { return PLAYER_MAX_HP + (effOf(G).maxHpBonus || 0); }
  /* Falha de feitiço NUNCA parece bug: fumaça azul-cinza (distinta do
     dourado do acerto), som de apagar, texto diegético e, nas 3
     primeiras, explicação curta. O custo é recarga/oportunidade. */
  function failFeedback(G, S, spell, roll, x, y) {
    spawnFloat(S, x, y - 46, roll.text || 'apagou…', '#b9c4e8', 19);
    smoke(S, x, y - 8, 12, '#5a6488', 26);
    burst(S, x, y, 6, '#8d97b8', 46, 26, 'smoke');
    sfx(G, 'apagar');
    var sk = skillsOf(G);
    if (sk && G.state) {
      try {
        var prog = sk.prog(G.state);
        if (prog.failHints < 3) {
          prog.failHints++;
          toast(G, spell === 'fagulha'
            ? 'A Fagulha falhou — normal no começo! Cada tentativa firma a mão (maestria no H).'
            : 'Clarão curto — ele ainda está aprendendo. A maestria sobe a cada uso (H).');
          saveGame(G);
        }
      } catch (e) { /* ok */ }
    }
  }
  function masteryToast(G, spell, levelUp) {
    if (!levelUp) return;
    var sk = skillsOf(G);
    var fail = sk ? Math.round(sk.failChance(G.state, spell) * 100) : 0;
    toast(G, '✦ Maestria ' + (spell === 'fagulha' ? 'da Fagulha' : 'do Clarão') +
      ': ' + levelUp.label + ' — falha agora ' + fail + '% (árvore: H)');
    sfx(G, 'item-raro');
  }

  /* ---------------- utilidades ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function dist(x1, y1, x2, y2) { var dx = x2 - x1, dy = y2 - y1; return Math.sqrt(dx * dx + dy * dy); }
  function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() / 1000 : Date.now() / 1000; }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function easeBack(t) { t = clamp(t, 0, 1); var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function hexRgb(hex) {
    var n = parseInt(String(hex).replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixColor(a, b, t) {
    var A = hexRgb(a), B = hexRgb(b);
    return 'rgb(' + Math.round(lerp(A[0], B[0], t)) + ',' + Math.round(lerp(A[1], B[1], t)) +
      ',' + Math.round(lerp(A[2], B[2], t)) + ')';
  }
  function rgba(hex, a) { var c = hexRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  // pseudo-aleatório determinístico p/ estrelas/árvores não piscarem
  function seeded(seed) {
    var s = seed % 2147483647; if (s <= 0) s += 2147483646;
    return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; };
  }
  var STARS = [], TREES = [], GRASS = [];
  (function () {
    var r = seeded(12345), i;
    for (i = 0; i < 150; i++) STARS.push({ x: r() * W, y: r() * 300, s: 0.6 + r() * 1.7, p: r() * 6.28 });
    for (i = 0; i < 26; i++) TREES.push({ x: r() * (W + 120) - 60, h: 90 + r() * 130, layer: i % 3 });
    for (i = 0; i < 90; i++) GRASS.push({ x: r() * W, h: 6 + r() * 12, p: r() * 6.28 });
  })();

  function art() { return (typeof window !== 'undefined' && window.Art) || null; }
  function audioOf(G) { return (G && G.audio) || (typeof window !== 'undefined' && window.GameAudio) || null; }
  function sfx(G, name) { try { var a = audioOf(G); if (a && a.sfx) a.sfx(name); } catch (e) {} }
  function music(G, mood) { try { var a = audioOf(G); if (a && a.music) a.music(mood); } catch (e) {} }
  function toast(G, text) { try { if (G.toast) G.toast(text); } catch (e) {} }
  function objective(G, text) { try { if (G.setObjective) G.setObjective(text); else if (G.state) G.state.objective = text; } catch (e) {} }
  function flag(G, name, value) { try { if (G.flag) G.flag(name, value); else if (G.state && G.state.flags) G.state.flags[name] = value; } catch (e) {} }
  function has(G, name) {
    try { if (G.has) return !!G.has(name); } catch (e) {}
    return !!(G.state && G.state.flags && G.state.flags[name]);
  }
  function flagVal(G, name, fallback) {
    var v = G.state && G.state.flags ? G.state.flags[name] : undefined;
    return (v === undefined || v === null) ? fallback : v;
  }
  function checkpoint(G, sceneId) { try { if (G.checkpoint) G.checkpoint(sceneId); } catch (e) {} }
  function saveGame(G) { try { if (G.save) G.save(); } catch (e) {} }
  function fadeTo(G, cb) {
    var done = false;
    function once() { if (!done) { done = true; cb(); } }
    if (fxCall(G, 'transition', 'iris', once, { dur: 0.55 })) {
      setTimeout(once, 1400);
      return;
    }
    try { if (G.fade) { G.fade(once); setTimeout(once, 1200); return; } } catch (e) {}
    once();
  }
  function gotoScene(G, id) { try { if (G.goto) G.goto(id); } catch (e) {} }

  /* ---- API nova do core (G.fx), sempre defensiva: se a frente A ainda não
     entregou, o efeito local equivalente roda do mesmo jeito. Assinaturas
     do core: shake(forca 0..1,dur) flash(cor,alfa,dur) hitStop(ms)
     slowmo(fator,dur) burst(x,y,opts) ambient(tipo,on,opts)
     light(x,y,raio,cor,intensidade) transition(tipo,cb,opts)
     cameraZoom(alvo,dur) letterbox(on,altura) grade(nome). ---- */
  function fxCall(G, name) {
    try {
      if (G && G.fx && typeof G.fx[name] === 'function') {
        G.fx[name].apply(G.fx, Array.prototype.slice.call(arguments, 2));
        return true;
      }
    } catch (e) {}
    return false;
  }
  function fxShake(G, S, mag, dur) {
    var ext = fxCall(G, 'shake', clamp(mag / 15, 0.1, 0.85), dur || 0.3);
    /* core presente = shake só dele (antes somava 40% local com
       Math.random por frame: tremor duplo com jitter) */
    S.shake = Math.max(S.shake, ext ? 0 : mag);
  }
  function fxFlash(G, S, color, alpha) {
    fxCall(G, 'flash', color || '#fff0c8', clamp(alpha, 0, 0.85), 0.38);
    S.flash = Math.max(S.flash, alpha * 0.8);
    S.flashColor = color || '#ffe9b0';
  }
  function fxHitStop(G, S, sec) {
    if (fxCall(G, 'hitStop', Math.round(sec * 1000))) { S.hitStopExt = sec; return; }
    S.hitStop = Math.max(S.hitStop || 0, sec);
  }
  function fxSlowmo(G, S, scale, sec) {
    S.slowT = Math.max(S.slowT || 0, sec);
    S.slowScale = scale;
    S.slowExt = fxCall(G, 'slowmo', scale, sec);
  }
  function fxBurst(G, x, y, color, n) {
    fxCall(G, 'burst', x, y, { count: n, color: color, speed: 230, life: 0.85,
      size: 3.2, glow: true, shape: 'spark', preset: 'fagulha' });
  }
  function fxAmbient(G, kind) {
    var map = {
      serra: [['vagalumes', 5], ['folhas', 4]],
      entardecer: [['folhas', 4], ['vagalumes', 3]],
      santuario: [['brasas', 6]],
      amanhecer: [['petalas', 4]],
      final: [['petalas', 4]],
      creditos: [['brasas', 7]]
    };
    (map[kind] || []).forEach(function (pair) {
      fxCall(G, 'ambient', pair[0], true, { rate: pair[1] });
    });
  }
  function fxLight(G, x, y, r, color, intensity) {
    fxCall(G, 'light', x, y, r, color, intensity == null ? 0.75 : intensity);
  }
  function fxZoom(G, target, dur) { fxCall(G, 'cameraZoom', target, dur || 1.1); }

  /* ---------------- entrada própria (J/F = Fagulha, L = Clarão, E = ação) ----------------
     O core já mapeia ⚔/✋ do toque e J/K/F/E do teclado em G.input; aqui só
     garantimos J/F/L/E mesmo se o mapeamento do core for outro. */
  var pending = { attack: -9, clarao: -9, action: -9 };
  var UI = { claraoBtn: null, onClarao: null, onTap: null };
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('keydown', function (ev) {
      if (!ev || ev.repeat) return;
      var k = (ev.key || '').toLowerCase();
      if (k === 'j' || k === 'f') pending.attack = now();
      else if (k === 'l') pending.clarao = now();
      else if (k === 'e') pending.action = now();
    });
  }
  function ensurePointer() {
    if (typeof document === 'undefined' || !document.querySelector) return;
    var canvas = document.querySelector('canvas');
    if (!canvas || canvas.__eldoriaStory2Pointer) return;
    canvas.__eldoriaStory2Pointer = true;
    canvas.addEventListener('pointerdown', function (ev) {
      try {
        var rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        var x = (ev.clientX - rect.left) / rect.width * W;
        var y = (ev.clientY - rect.top) / rect.height * H;
        var b = UI.claraoBtn;
        if (b && UI.onClarao && dist(x, y, b.x, b.y) <= b.r + 14) {
          pending.clarao = now();
          if (ev.preventDefault) ev.preventDefault();
          return;
        }
        if (UI.onTap) UI.onTap(x, y);
      } catch (e) {}
    });
  }
  function freshPending(name) { return now() - pending[name] < 0.3; }
  function clearPending() { pending.attack = pending.clarao = pending.action = -9; }

  /* ---------------- jogador / vida ---------------- */
  function player(G) {
    if (!G.player) G.player = { x: 120, y: GROUND, vx: 0, vy: 0, dir: 1, onGround: true, hp: PLAYER_MAX_HP };
    return G.player;
  }
  function playerDir(G) {
    var d = player(G).dir;
    if (d === 'left' || d === 'esquerda') return -1;
    return (typeof d === 'number' && d < 0) ? -1 : 1;
  }
  function setHp(G, v) {
    var max = maxHpOf(G);
    v = clamp(Math.round(v), 0, max);
    if (G.state) { G.state.hp = v; G.state.maxHp = max; }
    player(G).hp = v;
    return v;
  }
  function getHp(G) {
    if (G.state && typeof G.state.hp === 'number') return G.state.hp;
    return typeof player(G).hp === 'number' ? player(G).hp : PLAYER_MAX_HP;
  }
  function heal(G, S, amount, why) {
    var before = getHp(G);
    var after = setHp(G, before + Math.round(amount * diffOf(G).heal));
    if (after > before) {
      burst(S, player(G).x, feetY(G, S) - 50, 14, '#ffd98a', 60, -50);
      spawnFloat(S, player(G).x, feetY(G, S) - 118, '+' + (after - before), '#a8e6a1', 19);
      if (why) toast(G, why + '  (+' + (after - before) + ' de vida)');
    }
  }
  function spawnPlayer(G, x, dir) {
    var p = player(G);
    p.x = x; p.y = GROUND; p.vx = 0; p.vy = 0; p.dir = dir || 1;
  }
  // Calibra onde ficam os "pés" conforme a convenção do core (y = pés ou topo).
  function feetY(G, S) {
    var p = player(G);
    if (p.onGround && typeof p.y === 'number') S.groundPlayerY = p.y;
    var base = (typeof S.groundPlayerY === 'number') ? S.groundPlayerY : GROUND;
    return GROUND + (p.y - base);
  }
  function centerY(G, S) { return feetY(G, S) - 44; }

  /* ---------------- estado de cena / diálogo ---------------- */
  function newState() {
    return {
      t: 0, talking: false, phase: 'intro', enemies: [], shots: [], orbs: [],
      particles: [], rings: [], fagulhaCd: 0, claraoCd: 0, invuln: 0,
      hurtFlash: 0, lanternOn: true, dark: 0, darkTarget: 0, dead: false,
      deadTimer: 0, interactLock: 0, prevAction: false, groundPlayerY: null,
      checkpointScene: 'cap2-serra', boss: null, shake: 0, flash: 0, prevPressed: false,
      hidePlayer: false, claraoHintShown: false,
      // apresentação / game feel
      floats: [], ghosts: [], portals: [], hitStop: 0, hitStopExt: 0,
      slowT: 0, slowScale: 1, slowExt: false, letterbox: 0, letterboxTarget: 0,
      letterboxT: 0, camX: 0, ambientKind: 'serra', ambientT: 0, wind: 0,
      memoryFlash: null, checkpointT: 0, checkpointX: 96, deathT: 0,
      lanternVis: 1, lanternFlicker: 0, flashColor: '#ffe9b0', playerX: 200,
      prevVy: 0, wasGround: true, squash: 0, bossBarShown: 1, bossBarGhost: 1,
      bossBarIn: 0, barShake: 0, dawn: 0, altitude: 1, nameCard: null,
      claraoReadyPop: 0, fagulhaReadyPop: 0, prevClaraoCd: 0, prevFagulhaCd: 0
    };
  }
  function say(G, S, lines, onDone) {
    S.talking = true;
    S.shots.length = 0; // projétil em voo não dispara transição no meio da fala
    clearPending();
    var finished = false;
    function done() {
      if (finished) return; finished = true;
      S.talking = false;
      S.interactLock = 0.4;
      clearPending();
      if (onDone) onDone();
    }
    try {
      if (G.say) { G.say(lines, done); return; }
    } catch (e) {}
    // Sem diálogo do core: mostra a última fala e segue (nunca trava).
    if (lines && lines.length) {
      var last = lines[lines.length - 1];
      toast(G, typeof last === 'string' ? last : (last.who ? last.who + ': ' : '') + last.text);
    }
    setTimeout(done, 600);
  }
  function actionPressed(G, S) {
    var input = G.input || {};
    var held = !!input.action;
    var pressedObj = input.pressed || {};
    var edge = (held && !S.prevAction) || (!!pressedObj.action && !S.prevPressed) || freshPending('action');
    S.prevAction = held;
    S.prevPressed = !!pressedObj.action;
    if (edge) pending.action = -9;
    return edge && S.interactLock <= 0 && !S.talking;
  }

  /* ---------------- partículas ---------------- */
  function burst(S, x, y, n, color, speed, vyBase, kind) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = speed * (0.3 + Math.random() * 0.9);
      var life = 0.5 + Math.random() * 0.7;
      S.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + (vyBase || 0),
        life: life, maxLife: life, color: color, kind: kind || 'spark',
        size: 1.6 + Math.random() * 3, rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 9
      });
    }
    if (S.particles.length > 520) S.particles.splice(0, S.particles.length - 520);
  }
  // fumaça de sombra subindo (dissolução / portais): escura, lenta, cresce
  function smoke(S, x, y, n, color, spread) {
    for (var i = 0; i < n; i++) {
      var life = 0.8 + Math.random() * 1.1;
      S.particles.push({
        x: x + (Math.random() - 0.5) * (spread || 50), y: y + (Math.random() - 0.5) * 36,
        vx: (Math.random() - 0.5) * 46, vy: -34 - Math.random() * 62,
        life: life, maxLife: life, color: color || '#4a3d8f', kind: 'smoke',
        size: 7 + Math.random() * 15, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 2
      });
    }
    if (S.particles.length > 520) S.particles.splice(0, S.particles.length - 520);
  }
  function spawnFloat(S, x, y, text, color, size) {
    S.floats.push({
      x: x + (Math.random() - 0.5) * 16, y: y, vy: -64, t: 0,
      life: 0.95, text: text, color: color || '#ffe9b0', size: size || 19
    });
    if (S.floats.length > 24) S.floats.shift();
  }
  function spawnGhost(S, kind, x, y, dir, scale) {
    S.ghosts.push({ kind: kind, x: x, y: y, dir: dir || 1, scale: scale || 1, t: 0, life: 0.75 });
  }
  function spawnPortal(S, x, y) {
    S.portals.push({ x: x, y: y, t: 0, life: 0.85 });
    smoke(S, x, y - 26, 12, '#5a48a8', 44);
  }
  function ring(S, x, y, maxR, speed, color, width) {
    S.rings.push({ x: x, y: y, r: 16, maxR: maxR, speed: speed, alpha: 0.95, color: color, width: width || 5 });
  }
  function updateParticles(S, dt) {
    var i, p;
    for (i = S.particles.length - 1; i >= 0; i--) {
      p = S.particles[i];
      p.life -= dt; p.rot += (p.vr || 0) * dt;
      if (p.kind === 'smoke') {
        p.x += (p.vx + Math.sin(S.t * 2.4 + p.rot) * 14) * dt;
        p.y += p.vy * dt; p.vy -= 18 * dt; p.size += 15 * dt;
      } else if (p.kind === 'leaf') {
        p.x += (p.vx + Math.sin(S.t * 2.1 + p.rot) * 34) * dt;
        p.y += (p.vy + Math.sin(S.t * 3.3 + p.rot * 2) * 16) * dt;
      } else if (p.kind === 'firefly') {
        p.x += (p.vx + Math.sin(S.t * 1.3 + p.rot) * 22) * dt;
        p.y += (p.vy + Math.cos(S.t * 1.7 + p.rot) * 15) * dt;
      } else if (p.kind === 'ember') {
        p.x += (p.vx + Math.sin(S.t * 2.8 + p.rot) * 18) * dt;
        p.y += p.vy * dt;
      } else {
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vy -= 26 * dt; p.vx *= Math.max(0, 1 - 1.6 * dt);
      }
      if (p.life <= 0) S.particles.splice(i, 1);
    }
    for (i = S.rings.length - 1; i >= 0; i--) {
      var r = S.rings[i];
      r.r += r.speed * dt;
      r.alpha = 0.95 * clamp(1 - r.r / r.maxR, 0, 1);
      if (r.alpha <= 0.01 || r.r > r.maxR) S.rings.splice(i, 1);
    }
    for (i = S.floats.length - 1; i >= 0; i--) {
      var f = S.floats[i];
      f.t += dt; f.y += f.vy * dt; f.vy *= Math.max(0, 1 - 2.6 * dt);
      if (f.t >= f.life) S.floats.splice(i, 1);
    }
    for (i = S.ghosts.length - 1; i >= 0; i--) {
      S.ghosts[i].t += dt;
      if (S.ghosts[i].t >= S.ghosts[i].life) S.ghosts.splice(i, 1);
    }
    for (i = S.portals.length - 1; i >= 0; i--) {
      S.portals[i].t += dt;
      if (S.portals[i].t >= S.portals[i].life) S.portals.splice(i, 1);
    }
  }
  /* ambiente vivo: vaga-lumes, folhas no vento, brasas — por cena */
  function updateAmbient(G, S, dt) {
    S.ambientT += dt;
    S.wind = 0.55 + 0.45 * Math.sin(S.t * 0.23) + 0.25 * Math.sin(S.t * 0.71);
    var kind = S.ambientKind;
    function add(p) { S.particles.push(p); }
    if ((kind === 'serra' || kind === 'entardecer') && Math.random() < dt * 2.4) {
      var life = 3.5 + Math.random() * 3;
      add({ x: Math.random() * W, y: 300 + Math.random() * 150, vx: (Math.random() - 0.5) * 16,
        vy: (Math.random() - 0.5) * 10, life: life, maxLife: life, color: '#ffe9a3',
        kind: 'firefly', size: 1.8 + Math.random() * 1.6, rot: Math.random() * 6.28, vr: 0 });
    }
    if ((kind === 'serra' || kind === 'entardecer') && Math.random() < dt * (2 + S.wind * 3.4)) {
      var ll = 3 + Math.random() * 2.4;
      add({ x: -16, y: 130 + Math.random() * 300, vx: 62 + S.wind * 88, vy: 12 + Math.random() * 22,
        life: ll, maxLife: ll, color: kind === 'serra' ? '#3e5a4a' : '#c97a4a',
        kind: 'leaf', size: 3.4 + Math.random() * 2.6, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 7 });
    }
    if ((kind === 'santuario' || kind === 'final' || kind === 'creditos') && Math.random() < dt * 5) {
      var el = 2.4 + Math.random() * 2.4;
      var ex = kind === 'santuario' ? 480 + (Math.random() - 0.5) * 130 : Math.random() * W;
      add({ x: ex, y: kind === 'creditos' ? H + 8 : GROUND - 40 - Math.random() * 60,
        vx: (Math.random() - 0.5) * 20, vy: -26 - Math.random() * 42,
        life: el, maxLife: el, color: '#ffb85e', kind: 'ember',
        size: 1.4 + Math.random() * 2.2, rot: Math.random() * 6.28, vr: 0 });
    }
    if (S.particles.length > 520) S.particles.splice(0, S.particles.length - 520);
  }
  function drawParticles(ctx, S) {
    var i, p;
    // fumaça e folhas primeiro (sem brilho aditivo)
    ctx.save();
    for (i = 0; i < S.particles.length; i++) {
      p = S.particles[i];
      if (p.kind !== 'smoke' && p.kind !== 'leaf') continue;
      var a = clamp(p.life / p.maxLife, 0, 1);
      if (p.kind === 'smoke') {
        ctx.globalAlpha = a * 0.34;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size, p.size * 0.72, p.rot, 0, 6.283); ctx.fill();
      } else {
        ctx.globalAlpha = Math.min(1, a * 2) * 0.85;
        ctx.fillStyle = p.color;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, 6.283); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
    // brilhos aditivos
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < S.particles.length; i++) {
      p = S.particles[i];
      if (p.kind === 'smoke' || p.kind === 'leaf') continue;
      var lifeFrac = clamp(p.life / p.maxLife, 0, 1);
      if (p.kind === 'firefly') {
        var pulse = 0.25 + 0.75 * Math.pow(Math.abs(Math.sin(S.t * 1.9 + p.rot * 3)), 3);
        ctx.globalAlpha = lifeFrac * pulse;
        var fg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 13);
        fg.addColorStop(0, 'rgba(255,240,180,0.95)'); fg.addColorStop(1, 'rgba(255,210,110,0)');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, 6.283); ctx.fill();
      } else if (p.kind === 'streak') {
        ctx.globalAlpha = lifeFrac * 0.9;
        ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1, p.size * 0.55); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); ctx.stroke();
      } else {
        ctx.globalAlpha = lifeFrac * 0.92;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.45 + 0.55 * lifeFrac), 0, 6.283); ctx.fill();
      }
    }
    for (i = 0; i < S.rings.length; i++) {
      var r = S.rings[i];
      ctx.globalAlpha = clamp(r.alpha, 0, 1);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = (r.width || 5) * clamp(1 - r.r / r.maxR, 0.15, 1) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 6.283); ctx.stroke();
      ctx.globalAlpha = clamp(r.alpha, 0, 1) * 0.35;
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r * 0.93, 0, 6.283); ctx.stroke();
    }
    ctx.restore();
    drawPortals(ctx, S);
    drawFloats(ctx, S);
  }
  function drawPortals(ctx, S) {
    ctx.save();
    S.portals.forEach(function (pt) {
      var k = pt.t / pt.life;
      var open = easeOut(Math.min(1, k * 2.4)) * (1 - easeInOut(Math.max(0, (k - 0.55) / 0.45)));
      var rx = 42 * open, ry = 74 * open;
      if (rx < 2) return;
      var g = ctx.createRadialGradient(pt.x, pt.y - 40, 2, pt.x, pt.y - 40, ry);
      g.addColorStop(0, 'rgba(16,10,40,0.92)');
      g.addColorStop(0.72, 'rgba(62,46,128,0.72)');
      g.addColorStop(1, 'rgba(120,96,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y - 40, rx, ry, 0, 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(190,170,255,' + (0.75 * open) + ')';
      for (var i = 0; i < 3; i++) {
        ctx.lineWidth = 2.4 - i * 0.5;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y - 40, rx * (1 - i * 0.16), ry * (1 - i * 0.13),
          0, S.t * (3 + i) + i * 2.1, S.t * (3 + i) + i * 2.1 + 4.1);
        ctx.stroke();
      }
    });
    ctx.restore();
  }
  function drawFloats(ctx, S) {
    if (!S.floats.length) return;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    S.floats.forEach(function (f) {
      var k = f.t / f.life;
      var pop = easeBack(Math.min(1, f.t / 0.16));
      ctx.globalAlpha = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
      ctx.font = 'bold ' + Math.round(f.size * (0.7 + 0.3 * pop)) + 'px Georgia, serif';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,8,28,0.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    });
    ctx.restore();
  }
  function drawLetterbox(ctx, S) {
    if (S.letterbox <= 0.01) return;
    var h = 62 * easeInOut(S.letterbox);
    ctx.save();
    ctx.fillStyle = '#020208';
    ctx.fillRect(0, 0, W, h);
    ctx.fillRect(0, H - h, W, h);
    ctx.fillStyle = 'rgba(255,217,138,0.28)';
    ctx.fillRect(0, h - 1.5, W, 1.5);
    ctx.fillRect(0, H - h, W, 1.5);
    ctx.restore();
  }
  function drawNameCard(ctx, S) {
    if (!S.nameCard) return;
    var nc = S.nameCard, k = nc.t / nc.life;
    var a = k < 0.22 ? easeOut(k / 0.22) : (k > 0.78 ? 1 - (k - 0.78) / 0.22 : 1);
    ctx.save();
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8e2ff';
    ctx.font = '15px Georgia, serif';
    ctx.fillText(nc.sub || '', W / 2, 118);
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.shadowColor = 'rgba(140,110,230,0.9)'; ctx.shadowBlur = 22;
    ctx.fillText(nc.title, W / 2, 162);
    ctx.shadowBlur = 0;
    var wLine = 150 * easeOut(Math.min(1, k * 2.2));
    ctx.strokeStyle = 'rgba(255,217,138,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 - wLine, 182); ctx.lineTo(W / 2 - 14, 182);
    ctx.moveTo(W / 2 + 14, 182); ctx.lineTo(W / 2 + wLine, 182);
    ctx.stroke();
    ctx.fillStyle = '#ffe9b0';
    ctx.save(); ctx.translate(W / 2, 182); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-5, -5, 10, 10); ctx.restore();
    ctx.restore();
  }
  function drawMemoryFlash(ctx, S) {
    if (!S.memoryFlash) return;
    var mf = S.memoryFlash, k = mf.t / mf.life;
    var a = k < 0.18 ? easeOut(k / 0.18) : (k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1);
    ctx.save();
    ctx.globalAlpha = clamp(a, 0, 1) * 0.16;
    ctx.fillStyle = '#ffe9b0'; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.textAlign = 'center';
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillStyle = '#fff3d6';
    ctx.shadowColor = 'rgba(255,180,80,0.95)'; ctx.shadowBlur = 18;
    ctx.fillText(mf.text, W / 2, 150 - easeOut(Math.min(1, k * 2)) * 12);
    ctx.restore();
  }

  /* ---------------- inimigos: as Sombras ---------------- */
  /* Normal/trecho I: Rastejante 58hp (3 Fagulhas firmes), Investidora
     92hp (5, ou 4 na janela de punição), Tecelã 64hp (3). Dano em Elian (100hp): contato 12-14,
     investida 22, orbe 14 — errar 5-8 vezes mata, não 12+. */
  var ENEMY_TYPES = {
    rastejante:  { hp: 58, r: 34, dmg: 12, speed: 122, lungeSpeed: 470 },
    investidora: { hp: 92, r: 36, dmg: 14, speed: 104, dashSpeed: 560, dashDmg: 22 },
    tecela:      { hp: 64, r: 32, dmg: 12, speed: 98,  orbDmg: 14, orbSpeed: 226, shootEvery: 2.0 }
  };
  function spawnEnemy(S, type, x, opts) {
    opts = opts || {};
    var base = ENEMY_TYPES[type] || ENEMY_TYPES.rastejante;
    var d = S.diff || DIFF_FALLBACK.normal;
    var tier = tierOf(S, opts);
    var hp = Math.round(base.hp * d.hp * tier.hp);
    var allies = S.enemies.filter(function (o) { return !o.dead; }).length;
    var e = {
      type: type, x: x, y: type === 'tecela' ? GROUND - 108 : GROUND,
      hp: hp, maxHp: hp, r: base.r,
      dmg: Math.round(base.dmg * d.dmg * tier.dmg),
      dashDmg: Math.round((base.dashDmg || base.dmg) * d.dmg * tier.dmg),
      orbDmg: Math.round((base.orbDmg || base.dmg) * d.dmg * tier.dmg),
      orbSpeed: (base.orbSpeed || 200) * (0.9 + 0.1 * d.speed) * tier.speed,
      speed: base.speed * d.speed * tier.speed * (opts.slow || 1),
      lungeSpeed: (base.lungeSpeed || 340) * d.speed * tier.speed,
      dashSpeed: (base.dashSpeed || 520) * d.speed * tier.speed,
      shootEvery: (base.shootEvery || 2.4) * d.cd * tier.cd,
      cdMult: d.cd * tier.cd,
      dir: -1, t: Math.random() * 6, state: 'stalk', stateT: 0,
      shootT: (1.1 + Math.random() * 0.7) * d.cd, touchCd: 0, stun: 0, flash: 0,
      kx: 0, dashDir: -1, dashCd: (0.8 + Math.random() * 0.7) * d.cd,
      lungeCd: (0.9 + Math.random() * 0.8) * d.cd, enrageT: 0,
      /* cerco: cada Rastejante prefere um lado do Elian (alterna) */
      flank: allies % 2 === 0 ? -1 : 1,
      side: opts.side || (x < W / 2 ? -1 : 1),
      slow: opts.slow || 1, born: 0, hpShown: hp, hitT: 0, ghostT: 0, aimX: x
    };
    S.enemies.push(e);
    spawnPortal(S, x, e.y);
    burst(S, x, e.y - 30, 16, '#8d7bd8', 70, -20);
    return e;
  }
  function enemyCenterY(e) { return e.type === 'tecela' ? e.y : e.y - 34; }

  function damagePlayer(G, S, dmg, fromX) {
    if (S.dead || S.talking || S.invuln > 0 || S.phase === 'vitoria' || S.phase === 'finalizado') return false;
    var eff = effOf(G);
    dmg = Math.max(1, Math.round(dmg * eff.dmgTakenMult)); // Vigília Eterna
    var hp = setHp(G, getHp(G) - dmg);
    S.invuln = diffOf(G).invuln + eff.invulnAdd; // Passo de Guardião
    S.hurtFlash = 0.65;
    fxShake(G, S, 6, 0.28);
    fxHitStop(G, S, 0.04);
    sfx(G, 'dano');
    burst(S, player(G).x, centerY(G, S), 14, '#ff8a7a', 110, -30, 'streak');
    spawnFloat(S, player(G).x, centerY(G, S) - 58, '-' + dmg, '#ff9a8a', 20);
    var p = player(G);
    S.squash = 0.02; // tranco do dano: pose/tilt, sem achatar (corpo sólido)
    try { p.squashVel = (p.squashVel || 0) + 0.5; } catch (e) {}
    if (typeof p.vx === 'number') p.vx = (p.x < fromX ? -1 : 1) * 210;
    if (hp <= 0) {
      S.dead = true;
      S.deathT = 0;
      S.deadTimer = 5; // o core mostra "Você caiu…"; isto é só rede de segurança
      S.darkTarget = Math.max(S.darkTarget, 0.85);
      S.letterboxTarget = 1;
      sfx(G, 'morte');
      fxSlowmo(G, S, 0.3, 0.9);
      smoke(S, p.x, centerY(G, S), 16, '#3a2c6e', 46);
      try { if (G.die) G.die(); else if (G.gameOver) G.gameOver(); else if (G.onDeath) G.onDeath(); } catch (e) {}
    }
    return true;
  }

  function damageEnemy(G, S, e, dmg, kx, stun) {
    /* punição: Investidora cansada depois da investida apanha +35% */
    if (e.type === 'investidora' && e.state === 'tired') dmg = Math.round(dmg * 1.35);
    e.hp -= dmg;
    /* reação: Rastejante ferida acelera; Tecelã ferida troca de lado */
    if (e.type === 'rastejante') e.enrageT = 1.6;
    if (e.type === 'tecela' && Math.random() < 0.45) e.side = -e.side;
    e.flash = 0.18;
    e.hitT = 0.22;
    if (kx) e.kx += kx;
    if (stun) { e.stun = Math.max(e.stun, stun); if (e.state === 'dash' || e.state === 'telegraph') { e.state = 'tired'; e.stateT = 1.0; } }
    burst(S, e.x, enemyCenterY(e), 10, '#ffe6a3', 130, -20, 'streak');
    ring(S, e.x, enemyCenterY(e), 52, 300, '#ffe6a3', 3);
    spawnFloat(S, e.x, enemyCenterY(e) - 52, String(Math.round(dmg)), '#ffe9b0', dmg >= 18 ? 22 : 18);
    if (e.hp <= 0 && !e.dead) {
      e.dead = true;
      // dissolução: silhueta que derrete + fumaça subindo + brasas douradas
      spawnGhost(S, e.type, e.x, e.y, e.dir, 1);
      smoke(S, e.x, enemyCenterY(e), 22, '#4a3d8f', 62);
      burst(S, e.x, enemyCenterY(e), 30, '#b9a7ff', 160, -50);
      burst(S, e.x, enemyCenterY(e), 16, '#ffd98a', 100, -90);
      ring(S, e.x, enemyCenterY(e), 96, 340, '#b9a7ff', 4);
      fxHitStop(G, S, 0.055);
      fxShake(G, S, 2.6, 0.16);
      sfx(G, 'golpe');
      var alive = S.enemies.filter(function (o) { return !o.dead; }).length;
      if (alive === 0 && S.phase === 'combate' && !(S.spawnQueue && S.spawnQueue.length)) {
        fxSlowmo(G, S, 0.32, 0.85); // último do trecho: respira
        fxFlash(G, S, '#ffe9b0', 0.16);
      }
      if (S.onEnemyDeath) S.onEnemyDeath(e);
    } else {
      fxHitStop(G, S, 0.032);
      sfx(G, 'golpe');
    }
  }

  function updateEnemies(G, S, dt) {
    var p = player(G), px = p.x, pFeet = feetY(G, S), pCenter = centerY(G, S);
    var pvx = typeof p.vx === 'number' ? p.vx : 0;
    var airborne = pFeet <= GROUND - 78;
    var pack = S.enemies.filter(function (o) { return !o.dead; }).length;
    for (var i = S.enemies.length - 1; i >= 0; i--) {
      var e = S.enemies[i];
      if (e.dead) { S.enemies.splice(i, 1); continue; }
      e.t += dt; e.born += dt;
      e.flash = Math.max(0, e.flash - dt);
      e.hitT = Math.max(0, (e.hitT || 0) - dt);
      e.enrageT = Math.max(0, (e.enrageT || 0) - dt);
      e.hpShown = lerp(e.hpShown == null ? e.hp : e.hpShown, Math.max(0, e.hp), Math.min(1, dt * 7));
      e.touchCd = Math.max(0, e.touchCd - dt);
      e.x += e.kx * dt; e.kx *= (1 - 6 * dt);
      e.x = clamp(e.x, 36, W - 36);
      if (S.talking || S.dead) continue;
      if (e.stun > 0) { e.stun -= dt; continue; }
      var dx = px - e.x, adx = Math.abs(dx);
      e.dir = dx < 0 ? -1 : 1;

      if (e.type === 'rastejante') {
        /* Cerco + bote: procura o lado dela do Elian, acelera em bando
           (+10% por aliada, teto +30%) e ferida, e de perto telegrafa
           um salto curto (agacha, olhos vermelhos, faixa no chão). */
        e.lungeCd = Math.max(0, e.lungeCd - dt);
        if (e.state === 'lungeTele') {
          e.stateT -= dt; e.dashDir = e.dir;
          if (e.stateT <= 0) { e.state = 'lunge'; e.stateT = 0.4; sfx(G, 'golpe'); }
        } else if (e.state === 'lunge') {
          e.stateT -= dt;
          e.x += e.dashDir * e.lungeSpeed * dt;
          e.ghostT -= dt;
          if (e.ghostT <= 0) { e.ghostT = 0.05; spawnGhost(S, e.type, e.x, e.y, e.dashDir, 1); }
          if (e.stateT <= 0 || e.x <= 40 || e.x >= W - 40) {
            e.state = 'recover'; e.stateT = 0.65; /* janela de punição */
            e.lungeCd = (1.55 + Math.random() * 0.6) * e.cdMult;
          }
        } else if (e.state === 'recover') {
          e.stateT -= dt;
          if (e.stateT <= 0) e.state = 'stalk';
        } else {
          var wantX = clamp(px + e.flank * 52 + pvx * (airborne ? 0.35 : 0.08), 48, W - 48);
          var packBoost = 1 + Math.min(0.3, Math.max(0, pack - 1) * 0.1);
          var spd = e.speed * packBoost * (e.enrageT > 0 ? 1.45 : 1) * (airborne ? 0.72 : 1) *
            (adx > 320 ? 1.55 : 1); /* longe: fecha o cerco rápido */
          if (Math.abs(wantX - e.x) > 10) e.x += (wantX > e.x ? 1 : -1) * spd * dt;
          if (!airborne && adx > 62 && adx < 218 && e.lungeCd <= 0 && e.born > 0.6) {
            e.state = 'lungeTele'; e.stateT = 0.38; e.dashDir = e.dir;
          }
        }
        e.y = GROUND;
      } else if (e.type === 'investidora') {
        e.dashCd = Math.max(0, e.dashCd - dt);
        if (e.state === 'stalk') {
          /* fecha distância rápido; se Elian está no ar, espera embaixo
             do pouso em vez de investir no vazio */
          var stalkSpd = e.speed * (adx > 300 ? 1.35 : 1);
          if (adx > 58) e.x += e.dir * stalkSpd * dt;
          if (adx < 435 && adx > 78 && e.dashCd <= 0 && !airborne) {
            e.state = 'telegraph'; e.stateT = 0.66; e.dashDir = e.dir;
          }
        } else if (e.state === 'telegraph') {
          e.stateT -= dt; e.dashDir = e.dir;
          if (Math.random() < 0.55) { // raspando o chão, poeira roxa
            S.particles.push({ x: e.x - e.dashDir * 26, y: GROUND - 4, vx: -e.dashDir * (40 + Math.random() * 50),
              vy: -14 - Math.random() * 26, life: 0.5, maxLife: 0.5, color: '#6f5bb5', kind: 'smoke',
              size: 5 + Math.random() * 6, rot: Math.random() * 6.28, vr: 1 });
          }
          if (e.stateT <= 0) { e.state = 'dash'; e.stateT = 0.52; sfx(G, 'golpe'); fxShake(G, S, 2.2, 0.14); }
        } else if (e.state === 'dash') {
          e.stateT -= dt;
          e.x += e.dashDir * e.dashSpeed * dt;
          e.ghostT -= dt;
          if (e.ghostT <= 0) { e.ghostT = 0.045; spawnGhost(S, e.type, e.x, e.y, e.dashDir, 1); }
          if (Math.random() < 0.8) burst(S, e.x, GROUND - 16, 2, '#6f5bb5', 40, -10, 'streak');
          if (e.stateT <= 0 || e.x <= 40 || e.x >= W - 40) { e.state = 'tired'; e.stateT = 1.55; }
        } else if (e.state === 'tired') {
          /* cansada = punição (+35% de dano recebido, ver damageEnemy) */
          e.stateT -= dt;
          if (e.stateT <= 0) { e.state = 'stalk'; e.dashCd = 1.15 * e.cdMult; }
        }
        e.y = GROUND;
      } else if (e.type === 'tecela') {
        /* Mantém distância variável, recua se Elian encosta, troca de
           lado depois de atirar e mira um pouco à frente do movimento
           (a linha de mira mostra exatamente para onde o orbe vai). */
        var hoverDist = 278 + Math.sin(e.t * 0.9) * 52;
        var hoverX = clamp(px + e.side * hoverDist, 84, W - 84);
        if (adx < 190) hoverX = clamp(e.x + (e.x < px ? -1 : 1) * 240, 84, W - 84);
        if (Math.abs(hoverX - e.x) > 8) {
          e.x += (hoverX > e.x ? 1 : -1) * e.speed * (adx < 190 ? 1.5 : 1) * dt;
        }
        e.y = GROUND - 108 + Math.sin(e.t * 2.1) * 10;
        e.aimX = clamp(px + pvx * 0.22, 40, W - 40);
        e.shootT -= dt;
        if (e.shootT <= 0 && e.born > 0.6) {
          e.shootT = e.shootEvery * (0.9 + Math.random() * 0.25);
          var shots = (S.segment >= 3 || (S.diff && S.diff.id === 'dificil')) ? 2 : 1;
          for (var oi = 0; oi < shots; oi++) {
            var a = Math.atan2(pCenter - (e.y - 6), e.aimX - (e.x + e.dir * 22)) +
              (shots > 1 ? (oi === 0 ? -0.13 : 0.13) : 0);
            S.orbs.push({ x: e.x + e.dir * 22, y: e.y - 6,
              vx: Math.cos(a) * e.orbSpeed, vy: Math.sin(a) * e.orbSpeed,
              life: 5, dmg: e.orbDmg, t: 0 });
          }
          burst(S, e.x + e.dir * 22, e.y - 6, 8, '#b9a7ff', 70, 0);
          sfx(G, 'fagulha');
          if (Math.random() < 0.4) e.side = -e.side; /* reposiciona */
        }
      }

      // separação simples entre sombras (não empilha num ponto só)
      for (var j = 0; j < S.enemies.length; j++) {
        var o = S.enemies[j];
        if (o !== e && !o.dead && Math.abs(o.x - e.x) < 46 && o.type !== 'tecela' && e.type !== 'tecela') {
          e.x += (e.x < o.x ? -1 : 1) * 42 * dt;
        }
      }

      // contato (investida/bote machucam mais que encostar)
      var cy = enemyCenterY(e);
      var touching = e.type === 'tecela'
        ? dist(px, pCenter, e.x, cy) < 48
        : (adx < 44 && pFeet > GROUND - 78);
      if (touching && e.touchCd <= 0 && e.born > 0.5) {
        var hitDmg = e.state === 'dash' ? e.dashDmg
          : e.state === 'lunge' ? Math.round(e.dmg * 1.35) : e.dmg;
        if (damagePlayer(G, S, hitDmg, e.x)) e.touchCd = 0.9;
      }
    }
  }

  /* ---------------- habilidades de Elian ---------------- */
  function nearestTarget(G, S) {
    var px = player(G).x, py = centerY(G, S), best = null, bestD = 470;
    S.enemies.forEach(function (e) {
      if (e.dead) return;
      var d = dist(px, py, e.x, enemyCenterY(e));
      if (d < bestD) { bestD = d; best = { x: e.x, y: enemyCenterY(e) }; }
    });
    if (S.boss && S.boss.active && !S.boss.shield) {
      var bd = dist(px, py, S.boss.x, S.boss.y - 95);
      if (bd < bestD) best = { x: S.boss.x, y: S.boss.y - 95 };
    }
    return best;
  }
  function shootFagulha(G, S) {
    if (!has(G, 'fagulha_aprendida')) return false; // core explica (diegético)
    if (S.fagulhaCd > 0 || S.talking || S.dead) return false;
    var sk = skillsOf(G), eff = S.eff || effOf(G);
    var px = player(G).x, py = centerY(G, S) - 6;
    var target = nearestTarget(G, S);
    var baseA = target ? Math.atan2(target.y - py, target.x - px)
      : Math.atan2(-36, playerDir(G) * 640);
    /* Aprendizado: no treino, a PRIMEIRA tentativa sempre apaga (Tomás
       avisa antes) p/ o jogador ver a falha em segurança. Depois vale a
       chance da maestria; no golpe final a história garante o acerto. */
    var scripted = false;
    if (sk && S.phase === 'teste') {
      try { scripted = !sk.prog(G.state).tutorialFizzle; } catch (e) { scripted = false; }
    }
    var roll = sk ? sk.rollCast(G.state, 'fagulha', {
      scriptedFail: scripted, guaranteed: S.phase === 'golpe-final'
    }) : { ok: true, mode: 'ok' };
    if (scripted && sk) {
      try { sk.prog(G.state).tutorialFizzle = true; } catch (e) { /* ok */ }
    }
    var dmg = FAGULHA_DMG * eff.fagulhaDmgMult;
    if (!roll.ok) {
      S.fagulhaCd = S.fagulhaCdMax = 0.55; // custo justo: recarga um tico maior
      if (roll.mode === 'torta') {
        var ta = baseA + (Math.random() < 0.5 ? -1 : 1) * (0.34 + Math.random() * 0.3);
        S.shots.push({ x: px + playerDir(G) * 20, y: py,
          vx: Math.cos(ta) * 360, vy: Math.sin(ta) * 360,
          life: 0.55, t: 0, dmg: Math.round(dmg * 0.4), weak: true });
        sfx(G, 'fagulha');
      } else if (roll.mode === 'estourou') {
        burst(S, px + playerDir(G) * 26, py, 16, '#ffd98a', 130, -20, 'streak');
        ring(S, px + playerDir(G) * 26, py, 44, 260, '#ffb85e', 3);
        var ppE = player(G);
        if (typeof ppE.vx === 'number') ppE.vx -= playerDir(G) * 95; // empurrãozinho, sem dano
      } else { // apagou na mão: brasa caindo e fumaça
        burst(S, px + playerDir(G) * 24, py + 4, 7, '#c98a4a', 36, 90);
      }
      failFeedback(G, S, 'fagulha', roll, px + playerDir(G) * 24, py);
      S.squash = 0.014;
      if (S.onShoot) S.onShoot(false, roll);
      return true;
    }
    S.fagulhaCd = S.fagulhaCdMax = FAGULHA_CD * eff.fagulhaCdMult;
    S.shots.push({ x: px + playerDir(G) * 20, y: py,
      vx: Math.cos(baseA) * 640, vy: Math.sin(baseA) * 640,
      life: 1.1, t: 0, dmg: dmg });
    if (eff.fagulhaDouble) { // Fagulha Gêmea: segunda, menor e desviada
      var ga = baseA + (target && target.x < px ? -0.15 : 0.15);
      S.shots.push({ x: px + playerDir(G) * 20, y: py,
        vx: Math.cos(ga) * 610, vy: Math.sin(ga) * 610,
        life: 1.05, t: 0, dmg: dmg * 0.6, scale: 0.68 });
    }
    burst(S, px + playerDir(G) * 24, py, 7, '#ffd98a', 80, 0, 'streak');
    ring(S, px + playerDir(G) * 26, py, 30, 220, '#ffd98a', 2.5);
    S.squash = -0.012; // impulsão da Fagulha (pose de ataque, sem esticar)
    try { var pp2 = player(G); pp2.squashVel = (pp2.squashVel || 0) - 0.35; } catch (e) {}
    fxLight(G, px + playerDir(G) * 26, py, 90, '#ffd98a');
    sfx(G, 'fagulha');
    masteryToast(G, 'fagulha', roll.levelUp);
    if (S.onShoot) S.onShoot(true, roll);
    return true;
  }
  function castClarao(G, S) {
    if (!has(G, 'clarao_aprendido')) return false; // core explica (diegético)
    if (S.claraoCd > 0 || S.talking || S.dead) return false;
    var sk = skillsOf(G), eff = S.eff || effOf(G);
    var px = player(G).x, py = centerY(G, S);
    /* Na prática com Tomás, o primeiro Clarão sai curto de propósito:
       o jogador aprende a falha sem cerco nenhum em volta. */
    var scripted = false;
    if (sk && S.phase === 'clarao') {
      try { scripted = sk.mastery(G.state, 'clarao').casts === 0; } catch (e) { scripted = false; }
    }
    var roll = sk ? sk.rollCast(G.state, 'clarao', { scriptedFail: scripted })
      : { ok: true, mode: 'ok' };
    var radius = CLARAO_R * eff.claraoRadiusMult * (roll.ok ? 1 : eff.claraoShortFrac);
    var cd = CLARAO_CD * eff.claraoCdMult * (roll.ok ? 1 : 0.5);
    if (!roll.ok && S.phase === 'clarao') cd = Math.min(cd, 1.2); // prática não pune
    S.claraoCd = S.claraoCdMax = cd;
    fxFlash(G, S, '#fff3d6', roll.ok ? 0.42 : 0.16);
    fxShake(G, S, roll.ok ? 7 : 2.5, 0.3);
    if (roll.ok) fxHitStop(G, S, 0.07);
    fxBurst(G, px, py, '#ffe9b0', roll.ok ? 36 : 14);
    fxLight(G, px, py, radius + 80, '#ffe9b0');
    ring(S, px, py, radius + 46, 720, '#fff3d6', roll.ok ? 7 : 4);
    ring(S, px, py, radius + 10, 460, '#ffd98a', 4);
    ring(S, px, py, radius * 0.62, 560, '#ffb85e', 3);
    burst(S, px, py, roll.ok ? 40 : 16, '#ffe9b0', roll.ok ? 300 : 170, -30, 'streak');
    burst(S, px, py, roll.ok ? 22 : 8, '#ffd98a', 170, -70);
    S.squash = roll.ok ? -0.018 : 0.01;
    try { var pp3 = player(G); pp3.squashVel = (pp3.squashVel || 0) - 0.45; } catch (e) {}
    sfx(G, roll.ok ? 'clarao' : 'apagar');
    if (!roll.ok) failFeedback(G, S, 'clarao', roll, px, py - 30);
    var hitAny = false;
    S.enemies.slice().forEach(function (e) {
      if (!e.dead && dist(px, py, e.x, enemyCenterY(e)) <= radius + e.r) {
        hitAny = true;
        /* clarão curto não machuca, mas empurra e atordoa um instante:
           no cerco, nunca é um botão inútil */
        damageEnemy(G, S, e,
          roll.ok ? CLARAO_DMG * eff.claraoDmgMult : 0,
          (e.x < px ? -1 : 1) * (roll.ok ? 300 : 130) * eff.claraoPushMult,
          roll.ok ? CLARAO_STUN + eff.claraoStunAdd : 0.6);
      }
    });
    if (hitAny && sk) {
      try { masteryToast(G, 'clarao', sk.recordHit(G.state, 'clarao')); } catch (e) { /* ok */ }
    }
    if (roll.ok && eff.claraoHeal > 0) heal(G, S, eff.claraoHeal, null);
    masteryToast(G, 'clarao', roll.levelUp);
    if (S.onClarao) S.onClarao(hitAny, roll.ok, roll);
    return true;
  }

  function updateCombat(G, S, dt) {
    S.diff = diffOf(G);
    S.eff = effOf(G); // efeitos da árvore p/ este frame
    var rdt = dt;
    // hit-stop / slow-mo locais (se o core já escala, não escala duas vezes)
    S.hitStop = Math.max(0, (S.hitStop || 0) - rdt);
    S.hitStopExt = Math.max(0, (S.hitStopExt || 0) - rdt);
    S.slowT = Math.max(0, (S.slowT || 0) - rdt);
    var scale = 1;
    if (S.hitStop > 0) scale = 0.06;
    else if (S.slowT > 0 && !S.slowExt) scale = S.slowScale || 0.35;
    var sdt = rdt * scale;
    S.fagulhaCd = Math.max(0, S.fagulhaCd - rdt);
    S.claraoCd = Math.max(0, S.claraoCd - rdt);
    if (S.prevFagulhaCd > 0 && S.fagulhaCd <= 0) S.fagulhaReadyPop = 0.28;
    if (S.prevClaraoCd > 0 && S.claraoCd <= 0) S.claraoReadyPop = 0.4;
    S.prevFagulhaCd = S.fagulhaCd; S.prevClaraoCd = S.claraoCd;
    S.fagulhaReadyPop = Math.max(0, S.fagulhaReadyPop - rdt);
    S.claraoReadyPop = Math.max(0, S.claraoReadyPop - rdt);
    S.invuln = Math.max(0, S.invuln - rdt);
    S.hurtFlash = Math.max(0, S.hurtFlash - rdt);
    S.interactLock = Math.max(0, S.interactLock - rdt);
    S.flash = Math.max(0, S.flash - rdt * 1.7);
    S.shake = Math.max(0, S.shake - rdt * 24);
    // Vigília Eterna: o escuro tem teto, a lanterna nunca apaga de vez
    S.dark = lerp(S.dark, Math.min(S.darkTarget, S.eff.darkCap), Math.min(1, rdt * 2.2));
    // letterbox / cartelas / checkpoint / morte
    if (S.letterboxT > 0) { S.letterboxT -= rdt; if (S.letterboxT <= 0) S.letterboxTarget = 0; }
    S.letterbox = lerp(S.letterbox, S.letterboxTarget, Math.min(1, rdt * 3.4));
    if (S.nameCard) { S.nameCard.t += rdt; if (S.nameCard.t >= S.nameCard.life) S.nameCard = null; }
    if (S.memoryFlash) { S.memoryFlash.t += rdt; if (S.memoryFlash.t >= S.memoryFlash.life) S.memoryFlash = null; }
    S.checkpointT = Math.max(0, S.checkpointT - rdt);
    if (S.dead) S.deathT += rdt;
    // lanterna tremulando ao apagar / reacender
    S.lanternFlicker = Math.max(0, S.lanternFlicker - rdt);
    /* apagada ≠ invisível: sobra uma brasa de memória (0.12) que cresce
       a cada memória reacendida — drama mantido, Elian legível */
    var lanternGoal = S.lanternOn ? 1 : Math.min(0.46, 0.12 + (S.memoriesLit || 0) * 0.13);
    if (S.lanternFlicker > 0) {
      lanternGoal *= (Math.sin(S.t * 47) > -0.25 ? 1 : 0.08) * (0.45 + Math.random() * 0.55);
    }
    S.lanternVis = lerp(S.lanternVis, lanternGoal, Math.min(1, rdt * 14));
    // câmera suave p/ parallax + squash/pouso do Elian
    var pp = player(G);
    S.playerX = pp.x;
    S.camX = lerp(S.camX, clamp((pp.x - W / 2) / (W / 2), -1, 1), Math.min(1, rdt * 2.4));
    S.squash = lerp(S.squash, 0, Math.min(1, rdt * 11));
    if (typeof pp.vy === 'number') {
      if (pp.onGround && !S.wasGround && S.prevVy > 300) {
        S.squash = 0.025; // flexão de pouso é pose na arte; aqui só a poeira
        burst(S, pp.x, feetY(G, S) - 2, 8, '#9a8ab8', 70, -8, 'smoke');
      }
      if (!pp.onGround && S.wasGround && pp.vy < -260) S.squash = -0.014;
      S.prevVy = pp.vy; S.wasGround = !!pp.onGround;
    }
    updateAmbient(G, S, rdt);

    if (S.dead) {
      S.deadTimer -= dt;
      var st = G.state || {};
      var coreHandling = st.dead || st.gameOver || st.death || st.overlay || st.paused;
      if (S.deadTimer <= 0 && !coreHandling && st.scene === S.sceneId) {
        // Rede de segurança: se o core não mostrou a tela de queda, retenta daqui.
        setHp(G, maxHpOf(G));
        S.dead = false;
        gotoScene(G, S.checkpointScene);
      }
    }

    var input = G.input || {};
    var pressed = input.pressed || {};
    if (!S.talking && !S.dead) {
      if (input.attack || pressed.attack || freshPending('attack')) {
        if (shootFagulha(G, S)) pending.attack = -9;
      }
      if (pressed.clarao || pressed.special || freshPending('clarao')) {
        if (castClarao(G, S)) pending.clarao = -9;
      }
    } else {
      clearPending();
    }

    // projéteis de luz (cometa com rastro)
    for (var i = S.shots.length - 1; i >= 0; i--) {
      var sh = S.shots[i];
      sh.t = (sh.t || 0) + sdt;
      sh.x += sh.vx * sdt; sh.y += sh.vy * sdt; sh.life -= sdt;
      for (var tr = 0; tr < 3; tr++) {
        S.particles.push({ x: sh.x - sh.vx * 0.014 * tr + (Math.random() - 0.5) * 5,
          y: sh.y - sh.vy * 0.014 * tr + (Math.random() - 0.5) * 5,
          vx: -sh.vx * 0.05, vy: -sh.vy * 0.05 - 16, life: 0.34, maxLife: 0.34,
          color: tr === 0 ? '#fff0bc' : '#ffce6b', kind: 'spark', size: 3.1 - tr * 0.7,
          rot: 0, vr: 0 });
      }
      var consumed = sh.life <= 0 || sh.x < -30 || sh.x > W + 30 || sh.y < -30 || sh.y > H + 30;
      if (!consumed) {
        for (var j = 0; j < S.enemies.length; j++) {
          var e = S.enemies[j];
          if (!e.dead && dist(sh.x, sh.y, e.x, enemyCenterY(e)) <= e.r + 12) {
            damageEnemy(G, S, e, sh.dmg || FAGULHA_DMG, (sh.vx > 0 ? 1 : -1) * 90, 0);
            var skHit = skillsOf(G);
            if (skHit) { try { masteryToast(G, 'fagulha', skHit.recordHit(G.state, 'fagulha')); } catch (err) {} }
            consumed = true; break;
          }
        }
      }
      if (!consumed && S.boss && S.boss.active && S.bossHitTest && S.bossHitTest(sh.x, sh.y)) {
        if (S.onBossHit) S.onBossHit(sh.dmg || FAGULHA_DMG, sh);
        var skBoss = skillsOf(G);
        if (skBoss && S.phase !== 'golpe-final') {
          try { masteryToast(G, 'fagulha', skBoss.recordHit(G.state, 'fagulha')); } catch (err) {}
        }
        consumed = true;
      }
      if (consumed) S.shots.splice(i, 1);
    }

    // orbes das Tecelãs
    var px = player(G).x, py = centerY(G, S);
    for (var k = S.orbs.length - 1; k >= 0; k--) {
      var orb = S.orbs[k];
      orb.t = (orb.t || 0) + sdt;
      if (!S.talking && !S.dead) {
        orb.x += orb.vx * sdt; orb.y += orb.vy * sdt; orb.life -= sdt;
        S.particles.push({ x: orb.x, y: orb.y, vx: -orb.vx * 0.08, vy: -orb.vy * 0.08 - 10,
          life: 0.42, maxLife: 0.42, color: '#8d7bd8', kind: 'smoke', size: 6.5,
          rot: Math.random() * 6.28, vr: 2 });
        if (Math.random() < 0.6) {
          S.particles.push({ x: orb.x, y: orb.y, vx: (Math.random() - 0.5) * 40, vy: -20,
            life: 0.3, maxLife: 0.3, color: '#c9b8ff', kind: 'spark', size: 2, rot: 0, vr: 0 });
        }
      }
      if (orb.life <= 0 || orb.x < -30 || orb.x > W + 30 || orb.y > GROUND + 6) { S.orbs.splice(k, 1); continue; }
      if (dist(orb.x, orb.y, px, py) < 34) {
        damagePlayer(G, S, orb.dmg, orb.x);
        S.orbs.splice(k, 1);
      }
    }

    updateEnemies(G, S, sdt);
    updateParticles(S, Math.max(sdt, rdt * 0.35));
  }

  function drawProjectiles(ctx, S) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    S.shots.forEach(function (sh) {
      var ang = Math.atan2(sh.vy, sh.vx);
      var pulse = (1 + Math.sin((sh.t || 0) * 34) * 0.14) *
        (sh.weak ? 0.55 : (sh.scale || 1)); // torta sai menor e pálida
      var g = ctx.createRadialGradient(sh.x, sh.y, 0, sh.x, sh.y, 30 * pulse);
      g.addColorStop(0, sh.weak ? 'rgba(226,222,205,0.9)' : 'rgba(255,246,214,1)');
      g.addColorStop(0.35, sh.weak ? 'rgba(190,170,140,0.6)' : 'rgba(255,196,84,0.85)');
      g.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sh.x, sh.y, 30 * pulse, 0, 6.283); ctx.fill();
      ctx.save(); ctx.translate(sh.x, sh.y); ctx.rotate(ang);
      var tg = ctx.createLinearGradient(-58, 0, 8, 0);
      tg.addColorStop(0, 'rgba(255,170,70,0)');
      tg.addColorStop(1, 'rgba(255,236,180,0.95)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(-58, 0); ctx.quadraticCurveTo(-20, -8.5 * pulse, 7, 0);
      ctx.quadraticCurveTo(-20, 8.5 * pulse, -58, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath(); ctx.arc(2, 0, 5.6 * pulse, 0, 6.283); ctx.fill();
      ctx.restore();
    });
    S.orbs.forEach(function (orb) {
      var pulse = 1 + Math.sin((orb.t || 0) * 11) * 0.18;
      var g = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, 26 * pulse);
      g.addColorStop(0, 'rgba(236,228,255,0.98)');
      g.addColorStop(0.38, 'rgba(140,110,230,0.85)');
      g.addColorStop(1, 'rgba(90,60,180,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(orb.x, orb.y, 26 * pulse, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#1c1440';
      ctx.beginPath(); ctx.arc(orb.x, orb.y, 6.4 * pulse, 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(210,196,255,0.85)'; ctx.lineWidth = 1.8;
      for (var i = 0; i < 3; i++) {
        var a = (orb.t || 0) * 4.6 + i * 2.09;
        var sx = orb.x + Math.cos(a) * 15 * pulse, sy = orb.y + Math.sin(a) * 15 * pulse;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 6); ctx.lineTo(sx + 4.4, sy + 4); ctx.lineTo(sx - 4.4, sy + 4);
        ctx.closePath(); ctx.stroke();
      }
    });
    ctx.restore();
  }

  /* ---------------- desenho: fundos ---------------- */
  function skyGradient(ctx, stops) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function drawStars(ctx, t, alpha, cam) {
    if (alpha <= 0.01) return;
    ctx.save();
    STARS.forEach(function (s) {
      var x = ((s.x - (cam || 0) * 9) % W + W) % W;
      ctx.globalAlpha = alpha * (0.4 + 0.6 * Math.pow(Math.abs(Math.sin(t * 0.9 + s.p)), 2));
      ctx.fillStyle = '#e8ecff';
      ctx.beginPath(); ctx.arc(x, s.y, s.s, 0, 6.283); ctx.fill();
      if (s.s > 1.9) { // brilho em cruz nas maiores
        ctx.globalAlpha *= 0.5;
        ctx.fillRect(x - 5, s.y - 0.7, 10, 1.4);
        ctx.fillRect(x - 0.7, s.y - 5, 1.4, 10);
      }
    });
    // estrela cadente a cada ~9s
    var cyc = (t % 9) / 9;
    if (alpha > 0.5 && cyc < 0.07) {
      var k = cyc / 0.07;
      var sx = 180 + k * 420, sy = 52 + k * 120;
      var g = ctx.createLinearGradient(sx - 90, sy - 26, sx, sy);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(255,255,255,' + (0.85 * Math.sin(k * Math.PI)) + ')');
      ctx.strokeStyle = g; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx - 90, sy - 26); ctx.lineTo(sx, sy); ctx.stroke();
    }
    ctx.restore();
  }
  function drawClouds(ctx, t, alpha, tint, cam) {
    if (alpha <= 0.01) return;
    ctx.save();
    for (var i = 0; i < 6; i++) {
      var speed = 7 + i * 3.2;
      var x = ((i * 263 + t * speed - (cam || 0) * (14 + i * 5)) % (W + 420) + W + 420) % (W + 420) - 210;
      var y = 44 + (i % 3) * 52 + Math.sin(t * 0.24 + i * 1.8) * 5;
      var wdt = 130 + (i % 3) * 62;
      ctx.fillStyle = tint;
      ctx.globalAlpha = alpha * (0.5 + (i % 3) * 0.18);
      for (var j = 0; j < 4; j++) {
        ctx.beginPath();
        ctx.ellipse(x + (j - 1.5) * wdt * 0.3, y + Math.sin(j * 1.7 + i) * 7,
          wdt * (0.34 - Math.abs(j - 1.5) * 0.055), 17 + (j % 2) * 7, 0, 0, 6.283);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  function drawMoon(ctx, x, y, r) {
    ctx.save();
    var g = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 3.2);
    g.addColorStop(0, 'rgba(220,228,255,0.35)'); g.addColorStop(1, 'rgba(220,228,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#eef1ff'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(180,190,225,0.5)';
    ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.2, r * 0.18, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.35, y + r * 0.3, r * 0.13, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  function mountainLayer(ctx, baseY, amp, color, seed, offset, rim) {
    var r = seeded(seed);
    var peaks = [];
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(-220, baseY);
    var x = -220;
    while (x < W + 220) {
      var peakX = x + 70 + r() * 120;
      var peakY = baseY - amp * (0.45 + r() * 0.75);
      ctx.lineTo(peakX, peakY);
      peaks.push([peakX, peakY]);
      x = peakX + 60 + r() * 110;
      ctx.lineTo(x, baseY - amp * (0.12 + r() * 0.25));
    }
    ctx.lineTo(W + 220, baseY); ctx.closePath();
    ctx.save();
    ctx.translate(offset || 0, 0);
    ctx.fill();
    if (rim) { // luz da lua / do amanhecer beijando os picos
      ctx.strokeStyle = rim; ctx.lineWidth = 2;
      peaks.forEach(function (pk) {
        ctx.beginPath();
        ctx.moveTo(pk[0] - 17, pk[1] + 19);
        ctx.lineTo(pk[0], pk[1]);
        ctx.lineTo(pk[0] + 13, pk[1] + 15);
        ctx.stroke();
        ctx.fillStyle = 'rgba(235,240,255,0.5)';
        ctx.beginPath();
        ctx.moveTo(pk[0] - 8, pk[1] + 9); ctx.lineTo(pk[0], pk[1]); ctx.lineTo(pk[0] + 7, pk[1] + 8);
        ctx.lineTo(pk[0] + 2, pk[1] + 6); ctx.lineTo(pk[0] - 3, pk[1] + 8);
        ctx.closePath(); ctx.fill();
      });
    }
    ctx.restore();
  }
  function pine(ctx, x, baseY, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - 3, baseY - h * 0.16, 6, h * 0.16);
    for (var i = 0; i < 3; i++) {
      var wdt = h * (0.42 - i * 0.1), y = baseY - h * (0.14 + i * 0.27);
      ctx.beginPath();
      ctx.moveTo(x - wdt / 2, y); ctx.lineTo(x + wdt / 2, y); ctx.lineTo(x, y - h * 0.4);
      ctx.closePath(); ctx.fill();
    }
  }
  function drawGround(ctx, color, pathColor, t, seedShift) {
    ctx.fillStyle = color; ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = pathColor;
    ctx.beginPath();
    ctx.moveTo(0, GROUND + 26);
    ctx.bezierCurveTo(W * 0.3, GROUND + 8, W * 0.65, GROUND + 40, W, GROUND + 18);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    var edge = ctx.createLinearGradient(0, 0, W, 0);
    edge.addColorStop(0, 'rgba(255,230,180,0.04)');
    edge.addColorStop(0.5, 'rgba(255,230,180,0.22)');
    edge.addColorStop(1, 'rgba(255,230,180,0.04)');
    ctx.strokeStyle = edge; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, GROUND + 1); ctx.lineTo(W, GROUND + 1); ctx.stroke();
    // pedras do caminho
    var rs = seeded(4711 + (seedShift || 0));
    for (var si = 0; si < 22; si++) {
      var sx2 = rs() * W, sy2 = GROUND + 14 + rs() * 46, sw = 7 + rs() * 15;
      ctx.fillStyle = 'rgba(200,205,235,' + (0.05 + rs() * 0.09) + ')';
      ctx.beginPath(); ctx.ellipse(sx2, sy2, sw, sw * 0.34, 0, 0, 6.283); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(160,200,160,0.35)'; ctx.lineWidth = 1.6;
    GRASS.forEach(function (g) {
      var x = (g.x + (seedShift || 0)) % W;
      var sway = Math.sin(t * 1.6 + g.p) * 2;
      ctx.beginPath(); ctx.moveTo(x, GROUND + 4);
      ctx.quadraticCurveTo(x + sway, GROUND - g.h * 0.6, x + sway * 1.6, GROUND - g.h);
      ctx.stroke();
    });
  }
  function drawPlatforms(ctx, platforms, stoneColor, mossColor, t, lanternX) {
    platforms.forEach(function (pl, idx) {
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath(); ctx.ellipse(pl.x + pl.w / 2, GROUND + 7, pl.w * 0.46, 7, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = stoneColor;
      ctx.beginPath();
      ctx.moveTo(pl.x, pl.y);
      ctx.lineTo(pl.x + pl.w, pl.y);
      ctx.lineTo(pl.x + pl.w - 14, pl.y + 20);
      ctx.lineTo(pl.x + 18, pl.y + 24);
      ctx.closePath(); ctx.fill();
      // rachaduras e raízes penduradas balançando
      ctx.strokeStyle = 'rgba(8,10,28,0.55)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pl.x + pl.w * 0.3, pl.y + 3); ctx.lineTo(pl.x + pl.w * 0.38, pl.y + 15);
      ctx.moveTo(pl.x + pl.w * 0.68, pl.y + 3); ctx.lineTo(pl.x + pl.w * 0.62, pl.y + 13);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(46,74,62,0.85)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      for (var i = 0; i < 4; i++) {
        var rx = pl.x + 18 + i * (pl.w - 36) / 3;
        var sway = Math.sin((t || 0) * 1.5 + idx * 2 + i * 1.6) * 4;
        ctx.beginPath(); ctx.moveTo(rx, pl.y + 16);
        ctx.quadraticCurveTo(rx + sway, pl.y + 30, rx + sway * 1.5, pl.y + 40 + (i % 2) * 9);
        ctx.stroke();
      }
      ctx.fillStyle = mossColor;
      ctx.fillRect(pl.x, pl.y - 4, pl.w, 6);
      // borda iluminada: quente perto da lanterna, fria (lua) longe
      var near = lanternX == null ? 0.4 :
        clamp(1 - Math.abs(pl.x + pl.w / 2 - lanternX) / 420, 0, 1);
      var lg = ctx.createLinearGradient(pl.x, 0, pl.x + pl.w, 0);
      lg.addColorStop(0, 'rgba(200,215,255,0.46)');
      lg.addColorStop(0.5, 'rgba(255,214,150,' + (0.40 + near * 0.55) + ')');
      lg.addColorStop(1, 'rgba(200,215,255,0.46)');
      ctx.fillStyle = lg;
      ctx.fillRect(pl.x, pl.y - 5.5, pl.w, 2.6);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(pl.x + 8, pl.y + 5, pl.w - 30, 3);
    });
  }
  function drawFog(ctx, t, alpha, cam) {
    ctx.save();
    for (var i = 0; i < 6; i++) {
      var y = 318 + i * 30;
      var x = (((t * (9 + i * 4.5) + i * 300 - (cam || 0) * (16 + i * 9)) % (W + 480)) + W + 480) % (W + 480) - 240;
      var g = ctx.createRadialGradient(x, y, 10, x, y, 250);
      g.addColorStop(0, 'rgba(190,200,235,' + alpha + ')');
      g.addColorStop(1, 'rgba(190,200,235,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(x, y, 250, 34, 0, 0, 6.283); ctx.fill();
    }
    ctx.restore();
  }
  function backdropImage(ctx, path, alpha) {
    var A = art();
    if (!A || !A.img) return false;
    try {
      var img = A.img(path);
      if (!img || !img.complete || !img.naturalWidth) return false;
      var scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
      var w = img.naturalWidth * scale, h = img.naturalHeight * scale;
      ctx.save(); ctx.globalAlpha = alpha;
      ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
      ctx.restore();
      return true;
    } catch (e) { return false; }
  }
  function drawHouse(ctx, x, baseY, w, h, wall, roof, litWindow, blueDoor) {
    ctx.fillStyle = wall; ctx.fillRect(x, baseY - h, w, h);
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(x - 14, baseY - h); ctx.lineTo(x + w / 2, baseY - h - h * 0.52); ctx.lineTo(x + w + 14, baseY - h);
    ctx.closePath(); ctx.fill();
    // janela
    ctx.fillStyle = litWindow ? '#ffd98a' : '#2c3550';
    ctx.fillRect(x + w * 0.14, baseY - h * 0.72, w * 0.24, h * 0.3);
    ctx.strokeStyle = 'rgba(40,26,18,0.8)'; ctx.lineWidth = 3;
    ctx.strokeRect(x + w * 0.14, baseY - h * 0.72, w * 0.24, h * 0.3);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.26, baseY - h * 0.72); ctx.lineTo(x + w * 0.26, baseY - h * 0.42);
    ctx.stroke();
    // porta
    ctx.fillStyle = blueDoor ? '#2e5f9e' : '#5a4030';
    ctx.fillRect(x + w * 0.6, baseY - h * 0.58, w * 0.24, h * 0.58);
    ctx.fillStyle = '#e8c877';
    ctx.beginPath(); ctx.arc(x + w * 0.79, baseY - h * 0.3, 3, 0, 6.283); ctx.fill();
  }

  function artRoom(ctx, kind, t, opts) {
    var A = art();
    if (!A || !A.drawRoom) return false;
    try { A.drawRoom(ctx, kind, t, opts || {}); return true; } catch (e) { return false; }
  }
  function artForeground(ctx, kind, t, cam) {
    var A = art();
    if (!A || !A.drawForeground) return;
    try { A.drawForeground(ctx, kind, t, { camX: cam }); } catch (e) {}
  }
  function bgDuskVillage(ctx, t, cam) {
    cam = cam || 0;
    skyGradient(ctx, [[0, '#2c2a55'], [0.45, '#7a4468'], [0.72, '#d97b4f'], [1, '#f2a65a']]);
    drawStars(ctx, t, 0.5, cam);
    drawClouds(ctx, t, 0.30, '#5a3a5e', cam);
    drawClouds(ctx, t * 0.6 + 40, 0.20, '#e8906a', cam);
    // sol se pondo atrás da serra
    var sunY = 392 + Math.min(26, t * 0.55);
    var g = ctx.createRadialGradient(790, sunY, 8, 790, sunY, 190);
    g.addColorStop(0, 'rgba(255,214,140,0.95)'); g.addColorStop(0.25, 'rgba(255,160,80,0.55)');
    g.addColorStop(1, 'rgba(255,140,70,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(790, sunY, 190, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffe3ae'; ctx.beginPath(); ctx.arc(790, sunY, 34, 0, 6.283); ctx.fill();
    backdropImage(ctx, '../game/prologue/art/largo.webp', 0.34);
    mountainLayer(ctx, 452, 210, 'rgba(58,48,92,0.85)', 777, -cam * 14, 'rgba(255,190,140,0.35)');
    mountainLayer(ctx, 472, 130, 'rgba(38,34,66,0.95)', 313, -cam * 26, 'rgba(255,170,120,0.22)');
    TREES.forEach(function (tr) { if (tr.layer === 2) pine(ctx, tr.x - cam * 38, GROUND + 4, tr.h * 0.8, '#1d2340'); });
    drawHouse(ctx, 46, GROUND, 190, 132, '#4a3a4e', '#33263e', true, true);
    drawHouse(ctx, 268, GROUND, 140, 100, '#41324a', '#2c2138', true, false);
    drawGround(ctx, '#241f3d', '#332a4a', t, 0);
    drawFog(ctx, t, 0.08, cam);
  }
  var SERRA_PALETTES = [
    ['#141c44', '#22305e', '#34447a', '#222c56', '#1a2348', '#1e2749', '#2a3460'],
    ['#101736', '#1b2850', '#2a3868', '#1d2750', '#161f42', '#1a2244', '#262f58'],
    ['#0c1330', '#16224a', '#22325e', '#19234a', '#121c3e', '#161f40', '#202a52']
  ];
  function bgSerra(ctx, t, segment, cam, altitude) {
    cam = cam || 0;
    var alt = clamp(altitude == null ? segment : altitude, 1, 3);
    var lo = SERRA_PALETTES[Math.floor(alt) - 1] || SERRA_PALETTES[0];
    var hi = SERRA_PALETTES[Math.min(2, Math.floor(alt))] || lo;
    var fr = alt - Math.floor(alt);
    function pc(i) { return mixColor(lo[i], hi[i], fr); }
    if (artRoom(ctx, 'serra', t, { camX: cam, groundY: GROUND })) {
      // véu de altitude: quanto mais alto, mais fundo o azul da noite
      ctx.fillStyle = 'rgba(6,8,30,' + ((alt - 1) * 0.06) + ')'; // altitude escurece um fio, sem apagar a luta
      ctx.fillRect(0, 0, W, H);
      drawClouds(ctx, t, 0.26, '#1a2248', cam);
      var fxA = 884 - cam * 8, fyA = 232 - alt * 22 + Math.sin(t * 2.3) * 3;
      var flameRA = 34 + alt * 20;
      var gA = ctx.createRadialGradient(fxA, fyA, 2, fxA, fyA, flameRA);
      gA.addColorStop(0, 'rgba(255,220,150,0.9)'); gA.addColorStop(1, 'rgba(255,160,70,0)');
      ctx.fillStyle = gA; ctx.beginPath(); ctx.arc(fxA, fyA, flameRA, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#ffe6b0';
      ctx.beginPath(); ctx.arc(fxA, fyA, 3.4 + alt * 1.1 + Math.sin(t * 7) * 1.2, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(10,14,36,0.9)';
      ctx.fillRect(fxA - 26, fyA + 8, 7, 44); ctx.fillRect(fxA + 19, fyA + 8, 7, 44);
      ctx.fillRect(fxA - 32, fyA + 2, 64, 7);
      drawSerraMarker(ctx, t, segment);
      drawFog(ctx, t, 0.07 + alt * 0.02, cam);
      return;
    }
    skyGradient(ctx, [[0, pc(0)], [0.55, pc(1)], [1, pc(2)]]);
    drawStars(ctx, t, 0.75 + alt * 0.12, cam);
    var moonX = 828 - cam * 10, moonY = 96 - alt * 12, moonR = 26 + alt * 3.4;
    drawMoon(ctx, moonX, moonY, moonR);
    drawClouds(ctx, t, 0.34, '#1a2248', cam);
    drawClouds(ctx, t * 0.55 + 90, 0.22, '#232c56', cam);
    mountainLayer(ctx, 458, 250, pc(3), 900 + segment * 37, -cam * 16, 'rgba(200,212,255,0.30)');
    mountainLayer(ctx, 474, 160, pc(4), 500 + segment * 53, -cam * 30, 'rgba(180,196,255,0.18)');
    // chama distante no santuário: maior e mais perto conforme sobe
    var fx = 884 - cam * 8, fy = 232 - alt * 22 + Math.sin(t * 2.3) * 3;
    var flameR = 34 + alt * 20;
    var g = ctx.createRadialGradient(fx, fy, 2, fx, fy, flameR);
    g.addColorStop(0, 'rgba(255,220,150,0.9)'); g.addColorStop(1, 'rgba(255,160,70,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, flameR, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffe6b0';
    ctx.beginPath(); ctx.arc(fx, fy, 3.4 + alt * 1.1 + Math.sin(t * 7) * 1.2, 0, 6.283); ctx.fill();
    // silhueta do santuário ao longe
    ctx.fillStyle = 'rgba(10,14,36,0.9)';
    ctx.fillRect(fx - 26, fy + 8, 7, 44); ctx.fillRect(fx + 19, fy + 8, 7, 44);
    ctx.fillRect(fx - 32, fy + 2, 64, 7);
    TREES.forEach(function (tr) {
      var x = (tr.x + segment * 173) % (W + 80) - 40;
      if (tr.layer === 0) pine(ctx, x - cam * 34, GROUND + 2, tr.h * 0.62, '#101736');
      else if (tr.layer === 1) pine(ctx, x - cam * 52, GROUND + 6, tr.h * 0.85, '#0b1029');
      else pine(ctx, x - cam * 78, GROUND + 12, tr.h * 1.06, '#070b20');
    });
    drawGround(ctx, pc(5), pc(6), t, segment * 211);
    drawSerraMarker(ctx, t, segment);
    drawFog(ctx, t, 0.10 + alt * 0.035, cam);
  }
  function drawSerraMarker(ctx, t, segment) {
    ctx.fillStyle = '#2a3157';
    ctx.fillRect(52, GROUND - 64, 30, 64);
    ctx.fillStyle = '#39426e';
    ctx.fillRect(48, GROUND - 70, 38, 8);
    ctx.fillStyle = '#ffd98a';
    ctx.font = 'bold 20px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(['I', 'II', 'III'][segment - 1] || '', 67, GROUND - 34);
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.3 * Math.sin(t * 3.2);
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(67, GROUND - 42, 17, 0, 6.283); ctx.stroke();
    ctx.restore();
  }
  function bgSanctuary(ctx, t, flameScale, dark, cam) {
    cam = cam || 0;
    if (artRoom(ctx, 'santuario', t, {
      camX: cam, groundY: GROUND, flameScale: 0.85 + flameScale * 0.8
    })) {
      drawClouds(ctx, t, 0.22, '#161e42', cam);
      if (dark > 0.02) {
        ctx.fillStyle = 'rgba(3,4,16,' + (dark * 0.20) + ')'; // idem: o véu de combate já cuida do drama
        ctx.fillRect(0, 0, W, H);
      }
      // poça de luz da chama
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var poolRA = 150 + flameScale * 130;
      var poolA = ctx.createRadialGradient(480, GROUND + 18, 8, 480, GROUND + 18, poolRA);
      poolA.addColorStop(0, 'rgba(255,205,120,' + (0.18 + flameScale * 0.09) + ')');
      poolA.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = poolA;
      ctx.beginPath(); ctx.ellipse(480, GROUND + 18, poolRA, poolRA * 0.24, 0, 0, 6.283); ctx.fill();
      ctx.restore();
      drawFog(ctx, t, 0.08, cam);
      return;
    }
    skyGradient(ctx, [[0, '#05081c'], [0.6, '#0d1332'], [1, '#1a1f47']]);
    drawStars(ctx, t, 1 - dark * 0.6, cam);
    drawMoon(ctx, 120 - cam * 10, 76, 26);
    drawClouds(ctx, t, 0.30, '#161e42', cam);
    mountainLayer(ctx, 462, 235, '#101736', 4242, -cam * 15, 'rgba(200,212,255,0.26)');
    mountainLayer(ctx, 476, 140, '#0b1029', 1717, -cam * 28);
    // pilares de pedra
    [150, 300, 660, 810].forEach(function (x, i) {
      var h = 210 - (i % 2) * 36;
      ctx.fillStyle = '#232a4e'; ctx.fillRect(x - 21, GROUND - h, 42, h);
      ctx.fillStyle = '#2e3763'; ctx.fillRect(x - 27, GROUND - h - 14, 54, 16);
      ctx.fillStyle = 'rgba(255,217,138,' + (0.25 + 0.2 * Math.sin(t * 2 + i)) + ')';
      ctx.beginPath(); ctx.arc(x, GROUND - h + 44, 5, 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(150,165,220,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, GROUND - h + 60); ctx.lineTo(x, GROUND - 30); ctx.stroke();
    });
    drawGround(ctx, '#121831', '#1c2247', t, 99);
    // poça de luz da chama no chão do santuário
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var poolR = 150 + flameScale * 130;
    var pool = ctx.createRadialGradient(480, GROUND + 18, 8, 480, GROUND + 18, poolR);
    pool.addColorStop(0, 'rgba(255,205,120,' + (0.20 + flameScale * 0.10) + ')');
    pool.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = pool;
    ctx.beginPath(); ctx.ellipse(480, GROUND + 18, poolR, poolR * 0.24, 0, 0, 6.283); ctx.fill();
    ctx.restore();
    // círculo de runas
    ctx.save();
    ctx.strokeStyle = 'rgba(255,205,120,' + (0.35 + 0.25 * Math.sin(t * 2.4)) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(480, GROUND + 26, 330, 42, 0, 0, 6.283); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,175,240,0.30)';
    ctx.beginPath(); ctx.ellipse(480, GROUND + 26, 268, 32, 0, 0, 6.283); ctx.stroke();
    for (var i = 0; i < 7; i++) {
      var a = i / 7 * Math.PI * 2 + t * 0.08;
      var rx = 480 + Math.cos(a) * 330, ry = GROUND + 26 + Math.sin(a) * 42;
      ctx.fillStyle = 'rgba(255,217,138,0.85)';
      ctx.beginPath(); ctx.arc(rx, ry, 4, 0, 6.283); ctx.fill();
    }
    ctx.restore();
    // altar e a Chama da Vigília
    ctx.fillStyle = '#2a3157';
    ctx.beginPath();
    ctx.moveTo(438, GROUND); ctx.lineTo(452, GROUND - 58); ctx.lineTo(508, GROUND - 58); ctx.lineTo(522, GROUND);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#39426e'; ctx.fillRect(442, GROUND - 70, 76, 14);
    drawFlameAt(ctx, 480, GROUND - 70, flameScale, t);
    drawFog(ctx, t, 0.11, cam);
  }
  function bgDawnVillage(ctx, t, dawn, cam) {
    dawn = dawn == null ? 0.72 : clamp(dawn, 0, 1);
    cam = cam || 0;
    var e = easeInOut(dawn);
    skyGradient(ctx, [
      [0, mixColor('#141c44', '#4a6a9e', e)],
      [0.45, mixColor('#4a3462', '#e08a6b', e)],
      [0.75, mixColor('#8a4a52', '#f7bc72', e)],
      [1, mixColor('#c97a52', '#ffe3ae', e)]
    ]);
    drawStars(ctx, t, 0.55 * (1 - e), cam);
    drawClouds(ctx, t, 0.26, mixColor('#2c2a52', '#f2c49a', e), cam);
    var sunX = 812 - cam * 10, sunY = lerp(448, 318, e);
    // raios do sol nascendo
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.globalCompositeOperation = 'lighter';
    for (var ri = 0; ri < 12; ri++) {
      var ra = ri / 12 * Math.PI * 2 + t * 0.018;
      var rl = (120 + (ri % 2) * 70) * (0.35 + e * 0.85);
      var rg = ctx.createLinearGradient(0, 0, Math.cos(ra) * rl, Math.sin(ra) * rl);
      rg.addColorStop(0, 'rgba(255,226,160,' + (0.20 * e + 0.03) + ')');
      rg.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.strokeStyle = rg; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(Math.cos(ra) * 30, Math.sin(ra) * 30);
      ctx.lineTo(Math.cos(ra) * rl, Math.sin(ra) * rl); ctx.stroke();
    }
    ctx.restore();
    var g = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 250);
    g.addColorStop(0, 'rgba(255,238,190,0.98)'); g.addColorStop(0.3, 'rgba(255,196,116,0.55)');
    g.addColorStop(1, 'rgba(255,180,100,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sunX, sunY, 250, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(sunX, sunY, 30 + e * 9, 0, 6.283); ctx.fill();
    backdropImage(ctx, '../game/prologue/art/largo.webp', 0.30 + e * 0.18);
    mountainLayer(ctx, 456, 190, 'rgba(84,70,104,0.8)', 777, -cam * 14, 'rgba(255,214,160,' + (0.18 + e * 0.4) + ')');
    mountainLayer(ctx, 474, 115, 'rgba(64,54,88,0.92)', 313, -cam * 26, 'rgba(255,200,150,' + (0.12 + e * 0.3) + ')');
    drawHouse(ctx, 60, GROUND, 205, 142, '#6b4a52', '#4a3040', true, true);
    drawHouse(ctx, 640, GROUND, 150, 106, '#5f4356', '#3f2c42', true, false);
    // poço
    ctx.fillStyle = '#4c4266'; ctx.fillRect(452, GROUND - 44, 74, 44);
    ctx.fillStyle = '#372f4e'; ctx.fillRect(446, GROUND - 52, 86, 10);
    ctx.strokeStyle = '#2c2544'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(460, GROUND - 52); ctx.lineTo(460, GROUND - 104);
    ctx.moveTo(518, GROUND - 52); ctx.lineTo(518, GROUND - 104); ctx.stroke();
    ctx.fillStyle = '#4a3040';
    ctx.beginPath(); ctx.moveTo(448, GROUND - 104); ctx.lineTo(489, GROUND - 130); ctx.lineTo(530, GROUND - 104);
    ctx.closePath(); ctx.fill();
    // véu dourado sobre a vila conforme o sol sobe
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var veil = ctx.createLinearGradient(0, 200, 0, H);
    veil.addColorStop(0, 'rgba(255,205,130,0)');
    veil.addColorStop(1, 'rgba(255,190,110,' + (0.05 + e * 0.16) + ')');
    ctx.fillStyle = veil; ctx.fillRect(0, 200, W, H - 200);
    ctx.restore();
    drawGround(ctx, mixColor('#2c2644', '#4a3c58', e), mixColor('#3a3050', '#5e4c66', e), t, 40);
    // pássaros do amanhecer
    ctx.strokeStyle = 'rgba(40,32,60,0.75)'; ctx.lineWidth = 2.4;
    for (var i = 0; i < 5; i++) {
      var bx = ((t * 26 + i * 190) % (W + 120)) - 60;
      var by = 96 + i * 22 + Math.sin(t * 2 + i) * 6;
      var flap = Math.sin(t * 9 + i * 1.7) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 11, by - flap); ctx.quadraticCurveTo(bx, by + 4, bx, by);
      ctx.quadraticCurveTo(bx, by + 4, bx + 11, by - flap);
      ctx.stroke();
    }
  }

  /* ---------------- desenho: personagens ---------------- */
  function drawFlameAt(ctx, x, y, s, t) {
    var A = art();
    if (A && A.drawFlame) {
      try { A.drawFlame(ctx, x, y, s, t); return; } catch (e) {}
    }
    ctx.save();
    var g = ctx.createRadialGradient(x, y - 18 * s, 2, x, y - 18 * s, 90 * s);
    g.addColorStop(0, 'rgba(255,226,160,0.85)'); g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 18 * s, 90 * s, 0, 6.283); ctx.fill();
    for (var i = 0; i < 3; i++) {
      var hgt = (46 - i * 11) * s * (1 + Math.sin(t * 9 + i * 2) * 0.12);
      var wid = (17 - i * 4.5) * s;
      ctx.fillStyle = ['#ff9a3c', '#ffc85e', '#fff0bc'][i];
      ctx.beginPath();
      ctx.moveTo(x - wid, y);
      ctx.quadraticCurveTo(x - wid, y - hgt * 0.55, x + Math.sin(t * 7 + i) * 4 * s, y - hgt);
      ctx.quadraticCurveTo(x + wid, y - hgt * 0.55, x + wid, y);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function proceduralBoy(ctx, x, feet, dir, t, moving, scale) {
    scale = scale || 1;
    ctx.save(); ctx.translate(x, feet); ctx.scale(dir * scale, scale);
    var step = moving ? Math.sin(t * 13) * 9 : 0;
    var bob = moving ? Math.abs(Math.sin(t * 13)) * -3 : Math.sin(t * 2.2) * 1.2;
    ctx.strokeStyle = '#4a3a30'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(step, -2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(-step, -2); ctx.stroke();
    ctx.fillStyle = '#e8dcc4'; ctx.fillRect(-11, -66 + bob, 22, 34);      // camisa
    ctx.fillStyle = '#7a5a3a'; ctx.fillRect(-11, -66 + bob, 8, 34);       // colete
    ctx.fillRect(3, -66 + bob, 8, 34);
    ctx.strokeStyle = '#e8b48c'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(6, -60 + bob); ctx.lineTo(17, -42 + bob - step * 0.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, -60 + bob); ctx.lineTo(-15, -44 + bob + step * 0.4); ctx.stroke();
    ctx.fillStyle = '#f0c09a'; ctx.beginPath(); ctx.arc(1, -78 + bob, 12, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#8a4f2c';
    ctx.beginPath(); ctx.arc(0, -83 + bob, 12.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillRect(-12, -86 + bob, 25, 7);
    ctx.fillStyle = '#33241c'; ctx.beginPath(); ctx.arc(7, -77 + bob, 1.8, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  function drawBoyAt(G, ctx, S, t) {
    if (S.hidePlayer) return;
    var p = player(G);
    var feet = feetY(G, S);
    var moving = Math.abs(p.vx || 0) > 12 || !!(G.input && (G.input.left || G.input.right));
    var airH = clamp((GROUND - feet) / 190, 0, 1);
    ctx.save();
    // invencibilidade piscante + anel de luz ao redor (piso de alfa:
    // piscar não pode fazer o boneco sumir no meio da luta)
    if (S.invuln > 0) {
      if (Math.floor(t * 16) % 2 === 0) ctx.globalAlpha = 0.58;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,233,176,' + (0.35 + 0.3 * Math.sin(t * 18)) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(p.x, feet - 52, 34, 58, 0, 0, 6.283); ctx.stroke();
      ctx.restore();
    }
    // sombra no chão encolhe com a altura do pulo
    ctx.fillStyle = 'rgba(0,0,0,' + (0.38 - airH * 0.2) + ')';
    ctx.beginPath();
    ctx.ellipse(p.x, Math.min(GROUND, feet) + 5, 24 * (1 - airH * 0.45), 6 * (1 - airH * 0.4), 0, 0, 6.283);
    ctx.fill();
    // poeira dos pés correndo
    if (moving && p.onGround && Math.random() < 0.3) {
      S.particles.push({ x: p.x - playerDir(G) * 12, y: feet - 2, vx: -playerDir(G) * 26,
        vy: -12 - Math.random() * 14, life: 0.45, maxLife: 0.45, color: '#8a7ab8',
        kind: 'smoke', size: 4.5, rot: Math.random() * 6.28, vr: 1 });
    }
    var A = art(), drew = false;
    if (A && A.drawBoy) {
      try {
        var action = !p.onGround ? 'jump'
          : (moving ? (Math.abs(p.vx || 0) > 330 ? 'run' : 'walk') : 'idle');
        if (p.anim === 'run' || p.anim === 'walk' || p.anim === 'jump' || p.anim === 'idle') action = p.anim === 'fall' ? 'jump' : p.anim;
        var frame = typeof p.frame === 'number' ? p.frame
          : (moving ? Math.floor(t * 11) % 6 : Math.floor(t * 2) % 6);
        A.drawBoy(ctx, p.x, p.y, playerDir(G), frame, {
          action: action, anim: action, t: t, moving: moving, onGround: p.onGround,
          vx: p.vx, vy: p.vy, lantern: false, lit: S.lanternVis > 0.25,
          hurt: S.hurtFlash > 0.3,
          squash: clamp((typeof p.squash === 'number' ? p.squash : 0) + S.squash * 0.6, -0.03, 0.03),
          alpha: ctx.globalAlpha
        });
        drew = true;
      } catch (e) {}
    }
    if (!drew) proceduralBoy(ctx, p.x, feet, playerDir(G), t, moving, 1);
    ctx.restore();
    // lanterna balançando com o passo, brilho conforme lanternVis
    var swing = Math.sin(t * (moving ? 9.5 : 3.2)) * (moving ? 4.5 : 1.6);
    var lx = p.x + playerDir(G) * 28 + swing * 0.4;
    var ly = feet - 47 + Math.abs(swing) * 0.55;
    S.lanternX = lx; S.lanternY = ly;
    /* luz própria do Elian (sempre, mesmo de lanterna apagada: brilho de
       memória) + lanterna bem mais ampla/forte quando acesa. As luzes do
       core são desenhadas DEPOIS do véu de escuridão da cena. */
    fxLight(G, p.x, feet - 56, 132, '#ffe2b0', 0.10 + 0.05 * S.lanternVis);
    if (S.lanternVis > 0.04) fxLight(G, lx, ly, 165 + 185 * S.lanternVis, '#ffc46e', 0.44 * S.lanternVis);
    drawLantern(ctx, lx, ly, S.lanternVis > 0.06, t, S.lanternVis);
  }
  function drawLantern(ctx, x, y, on, t, vis) {
    vis = vis == null ? (on ? 1 : 0) : clamp(vis, 0, 1);
    ctx.save();
    if (vis > 0.03) {
      var flick = 1 + Math.sin(t * 11) * 0.05 + Math.sin(t * 23) * 0.03;
      var R = (70 + 205 * vis) * flick;
      var g = ctx.createRadialGradient(x, y, 4, x, y, R);
      g.addColorStop(0, 'rgba(255,228,168,' + (0.22 * vis) + ')');
      g.addColorStop(0.45, 'rgba(255,186,96,' + (0.12 * vis) + ')');
      g.addColorStop(1, 'rgba(255,160,70,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, 6.283); ctx.fill();
      // raiozinhos de luz da lanterna
      ctx.strokeStyle = 'rgba(255,220,150,' + (0.13 * vis) + ')';
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (var i = 0; i < 6; i++) {
        var a = i / 6 * Math.PI * 2 + t * 0.35;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20);
        ctx.lineTo(x + Math.cos(a) * (38 + Math.sin(t * 7 + i * 2) * 7),
                   y + Math.sin(a) * (38 + Math.sin(t * 7 + i * 2) * 7));
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.strokeStyle = '#3a2c1e'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(x, y - 13, 6, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#4a3826'; ctx.fillRect(x - 9, y - 13, 18, 5);
    /* vidro apagado ainda lê como objeto (azul-luar + contorno claro):
       na fase da lanterna apagada dá pra ver onde ela está na mão dele */
    ctx.fillStyle = vis > 0.25 ? '#ffd98a' : (vis > 0.05 ? '#c08d4e' : '#5a6c96');
    ctx.fillRect(x - 8, y - 8, 16, 19);
    ctx.strokeStyle = vis > 0.05 ? '#33261a' : 'rgba(205,220,255,0.85)';
    ctx.lineWidth = 2; ctx.strokeRect(x - 8, y - 8, 16, 19);
    if (vis > 0.05) drawFlameAt(ctx, x, y + 9, 0.34 * (0.4 + vis * 0.6), t);
    ctx.fillStyle = '#4a3826'; ctx.fillRect(x - 9, y + 11, 18, 4);
    ctx.restore();
  }
  function proceduralGrandpa(ctx, x, feet, dir, t) {
    ctx.save(); ctx.translate(x, feet); ctx.scale(dir, 1);
    var bob = Math.sin(t * 1.8) * 1.1;
    ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(20, -52); ctx.lineTo(24, 0); ctx.stroke(); // cajado
    ctx.fillStyle = '#4e5a6e'; ctx.fillRect(-13, -78 + bob, 26, 78);       // manto
    ctx.fillStyle = '#5f6d84'; ctx.fillRect(-13, -78 + bob, 10, 78);
    ctx.strokeStyle = '#e0aa84'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(8, -70 + bob); ctx.lineTo(20, -54 + bob); ctx.stroke();
    ctx.fillStyle = '#eec39e'; ctx.beginPath(); ctx.arc(1, -92 + bob, 13, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#e8e4da';
    ctx.beginPath(); ctx.moveTo(-9, -86 + bob); ctx.lineTo(12, -86 + bob); ctx.lineTo(4, -58 + bob); ctx.closePath(); ctx.fill(); // barba
    ctx.beginPath(); ctx.arc(0, -99 + bob, 13, Math.PI, 0); ctx.fill();   // cabelo
    ctx.fillStyle = '#33241c'; ctx.beginPath(); ctx.arc(7, -92 + bob, 1.8, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  function drawGrandpaAt(ctx, x, feet, dir, t) {
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(x, feet + 5, 26, 6, 0, 0, 6.283); ctx.fill();
    var A = art();
    if (A && A.drawGrandpa) {
      try { A.drawGrandpa(ctx, x, feet, dir, Math.floor(t * 2.4) % 6, { t: t, lantern: true, lit: true }); return; } catch (e) {}
    }
    proceduralGrandpa(ctx, x, feet, dir, t);
  }
  function drawMartaAt(ctx, x, feet, dir, t) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x, feet + 5, 24, 6, 0, 0, 6.283); ctx.fill();
    var A = art();
    if (A && A.drawMarta) {
      try { A.drawMarta(ctx, x, feet, dir, Math.floor(t * 2.4) % 6, { t: t }); return; } catch (e) {}
    }
    ctx.save(); ctx.translate(x, feet); ctx.scale(dir, 1);
    var bob = Math.sin(t * 2) * 1;
    ctx.fillStyle = '#8a4a5e';
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(-10, -62 + bob); ctx.lineTo(10, -62 + bob); ctx.lineTo(17, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8dcc4'; ctx.fillRect(-9, -62 + bob, 18, 26); // avental
    ctx.fillStyle = '#f0c09a'; ctx.beginPath(); ctx.arc(0, -76 + bob, 12, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#5a3a2c';
    ctx.beginPath(); ctx.arc(0, -82 + bob, 12.5, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.arc(-10, -88 + bob, 6, 0, 6.283); ctx.fill(); // coque
    ctx.fillStyle = '#33241c'; ctx.beginPath(); ctx.arc(6, -75 + bob, 1.8, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  function drawPiu(ctx, x, y, t, dir) {
    var flap = Math.sin(t * 16) * 7;
    ctx.save(); ctx.translate(x, y); ctx.scale(dir || 1, 1);
    ctx.fillStyle = '#7ab5d9';
    ctx.beginPath(); ctx.ellipse(0, 0, 13, 9, -0.25, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#a8d4ee';
    ctx.beginPath(); ctx.ellipse(2, 3, 8, 5.5, -0.25, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#5e9cc4';
    ctx.beginPath(); ctx.moveTo(-3, -2); ctx.lineTo(-16, -9 - flap); ctx.lineTo(-13, 3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-11, 2); ctx.lineTo(-23, 7); ctx.lineTo(-12, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7ab5d9'; ctx.beginPath(); ctx.arc(10, -6, 7, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#e8a33c';
    ctx.beginPath(); ctx.moveTo(16, -7); ctx.lineTo(23, -4.5); ctx.lineTo(16, -2.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#22303c'; ctx.beginPath(); ctx.arc(12, -7.5, 1.9, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  /* ---------------- desenho: Sombras ---------------- */
  function proceduralShadow(ctx, e, t) {
    var cy = enemyCenterY(e);
    ctx.save(); ctx.translate(e.x, e.y); ctx.scale(e.dir, 1);
    var wob = Math.sin(t * 6 + e.t * 3) * 3;
    var body = e.flash > 0 ? '#cfc4ff' : '#2c2158';
    var rim = e.flash > 0 ? '#ffffff' : 'rgba(185,165,255,0.9)';
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(0, 5, e.r, 7, 0, 0, 6.283); ctx.fill();
    if (e.type === 'rastejante') {
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(-38, 0);
      ctx.quadraticCurveTo(-40, -34 + wob, -12, -42 + wob);
      ctx.quadraticCurveTo(16, -50 + wob, 34, -30);
      ctx.quadraticCurveTo(44, -12, 38, 0);
      for (var i = 0; i < 6; i++) ctx.lineTo(30 - i * 12, -4 - (i % 2) * 6);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rim; ctx.lineWidth = 2; ctx.stroke();
      // garras
      ctx.strokeStyle = body; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(26, -12); ctx.lineTo(44, -4 + wob); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-24, -10); ctx.lineTo(-42, -3 - wob); ctx.stroke();
    } else if (e.type === 'investidora') {
      var lean = e.state === 'telegraph' ? -8 + Math.sin(t * 40) * 2.4 : (e.state === 'dash' ? 16 : 4);
      ctx.translate(lean, 0);
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(-26, 0);
      ctx.quadraticCurveTo(-34, -58, -6, -82 + wob);
      ctx.quadraticCurveTo(22, -96 + wob, 32, -66);
      ctx.quadraticCurveTo(38, -30, 26, 0);
      for (var j = 0; j < 4; j++) ctx.lineTo(16 - j * 12, -6 - (j % 2) * 7);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rim; ctx.lineWidth = 2; ctx.stroke();
      // chifre de investida
      ctx.fillStyle = e.state === 'telegraph' ? '#ff7a6b' : '#3a2c6e';
      ctx.beginPath(); ctx.moveTo(24, -78 + wob); ctx.lineTo(58, -64 + wob); ctx.lineTo(26, -56 + wob);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = body; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(14, -40); ctx.lineTo(36, -18 + wob); ctx.stroke();
    } else { // tecelã flutuante
      ctx.translate(0, -e.y + cy); // origem no centro
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(-24, 34);
      ctx.quadraticCurveTo(-30, -26, 0, -40 + wob);
      ctx.quadraticCurveTo(30, -26, 24, 34);
      for (var k = 0; k < 5; k++) ctx.lineTo(16 - k * 8, 24 - (k % 2) * 9);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rim; ctx.lineWidth = 2; ctx.stroke();
      // fios da tecelã
      ctx.strokeStyle = 'rgba(180,160,255,0.65)'; ctx.lineWidth = 1.6;
      for (var f = 0; f < 4; f++) {
        ctx.beginPath();
        ctx.moveTo(-18 + f * 12, 26);
        ctx.quadraticCurveTo(-26 + f * 16 + Math.sin(t * 3 + f) * 6, 52, -14 + f * 10, 74);
        ctx.stroke();
      }
      // orbe carregando (telegrafa o tiro)
      if (e.shootT < 0.55 && e.stun <= 0) {
        var pr = 6 + (0.55 - e.shootT) * 22;
        var g = ctx.createRadialGradient(20, -6, 1, 20, -6, pr + 12);
        g.addColorStop(0, 'rgba(230,220,255,0.95)'); g.addColorStop(1, 'rgba(130,100,230,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(20, -6, pr + 12, 0, 6.283); ctx.fill();
      }
    }
    // olhos
    var eyeY = e.type === 'rastejante' ? -30 + wob : (e.type === 'investidora' ? -70 + wob : -22 + wob);
    var eyeX = e.type === 'tecela' ? 6 : 14;
    var eyeColor = e.stun > 0 ? '#ffd98a' : (e.state === 'telegraph' ? '#ff5a4a' : '#c9b8ff');
    ctx.fillStyle = eyeColor;
    ctx.beginPath(); ctx.ellipse(eyeX, eyeY, 4.6, 6.4, 0.2, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(eyeX - 13, eyeY + 1, 3.6, 5.2, 0.2, 0, 6.283); ctx.fill();
    if (e.stun > 0) {
      ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('✦ ✦', 0, eyeY - 26 + Math.sin(t * 6) * 3);
    }
    ctx.restore();
  }
  function enemyScale(e) {
    var born = easeBack(clamp(e.born / 0.45, 0, 1));       // nasce do portal crescendo
    var hit = 1 + (e.hitT > 0 ? Math.sin((e.hitT / 0.22) * Math.PI) * 0.13 : 0);
    var tele = (e.type === 'investidora' && e.state === 'telegraph') ? 1 + Math.sin(e.t * 42) * 0.035 : 1;
    return Math.max(0.05, born) * hit * tele;
  }
  function drawEnemy(ctx, e, t, S) {
    var shakeX = (e.type === 'investidora' && e.state === 'telegraph') ? Math.sin(t * 55) * 2.6 : 0;
    // telegrafia da investida/bote: faixa vermelha pulsante + chevrons
    if ((e.type === 'investidora' && e.state === 'telegraph') ||
        (e.type === 'rastejante' && e.state === 'lungeTele')) {
      var teleLen = e.type === 'investidora' ? 340 : 150;
      ctx.save();
      var pulse = 0.4 + 0.45 * Math.abs(Math.sin(t * 13));
      var grad = ctx.createLinearGradient(e.x, 0, e.x + e.dashDir * teleLen, 0);
      grad.addColorStop(0, 'rgba(255,80,64,' + pulse + ')');
      grad.addColorStop(1, 'rgba(255,80,64,0.02)');
      ctx.fillStyle = grad;
      ctx.fillRect(Math.min(e.x, e.x + e.dashDir * teleLen), GROUND - 13, teleLen, 11);
      ctx.strokeStyle = 'rgba(255,120,100,' + pulse + ')';
      ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      for (var ci = 0; ci < 4; ci++) {
        var cx = e.x + e.dashDir * (56 + ci * 66 + ((t * 190) % 66));
        if (Math.abs(cx - e.x) > teleLen) continue;
        ctx.beginPath();
        ctx.moveTo(cx - e.dashDir * 9, GROUND - 24);
        ctx.lineTo(cx + e.dashDir * 5, GROUND - 15);
        ctx.lineTo(cx - e.dashDir * 9, GROUND - 6);
        ctx.stroke();
      }
      ctx.fillStyle = '#ff6a5c';
      ctx.font = 'bold 26px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('!', e.x, enemyCenterY(e) - 78 + Math.sin(t * 16) * 3);
      ctx.restore();
    }
    // telegrafia da Tecelã: linha de mira fina até o Elian
    if (e.type === 'tecela' && e.shootT < 0.55 && e.stun <= 0 && S) {
      ctx.save();
      ctx.strokeStyle = 'rgba(185,167,255,' + (0.16 + 0.3 * (0.55 - e.shootT) / 0.55) + ')';
      ctx.lineWidth = 1.8; ctx.setLineDash([5, 8]);
      ctx.lineDashOffset = -t * 46;
      ctx.beginPath();
      ctx.moveTo(e.x + e.dir * 22, e.y - 6);
      ctx.lineTo(e.aimX == null ? S.playerX : e.aimX, GROUND - 50);
      ctx.stroke();
      ctx.restore();
    }
    var A = art(), drew = false;
    if (A && A.drawShadow) {
      try {
        A.drawShadow(ctx, e.type, e.x + shakeX, e.y, t + e.t, clamp(e.hp / e.maxHp, 0, 1), {
          dir: e.dir, flash: e.flash > 0, alpha: clamp(e.born / 0.35, 0, 1),
          scale: enemyScale(e), telegraph: e.state === 'telegraph',
          state: e.state, stun: e.stun > 0, t: t + e.t, maxHp: e.maxHp
        });
        drew = true;
      } catch (err) {}
    }
    if (!drew) {
      ctx.save();
      ctx.translate(e.x + shakeX, e.y);
      ctx.scale(enemyScale(e), enemyScale(e));
      ctx.translate(-e.x, -e.y);
      proceduralShadow(ctx, e, t);
      ctx.restore();
    }
    // flash branco do acerto (por cima de qualquer arte)
    if (e.flash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(e.flash / 0.18, 0, 1) * 0.75;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(e.x, enemyCenterY(e), e.r * 1.05, e.r * (e.type === 'tecela' ? 1.7 : 1.15), 0, 0, 6.283);
      ctx.fill();
      ctx.restore();
    }
    if (e.stun > 0) {
      ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'center';
      var stunY = enemyCenterY(e) - (e.type === 'tecela' ? 96 : 72);
      for (var si = 0; si < 3; si++) {
        var sa = t * 4.4 + si * 2.09;
        ctx.fillText('✦', e.x + Math.cos(sa) * 24, stunY + Math.sin(sa) * 6);
      }
    }
    // barra de vida animada (fantasma branco do dano recente)
    if (e.hp < e.maxHp && e.born > 0.3) {
      var w = 54, y = enemyCenterY(e) - (e.type === 'tecela' ? 104 : 84);
      ctx.fillStyle = 'rgba(10,8,26,0.75)';
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(e.x - w / 2, y, w, 7, 3.5); ctx.fill(); }
      else ctx.fillRect(e.x - w / 2, y, w, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(e.x - w / 2 + 1, y + 1, (w - 2) * clamp((e.hpShown == null ? e.hp : e.hpShown) / e.maxHp, 0, 1), 5);
      ctx.fillStyle = '#b9a7ff';
      ctx.fillRect(e.x - w / 2 + 1, y + 1, (w - 2) * clamp(Math.max(0, e.hp) / e.maxHp, 0, 1), 5);
    }
  }
  // silhuetas dissolvendo / afterimages da investida
  function drawGhosts(ctx, S) {
    if (!S.ghosts.length) return;
    var A = art();
    S.ghosts.forEach(function (gh) {
      var k = gh.t / gh.life;
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.42;
      var rise = k * 26, spread = 1 + k * 0.35;
      if (A && A.drawShadow) {
        try {
          A.drawShadow(ctx, gh.kind, gh.x, gh.y - rise, S.t, null, {
            dir: gh.dir, scale: (gh.scale || 1) * spread, alpha: (1 - k) * 0.42
          });
          ctx.restore();
          return;
        } catch (e) {}
      }
      ctx.fillStyle = '#2c2158';
      ctx.beginPath();
      ctx.ellipse(gh.x, gh.y - rise - 42 * (gh.scale || 1), 36 * spread * (gh.scale || 1),
        48 * (gh.scale || 1), 0, 0, 6.283);
      ctx.fill();
      ctx.restore();
    });
  }
  /* Olhos + silhueta brilhando ATRAVÉS do véu de escuridão (desenhado
     depois dele): fora do foco da lanterna a Sombra continua legível —
     contorno violeta suave + olhos grandes. Na fase 3 (lanterna
     apagada) o chefão é silhueta/olhos, nunca breu ilegível. */
  function drawEyesOverlay(ctx, S, t) {
    if (S.dark < 0.16) return;
    var k = clamp((S.dark - 0.35) / 0.55, 0, 1); // silhueta só ganha força no escuro de verdade
    ctx.save();
    function silhouette(x, y, rx, ry) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(120,96,220,' + (0.03 + 0.06 * k) + ')';
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(196,178,255,' + (0.16 + 0.34 * k) + ')';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.283); ctx.stroke();
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';
    function eyes(x, y, gap, r, color) {
      ctx.fillStyle = color;
      ctx.shadowColor = color; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.ellipse(x - gap, y, r, r * 1.3, 0, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + gap, y, r, r * 1.3, 0, 0, 6.283); ctx.fill();
      ctx.shadowBlur = 0;
    }
    S.enemies.forEach(function (e) {
      var dims = e.type === 'tecela' ? [38, 84] :
        e.type === 'investidora' ? [60, 54] : [48, 36];
      var sc = enemyScale(e);
      silhouette(e.x, enemyCenterY(e) - (e.type === 'tecela' ? 8 : 2),
        dims[0] * sc, dims[1] * sc);
      var blink = Math.sin(t * 0.9 + e.t * 2) > 0.97 ? 0.15 : 1;
      var col = e.state === 'telegraph' ? '#ff5a4a' : (e.type === 'tecela' ? '#b8a6ff' : '#ffd76a');
      eyes(e.x + e.dir * 12, enemyCenterY(e) - 8, 8.5, 3.8 * blink, col);
    });
    if (S.boss && S.boss.active) {
      var b = S.boss, bs = b.scale || 0.92;
      silhouette(b.x, b.y - 132 * bs, 98 * bs, 142 * bs);
      var open = b.eyesOpen == null ? 1 : b.eyesOpen;
      if (open > 0.05) eyes(b.x, b.y - 212 * bs, 26, 7.2 * open, '#ffe08a');
      if (open > 0.45) eyes(b.x, b.y - 182 * bs, 15, 5 * open, '#ff8a6a');
      if (open > 0.8) eyes(b.x, b.y - 152 * bs, 34, 3.6 * open, '#c9b8ff');
    }
    ctx.restore();
  }

  /* ---------------- HUD de habilidades + escuridão ---------------- */
  function drawAbilityHud(G, ctx, S, t) {
    var fagulhaKnown = has(G, 'fagulha_aprendida');
    var claraoKnown = has(G, 'clarao_aprendido');
    UI.claraoBtn = claraoKnown ? { x: 896, y: 252, r: 33 } : null;
    UI.onClarao = claraoKnown ? function () {} : null;
    if (!fagulhaKnown && !claraoKnown) return; // sem poderes, sem botões
    var sk = skillsOf(G);
    function masteryTag(spell, x, y) {
      if (!sk) return;
      try {
        var m = sk.mastery(G.state, spell);
        var fail = Math.round(sk.failChance(G.state, spell) * 100);
        ctx.font = 'bold 10.5px sans-serif';
        ctx.fillStyle = fail >= 20 ? '#ffb08a' : (fail >= 8 ? '#ffd98a' : '#a8e6a1');
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('✦'.repeat(m.level + 1) + ' falha ' + fail + '%', x, y);
      } catch (e) { /* HUD nunca quebra */ }
    }
    ctx.save();
    if (fagulhaKnown) {
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(14,12,36,0.88)';
    ctx.beginPath(); ctx.arc(896, 168, 27, 0, 6.283); ctx.fill();
    ctx.strokeStyle = S.fagulhaCd <= 0 ? '#ffd98a' : 'rgba(255,217,138,0.60)';
    ctx.lineWidth = 2.4; ctx.stroke();
    if (S.fagulhaCd > 0) {
      ctx.fillStyle = 'rgba(10,8,26,0.66)';
      ctx.beginPath(); ctx.moveTo(896, 168);
      ctx.arc(896, 168, 27, -Math.PI / 2, -Math.PI / 2 + (S.fagulhaCd / (S.fagulhaCdMax || FAGULHA_CD)) * Math.PI * 2);
      ctx.closePath(); ctx.fill();
    }
    ctx.font = '21px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('⚔', 896, 169);
    ctx.font = 'bold 11px sans-serif'; ctx.fillStyle = '#e8e2ff';
    ctx.fillText('J/F', 896, 205);
    masteryTag('fagulha', 896, 219);
    }
    // Clarão (botão ✨ tocável)
    if (claraoKnown) {
      var ready = S.claraoCd <= 0;
      var pulse = (ready ? 1 + Math.sin(t * 5) * 0.05 : 1) *
        (1 + easeBack(clamp(S.claraoReadyPop / 0.4, 0, 1)) * (S.claraoReadyPop > 0 ? 0.22 : 0));
      if (ready) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,233,176,' + (0.35 + 0.3 * Math.sin(t * 5)) + ')';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(896, 252, 38 + Math.sin(t * 5) * 3, 0, 6.283); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = ready ? 'rgba(96,66,18,0.92)' : 'rgba(14,12,36,0.88)';
      ctx.beginPath(); ctx.arc(896, 252, 33 * pulse, 0, 6.283); ctx.fill();
      ctx.strokeStyle = ready ? '#ffe9b0' : 'rgba(255,233,176,0.60)';
      ctx.lineWidth = 2.6; ctx.stroke();
      if (!ready) {
        ctx.fillStyle = 'rgba(10,8,26,0.66)';
        ctx.beginPath(); ctx.moveTo(896, 252);
        ctx.arc(896, 252, 33, -Math.PI / 2, -Math.PI / 2 + (S.claraoCd / (S.claraoCdMax || CLARAO_CD)) * Math.PI * 2);
        ctx.closePath(); ctx.fill();
        ctx.font = 'bold 15px sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText(Math.ceil(S.claraoCd), 896, 253);
      } else {
        ctx.font = '25px sans-serif';
        ctx.fillText('✨', 896, 253);
      }
      ctx.font = 'bold 11px sans-serif'; ctx.fillStyle = '#e8e2ff';
      ctx.fillText('L', 896, 296);
      masteryTag('clarao', 896, 310);
    }
    ctx.restore();
  }
  function drawDarkness(G, ctx, S) {
    var lowHp = !S.dead && getHp(G) > 0 && getHp(G) <= 28 && S.phase !== 'finalizado';
    if (S.dark <= 0.01 && S.hurtFlash <= 0 && S.flash <= 0 && !lowHp && !S.dead && S.slowT <= 0) return;
    ctx.save();
    if (S.dark > 0.01) {
      var lx = S.lanternX == null ? player(G).x : S.lanternX;
      var ly = S.lanternY == null ? centerY(G, S) : S.lanternY;
      var flick = 1 + Math.sin(S.t * 11) * 0.025 + Math.sin(S.t * 23) * 0.015;
      /* Véu de escuridão com PISO de legibilidade (feedback do Jean:
         "na luta a luz nem dá pra ver o boneco"). Antes: raio 148–520
         encolhendo p/ 74px com a lanterna apagada e borda a 97% de
         preto — serra trecho III e fase 3 viravam breu. Agora o
         círculo é bem maior, o mínimo é 190px e a borda fecha em
         62% no escuro máximo: drama noturno sem apagar personagens,
         plataformas e inimigos (olhos/silhueta vêm por cima). */
      var lanternMult = (S.eff || effOf(G)).lanternRadiusMult; // Pavio Longo
      var radius = (lerp(640, 300, Math.pow(S.dark, 0.85)) +
        (S.memoriesLit || 0) * 70) * (0.55 + S.lanternVis * 0.45) * flick * lanternMult;
      radius = Math.max(radius, (190 + (S.memoriesLit || 0) * 46) * lanternMult);
      var g = ctx.createRadialGradient(lx, ly, radius * 0.22, lx, ly, radius * 1.55);
      g.addColorStop(0, 'rgba(4,6,20,0)');
      g.addColorStop(0.45, 'rgba(4,6,20,' + (0.16 * S.dark) + ')');
      g.addColorStop(0.75, 'rgba(4,6,22,' + (0.44 * S.dark) + ')');
      g.addColorStop(1, 'rgba(3,4,18,' + (0.62 * S.dark) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      /* calor dentro do círculo: lanterna acesa esquenta forte; apagada,
         sobra o calor de memória ao redor do Elian (nunca zero) */
      ctx.globalCompositeOperation = 'lighter';
      var warm = ctx.createRadialGradient(lx, ly, 4, lx, ly, radius * 0.95);
      warm.addColorStop(0, 'rgba(255,205,125,' + (0.07 + 0.07 * S.lanternVis) + ')');
      warm.addColorStop(1, 'rgba(255,180,95,0)');
      ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }
    // slow-mo: vinheta azulada nas bordas
    if (S.slowT > 0) {
      var sg = ctx.createRadialGradient(W / 2, H / 2, H * 0.36, W / 2, H / 2, H * 0.82);
      sg.addColorStop(0, 'rgba(40,60,140,0)');
      sg.addColorStop(1, 'rgba(30,44,120,' + clamp(S.slowT, 0, 0.5) * 0.55 + ')');
      ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
    }
    if (S.hurtFlash > 0 || lowHp) {
      var pulse = S.hurtFlash > 0
        ? S.hurtFlash * (0.85 + 0.3 * Math.sin(S.t * 26))
        : 0.16 + 0.13 * Math.sin(S.t * 5.2); // coração batendo com pouca vida
      var hg = ctx.createRadialGradient(W / 2, H / 2, H * 0.30, W / 2, H / 2, H * 0.80);
      hg.addColorStop(0, 'rgba(205,36,28,0)');
      hg.addColorStop(0.75, 'rgba(205,36,28,' + (pulse * 0.45) + ')');
      hg.addColorStop(1, 'rgba(170,22,20,' + pulse + ')');
      ctx.fillStyle = hg; ctx.fillRect(0, 0, W, H);
    }
    if (S.flash > 0) {
      ctx.fillStyle = rgba(S.flashColor || '#ffe9b0', clamp(S.flash, 0, 1) * 0.72);
      ctx.fillRect(0, 0, W, H);
    }
    if (S.dead) { // fade dramático da queda (o core mostra o texto)
      var dk = clamp(S.deathT / 1.6, 0, 1);
      ctx.fillStyle = 'rgba(4,2,10,' + (easeInOut(dk) * 0.82) + ')';
      ctx.fillRect(0, 0, W, H);
      var lx2 = S.lanternX == null ? player(G).x : S.lanternX;
      var ly2 = S.lanternY == null ? centerY(G, S) : S.lanternY;
      var dying = ctx.createRadialGradient(lx2, ly2, 2, lx2, ly2, 120 * (1 - dk) + 14);
      dying.addColorStop(0, 'rgba(255,220,160,' + (0.75 * (1 - dk)) + ')');
      dying.addColorStop(1, 'rgba(255,180,95,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = dying; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }
  // chama do checkpoint acendendo + anel no chão
  function drawCheckpointFx(ctx, S) {
    if (S.checkpointT <= 0) return;
    var k = 1 - S.checkpointT / 1.6;
    var x = S.checkpointX;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var a = Math.sin(clamp(k, 0, 1) * Math.PI);
    var g = ctx.createRadialGradient(x, GROUND - 46, 4, x, GROUND - 46, 130);
    g.addColorStop(0, 'rgba(255,226,168,' + (0.55 * a) + ')');
    g.addColorStop(1, 'rgba(255,180,95,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, GROUND - 46, 130, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,138,' + (0.8 * a) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, GROUND + 6, 30 + easeOut(k) * 120, 8 + easeOut(k) * 26, 0, 0, 6.283);
    ctx.stroke();
    ctx.restore();
    drawFlameAt(ctx, x, GROUND - 8, 0.5 + easeBack(clamp(k * 1.6, 0, 1)) * 0.9, S.t);
  }
  function lightCheckpoint(G, S, x) {
    S.checkpointT = 1.6;
    S.checkpointX = x;
    burst(S, x, GROUND - 40, 26, '#ffd98a', 110, -110);
    ring(S, x, GROUND - 30, 150, 320, '#ffd98a', 4);
    spawnFloat(S, x, GROUND - 128, '✦ ponto de luz', '#ffe9b0', 17);
    fxLight(G, x, GROUND - 46, 190, '#ffd98a');
    sfx(G, 'sino');
  }
  function promptBubble(ctx, x, y, text, t) {
    var bob = Math.sin(t * 4) * 3;
    ctx.save();
    ctx.font = 'bold 15px sans-serif';
    var w = ctx.measureText(text).width + 26;
    /* clamp em espaço de tela via core: não corta na borda */
    try {
      var Gc = window.Game;
      if (Gc && Gc.labelPos && Gc.screenToWorld) {
        var pos = Gc.labelPos(x, y + bob, w, 34, 10);
        var wp = Gc.screenToWorld(pos.x, pos.y);
        x = wp.x; y = wp.y - bob;
      }
    } catch (e) {}
    ctx.fillStyle = 'rgba(14,12,34,0.88)';
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - w / 2, y - 20 + bob, w, 34, 10);
    else ctx.rect(x - w / 2, y - 20 + bob, w, 34);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(14,12,34,0.88)';
    ctx.beginPath();
    ctx.moveTo(x - 7, y + 13 + bob); ctx.lineTo(x + 7, y + 13 + bob); ctx.lineTo(x, y + 24 + bob);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,138,0.65)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x - 7, y + 14 + bob); ctx.lineTo(x, y + 24 + bob);
    ctx.lineTo(x + 7, y + 14 + bob); ctx.stroke();
    ctx.fillStyle = '#fff3d6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y - 2 + bob);
    ctx.restore();
  }
  function applyShake(ctx, S) {
    if (S.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake * 0.6);
    }
  }

  /* ================================================================
     CENA: cap2-inicio — entardecer, partida e tutorial da Lanterna
     ================================================================ */
  var inicioState = null;
  var sceneInicio = {
    manualPlayer: true, grade: 'entardecer', ambient: ['folhas', 'vagalumes'],
    groundY: GROUND,
    platforms: [],
    objectiveTarget: function (G) {
      var S = inicioState;
      if (!S || S.talking) return null;
      if (S.phase === 'seguir') return { x: 852, y: GROUND - 130, label: 'Trilha da serra' };
      if (S.phase === 'teste') return null; // treino da Fagulha: sem seta
      return null;
    },
    enter: function (G) {
      ensurePointer();
      var S = inicioState = newState();
      S.sceneId = 'cap2-inicio';
      S.checkpointScene = 'cap2-inicio';
      S.phase = 'intro';
      S.ambientKind = 'entardecer';
      S.dark = 0.3; S.darkTarget = 0.24;
      S.letterbox = 1; S.letterboxTarget = 1; S.letterboxT = 2.6;
      S.nameCard = { title: 'A Chama da Serra', sub: 'C A P Í T U L O   I I', t: 0, life: 3.6 };
      fxAmbient(G, 'entardecer');
      S.tomasX = 430; S.tomasDir = -1; S.piuT = 0; S.shotDone = false;
      S.treinoOk = 0; S.treinoFalhou = false;
      if (G.state) { G.state.chapter = 2; G.state.showHp = false; }
      // começo do capítulo: zera o progresso do cap. 2 (replay/retry limpos)
      flag(G, 'cap2_iniciado', true);
      flag(G, 'lanterna_recebida', true);
      flag(G, 'cap2_trecho', 1);
      /* Elian começa SEM poderes: Fagulha/Clarão são aprendidos em cena
         (treino instável aqui, Clarão na serra). A árvore/maestria em
         flags.prog NÃO é zerada — replay não perde o que já acendeu. */
      flag(G, 'fagulha_aprendida', false);
      flag(G, 'fagulha_treino_ok', false);
      flag(G, 'clarao_aprendido', false);
      flag(G, 'trecho_limpo_1', false);
      flag(G, 'trecho_limpo_2', false);
      flag(G, 'trecho_limpo_3', false);
      flag(G, 'santuario_entrou', false);
      flag(G, 'lanterna_reacendida_chefe', false);
      flag(G, 'fagulhas_memoria', 0);
      flag(G, 'memoria_fagulha_1', false);
      flag(G, 'memoria_fagulha_2', false);
      flag(G, 'memoria_fagulha_3', false);
      flag(G, 'serra_concluida', false);
      flag(G, 'chamador_derrotado', false);
      flag(G, 'chama_reacendida', false);
      flag(G, 'memoria_broa', false);
      flag(G, 'memoria_trovao', false);
      flag(G, 'memoria_piu', false);
      flag(G, 'jogo_concluido', false);
      flag(G, 'final_visto', false);
      setHp(G, maxHpOf(G));
      spawnPlayer(G, 200, 1);
      music(G, 'noite');
      objective(G, 'Capítulo II — A Chama da Serra');
      checkpoint(G, 'cap2-inicio');
      S.onShoot = function (ok) {
        if (S.phase !== 'teste' || S.shotDone) return;
        if (!ok) {
          if (!S.treinoFalhou) {
            S.treinoFalhou = true;
            setTimeout(function () {
              if (inicioState !== S || S.phase !== 'teste' || S.shotDone) return;
              say(G, S, [
                { who: 'Elian', text: 'Apagou! Eu fiz errado, vô?' },
                { who: 'Tomás', text: 'Fez igualzinho a todo guardião na primeira vez — inclusive eu, e a sua avó. A fagulha apaga, sai torta, estoura cedo… e cada tentativa firma a mão. Sem raiva, passarinho: raiva apaga. Lembrança acende.' },
                { who: 'Tomás', text: 'De novo. Pensa na broa quentinha, no Piu no teu dedo… e solta. Quero ver três acesas no ar.' }
              ], function () {
                objective(G, 'Treino da Fagulha: acerte 3 no ar (' + S.treinoOk + '/3) — se apagar, tenta de novo');
              });
            }, 650);
          }
          return;
        }
        S.treinoOk++;
        if (S.treinoOk < 3) {
          objective(G, 'Treino da Fagulha: acerte 3 no ar (' + S.treinoOk + '/3) — se apagar, tenta de novo');
          spawnFloat(S, player(G).x, feetY(G, S) - 130, S.treinoOk + '/3 ✦', '#ffe9b0', 20);
          return;
        }
        S.shotDone = true;
        flag(G, 'fagulha_treino_ok', true);
        saveGame(G);
        setTimeout(function () {
          if (inicioState !== S) return;
          say(G, S, [
            { who: 'Tomás', text: 'Isso! Três acesas. Viu? A Fagulha não é raiva, passarinho. É lembrança acesa. As Sombras não suportam ser lembradas do que já foram.' },
            { who: 'Tomás', text: 'Ela ainda vai falhar lá em cima — mão de nove anos, né. Mas cada memória que você guardar firma um nó na tua constelação. Fecha os olhos e lembra: tecla H, ou o botão 🌟. É a tua Árvore de Habilidades.' },
            { who: 'Elian', text: 'E se elas chamarem com a sua voz de novo, vô?' },
            { who: 'Tomás', text: 'Aí você lembra do aviso: quem conhece a casa bate na porta. Voz que chama do escuro, a gente não responde de primeira. Nunca.' },
            { who: 'Tomás', text: 'Vem. A trilha da serra espera — e o Piu já foi na frente, o exibido.' }
          ], function () {
            S.phase = 'seguir';
            objective(G, 'Siga Tomás pela trilha da serra → (árvore de habilidades: H)');
          });
        }, 450);
      };
      say(G, S, [
        { who: 'Narrador', text: 'O entardecer caía sobre Brumavale quando Elian contou tudo: o silêncio do largo, a sombra atrás do poço, a voz igualzinha à do avô chamando “passarinho”.' },
        { who: 'Tomás', text: 'Você fez bem em não responder. E fez melhor ainda em me contar. Tem coisa que criança nenhuma devia carregar sozinha… mas tem chama que só acende na mão de quem ela escolhe.' },
        { who: 'Elian', text: 'A chama da serra, vô? Aquela que tremeu?' },
        { who: 'Tomás', text: 'Uma das Sete Chamas da Vigília. Sua avó Lúcia guardou essa chama antes de mim. Hoje ela está fraca — e algo do outro lado do Véu aprendeu o seu apelido.' },
        { who: 'Tomás', text: 'Toma. A Lanterna da Vigília. Ela não queima a mão de quem guarda; ela responde à memória. Onde a luz dela toca, a Sombra lembra que já foi gente — e recua.' },
        { who: 'Elian', text: 'Ela tá… quentinha. Parece coração.' },
        { who: 'Tomás', text: 'É porque reconheceu você. Mas escuta bem: a lanterna é dela — a tua luz ainda não existe, Elian. Poder de guardião não nasce pronto; se aprende, errando.' },
        { who: 'Tomás', text: 'O primeiro feitiço chama Fagulha: pensa numa lembrança boa, aponta… e solta. Só que a primeira de todo guardião apaga na mão. A tua também vai. E tá tudo bem.' },
        { who: 'Elian', text: 'Vai apagar? Então pra quê tentar, vô?' },
        { who: 'Tomás', text: 'Pra segunda. E pra terceira. Testa aí, no ar mesmo: tecla J ou F — no celular, o botão ⚔. Sem medo, passarinho.' }
      ], function () {
        flag(G, 'fagulha_aprendida', true);
        S.phase = 'teste';
        objective(G, 'Treino da Fagulha: acerte 3 no ar (0/3) — J/F ou ⚔');
        toast(G, 'Fagulha instável aprendida! Ela pode apagar no começo — é normal.');
      });
    },
    exit: function () { UI.claraoBtn = null; UI.onClarao = null; UI.onTap = null; },
    update: function (G, dt) {
      var S = inicioState; if (!S) return;
      S.t += dt; S.piuT += dt;
      updateCombat(G, S, dt);
      var p = player(G);
      p.x = clamp(p.x, 40, 892);
      if (S.phase === 'seguir' && !S.talking) {
        if (S.tomasX < 796) { S.tomasX += 92 * dt; S.tomasDir = 1; }
        if (p.x > 770 && S.tomasX >= 780) {
          S.phase = 'partida';
          say(G, S, [
            { who: 'Tomás', text: 'Daqui pra cima a noite é mais noite, Elian. Fica perto da luz — da minha e da sua.' },
            { who: 'Elian', text: 'Tô com medo, vô.' },
            { who: 'Tomás', text: 'Eu também, passarinho. Medo não é vergonha. Vergonha é deixar a chama apagar sem tentar. Segura minha mão… e vamos.' },
            { who: 'Narrador', text: 'E os dois subiram a trilha, uma lanterna velha e uma lanterna nova, enquanto Brumavale acendia as janelas lá embaixo.' }
          ], function () {
            objective(G, 'Suba a trilha da serra');
            fadeTo(G, function () { gotoScene(G, 'cap2-serra'); });
          });
        }
      }
      // falar com Tomás de novo: dica curta
      if (!S.talking && S.phase !== 'partida' && Math.abs(p.x - S.tomasX) < 62 && actionPressed(G, S)) {
        var hint = S.phase === 'teste'
          ? 'Três acesas no ar, passarinho: J ou F, ou o botão ⚔. Se apagar, respira e tenta de novo — errar também ensina.'
          : 'Fica perto da luz, Elian. E lembra: voz do escuro não se responde de primeira.';
        say(G, S, [{ who: 'Tomás', text: hint }], function () {});
      } else {
        actionPressed(G, S); // mantém a borda do botão atualizada
      }
    },
    draw: function (G, ctx) {
      var S = inicioState; if (!S) return;
      ctx.save(); applyShake(ctx, S);
      bgDuskVillage(ctx, S.t, S.camX);
      // trilha subindo à direita
      ctx.fillStyle = 'rgba(255,214,150,0.16)';
      ctx.beginPath();
      ctx.moveTo(700, GROUND + 30); ctx.lineTo(960, GROUND - 66); ctx.lineTo(960, GROUND + 40); ctx.closePath(); ctx.fill();
      drawGrandpaAt(ctx, S.tomasX, GROUND, S.tomasDir, S.t);
      drawBoyAt(G, ctx, S, S.t);
      // Piu rondando
      var piuX = 560 + Math.sin(S.piuT * 0.55) * 190;
      var piuY = 210 + Math.sin(S.piuT * 1.7) * 34;
      drawPiu(ctx, piuX, piuY, S.t, Math.cos(S.piuT * 0.55) >= 0 ? 1 : -1);
      drawProjectiles(ctx, S);
      drawParticles(ctx, S);
      if (!S.talking && S.phase === 'teste') {
        promptBubble(ctx, player(G).x, feetY(G, S) - 128,
          '⚔  J/F — Fagulha (' + (S.treinoOk || 0) + '/3)', S.t);
      } else if (!S.talking && S.phase === 'seguir') {
        promptBubble(ctx, 852, GROUND - 120, 'trilha da serra →', S.t);
      }
      drawDarkness(G, ctx, S);
      drawNameCard(ctx, S);
      ctx.restore();
      drawLetterbox(ctx, S);
      drawAbilityHud(G, ctx, S, S.t);
    }
  };

  /* ================================================================
     CENA: cap2-serra — caminho noturno em 3 trechos
     ================================================================ */
  var SERRA_PLATFORMS = [
    { x: 168, y: 398, w: 156 },
    { x: 404, y: 346, w: 156 },
    { x: 640, y: 398, w: 156 }
  ];
  var MEMORIA_TEXTOS = [
    'Uma fagulha de memória: Lúcia rindo na cozinha, farinha no nariz, dizendo que broa boa é broa dividida.',
    'Uma fagulha de memória: Tomás jovem, de guarda na serra, assobiando para não dormir — e a chama assobiando de volta.',
    'Uma fagulha de memória: o Piu pousando no seu dedo pela primeira vez, leve que nem pensamento bom.'
  ];
  var serraState = null;

  function serraSetupSegment(G, S, segment) {
    S.segment = segment;
    S.enemies = []; S.shots = []; S.orbs = [];
    S.waveIndex = 0; S.spawnQueue = []; S.spawnTimer = 0;
    S.gateOpen = false; S.phase = 'intro'; S.claraoPracticed = false;
    S.tomasX = segment === 3 ? 120 : 168;
    S.tomasDir = 1;
    var memX = [246, 482, 718][segment - 1];
    var memY = [352, 300, 352][segment - 1];
    S.coletavel = has(G, 'memoria_fagulha_' + segment) ? null : { x: memX, y: memY, segment: segment };
    flag(G, 'cap2_trecho', segment);
    setHp(G, maxHpOf(G));
    spawnPlayer(G, 96, 1);
    checkpoint(G, 'cap2-serra');
    S.ambientKind = 'serra';
    S.darkTarget = [0.42, 0.52, 0.62][segment - 1];
    if (!S.altitude || S.altitude < 1) S.altitude = segment;
    S.nameCard = { title: 'Trecho ' + ['I', 'II', 'III'][segment - 1],
      sub: 'A   S E R R A   À   N O I T E', t: 0, life: 2.8 };
    fxAmbient(G, 'serra');
    lightCheckpoint(G, S, 67);
    objective(G, 'Trecho ' + ['I', 'II', 'III'][segment - 1] + ' da serra — siga a trilha →');

    var seenFlag = 'serra_intro_' + segment;
    var intros = {
      1: [
        { who: 'Tomás', text: 'A trilha antiga. Sua avó subia por aqui toda noite de lua cheia, com a lanterna numa mão e broa na outra.' },
        { who: 'Elian', text: 'Broa pra quê, vô?' },
        { who: 'Tomás', text: 'Pra lembrar o caminho de volta, ela dizia. Cheiro de casa guia melhor que mapa. …Shh. Escutou? O mato parou de respirar.' },
        { who: 'Tomás', text: 'Sombras Rastejantes. Elas vêm pelo chão, atrás do calor. Fagulha nelas, passarinho — J/F ou ⚔. E não deixa encostarem!' }
      ],
      2: [
        { who: 'Tomás', text: 'Mais fundo agora. Aqui mora a Investidora: ela mira, abaixa o chifre… e vem que nem trem sem freio.' },
        { who: 'Tomás', text: 'Quando ela tremer e a linha vermelha aparecer no chão, sai da frente — ou usa o Clarão pra empurrar. Depois da investida ela fica tonta: é a sua vez.' },
        { who: 'Elian', text: 'Entendi. Desvia, espera, acende.' },
        { who: 'Tomás', text: 'Isso. Guardou melhor que muito guardião adulto.' }
      ],
      3: [
        { who: 'Tomás', text: 'Último trecho. Cuidado com a Tecelã: ela flutua e tece orbes de escuridão, devagarinhos — mas que machucam.' },
        { who: 'Tomás', text: 'O orbe brilha antes de sair. Desvia, pula, e responde com Fagulha. A chama do santuário já dá pra ver daqui… fraquinha, mas viva.' },
        { who: 'Elian', text: 'A gente chega, vô. A gente chega.' }
      ]
    };
    if (has(G, seenFlag)) {
      toast(G, 'Tomás: “De novo, Elian. Respira. A luz lembra o caminho.”');
      S.phase = 'combate';
      serraStartWaves(G, S);
    } else {
      say(G, S, intros[segment], function () {
        flag(G, seenFlag, true);
        S.phase = 'combate';
        serraStartWaves(G, S);
      });
    }
  }
  /* Ondas com cerco (Sombras dos dois lados) e combinações: trecho I
     ensina o cerco, II mistura investida + flanco, III junta orbes,
     investida e flanco. Difícil soma uma Rastejante na última onda;
     Fácil tira a última Sombra dela. */
  function serraWaves(segment, diff) {
    var waves;
    if (segment === 1) waves = [
      [{ type: 'rastejante', x: 720, delay: 0.4 },
       { type: 'rastejante', x: 180, delay: 1.2 }],
      [{ type: 'rastejante', x: 780, delay: 0.3 },
       { type: 'rastejante', x: 600, delay: 0.9 },
       { type: 'rastejante', x: 160, delay: 2.0 }]
    ];
    else if (segment === 2) waves = [
      [{ type: 'investidora', x: 740, delay: 0.4 },
       { type: 'rastejante', x: 200, delay: 1.4 }],
      [{ type: 'rastejante', x: 640, delay: 0.3 },
       { type: 'investidora', x: 820, delay: 1.0 },
       { type: 'rastejante', x: 180, delay: 2.6 }]
    ];
    else waves = [
      [{ type: 'tecela', x: 720, delay: 0.4 },
       { type: 'rastejante', x: 620, delay: 0.8 },
       { type: 'rastejante', x: 170, delay: 2.2 }],
      [{ type: 'investidora', x: 800, delay: 0.4 },
       { type: 'tecela', x: 300, delay: 1.1 },
       { type: 'rastejante', x: 150, delay: 2.8 }]
    ];
    var extra = diff ? diff.extraWave : 0;
    var last = waves[waves.length - 1];
    if (extra > 0) last.push({ type: 'rastejante', x: 860, delay: 4.0 });
    else if (extra < 0 && last.length > 2) last.pop();
    return waves;
  }
  function serraStartWaves(G, S) {
    S.diff = diffOf(G);
    S.waves = serraWaves(S.segment, S.diff);
    S.waveIndex = 0;
    serraSpawnWave(G, S);
    objective(G, 'Espante as Sombras do trecho ' + ['I', 'II', 'III'][S.segment - 1] + ' — Fagulha: J/F ou ⚔');
  }
  function serraSpawnWave(G, S) {
    var wave = S.waves[S.waveIndex] || [];
    S.spawnQueue = wave.slice();
    S.spawnTimer = 0;
  }
  function serraSegmentCleared(G, S) {
    flag(G, 'trecho_limpo_' + S.segment, true); // ponto de memória (skills.js)
    saveGame(G);
    if (S.segment === 1 && !has(G, 'clarao_aprendido')) {
      S.phase = 'clarao';
      S.tomasX = 300; S.tomasDir = -1;
      say(G, S, [
        { who: 'Elian', text: 'Foram embora… Minha mão tá tremendo, vô.' },
        { who: 'Tomás', text: 'Tremendo e acesa. Escuta, passarinho: quando elas cercarem — e elas vão cercar — a Fagulha não basta. Aí você abre o peito e solta tudo de uma vez.' },
        { who: 'Tomás', text: 'Isso é o Clarão: empurra e atordoa tudo em volta. Custa caro, demora pra voltar — tecla L, ou o botão ✨. Usa só quando precisar.' },
        { who: 'Tomás', text: 'E ó: no começo ele sai curto, fraquinho, que nem bocejo de chama. Não é defeito teu — é aprendizado. Testa agora, com calma: pensa na broa, no Piu, na janela acesa… e solta.' }
      ], function () {
        flag(G, 'clarao_aprendido', true);
        S.claraoCd = 0;
        objective(G, 'Teste o Clarão: L ou botão ✨ (se sair curto, tenta de novo)');
        toast(G, 'Clarão instável aprendido! L ou ✨ — no começo pode sair curto.');
      });
      return;
    }
    if (S.segment === 3) {
      S.phase = 'santuario';
      S.tomasX = 742; S.tomasDir = -1;
      say(G, S, [
        { who: 'Tomás', text: 'Ali. O santuário da chama. …Elian, daqui eu não passo.' },
        { who: 'Elian', text: 'Como assim, vô? A gente veio junto!' },
        { who: 'Tomás', text: 'O círculo de pedra reconhece um guardião por vez. O meu tempo nele acabou; o seu começou quando a lanterna esquentou na sua mão.' },
        { who: 'Tomás', text: 'Eu fico aqui, segurando a trilha e o seu nome. Se ouvir minha voz lá dentro… desconfia. Minha voz de verdade fica aqui fora, torcendo.' },
        { who: 'Elian', text: 'Então eu vou. E volto. Prometo.' },
        { who: 'Tomás', text: 'Volta, passarinho. A broa da janela tá esperando.' }
      ], function () {
        flag(G, 'serra_concluida', true);
        S.gateOpen = true;
        objective(G, 'Entre no santuário da chama →');
        heal(G, S, 35, 'A luz da lanterna te aquece');
      });
      return;
    }
    S.phase = 'limpo';
    S.gateOpen = true;
    smoke(S, 856, GROUND - 120, 26, '#6f5bb5', 60);
    burst(S, 856, GROUND - 110, 30, '#ffd98a', 140, -70);
    ring(S, 856, GROUND - 110, 170, 380, '#ffe9b0', 4);
    sfx(G, 'porta');
    heal(G, S, 25, 'Tomás divide um gole de chá quente');
    objective(G, 'Trecho limpo — siga a trilha →');
    toast(G, 'O caminho abriu. Siga pela trilha →');
  }

  var sceneSerra = {
    manualPlayer: true, grade: 'noite', ambient: ['vagalumes', 'folhas'],
    groundY: GROUND,
    platforms: SERRA_PLATFORMS,
    objectiveTarget: function (G) {
      var S = serraState;
      if (!S || S.talking || S.dead) return null;
      /* combate: sem marcador (não distrair); trecho limpo: saída à direita */
      if (S.gateOpen) return { x: 905, y: GROUND - 140,
        label: S.segment >= 3 ? 'Santuário da chama' : 'Trilha →' };
      return null;
    },
    enter: function (G) {
      ensurePointer();
      var S = serraState = newState();
      S.sceneId = 'cap2-serra';
      S.checkpointScene = 'cap2-serra';
      if (G.state) { G.state.chapter = 2; G.state.showHp = true; }
      flag(G, 'fagulha_aprendida', true);
      music(G, 'noite');
      S.onClarao = function (hitAny, ok) {
        if (S.phase !== 'clarao' || S.claraoPracticed) return;
        if (!ok) {
          if (!S.claraoFalhou) {
            S.claraoFalhou = true;
            setTimeout(function () {
              if (serraState !== S || S.phase !== 'clarao' || S.claraoPracticed) return;
              say(G, S, [
                { who: 'Elian', text: 'Saiu só um brilhinho, vô…' },
                { who: 'Tomás', text: 'Clarão curto. Acontece com todo aprendiz — e mesmo curto ele empurra quem tiver colado em você. Respira fundo, lembra da casa inteira… e solta de novo.' }
              ], function () {
                objective(G, 'Teste o Clarão de novo: L ou botão ✨');
              });
            }, 600);
          }
          return;
        }
        S.claraoPracticed = true;
        setTimeout(function () {
          if (serraState !== S) return;
          say(G, S, [
            { who: 'Tomás', text: 'Isso! Sentiu? O Clarão é a casa inteira acendendo de uma vez. Guarda ele pro cerco, passarinho — e lembra que ele ainda pode sair curto até a mão firmar.' },
            { who: 'Tomás', text: 'Vem. A serra aperta daqui pra cima — e a chama não espera.' }
          ], function () {
            S.phase = 'limpo';
            S.gateOpen = true;
            heal(G, S, 25, 'Tomás divide um gole de chá quente');
            objective(G, 'Trecho limpo — siga a trilha → (árvore: H)');
          });
        }, 500);
      };
      var segment = clamp(flagVal(G, 'cap2_trecho', 1) | 0, 1, 3);
      if (has(G, 'serra_concluida')) segment = 3;
      serraSetupSegment(G, S, segment);
      if (has(G, 'serra_concluida') && segment === 3) {
        // voltou pelo checkpoint já com a serra limpa: portão aberto
        S.enemies = []; S.spawnQueue = []; S.phase = 'limpo'; S.gateOpen = true;
        spawnPlayer(G, 740, 1);
        objective(G, 'Entre no santuário da chama →');
      }
    },
    exit: function () { UI.claraoBtn = null; UI.onClarao = null; UI.onTap = null; },
    update: function (G, dt) {
      var S = serraState; if (!S) return;
      S.t += dt;
      S.altitude = lerp(S.altitude || S.segment || 1, S.segment || 1, Math.min(1, dt * 0.55));
      updateCombat(G, S, dt);
      if (S.gateOpen && Math.random() < dt * 7) { // feixe de luz na saída
        S.particles.push({ x: 888 + (Math.random() - 0.5) * 30, y: GROUND - Math.random() * 190,
          vx: 12, vy: -30 - Math.random() * 30, life: 1.1, maxLife: 1.1, color: '#ffd98a',
          kind: 'ember', size: 2, rot: Math.random() * 6.28, vr: 0 });
      }
      var p = player(G);
      p.x = clamp(p.x, 40, S.gateOpen ? 940 : 828);

      // surgimento escalonado das Sombras
      if (S.phase === 'combate' && !S.talking && !S.dead && S.spawnQueue.length) {
        S.spawnTimer += dt;
        var next = S.spawnQueue[0];
        if (S.spawnTimer >= next.delay) {
          S.spawnQueue.shift();
          S.spawnTimer = 0;
          spawnEnemy(S, next.type, next.x);
          if (next.type === 'investidora') toast(G, 'Investidora! Desvie da linha vermelha.');
          if (next.type === 'tecela') toast(G, 'Tecelã! Desvie dos orbes lentos.');
        }
      }
      // fim de onda / trecho
      if (S.phase === 'combate' && !S.talking && !S.dead &&
          !S.spawnQueue.length && S.enemies.length === 0) {
        S.waveIndex++;
        if (S.waveIndex < (S.waves || []).length) {
          toast(G, 'Mais Sombras vindo do escuro…');
          serraSpawnWave(G, S);
        } else {
          serraSegmentCleared(G, S);
        }
      }
      // coletável: fagulha de memória
      if (S.coletavel && !S.dead) {
        var c = S.coletavel;
        if (dist(p.x, centerY(G, S), c.x, c.y) < 58) {
          S.coletavel = null;
          flag(G, 'memoria_fagulha_' + c.segment, true);
          var count = (flagVal(G, 'fagulhas_memoria', 0) | 0) + 1;
          flag(G, 'fagulhas_memoria', count);
          burst(S, c.x, c.y, 44, '#ffd98a', 190, -80);
          burst(S, c.x, c.y, 20, '#fff3d6', 120, -40, 'streak');
          ring(S, c.x, c.y, 150, 420, '#ffe9b0', 5);
          ring(S, c.x, c.y, 90, 300, '#ffd98a', 3);
          fxFlash(G, S, '#ffe9b0', 0.22);
          fxBurst(G, c.x, c.y, '#ffd98a', 40);
          fxSlowmo(G, S, 0.45, 0.45);
          S.memoryFlash = { text: '✦  uma memória acendeu  ✦', t: 0, life: 2.1 };
          spawnFloat(S, c.x, c.y - 44, 'memória ' + count + '/3', '#ffe9b0', 20);
          sfx(G, 'item');
          toast(G, MEMORIA_TEXTOS[c.segment - 1] + '  (' + count + '/3)');
          heal(G, S, 10 * effOf(G).memoryHealMult, null); // Memória Viva dobra
          saveGame(G);
        }
      }
      // Tomás recua durante o combate
      if (S.phase === 'combate' && S.tomasX > 74) { S.tomasX -= 60 * dt; S.tomasDir = 1; }
      // saída do trecho
      if (S.gateOpen && p.x > 905 && !S.talking && S.phase !== 'saindo') {
        S.phase = 'saindo';
        sfx(G, 'porta');
        if (S.segment >= 3) {
          fadeTo(G, function () { gotoScene(G, 'cap2-santuario'); });
        } else {
          var nextSeg = S.segment + 1;
          fadeTo(G, function () { if (serraState === S) serraSetupSegment(G, S, nextSeg); });
        }
      }
      actionPressed(G, S);
    },
    draw: function (G, ctx) {
      var S = serraState; if (!S) return;
      ctx.save(); applyShake(ctx, S);
      bgSerra(ctx, S.t, S.segment || 1, S.camX, S.altitude);
      drawPlatforms(ctx, SERRA_PLATFORMS, '#39436e', '#41634f', S.t, S.lanternX);
      // coletável
      if (S.coletavel) {
        var c = S.coletavel, bobY = c.y + Math.sin(S.t * 3) * 6;
        var pulse = 1 + Math.sin(S.t * 4.2) * 0.16;
        // raio de luz vertical chamando de longe
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var beam = ctx.createLinearGradient(0, bobY - 190, 0, bobY + 30);
        beam.addColorStop(0, 'rgba(255,220,150,0)');
        beam.addColorStop(1, 'rgba(255,220,150,' + (0.30 * pulse) + ')');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(c.x - 7, bobY - 190); ctx.lineTo(c.x + 7, bobY - 190);
        ctx.lineTo(c.x + 22, bobY + 26); ctx.lineTo(c.x - 22, bobY + 26);
        ctx.closePath(); ctx.fill();
        var g = ctx.createRadialGradient(c.x, bobY, 2, c.x, bobY, 58 * pulse);
        g.addColorStop(0, 'rgba(255,236,190,0.98)');
        g.addColorStop(0.4, 'rgba(255,205,120,0.55)');
        g.addColorStop(1, 'rgba(255,170,80,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, bobY, 58 * pulse, 0, 6.283); ctx.fill();
        // anéis pulsando + faíscas orbitando
        ctx.strokeStyle = 'rgba(255,233,176,' + (0.55 * pulse) + ')'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(c.x, bobY, 26 * pulse, 0, 6.283); ctx.stroke();
        for (var oi = 0; oi < 5; oi++) {
          var oa = S.t * 2.6 + oi * 1.257;
          ctx.fillStyle = '#ffe9b0';
          ctx.beginPath();
          ctx.arc(c.x + Math.cos(oa) * 34, bobY + Math.sin(oa) * 20, 2.6, 0, 6.283);
          ctx.fill();
        }
        ctx.restore();
        drawFlameAt(ctx, c.x, bobY + 14, 0.55 * pulse, S.t);
        ctx.fillStyle = 'rgba(255,243,214,0.95)';
        ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('memória', c.x, bobY - 40);
      }
      // portão de névoa
      if (!S.gateOpen) {
        ctx.save();
        for (var i = 0; i < 6; i++) {
          var gy = GROUND - 30 - i * 52;
          var gx = 856 + Math.sin(S.t * 2 + i * 1.4) * 9;
          var gg = ctx.createRadialGradient(gx, gy, 4, gx, gy, 58);
          gg.addColorStop(0, 'rgba(150,140,220,0.42)'); gg.addColorStop(1, 'rgba(150,140,220,0)');
          ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx, gy, 58, 0, 6.283); ctx.fill();
        }
        ctx.restore();
      } else {
        promptBubble(ctx, 884, GROUND - 118, S.segment >= 3 ? 'santuário →' : 'trilha →', S.t);
      }
      drawGrandpaAt(ctx, S.tomasX, GROUND, S.tomasDir, S.t);
      drawGhosts(ctx, S);
      S.enemies.forEach(function (e) { drawEnemy(ctx, e, S.t, S); });
      drawBoyAt(G, ctx, S, S.t);
      drawProjectiles(ctx, S);
      drawParticles(ctx, S);
      if (S.phase === 'clarao' && !S.talking && has(G, 'clarao_aprendido')) {
        promptBubble(ctx, player(G).x, feetY(G, S) - 128, '✨  L — Clarão!', S.t);
      }
      artForeground(ctx, 'serra', S.t, S.camX);
      drawDarkness(G, ctx, S);
      drawEyesOverlay(ctx, S, S.t);
      drawCheckpointFx(ctx, S);
      drawMemoryFlash(ctx, S);
      drawNameCard(ctx, S);
      ctx.restore();
      drawLetterbox(ctx, S);
      drawAbilityHud(G, ctx, S, S.t);
    }
  };

  /* ================================================================
     CENA: cap2-santuario — chefão O Chamador
     Fase 1: invoca Rastejantes imitando Tomás.
     Fase 2: investidas telegrafadas + Tecelãs, imitando mãe/Elian.
     Fase 3: apaga a lanterna; reacender com 3 memórias.
     Golpe final: responder com o próprio nome + Fagulha.
     ================================================================ */
  var santuarioState = null;
  /* 740 no Normal (≈12 Fagulhas firmes por fase, fora janelas de
     punição x1.6); escala com a dificuldade na entrada da cena. */
  var BOSS_MAX_HP = 740;
  var BOSS_ORB_DMG = 16, BOSS_ORB_SPEED = 246;
  var BOSS_CONTACT_DMG = 16, BOSS_DASH_DMG = 24, BOSS_DASH_SPEED = 575;

  /* Orbe de voz do Chamador: telegrafa 0.6s (orbe crescendo + linha de
     mira, ver drawBoss) e só então dispara — sempre desviável. */
  function bossFireOrbs(G, S, count) {
    var b = S.boss, px = player(G).x, py = centerY(G, S);
    for (var i = 0; i < count; i++) {
      var a = Math.atan2(py - (b.y - 130), px - b.x) +
        (count > 1 ? (i - (count - 1) / 2) * 0.17 : 0);
      S.orbs.push({ x: b.x, y: b.y - 130,
        vx: Math.cos(a) * b.orbSpeed, vy: Math.sin(a) * b.orbSpeed,
        life: 5, dmg: b.orbDmg, t: 0 });
    }
    burst(S, b.x, b.y - 130, 12, '#b9a7ff', 90, 0);
    sfx(G, 'fagulha');
  }
  function bossOrbTick(G, S, dt, every, count) {
    var b = S.boss;
    if (b.orbTele > 0) {
      b.orbTele -= dt;
      if (b.orbTele <= 0) bossFireOrbs(G, S, b.orbCount || 1);
      return;
    }
    b.orbT -= dt;
    if (b.orbT <= 0) {
      b.orbT = every * (S.diff ? S.diff.cd : 1);
      b.orbTele = 0.6;
      b.orbCount = count;
      b.castT = 0.6;
    }
  }

  function bossSay(G, S, lines, after) {
    // falas curtas no meio da luta: Sombras e chefe pausam (S.talking)
    say(G, S, lines, after || function () {});
  }
  function bossToPhase2(G, S) {
    var b = S.boss;
    b.phase = 2; b.state = 'hover'; b.stateT = 1.6; b.summonT = 5;
    b.orbT = 2.2; b.orbTele = 0;
    b.scaleTarget = 1.0;
    fxFlash(G, S, '#b9a7ff', 0.34);
    fxShake(G, S, 9, 0.45);
    fxSlowmo(G, S, 0.35, 0.7);
    S.letterboxTarget = 1; S.letterboxT = 2.4;
    ring(S, b.x, b.y - 110, 330, 620, '#b9a7ff', 6);
    smoke(S, b.x, b.y - 110, 30, '#4a3d8f', 110);
    burst(S, b.x, b.y - 110, 36, '#b9a7ff', 260, -60, 'streak');
    spawnGhost(S, 'chefao', b.x, b.y, b.dir || -1, b.scale || 0.92);
    sfx(G, 'rugido');
    heal(G, S, 15, 'A chama do altar te aquece');
    bossSay(G, S, [
      { who: 'Mãe?', text: 'Elian… vem cá, meu amor. Larga essa lanterna pesada, vem descansar…' },
      { who: 'Elian', text: 'Minha mãe nunca me chamaria pra largar a luz. Você não é ela. Você não é ninguém!' },
      { who: 'O Chamador', text: 'NINGUÉM… NINGUÉM… então ninguém vai te ouvir gritar, passarinho.' },
      { who: 'Tomás (lá fora)', text: 'Isso, Elian! Desvia quando ele mirar — e acende quando ele cansar!' }
    ], function () {
      objective(G, 'O Chamador investe: desvie e responda com Fagulha (J/F ou ⚔)');
      spawnEnemy(S, 'tecela', 300);
    });
  }
  function bossToPhase3(G, S) {
    var b = S.boss;
    b.phase = 3; b.state = 'hover'; b.stateT = 2; b.shield = true; b.summonT = 4;
    b.orbT = 2.6; b.orbTele = 0;
    b.scaleTarget = 1.08;
    S.lanternOn = false;
    S.lanternFlicker = 1.5; // pisca, pisca… apaga
    S.darkTarget = 0.96;
    S.letterboxTarget = 1; S.letterboxT = 3;
    fxZoom(G, 1.09, 1.8);
    fxFlash(G, S, '#6f5bb5', 0.3);
    fxShake(G, S, 11, 0.55);
    fxSlowmo(G, S, 0.3, 0.9);
    ring(S, b.x, b.y - 110, 460, 700, '#8d7bd8', 7);
    smoke(S, b.x, b.y - 110, 40, '#352a6e', 140);
    sfx(G, 'rugido');
    S.memoriesLit = 0;
    S.memories = [
      { id: 'broa', x: 196, label: 'broa na janela', done: false },
      { id: 'trovao', x: 480, label: 'cavalinho Trovão', done: false },
      { id: 'piu', x: 764, label: 'o Piu', done: false }
    ];
    flag(G, 'memoria_broa', false);
    flag(G, 'memoria_trovao', false);
    flag(G, 'memoria_piu', false);
    sfx(G, 'dano');
    bossSay(G, S, [
      { who: 'O Chamador', text: 'CHEGA DE LUZ. Chega de lembrança. Fica comigo no escuro, passarinho…' },
      { who: 'Elian', text: 'A lanterna… apagou?! Não, não, não…' },
      { who: 'Tomás (lá fora)', text: 'Elian! A lanterna não acende com fogo — acende com memória! Lembra da casa! Lembra de quem você é!' },
      { who: 'Elian', text: 'Memória… Tá. Tá! Eu lembro. Eu lembro de tudo.' }
    ], function () {
      objective(G, 'Lanterna apagada! Reacenda com 3 memórias — chegue perto e aperte E/✋ (0/3)');
      toast(G, 'As memórias brilham no escuro: broa, Trovão e Piu.');
      spawnEnemy(S, 'rastejante', 820, { slow: 0.95 });
      spawnEnemy(S, 'rastejante', 140, { slow: 0.95 });
    });
  }
  function bossMemoryDone(G, S, mem) {
    mem.done = true;
    S.memoriesLit++;
    flag(G, 'memoria_' + mem.id, true);
    sfx(G, 'chama');
    burst(S, mem.x, GROUND - 60, 48, '#ffd98a', 210, -90);
    burst(S, mem.x, GROUND - 60, 22, '#fff3d6', 140, -50, 'streak');
    ring(S, mem.x, GROUND - 60, 230, 460, '#ffe9b0', 5);
    ring(S, mem.x, GROUND - 60, 130, 340, '#ffd98a', 3);
    fxFlash(G, S, '#ffe9b0', 0.2 + S.memoriesLit * 0.07);
    fxBurst(G, mem.x, GROUND - 60, '#ffd98a', 44);
    fxLight(G, mem.x, GROUND - 60, 200 + S.memoriesLit * 70, '#ffd98a');
    S.memoryFlash = { text: '✦  ' + mem.label + '  ✦', t: 0, life: 2.2 };
    spawnFloat(S, mem.x, GROUND - 140, 'memória ' + S.memoriesLit + '/3', '#ffe9b0', 21);
    S.lanternFlicker = 0.7; // a lanterna responde, tremendo mais forte
    S.darkTarget = 0.96 - S.memoriesLit * 0.12; // o escuro recua a cada memória
    heal(G, S, 12 * effOf(G).memoryHealMult, 'A memória aquece a lanterna');
    var lines = {
      broa: [
        { who: 'Elian', text: 'A primeira fatia da broa, na janela. O vô nunca disse pra quem era… mas eu sei. É pra vó Lúcia. É pra quem a gente ama e não vê mais.' },
        { who: 'Elian', text: 'Quem ama, deixa luz na janela. Eu também deixo.' }
      ],
      trovao: [
        { who: 'Elian', text: 'O Trovão, meu cavalinho de madeira. A roda solta, o barulho no corredor… Eu cavalguei a casa inteira com ele.' },
        { who: 'Elian', text: 'Se eu já fui cavaleiro no corredor, posso ser guardião na serra.' }
      ],
      piu: [
        { who: 'Elian', text: 'O Piu. Ele ficou parado no Limiar, de asas abertas, me esperando acordar. Ele sempre espera.' },
        { who: 'Elian', text: 'Amigo de verdade não chama do escuro. Amigo espera na luz.' }
      ]
    }[mem.id];
    say(G, S, lines, function () {
      if (S.memoriesLit >= 3) {
        bossRelight(G, S);
      } else {
        objective(G, 'Reacenda a lanterna com memórias — E/✋ perto do brilho (' + S.memoriesLit + '/3)');
        toast(G, 'A lanterna treme… falta ' + (3 - S.memoriesLit) + (3 - S.memoriesLit === 1 ? ' memória.' : ' memórias.'));
      }
    });
  }
  function bossRelight(G, S) {
    var b = S.boss;
    /* DOMÍNIO: reacender a lanterna com as próprias memórias firma a mão
       de Elian — a chance de falha dos feitiços cai pela metade p/ sempre */
    flag(G, 'lanterna_reacendida_chefe', true);
    var skDom = skillsOf(G);
    if (skDom) { try { skDom.setDominio(G.state); } catch (e) { /* ok */ } }
    saveGame(G);
    S.lanternOn = true;
    S.lanternFlicker = 0;
    S.darkTarget = 0.34;
    fxFlash(G, S, '#fff3d6', 0.95);
    fxShake(G, S, 9, 0.5);
    fxSlowmo(G, S, 0.32, 1.0);
    fxZoom(G, 1.12, 1.4);
    S.letterboxTarget = 1; S.letterboxT = 3.2;
    b.scaleTarget = 0.86;
    b.shield = false;
    b.state = 'stunned'; b.stateT = 999;
    b.hp = 1;
    b.x = 600; b.y = GROUND;
    S.enemies.forEach(function (e) { damageEnemy(G, S, e, 999, (e.x < 480 ? -1 : 1) * 240, 3); });
    S.orbs = [];
    sfx(G, 'chama');
    burst(S, player(G).x, centerY(G, S), 80, '#ffe9b0', 340, -70, 'streak');
    burst(S, player(G).x, centerY(G, S), 44, '#ffd98a', 220, -110);
    ring(S, player(G).x, centerY(G, S), 560, 680, '#ffe9b0', 8);
    ring(S, player(G).x, centerY(G, S), 380, 520, '#ffd98a', 5);
    fxBurst(G, player(G).x, centerY(G, S), '#ffe9b0', 70);
    music(G, 'chefe');
    say(G, S, [
      { who: 'Elian?', text: 'passarinho… passarinho… vem…' },
      { who: 'Elian', text: 'Não. Passarinho é apelido de quem me ama. Você não sabe meu nome de verdade.' },
      { who: 'O Chamador', text: 'DIZ… DIZ O NOME… EU PRECISO DO NOME…' },
      { who: 'Elian', text: 'E a minha mão… parou de tremer. A chama que eu acendo com memória não apaga mais.' },
      { who: 'Elian', text: 'Eu sou Elian. Filho da casa da porta azul, neto de Tomás e de Lúcia. Guardião da chama. E eu NÃO respondo a você — eu respondo POR mim!' }
    ], function () {
      S.phase = 'golpe-final';
      objective(G, 'Responda com a Fagulha! J/F ou botão ⚔');
      toast(G, '✦ Domínio! Suas chamas agora falham metade. Um golpe final!');
    });
  }
  function bossVictory(G, S) {
    var b = S.boss;
    S.phase = 'vitoria';
    b.active = false;
    S.enemies.forEach(function (e) { e.dead = true; burst(S, e.x, enemyCenterY(e), 24, '#b9a7ff', 150, -50); });
    S.enemies = []; S.orbs = []; S.shots = [];
    fxFlash(G, S, '#fff6dc', 1);
    fxShake(G, S, 12, 0.6);
    fxSlowmo(G, S, 0.26, 1.5);
    fxZoom(G, 1.16, 2.2);
    S.letterboxTarget = 1; S.letterboxT = 4.5;
    S.darkTarget = 0.12;
    spawnGhost(S, 'chefao', b.x, b.y, b.dir || -1, (b.scale || 0.9) * 1.15);
    smoke(S, b.x, b.y - 120, 46, '#5a48a8', 130);
    sfx(G, 'vitoria');
    sfx(G, 'rugido');
    flag(G, 'chamador_derrotado', true);
    flag(G, 'chama_reacendida', true);
    sfx(G, 'chama');
    music(G, 'final');
    burst(S, 480, GROUND - 90, 110, '#ffd98a', 360, -160);
    burst(S, 480, GROUND - 90, 50, '#fff3d6', 260, -80, 'streak');
    burst(S, b.x, b.y - 90, 80, '#b9a7ff', 290, -70);
    ring(S, 480, GROUND - 80, 760, 560, '#ffe9b0', 9);
    ring(S, 480, GROUND - 80, 520, 430, '#ffd98a', 6);
    ring(S, b.x, b.y - 110, 420, 520, '#b9a7ff', 6);
    fxBurst(G, 480, GROUND - 90, '#ffd98a', 90);
    objective(G, 'A Chama da Vigília reacendeu!');
    setTimeout(function () {
      if (santuarioState !== S) return;
      say(G, S, [
        { who: 'Narrador', text: 'O Chamador se desfez como fumaça ao vento — mil vozes emprestadas calando de uma vez. E no altar, a Chama da Vigília se ergueu alta, dourada, viva.' },
        { who: 'Tomás', text: 'Elian! Passarinho! …Olha pra você. Olha pra essa chama.' },
        { who: 'Elian', text: 'Eu consegui, vô. Eu lembrei de tudo. Da broa, do Trovão, do Piu… de vocês.' },
        { who: 'Tomás', text: 'A Lúcia tá rindo em algum lugar, eu aposto. Vem. O amanhecer tá chegando — e tem broa esperando na janela.' }
      ], function () {
        S.phase = 'finalizado';
        saveGame(G);
        fadeTo(G, function () { gotoScene(G, 'final'); });
      });
    }, 1400);
  }
  function damageBoss(G, S, dmg) {
    var b = S.boss;
    if (!b || !b.active || S.phase === 'vitoria') return;
    if (S.phase === 'golpe-final') { bossVictory(G, S); return; }
    if (b.shield) {
      burst(S, b.x, b.y - 95, 10, '#8d7bd8', 110, -20);
      if (!S.shieldHintShown) {
        S.shieldHintShown = true;
        toast(G, 'A escuridão engole a Fagulha… reacenda a lanterna com as memórias!');
      }
      return;
    }
    var mult = b.state === 'tired' ? 1.6 : 1;
    b.hp -= dmg * mult;
    b.flash = 0.18;
    b.hitT = 0.22;
    S.barShake = 0.3;
    burst(S, b.x, b.y - 120, 14, '#ffe6a3', 160, -30, 'streak');
    ring(S, b.x, b.y - 120, 64, 340, '#ffe6a3', 3);
    spawnFloat(S, b.x, b.y - 250, String(Math.round(dmg * mult)) + (mult > 1 ? '!' : ''),
      mult > 1 ? '#ffd98a' : '#e8e2ff', mult > 1 ? 25 : 20);
    fxHitStop(G, S, 0.04);
    sfx(G, 'golpe');
    if (b.phase === 1 && b.hp <= b.maxHp * 0.66) { bossToPhase2(G, S); return; }
    if (b.phase === 2 && b.hp <= b.maxHp * 0.33) { bossToPhase3(G, S); return; }
    if (b.hp <= 0) { b.hp = 1; if (b.phase < 3) bossToPhase3(G, S); }
  }

  var sceneSantuario = {
    manualPlayer: true, grade: 'chefe', ambient: ['brasas'],
    groundY: GROUND,
    platforms: [{ x: 108, y: 398, w: 140 }, { x: 712, y: 398, w: 140 }],
    objectiveTarget: function (G) {
      var S = santuarioState;
      if (!S || S.talking || S.dead || !S.memories) return null;
      /* só na fase das memórias (lanterna apagada): brilho mais perto */
      var best = null, bd = 1e9, px = G.player ? G.player.x : 480;
      for (var i = 0; i < S.memories.length; i++) {
        var m = S.memories[i];
        if (m.done) continue;
        var d = Math.abs(m.x - px);
        if (d < bd) { bd = d; best = m; }
      }
      return best ? { x: best.x, y: GROUND - 110, label: 'Memória' } : null;
    },
    enter: function (G) {
      ensurePointer();
      var S = santuarioState = newState();
      S.sceneId = 'cap2-santuario';
      S.checkpointScene = 'cap2-santuario';
      S.flameScale = 0.55;
      S.memories = [];
      S.memoriesLit = 0;
      S.shieldHintShown = false;
      S.ambientKind = 'santuario';
      S.dark = 0.62; S.darkTarget = 0.46;
      S.letterbox = 1; S.letterboxTarget = 1;
      S.bossIntroT = 0; S.introStage = 0;
      S.bossBarShown = 1; S.bossBarGhost = 1; S.bossBarIn = 0;
      fxAmbient(G, 'santuario');
      if (G.state) { G.state.chapter = 2; G.state.showHp = true; }
      flag(G, 'fagulha_aprendida', true);
      flag(G, 'clarao_aprendido', true); // quem chegou aqui já aprendeu na serra
      flag(G, 'santuario_entrou', true); // ponto de memória (skills.js)
      setHp(G, maxHpOf(G));
      spawnPlayer(G, 240, 1);
      checkpoint(G, 'cap2-santuario');
      lightCheckpoint(G, S, 240);

      if (has(G, 'chamador_derrotado')) {
        S.phase = 'finalizado';
        S.flameScale = 2.4;
        objective(G, 'A Chama da Vigília reacendeu!');
        music(G, 'final');
        setTimeout(function () { if (santuarioState === S) gotoScene(G, 'final'); }, 900);
        return;
      }

      S.diff = diffOf(G);
      var bossHp = Math.round(BOSS_MAX_HP * S.diff.hp);
      S.boss = {
        active: true, x: 716, y: GROUND, hp: bossHp, maxHp: bossHp,
        orbDmg: Math.round(BOSS_ORB_DMG * S.diff.dmg),
        orbSpeed: BOSS_ORB_SPEED * (0.9 + 0.1 * S.diff.speed),
        contactDmg: Math.round(BOSS_CONTACT_DMG * S.diff.dmg),
        dashDmg: Math.round(BOSS_DASH_DMG * S.diff.dmg),
        dashSpeed: BOSS_DASH_SPEED * S.diff.speed,
        summonCap: S.diff.id === 'dificil' ? 3 : 2,
        orbT: 2.4, orbTele: 0, orbCount: 1,
        phase: 1, state: 'hover', stateT: 2, summonT: 3.2, dashDir: -1,
        shield: false, flash: 0, t: 0, voiceStage: 0,
        dir: -1, scale: 0.92, scaleTarget: 0.92, castT: 0, hitT: 0, ghostT: 0,
        eyesOpen: has(G, 'santuario_intro_vista') ? 1 : 0
      };
      S.bossHitTest = function (x, y) {
        var b = S.boss;
        return b && b.active && Math.abs(x - b.x) < 58 && y > b.y - 205 && y < b.y + 6;
      };
      S.onBossHit = function (dmg) { damageBoss(G, S, dmg); };
      S.onClarao = function (hitAny, ok) {
        var b = S.boss;
        if (!b || !b.active) return;
        var effC = effOf(G);
        var radiusC = CLARAO_R * effC.claraoRadiusMult * (ok ? 1 : effC.claraoShortFrac);
        if (dist(player(G).x, centerY(G, S), b.x, b.y - 95) <= radiusC + 60) {
          if (!ok) { toast(G, 'Clarão curto… empurrou as Sombras, mas não alcançou o Chamador.'); return; }
          if (S.phase === 'golpe-final') { bossVictory(G, S); return; }
          if (b.shield) { toast(G, 'O Clarão empurra as Sombras, mas o Chamador segue intocável no escuro.'); return; }
          if (b.state === 'dash' || b.state === 'telegraph') {
            b.state = 'tired'; b.stateT = 1.6;
            toast(G, 'O Clarão interrompeu a investida!');
          }
          damageBoss(G, S, 16 * effC.claraoDmgMult);
        }
      };
      music(G, 'chefe');
      objective(G, 'O santuário da chama');
      S.phase = 'intro';
      if (has(G, 'santuario_intro_vista')) {
        say(G, S, [
          { who: 'Tomás (lá fora)', text: 'De novo, Elian! Você já sabe o caminho: luz, memória e o seu nome!' }
        ], function () {
          S.phase = 'luta';
          S.letterboxTarget = 0;
          fxZoom(G, 1, 1.2);
          objective(G, 'Enfrente O Chamador — Fagulha: J/F ou ⚔ · Clarão: L ou ✨');
        });
      } else {
        say(G, S, [
          { who: 'Narrador', text: 'O santuário cheirava a pedra fria e cinza velha. No altar, a Chama da Vigília era só um fio de luz, tremendo para não apagar.' },
          { who: 'Tomás?', text: 'passarinho… vem cá, passarinho. Deixa a lanterna no chão e vem descansar…' },
          { who: 'Elian', text: 'Vô? …Não. O vô de verdade ficou lá fora. Quem conhece a casa bate na porta!' },
          { who: 'O Chamador', text: 'ESPERTO. ESPERTO QUE NEM A VELHA LÚCIA. MAS ELA APAGOU, PASSARINHO… E VOCÊ VAI APAGAR TAMBÉM.' },
          { who: 'Tomás (lá fora)', text: 'Elian! Não escuta! Fagulha nele — e lembra de quem você é!' }
        ], function () {
          flag(G, 'santuario_intro_vista', true);
          S.phase = 'luta';
          S.letterboxTarget = 0;
          fxZoom(G, 1, 1.2);
          if (S.boss) S.boss.eyesOpen = 1;
          objective(G, 'Enfrente O Chamador — Fagulha: J/F ou ⚔ · Clarão: L ou ✨');
          toast(G, 'O Chamador invoca Sombras. Não deixe cercarem você!');
        });
      }
    },
    exit: function () { UI.claraoBtn = null; UI.onClarao = null; UI.onTap = null; },
    update: function (G, dt) {
      var S = santuarioState; if (!S) return;
      S.t += dt;
      updateCombat(G, S, dt);
      var p = player(G);
      p.x = clamp(p.x, 44, 916);
      var b = S.boss;
      // barra do chefão desliza e persegue o HP
      S.bossBarIn = clamp(S.bossBarIn + dt * 0.8, 0, 1);
      S.barShake = Math.max(0, S.barShake - dt);
      if (b) {
        var fracNow = S.phase === 'golpe-final' ? 0.01 : clamp(b.hp / b.maxHp, 0, 1);
        S.bossBarShown = lerp(S.bossBarShown, fracNow, Math.min(1, dt * 9));
        S.bossBarGhost = lerp(S.bossBarGhost, fracNow, Math.min(1, dt * 2.2));
        b.scale = lerp(b.scale || 0.92, b.scaleTarget || 0.92, Math.min(1, dt * 2.4));
        b.castT = Math.max(0, (b.castT || 0) - dt);
        b.hitT = Math.max(0, (b.hitT || 0) - dt);
        b.dir = p.x < b.x ? -1 : 1;
      }
      // entrada dramática: olhos abrindo um a um no escuro
      if (S.phase === 'intro' && b && b.eyesOpen < 1) {
        S.bossIntroT += dt;
        b.eyesOpen = clamp((S.bossIntroT - 0.7) / 2.6, 0, 1);
        var stage = b.eyesOpen > 0.8 ? 3 : (b.eyesOpen > 0.45 ? 2 : (b.eyesOpen > 0.05 ? 1 : 0));
        if (stage > S.introStage) {
          S.introStage = stage;
          fxShake(G, S, 3 + stage * 2.2, 0.4);
          smoke(S, b.x, b.y - 130, 16, '#352a6e', 90);
          if (stage === 3) {
            sfx(G, 'rugido');
            fxZoom(G, 1.13, 1.6);
            S.nameCard = { title: 'O Chamador', sub: 'A   V O Z   D O   E S C U R O', t: 0, life: 3.4 };
            ring(S, b.x, b.y - 130, 380, 560, '#8d7bd8', 5);
          }
        }
      }

      if (S.phase === 'vitoria' || S.phase === 'finalizado') {
        S.flameScale = Math.min(2.6, S.flameScale + dt * 1.1);
        if (Math.random() < 0.5) burst(S, 480 + (Math.random() - 0.5) * 60, GROUND - 80, 2, '#ffd98a', 60, -130);
        actionPressed(G, S);
        return;
      }
      S.flameScale = lerp(S.flameScale, S.lanternOn ? 0.62 : 0.3, dt * 1.5);
      if (!b || S.talking || S.dead || S.phase === 'intro') { actionPressed(G, S); return; }

      b.t += dt;
      b.flash = Math.max(0, b.flash - dt);
      var px = p.x;

      if (S.phase === 'golpe-final') {
        b.x = lerp(b.x, 600, dt * 2);
        if (Math.random() < 0.6) burst(S, b.x + (Math.random() - 0.5) * 70, b.y - 60 - Math.random() * 110, 1, '#8d7bd8', 40, -30);
        actionPressed(G, S);
        return;
      }

      /* --- IA do chefe por fase --- */
      if (b.phase === 1) {
        b.x = 690 + Math.sin(b.t * 0.85) * 120;
        b.y = GROUND - 14 + Math.sin(b.t * 1.6) * 10;
        bossOrbTick(G, S, dt, 2.3, S.diff && S.diff.id === 'dificil' ? 2 : 1);
        b.summonT -= dt;
        var rastejantes = S.enemies.filter(function (e) { return e.type === 'rastejante'; }).length;
        if (b.summonT <= 0 && rastejantes < b.summonCap) {
          b.summonT = 6.5 * (S.diff ? S.diff.cd : 1);
          b.castT = 0.7;
          ring(S, b.x, b.y - 140, 190, 380, '#8d7bd8', 4);
          spawnEnemy(S, 'rastejante', b.x - 90);
          b.voiceStage++;
          if (b.voiceStage === 1) {
            bossSay(G, S, [
              { who: 'Tomás?', text: 'Para de atirar luz, passarinho. Vem cá, vem no colo do vô…' },
              { who: 'Elian', text: 'O vô nunca me chamaria pra longe da luz. Sai da minha cabeça!' }
            ]);
          } else if (b.voiceStage === 3) {
            bossSay(G, S, [
              { who: 'Lúcia?', text: 'Elian… a broa esfriou, meu bem. Vem comer com a vovó…' },
              { who: 'Elian', text: 'Minha vó deixava luz na janela. Você só deixa escuro. Não é ela!' }
            ]);
          }
        }
      } else if (b.phase === 2) {
        b.stateT -= dt;
        if (b.state === 'hover') {
          b.y = lerp(b.y, GROUND - 14 + Math.sin(b.t * 1.8) * 10, dt * 3);
          b.x += clamp(px - b.x, -1, 1) * 34 * dt;
          b.x = clamp(b.x, 150, 810);
          if (b.stateT <= 0) { b.state = 'telegraph'; b.stateT = 0.72; b.dashDir = px < b.x ? -1 : 1; }
        } else if (b.state === 'telegraph') {
          b.y = lerp(b.y, GROUND, dt * 6);
          b.dashDir = px < b.x ? -1 : 1;
          if (b.stateT <= 0) { b.state = 'dash'; b.stateT = 0.8; sfx(G, 'rugido'); fxShake(G, S, 5, 0.3); }
        } else if (b.state === 'dash') {
          b.x += b.dashDir * b.dashSpeed * dt;
          b.ghostT -= dt;
          if (b.ghostT <= 0) { b.ghostT = 0.05; spawnGhost(S, 'chefao', b.x, b.y, b.dashDir, b.scale); }
          if (Math.random() < 0.9) burst(S, b.x, GROUND - 20, 3, '#6f5bb5', 70, -16, 'streak');
          if (b.stateT <= 0 || b.x <= 90 || b.x >= 870) {
            b.state = 'tired'; b.stateT = 1.9; /* janela de punição x1.6 */
            fxShake(G, S, 5, 0.3);
            burst(S, b.x + b.dashDir * 40, GROUND - 14, 16, '#8a7ab8', 130, -40, 'smoke');
          }
        } else if (b.state === 'tired') {
          if (b.stateT <= 0) { b.state = 'hover'; b.stateT = 1.7; b.orbT = Math.min(b.orbT, 0.9); }
        }
        if (b.state === 'hover') bossOrbTick(G, S, dt, 3.4, 2);
        else if (b.orbTele > 0) bossOrbTick(G, S, dt, 3.4, 2);
        b.summonT -= dt;
        var tecelas = S.enemies.filter(function (e) { return e.type === 'tecela'; }).length;
        var rastej2 = S.enemies.filter(function (e) { return e.type === 'rastejante'; }).length;
        if (b.summonT <= 0 && S.enemies.length < b.summonCap) {
          b.summonT = 9.5 * (S.diff ? S.diff.cd : 1);
          b.castT = 0.7;
          ring(S, b.x, b.y - 140, 190, 380, '#8d7bd8', 4);
          if (tecelas < 1) spawnEnemy(S, 'tecela', b.x < 480 ? 800 : 160);
          else if (rastej2 < 1) spawnEnemy(S, 'rastejante', b.x < 480 ? 820 : 140);
        }
        if (b.voiceStage < 10 && b.hp < b.maxHp * 0.5) {
          b.voiceStage = 10;
          bossSay(G, S, [
            { who: 'Elian?', text: 'eu tô cansado… eu quero ir pra casa… larga a lanterna…' },
            { who: 'Elian', text: 'Eu tô cansado mesmo. Mas quem decide sou eu — não a sua imitação!' }
          ]);
        }
      } else if (b.phase === 3) {
        b.x = lerp(b.x, 480 + Math.sin(b.t * 0.5) * 190, dt * 1.2);
        b.y = GROUND - 60 + Math.sin(b.t * 1.3) * 14;
        bossOrbTick(G, S, dt, 3.6, 2);
        b.summonT -= dt;
        if (b.summonT <= 0 && S.enemies.length < b.summonCap) {
          b.summonT = 7.5 * (S.diff ? S.diff.cd : 1);
          b.castT = 0.7;
          spawnEnemy(S, 'rastejante', px < 480 ? 840 : 120, { slow: 0.95 });
          toast(G, 'As Sombras cercam no escuro — Clarão (L/✨) empurra!');
        }
      }

      // contato com o chefe
      if (Math.abs(px - b.x) < 56 && feetY(G, S) > b.y - 120) {
        damagePlayer(G, S, b.state === 'dash' ? b.dashDmg : b.contactDmg, b.x);
      }

      // memórias da fase 3
      var acted = actionPressed(G, S);
      if (b.phase === 3 && S.memories.length) {
        for (var i = 0; i < S.memories.length; i++) {
          var mem = S.memories[i];
          if (!mem.done && Math.abs(px - mem.x) < 66 && feetY(G, S) > GROUND - 80) {
            S.nearMemory = mem;
            if (acted) { bossMemoryDone(G, S, mem); break; }
          }
        }
        if (!S.memories.some(function (m) { return !m.done && Math.abs(px - m.x) < 66; })) S.nearMemory = null;
      }
    },
    draw: function (G, ctx) {
      var S = santuarioState; if (!S) return;
      ctx.save(); applyShake(ctx, S);
      bgSanctuary(ctx, S.t, S.flameScale || 0.55, S.dark, S.camX);
      drawPlatforms(ctx, sceneSantuario.platforms, '#39436e', '#41634f', S.t, S.lanternX);
      // memórias brilhando no escuro
      if (S.memories) {
        S.memories.forEach(function (mem) {
          if (mem.done) return;
          var bobY = GROUND - 58 + Math.sin(S.t * 3 + mem.x) * 7;
          var mpulse = 1 + Math.sin(S.t * 4 + mem.x) * 0.15;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          var beam = ctx.createLinearGradient(0, bobY - 230, 0, bobY + 40);
          beam.addColorStop(0, 'rgba(255,220,150,0)');
          beam.addColorStop(1, 'rgba(255,220,150,' + (0.34 * mpulse) + ')');
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(mem.x - 8, bobY - 230); ctx.lineTo(mem.x + 8, bobY - 230);
          ctx.lineTo(mem.x + 30, bobY + 44); ctx.lineTo(mem.x - 30, bobY + 44);
          ctx.closePath(); ctx.fill();
          var g = ctx.createRadialGradient(mem.x, bobY, 2, mem.x, bobY, 84 * mpulse);
          g.addColorStop(0, 'rgba(255,238,196,0.98)');
          g.addColorStop(0.4, 'rgba(255,208,128,0.55)');
          g.addColorStop(1, 'rgba(255,170,80,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mem.x, bobY, 84 * mpulse, 0, 6.283); ctx.fill();
          ctx.strokeStyle = 'rgba(255,233,176,' + (0.6 * mpulse) + ')'; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.ellipse(mem.x, GROUND + 4, 44 * mpulse, 11, 0, 0, 6.283); ctx.stroke();
          ctx.restore();
          drawMemoryIcon(ctx, mem.id, mem.x, bobY, S.t);
          ctx.fillStyle = 'rgba(255,243,214,0.95)';
          ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(mem.label, mem.x, bobY - 48);
        });
      }
      drawGhosts(ctx, S);
      if (S.boss && S.boss.active) drawBoss(ctx, S, S.t);
      S.enemies.forEach(function (e) { drawEnemy(ctx, e, S.t, S); });
      drawBoyAt(G, ctx, S, S.t);
      drawProjectiles(ctx, S);
      drawParticles(ctx, S);
      if (S.nearMemory && !S.talking) {
        promptBubble(ctx, S.nearMemory.x, GROUND - 150, '✋ E — lembrar', S.t);
      }
      if (S.phase === 'golpe-final' && !S.talking) {
        promptBubble(ctx, player(G).x, feetY(G, S) - 132, '⚔  J/F — responda!', S.t);
      }
      artForeground(ctx, 'santuario', S.t, S.camX);
      drawDarkness(G, ctx, S);
      drawEyesOverlay(ctx, S, S.t);
      // memórias furando a escuridão
      if (S.memories && S.dark > 0.3) {
        S.memories.forEach(function (mem) {
          if (mem.done) return;
          var bobY2 = GROUND - 58 + Math.sin(S.t * 3 + mem.x) * 7;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          var gg = ctx.createRadialGradient(mem.x, bobY2, 2, mem.x, bobY2, 66);
          gg.addColorStop(0, 'rgba(255,238,196,0.9)');
          gg.addColorStop(1, 'rgba(255,170,80,0)');
          ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(mem.x, bobY2, 66, 0, 6.283); ctx.fill();
          ctx.restore();
          drawMemoryIcon(ctx, mem.id, mem.x, bobY2, S.t);
          ctx.fillStyle = 'rgba(255,243,214,0.95)';
          ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(mem.label, mem.x, bobY2 - 48);
        });
      }
      drawCheckpointFx(ctx, S);
      drawMemoryFlash(ctx, S);
      drawNameCard(ctx, S);
      ctx.restore();
      drawLetterbox(ctx, S);
      if (S.boss && S.boss.active && S.phase !== 'intro') drawBossBar(ctx, S);
      drawAbilityHud(G, ctx, S, S.t);
    }
  };

  function drawMemoryIcon(ctx, id, x, y, t) {
    ctx.save(); ctx.translate(x, y);
    if (id === 'broa') {
      ctx.fillStyle = '#d99a55';
      ctx.beginPath(); ctx.ellipse(0, 4, 26, 15, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#f0bc7d';
      ctx.beginPath(); ctx.ellipse(0, -2, 22, 12, 0, 0, 6.283); ctx.fill();
      ctx.strokeStyle = '#b57a3a'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-14, -6); ctx.lineTo(-4, 2); ctx.moveTo(2, -8); ctx.lineTo(12, 0); ctx.stroke();
      // vaporzinho
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
      for (var i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.moveTo(-8 + i * 16, -16);
        ctx.quadraticCurveTo(-12 + i * 16 + Math.sin(t * 4 + i) * 3, -26, -8 + i * 16, -36);
        ctx.stroke();
      }
    } else if (id === 'trovao') {
      ctx.fillStyle = '#a9743f';
      ctx.beginPath(); ctx.ellipse(0, 2, 24, 13, 0, 0, 6.283); ctx.fill();       // corpo
      ctx.beginPath(); ctx.moveTo(16, -4); ctx.lineTo(30, -24); ctx.lineTo(38, -16); ctx.lineTo(26, 4); ctx.closePath(); ctx.fill(); // pescoço/cabeça
      ctx.fillStyle = '#7c5228';
      ctx.beginPath(); ctx.moveTo(14, -6); ctx.lineTo(28, -26); ctx.lineTo(24, -4); ctx.closePath(); ctx.fill(); // crina
      ctx.strokeStyle = '#7c5228'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-14, 12); ctx.lineTo(-16, 28); ctx.moveTo(14, 12); ctx.lineTo(16, 28); ctx.stroke();
      ctx.strokeStyle = '#5e3f1f'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 34, 30, 0.25, Math.PI - 0.25); ctx.stroke(); // balancim
      ctx.fillStyle = '#33241c'; ctx.beginPath(); ctx.arc(33, -17, 2.2, 0, 6.283); ctx.fill();
    } else { // piu
      drawPiu(ctx, 0, 0, t, 1);
    }
    ctx.restore();
  }

  function drawBoss(ctx, S, t) {
    var b = S.boss;
    // telegrafia do orbe de voz: linha de mira + orbe crescendo na boca
    if (b.orbTele > 0 && b.active) {
      var k = 1 - b.orbTele / 0.6;
      ctx.save();
      ctx.strokeStyle = 'rgba(185,167,255,' + (0.14 + 0.34 * k) + ')';
      ctx.lineWidth = 2; ctx.setLineDash([6, 9]); ctx.lineDashOffset = -t * 52;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y - 130);
      ctx.lineTo(S.playerX, GROUND - 50);
      ctx.stroke();
      ctx.setLineDash([]);
      var og = ctx.createRadialGradient(b.x, b.y - 130, 1, b.x, b.y - 130, 12 + k * 30);
      og.addColorStop(0, 'rgba(235,226,255,0.98)');
      og.addColorStop(1, 'rgba(130,100,230,0)');
      ctx.fillStyle = og;
      ctx.beginPath(); ctx.arc(b.x, b.y - 130, 12 + k * 30, 0, 6.283); ctx.fill();
      ctx.restore();
    }
    // telegrafia grande da investida
    if (b.state === 'telegraph') {
      ctx.save();
      var pulse = 0.42 + 0.45 * Math.abs(Math.sin(t * 13));
      var grad = ctx.createLinearGradient(b.x, 0, b.x + b.dashDir * 560, 0);
      grad.addColorStop(0, 'rgba(255,80,64,' + pulse + ')');
      grad.addColorStop(1, 'rgba(255,80,64,0.02)');
      ctx.fillStyle = grad;
      ctx.fillRect(Math.min(b.x, b.x + b.dashDir * 560), GROUND - 16, 560, 14);
      ctx.strokeStyle = 'rgba(255,130,110,' + pulse + ')';
      ctx.lineWidth = 4.4; ctx.lineCap = 'round';
      for (var ci = 0; ci < 6; ci++) {
        var cx = b.x + b.dashDir * (70 + ci * 78 + ((t * 260) % 78));
        ctx.beginPath();
        ctx.moveTo(cx - b.dashDir * 12, GROUND - 32);
        ctx.lineTo(cx + b.dashDir * 7, GROUND - 18);
        ctx.lineTo(cx - b.dashDir * 12, GROUND - 4);
        ctx.stroke();
      }
      ctx.fillStyle = '#ff6a5c';
      ctx.font = 'bold 34px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('!', b.x, b.y - 300 * (b.scale || 0.92) + Math.sin(t * 16) * 4);
      ctx.restore();
    }
    var A = art(), drew = false;
    if (A && A.drawShadow) {
      try {
        var mouth = S.talking ? 0.55 + Math.abs(Math.sin(t * 7)) * 0.4
          : b.state === 'telegraph' ? 1
          : b.state === 'dash' ? 0.85
          : (b.state === 'tired' || S.phase === 'golpe-final') ? 0.14
          : b.castT > 0 ? 0.9 : 0.35 + Math.sin(t * 1.6) * 0.18;
        var hitScale = 1 + (b.hitT > 0 ? Math.sin((b.hitT / 0.22) * Math.PI) * 0.045 : 0);
        var tremble = (b.state === 'telegraph' || S.phase === 'golpe-final')
          ? Math.sin(t * 48) * 2.4 : 0;
        A.drawShadow(ctx, 'chefao', b.x + tremble, b.y, t, null, {
          dir: b.dir || -1, flash: b.flash > 0,
          scale: (b.scale || 0.92) * hitScale, mouth: mouth,
          alpha: 0.22 + 0.78 * (b.eyesOpen == null ? 1 : b.eyesOpen),
          telegraph: b.state === 'telegraph', state: b.state,
          shield: b.shield, phase: b.phase, t: t
        });
        drew = true;
      } catch (e) {}
    }
    if (drew) {
      // aura / escudo / atordoamento por cima da arte
      ctx.save();
      var aura = ctx.createRadialGradient(b.x, b.y - 130, 12, b.x, b.y - 130, 185);
      aura.addColorStop(0, b.shield ? 'rgba(90,66,170,0.34)' : 'rgba(110,86,200,0.20)');
      aura.addColorStop(1, 'rgba(70,50,140,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(b.x, b.y - 130, 185, 0, 6.283); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      if (b.flash > 0) {
        ctx.globalAlpha = clamp(b.flash / 0.18, 0, 1) * 0.5;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(b.x, b.y - 135, 92, 140, 0, 0, 6.283); ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (b.shield) {
        ctx.strokeStyle = 'rgba(170,150,255,' + (0.55 + 0.32 * Math.sin(t * 5)) + ')';
        ctx.lineWidth = 3.6;
        ctx.beginPath(); ctx.ellipse(b.x, b.y - 135, 112, 152, 0, 0, 6.283); ctx.stroke();
        ctx.strokeStyle = 'rgba(170,150,255,0.3)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y - 135, 124, 164, 0, t * 1.4, t * 1.4 + 4.4);
        ctx.stroke();
      }
      if (b.state === 'tired' || S.phase === 'golpe-final') {
        ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 21px Georgia, serif'; ctx.textAlign = 'center';
        for (var si = 0; si < 3; si++) {
          var sa = t * 4.2 + si * 2.09;
          ctx.fillText('✦', b.x + Math.cos(sa) * 42, b.y - 292 * (b.scale || 0.92) + Math.sin(sa) * 8);
        }
      }
      ctx.restore();
      return;
    }
    proceduralBoss(ctx, S, t);
  }
  function proceduralBoss(ctx, S, t) {
    var b = S.boss;
    // telegrafia da investida
    if (b.state === 'telegraph') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,90,74,' + (0.4 + 0.45 * Math.abs(Math.sin(t * 14))) + ')';
      ctx.lineWidth = 6; ctx.setLineDash([16, 11]);
      ctx.beginPath();
      ctx.moveTo(b.x + b.dashDir * 44, GROUND - 10);
      ctx.lineTo(b.x + b.dashDir * 560, GROUND - 10);
      ctx.stroke(); ctx.restore();
    }
    ctx.save();
    ctx.translate(b.x, b.y);
    var wob = Math.sin(t * 3.2) * 4;
    var lean = b.state === 'telegraph' ? Math.sin(t * 42) * 3 - (b.dashDir * 6) : (b.state === 'dash' ? b.dashDir * 18 : 0);
    ctx.translate(lean, 0);
    // aura
    var aura = ctx.createRadialGradient(0, -95, 10, 0, -95, 150);
    aura.addColorStop(0, b.shield ? 'rgba(70,50,140,0.5)' : 'rgba(90,70,180,0.34)');
    aura.addColorStop(1, 'rgba(70,50,140,0)');
    ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, -95, 150, 0, 6.283); ctx.fill();
    // manto comprido de sombra
    ctx.fillStyle = b.flash > 0 ? '#5a4ca6' : '#2a2058';
    ctx.beginPath();
    ctx.moveTo(-52, 0);
    ctx.quadraticCurveTo(-62, -110, -30, -168 + wob);
    ctx.quadraticCurveTo(0, -196 + wob, 30, -168 + wob);
    ctx.quadraticCurveTo(62, -110, 52, 0);
    for (var i = 0; i < 7; i++) ctx.lineTo(38 - i * 13, -8 - (i % 2) * 12 - Math.sin(t * 5 + i) * 3);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(190,170,255,0.9)'; ctx.lineWidth = 3; ctx.stroke();
    // braços longos
    ctx.strokeStyle = b.flash > 0 ? '#4a3d8f' : '#120e2e';
    ctx.lineWidth = 15; ctx.lineCap = 'round';
    var armSwing = b.state === 'dash' ? -b.dashDir * 26 : Math.sin(t * 2.2) * 9;
    ctx.beginPath(); ctx.moveTo(-36, -128 + wob); ctx.quadraticCurveTo(-72, -84, -62 + armSwing, -34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(36, -128 + wob); ctx.quadraticCurveTo(72, -84, 62 - armSwing, -34); ctx.stroke();
    // garras
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(190,175,255,0.8)';
    [-62 + armSwing, 62 - armSwing].forEach(function (hx) {
      for (var c = -1; c <= 1; c++) {
        ctx.beginPath(); ctx.moveTo(hx, -34); ctx.lineTo(hx + c * 9, -16); ctx.stroke();
      }
    });
    // rosto: olhos e boca de eco
    var eyeY = -158 + wob;
    ctx.fillStyle = b.state === 'tired' || S.phase === 'golpe-final' ? '#ffd98a' : '#e6dcff';
    ctx.beginPath(); ctx.ellipse(-15, eyeY, 6, 10, 0.15, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(15, eyeY, 6, 10, -0.15, 0, 6.283); ctx.fill();
    var mouthOpen = 8 + Math.abs(Math.sin(t * 2.6)) * 12;
    ctx.fillStyle = '#05030f';
    ctx.beginPath(); ctx.ellipse(0, eyeY + 34, 13, mouthOpen, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(190,175,255,0.65)'; ctx.lineWidth = 2.4;
    for (var r = 0; r < 3; r++) {
      var rr = 22 + r * 15 + Math.sin(t * 4 - r) * 3;
      ctx.globalAlpha = 0.55 - r * 0.15;
      ctx.beginPath(); ctx.ellipse(0, eyeY + 34, rr, rr * 0.72, 0, 0, 6.283); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // escudo da fase 3
    if (b.shield) {
      ctx.strokeStyle = 'rgba(150,130,240,' + (0.5 + 0.3 * Math.sin(t * 5)) + ')';
      ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.ellipse(0, -95, 84, 112, 0, 0, 6.283); ctx.stroke();
    }
    if (b.state === 'tired' || S.phase === 'golpe-final') {
      ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 19px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('✦ ✦ ✦', 0, eyeY - 34 + Math.sin(t * 6) * 3);
    }
    ctx.restore();
  }
  function drawBossBar(ctx, S) {
    var b = S.boss;
    var w = 520, x = (W - w) / 2, y = 88; // abaixo da faixa de objetivo do core (não se cobrem)
    var slide = (1 - easeOut(S.bossBarIn == null ? 1 : S.bossBarIn)) * -86;
    var shakeX = S.barShake > 0 ? Math.sin(S.t * 70) * 3.4 * (S.barShake / 0.3) : 0;
    ctx.save();
    ctx.translate(shakeX, slide);
    ctx.fillStyle = 'rgba(10,8,26,0.90)';
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x - 12, y - 30, w + 24, 52, 10); ctx.fill(); }
    else ctx.fillRect(x - 12, y - 30, w + 24, 52);
    ctx.strokeStyle = 'rgba(232,201,138,0.45)'; ctx.lineWidth = 1.4;
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x - 12, y - 30, w + 24, 52, 10); ctx.stroke(); }
    else ctx.strokeRect(x - 12, y - 30, w + 24, 52);
    ctx.fillStyle = '#e8e2ff';
    ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('O  C H A M A D O R', W / 2, y - 10);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(x, y, w, 12);
    var frac = S.bossBarShown == null ? clamp(b.hp / b.maxHp, 0, 1) : S.bossBarShown;
    var ghost = S.bossBarGhost == null ? frac : S.bossBarGhost;
    if (ghost > frac) { // dano recente escorrendo em branco/vermelho
      ctx.fillStyle = 'rgba(255,110,90,0.9)';
      ctx.fillRect(x + w * frac, y, w * (ghost - frac), 12);
    }
    var grad = ctx.createLinearGradient(x, 0, x + w, 0);
    var low = frac < 0.34;
    grad.addColorStop(0, low ? '#a83a5e' : '#7a5fd0');
    grad.addColorStop(1, low ? '#ff8a7a' : '#c9b8ff');
    ctx.fillStyle = grad; ctx.fillRect(x, y, w * frac, 12);
    // brilho correndo pela barra + ponta acesa
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w * frac, 12); ctx.clip();
    var shineX = x + ((S.t * 130) % (w + 160)) - 80;
    var shine = ctx.createLinearGradient(shineX - 46, 0, shineX + 46, 0);
    shine.addColorStop(0, 'rgba(255,255,255,0)');
    shine.addColorStop(0.5, 'rgba(255,255,255,' + (low ? 0.42 + 0.25 * Math.sin(S.t * 9) : 0.3) + ')');
    shine.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shine; ctx.fillRect(x, y, w, 12);
    ctx.restore();
    if (frac > 0.01) {
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath(); ctx.arc(x + w * frac, y + 6, 4.6, 0, 6.283); ctx.fill();
    }
    // fase atual em losangos
    for (var pi = 0; pi < 3; pi++) {
      ctx.save();
      ctx.translate(x + w + 26, y - 16 + pi * 15);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = pi < b.phase ? '#c9b8ff' : 'rgba(255,255,255,0.18)';
      ctx.fillRect(-4.4, -4.4, 8.8, 8.8);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(232,226,255,0.6)'; ctx.lineWidth = 1.6; ctx.strokeRect(x, y, w, 12);
    // marcas das fases
    [0.66, 0.33].forEach(function (f) {
      ctx.fillStyle = '#0d0a24';
      ctx.fillRect(x + w * f - 1.5, y, 3, 12);
    });
    ctx.restore();
  }

  /* ================================================================
     CENA: final — amanhecer, a fatia da broa, epílogo e créditos
     ================================================================ */
  var finalState = null;

  function goMenu(G, S) {
    if (S.menuTried) return;
    S.menuTried = true;
    var before = G.state ? G.state.scene : null;
    var fns = ['toMenu', 'showMenu', 'menu', 'backToMenu'];
    for (var i = 0; i < fns.length; i++) {
      try {
        if (typeof G[fns[i]] === 'function') { G[fns[i]](); return; }
      } catch (e) {}
    }
    var ids = ['menu', 'title', 'inicio', 'main-menu', 'main'];
    for (var j = 0; j < ids.length; j++) {
      try { if (G.goto) G.goto(ids[j]); } catch (e) {}
      if (!G.state || G.state.scene !== before) return;
    }
  }

  var sceneFinal = {
    manualPlayer: true, grade: 'amanhecer', ambient: ['petalas'],
    groundY: GROUND,
    platforms: [],
    enter: function (G) {
      ensurePointer();
      var S = finalState = newState();
      S.sceneId = 'final';
      S.checkpointScene = 'final';
      S.phase = 'intro';
      S.ambientKind = 'final';
      S.dawn = 0.10; S.dark = 0.34; S.darkTarget = 0.30;
      S.epilogueT = 0;
      fxAmbient(G, 'amanhecer');
      S.tomasX = 612; S.martaX = 764; S.piuT = 0;
      S.creditsT = 0; S.menuTried = false; S.epilogue = false;
      if (G.state) { G.state.chapter = 2; G.state.showHp = false; }
      setHp(G, maxHpOf(G));
      spawnPlayer(G, 356, -1);
      if (has(G, 'jogo_concluido')) {
        // Continuar um save já concluído: créditos rápidos e volta ao menu.
        S.phase = 'creditos'; S.creditsT = 18; S.hidePlayer = true;
        S.ambientKind = 'creditos'; S.dawn = 1; S.darkTarget = 0;
        objective(G, 'Fim');
        music(G, 'final');
        UI.onTap = function () { goMenu(G, S); };
        return;
      }
      music(G, 'final');
      objective(G, 'Amanhecer em Brumavale');
      checkpoint(G, 'final');
      lightCheckpoint(G, S, 356);
      var memCount = flagVal(G, 'fagulhas_memoria', 0) | 0;
      var intro = [
        { who: 'Narrador', text: 'Quando Elian e Tomás desceram a serra, o céu já clareava atrás das montanhas. Brumavale dormia tranquila — sem saber que a noite tinha quase levado a chama.' },
        { who: 'Dona Marta', text: 'Elian! Tomás! Vocês sumiram a noite inteira! Eu trouxe outra broa, quentinha… e, como sempre, a primeira fatia é pra janela.' },
        { who: 'Elian', text: 'Dona Marta… por que a primeira fatia é sempre pra janela?' },
        { who: 'Tomás', text: 'Pergunta pra janela, passarinho. Leva a fatia lá, do jeitinho que sua avó fazia.' }
      ];
      if (memCount >= 3) {
        intro.push({ who: 'Tomás', text: 'E olha só: você voltou com a lanterna cheia de memória. Três fagulhas, nenhuma apagada. A Lúcia ia chorar de orgulho.' });
      }
      say(G, S, intro, function () {
        S.phase = 'janela';
        objective(G, 'Leve a fatia de broa até a janela da casa da porta azul — E/✋');
      });
    },
    exit: function () { UI.claraoBtn = null; UI.onClarao = null; UI.onTap = null; },
    update: function (G, dt) {
      var S = finalState; if (!S) return;
      S.t += dt; S.piuT += dt;
      // o sol sobe devagar; a escuridão recua junto
      var dawnRate = S.phase === 'broa' ? dt / 15 : dt / 30;
      S.dawn = clamp((S.dawn || 0) + dawnRate, 0, 1);
      if (!S.epilogue && S.phase !== 'creditos') S.darkTarget = 0.30 * (1 - S.dawn);
      if (S.epilogue) S.epilogueT += dt;
      updateCombat(G, S, dt);
      var p = player(G);

      if (S.phase === 'creditos') {
        S.creditsT += dt;
        S.hidePlayer = true;
        p.x = -320; p.vx = 0; p.vy = 0;
        if (S.creditsT > 3 && (actionPressed(G, S) || freshPending('attack'))) {
          clearPending();
          goMenu(G, S);
        } else if (S.creditsT > 22) {
          goMenu(G, S);
        }
        return;
      }
      if (S.epilogue) { p.x = -320; p.vx = 0; actionPressed(G, S); return; }

      p.x = clamp(p.x, 44, 916);
      var acted = actionPressed(G, S);
      if (S.talking) return;

      // janela da casa (x≈118)
      S.nearWindow = Math.abs(p.x - 150) < 78;
      if (S.phase === 'janela' && S.nearWindow && acted) {
        S.phase = 'broa';
        sfx(G, 'item');
        burst(S, 128, GROUND - 108, 34, '#ffd98a', 120, -60);
        ring(S, 128, GROUND - 108, 150, 340, '#ffe9b0', 4);
        fxFlash(G, S, '#ffe9b0', 0.18);
        fxLight(G, 128, GROUND - 108, 210, '#ffd98a');
        S.memoryFlash = { text: '✦  a primeira fatia, pra Lúcia  ✦', t: 0, life: 2.4 };
        say(G, S, [
          { who: 'Narrador', text: 'Elian colocou a fatia de broa no parapeito, ainda soltando vapor. O sol tocou a janela — e por um instante, a casa inteira pareceu respirar.' },
          { who: 'Tomás', text: 'É pra sua avó, Elian. Pra Lúcia. Ela dizia: quem guarda a chama precisa deixar uma luz acesa em casa também, pra lembrar por quem guarda.' },
          { who: 'Tomás', text: 'A fatia na janela é o nosso jeito de dizer: a gente lembrou. A gente voltou. A casa continua de pé.' },
          { who: 'Elian', text: 'Então eu vou continuar deixando, vô. Toda vez. Pra ela… e pra você, quando for a sua vez de descansar.' },
          { who: 'Tomás', text: '…Passarinho. A vigília é sua agora. Não porque eu cansei — porque você acendeu. Eu fico por perto, assobiando, que nem a chama fazia comigo.' },
          { who: 'Dona Marta', text: 'Pois eu vou fazer broa o dobro, então! Guardião novo merece fatia maior. E você, Tomás, nada de sumir sem avisar!' },
          { who: 'Elian', text: 'Combinado. E Piu… você vem comigo nas rondas, né?' },
          { who: 'Narrador', text: 'O Piu pousou no parapeito, do lado da fatia, e cantou a primeira nota da manhã.' }
        ], function () {
          S.phase = 'epilogo';
          objective(G, 'Epílogo');
          fadeTo(G, function () {
            if (finalState !== S) return;
            S.epilogue = true;
            S.epilogueT = 0;
            S.hidePlayer = true;
            S.letterbox = 0; S.letterboxTarget = 1;
            S.darkTarget = 0;
            var memCount = flagVal(G, 'fagulhas_memoria', 0) | 0;
            var lines = [
              { who: 'Elian (adulto)', text: 'Muita gente me pergunta quando eu virei guardião. Eu digo que foi numa noite em que a chama quase apagou — e eu tinha nove anos.' },
              { who: 'Elian (adulto)', text: 'Aprendi que o escuro não vence gritando. Ele vence imitando quem a gente ama, até a gente esquecer o próprio nome.' },
              { who: 'Elian (adulto)', text: 'Por isso, toda noite, eu subo a serra com a lanterna. E toda manhã, deixo uma fatia de broa na janela.' }
            ];
            if (memCount >= 3) {
              lines.push({ who: 'Elian (adulto)', text: 'Guardo ainda as três fagulhas daquela noite: o riso da vó, o assobio do vô, o peso leve do Piu no meu dedo. Nenhuma apagou.' });
            }
            lines.push({ who: 'Elian (adulto)', text: 'Se um dia chamarem você do escuro, com voz conhecida… respira. Lembra da sua casa. E responde com o seu nome.' });
            say(G, S, lines, function () {
              flag(G, 'jogo_concluido', true);
              flag(G, 'final_visto', true);
              if (G.state) G.state.showHp = false;
              saveGame(G);
              S.phase = 'creditos';
              S.creditsT = 0;
              S.ambientKind = 'creditos';
              S.letterboxTarget = 0;
              fxAmbient(G, 'creditos');
              objective(G, 'Fim');
              UI.onTap = function () {
                if (S.creditsT > 2.5) goMenu(G, S);
              };
            });
          });
        });
        return;
      }
      // conversas opcionais
      if (acted && Math.abs(p.x - S.tomasX) < 64) {
        say(G, S, [{ who: 'Tomás', text: S.phase === 'janela'
          ? 'Leva a fatia pra janela, passarinho. Depois eu te conto tudo, sem desviar.'
          : 'A vigília é sua, Elian. Eu fico com o assobio e com a broa.' }], function () {});
      } else if (acted && Math.abs(p.x - S.martaX) < 64) {
        say(G, S, [{ who: 'Dona Marta', text: 'Guardião ou não, você ainda é criança: come direito, dorme cedo e nada de sumir na serra sem avisar!' }], function () {});
      }
    },
    draw: function (G, ctx) {
      var S = finalState; if (!S) return;
      ctx.save();
      if (S.phase === 'creditos') {
        drawCredits(G, ctx, S);
        drawParticles(ctx, S);
        ctx.restore();
        return;
      }
      if (S.epilogue) {
        // Ken Burns: zoom lento + deriva suave sobre a serra dourada
        var kb = clamp((S.epilogueT || 0) / 26, 0, 1);
        var zoom = 1.02 + easeInOut(kb) * 0.13;
        ctx.translate(W / 2, H / 2);
        ctx.scale(zoom, zoom);
        ctx.translate(-W / 2 + easeInOut(kb) * -26, -H / 2 + easeInOut(kb) * -12);
        drawEpilogue(ctx, S);
        drawParticles(ctx, S);
        ctx.restore();
        drawLetterbox(ctx, S);
        return;
      }
      bgDawnVillage(ctx, S.t, S.dawn, S.camX);
      // fatia de broa na janela (depois de colocada, ou esperando na mão)
      if (S.phase !== 'janela' && S.phase !== 'intro') {
        var broaPulse = 1 + Math.sin(S.t * 2.6) * 0.12;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var g = ctx.createRadialGradient(128, GROUND - 104, 2, 128, GROUND - 104, 96 * broaPulse);
        g.addColorStop(0, 'rgba(255,232,175,0.75)');
        g.addColorStop(0.45, 'rgba(255,205,130,0.34)');
        g.addColorStop(1, 'rgba(255,190,100,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(128, GROUND - 104, 96 * broaPulse, 0, 6.283); ctx.fill();
        // luz quente escorrendo da janela pro chão
        var spill = ctx.createLinearGradient(0, GROUND - 118, 0, GROUND + 26);
        spill.addColorStop(0, 'rgba(255,214,150,0.30)');
        spill.addColorStop(1, 'rgba(255,200,125,0)');
        ctx.fillStyle = spill;
        ctx.beginPath();
        ctx.moveTo(104, GROUND - 118); ctx.lineTo(154, GROUND - 118);
        ctx.lineTo(196, GROUND + 26); ctx.lineTo(66, GROUND + 26);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        drawMemoryIcon(ctx, 'broa', 128, GROUND - 104, S.t);
      } else {
        // janela acesa esperando a fatia
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var wg = ctx.createRadialGradient(128, GROUND - 104, 2, 128, GROUND - 104, 62);
        wg.addColorStop(0, 'rgba(255,226,160,' + (0.34 + 0.12 * Math.sin(S.t * 3)) + ')');
        wg.addColorStop(1, 'rgba(255,190,100,0)');
        ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(128, GROUND - 104, 62, 0, 6.283); ctx.fill();
        ctx.restore();
      }
      drawMartaAt(ctx, S.martaX, GROUND, -1, S.t);
      drawGrandpaAt(ctx, S.tomasX, GROUND, -1, S.t);
      drawBoyAt(G, ctx, S, S.t);
      // Piu no parapeito / rondando
      if (S.phase === 'broa') {
        drawPiu(ctx, 168, GROUND - 112 + Math.sin(S.t * 3) * 2, S.t, 1);
      } else {
        var piuX = 420 + Math.sin(S.piuT * 0.5) * 220;
        var piuY = 190 + Math.sin(S.piuT * 1.6) * 30;
        drawPiu(ctx, piuX, piuY, S.t, Math.cos(S.piuT * 0.5) >= 0 ? 1 : -1);
      }
      drawParticles(ctx, S);
      if (S.phase === 'janela' && S.nearWindow && !S.talking) {
        promptBubble(ctx, 150, GROUND - 168, '✋ E — deixar a fatia', S.t);
      }
      drawDarkness(G, ctx, S);
      drawCheckpointFx(ctx, S);
      drawMemoryFlash(ctx, S);
      ctx.restore();
      drawLetterbox(ctx, S);
    }
  };

  function drawEpilogue(ctx, S) {
    skyGradient(ctx, [[0, '#2c3a6b'], [0.5, '#b96a63'], [0.8, '#f2a65a'], [1, '#ffd9a0']]);
    drawStars(ctx, S.t, 0.25);
    var g = ctx.createRadialGradient(480, 430, 10, 480, 430, 330);
    g.addColorStop(0, 'rgba(255,236,180,0.95)'); g.addColorStop(0.35, 'rgba(255,190,110,0.45)');
    g.addColorStop(1, 'rgba(255,180,100,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(480, 430, 330, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#fff3cc'; ctx.beginPath(); ctx.arc(480, 430, 44, 0, 6.283); ctx.fill();
    mountainLayer(ctx, 470, 230, 'rgba(62,52,96,0.9)', 2024);
    mountainLayer(ctx, 486, 140, '#2e2a52', 909);
    TREES.forEach(function (tr) {
      if (tr.layer !== 0) pine(ctx, tr.x, GROUND + 8, tr.h * 0.9, '#1d1a3d');
    });
    drawGround(ctx, '#241f42', '#322a56', S.t, 7);
    // Elian adulto, de costas para nós, lanterna na mão, olhando a chama
    var x = 430, feet = GROUND + 6;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(x, feet + 6, 34, 8, 0, 0, 6.283); ctx.fill();
    ctx.save(); ctx.translate(x, feet);
    ctx.fillStyle = '#1c1838';
    ctx.beginPath(); // manto de guardião
    ctx.moveTo(-30, 0); ctx.quadraticCurveTo(-26, -96, -14, -138);
    ctx.quadraticCurveTo(0, -150, 16, -138);
    ctx.quadraticCurveTo(28, -96, 32, 0);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(1, -156, 17, 0, 6.283); ctx.fill(); // cabeça
    ctx.fillRect(-16, -172, 34, 10); // cabelo
    ctx.strokeStyle = '#1c1838'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(16, -128); ctx.quadraticCurveTo(44, -104, 52, -76); ctx.stroke(); // braço da lanterna
    ctx.beginPath(); ctx.moveTo(-16, -128); ctx.quadraticCurveTo(-34, -96, -30, -62); ctx.stroke();
    ctx.restore();
    drawLantern(ctx, x + 56, feet - 66, true, S.t);
    // chama do santuário ao longe, firme
    drawFlameAt(ctx, 770, 300, 1.15, S.t);
    ctx.fillStyle = '#2a2450'; ctx.fillRect(742, 300, 56, 12);
    drawPiu(ctx, 520 + Math.sin(S.t * 0.8) * 60, 240 + Math.sin(S.t * 1.9) * 16, S.t, 1);
    ctx.save();
    ctx.globalAlpha = clamp((S.epilogueT || 0) / 1.6, 0, 1);
    ctx.fillStyle = 'rgba(255,243,214,0.95)';
    ctx.font = 'italic 23px Georgia, serif'; ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255,190,110,0.8)'; ctx.shadowBlur = 14;
    ctx.fillText('Anos depois…', W / 2, 74);
    ctx.restore();
  }

  function drawCredits(G, ctx, S) {
    skyGradient(ctx, [[0, '#0d1332'], [0.6, '#1c2450'], [1, '#3a2c50']]);
    drawStars(ctx, S.t, 0.9);
    drawMoon(ctx, 842, 84, 27);
    mountainLayer(ctx, 486, 190, '#141b3d', 606);
    drawGround(ctx, '#11162e', '#1a2044', S.t, 3);
    var memCount = flagVal(G, 'fagulhas_memoria', 0) | 0;
    var lines = [
      ['Legends of Eldoria', 'bold 46px Georgia, serif', '#ffe9b0', 0],
      ['A Chama da Serra', 'italic 23px Georgia, serif', '#e8e2ff', 44],
      ['—', '18px Georgia, serif', '#ffd98a', 88],
      ['História, mundo e jogo', '16px Georgia, serif', '#a89fd0', 132],
      ['Jean', 'bold 24px Georgia, serif', '#fff3d6', 164],
      ['Remake feito com o Zoro', '19px Georgia, serif', '#d8d2f2', 216],
      ['Fagulhas de memória encontradas: ' + memCount + ' / 3', '17px Georgia, serif', '#ffd98a', 262],
      ['“Quem conhece a casa bate na porta.”', 'italic 18px Georgia, serif', '#c9b8ff', 314]
    ];
    // rolagem suave: sobe do rodapé e assenta; depois a cartela final assume
    var scrollK = easeInOut(clamp(S.creditsT / 10.5, 0, 1));
    var baseY = lerp(H + 70, 196, scrollK);
    var fadeOut = clamp((S.creditsT - 11.2) / 1.6, 0, 1);
    ctx.textAlign = 'center';
    lines.forEach(function (ln, i) {
      var y = baseY + ln[3];
      var edge = clamp((y - 40) / 90, 0, 1) * clamp((H - 30 - y) / 90, 0, 1);
      ctx.save();
      ctx.globalAlpha = edge * (1 - fadeOut);
      ctx.font = ln[1]; ctx.fillStyle = ln[2];
      if (i === 0) { ctx.shadowColor = 'rgba(255,190,110,0.85)'; ctx.shadowBlur = 20; }
      ctx.fillText(ln[0], W / 2, y);
      ctx.restore();
    });
    // cartela final elegante
    var cardK = clamp((S.creditsT - 11.6) / 1.8, 0, 1);
    if (cardK > 0) {
      var ca = easeOut(cardK);
      ctx.save();
      ctx.globalAlpha = ca;
      drawFlameAt(ctx, W / 2, 218, 1.35 + Math.sin(S.t * 3) * 0.05, S.t);
      ctx.textAlign = 'center';
      ctx.font = 'bold 52px Georgia, serif';
      ctx.fillStyle = '#ffe9b0';
      ctx.shadowColor = 'rgba(255,190,110,0.9)'; ctx.shadowBlur = 24;
      ctx.fillText('Fim', W / 2, 316);
      ctx.shadowBlur = 0;
      var lw = 170 * easeOut(clamp((S.creditsT - 12.2) / 1.4, 0, 1));
      ctx.strokeStyle = 'rgba(255,217,138,0.85)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W / 2 - lw, 344); ctx.lineTo(W / 2 - 16, 344);
      ctx.moveTo(W / 2 + 16, 344); ctx.lineTo(W / 2 + lw, 344);
      ctx.stroke();
      ctx.fillStyle = '#ffe9b0';
      ctx.save(); ctx.translate(W / 2, 344); ctx.rotate(Math.PI / 4);
      ctx.fillRect(-5.5, -5.5, 11, 11); ctx.restore();
      ctx.font = 'italic 23px Georgia, serif';
      ctx.fillStyle = '#fff3d6';
      ctx.fillText('obrigado por jogar', W / 2, 388);
      ctx.font = '16px Georgia, serif';
      ctx.fillStyle = '#c9b8ff';
      ctx.fillText('Deixe uma luz acesa na janela.', W / 2, 428);
      ctx.restore();
    }
    if (S.creditsT > 3) {
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(S.t * 3);
      ctx.font = '15px sans-serif'; ctx.fillStyle = '#e8e2ff';
      ctx.fillText('Toque ou aperte E para voltar ao menu', W / 2, 506);
      ctx.restore();
    }
  }

  /* ---------------- registro ---------------- */
  function registerAll(G) {
    if (!G || !G.register) return false;
    G.register('cap2-inicio', sceneInicio);
    G.register('cap2-serra', sceneSerra);
    G.register('cap2-santuario', sceneSantuario);
    G.register('final', sceneFinal);
    return true;
  }
  if (typeof window !== 'undefined') {
    if (!registerAll(window.Game)) {
      window.addEventListener('load', function () { registerAll(window.Game); });
    }
  }
})();
