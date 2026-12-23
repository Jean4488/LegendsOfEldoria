/* Legends of Eldoria — Remake · Frente D
   Capítulo II "A Chama da Serra" + chefão O Chamador + Final.
   Usa somente a API da SPEC (Game/Art/GameAudio), sempre com guardas:
   se arte/áudio de outra frente faltar, desenha procedural e segue o jogo. */
(function () {
  'use strict';

  var W = 960, H = 540, GROUND = 470;
  var PLAYER_MAX_HP = 100;
  var FAGULHA_DMG = 22, FAGULHA_CD = 0.38;
  var CLARAO_DMG = 18, CLARAO_CD = 6.5, CLARAO_R = 210;

  /* ---------------- utilidades ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function dist(x1, y1, x2, y2) { var dx = x2 - x1, dy = y2 - y1; return Math.sqrt(dx * dx + dy * dy); }
  function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() / 1000 : Date.now() / 1000; }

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
    try { if (G.fade) { G.fade(once); setTimeout(once, 1200); return; } } catch (e) {}
    once();
  }
  function gotoScene(G, id) { try { if (G.goto) G.goto(id); } catch (e) {} }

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
    v = clamp(Math.round(v), 0, PLAYER_MAX_HP);
    if (G.state) { G.state.hp = v; G.state.maxHp = PLAYER_MAX_HP; }
    player(G).hp = v;
    return v;
  }
  function getHp(G) {
    if (G.state && typeof G.state.hp === 'number') return G.state.hp;
    return typeof player(G).hp === 'number' ? player(G).hp : PLAYER_MAX_HP;
  }
  function heal(G, S, amount, why) {
    var before = getHp(G);
    var after = setHp(G, before + amount);
    if (after > before) {
      burst(S, player(G).x, feetY(G, S) - 50, 14, '#ffd98a', 60, -50);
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
      hidePlayer: false, claraoHintShown: false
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
  function burst(S, x, y, n, color, speed, vyBase) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = speed * (0.3 + Math.random() * 0.9);
      S.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + (vyBase || 0),
        life: 0.5 + Math.random() * 0.7, maxLife: 1.2, color: color,
        size: 1.6 + Math.random() * 3
      });
    }
    if (S.particles.length > 420) S.particles.splice(0, S.particles.length - 420);
  }
  function updateParticles(S, dt) {
    var i, p;
    for (i = S.particles.length - 1; i >= 0; i--) {
      p = S.particles[i];
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 26 * dt; p.vx *= (1 - 1.6 * dt);
      if (p.life <= 0) S.particles.splice(i, 1);
    }
    for (i = S.rings.length - 1; i >= 0; i--) {
      var r = S.rings[i];
      r.r += r.speed * dt; r.alpha -= dt * 1.5;
      if (r.alpha <= 0 || r.r > r.maxR) S.rings.splice(i, 1);
    }
  }
  function drawParticles(ctx, S) {
    var i, p;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < S.particles.length; i++) {
      p = S.particles[i];
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1) * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.283); ctx.fill();
    }
    for (i = 0; i < S.rings.length; i++) {
      var r = S.rings[i];
      ctx.globalAlpha = clamp(r.alpha, 0, 1);
      ctx.strokeStyle = r.color; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 6.283); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------------- inimigos: as Sombras ---------------- */
  var ENEMY_TYPES = {
    rastejante: { hp: 30, r: 34, dmg: 8, speed: 58 },
    investidora: { hp: 44, r: 36, dmg: 14, speed: 46 },
    tecela: { hp: 30, r: 32, dmg: 10, speed: 72 }
  };
  function spawnEnemy(S, type, x, opts) {
    opts = opts || {};
    var base = ENEMY_TYPES[type] || ENEMY_TYPES.rastejante;
    var e = {
      type: type, x: x, y: type === 'tecela' ? GROUND - 108 : GROUND,
      hp: base.hp, maxHp: base.hp, r: base.r, dmg: base.dmg,
      dir: -1, t: Math.random() * 6, state: 'stalk', stateT: 0,
      shootT: 1.6 + Math.random(), touchCd: 0, stun: 0, flash: 0,
      kx: 0, dashDir: -1, dashCd: 1 + Math.random(), side: opts.side || (x < W / 2 ? -1 : 1),
      slow: opts.slow || 1, born: 0
    };
    S.enemies.push(e);
    burst(S, x, e.y - 30, 16, '#8d7bd8', 70, -20);
    return e;
  }
  function enemyCenterY(e) { return e.type === 'tecela' ? e.y : e.y - 34; }

  function damagePlayer(G, S, dmg, fromX) {
    if (S.dead || S.talking || S.invuln > 0 || S.phase === 'vitoria' || S.phase === 'finalizado') return false;
    var hp = setHp(G, getHp(G) - dmg);
    S.invuln = 1.0;
    S.hurtFlash = 0.45;
    S.shake = Math.max(S.shake, 5);
    sfx(G, 'dano');
    burst(S, player(G).x, centerY(G, S), 10, '#ff8a7a', 90, -30);
    var p = player(G);
    if (typeof p.vx === 'number') p.vx = (p.x < fromX ? -1 : 1) * 190;
    if (hp <= 0) {
      S.dead = true;
      S.deadTimer = 5; // o core mostra "Você caiu…"; isto é só rede de segurança
      try { if (G.die) G.die(); else if (G.gameOver) G.gameOver(); else if (G.onDeath) G.onDeath(); } catch (e) {}
    }
    return true;
  }

  function damageEnemy(G, S, e, dmg, kx, stun) {
    e.hp -= dmg;
    e.flash = 0.16;
    if (kx) e.kx += kx;
    if (stun) { e.stun = Math.max(e.stun, stun); if (e.state === 'dash' || e.state === 'telegraph') { e.state = 'tired'; e.stateT = 1.0; } }
    burst(S, e.x, enemyCenterY(e), 8, '#ffe6a3', 110, -20);
    if (e.hp <= 0 && !e.dead) {
      e.dead = true;
      burst(S, e.x, enemyCenterY(e), 30, '#b9a7ff', 150, -40);
      burst(S, e.x, enemyCenterY(e), 14, '#ffd98a', 90, -70);
      sfx(G, 'golpe');
      if (S.onEnemyDeath) S.onEnemyDeath(e);
    } else {
      sfx(G, 'golpe');
    }
  }

  function updateEnemies(G, S, dt) {
    var p = player(G), px = p.x, pFeet = feetY(G, S), pCenter = centerY(G, S);
    for (var i = S.enemies.length - 1; i >= 0; i--) {
      var e = S.enemies[i];
      if (e.dead) { S.enemies.splice(i, 1); continue; }
      e.t += dt; e.born += dt;
      e.flash = Math.max(0, e.flash - dt);
      e.touchCd = Math.max(0, e.touchCd - dt);
      e.x += e.kx * dt; e.kx *= (1 - 6 * dt);
      e.x = clamp(e.x, 36, W - 36);
      if (S.talking || S.dead) continue;
      if (e.stun > 0) { e.stun -= dt; continue; }
      var dx = px - e.x, adx = Math.abs(dx);
      e.dir = dx < 0 ? -1 : 1;

      if (e.type === 'rastejante') {
        if (adx > 34) e.x += e.dir * ENEMY_TYPES.rastejante.speed * e.slow * dt;
        e.y = GROUND;
      } else if (e.type === 'investidora') {
        e.dashCd = Math.max(0, e.dashCd - dt);
        if (e.state === 'stalk') {
          if (adx > 60) e.x += e.dir * ENEMY_TYPES.investidora.speed * dt;
          if (adx < 350 && adx > 70 && e.dashCd <= 0 && pFeet > GROUND - 90) {
            e.state = 'telegraph'; e.stateT = 0.75; e.dashDir = e.dir;
          }
        } else if (e.state === 'telegraph') {
          e.stateT -= dt; e.dashDir = e.dir;
          if (e.stateT <= 0) { e.state = 'dash'; e.stateT = 0.48; sfx(G, 'golpe'); }
        } else if (e.state === 'dash') {
          e.stateT -= dt;
          e.x += e.dashDir * 435 * dt;
          if (Math.random() < 0.7) burst(S, e.x, GROUND - 16, 1, '#6f5bb5', 30, -10);
          if (e.stateT <= 0 || e.x <= 40 || e.x >= W - 40) { e.state = 'tired'; e.stateT = 1.15; }
        } else if (e.state === 'tired') {
          e.stateT -= dt;
          if (e.stateT <= 0) { e.state = 'stalk'; e.dashCd = 1.7; }
        }
        e.y = GROUND;
      } else if (e.type === 'tecela') {
        var hoverX = clamp(px + e.side * 305, 90, W - 90);
        if (Math.abs(hoverX - e.x) > 8) e.x += (hoverX > e.x ? 1 : -1) * ENEMY_TYPES.tecela.speed * dt;
        e.y = GROUND - 108 + Math.sin(e.t * 2.1) * 10;
        e.shootT -= dt;
        if (e.shootT <= 0) {
          e.shootT = 2.7;
          var a = Math.atan2(pCenter - e.y, px - e.x);
          S.orbs.push({ x: e.x, y: e.y, vx: Math.cos(a) * 152, vy: Math.sin(a) * 152, life: 5, dmg: 10 });
          sfx(G, 'fagulha');
        }
      }

      // separação simples entre sombras
      for (var j = 0; j < S.enemies.length; j++) {
        var o = S.enemies[j];
        if (o !== e && !o.dead && Math.abs(o.x - e.x) < 44 && o.type !== 'tecela' && e.type !== 'tecela') {
          e.x += (e.x < o.x ? -1 : 1) * 26 * dt;
        }
      }

      // contato
      var cy = enemyCenterY(e);
      var touching = e.type === 'tecela'
        ? dist(px, pCenter, e.x, cy) < 48
        : (adx < 42 && pFeet > GROUND - 78);
      if (touching && e.touchCd <= 0 && e.born > 0.5) {
        if (damagePlayer(G, S, e.dmg, e.x)) e.touchCd = 0.9;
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
    if (S.fagulhaCd > 0 || S.talking || S.dead) return false;
    S.fagulhaCd = FAGULHA_CD;
    var px = player(G).x, py = centerY(G, S) - 6;
    var target = nearestTarget(G, S);
    var vx, vy;
    if (target) {
      var a = Math.atan2(target.y - py, target.x - px);
      vx = Math.cos(a) * 640; vy = Math.sin(a) * 640;
    } else {
      vx = playerDir(G) * 640; vy = -36;
    }
    S.shots.push({ x: px + playerDir(G) * 20, y: py, vx: vx, vy: vy, life: 1.1 });
    burst(S, px + playerDir(G) * 24, py, 5, '#ffd98a', 60, 0);
    sfx(G, 'fagulha');
    if (S.onShoot) S.onShoot();
    return true;
  }
  function castClarao(G, S) {
    if (!has(G, 'clarao_aprendido')) {
      if (!S.claraoHintShown) { S.claraoHintShown = true; toast(G, 'Elian ainda não aprendeu o Clarão.'); }
      return false;
    }
    if (S.claraoCd > 0 || S.talking || S.dead) return false;
    S.claraoCd = CLARAO_CD;
    var px = player(G).x, py = centerY(G, S);
    S.flash = Math.max(S.flash, 0.35);
    S.rings.push({ x: px, y: py, r: 24, maxR: CLARAO_R + 40, speed: 560, alpha: 0.95, color: '#ffe9b0' });
    burst(S, px, py, 34, '#ffe9b0', 260, -30);
    sfx(G, 'chama');
    var hitAny = false;
    S.enemies.slice().forEach(function (e) {
      if (!e.dead && dist(px, py, e.x, enemyCenterY(e)) <= CLARAO_R + e.r) {
        hitAny = true;
        damageEnemy(G, S, e, CLARAO_DMG, (e.x < px ? -1 : 1) * 300, 2.3);
      }
    });
    if (S.onClarao) S.onClarao(hitAny);
    return true;
  }

  function updateCombat(G, S, dt) {
    S.fagulhaCd = Math.max(0, S.fagulhaCd - dt);
    S.claraoCd = Math.max(0, S.claraoCd - dt);
    S.invuln = Math.max(0, S.invuln - dt);
    S.hurtFlash = Math.max(0, S.hurtFlash - dt);
    S.interactLock = Math.max(0, S.interactLock - dt);
    S.flash = Math.max(0, S.flash - dt);
    S.shake = Math.max(0, S.shake - dt * 22);
    S.dark = lerp(S.dark, S.darkTarget, Math.min(1, dt * 2.2));

    if (S.dead) {
      S.deadTimer -= dt;
      var st = G.state || {};
      var coreHandling = st.dead || st.gameOver || st.death || st.overlay || st.paused;
      if (S.deadTimer <= 0 && !coreHandling && st.scene === S.sceneId) {
        // Rede de segurança: se o core não mostrou a tela de queda, retenta daqui.
        setHp(G, PLAYER_MAX_HP);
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

    // projéteis de luz
    for (var i = S.shots.length - 1; i >= 0; i--) {
      var sh = S.shots[i];
      sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.life -= dt;
      if (Math.random() < 0.85) {
        S.particles.push({ x: sh.x, y: sh.y, vx: -sh.vx * 0.06, vy: -sh.vy * 0.06 - 12, life: 0.32, maxLife: 0.32, color: '#ffce6b', size: 2.6 });
      }
      var consumed = sh.life <= 0 || sh.x < -30 || sh.x > W + 30 || sh.y < -30 || sh.y > H + 30;
      if (!consumed) {
        for (var j = 0; j < S.enemies.length; j++) {
          var e = S.enemies[j];
          if (!e.dead && dist(sh.x, sh.y, e.x, enemyCenterY(e)) <= e.r + 12) {
            damageEnemy(G, S, e, FAGULHA_DMG, (sh.vx > 0 ? 1 : -1) * 90, 0);
            consumed = true; break;
          }
        }
      }
      if (!consumed && S.boss && S.boss.active && S.bossHitTest && S.bossHitTest(sh.x, sh.y)) {
        if (S.onBossHit) S.onBossHit(FAGULHA_DMG, sh);
        consumed = true;
      }
      if (consumed) S.shots.splice(i, 1);
    }

    // orbes das Tecelãs
    var px = player(G).x, py = centerY(G, S);
    for (var k = S.orbs.length - 1; k >= 0; k--) {
      var orb = S.orbs[k];
      if (!S.talking && !S.dead) { orb.x += orb.vx * dt; orb.y += orb.vy * dt; orb.life -= dt; }
      if (orb.life <= 0 || orb.x < -30 || orb.x > W + 30 || orb.y > GROUND + 6) { S.orbs.splice(k, 1); continue; }
      if (dist(orb.x, orb.y, px, py) < 34) {
        damagePlayer(G, S, orb.dmg, orb.x);
        S.orbs.splice(k, 1);
      }
    }

    updateEnemies(G, S, dt);
    updateParticles(S, dt);
  }

  function drawProjectiles(ctx, S) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    S.shots.forEach(function (sh) {
      var g = ctx.createRadialGradient(sh.x, sh.y, 0, sh.x, sh.y, 22);
      g.addColorStop(0, 'rgba(255,246,214,1)');
      g.addColorStop(0.35, 'rgba(255,196,84,0.85)');
      g.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sh.x, sh.y, 22, 0, 6.283); ctx.fill();
    });
    S.orbs.forEach(function (orb) {
      var g = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, 20);
      g.addColorStop(0, 'rgba(226,214,255,0.95)');
      g.addColorStop(0.4, 'rgba(140,110,230,0.8)');
      g.addColorStop(1, 'rgba(90,60,180,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(orb.x, orb.y, 20, 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(190,170,255,0.55)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(orb.x, orb.y - 14); ctx.lineTo(orb.x + 10, orb.y + 8); ctx.lineTo(orb.x - 10, orb.y + 8);
      ctx.closePath(); ctx.stroke();
    });
    ctx.restore();
  }

  /* ---------------- desenho: fundos ---------------- */
  function skyGradient(ctx, stops) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function drawStars(ctx, t, alpha) {
    ctx.save();
    STARS.forEach(function (s) {
      ctx.globalAlpha = alpha * (0.45 + 0.55 * Math.abs(Math.sin(t * 0.9 + s.p)));
      ctx.fillStyle = '#e8ecff';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.s, 0, 6.283); ctx.fill();
    });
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
  function mountainLayer(ctx, baseY, amp, color, seed, offset) {
    var r = seeded(seed);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(-40, baseY);
    var x = -40;
    while (x < W + 40) {
      var peakX = x + 70 + r() * 120;
      ctx.lineTo(peakX, baseY - amp * (0.45 + r() * 0.75));
      x = peakX + 60 + r() * 110;
      ctx.lineTo(x, baseY - amp * (0.12 + r() * 0.25));
    }
    ctx.lineTo(W + 40, baseY); ctx.closePath(); ctx.fill();
    if (offset) { /* camada já deslocada pelo seed */ }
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
    ctx.strokeStyle = 'rgba(255,230,180,0.10)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, GROUND + 1); ctx.lineTo(W, GROUND + 1); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,200,160,0.35)'; ctx.lineWidth = 1.6;
    GRASS.forEach(function (g) {
      var x = (g.x + (seedShift || 0)) % W;
      var sway = Math.sin(t * 1.6 + g.p) * 2;
      ctx.beginPath(); ctx.moveTo(x, GROUND + 4);
      ctx.quadraticCurveTo(x + sway, GROUND - g.h * 0.6, x + sway * 1.6, GROUND - g.h);
      ctx.stroke();
    });
  }
  function drawPlatforms(ctx, platforms, stoneColor, mossColor) {
    platforms.forEach(function (pl) {
      ctx.fillStyle = stoneColor;
      ctx.beginPath();
      ctx.moveTo(pl.x, pl.y);
      ctx.lineTo(pl.x + pl.w, pl.y);
      ctx.lineTo(pl.x + pl.w - 14, pl.y + 20);
      ctx.lineTo(pl.x + 18, pl.y + 24);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = mossColor;
      ctx.fillRect(pl.x, pl.y - 4, pl.w, 6);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(pl.x + 8, pl.y + 5, pl.w - 30, 3);
    });
  }
  function drawFog(ctx, t, alpha) {
    ctx.save();
    for (var i = 0; i < 4; i++) {
      var y = 350 + i * 34;
      var x = ((t * (9 + i * 4) + i * 300) % (W + 480)) - 240;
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

  function bgDuskVillage(ctx, t) {
    skyGradient(ctx, [[0, '#2c2a55'], [0.45, '#7a4468'], [0.72, '#d97b4f'], [1, '#f2a65a']]);
    drawStars(ctx, t, 0.5);
    // sol se pondo atrás da serra
    var sunY = 392 + Math.min(26, t * 0.55);
    var g = ctx.createRadialGradient(790, sunY, 8, 790, sunY, 190);
    g.addColorStop(0, 'rgba(255,214,140,0.95)'); g.addColorStop(0.25, 'rgba(255,160,80,0.55)');
    g.addColorStop(1, 'rgba(255,140,70,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(790, sunY, 190, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffe3ae'; ctx.beginPath(); ctx.arc(790, sunY, 34, 0, 6.283); ctx.fill();
    backdropImage(ctx, '../game/prologue/art/largo.webp', 0.34);
    mountainLayer(ctx, 452, 210, 'rgba(58,48,92,0.85)', 777);
    mountainLayer(ctx, 472, 130, 'rgba(38,34,66,0.95)', 313);
    TREES.forEach(function (tr) { if (tr.layer === 2) pine(ctx, tr.x, GROUND + 4, tr.h * 0.8, '#1d2340'); });
    drawHouse(ctx, 46, GROUND, 190, 132, '#4a3a4e', '#33263e', true, true);
    drawHouse(ctx, 268, GROUND, 140, 100, '#41324a', '#2c2138', true, false);
    drawGround(ctx, '#241f3d', '#332a4a', t, 0);
    drawFog(ctx, t, 0.10);
  }
  function bgSerra(ctx, t, segment) {
    skyGradient(ctx, [[0, '#070b24'], [0.55, '#101736'], [1, '#1c2450']]);
    drawStars(ctx, t, 0.95);
    drawMoon(ctx, 828, 82, 30);
    mountainLayer(ctx, 458, 250, '#141b3d', 900 + segment * 37);
    mountainLayer(ctx, 474, 160, '#0e1330', 500 + segment * 53);
    // chama distante no santuário, tremendo
    var fx = 884, fy = 196 + Math.sin(t * 2.3) * 3;
    var g = ctx.createRadialGradient(fx, fy, 2, fx, fy, 58);
    g.addColorStop(0, 'rgba(255,220,150,0.9)'); g.addColorStop(1, 'rgba(255,160,70,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, 58, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffe6b0'; ctx.beginPath(); ctx.arc(fx, fy, 4.5 + Math.sin(t * 7) * 1.2, 0, 6.283); ctx.fill();
    TREES.forEach(function (tr) {
      var x = (tr.x + segment * 173) % (W + 80) - 40;
      if (tr.layer === 0) pine(ctx, x, GROUND + 2, tr.h * 0.62, '#101736');
      else if (tr.layer === 1) pine(ctx, x, GROUND + 6, tr.h * 0.85, '#0b1029');
    });
    drawGround(ctx, '#11162e', '#1a2044', t, segment * 211);
    // marco de pedra do trecho
    ctx.fillStyle = '#2a3157';
    ctx.fillRect(52, GROUND - 64, 30, 64);
    ctx.fillStyle = '#ffd98a';
    ctx.font = 'bold 20px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(['I', 'II', 'III'][segment - 1] || '', 67, GROUND - 34);
    drawFog(ctx, t, 0.16);
  }
  function bgSanctuary(ctx, t, flameScale, dark) {
    skyGradient(ctx, [[0, '#05081c'], [0.6, '#0d1332'], [1, '#1a1f47']]);
    drawStars(ctx, t, 1 - dark * 0.6);
    drawMoon(ctx, 120, 76, 26);
    mountainLayer(ctx, 462, 235, '#101736', 4242);
    mountainLayer(ctx, 476, 140, '#0b1029', 1717);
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
    drawFog(ctx, t, 0.13);
  }
  function bgDawnVillage(ctx, t) {
    skyGradient(ctx, [[0, '#3a4a7d'], [0.45, '#c97a6b'], [0.75, '#f4b26a'], [1, '#ffd9a0']]);
    drawStars(ctx, t, 0.18);
    var g = ctx.createRadialGradient(812, 356, 10, 812, 356, 230);
    g.addColorStop(0, 'rgba(255,232,170,0.95)'); g.addColorStop(0.3, 'rgba(255,190,110,0.5)');
    g.addColorStop(1, 'rgba(255,180,100,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(812, 356, 230, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#fff0c4'; ctx.beginPath(); ctx.arc(812, 356, 36, 0, 6.283); ctx.fill();
    backdropImage(ctx, '../game/prologue/art/largo.webp', 0.42);
    mountainLayer(ctx, 456, 190, 'rgba(84,70,104,0.8)', 777);
    mountainLayer(ctx, 474, 115, 'rgba(64,54,88,0.92)', 313);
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
    drawGround(ctx, '#3a3050', '#4c3f5e', t, 40);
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
    ctx.save();
    if (S.invuln > 0 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.45;
    // sombra no chão
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(p.x, Math.min(GROUND, feet) + 5, 24, 6, 0, 0, 6.283); ctx.fill();
    var A = art(), drew = false;
    if (A && A.drawBoy) {
      try {
        var frame = moving ? Math.floor(t * 11) % 6 : Math.floor(t * 2) % 6;
        A.drawBoy(ctx, p.x, p.y, playerDir(G), frame, { lantern: S.lanternOn, moving: moving, onGround: p.onGround });
        drew = true;
      } catch (e) {}
    }
    if (!drew) proceduralBoy(ctx, p.x, feet, playerDir(G), t, moving, 1);
    ctx.restore();
    drawLantern(ctx, p.x + playerDir(G) * 27, feet - 46, S.lanternOn, t);
  }
  function drawLantern(ctx, x, y, on, t) {
    ctx.save();
    if (on) {
      var flick = 1 + Math.sin(t * 11) * 0.05 + Math.sin(t * 23) * 0.03;
      var g = ctx.createRadialGradient(x, y, 4, x, y, 165 * flick);
      g.addColorStop(0, 'rgba(255,220,150,0.42)');
      g.addColorStop(0.5, 'rgba(255,180,90,0.16)');
      g.addColorStop(1, 'rgba(255,160,70,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 165 * flick, 0, 6.283); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.strokeStyle = '#3a2c1e'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(x, y - 13, 6, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#4a3826'; ctx.fillRect(x - 9, y - 13, 18, 5);
    ctx.fillStyle = on ? '#ffd98a' : '#3c4258';
    ctx.fillRect(x - 8, y - 8, 16, 19);
    ctx.strokeStyle = '#33261a'; ctx.lineWidth = 2; ctx.strokeRect(x - 8, y - 8, 16, 19);
    if (on) drawFlameAt(ctx, x, y + 9, 0.34, t);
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
      try { A.drawGrandpa(ctx, x, feet, dir, Math.floor(t * 2) % 6, {}); return; } catch (e) {}
    }
    proceduralGrandpa(ctx, x, feet, dir, t);
  }
  function drawMartaAt(ctx, x, feet, dir, t) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x, feet + 5, 24, 6, 0, 0, 6.283); ctx.fill();
    var A = art();
    if (A && A.drawMarta) {
      try { A.drawMarta(ctx, x, feet, dir, Math.floor(t * 2) % 6, {}); return; } catch (e) {}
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
    var body = e.flash > 0 ? '#cfc4ff' : '#171233';
    var rim = e.flash > 0 ? '#ffffff' : 'rgba(140,120,230,0.55)';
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
  function drawEnemy(ctx, e, t) {
    // telegrafia da investida: linha no chão
    if (e.type === 'investidora' && e.state === 'telegraph') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,90,74,' + (0.35 + 0.4 * Math.abs(Math.sin(t * 14))) + ')';
      ctx.lineWidth = 4; ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.moveTo(e.x + e.dashDir * 30, GROUND - 8);
      ctx.lineTo(e.x + e.dashDir * 300, GROUND - 8);
      ctx.stroke(); ctx.restore();
    }
    var A = art(), drew = false;
    if (A && A.drawShadow) {
      try {
        ctx.save();
        if (e.flash > 0) ctx.globalAlpha = 0.75;
        A.drawShadow(ctx, e.type, e.x, e.y, t + e.t, clamp(e.hp / e.maxHp, 0, 1));
        ctx.restore();
        drew = true;
      } catch (err) { try { ctx.restore(); } catch (e2) {} }
    }
    if (!drew) proceduralShadow(ctx, e, t);
    else if (e.stun > 0) {
      ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('✦ ✦', e.x, enemyCenterY(e) - 52 + Math.sin(t * 6) * 3);
    }
    // barra de vida pequena
    if (e.hp < e.maxHp) {
      var w = 52, y = enemyCenterY(e) - (e.type === 'tecela' ? 56 : 66);
      ctx.fillStyle = 'rgba(10,8,26,0.72)'; ctx.fillRect(e.x - w / 2, y, w, 6);
      ctx.fillStyle = '#b9a7ff'; ctx.fillRect(e.x - w / 2 + 1, y + 1, (w - 2) * clamp(e.hp / e.maxHp, 0, 1), 4);
    }
  }

  /* ---------------- HUD de habilidades + escuridão ---------------- */
  function drawAbilityHud(G, ctx, S, t) {
    var claraoKnown = has(G, 'clarao_aprendido');
    UI.claraoBtn = claraoKnown ? { x: 896, y: 252, r: 33 } : null;
    UI.onClarao = claraoKnown ? function () {} : null;
    // Fagulha (recarga)
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(16,14,38,0.72)';
    ctx.beginPath(); ctx.arc(896, 168, 27, 0, 6.283); ctx.fill();
    ctx.strokeStyle = S.fagulhaCd <= 0 ? '#ffd98a' : 'rgba(255,217,138,0.35)';
    ctx.lineWidth = 2.4; ctx.stroke();
    if (S.fagulhaCd > 0) {
      ctx.fillStyle = 'rgba(10,8,26,0.66)';
      ctx.beginPath(); ctx.moveTo(896, 168);
      ctx.arc(896, 168, 27, -Math.PI / 2, -Math.PI / 2 + (S.fagulhaCd / FAGULHA_CD) * Math.PI * 2);
      ctx.closePath(); ctx.fill();
    }
    ctx.font = '21px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('⚔', 896, 169);
    ctx.font = 'bold 11px sans-serif'; ctx.fillStyle = '#e8e2ff';
    ctx.fillText('J/F', 896, 205);
    // Clarão (botão ✨ tocável)
    if (claraoKnown) {
      var ready = S.claraoCd <= 0;
      var pulse = ready ? 1 + Math.sin(t * 5) * 0.05 : 1;
      ctx.fillStyle = ready ? 'rgba(84,58,16,0.85)' : 'rgba(16,14,38,0.72)';
      ctx.beginPath(); ctx.arc(896, 252, 33 * pulse, 0, 6.283); ctx.fill();
      ctx.strokeStyle = ready ? '#ffe9b0' : 'rgba(255,233,176,0.35)';
      ctx.lineWidth = 2.6; ctx.stroke();
      if (!ready) {
        ctx.fillStyle = 'rgba(10,8,26,0.66)';
        ctx.beginPath(); ctx.moveTo(896, 252);
        ctx.arc(896, 252, 33, -Math.PI / 2, -Math.PI / 2 + (S.claraoCd / CLARAO_CD) * Math.PI * 2);
        ctx.closePath(); ctx.fill();
        ctx.font = 'bold 15px sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText(Math.ceil(S.claraoCd), 896, 253);
      } else {
        ctx.font = '25px sans-serif';
        ctx.fillText('✨', 896, 253);
      }
      ctx.font = 'bold 11px sans-serif'; ctx.fillStyle = '#e8e2ff';
      ctx.fillText('L', 896, 296);
    }
    ctx.restore();
  }
  function drawDarkness(G, ctx, S) {
    if (S.dark <= 0.01 && S.hurtFlash <= 0 && S.flash <= 0) return;
    ctx.save();
    if (S.dark > 0.01) {
      var px = player(G).x, py = centerY(G, S);
      var radius = lerp(430, 150, S.dark) + (S.memoriesLit || 0) * 55;
      var g = ctx.createRadialGradient(px, py, radius * 0.35, px, py, radius);
      g.addColorStop(0, 'rgba(2,3,12,0)');
      g.addColorStop(1, 'rgba(2,3,12,' + (0.94 * S.dark) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(2,3,12,' + (0.35 * S.dark) + ')';
      ctx.fillRect(0, 0, W, 90); ctx.fillRect(0, H - 70, W, 70);
    }
    if (S.hurtFlash > 0) {
      var hg = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.78);
      hg.addColorStop(0, 'rgba(200,40,30,0)');
      hg.addColorStop(1, 'rgba(200,40,30,' + (S.hurtFlash * 0.85) + ')');
      ctx.fillStyle = hg; ctx.fillRect(0, 0, W, H);
    }
    if (S.flash > 0) {
      ctx.fillStyle = 'rgba(255,240,200,' + (S.flash * 0.75) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }
  function promptBubble(ctx, x, y, text, t) {
    var bob = Math.sin(t * 4) * 3;
    ctx.save();
    ctx.font = 'bold 15px sans-serif';
    var w = ctx.measureText(text).width + 26;
    ctx.fillStyle = 'rgba(14,12,34,0.88)';
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - w / 2, y - 20 + bob, w, 34, 10);
    else ctx.rect(x - w / 2, y - 20 + bob, w, 34);
    ctx.fill(); ctx.stroke();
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
    manualPlayer: true,
    groundY: GROUND,
    platforms: [],
    enter: function (G) {
      ensurePointer();
      var S = inicioState = newState();
      S.sceneId = 'cap2-inicio';
      S.checkpointScene = 'cap2-inicio';
      S.phase = 'intro';
      S.tomasX = 430; S.tomasDir = -1; S.piuT = 0; S.shotDone = false;
      if (G.state) { G.state.chapter = 2; G.state.showHp = false; }
      // começo do capítulo: zera o progresso do cap. 2 (replay/retry limpos)
      flag(G, 'cap2_iniciado', true);
      flag(G, 'lanterna_recebida', true);
      flag(G, 'cap2_trecho', 1);
      flag(G, 'clarao_aprendido', false);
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
      setHp(G, PLAYER_MAX_HP);
      spawnPlayer(G, 200, 1);
      music(G, 'noite');
      objective(G, 'Capítulo II — A Chama da Serra');
      checkpoint(G, 'cap2-inicio');
      S.onShoot = function () {
        if (S.phase === 'teste' && !S.shotDone) {
          S.shotDone = true;
          setTimeout(function () {
            if (inicioState !== S) return;
            say(G, S, [
              { who: 'Tomás', text: 'Isso. Viu? A Fagulha não é raiva, passarinho. É lembrança acesa. As Sombras não suportam ser lembradas do que já foram.' },
              { who: 'Elian', text: 'E se elas chamarem com a sua voz de novo, vô?' },
              { who: 'Tomás', text: 'Aí você lembra do aviso: quem conhece a casa bate na porta. Voz que chama do escuro, a gente não responde de primeira. Nunca.' },
              { who: 'Tomás', text: 'Vem. A trilha da serra espera — e o Piu já foi na frente, o exibido.' }
            ], function () {
              S.phase = 'seguir';
              objective(G, 'Siga Tomás pela trilha da serra →');
            });
          }, 450);
        }
      };
      say(G, S, [
        { who: 'Narrador', text: 'O entardecer caía sobre Brumavale quando Elian contou tudo: o silêncio do largo, a sombra atrás do poço, a voz igualzinha à do avô chamando “passarinho”.' },
        { who: 'Tomás', text: 'Você fez bem em não responder. E fez melhor ainda em me contar. Tem coisa que criança nenhuma devia carregar sozinha… mas tem chama que só acende na mão de quem ela escolhe.' },
        { who: 'Elian', text: 'A chama da serra, vô? Aquela que tremeu?' },
        { who: 'Tomás', text: 'Uma das Sete Chamas da Vigília. Sua avó Lúcia guardou essa chama antes de mim. Hoje ela está fraca — e algo do outro lado do Véu aprendeu o seu apelido.' },
        { who: 'Tomás', text: 'Toma. A Lanterna da Vigília. Ela não queima a mão de quem guarda; ela responde à memória. Onde a luz dela toca, a Sombra lembra que já foi gente — e recua.' },
        { who: 'Elian', text: 'Ela tá… quentinha. Parece coração.' },
        { who: 'Tomás', text: 'É porque reconheceu você. Agora escuta: a lanterna também sabe se defender. Pensa numa lembrança boa, aponta… e solta. Chamamos isso de Fagulha.' },
        { who: 'Tomás', text: 'Testa aí, no ar mesmo: tecla J ou F — no celular, o botão ⚔. Sem medo, passarinho.' }
      ], function () {
        flag(G, 'fagulha_aprendida', true);
        S.phase = 'teste';
        objective(G, 'Teste a Fagulha: J/F ou botão ⚔');
        toast(G, 'Fagulha aprendida! J/F ou ⚔ — projétil de luz.');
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
          ? 'Testa a Fagulha, passarinho: J ou F, ou o botão ⚔. Pensa numa lembrança boa e solta.'
          : 'Fica perto da luz, Elian. E lembra: voz do escuro não se responde de primeira.';
        say(G, S, [{ who: 'Tomás', text: hint }], function () {});
      } else {
        actionPressed(G, S); // mantém a borda do botão atualizada
      }
    },
    draw: function (G, ctx) {
      var S = inicioState; if (!S) return;
      ctx.save(); applyShake(ctx, S);
      bgDuskVillage(ctx, S.t);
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
        promptBubble(ctx, player(G).x, feetY(G, S) - 128, '⚔  J/F — Fagulha!', S.t);
      } else if (!S.talking && S.phase === 'seguir') {
        promptBubble(ctx, 852, GROUND - 120, 'trilha da serra →', S.t);
      }
      drawDarkness(G, ctx, S);
      ctx.restore();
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
    setHp(G, PLAYER_MAX_HP);
    spawnPlayer(G, 96, 1);
    checkpoint(G, 'cap2-serra');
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
  function serraWaves(segment) {
    if (segment === 1) return [
      [{ type: 'rastejante', x: 720, delay: 0.4 }],
      [{ type: 'rastejante', x: 780, delay: 0.3 }, { type: 'rastejante', x: 600, delay: 1.6 }]
    ];
    if (segment === 2) return [
      [{ type: 'investidora', x: 740, delay: 0.4 }],
      [{ type: 'rastejante', x: 640, delay: 0.3 }, { type: 'investidora', x: 820, delay: 1.8 }]
    ];
    return [
      [{ type: 'tecela', x: 720, delay: 0.4 }, { type: 'rastejante', x: 620, delay: 1.4 }],
      [{ type: 'investidora', x: 800, delay: 0.4 }, { type: 'tecela', x: 300, delay: 2.0 }]
    ];
  }
  function serraStartWaves(G, S) {
    S.waves = serraWaves(S.segment);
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
    if (S.segment === 1 && !has(G, 'clarao_aprendido')) {
      S.phase = 'clarao';
      S.tomasX = 300; S.tomasDir = -1;
      say(G, S, [
        { who: 'Elian', text: 'Foram embora… Minha mão tá tremendo, vô.' },
        { who: 'Tomás', text: 'Tremendo e acesa. Escuta, passarinho: quando elas cercarem — e elas vão cercar — a Fagulha não basta. Aí você abre o peito e solta tudo de uma vez.' },
        { who: 'Tomás', text: 'Isso é o Clarão: empurra e atordoa tudo em volta. Custa caro, demora pra voltar — tecla L, ou o botão ✨. Usa só quando precisar.' },
        { who: 'Tomás', text: 'Testa agora, com calma. Pensa na broa, no Piu, na janela acesa… e solta.' }
      ], function () {
        flag(G, 'clarao_aprendido', true);
        S.claraoCd = 0;
        objective(G, 'Teste o Clarão: L ou botão ✨');
        toast(G, 'Clarão aprendido! L ou ✨ — empurra e atordoa Sombras ao redor.');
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
        heal(G, S, PLAYER_MAX_HP, 'A luz da lanterna te aquece');
      });
      return;
    }
    S.phase = 'limpo';
    S.gateOpen = true;
    heal(G, S, 40, 'Tomás divide um gole de chá quente');
    objective(G, 'Trecho limpo — siga a trilha →');
    toast(G, 'O caminho abriu. Siga pela trilha →');
  }

  var sceneSerra = {
    manualPlayer: true,
    groundY: GROUND,
    platforms: SERRA_PLATFORMS,
    enter: function (G) {
      ensurePointer();
      var S = serraState = newState();
      S.sceneId = 'cap2-serra';
      S.checkpointScene = 'cap2-serra';
      if (G.state) { G.state.chapter = 2; G.state.showHp = true; }
      flag(G, 'fagulha_aprendida', true);
      music(G, 'noite');
      S.onClarao = function () {
        if (S.phase === 'clarao' && !S.claraoPracticed) {
          S.claraoPracticed = true;
          setTimeout(function () {
            if (serraState !== S) return;
            say(G, S, [
              { who: 'Tomás', text: 'Isso! Sentiu? O Clarão é a casa inteira acendendo de uma vez. Guarda ele pro cerco, passarinho.' },
              { who: 'Tomás', text: 'Vem. A serra aperta daqui pra cima — e a chama não espera.' }
            ], function () {
              S.phase = 'limpo';
              S.gateOpen = true;
              heal(G, S, 40, 'Tomás divide um gole de chá quente');
              objective(G, 'Trecho limpo — siga a trilha →');
            });
          }, 500);
        }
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
      updateCombat(G, S, dt);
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
          burst(S, c.x, c.y, 26, '#ffd98a', 130, -60);
          sfx(G, 'item');
          toast(G, MEMORIA_TEXTOS[c.segment - 1] + '  (' + count + '/3)');
          heal(G, S, 15, null);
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
      bgSerra(ctx, S.t, S.segment || 1);
      drawPlatforms(ctx, SERRA_PLATFORMS, '#232a4e', '#2e4a3e');
      // coletável
      if (S.coletavel) {
        var c = S.coletavel, bobY = c.y + Math.sin(S.t * 3) * 6;
        var g = ctx.createRadialGradient(c.x, bobY, 2, c.x, bobY, 44);
        g.addColorStop(0, 'rgba(255,230,170,0.95)'); g.addColorStop(1, 'rgba(255,170,80,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, bobY, 44, 0, 6.283); ctx.fill();
        drawFlameAt(ctx, c.x, bobY + 14, 0.55, S.t);
        ctx.fillStyle = 'rgba(255,243,214,0.9)';
        ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('memória', c.x, bobY - 34);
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
      S.enemies.forEach(function (e) { drawEnemy(ctx, e, S.t); });
      drawBoyAt(G, ctx, S, S.t);
      drawProjectiles(ctx, S);
      drawParticles(ctx, S);
      if (S.phase === 'clarao' && !S.talking && has(G, 'clarao_aprendido')) {
        promptBubble(ctx, player(G).x, feetY(G, S) - 128, '✨  L — Clarão!', S.t);
      }
      drawDarkness(G, ctx, S);
      ctx.restore();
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
  var BOSS_MAX_HP = 440;

  function bossSay(G, S, lines, after) {
    // falas curtas no meio da luta: Sombras e chefe pausam (S.talking)
    say(G, S, lines, after || function () {});
  }
  function bossToPhase2(G, S) {
    var b = S.boss;
    b.phase = 2; b.state = 'hover'; b.stateT = 1.6; b.summonT = 5;
    heal(G, S, 25, 'A chama do altar te aquece');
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
    S.lanternOn = false;
    S.darkTarget = 0.92;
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
    S.shake = 9;
    bossSay(G, S, [
      { who: 'O Chamador', text: 'CHEGA DE LUZ. Chega de lembrança. Fica comigo no escuro, passarinho…' },
      { who: 'Elian', text: 'A lanterna… apagou?! Não, não, não…' },
      { who: 'Tomás (lá fora)', text: 'Elian! A lanterna não acende com fogo — acende com memória! Lembra da casa! Lembra de quem você é!' },
      { who: 'Elian', text: 'Memória… Tá. Tá! Eu lembro. Eu lembro de tudo.' }
    ], function () {
      objective(G, 'Lanterna apagada! Reacenda com 3 memórias — chegue perto e aperte E/✋ (0/3)');
      toast(G, 'As memórias brilham no escuro: broa, Trovão e Piu.');
      spawnEnemy(S, 'rastejante', 820, { slow: 0.8 });
      spawnEnemy(S, 'rastejante', 140, { slow: 0.8 });
    });
  }
  function bossMemoryDone(G, S, mem) {
    mem.done = true;
    S.memoriesLit++;
    flag(G, 'memoria_' + mem.id, true);
    sfx(G, 'chama');
    burst(S, mem.x, GROUND - 60, 36, '#ffd98a', 170, -80);
    S.rings.push({ x: mem.x, y: GROUND - 60, r: 20, maxR: 190, speed: 420, alpha: 0.9, color: '#ffe9b0' });
    heal(G, S, 22, 'A memória aquece a lanterna');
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
    S.lanternOn = true;
    S.darkTarget = 0;
    S.flash = 0.9;
    S.shake = 7;
    b.shield = false;
    b.state = 'stunned'; b.stateT = 999;
    b.hp = 1;
    b.x = 600; b.y = GROUND;
    S.enemies.forEach(function (e) { damageEnemy(G, S, e, 999, (e.x < 480 ? -1 : 1) * 240, 3); });
    S.orbs = [];
    sfx(G, 'chama');
    burst(S, player(G).x, centerY(G, S), 60, '#ffe9b0', 300, -60);
    S.rings.push({ x: player(G).x, y: centerY(G, S), r: 30, maxR: 520, speed: 640, alpha: 1, color: '#ffe9b0' });
    music(G, 'chefe');
    say(G, S, [
      { who: 'Elian?', text: 'passarinho… passarinho… vem…' },
      { who: 'Elian', text: 'Não. Passarinho é apelido de quem me ama. Você não sabe meu nome de verdade.' },
      { who: 'O Chamador', text: 'DIZ… DIZ O NOME… EU PRECISO DO NOME…' },
      { who: 'Elian', text: 'Eu sou Elian. Filho da casa da porta azul, neto de Tomás e de Lúcia. Guardião da chama. E eu NÃO respondo a você — eu respondo POR mim!' }
    ], function () {
      S.phase = 'golpe-final';
      objective(G, 'Responda com a Fagulha! J/F ou botão ⚔');
      toast(G, 'O Chamador está atordoado. Um golpe final!');
    });
  }
  function bossVictory(G, S) {
    var b = S.boss;
    S.phase = 'vitoria';
    b.active = false;
    S.enemies.forEach(function (e) { e.dead = true; burst(S, e.x, enemyCenterY(e), 24, '#b9a7ff', 150, -50); });
    S.enemies = []; S.orbs = []; S.shots = [];
    S.flash = 1;
    S.shake = 10;
    flag(G, 'chamador_derrotado', true);
    flag(G, 'chama_reacendida', true);
    sfx(G, 'chama');
    music(G, 'final');
    burst(S, 480, GROUND - 90, 90, '#ffd98a', 320, -140);
    burst(S, b.x, b.y - 90, 70, '#b9a7ff', 260, -60);
    S.rings.push({ x: 480, y: GROUND - 80, r: 40, maxR: 720, speed: 520, alpha: 1, color: '#ffe9b0' });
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
    b.flash = 0.16;
    burst(S, b.x, b.y - 95, 12, '#ffe6a3', 140, -30);
    sfx(G, 'golpe');
    if (b.phase === 1 && b.hp <= BOSS_MAX_HP * 0.66) { bossToPhase2(G, S); return; }
    if (b.phase === 2 && b.hp <= BOSS_MAX_HP * 0.33) { bossToPhase3(G, S); return; }
    if (b.hp <= 0) { b.hp = 1; if (b.phase < 3) bossToPhase3(G, S); }
  }

  var sceneSantuario = {
    manualPlayer: true,
    groundY: GROUND,
    platforms: [{ x: 108, y: 398, w: 140 }, { x: 712, y: 398, w: 140 }],
    enter: function (G) {
      ensurePointer();
      var S = santuarioState = newState();
      S.sceneId = 'cap2-santuario';
      S.checkpointScene = 'cap2-santuario';
      S.flameScale = 0.55;
      S.memories = [];
      S.memoriesLit = 0;
      S.shieldHintShown = false;
      if (G.state) { G.state.chapter = 2; G.state.showHp = true; }
      flag(G, 'fagulha_aprendida', true);
      setHp(G, PLAYER_MAX_HP);
      spawnPlayer(G, 240, 1);
      checkpoint(G, 'cap2-santuario');

      if (has(G, 'chamador_derrotado')) {
        S.phase = 'finalizado';
        S.flameScale = 2.4;
        objective(G, 'A Chama da Vigília reacendeu!');
        music(G, 'final');
        setTimeout(function () { if (santuarioState === S) gotoScene(G, 'final'); }, 900);
        return;
      }

      S.boss = {
        active: true, x: 716, y: GROUND, hp: BOSS_MAX_HP, maxHp: BOSS_MAX_HP,
        phase: 1, state: 'hover', stateT: 2, summonT: 3.2, dashDir: -1,
        shield: false, flash: 0, t: 0, voiceStage: 0
      };
      S.bossHitTest = function (x, y) {
        var b = S.boss;
        return b && b.active && Math.abs(x - b.x) < 58 && y > b.y - 205 && y < b.y + 6;
      };
      S.onBossHit = function (dmg) { damageBoss(G, S, dmg); };
      S.onClarao = function () {
        var b = S.boss;
        if (!b || !b.active) return;
        if (dist(player(G).x, centerY(G, S), b.x, b.y - 95) <= CLARAO_R + 60) {
          if (S.phase === 'golpe-final') { bossVictory(G, S); return; }
          if (b.shield) { toast(G, 'O Clarão empurra as Sombras, mas o Chamador segue intocável no escuro.'); return; }
          if (b.state === 'dash' || b.state === 'telegraph') {
            b.state = 'tired'; b.stateT = 1.6;
            toast(G, 'O Clarão interrompeu a investida!');
          }
          damageBoss(G, S, 12);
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
        b.x = 716 + Math.sin(b.t * 0.7) * 56;
        b.y = GROUND - 14 + Math.sin(b.t * 1.6) * 10;
        b.summonT -= dt;
        var rastejantes = S.enemies.filter(function (e) { return e.type === 'rastejante'; }).length;
        if (b.summonT <= 0 && rastejantes < 2) {
          b.summonT = 7;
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
          if (b.stateT <= 0) { b.state = 'telegraph'; b.stateT = 0.85; b.dashDir = px < b.x ? -1 : 1; }
        } else if (b.state === 'telegraph') {
          b.y = lerp(b.y, GROUND, dt * 6);
          b.dashDir = px < b.x ? -1 : 1;
          if (b.stateT <= 0) { b.state = 'dash'; b.stateT = 0.85; sfx(G, 'golpe'); S.shake = Math.max(S.shake, 4); }
        } else if (b.state === 'dash') {
          b.x += b.dashDir * 470 * dt;
          if (Math.random() < 0.8) burst(S, b.x, GROUND - 20, 2, '#6f5bb5', 50, -16);
          if (b.stateT <= 0 || b.x <= 90 || b.x >= 870) { b.state = 'tired'; b.stateT = 1.7; }
        } else if (b.state === 'tired') {
          if (b.stateT <= 0) { b.state = 'hover'; b.stateT = 2.1; }
        }
        b.summonT -= dt;
        var tecelas = S.enemies.filter(function (e) { return e.type === 'tecela'; }).length;
        var rastej2 = S.enemies.filter(function (e) { return e.type === 'rastejante'; }).length;
        if (b.summonT <= 0) {
          b.summonT = 11;
          if (tecelas < 1) spawnEnemy(S, 'tecela', b.x < 480 ? 800 : 160);
          else if (rastej2 < 1) spawnEnemy(S, 'rastejante', b.x < 480 ? 820 : 140);
        }
        if (b.voiceStage < 10 && b.hp < BOSS_MAX_HP * 0.5) {
          b.voiceStage = 10;
          bossSay(G, S, [
            { who: 'Elian?', text: 'eu tô cansado… eu quero ir pra casa… larga a lanterna…' },
            { who: 'Elian', text: 'Eu tô cansado mesmo. Mas quem decide sou eu — não a sua imitação!' }
          ]);
        }
      } else if (b.phase === 3) {
        b.x = lerp(b.x, 480 + Math.sin(b.t * 0.5) * 190, dt * 1.2);
        b.y = GROUND - 60 + Math.sin(b.t * 1.3) * 14;
        b.summonT -= dt;
        if (b.summonT <= 0 && S.enemies.length < 2) {
          b.summonT = 9;
          spawnEnemy(S, 'rastejante', px < 480 ? 840 : 120, { slow: 0.8 });
          toast(G, 'As Sombras cercam no escuro — Clarão (L/✨) empurra!');
        }
      }

      // contato com o chefe
      if (Math.abs(px - b.x) < 56 && feetY(G, S) > b.y - 120) {
        damagePlayer(G, S, b.state === 'dash' ? 16 : 12, b.x);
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
      bgSanctuary(ctx, S.t, S.flameScale || 0.55, S.dark);
      drawPlatforms(ctx, sceneSantuario.platforms, '#232a4e', '#2e4a3e');
      // memórias brilhando no escuro
      if (S.memories) {
        S.memories.forEach(function (mem) {
          if (mem.done) return;
          var bobY = GROUND - 58 + Math.sin(S.t * 3 + mem.x) * 7;
          var g = ctx.createRadialGradient(mem.x, bobY, 2, mem.x, bobY, 72);
          g.addColorStop(0, 'rgba(255,232,180,0.95)'); g.addColorStop(1, 'rgba(255,170,80,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mem.x, bobY, 72, 0, 6.283); ctx.fill();
          drawMemoryIcon(ctx, mem.id, mem.x, bobY, S.t);
          ctx.fillStyle = 'rgba(255,243,214,0.95)';
          ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(mem.label, mem.x, bobY - 48);
        });
      }
      if (S.boss && S.boss.active) drawBoss(ctx, S, S.t);
      S.enemies.forEach(function (e) { drawEnemy(ctx, e, S.t); });
      drawBoyAt(G, ctx, S, S.t);
      drawProjectiles(ctx, S);
      drawParticles(ctx, S);
      if (S.nearMemory && !S.talking) {
        promptBubble(ctx, S.nearMemory.x, GROUND - 150, '✋ E — lembrar', S.t);
      }
      if (S.phase === 'golpe-final' && !S.talking) {
        promptBubble(ctx, player(G).x, feetY(G, S) - 132, '⚔  J/F — responda!', S.t);
      }
      drawDarkness(G, ctx, S);
      ctx.restore();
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
    ctx.fillStyle = b.flash > 0 ? '#4a3d8f' : '#120e2e';
    ctx.beginPath();
    ctx.moveTo(-52, 0);
    ctx.quadraticCurveTo(-62, -110, -30, -168 + wob);
    ctx.quadraticCurveTo(0, -196 + wob, 30, -168 + wob);
    ctx.quadraticCurveTo(62, -110, 52, 0);
    for (var i = 0; i < 7; i++) ctx.lineTo(38 - i * 13, -8 - (i % 2) * 12 - Math.sin(t * 5 + i) * 3);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(150,130,240,0.5)'; ctx.lineWidth = 2.4; ctx.stroke();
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
    var w = 520, x = (W - w) / 2, y = 56;
    ctx.save();
    ctx.fillStyle = 'rgba(10,8,26,0.78)';
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x - 12, y - 30, w + 24, 52, 10); ctx.fill(); }
    else ctx.fillRect(x - 12, y - 30, w + 24, 52);
    ctx.fillStyle = '#e8e2ff';
    ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('O  C H A M A D O R', W / 2, y - 10);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(x, y, w, 12);
    var frac = S.phase === 'golpe-final' ? 0.01 : clamp(b.hp / b.maxHp, 0, 1);
    var grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#7a5fd0'); grad.addColorStop(1, '#c9b8ff');
    ctx.fillStyle = grad; ctx.fillRect(x, y, w * frac, 12);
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
    manualPlayer: true,
    groundY: GROUND,
    platforms: [],
    enter: function (G) {
      ensurePointer();
      var S = finalState = newState();
      S.sceneId = 'final';
      S.checkpointScene = 'final';
      S.phase = 'intro';
      S.tomasX = 612; S.martaX = 764; S.piuT = 0;
      S.creditsT = 0; S.menuTried = false; S.epilogue = false;
      if (G.state) { G.state.chapter = 2; G.state.showHp = false; }
      setHp(G, PLAYER_MAX_HP);
      spawnPlayer(G, 356, -1);
      if (has(G, 'jogo_concluido')) {
        // Continuar um save já concluído: créditos rápidos e volta ao menu.
        S.phase = 'creditos'; S.creditsT = 18; S.hidePlayer = true;
        objective(G, 'Fim');
        music(G, 'final');
        UI.onTap = function () { goMenu(G, S); };
        return;
      }
      music(G, 'final');
      objective(G, 'Amanhecer em Brumavale');
      checkpoint(G, 'final');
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
        burst(S, 128, GROUND - 108, 22, '#ffd98a', 90, -50);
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
            S.hidePlayer = true;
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
        ctx.restore();
        return;
      }
      if (S.epilogue) {
        drawEpilogue(ctx, S);
        drawParticles(ctx, S);
        ctx.restore();
        return;
      }
      bgDawnVillage(ctx, S.t);
      // fatia de broa na janela (depois de colocada, ou esperando na mão)
      if (S.phase !== 'janela' && S.phase !== 'intro') {
        drawMemoryIcon(ctx, 'broa', 128, GROUND - 104, S.t);
        var g = ctx.createRadialGradient(128, GROUND - 104, 2, 128, GROUND - 104, 56);
        g.addColorStop(0, 'rgba(255,226,160,0.55)'); g.addColorStop(1, 'rgba(255,190,100,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(128, GROUND - 104, 56, 0, 6.283); ctx.fill();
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
      ctx.restore();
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
    ctx.fillStyle = 'rgba(255,243,214,0.92)';
    ctx.font = 'italic 21px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('Anos depois…', W / 2, 74);
  }

  function drawCredits(G, ctx, S) {
    skyGradient(ctx, [[0, '#0d1332'], [0.6, '#1c2450'], [1, '#3a2c50']]);
    drawStars(ctx, S.t, 0.9);
    drawMoon(ctx, 842, 84, 27);
    mountainLayer(ctx, 486, 190, '#141b3d', 606);
    drawGround(ctx, '#11162e', '#1a2044', S.t, 3);
    drawFlameAt(ctx, W / 2, 196, 1.5, S.t);
    var memCount = flagVal(G, 'fagulhas_memoria', 0) | 0;
    var lines = [
      ['Legends of Eldoria', 'bold 44px Georgia, serif', '#ffe9b0', 262],
      ['A Chama da Serra', 'italic 22px Georgia, serif', '#e8e2ff', 300],
      ['História, mundo e jogo: Jean', '19px Georgia, serif', '#d8d2f2', 348],
      ['Remake feito com o Zoro', '19px Georgia, serif', '#d8d2f2', 378],
      ['Fagulhas de memória encontradas: ' + memCount + ' / 3', '17px Georgia, serif', '#ffd98a', 414],
      ['Fim — obrigado por jogar', 'bold 27px Georgia, serif', '#fff3d6', 462]
    ];
    ctx.textAlign = 'center';
    lines.forEach(function (ln, i) {
      var a = clamp((S.creditsT - i * 0.55) / 0.9, 0, 1);
      ctx.save(); ctx.globalAlpha = a;
      ctx.font = ln[1]; ctx.fillStyle = ln[2];
      ctx.fillText(ln[0], W / 2, ln[3]);
      ctx.restore();
    });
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
