/* Legends of Eldoria — Remake · Frente B: arte + animação
 * window.Art — sprites pintados + Canvas procedural articulado.
 * Coordenadas lógicas 960x540. Em drawBoy/drawGrandpa/drawMarta/drawShadow/
 * drawTrovao/drawLucia, (x, y) é o centro dos pés; dir: 1 direita, -1 esquerda;
 * t: segundos (relógio da cena). Todas as assinaturas antigas continuam
 * valendo; opts novos são opcionais (ver relatório da Frente B).
 *
 * Estratégia de animação: os sprites existentes (menino/avo/passaro) são
 * bons — o problema era a reprodução (frame discreto, sem peso). Cada
 * personagem tem um "ent" interno com fase contínua sincronizada à
 * velocidade real (sem patinar), bob, inclinação por aceleração,
 * respiração, piscar, cachecol/cabelo/vestido com física de mola, poeira
 * nos passos e lanterna pendular. Pulo/pouso são POSE (quadros do atlas
 * por vy + inclinação do tronco + flexão de joelhos no pouso): o corpo é
 * sólido, sem squash & stretch gelatinoso — resíduo de escala ≤2%.
 * Sem sprite (Marta, Trovão, Lúcia, Sombras) é tudo procedural articulado.
 * Fundos: pintura em camadas com parallax (fundo/main/frente recortada),
 * luz animada nos pontos reais da pintura, névoa, partículas ambientes;
 * serra/santuário procedurais multicamada com camadas pré-renderizadas.
 * Performance: glows são sprites cacheados (sem shadowBlur em massa),
 * filtros de pintura são pré-renderizados 1x, partículas têm teto.
 */
(function () {
  'use strict';
  var W = 960, H = 540, GROUND = 468;
  var TAU = Math.PI * 2;

  var PATHS = {
    boy: '../game/prologue/art/menino.webp',       // atlas 6 col x 4 lin, células 229px
    grandpa: '../game/prologue/art/avo.webp',      // 4 quadros de 180px, rosto p/ esquerda
    bird: '../game/prologue/art/passaro.webp',     // 4 quadros de 240px, rosto p/ esquerda
    quarto: '../game/prologue/art/quarto.webp',    // 2020x760
    sala: '../game/prologue/art/sala.webp',        // 1924x760
    corredor: '../game/prologue/art/corredor.webp',// 1896x760
    largo: '../game/prologue/art/largo.webp',      // 1536x512
    panorama: '../cutscene/art/scene-1.webp'       // castelo à noite, sem UI embutida
    // menu_eldoria_panorama.webp tem título/botões pintados: não serve de fundo.
  };
  for (var i = 1; i <= 6; i++) PATHS['scene' + i] = '../cutscene/art/scene-' + i + '.webp';

  /* ================= utilidades ================= */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function easeOut(u) { u = clamp(u, 0, 1); return 1 - Math.pow(1 - u, 3); }
  function easeInOut(u) { u = clamp(u, 0, 1); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  function easeBack(u) { u = clamp(u, 0, 1); var c = 1.70158; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); }
  // Pseudo-aleatório determinístico (estrelas/partículas estáveis entre quadros)
  function rnd(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function nowS() {
    return (typeof performance !== 'undefined' && performance.now)
      ? performance.now() / 1000 : Date.now() / 1000;
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function ellipse(ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(rx, 0.1), Math.max(ry, 0.1), rot || 0, 0, TAU);
  }
  // membro articulado: dois segmentos com caps redondos (coxa+perna, braço+antebraço)
  function limb(ctx, x0, y0, x1, y1, x2, y2, w0, w1, color) {
    ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = w0;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.lineWidth = w1;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  // cinemática simples: junta (joelho/cotovelo) a partir de ângulos
  function joint(x, y, len, ang) { return [x + Math.sin(ang) * len, y + Math.cos(ang) * len]; }

  /* ================= cache de imagens / camadas ================= */
  var cache = {};
  function normalize(path) {
    if (!path) return path;
    if (/^(https?:|data:|blob:|\/|\.\.\/|\.\/)/.test(path)) return path;
    if (/^(game|cutscene|assets)\//.test(path)) return '../' + path;
    return path;
  }
  function img(path) {
    path = normalize(path);
    if (!cache[path]) {
      var im = new Image();
      im.decoding = 'async';
      im.src = path;
      cache[path] = im;
    }
    return cache[path];
  }
  function ready(im) { return !!(im && im.complete && im.naturalWidth > 0); }
  function preload() { Object.keys(PATHS).forEach(function (k) { img(PATHS[k]); }); }

  var layerCache = {};
  function makeLayer(key, w, h, drawFn) {
    if (layerCache[key]) return layerCache[key];
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h));
    var g = c.getContext('2d');
    drawFn(g, c.width, c.height);
    layerCache[key] = c;
    return c;
  }
  // Versão filtrada de uma pintura, pré-renderizada 1x (ctx.filter por quadro
  // numa imagem de tela cheia é o maior custo do fundo antigo).
  function filteredImg(im, filter, key) {
    if (!ready(im)) return im;
    var k = 'flt:' + key;
    if (layerCache[k]) return layerCache[k];
    var c = makeLayer(k, im.naturalWidth, im.naturalHeight, function (g) {
      try { g.filter = filter; } catch (e) { /* sem filtro: usa original */ }
      g.drawImage(im, 0, 0);
    });
    return c || im;
  }
  // Glow radial como sprite cacheado por cor (substitui shadowBlur/gradientes)
  var glowCache = {};
  function glowSprite(color) {
    if (glowCache[color]) return glowCache[color];
    var c = makeLayer('glow:' + color, 128, 128, function (g) {
      var gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
      gr.addColorStop(0, color);
      gr.addColorStop(0.35, color.replace(/[\d.]+\)$/, '0.45)'));
      gr.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    glowCache[color] = c;
    return c;
  }
  function drawGlow(ctx, x, y, r, color, alpha) {
    var s = glowSprite(color || 'rgba(255,190,100,0.85)');
    if (!s) return;
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : clamp(alpha, 0, 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(s, x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }
  function shadowBlob(ctx, x, y, rx, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 0.34 : alpha;
    var s = glowSprite('rgba(0,0,0,0.9)');
    if (s) ctx.drawImage(s, x - rx, y - rx * 0.24, rx * 2, rx * 0.48);
    ctx.restore();
  }
  function vignette(ctx, strength) {
    var v = makeLayer('vignette', W, H, function (g) {
      var gr = g.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.72);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(2,4,12,1)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    });
    if (!v) return;
    ctx.save();
    ctx.globalAlpha = strength == null ? 0.45 : strength;
    ctx.drawImage(v, 0, 0);
    ctx.restore();
  }

  /* ================= entidades animadas (estado interno) =================
   * Cada personagem/inimigo tem um ent com fase, molas e partículas próprias.
   * opts.id distingue instâncias (ex.: vários inimigos); sem id, um por tipo.
   * dt vem do relógio real (limitado), então a animação é fluida a 60fps
   * mesmo se o chamador só passar frame discreto. */
  var ents = {};
  function getEnt(id, init) {
    var e = ents[id];
    if (!e) {
      e = {
        phase: Math.random() * 0.5, last: nowS(), state: '', stateT: 0,
        sq: 0, sqv: 0, lean: 0, leanV: 0, prevVx: 0, prevVy: 0,
        groundY: null, landT: 9, landImpact: 0, atkT: 9, hurtT: 9, dir: 1,
        chain: null, particles: [], trail: [], seed: Math.random() * 100
      };
      if (init) for (var k in init) e[k] = init[k];
      ents[id] = e;
    }
    return e;
  }
  function entDt(e) {
    var n = nowS(), dt = clamp(n - e.last, 0, 0.05);
    e.last = n;
    e.stateT += dt;
    return dt;
  }
  function setState(e, state) {
    if (e.state !== state) {
      e.prevState = e.state;
      e.state = state; e.stateT = 0;
      if (state === 'attack' || state === 'cast') e.atkT = 0;
      if (state === 'hurt') e.hurtT = 0;
      if (state === 'land') e.landT = 0;
      return true;
    }
    return false;
  }
  // mola amortecida p/ squash/lean (integração semi-implícita, estável)
  function spring(e, key, velKey, target, stiff, damp, dt) {
    var v = e[velKey] + ((target - e[key]) * stiff - e[velKey] * damp) * dt;
    e[velKey] = v;
    e[key] += v * dt;
    return e[key];
  }
  // corrente de pontos com mola (cachecol, cabelo, barra de vestido, crina)
  function chainStep(e, key, ax, ay, n, segLen, windX, grav, dt, stiff, trail) {
    var pts = e[key];
    if (!pts || pts.length !== n) {
      pts = [];
      for (var i = 0; i < n; i++) pts.push({ x: ax - i * segLen, y: ay + i * 2, vx: 0, vy: 0 });
      e[key] = pts;
    }
    pts[0].x = ax; pts[0].y = ay;
    for (var j = 1; j < n; j++) {
      var p = pts[j], q = pts[j - 1];
      var tx = q.x + (trail == null ? -1 : trail) * segLen * 0.92, ty = q.y + segLen * 0.38;
      p.vx += ((tx - p.x) * (stiff || 90) + windX - p.vx * 7) * dt;
      p.vy += ((ty - p.y) * (stiff || 90) + grav - p.vy * 7) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      // mantém o comprimento do segmento (tecido não estica infinito)
      var dx = p.x - q.x, dy = p.y - q.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      var maxD = segLen * 1.25;
      if (d > maxD) { p.x = q.x + dx / d * maxD; p.y = q.y + dy / d * maxD; }
    }
    return pts;
  }
  function drawChain(ctx, pts, width, color, color2) {
    if (!pts || pts.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? color : (color2 || color);
      ctx.lineWidth = pass === 0 ? width : width * 0.45;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length - 1; i++) {
        var mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ================= partículas (pool com teto) ================= */
  var MAX_PARTICLES = 260;
  var fxPool = [];
  function spawn(list, p) {
    if (list.length >= MAX_PARTICLES) list.shift();
    list.push(p);
  }
  // Art.burst(x, y, kind, n, opts) — kinds: poeira, fagulhas, fumaca, estrelas,
  // petalas, neve, brasas, anel, gotas. Desenhe com Art.drawFx(ctx, t).
  function burst(x, y, kind, n, opts) {
    opts = opts || {};
    kind = kind || 'fagulhas'; n = Math.min(n || 14, 60);
    var spread = opts.spread == null ? 1 : opts.spread;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, sp = (30 + Math.random() * 130) * spread;
      spawn(fxPool, {
        kind: kind, x: x, y: y,
        vx: Math.cos(a) * sp + (opts.vx || 0),
        vy: Math.sin(a) * sp * 0.7 + (opts.vy || 0) - (kind === 'brasas' || kind === 'fumaca' ? 34 : 0),
        life: 0, ttl: (opts.ttl || 0.8) * (0.6 + Math.random() * 0.8),
        size: (opts.size || 3) * (0.6 + Math.random() * 0.9),
        rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 9,
        seed: Math.random() * 100
      });
    }
  }
  var fxLast = nowS();
  function drawFx(ctx, t) {
    var n = nowS(), dt = clamp(n - fxLast, 0, 0.05);
    fxLast = n;
    drawParticleList(ctx, fxPool, dt, t || 0);
  }
  function drawParticleList(ctx, list, dt, t) {
    ctx.save();
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      p.life += dt;
      if (p.life >= p.ttl) { list.splice(i, 1); continue; }
      var u = p.life / p.ttl;
      if (p.kind === 'poeira') {
        p.vx *= (1 - 2.6 * dt); p.vy = p.vy * (1 - 2 * dt) - 14 * dt;
      } else if (p.kind === 'fumaca') {
        p.vx *= (1 - 1.4 * dt); p.vy -= 26 * dt;
        p.x += Math.sin(t * 2 + p.seed) * 12 * dt;
      } else if (p.kind === 'brasas' || p.kind === 'fagulhas') {
        p.vy += (p.kind === 'brasas' ? -30 : 190) * dt;
        p.vx *= (1 - 1.1 * dt);
        p.x += Math.sin(t * 6 + p.seed * 7) * 16 * dt;
      } else if (p.kind === 'petalas' || p.kind === 'neve') {
        p.vy = Math.min(p.vy + 60 * dt, 34);
        p.x += Math.sin(t * 2.4 + p.seed * 5) * 30 * dt;
        p.rot += p.vr * dt;
      } else if (p.kind === 'gotas') {
        p.vy += 620 * dt;
      } else { // estrelas e afins: flutuam e somem
        p.vx *= (1 - 2 * dt); p.vy = p.vy * (1 - 2 * dt) - 22 * dt;
        p.rot += p.vr * dt;
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      var fade = u < 0.15 ? u / 0.15 : 1 - smooth((u - 0.45) / 0.55);
      ctx.globalAlpha = clamp(fade, 0, 1);
      if (p.kind === 'poeira') {
        ctx.fillStyle = 'rgba(214,192,160,0.5)';
        ellipse(ctx, p.x, p.y, p.size * (1 + u * 2.2), p.size * (0.6 + u)); ctx.fill();
      } else if (p.kind === 'fumaca') {
        ctx.fillStyle = 'rgba(38,32,66,0.42)';
        ellipse(ctx, p.x, p.y, p.size * (1.6 + u * 3), p.size * (1.2 + u * 2.2)); ctx.fill();
      } else if (p.kind === 'brasas' || p.kind === 'fagulhas') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = u < 0.4 ? '#ffe9a8' : '#ff9a3c';
        ellipse(ctx, p.x, p.y, p.size * (1 - u * 0.6), p.size * (1 - u * 0.6)); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === 'petalas') {
        ctx.fillStyle = '#f2c9d8';
        ellipse(ctx, p.x, p.y, p.size, p.size * 0.55, p.rot); ctx.fill();
      } else if (p.kind === 'neve') {
        ctx.fillStyle = 'rgba(225,240,255,0.9)';
        ellipse(ctx, p.x, p.y, p.size * 0.6, p.size * 0.6); ctx.fill();
      } else if (p.kind === 'gotas') {
        ctx.fillStyle = 'rgba(170,210,255,0.85)';
        ellipse(ctx, p.x, p.y, p.size * 0.45, p.size); ctx.fill();
      } else { // estrelas: brilho de 4 pontas
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#ffeec0';
        var s = p.size * (1.6 - u);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s * 1.8); ctx.quadraticCurveTo(p.x, p.y, p.x + s * 1.8, p.y);
        ctx.quadraticCurveTo(p.x, p.y, p.x, p.y + s * 1.8);
        ctx.quadraticCurveTo(p.x, p.y, p.x - s * 1.8, p.y);
        ctx.quadraticCurveTo(p.x, p.y, p.x, p.y - s * 1.8);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.restore();
  }
  // poeira de passo (interna do personagem, desenhada atrás dele)
  function footDust(e, x, y, dir, strength) {
    var n = strength > 0.6 ? 3 : 2;
    for (var i = 0; i < n; i++) {
      spawn(e.particles, {
        kind: 'poeira', x: x + (Math.random() - 0.5) * 10, y: y - 2,
        vx: -dir * (14 + Math.random() * 34) * (0.5 + strength),
        vy: -8 - Math.random() * 20,
        life: 0, ttl: 0.45 + Math.random() * 0.4,
        size: 2.4 + Math.random() * 2.6, rot: 0, vr: 0, seed: Math.random() * 9
      });
    }
  }

  /* ================= céu / ambiente ================= */
  function stars(ctx, t, count, maxY, seed, camX) {
    count = Math.min(count || 120, 190);
    ctx.save();
    for (var i = 0; i < count; i++) {
      var x = (rnd(seed + i * 3) * (W + 60) - (camX || 0) * 0.04 + W + 60) % (W + 60) - 30;
      var y = rnd(seed + i * 3 + 1) * (maxY || 320);
      var tw = 0.3 + 0.7 * Math.abs(Math.sin(t * (0.5 + rnd(i + seed) * 1.6) + i * 1.7));
      ctx.globalAlpha = tw * (0.3 + rnd(seed + i) * 0.7);
      ctx.fillStyle = i % 7 === 0 ? '#ffe9b8' : '#dfe9ff';
      var s = rnd(seed + i * 5) > 0.93 ? 2.4 : 1.3;
      ctx.fillRect(x, y, s, s);
      if (s > 2) { // cruz de brilho nas maiores
        ctx.globalAlpha *= 0.5;
        ctx.fillRect(x - 3, y + 0.7, 8, 1); ctx.fillRect(x + 0.7, y - 3, 1, 8);
      }
    }
    // estrela cadente ocasional (determinística por janela de ~9s)
    var win = Math.floor(t / 9), wt = t - win * 9;
    if (wt < 1.1 && rnd(win * 3.3 + seed) > 0.45) {
      var sx = 140 + rnd(win + seed) * 620, sy = 40 + rnd(win * 7 + seed) * 110;
      var u = wt / 1.1, hx = sx + u * 190, hy = sy + u * 84;
      var gr = ctx.createLinearGradient(hx, hy, hx - 110, hy - 49);
      gr.addColorStop(0, 'rgba(255,250,230,' + (0.9 * (1 - u)) + ')');
      gr.addColorStop(1, 'rgba(255,250,230,0)');
      ctx.globalAlpha = 1; ctx.strokeStyle = gr; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - 110, hy - 49); ctx.stroke();
    }
    ctx.restore();
  }
  function moon(ctx, x, y, r, t) {
    drawGlow(ctx, x, y, r * 4.6, 'rgba(205,222,255,0.55)', 0.55 + Math.sin((t || 0) * 0.6) * 0.05);
    ctx.save();
    ctx.fillStyle = '#eef3ff'; ellipse(ctx, x, y, r, r); ctx.fill();
    ctx.fillStyle = 'rgba(178,194,226,0.5)';
    ellipse(ctx, x - r * 0.32, y - r * 0.18, r * 0.18, r * 0.18); ctx.fill();
    ellipse(ctx, x + r * 0.25, y + r * 0.34, r * 0.13, r * 0.13); ctx.fill();
    ellipse(ctx, x + r * 0.42, y - r * 0.4, r * 0.1, r * 0.1); ctx.fill();
    // terminador suave (sombra de fase)
    var g = ctx.createLinearGradient(x - r, y, x + r, y);
    g.addColorStop(0, 'rgba(120,140,190,0.30)'); g.addColorStop(0.45, 'rgba(120,140,190,0)');
    ctx.fillStyle = g; ellipse(ctx, x, y, r, r); ctx.fill();
    ctx.restore();
  }
  // névoa em bandas móveis (sprite de borrão cacheado, sem gradiente por quadro)
  function fogBand(ctx, t, y, alpha, speed, seed, tint) {
    var blob = makeLayer('fogblob', 420, 110, function (g) {
      for (var i = 0; i < 7; i++) {
        var bx = 60 + i * 52, by = 55 + Math.sin(i * 2.1) * 12, br = 58 + rnd(i * 3) * 40;
        var gr = g.createRadialGradient(bx, by, 4, bx, by, br);
        gr.addColorStop(0, 'rgba(255,255,255,0.55)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.beginPath(); g.ellipse(bx, by, br, br * 0.42, 0, 0, TAU); g.fill();
      }
    });
    if (!blob) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (tint) { /* tingimento via filtro seria caro; alpha já resolve */ }
    var span = W + 460;
    for (var k = 0; k < 3; k++) {
      var fx = ((t * speed + k * 430 + (seed || 0) * 173) % span + span) % span - 230;
      var fy = y + Math.sin(t * 0.24 + k * 2.2 + (seed || 0)) * 7;
      ctx.drawImage(blob, fx - 210, fy - 55, 420, 110);
    }
    ctx.restore();
  }
  // Partículas ambientes determinísticas: poeira|gelo|fagulhas|vaga-lumes|cinzas|folhas|petalas
  function drawParticles(ctx, t, kind, count, opts) {
    opts = opts || {};
    kind = kind || 'poeira'; count = Math.min(count || 42, 90);
    var cam = opts.camX || 0;
    ctx.save();
    for (var i = 0; i < count; i++) {
      var seed = i * 17.31 + (opts.seed || 0), x, y, a, s;
      if (kind === 'gelo' || kind === 'neve') {
        x = (rnd(seed) * W + Math.sin(t * 0.5 + i) * 16 - cam * 0.3 + W) % W;
        y = (rnd(seed + 1) * H + t * (8 + rnd(seed + 2) * 14)) % H;
        a = 0.25 + rnd(seed + 3) * 0.55; s = 1 + rnd(seed + 4) * 2.1;
        ctx.fillStyle = 'rgba(210,235,255,' + a + ')';
        ellipse(ctx, x, y, s, s); ctx.fill();
      } else if (kind === 'fagulhas' || kind === 'cinzas' || kind === 'brasas') {
        var cyc = (t * (0.1 + rnd(seed) * 0.15) + rnd(seed + 1)) % 1;
        x = rnd(seed + 2) * W + Math.sin(t * 1.7 + i * 2.1) * 20 - cam * 0.2;
        y = (opts.baseY || H) - cyc * (H * 0.72);
        a = (1 - cyc) * 0.85; s = 1 + rnd(seed + 3) * 2.2;
        ctx.globalCompositeOperation = kind === 'cinzas' ? 'source-over' : 'lighter';
        ctx.fillStyle = kind === 'cinzas'
          ? 'rgba(190,190,205,' + a * 0.55 + ')'
          : 'rgba(255,' + (150 + Math.floor(rnd(seed) * 70)) + ',60,' + a + ')';
        ellipse(ctx, x, y, s, s); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else if (kind === 'vaga-lumes') {
        x = rnd(seed) * W + Math.sin(t * (0.3 + rnd(seed + 1) * 0.5) + i * 2.4) * 36;
        y = 290 + rnd(seed + 2) * 200 + Math.cos(t * 0.7 + i * 1.9) * 17;
        a = Math.max(0, Math.sin(t * (0.8 + rnd(seed + 3)) + i * 3.1));
        a = a * a * 0.95; s = 1.5 + rnd(seed + 4) * 1.7;
        if (a > 0.04) {
          drawGlow(ctx, x, y, s * 5.5, 'rgba(255,232,140,0.8)', a * 0.7);
          ctx.fillStyle = 'rgba(255,244,190,' + a + ')';
          ellipse(ctx, x, y, s * 0.7, s * 0.7); ctx.fill();
        }
      } else if (kind === 'folhas' || kind === 'petalas') {
        var cyc2 = (t * (0.05 + rnd(seed) * 0.05) + rnd(seed + 1)) % 1;
        x = (rnd(seed + 2) * W + t * (12 + rnd(seed) * 18) + Math.sin(t * 1.8 + i * 2.7) * 26) % (W + 40) - 20;
        y = -16 + cyc2 * (H * 0.92);
        a = 0.5 + rnd(seed + 3) * 0.5; s = 2.6 + rnd(seed + 4) * 2.6;
        ctx.globalAlpha = a;
        ctx.fillStyle = kind === 'folhas' ? (i % 3 ? '#7fa653' : '#c9a13f') : '#f2c9d8';
        ellipse(ctx, x, y, s, s * 0.52, t * (1 + rnd(seed)) + i); ctx.fill();
        ctx.globalAlpha = 1;
      } else { // poeira dourada flutuando na luz
        x = (rnd(seed) * W + t * (3 + rnd(seed + 1) * 6) - cam * 0.15 + W) % W;
        y = rnd(seed + 2) * H + Math.sin(t * 0.5 + i) * 11;
        a = 0.07 + rnd(seed + 3) * 0.24; s = 1 + rnd(seed + 4) * 1.9;
        ctx.fillStyle = 'rgba(255,228,175,' + a + ')';
        ellipse(ctx, x, y, s, s); ctx.fill();
      }
    }
    ctx.restore();
  }

  /* ================= chama / lanterna ================= */
  // s: escala (1 ≈ 48px de altura); se s > 4, é altura em px.
  // opts: {wind: -1..1 inclina a chama, glow: multiplicador do brilho}
  function drawFlame(ctx, x, y, s, t, opts) {
    opts = opts || {};
    t = t || 0;
    var hgt = (s == null ? 1 : s) > 4 ? s : 48 * (s == null ? 1 : s);
    var wind = clamp(opts.wind || 0, -1, 1);
    // flicker orgânico: soma de senos em frequências não harmônicas
    var flick = 1 + Math.sin(t * 10.7) * 0.055 + Math.sin(t * 23.3 + 1.3) * 0.04
      + Math.sin(t * 5.1 + 0.6) * 0.035;
    var sway = Math.sin(t * 3.4) * hgt * 0.045 + Math.sin(t * 7.9) * hgt * 0.02
      + wind * hgt * 0.34;
    var cy = y - hgt * 0.46;
    drawGlow(ctx, x + sway * 0.4, cy, hgt * 2.7 * (opts.glow || 1),
      'rgba(255,168,72,0.75)', 0.5 + Math.sin(t * 9.3) * 0.07);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var layers = [
      [1.0, 'rgba(238,104,26,0.80)'], [0.74, 'rgba(255,162,42,0.88)'],
      [0.48, 'rgba(255,212,106,0.95)'], [0.25, 'rgba(255,248,222,1)']
    ];
    for (var i = 0; i < layers.length; i++) {
      var k = layers[i][0];
      var hh = hgt * k * flick * (1 - Math.abs(wind) * 0.16);
      var ww = hgt * 0.40 * k * (1 + Math.abs(wind) * 0.22);
      var tipX = x + sway * (0.35 + k * 0.75), tipY = y - hh;
      var wob = Math.sin(t * 13 + i * 1.9) * ww * 0.13;
      ctx.fillStyle = layers[i][1];
      ctx.beginPath();
      ctx.moveTo(x - ww, y);
      ctx.bezierCurveTo(x - ww * 1.08, y - hh * 0.42, tipX - ww * 0.3 + wob, y - hh * 0.74, tipX, tipY);
      ctx.bezierCurveTo(tipX + ww * 0.34 + wob, y - hh * 0.7, x + ww * 1.08, y - hh * 0.4, x + ww, y);
      ctx.quadraticCurveTo(x, y + hh * 0.12, x - ww, y);
      ctx.fill();
    }
    // núcleo azulado na base (gás) — detalhe que vende "chama de verdade"
    ctx.fillStyle = 'rgba(110,170,255,0.5)';
    ellipse(ctx, x + sway * 0.15, y - hgt * 0.05, hgt * 0.13, hgt * 0.07); ctx.fill();
    ctx.restore();
    // fagulhas subindo em espiral
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var j = 0; j < 8; j++) {
      var cyc = (t * (0.32 + rnd(j * 3) * 0.42) + rnd(j * 7)) % 1;
      var ex = x + Math.sin(t * 2.2 + j * 2.6 + cyc * 5) * hgt * 0.2 * cyc
        + (rnd(j) - 0.5) * hgt * 0.3 + wind * hgt * cyc * 0.8;
      var ey = y - hgt * (0.72 + cyc * 1.25);
      ctx.fillStyle = 'rgba(255,' + (170 + Math.floor(rnd(j * 5) * 60)) + ',80,' + (1 - cyc) * 0.9 + ')';
      var es = 1.7 * (1 - cyc * 0.55) * Math.max(0.5, hgt / 48);
      ellipse(ctx, ex, ey, es, es); ctx.fill();
    }
    ctx.restore();
  }
  // Lanterna da Vigília: (x,y) = centro do vidro. opts:{lit, scale, swing (rad),
  //   glowR: raio da luz ambiente, poolY: y do chão p/ poça de luz}
  function drawLantern(ctx, x, y, s, t, opts) {
    opts = opts || {};
    t = t || 0;
    var k = s == null ? 1 : s > 4 ? s / 44 : s; // 1 ≈ 44px de altura
    var lit = opts.lit !== false;
    if (lit) {
      var flick = 1 + Math.sin(t * 11) * 0.045 + Math.sin(t * 23 + 2) * 0.03;
      drawGlow(ctx, x, y, (opts.glowR || 205) * k * flick, 'rgba(255,196,110,0.62)', 0.55);
      if (opts.poolY != null) { // poça de luz no chão
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.26 * flick;
        var gs = glowSprite('rgba(255,190,105,0.85)');
        if (gs) ctx.drawImage(gs, x - 125 * k, opts.poolY - 18 * k, 250 * k, 36 * k);
        ctx.restore();
      }
    }
    ctx.save();
    ctx.translate(x, y);
    if (opts.swing) { ctx.translate(0, -26 * k); ctx.rotate(opts.swing); ctx.translate(0, 26 * k); }
    ctx.scale(k, k);
    if (lit) {
      // vidro quente atrás da chama
      ctx.fillStyle = 'rgba(255,214,140,0.92)';
      rr(ctx, -9.5, -10.5, 19, 22, 3); ctx.fill();
      drawFlame(ctx, 0, 9, 0.4, t, { wind: clamp((opts.swing || 0) * 2.2, -0.6, 0.6), glow: 0.55 });
    } else {
      ctx.fillStyle = 'rgba(150,180,215,0.20)';
      rr(ctx, -9.5, -10.5, 19, 22, 3); ctx.fill();
      // fio de fumaça subindo do pavio apagado
      ctx.strokeStyle = 'rgba(205,212,228,0.55)'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.bezierCurveTo(4.5, -3, -4.5, -11, 2, -23 + Math.sin(t * 2.1) * 2.4);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(205,212,228,0.28)';
      ctx.beginPath();
      ctx.moveTo(1, -8);
      ctx.bezierCurveTo(-4, -15, 4, -21, -1, -30 + Math.cos(t * 1.7) * 2.4);
      ctx.stroke();
    }
    // armação de ferro
    ctx.strokeStyle = '#33261a'; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, -21, 7, Math.PI, 0); ctx.stroke(); // alça
    ctx.fillStyle = '#46331f';
    rr(ctx, -11.5, -17, 23, 6.5, 2.5); ctx.fill();  // tampa
    rr(ctx, -12.5, 11.5, 25, 6.5, 2.5); ctx.fill(); // base
    ctx.fillStyle = 'rgba(255,205,140,0.35)';      // rim light quente
    ctx.fillRect(-11.5, -17, 23, 1.6);
    ctx.strokeStyle = 'rgba(51,38,26,0.96)'; ctx.lineWidth = 2.5;
    rr(ctx, -10.5, -11, 21, 23, 3); ctx.stroke();
    ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10.5, 0.5); ctx.lineTo(10.5, 0.5); ctx.stroke();
    ctx.restore();
  }

  /* ================= fundos pintados em camadas =================
   * A linha de circulação das pinturas fica a ~78,6% da altura (registrado no
   * prólogo); alinhamos essa linha ao GROUND.
   * ALINHAMENTO (frente câmera): pintura principal e faixa do chão usam a
   * MESMA projeção dos pés/NPCs/objetos — sem parallax, sem Ken Burns —
   * senão o chão anda em velocidade diferente dos pés e tudo escorrega.
   * Parallax é só decorativo distante: a camada de trás ampliada (que
   * também cobre as bordas sob lookahead/shake do core) desloca um pouco,
   * e camPx é atenuado p/ no máx. ±22px (antes: ±240px, o mundo deslizava
   * sob os pés). Quem move o mundo todo é a câmera do core. */
  function camPx(opts) {
    var c = opts.cam != null ? opts.cam : opts.camX;
    if (c == null || !isFinite(c)) return 0;
    return Math.abs(c) <= 1.5 ? clamp(c, -1, 1) * 22 : clamp(c, -22, 22);
  }
  function paintingTransform(im, groundY, cam, zoom) {
    var scale = Math.max(W / im.naturalWidth, (groundY / 0.786) / im.naturalHeight) * (zoom || 1);
    var dw = im.naturalWidth * scale, dh = im.naturalHeight * scale;
    var maxOff = Math.max(0, (dw - W) / 2);
    var dx = (W - dw) / 2 - clamp(cam, -maxOff, maxOff);
    var dy = groundY - dh * 0.786;
    return { dx: dx, dy: dy, dw: dw, dh: dh, scale: scale, maxOff: maxOff };
  }
  // faixa inferior da pintura com topo desvanecido (camada da frente)
  function foregroundStrip(im, key) {
    var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    if (!iw) return null;
    return makeLayer('fgstrip:' + key, iw, Math.round(ih * 0.34),
      function (g, w, h) {
        g.drawImage(im, 0, ih - h, w, h, 0, 0, w, h);
        g.globalCompositeOperation = 'destination-in';
        var gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(0.45, 'rgba(0,0,0,0.55)');
        gr.addColorStop(1, 'rgba(0,0,0,1)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      });
  }
  var FILTERS = {
    limiar: 'saturate(0.20) hue-rotate(16deg) brightness(0.80) contrast(1.07)',
    noite: 'saturate(0.62) brightness(0.68) hue-rotate(10deg) contrast(1.04)',
    entardecer: 'saturate(1.12) brightness(0.86) hue-rotate(-9deg) contrast(1.03)',
    amanhecer: 'saturate(1.05) brightness(1.04) hue-rotate(-4deg)'
  };
  // pontos de luz reais de cada pintura (u,v relativos) p/ glow animado
  var ROOM_LIGHTS = {
    quarto: [
      { u: 0.043, v: 0.365, r: 62, a: 0.5, kind: 'vela' },
      { u: 0.088, v: 0.365, r: 62, a: 0.5, kind: 'vela' },
      { u: 0.815, v: 0.545, r: 74, a: 0.55, kind: 'lanterna' }
    ],
    sala: [
      { u: 0.043, v: 0.385, r: 60, a: 0.48, kind: 'vela' },
      { u: 0.086, v: 0.385, r: 60, a: 0.48, kind: 'vela' },
      { u: 0.215, v: 0.555, r: 66, a: 0.5, kind: 'lanterna' },
      { u: 0.815, v: 0.545, r: 66, a: 0.5, kind: 'lanterna' },
      { u: 0.298, v: 0.695, r: 150, a: 0.75, kind: 'lareira' }
    ],
    corredor: [
      { u: 0.043, v: 0.365, r: 60, a: 0.48, kind: 'vela' },
      { u: 0.088, v: 0.365, r: 60, a: 0.48, kind: 'vela' },
      { u: 0.218, v: 0.545, r: 70, a: 0.52, kind: 'lanterna' }
    ],
    largo: [
      { u: 0.035, v: 0.60, r: 54, a: 0.4, kind: 'lanterna' }
    ]
  };
  function drawPainting(ctx, im, key, t, opts) {
    opts = opts || {};
    var groundY = opts.groundY == null ? GROUND : opts.groundY;
    if (!ready(im)) { // reserva enquanto carrega / se faltar o arquivo
      var g0 = ctx.createLinearGradient(0, 0, 0, H);
      g0.addColorStop(0, '#2b2135'); g0.addColorStop(0.75, '#4a3428'); g0.addColorStop(1, '#2e2018');
      ctx.fillStyle = g0; ctx.fillRect(-40, -40, W + 80, H + 80);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-40, groundY, W + 80, H - groundY + 40);
      return null;
    }
    var cam = camPx(opts);
    /* sem Ken Burns por padrão (opts.kenBurns religa, só p/ painel/menu):
       escala oscilando move a pintura em relação aos pés */
    var breathe = opts.kenBurns ? 1 + Math.sin(t * 0.11) * 0.004 : 1;
    var src = opts.filterName ? filteredImg(im, FILTERS[opts.filterName], key + ':' + opts.filterName) : im;
    /* principal: projeção fixa do mundo (cam=0) — mesma dos pés */
    var tr = paintingTransform(im, groundY, 0, breathe);
    // camada distante: ampliada, parallax pequeno, cobre as bordas
    var back = paintingTransform(im, groundY, cam * 0.35, breathe * 1.07);
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.drawImage(src, back.dx, back.dy - 6, back.dw, back.dh);
    ctx.fillStyle = 'rgba(10,8,20,0.34)'; ctx.fillRect(0, 0, W, H);
    ctx.restore();
    if (tr.dy > 0) ctx.drawImage(src, 0, 0, im.naturalWidth, 4, 0, 0, W, tr.dy + 2);
    ctx.drawImage(src, tr.dx, tr.dy, tr.dw, tr.dh);
    /* faixa do chão: MESMA escala/posição da principal (antes 1.13× e
       cam×1.45 ancorado em H-fh+4: o chão andava mais rápido que os pés
       e a linha do GROUND não batia). Só reforça o primeiro plano. */
    var strip = foregroundStrip(src === im ? im : src, key + (opts.filterName ? ':' + opts.filterName : ''));
    if (strip) {
      var fh = strip.height * tr.scale;
      ctx.save();
      ctx.globalAlpha = 0.96;
      ctx.drawImage(strip, tr.dx, tr.dy + tr.dh - fh, tr.dw, fh);
      ctx.restore();
    }
    tr.uv = function (u, v) { return [tr.dx + u * tr.dw, tr.dy + v * tr.dh]; };
    return tr;
  }
  function roomLights(ctx, base, tr, t, dim) {
    var lights = ROOM_LIGHTS[base];
    if (!lights || !tr) return;
    for (var i = 0; i < lights.length; i++) {
      var L = lights[i], p = tr.uv(L.u, L.v);
      if (p[0] < -160 || p[0] > W + 160) continue;
      var flick = 1 + Math.sin(t * 10.7 + i * 2.4) * 0.07 + Math.sin(t * 23.3 + i) * 0.045;
      drawGlow(ctx, p[0], p[1], L.r * flick, 'rgba(255,186,96,0.8)', L.a * (dim || 1));
      if (L.kind === 'lareira') {
        // chamas vivas sobre a lareira pintada + brasas subindo
        drawFlame(ctx, p[0], p[1] + 16, 0.85, t, { glow: 0.7 });
        drawFlame(ctx, p[0] - 20, p[1] + 18, 0.55, t + 2.7, { glow: 0.4 });
        drawFlame(ctx, p[0] + 20, p[1] + 18, 0.6, t + 5.1, { glow: 0.4 });
      } else if (L.kind === 'vela') {
        drawFlame(ctx, p[0], p[1] + 3, 0.16, t + i * 3.1, { glow: 0.35 });
      }
    }
  }
  function limiarOverlay(ctx, t) {
    // O Limiar: frio, dessaturado, geada no ar, bordas congeladas. Nada respira.
    ctx.fillStyle = 'rgba(64,104,168,0.20)'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(165,215,255,0.15)'); g.addColorStop(0.6, 'rgba(120,170,230,0)');
    g.addColorStop(1, 'rgba(26,46,88,0.30)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    drawParticles(ctx, t * 0.35, 'gelo', 60); // neve quase parada no tempo
    // cristais de gelo crescendo dos cantos
    ctx.save();
    ctx.strokeStyle = 'rgba(205,235,255,0.5)'; ctx.lineCap = 'round';
    var corners = [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]];
    for (var c = 0; c < 4; c++) {
      var cx = corners[c][0], cy = corners[c][1], sx = corners[c][2], sy = corners[c][3];
      for (var b = 0; b < 7; b++) {
        var ang = (b / 7) * Math.PI * 0.5 + 0.12;
        var len = 34 + rnd(c * 9 + b) * 58 + Math.sin(t * 0.8 + b) * 2;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.lineTo(cx + sx * Math.cos(ang) * len, cy + sy * Math.sin(ang) * len);
        ctx.stroke();
        ctx.lineWidth = 1;
        var mx = cx + sx * Math.cos(ang) * len * 0.55, my = cy + sy * Math.sin(ang) * len * 0.55;
        ctx.beginPath(); ctx.moveTo(mx, my);
        ctx.lineTo(mx + sx * Math.cos(ang + 0.7) * len * 0.3, my + sy * Math.sin(ang + 0.7) * len * 0.3);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 0.10 + Math.sin(t * 0.8) * 0.03;
    ctx.strokeStyle = '#cfe9ff'; ctx.lineWidth = 30;
    ctx.strokeRect(0, 0, W, H);
    ctx.restore();
    vignette(ctx, 0.52);
  }

  /* ================= serra / santuário (procedural multicamada) ================= */
  function ridgeLayer(seed, amp, color) {
    return makeLayer('ridge:' + seed + ':' + amp + ':' + color, W + 480, 300, function (g, w, h) {
      g.fillStyle = color;
      g.beginPath(); g.moveTo(0, h);
      for (var x = 0; x <= w; x += 18) {
        var u = x * 0.004;
        var y = h - 40 - Math.abs(Math.sin(u * 1.7 + seed)) * amp
          - Math.sin(u * 4.3 + seed * 2) * amp * 0.26 - rnd(Math.floor(u * 8) + seed) * amp * 0.2;
        g.lineTo(x, y);
      }
      g.lineTo(w, h); g.closePath(); g.fill();
      // neve/luar nas cristas
      g.strokeStyle = 'rgba(195,215,250,0.20)'; g.lineWidth = 2;
      g.beginPath();
      for (var x2 = 0; x2 <= w; x2 += 18) {
        var u2 = x2 * 0.004;
        var y2 = h - 40 - Math.abs(Math.sin(u2 * 1.7 + seed)) * amp
          - Math.sin(u2 * 4.3 + seed * 2) * amp * 0.26 - rnd(Math.floor(u2 * 8) + seed) * amp * 0.2;
        if (x2 === 0) g.moveTo(x2, y2); else g.lineTo(x2, y2);
      }
      g.stroke();
    });
  }
  function pine(ctx, x, y, s, color, sway) {
    ctx.save();
    ctx.translate(x, y);
    if (sway) ctx.rotate(sway);
    ctx.fillStyle = color;
    ctx.fillRect(-2.2 * s, -17 * s, 4.4 * s, 17 * s);
    for (var i = 0; i < 4; i++) {
      var w = (34 - i * 6.5) * s, top = -(26 + i * 19) * s;
      var droop = Math.sin(i * 1.3) * 2 * s;
      ctx.beginPath();
      ctx.moveTo(-w / 2, top + 27 * s + droop);
      ctx.quadraticCurveTo(-w * 0.18, top + 12 * s, 0, top);
      ctx.quadraticCurveTo(w * 0.18, top + 12 * s, w / 2, top + 27 * s - droop);
      ctx.quadraticCurveTo(0, top + 33 * s, -w / 2, top + 27 * s + droop);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function nightSky(ctx, t, warm, cam) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    /* piso de luminosidade: céu noturno legível (antes quase preto no
       topo) — o contraste vem do Elian/lanterna quentes sobre o azul */
    if (warm) { g.addColorStop(0, '#232c52'); g.addColorStop(0.52, '#553a5c'); g.addColorStop(0.82, '#9c6540'); }
    else { g.addColorStop(0, '#0d1738'); g.addColorStop(0.55, '#1d3060'); g.addColorStop(0.85, '#2f4a7a'); }
    g.addColorStop(1, '#18264a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // aurora sutil ondulando (só na serra fria)
    if (!warm) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var b = 0; b < 3; b++) {
        ctx.beginPath();
        for (var x = -20; x <= W + 20; x += 32) {
          var y = 66 + b * 26 + Math.sin(x * 0.006 + t * 0.22 + b * 1.4) * 17
            + Math.sin(x * 0.017 - t * 0.13) * 6;
          if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        for (var x2 = W + 20; x2 >= -20; x2 -= 32) {
          var y2 = 104 + b * 26 + Math.sin(x2 * 0.006 + t * 0.22 + b * 1.4) * 17;
          ctx.lineTo(x2, y2);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(' + (70 + b * 26) + ',220,190,' + (0.045 - b * 0.011) + ')';
        ctx.fill();
      }
      ctx.restore();
    }
    stars(ctx, t, 165, 370, 41, cam);
    moon(ctx, 806 - (cam || 0) * 0.03, 92, 34, t);
  }
  function groundPath(ctx, t, cam, palette) {
    var gg = ctx.createLinearGradient(0, GROUND - 30, 0, H);
    gg.addColorStop(0, palette[0]); gg.addColorStop(0.3, palette[1]); gg.addColorStop(1, palette[2]);
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.moveTo(0, GROUND - 8);
    for (var x = 0; x <= W; x += 40) ctx.lineTo(x, GROUND - 8 + Math.sin((x + cam) * 0.01) * 5);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = palette[3]; // luar na borda
    ctx.fillRect(0, GROUND - 10, W, 2.5);
    // pedras, tufos de grama balançando e brilho úmido
    for (var s = 0; s < 30; s++) {
      var sx = ((rnd(s * 13.3) * (W + 90) - cam) % (W + 90) + W + 90) % (W + 90) - 45;
      var sy = GROUND + 8 + rnd(s * 7) * 58;
      var depth = (sy - GROUND) / 72;
      ctx.fillStyle = 'rgba(125,145,185,' + (0.12 + rnd(s) * 0.2) + ')';
      ellipse(ctx, sx, sy, (6 + rnd(s * 3) * 15) * (0.6 + depth), 3 + rnd(s * 4) * 4); ctx.fill();
      if (s % 2 === 0) { // tufo
        ctx.strokeStyle = 'rgba(74,110,92,' + (0.5 + depth * 0.4) + ')';
        ctx.lineWidth = 1.8; ctx.lineCap = 'round';
        for (var b = -2; b <= 2; b++) {
          var sway = Math.sin(t * 1.9 + s * 2.3 + b) * 3.2;
          ctx.beginPath(); ctx.moveTo(sx + b * 2.4, sy);
          ctx.quadraticCurveTo(sx + b * 3.4, sy - 9 - depth * 6,
            sx + b * 4.6 + sway, sy - (13 + rnd(s + b) * 7) * (0.6 + depth));
          ctx.stroke();
        }
      }
    }
  }
  function drawSerra(ctx, t, opts) {
    opts = opts || {};
    var cam = camPx(opts);
    nightSky(ctx, t, false, cam);
    var r1 = ridgeLayer(3.1, 148, '#2a4070');
    var r2 = ridgeLayer(7.7, 108, '#21345e');
    var r3 = ridgeLayer(12.9, 62, '#182a4e');
    if (r1) ctx.drawImage(r1, -240 - (cam * 0.12 % 240), 128);
    fogBand(ctx, t, 352, 0.16, 7, 1);
    if (r2) ctx.drawImage(r2, -240 - (cam * 0.3 % 240), 196);
    fogBand(ctx, t, 410, 0.20, 11, 4);
    if (r3) ctx.drawImage(r3, -240 - (cam * 0.55 % 240), 252);
    // pinheiros em duas profundidades, balançando com o vento
    for (var p = 0; p < 18; p++) {
      var far = p < 10;
      var px = ((rnd(p * 3.7) * (W + 180) - cam * (far ? 0.5 : 0.8)) % (W + 180) + W + 180) % (W + 180) - 90;
      pine(ctx, px, (far ? 452 : 478) + rnd(p * 9) * 20,
        (far ? 0.65 : 1.05) + rnd(p * 5) * 0.8, far ? '#16294c' : '#10203e',
        Math.sin(t * 0.9 + p * 1.7) * 0.012);
    }
    groundPath(ctx, t, cam, ['#3d4a6e', '#313d5e', '#1c2947', 'rgba(205,225,255,0.34)']);
    fogBand(ctx, t, 486, 0.13, 16, 8);
    drawParticles(ctx, t, 'vaga-lumes', 20);
    // silhuetas bem perto da câmera nas bordas (profundidade imediata,
    // mas translúcidas p/ não engolir quem luta encostado na borda)
    pine(ctx, -26 - cam * 0.06, H + 26, 3.1, 'rgba(8,14,30,0.72)', Math.sin(t * 0.8) * 0.008);
    pine(ctx, W + 30 - cam * 0.06, H + 30, 3.6, 'rgba(8,14,30,0.72)', Math.sin(t * 0.8 + 2) * 0.008);
    vignette(ctx, 0.26);
  }
  function drawSantuario(ctx, t, opts) {
    opts = opts || {};
    var cam = camPx(opts);
    nightSky(ctx, t, true, cam);
    var r1 = ridgeLayer(5.2, 126, '#342e66');
    var r2 = ridgeLayer(9.4, 76, '#282452');
    if (r1) ctx.drawImage(r1, -240 - (cam * 0.1 % 240), 168);
    fogBand(ctx, t, 398, 0.15, 6, 12);
    if (r2) ctx.drawImage(r2, -240 - (cam * 0.25 % 240), 232);
    // platô de pedra com reflexo quente
    var gg = ctx.createLinearGradient(0, GROUND - 30, 0, H);
    gg.addColorStop(0, '#524e74'); gg.addColorStop(1, '#2a2748');
    ctx.fillStyle = gg; ctx.fillRect(0, GROUND - 6, W, H - GROUND + 6);
    ctx.fillStyle = 'rgba(255,208,145,0.40)'; ctx.fillRect(0, GROUND - 8, W, 2.5);
    for (var i = 0; i < 13; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(i * 80 + 18 - (cam * 0.6 % 80), GROUND - 4, 2, H - GROUND);
    }
    for (var j = 0; j < 22; j++) { // rachaduras com luz de brasa
      var cx = rnd(j * 7.7) * W, cy = GROUND + 10 + rnd(j * 3.1) * 54;
      ctx.strokeStyle = 'rgba(255,150,70,' + (0.10 + 0.12 * Math.abs(Math.sin(t * 1.4 + j * 2))) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + 14 + rnd(j) * 22, cy + (rnd(j * 5) - 0.5) * 8);
      ctx.stroke();
    }
    // círculo de runas girando devagar, respirando luz
    ctx.save();
    ctx.translate(W / 2, GROUND + 36); ctx.scale(1, 0.24);
    ctx.strokeStyle = 'rgba(255,192,105,' + (0.36 + Math.sin(t * 1.6) * 0.15) + ')';
    ctx.lineWidth = 3.2; ellipse(ctx, 0, 0, 214, 214); ctx.stroke();
    ctx.lineWidth = 1.7; ellipse(ctx, 0, 0, 180, 180); ctx.stroke();
    for (var r = 0; r < 14; r++) {
      var a = (r / 14) * TAU + t * 0.06;
      var glowA = 0.35 + 0.4 * Math.abs(Math.sin(t * 2 + r * 1.3));
      ctx.fillStyle = 'rgba(255,216,145,' + glowA + ')';
      ellipse(ctx, Math.cos(a) * 197, Math.sin(a) * 197, 5.5, 5.5); ctx.fill();
      ctx.strokeStyle = 'rgba(255,216,145,' + glowA * 0.7 + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 184, Math.sin(a) * 184);
      ctx.lineTo(Math.cos(a + 0.1) * 210, Math.sin(a + 0.1) * 210);
      ctx.stroke();
    }
    ctx.restore();
    // pilares, arco e estandartes de tecido ondulando
    function pillar(x, hgt, broken) {
      var pg = ctx.createLinearGradient(x - 26, 0, x + 26, 0);
      pg.addColorStop(0, '#2c2947'); pg.addColorStop(0.5, '#504b78'); pg.addColorStop(1, '#24213d');
      ctx.fillStyle = pg;
      ctx.fillRect(x - 24, GROUND - hgt, 48, hgt);
      ctx.fillRect(x - 32, GROUND - 16, 64, 16);
      if (!broken) ctx.fillRect(x - 32, GROUND - hgt - 14, 64, 14);
      else { // topo quebrado irregular
        ctx.beginPath();
        ctx.moveTo(x - 24, GROUND - hgt + 16);
        ctx.lineTo(x - 10, GROUND - hgt); ctx.lineTo(x + 4, GROUND - hgt + 12);
        ctx.lineTo(x + 16, GROUND - hgt + 2); ctx.lineTo(x + 24, GROUND - hgt + 18);
        ctx.lineTo(x + 24, GROUND - hgt + 30); ctx.lineTo(x - 24, GROUND - hgt + 30);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      for (var f = -1; f <= 1; f++) ctx.fillRect(x + f * 15 - 1.5, GROUND - hgt + 10, 3, hgt - 28);
      ctx.fillStyle = 'rgba(255,198,125,' + (0.13 + Math.sin(t * 9 + x) * 0.03) + ')';
      ctx.fillRect(x < W / 2 ? x + 18 : x - 24, GROUND - hgt, 6, hgt);
      // hera subindo
      ctx.strokeStyle = 'rgba(70,110,80,0.55)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 20, GROUND - 6);
      for (var s = 1; s <= 5; s++) {
        ctx.quadraticCurveTo(x - 20 + Math.sin(s * 2.2 + x) * 15, GROUND - s * hgt / 6,
          x - 16 + Math.cos(s * 1.8 + x) * 13, GROUND - (s + 0.6) * hgt / 6);
      }
      ctx.stroke();
    }
    pillar(150, 302, false); pillar(810, 302, false);
    pillar(302, 214, true); pillar(658, 250, true);
    ctx.fillStyle = '#3d3966';
    ctx.fillRect(110, GROUND - 334, 740, 21);
    ctx.fillStyle = 'rgba(255,208,145,0.20)'; ctx.fillRect(110, GROUND - 315, 740, 3);
    // estandartes
    [238, 722].forEach(function (bx, bi) {
      ctx.save();
      ctx.beginPath();
      var topY = GROUND - 313, len = 104;
      ctx.moveTo(bx - 21, topY);
      for (var s = 0; s <= 6; s++) {
        var yy = topY + (s / 6) * len;
        var wave = Math.sin(t * 2.6 + s * 0.9 + bi * 2) * (2 + s * 1.7);
        ctx.lineTo(bx - 21 + wave, yy);
      }
      ctx.lineTo(bx + Math.sin(t * 2.6 + 6.3 + bi * 2) * 13, topY + len + 17);
      for (var s2 = 6; s2 >= 0; s2--) {
        var yy2 = topY + (s2 / 6) * len;
        var wave2 = Math.sin(t * 2.6 + s2 * 0.9 + bi * 2 + 0.5) * (2 + s2 * 1.7);
        ctx.lineTo(bx + 21 + wave2, yy2);
      }
      ctx.closePath();
      ctx.fillStyle = bi ? '#5d2f3d' : '#33456e'; ctx.fill();
      ctx.strokeStyle = 'rgba(232,201,138,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = 'rgba(255,220,150,0.85)';
      ellipse(ctx, bx + Math.sin(t * 2.6 + 2.7 + bi * 2) * 7, topY + 40, 6, 8); ctx.fill();
      ctx.restore();
    });
    // feixe de luz da chama + braseiro central
    var bx = W / 2;
    if (opts.flame !== false) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var beam = ctx.createLinearGradient(0, GROUND - 330, 0, GROUND - 60);
      beam.addColorStop(0, 'rgba(255,205,130,0)');
      beam.addColorStop(1, 'rgba(255,205,130,' + (0.10 + Math.sin(t * 7.7) * 0.02) + ')');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(bx - 26, GROUND - 330); ctx.lineTo(bx + 26, GROUND - 330);
      ctx.lineTo(bx + 96, GROUND - 52); ctx.lineTo(bx - 96, GROUND - 52);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#2b284c';
    ctx.beginPath();
    ctx.moveTo(bx - 76, GROUND - 66); ctx.lineTo(bx + 76, GROUND - 66);
    ctx.lineTo(bx + 45, GROUND - 22); ctx.lineTo(bx - 45, GROUND - 22);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(bx - 16, GROUND - 24, 32, 24);
    ctx.fillStyle = 'rgba(255,182,92,0.55)';
    ellipse(ctx, bx, GROUND - 66, 72, 9.5); ctx.fill();
    if (opts.flame !== false) drawFlame(ctx, bx, GROUND - 62, opts.flameScale || 2.5, t);
    // braseiros laterais menores
    [302, 658].forEach(function (px, pi) {
      ctx.fillStyle = '#2b284c';
      ctx.fillRect(px - 7, GROUND - 44, 14, 44);
      ctx.beginPath();
      ctx.moveTo(px - 26, GROUND - 58); ctx.lineTo(px + 26, GROUND - 58);
      ctx.lineTo(px + 16, GROUND - 42); ctx.lineTo(px - 16, GROUND - 42);
      ctx.closePath(); ctx.fill();
      if (opts.flame !== false) drawFlame(ctx, px, GROUND - 56, 0.8, t + pi * 3.7, { glow: 0.8 });
    });
    drawParticles(ctx, t, 'fagulhas', 36, { baseY: GROUND + 6 });
    fogBand(ctx, t, 500, 0.10, 13, 20);
    vignette(ctx, 0.24);
  }

  /* ================= drawRoom =================
   * kinds: quarto|sala|corredor (+-limiar, -noite), largo|brumavale|vila
   * (+-noite, -entardecer, -amanhecer), serra|caminho, santuario,
   * menu|panorama. opts: {camX|cam, groundY, flame, flameScale, darkness} */
  function drawRoom(ctx, kind, t, opts) {
    t = t || 0; opts = opts || {};
    kind = String(kind || 'quarto').toLowerCase();
    var limiar = /-limiar$/.test(kind);
    var base = kind.replace(/-limiar$/, '');
    var variant = null;
    var vm = base.match(/-(noite|entardecer|amanhecer)$/);
    if (vm) { variant = vm[1]; base = base.replace(/-(noite|entardecer|amanhecer)$/, ''); }
    if (base === 'serra' || base === 'caminho') { drawSerra(ctx, t, opts); return; }
    if (base === 'santuario' || base === 'santuário') { drawSantuario(ctx, t, opts); return; }
    if (base === 'menu' || base === 'panorama') { drawPanorama(ctx, t, opts); return; }
    if (base === 'brumavale' || base === 'vila') base = 'largo';
    if (base === 'casa') base = 'sala';
    var file = { quarto: 'quarto', sala: 'sala', corredor: 'corredor', largo: 'largo' }[base] || 'quarto';
    var o = { camX: opts.camX, cam: opts.cam, groundY: opts.groundY };
    if (limiar) o.filterName = 'limiar';
    else if (variant) o.filterName = variant;
    var tr = drawPainting(ctx, img(PATHS[file]), file, t, o);
    var cam = camPx(opts);

    if (limiar) {
      if (tr) roomLights(ctx, base, tr, t, 0.16); // velas congeladas, quase apagadas
      limiarOverlay(ctx, t);
      return;
    }
    if (base === 'largo' && variant === 'noite') {
      ctx.fillStyle = 'rgba(16,28,76,0.36)'; ctx.fillRect(0, 0, W, H);
      stars(ctx, t, 125, 250, 97, cam);
      moon(ctx, 822 - cam * 0.03, 82, 30, t);
      if (tr) { // janelas acesas tremulando nas casas
        var wins = [[0.10, 0.52], [0.24, 0.47], [0.63, 0.50], [0.72, 0.44], [0.86, 0.55]];
        for (var wi = 0; wi < wins.length; wi++) {
          var wp = tr.uv(wins[wi][0], wins[wi][1]);
          var fl = 0.75 + Math.sin(t * 9 + wi * 3.7) * 0.16 + Math.sin(t * 23 + wi) * 0.09;
          drawGlow(ctx, wp[0], wp[1], 46, 'rgba(255,196,110,0.85)', 0.55 * fl);
          ctx.fillStyle = 'rgba(255,220,150,' + 0.85 * fl + ')';
          ctx.fillRect(wp[0] - 5, wp[1] - 7, 10, 14);
        }
        roomLights(ctx, base, tr, t, 1);
      }
      fogBand(ctx, t, 452, 0.17, 9, 31);
      drawParticles(ctx, t, 'vaga-lumes', 18);
      vignette(ctx, 0.5);
      return;
    }
    if (base === 'largo') {
      var warm = variant === 'entardecer';
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, warm ? 'rgba(255,150,80,0.20)' : 'rgba(255,216,150,0.13)');
      g.addColorStop(1, warm ? 'rgba(110,50,60,0.16)' : 'rgba(120,72,30,0.09)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      if (tr) {
        // fumaça das chaminés subindo e se desfazendo
        var chimneys = [[0.135, 0.24], [0.665, 0.20], [0.855, 0.30]];
        for (var ci = 0; ci < chimneys.length; ci++) {
          var cp = tr.uv(chimneys[ci][0], chimneys[ci][1]);
          for (var pu = 0; pu < 6; pu++) {
            var cyc = (t * 0.14 + pu / 6 + ci * 0.37) % 1;
            ctx.fillStyle = 'rgba(245,248,252,' + (1 - cyc) * 0.34 + ')';
            ellipse(ctx, cp[0] + cyc * 46 + Math.sin(t + pu * 2) * 5,
              cp[1] - cyc * 74, 7 + cyc * 17, 5 + cyc * 11);
            ctx.fill();
          }
        }
        roomLights(ctx, base, tr, t, warm ? 0.9 : 0.35);
      }
      // pássaros distantes cruzando o céu
      ctx.strokeStyle = 'rgba(46,52,74,0.65)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      for (var bi = 0; bi < 5; bi++) {
        var bx2 = ((t * 24 + bi * 213) % (W + 140)) - 70;
        var by2 = 74 + bi * 21 + Math.sin(t * 1.6 + bi * 2) * 7;
        var flap = Math.sin(t * 9 + bi * 1.7) * 4.6;
        ctx.beginPath();
        ctx.moveTo(bx2 - 10, by2 - flap);
        ctx.quadraticCurveTo(bx2, by2 + 3.4, bx2, by2);
        ctx.quadraticCurveTo(bx2, by2 + 3.4, bx2 + 10, by2 - flap);
        ctx.stroke();
      }
      drawParticles(ctx, t, 'folhas', 16, { camX: cam });
      drawParticles(ctx, t, 'poeira', 20, { camX: cam });
      vignette(ctx, warm ? 0.42 : 0.30);
      return;
    }
    // interior da casa (quarto/sala/corredor)
    if (variant === 'noite') {
      ctx.fillStyle = 'rgba(14,22,58,0.42)'; ctx.fillRect(0, 0, W, H);
    }
    if (tr) {
      roomLights(ctx, base, tr, t, variant === 'noite' ? 1.15 : 1);
      if (base === 'quarto' && variant !== 'noite') {
        // raio de sol da janela com poeira dançando dentro
        var wp2 = tr.uv(0.495, 0.46);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var ray = ctx.createLinearGradient(wp2[0], wp2[1], wp2[0] - 190, H);
        ray.addColorStop(0, 'rgba(255,232,175,' + (0.20 + Math.sin(t * 0.7) * 0.035) + ')');
        ray.addColorStop(1, 'rgba(255,232,175,0)');
        ctx.fillStyle = ray;
        ctx.beginPath();
        ctx.moveTo(wp2[0] - 34, wp2[1] - 26); ctx.lineTo(wp2[0] + 34, wp2[1] - 26);
        ctx.lineTo(wp2[0] - 60, H); ctx.lineTo(wp2[0] - 265, H);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
    drawParticles(ctx, t, 'poeira', 30, { camX: cam });
    vignette(ctx, variant === 'noite' ? 0.5 : 0.36);
    if (opts.darkness) {
      ctx.fillStyle = 'rgba(4,6,18,' + clamp(opts.darkness, 0, 0.92) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }
  // primeiro plano próximo da câmera (desenhe DEPOIS dos personagens):
  // kind: casa (viga/porta desfocada), largo (folhas), serra (galhos), santuario
  function drawForeground(ctx, kind, t, opts) {
    opts = opts || {};
    var cam = camPx(opts);
    ctx.save();
    if (kind === 'largo' || kind === 'brumavale') {
      // folhas no topo balançando, bem perto da câmera
      for (var i = 0; i < 26; i++) {
        var lx = (rnd(i * 3.3) * (W + 120) - cam * 0.35 + W + 120) % (W + 120) - 60;
        var ly = -12 + rnd(i * 7.1) * 58 + Math.sin(t * 1.3 + i * 1.9) * 4;
        ctx.fillStyle = 'rgba(38,74,44,' + (0.55 + rnd(i) * 0.4) + ')';
        ellipse(ctx, lx, ly, 17 + rnd(i * 5) * 15, 9 + rnd(i * 9) * 7,
          Math.sin(t * 1.1 + i) * 0.4);
        ctx.fill();
      }
    } else if (kind === 'serra' || kind === 'caminho') {
      /* translúcidos e mais p/ fora: desenhados DEPOIS dos personagens,
         não podem engolir o Elian lutando encostado na borda */
      pine(ctx, -58 - cam * 0.1, H + 40, 3.7, 'rgba(6,12,28,0.60)', Math.sin(t * 0.8) * 0.007);
      pine(ctx, W + 64 - cam * 0.1, H + 44, 4.1, 'rgba(6,12,28,0.60)', Math.sin(t * 0.8 + 2) * 0.007);
      fogBand(ctx, t, 512, 0.12, 19, 44);
    } else if (kind === 'santuario' || kind === 'santuário') {
      /* antes caía na moldura de porta da casa (faixas pretas de 190px
         nas bordas da arena do chefão); agora só névoa baixa */
      fogBand(ctx, t, 512, 0.10, 23, 52);
    } else { // casa: moldura de porta/viga escura nas bordas
      var edge = makeLayer('fgedge', 190, H, function (g) {
        var gr = g.createLinearGradient(0, 0, 190, 0);
        gr.addColorStop(0, 'rgba(16,10,6,0.96)');
        gr.addColorStop(0.55, 'rgba(16,10,6,0.55)');
        gr.addColorStop(1, 'rgba(16,10,6,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 190, H);
      });
      if (edge) {
        ctx.drawImage(edge, -70 - cam * 0.05, 0);
        ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1);
        ctx.drawImage(edge, -70 + cam * 0.05, 0);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  // escuridão com buracos de luz (lanterna/chama): holes=[{x,y,r}]
  function drawDarkness(ctx, holes, alpha, t) {
    alpha = alpha == null ? 0.82 : alpha;
    var mask = makeLayer('darkmask', W, H, function () {});
    if (!mask) return;
    var g = mask.getContext('2d');
    g.clearRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(3,5,16,' + alpha + ')';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out';
    (holes || []).forEach(function (h, i) {
      var flick = 1 + Math.sin((t || 0) * 10.7 + i * 2.4) * 0.035;
      var r = (h.r || 170) * flick;
      var gr = g.createRadialGradient(h.x, h.y, r * 0.12, h.x, h.y, r);
      gr.addColorStop(0, 'rgba(0,0,0,1)');
      gr.addColorStop(0.55, 'rgba(0,0,0,0.82)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(h.x, h.y, r, 0, TAU); g.fill();
    });
    ctx.drawImage(mask, 0, 0);
    (holes || []).forEach(function (h) {
      drawGlow(ctx, h.x, h.y, (h.r || 170) * 0.62, 'rgba(255,196,110,0.5)', 0.5);
    });
  }

  /* ================= painel de cutscene / panorama ================= */
  function drawPanel(ctx, imgOrPath, t, opts) {
    t = t || 0; opts = opts || {};
    var im = typeof imgOrPath === 'string' ? img(imgOrPath) : imgOrPath;
    ctx.fillStyle = '#060a18'; ctx.fillRect(0, 0, W, H);
    if (!ready(im)) { stars(ctx, t, 140, H, 13); vignette(ctx, 0.5); return; }
    var u = clamp(t / (opts.duration || 9), 0, 1), ease = easeInOut(u);
    // fundo desfocado ampliado (parallax) + imagem principal com Ken Burns
    var blurred = filteredImg(im, 'blur(7px) brightness(0.62) saturate(1.1)',
      'panel:' + (im.src || 'img'));
    var bs = Math.max(W / im.naturalWidth, H / im.naturalHeight) * 1.22;
    ctx.drawImage(blurred, (W - im.naturalWidth * bs) / 2 - ease * 14,
      (H - im.naturalHeight * bs) / 2, im.naturalWidth * bs, im.naturalHeight * bs);
    var zoom = (opts.zoom || 1.02) + ease * 0.085;
    var scale = Math.max(W / im.naturalWidth, H / im.naturalHeight) * zoom;
    var dw = im.naturalWidth * scale, dh = im.naturalHeight * scale;
    var panX = (opts.pan == null ? 1 : opts.pan) * (ease - 0.5) * Math.min(52, (dw - W) / 2);
    ctx.drawImage(im, (W - dw) / 2 + panX, (H - dh) / 2 - ease * 9, dw, dh);
    if (opts.particles) drawParticles(ctx, t, opts.particles, 34);
    var g = ctx.createLinearGradient(0, H * 0.60, 0, H);
    g.addColorStop(0, 'rgba(4,6,16,0)'); g.addColorStop(1, 'rgba(4,6,16,0.58)');
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.60, W, H * 0.40);
    vignette(ctx, 0.44);
    if (opts.letterbox) { // barras de cinema entrando
      var bh = 44 * easeOut(clamp(opts.letterbox, 0, 1));
      ctx.fillStyle = '#02030a';
      ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh);
    }
  }
  function drawPanorama(ctx, t, opts) {
    opts = opts || {};
    var im = img(PATHS.panorama);
    if (!ready(im)) { nightSky(ctx, t, true, 0); return; }
    var scale = Math.max(W / im.naturalWidth, H / im.naturalHeight) * 1.07;
    var dw = im.naturalWidth * scale, dh = im.naturalHeight * scale;
    var drift = Math.sin(t * 0.045) * Math.min(40, (dw - W) / 2);
    var rise = Math.sin(t * 0.03 + 1) * 5;
    ctx.drawImage(im, (W - dw) / 2 + drift, (H - dh) / 2 + rise, dw, dh);
    stars(ctx, t, 95, 215, 71);
    fogBand(ctx, t, 430, 0.14, 8, 55);
    drawParticles(ctx, t, 'vaga-lumes', 22);
    drawParticles(ctx, t, 'fagulhas', 12, { baseY: H });
    var g = ctx.createLinearGradient(0, H * 0.52, 0, H);
    g.addColorStop(0, 'rgba(5,8,20,0)'); g.addColorStop(1, 'rgba(5,8,20,0.62)');
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.52, W, H * 0.48);
    vignette(ctx, 0.42);
  }

  /* ================= personagens =================
   * opts comuns: {state|action|anim, t, height|size|scale, alpha, hurt,
   * squash, lantern, lit, vx, vy, moving, onGround, groundY, id, dust,
   * scarf, procedural, talking, mood}
   * estados: idle walk run jump fall land attack cast hurt interact talk
   * (aliases pt: espera caminhada corrida salto queda pouso ataque dano...)
   * Retorno: {state, phase, footstep} — footstep=true no quadro em que o pé
   * toca o chão (p/ sincronizar sfx 'passo'). */
  var STATE_ALIAS = {
    espera: 'idle', parado: 'idle', caminhada: 'walk', andando: 'walk',
    corrida: 'run', correndo: 'run', salto: 'jump', pulando: 'jump',
    queda: 'fall', caindo: 'fall', pouso: 'land', ataque: 'attack',
    atacar: 'attack', conjurar: 'cast', fagulha: 'cast', dano: 'hurt',
    interagir: 'interact', falar: 'talk', falando: 'talk', acenar: 'wave',
    voando: 'fly', planar: 'glide', pousado: 'perch', congelado: 'frozen'
  };
  function normState(opts, fallback) {
    var s = opts.state || opts.action || opts.anim || fallback || 'idle';
    s = String(s).toLowerCase();
    return STATE_ALIAS[s] || s;
  }
  function blinkAmount(t, seed) {
    var cyc = (t + (seed || 0)) % 3.4;
    if (cyc < 0.16) return Math.sin(cyc / 0.16 * Math.PI); // 0 aberto, 1 fechado
    return 0;
  }
  function charHeight(opts, def) {
    if (opts.height) return opts.height;
    if (opts.size) return opts.size;
    if (opts.scale) return def * opts.scale;
    return def;
  }
  // sombra no chão de verdade (fica no chão quando pula, encolhe com a altura)
  function groundShadow(ctx, e, x, y, hgt, opts) {
    var gy = opts.groundY != null ? opts.groundY
      : (e.groundY != null && Math.abs(e.groundY - y) < 300 ? e.groundY : y);
    var airH = clamp(gy - y, 0, 300);
    var k = 1 - airH / 420;
    shadowBlob(ctx, x, gy + 4, hgt * 0.30 * k, 0.36 * k + 0.05);
  }
  function trackGround(e, y, onGround) {
    if (onGround) e.groundY = y;
    else if (e.groundY == null) e.groundY = y;
  }

  /* ---------- Elian ---------- */
  /* Cachecol do Elian (v3): fita de tecido, não faixa reta.
   * Correções: (1) âncora no pescoço REAL do sprite (cabeça chibi: pescoço a
   * ~55,5% da altura; antes 73,5% caía no meio do rosto); (2) pose de repouso
   * CURVA — cada segmento mira um ângulo que desce progressivamente, então
   * parado o cachecol pende e ondula em vez de esticar na horizontal;
   * (3) integração com subpassos + comprimento de segmento exato (tecido não
   * estica nem vira linha quando o dt oscila); (4) reset da corrente quando a
   * âncora salta (troca de cena/teleporte) — era outra origem da faixa reta;
   * (5) desenho como fita preenchida com largura afunilando, sombra, listras
   * e franja. A cauda vai atrás do sprite; a volta do pescoço, na frente. */
  function scarfPoints(e, neckX, neckY, dir, u, t, vx, dt) {
    var n = 7, seg = 10.5 * u;
    var pts = e.scarf;
    var jump = !pts || pts.length !== n ||
      Math.abs(pts[0].x - neckX) > 72 || Math.abs(pts[0].y - neckY) > 72;
    if (jump) {
      pts = [];
      for (var i = 0; i < n; i++) {
        pts.push({
          x: neckX - dir * i * seg * 0.74,
          y: neckY + i * i * 1.35 * u + i * 1.6 * u, vx: 0, vy: 0
        });
      }
      e.scarf = pts;
    }
    var speed = Math.abs(vx || 0);
    var lift = clamp(speed / 430, 0, 1); // correndo: levanta e voa p/ trás
    var steps = Math.max(1, Math.ceil(dt / 0.016));
    var h = dt / steps;
    for (var st = 0; st < steps; st++) {
      pts[0].x = neckX; pts[0].y = neckY; pts[0].vx = 0; pts[0].vy = 0;
      for (var j = 1; j < n; j++) {
        var q = pts[j - 1], pt = pts[j];
        var frac = j / (n - 1);
        // ângulo-alvo abaixo da horizontal (atrás): quase reto no pescoço,
        // pendendo na ponta; velocidade e onda senoidal defasada curvam.
        var ang = lerp(0.10, 1.02, frac) * (1 - lift * 0.82)
          - lift * 0.16
          + Math.sin(t * (4.6 + lift * 4.5) - j * 1.18 + e.seed) * (0.10 + lift * 0.13);
        var tx = q.x - dir * Math.cos(ang) * seg;
        var ty = q.y + Math.sin(ang) * seg;
        pt.vx += ((tx - pt.x) * 150 - pt.vx * 9.5) * h;
        pt.vy += ((ty - pt.y) * 150 - pt.vy * 9.5 + 60 * u) * h;
        var vm = Math.sqrt(pt.vx * pt.vx + pt.vy * pt.vy);
        var vmax = 950 * u;
        if (vm > vmax) { pt.vx *= vmax / vm; pt.vy *= vmax / vm; }
        pt.x += pt.vx * h; pt.y += pt.vy * h;
      }
      // comprimento exato do segmento (2 passadas = tecido estável)
      for (var it = 0; it < 2; it++) {
        pts[0].x = neckX; pts[0].y = neckY;
        for (var k = 1; k < n; k++) {
          var a = pts[k - 1], b = pts[k];
          var dx = b.x - a.x, dy = b.y - a.y;
          var d = Math.sqrt(dx * dx + dy * dy) || 0.001;
          b.x = a.x + dx / d * seg; b.y = a.y + dy / d * seg;
        }
      }
    }
    return pts;
  }
  function drawScarf(ctx, e, x, y, dir, hgt, t, vx, dt, procedural) {
    var u = hgt / 118;
    // pescoço: sprite chibi 0.555 da altura; procedural 0.695 (ombros em -82/118)
    var neckX = x - dir * 1.5 * u;
    var neckY = y - hgt * (procedural ? 0.695 : 0.555);
    var pts = scarfPoints(e, neckX, neckY, dir, u, t, vx, dt);
    // fita preenchida: laterais pela normal de cada ponto, largura afunilando
    var left = [], right = [];
    for (var i = 0; i < pts.length; i++) {
      var p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
      var dx = p1.x - p0.x, dy = p1.y - p0.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var wdt = lerp(6.2, 3.6, i / (pts.length - 1)) * u;
      left.push([pts[i].x - dy / d * wdt, pts[i].y + dx / d * wdt]);
      right.push([pts[i].x + dy / d * wdt, pts[i].y - dx / d * wdt]);
    }
    ctx.save();
    ctx.lineJoin = 'round';
    // sombra do tecido (deslocada p/ baixo)
    ctx.fillStyle = 'rgba(90,26,16,0.55)';
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1] + 2.2 * u);
    for (var a = 1; a < left.length; a++) ctx.lineTo(left[a][0], left[a][1] + 2.2 * u);
    for (var b = right.length - 1; b >= 0; b--) ctx.lineTo(right[b][0], right[b][1] + 2.2 * u);
    ctx.closePath(); ctx.fill();
    // corpo da fita com gradiente ao longo do comprimento
    var tip = pts[pts.length - 1];
    var gr = ctx.createLinearGradient(neckX, neckY, tip.x, tip.y);
    gr.addColorStop(0, '#c95438'); gr.addColorStop(0.55, '#b5462f');
    gr.addColorStop(1, '#9c3826');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (var c = 1; c < left.length; c++) ctx.lineTo(left[c][0], left[c][1]);
    for (var f2 = right.length - 1; f2 >= 0; f2--) ctx.lineTo(right[f2][0], right[f2][1]);
    ctx.closePath(); ctx.fill();
    // luz na borda de cima
    ctx.strokeStyle = 'rgba(255,214,170,0.55)'; ctx.lineWidth = 1.7 * u;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(right[0][0], right[0][1]);
    for (var g2 = 1; g2 < right.length; g2++) ctx.lineTo(right[g2][0], right[g2][1]);
    ctx.stroke();
    // listras creme perto da ponta
    ctx.strokeStyle = 'rgba(243,223,186,0.85)'; ctx.lineWidth = 2.4 * u;
    [pts.length - 3, pts.length - 2].forEach(function (idx) {
      ctx.beginPath();
      ctx.moveTo(left[idx][0], left[idx][1]);
      ctx.lineTo(right[idx][0], right[idx][1]);
      ctx.stroke();
    });
    // franja na ponta, seguindo a direção do último segmento
    var prev = pts[pts.length - 2];
    var fdx = tip.x - prev.x, fdy = tip.y - prev.y;
    var fd = Math.sqrt(fdx * fdx + fdy * fdy) || 1;
    ctx.strokeStyle = '#8c2f20'; ctx.lineWidth = 1.7 * u;
    for (var fr = -1.5; fr <= 1.5; fr++) {
      var ox = -fdy / fd * fr * 2.1 * u, oy = fdx / fd * fr * 2.1 * u;
      ctx.beginPath();
      ctx.moveTo(tip.x + ox, tip.y + oy);
      ctx.lineTo(tip.x + ox + fdx / fd * 5.5 * u,
        tip.y + oy + fdy / fd * 5.5 * u + 1.6 * u);
      ctx.stroke();
    }
    ctx.restore();
  }
  // volta do cachecol no pescoço + pontinha no peito (desenhar DEPOIS do sprite)
  function drawScarfWrap(ctx, e, x, y, dir, hgt, t, procedural) {
    var u = hgt / 118;
    var neckY = y - hgt * (procedural ? 0.695 : 0.555);
    ctx.save();
    ctx.translate(x, neckY);
    ctx.scale(dir, 1);
    // pontinha pendurada no peito, balançando de leve
    var sway = Math.sin(t * 3.4 + e.seed) * 1.8 * u;
    ctx.fillStyle = '#a83c2a';
    ctx.beginPath();
    ctx.moveTo(3 * u, 2 * u);
    ctx.quadraticCurveTo(10 * u, 8 * u, 9 * u + sway, 20 * u);
    ctx.lineTo(2.5 * u + sway, 21.5 * u);
    ctx.quadraticCurveTo(1 * u, 10 * u, -1 * u, 3 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(243,223,186,0.85)'; ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(3.4 * u + sway, 17.5 * u); ctx.lineTo(9.2 * u + sway, 16.6 * u);
    ctx.stroke();
    // volta: faixa curva com sombra embaixo e luz em cima
    ctx.fillStyle = '#8c2f20';
    ellipse(ctx, 0, 2.6 * u, 13 * u, 6.8 * u, 0.10); ctx.fill();
    ctx.fillStyle = '#b5462f';
    ellipse(ctx, 0, 0.4 * u, 13 * u, 6.6 * u, 0.10); ctx.fill();
    ctx.fillStyle = 'rgba(255,214,170,0.5)';
    ellipse(ctx, -1 * u, -2.6 * u, 10.5 * u, 2.7 * u, 0.10); ctx.fill();
    ctx.strokeStyle = 'rgba(120,34,20,0.55)'; ctx.lineWidth = 1.5 * u;
    ctx.beginPath();
    ctx.ellipse(0, 1.2 * u, 12.4 * u, 5.9 * u, 0.10, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();
    ctx.restore();
  }
  // Elian procedural articulado (reserva sem sprite ou opts.procedural)
  function boyProcedural(ctx, x, y, dir, hgt, t, state, phase, e, opts) {
    var u = hgt / 118;
    var moving = state === 'walk' || state === 'run';
    var run = state === 'run';
    var air = state === 'jump' || state === 'fall';
    var ph = phase * TAU;
    var bob = moving ? -Math.abs(Math.sin(ph)) * (run ? 6.5 : 4) * u
      : air ? 0 : Math.sin(t * 2.2) * 1.1 * u;
    // Pose do ar por vy (corpo sólido, sem deformar): subida = joelhos
    // recolhidos e braços p/ cima; ápice = braços abertos; queda = pernas
    // estendidas alcançando o chão e braços abertos p/ equilibrar.
    // vyN: -1 subindo rápido … +1 caindo rápido.
    var vyN = clamp((opts.vy || 0) / 640, -1, 1);
    var tuck = air ? clamp(-vyN, 0, 1) : 0;      // recolhimento na subida
    var reach = air ? clamp(vyN, 0, 1) : 0;      // extensão na queda
    // Flexão do pouso (0..1, vem do drawBoy): quadril desce, joelhos
    // dobram e afastam, tronco inclina — pés plantados, nada achata.
    var crouch = state === 'land' ? 1 : clamp(opts.landCrouch || 0, 0, 1);
    var lean = (moving ? (run ? 0.20 : 0.09) : air ? lerp(0.03, 0.16, tuck) : 0.015)
      + crouch * 0.16
      + (state === 'attack' || state === 'cast' ? Math.sin(clamp(e.atkT / 0.42, 0, 1) * Math.PI) * 0.22 - 0.05 : 0)
      + (state === 'hurt' ? -0.24 * Math.exp(-e.hurtT * 6) : 0);
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(dir, 1);
    ctx.rotate(lean * 0.55);
    var hipY = (-52 + crouch * 7) * u, shoY = (-82 + crouch * 8) * u;
    var swing = moving ? Math.sin(ph) * (run ? 0.95 : 0.62) : 0;
    // pernas (coxa+perna+botinha), joelho dobra na fase de balanço
    for (var side = 0; side < 2; side++) {
      var sgn = side === 0 ? -1 : 1; // perna de trás primeiro
      var a = swing * sgn;
      var kneeBend = moving ? Math.max(0, -Math.cos(ph) * sgn) * (run ? 1.15 : 0.75) : 0.06;
      if (air) {
        if (side === 1) { // perna da frente: recolhe subindo, alcança caindo
          a = lerp(0.30, 0.78, tuck) - reach * 0.12;
          kneeBend = lerp(0.55, 1.50, tuck) - reach * 0.30;
        } else {          // perna de trás: dobra subindo, estende p/ trás caindo
          a = lerp(-0.34, -0.58, tuck) + reach * 0.06;
          kneeBend = lerp(0.70, 1.25, tuck) - reach * 0.35;
        }
      }
      if (crouch > 0) { // pouso: base larga, joelhos flexionados
        a = sgn * (0.30 + crouch * 0.34);
        kneeBend = 0.55 + crouch * 0.62;
      }
      var hip = [sgn * 4.5 * u, hipY];
      var knee = joint(hip[0], hip[1], 27 * u, a);
      var foot = joint(knee[0], knee[1], 26 * u, a - kneeBend);
      var pants = side === 0 ? '#5d4c33' : '#6e5a3d';
      limb(ctx, hip[0], hip[1], knee[0], knee[1], foot[0], foot[1], 11 * u, 8.5 * u, pants);
      ctx.fillStyle = side === 0 ? '#4c3421' : '#5d4028'; // bota
      rr(ctx, foot[0] - 4 * u, foot[1] - 4.5 * u, 13 * u, 6.5 * u, 3 * u); ctx.fill();
    }
    // tronco: camisa + colete aberto balançando
    var breathe = 1 + Math.sin(t * 2.2) * 0.008; // só o tronco, sutil
    ctx.save();
    ctx.translate(0, hipY); ctx.scale(1, breathe); ctx.translate(0, -hipY);
    ctx.fillStyle = '#e3d3b4';
    ctx.beginPath();
    ctx.moveTo(-11 * u, hipY + 4 * u);
    ctx.quadraticCurveTo(-13 * u, shoY + 8 * u, -8 * u, shoY);
    ctx.lineTo(9 * u, shoY);
    ctx.quadraticCurveTo(13 * u, shoY + 10 * u, 11 * u, hipY + 4 * u);
    ctx.closePath(); ctx.fill();
    var vestFlap = moving ? Math.sin(ph * 1 + 0.7) * 2.4 * u : Math.sin(t * 2.6) * 0.8 * u;
    ctx.fillStyle = '#7a5230';
    ctx.beginPath(); // aba esquerda do colete
    ctx.moveTo(-11 * u, hipY + 6 * u - vestFlap);
    ctx.quadraticCurveTo(-14 * u, shoY + 6 * u, -7 * u, shoY - 1 * u);
    ctx.lineTo(-2.5 * u, shoY + 2 * u); ctx.lineTo(-4 * u, hipY + 5 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a5f38';
    ctx.beginPath(); // aba direita
    ctx.moveTo(11 * u, hipY + 6 * u + vestFlap);
    ctx.quadraticCurveTo(14 * u, shoY + 6 * u, 8 * u, shoY - 1 * u);
    ctx.lineTo(3 * u, shoY + 2 * u); ctx.lineTo(4.5 * u, hipY + 5 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d4028'; // cinto
    ctx.fillRect(-11 * u, hipY - 1 * u, 22 * u, 5 * u);
    ctx.fillStyle = '#d9a441';
    ctx.fillRect(1 * u, hipY - 0.4 * u, 5 * u, 3.8 * u);
    ctx.restore();
    // braços opostos às pernas; ataque estende o da frente
    for (var arm = 0; arm < 2; arm++) {
      var asgn = arm === 0 ? -1 : 1;
      var aa = moving ? -swing * asgn * 0.85 : Math.sin(t * 2.2 + arm) * 0.05;
      var elbow = 0.35 + (moving ? Math.abs(Math.sin(ph)) * 0.3 : 0);
      if (air) { // braços acompanham: p/ cima na subida, abertos na queda
        aa = arm === 0 ? lerp(-1.05, -2.15, tuck) : lerp(1.05, 2.30, tuck);
        elbow = lerp(0.28, 0.55, tuck);
      }
      if (crouch > 0) { aa = arm === 0 ? -0.55 : 0.72; elbow = 0.45; }
      if ((state === 'attack' || state === 'cast') && arm === 1) {
        var au = clamp(e.atkT / 0.42, 0, 1);
        aa = au < 0.3 ? lerp(0.2, -1.15, easeOut(au / 0.3))       // antecipação
          : au < 0.55 ? lerp(-1.15, 1.5, easeOut((au - 0.3) / 0.25)) // golpe
            : lerp(1.5, 0.25, smooth((au - 0.55) / 0.45));        // recuperação
        elbow = 0.12;
      }
      if (state === 'interact' && arm === 1) { aa = 0.85 + Math.sin(t * 5) * 0.08; elbow = 0.25; }
      if (state === 'hurt') { aa = arm === 0 ? -1.2 : 1.1; elbow = 0.7; }
      var sho = [asgn * 8 * u, shoY + 4 * u];
      var elb = joint(sho[0], sho[1], 20 * u, aa);
      var hand = joint(elb[0], elb[1], 18 * u, aa + elbow * 0.8);
      var skin = arm === 0 ? '#d99a68' : '#eab07e';
      limb(ctx, sho[0], sho[1], elb[0], elb[1], hand[0], hand[1], 9 * u, 7 * u,
        arm === 0 ? '#c9b48f' : '#e3d3b4');
      ctx.fillStyle = skin;
      ellipse(ctx, hand[0], hand[1], 4.6 * u, 4.6 * u); ctx.fill();
      if (arm === 1) e._hand = [x + dir * hand[0], y + bob + hand[1]];
    }
    // cabeça com cabelo espetado (tufos com mola via seno defasado)
    var headBob = moving ? Math.sin(ph * 2 + 0.5) * 1.6 * u : Math.sin(t * 2.2 + 0.4) * 0.8 * u;
    var hx = 3.5 * u, hy = shoY - 17 * u + headBob;
    ctx.fillStyle = '#eab07e';
    ellipse(ctx, hx, hy, 14.5 * u, 15.5 * u); ctx.fill();
    ctx.fillStyle = '#e0a06c'; // orelha
    ellipse(ctx, hx - 9 * u, hy + 1 * u, 3.4 * u, 4.2 * u); ctx.fill();
    ctx.fillStyle = '#8a4f2c'; // cabelo
    ctx.beginPath();
    ctx.arc(hx - 1 * u, hy - 3 * u, 15.5 * u, Math.PI * 0.82, Math.PI * 2.12);
    ctx.quadraticCurveTo(hx + 6 * u, hy - 12 * u, hx - 12 * u, hy - 8 * u);
    ctx.closePath(); ctx.fill();
    for (var tuft = 0; tuft < 5; tuft++) {
      var ta = -2.5 + tuft * 0.52;
      var swayT = Math.sin(t * (moving ? 9 : 3) + tuft * 1.4 + e.seed) * (moving ? 2.6 : 1.1) * u
        - (moving ? 3.2 * u : 0);
      ctx.beginPath();
      ctx.moveTo(hx + Math.cos(ta) * 12 * u, hy - 4 * u + Math.sin(ta) * 12 * u);
      ctx.quadraticCurveTo(
        hx + Math.cos(ta) * 19 * u + swayT, hy - 6 * u + Math.sin(ta) * 19 * u,
        hx + Math.cos(ta + 0.34) * 12.5 * u, hy - 3 * u + Math.sin(ta + 0.34) * 12.5 * u);
      ctx.closePath(); ctx.fill();
    }
    // rosto: olho que pisca, sobrancelha, boca por estado
    var blink = blinkAmount(t, e.seed);
    ctx.fillStyle = '#2c1c12';
    ellipse(ctx, hx + 8.5 * u, hy + 0.5 * u, 2.1 * u, 3 * u * (1 - blink * 0.92)); ctx.fill();
    if (blink < 0.5) {
      ctx.fillStyle = '#fff';
      ellipse(ctx, hx + 9.2 * u, hy - 0.6 * u, 0.8 * u, 0.8 * u); ctx.fill();
    }
    ctx.strokeStyle = '#6e3f22'; ctx.lineWidth = 1.7 * u; ctx.lineCap = 'round';
    ctx.beginPath();
    var browY = hy - 5.5 * u + (state === 'hurt' ? 1.6 * u : state === 'attack' ? 1.2 * u : 0);
    ctx.moveTo(hx + 4.5 * u, browY + (state === 'attack' ? 1.4 * u : 0));
    ctx.lineTo(hx + 11.5 * u, browY);
    ctx.stroke();
    ctx.strokeStyle = '#9a5a3a'; ctx.lineWidth = 1.6 * u;
    ctx.beginPath();
    if (state === 'hurt') ctx.arc(hx + 9 * u, hy + 9 * u, 2.6 * u, 0, TAU);
    else if (opts.talking) ctx.ellipse(hx + 9 * u, hy + 7.5 * u, 2.2 * u,
      (1.4 + Math.abs(Math.sin(t * 13)) * 2) * u, 0, 0, TAU);
    else ctx.arc(hx + 7.5 * u, hy + 5.5 * u, 3.6 * u, 0.15 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = 'rgba(232,130,105,0.4)';
    ellipse(ctx, hx + 11 * u, hy + 5 * u, 3.6 * u, 2.4 * u); ctx.fill();
    ctx.restore();
  }
  /* Silhueta quente de um quadro do atlas (rim light): pré-renderizada
     1x por quadro. Desenhada um fio maior atrás do sprite, só a borda
     aparece — contorno luminoso que descola o Elian do fundo escuro. */
  function boyRimSprite(atlas, f, row) {
    return makeLayer('boyrim:' + f + ':' + row, 229, 229, function (g) {
      g.drawImage(atlas, f * 229, row * 229, 229, 229, 0, 0, 229, 229);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#ffcf96';
      g.fillRect(0, 0, 229, 229);
    });
  }
  function drawBoy(ctx, x, y, dir, frame, opts) {
    opts = opts || {};
    dir = dir < 0 ? -1 : 1;
    var e = getEnt('boy:' + (opts.id || 'player'));
    var dt = entDt(e);
    var t = opts.t != null ? opts.t
      : (typeof frame === 'number' && frame % 1 !== 0 ? frame : nowS());
    var hgt = charHeight(opts, 118);
    var vx = opts.vx != null ? opts.vx : (opts.moving ? dir * 262 : 0);
    var vy = opts.vy || 0;
    var onGround = opts.onGround !== false && !opts.air;
    var state = normState(opts, null);
    if (!opts.state && !opts.action && !opts.anim) {
      if (!onGround) state = vy < -40 ? 'jump' : 'fall';
      else if (opts.moving || Math.abs(vx) > 16) state = Math.abs(vx) > 320 ? 'run' : 'walk';
      else state = 'idle';
    }
    if (opts.hurt) state = 'hurt';
    // pouso detectado pela transição (mesmo se o chamador não avisar):
    // guarda o impacto p/ dosar a POSE de flexão (duração/profundidade),
    // sem nenhum chute de escala.
    // wasAir é o estado ATUAL antes da troca (e.state), não e.prevState:
    // pelo core o ar é sempre 'jump' (fall vira jump), então prevState era
    // o estado de chão anterior ao pulo e o pouso nunca era detectado.
    var wasAir = e.state === 'jump' || e.state === 'fall';
    var changed = setState(e, state);
    if (changed && wasAir && onGround && state !== 'jump' && state !== 'fall') {
      e.landT = 0;
      e.landImpact = clamp(Math.abs(e.prevVy) / 900, 0.2, 1);
      if (opts.dust !== false) footDust(e, x, y, dir, 1);
      e._justLanded = true;
    } else e._justLanded = false;
    if (changed && state === 'land' && !wasAir) e.landImpact = 0.5;
    e.atkT += dt; e.hurtT += dt; e.landT += dt;
    trackGround(e, y, onGround);
    // fase contínua sincronizada à velocidade (pés não patinam)
    var moving = state === 'walk' || state === 'run';
    var speed = Math.abs(vx) || (state === 'run' ? 380 : 262);
    if (moving) e.phase += dt * clamp(speed / (state === 'run' ? 168 : 152), 1.35, 2.6);
    else if (state === 'idle' || state === 'talk') e.phase += dt * 0.45;
    var stepIndex = Math.floor(e.phase * 2);
    var footstep = moving && onGround && e._stepIndex !== stepIndex;
    if (footstep && opts.dust !== false) footDust(e, x - dir * hgt * 0.08, y, dir, state === 'run' ? 0.9 : 0.45);
    e._stepIndex = stepIndex;
    // Corpo SÓLIDO: nada de mola de squash aqui. Antes esta mola
    // (K190/C13) perseguia opts.squash com o sinal invertido em relação
    // ao core e oscilava ~0,6s — pouso esticava +17% em Y e estreitava
    // −10% em X, pulo achatava −9%: o "slime" que o Jean viu. Agora o
    // resíduo é direto, sem mola e com teto: ≤2% em Y, ≤0,7% em X.
    // opts.squash >0 = flexão de pouso, <0 = impulsão (convenção do core).
    var sqIn = clamp(opts.squash || 0, -0.016, 0.02);
    var breathe = (state === 'idle' || state === 'talk')
      ? Math.sin(t * 2.2) * 0.004 : 0;
    var scaleY = 1 - sqIn + breathe;
    var scaleX = 1 + sqIn * 0.35;
    e.sq = scaleY - 1; e.sqv = 0; // compat: sem velocidade de deformação
    var accel = dt > 0 ? (vx - e.prevVx) / Math.max(dt, 0.001) : 0;
    var leanTarget = clamp(accel * dir / 26000, -0.06, 0.08)
      + (moving ? (state === 'run' ? 0.06 : 0.025) : 0)
      + (!onGround ? clamp(vx * dir / 5200, -0.04, 0.06) : 0);
    spring(e, 'lean', 'leanV', leanTarget, 90, 11, dt);
    e.prevVx = vx; e.prevVy = vy; e.dir = dir;

    drawParticleList(ctx, e.particles, dt, t); // poeira atrás
    groundShadow(ctx, e, x, y, hgt, opts);

    // Pose de pouso: flexão de joelhos em dois quadros (agacha fundo →
    // meia-flexão → em pé), duração pelo impacto, tronco inclinando p/
    // frente e assentando ≤4px. Correndo, a recuperação é mais curta
    // p/ não deslizar. É translação+rotação+quadro — volume intacto.
    var landDur = (0.15 + 0.15 * e.landImpact) * (moving && Math.abs(vx) > 200 ? 0.55 : 1);
    var landU = clamp(e.landT / landDur, 0, 1);
    var landPose = onGround && e.landT < landDur &&
      state !== 'attack' && state !== 'cast' && state !== 'hurt' && state !== 'interact';
    var landCrouch = landPose ? 1 - smooth(landU) : 0;
    var landDip = landCrouch * (1.5 + 2.5 * e.landImpact) * (hgt / 118);
    var landTilt = landCrouch * 0.055;
    // Inclinação do tronco no ar: p/ frente subindo, freando na queda.
    var airTilt = !onGround ? clamp(-vy, -520, 640) / 640 * 0.045 : 0;
    var hurtTilt = state === 'hurt' ? -0.09 * Math.exp(-e.hurtT * 6) : 0;
    var bob = (moving ? -Math.abs(Math.sin(e.phase * TAU)) * hgt * (state === 'run' ? 0.046 : 0.032)
      : state === 'idle' || state === 'talk' ? Math.sin(t * 2.2) * hgt * 0.009 : 0) + landDip;
    var hurtShake = state === 'hurt' ? Math.sin(t * 70) * 2.4 * Math.exp(-e.hurtT * 7) : 0;
    var atkLean = 0;
    if (state === 'attack' || state === 'cast') {
      var au = clamp(e.atkT / 0.42, 0, 1);
      atkLean = au < 0.3 ? -0.07 * easeOut(au / 0.3)
        : au < 0.55 ? lerp(-0.07, 0.13, easeOut((au - 0.3) / 0.25))
          : lerp(0.13, 0, smooth((au - 0.55) / 0.45));
    }
    if (opts.scarf !== false) { // cauda atrás do corpo
      drawScarf(ctx, e, x + hurtShake, y + bob, dir, hgt, t, vx, dt, !!opts.procedural);
    }
    /* halo próprio suave atrás do corpo: mesmo com a lanterna apagada
       (opts.lit === false) sobra um brilho de memória — o boneco nunca
       some no breu. Fantasmas (alpha baixo) ganham halo proporcional. */
    if (opts.rim !== false) {
      var haloA = (opts.lit === false ? 0.12 : 0.18) *
        (opts.alpha == null ? 1 : clamp(opts.alpha, 0, 1));
      drawGlow(ctx, x + hurtShake, y + bob - hgt * 0.52, hgt * 0.74,
        'rgba(255,205,130,0.85)', haloA);
    }
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    var atlas = img(PATHS.boy);
    if (ready(atlas) && !opts.procedural) {
      var row, f;
      if (landPose) { // flexão: agachamento fundo → meia-flexão
        row = 3; f = landU < 0.45 ? 5 : 4;
      }
      else if (state === 'walk') { row = 1; f = Math.floor(e.phase * 6) % 6; }
      else if (state === 'run') { row = 2; f = Math.floor(e.phase * 6) % 6; }
      else if (state === 'jump' || state === 'fall') {
        // Pose por vy (linha 3 do atlas): 1 subida (joelho recolhido,
        // braços p/ cima) → 2 ápice (braços abertos, pernas dobradas)
        // → 3 queda (pernas estendendo) → 4 queda rápida (alcançando
        // o chão, pronto p/ flexionar no pouso).
        row = 3;
        f = vy < -240 ? 1 : vy < 180 ? 2 : vy < 520 ? 3 : 4;
        if (opts.frameLock && frame != null) f = clamp(Math.floor(frame), 0, 5);
      } else if (state === 'land') { row = 3; f = 5; }
      else if (state === 'attack' || state === 'cast') {
        var au2 = clamp(e.atkT / 0.42, 0, 1);
        row = au2 < 0.3 ? 3 : 2; f = au2 < 0.3 ? 0 : au2 < 0.6 ? 2 : 4;
      } else if (state === 'interact') { row = 3; f = 5; }
      else if (state === 'hurt') { row = 3; f = 3; }
      else { // idle/talk: sway lento + piscar nos quadros 3-4 do atlas
        row = 0;
        var cyc = (t + e.seed) % 3.4;
        if (cyc > 3.08 && cyc < 3.26) f = cyc < 3.17 ? 3 : 4;
        else f = [0, 1, 2, 1][Math.floor(t * 0.85 + e.seed) % 4];
        if (opts.talking) f = Math.floor(t * 5) % 2 ? 1 : 0;
      }
      if (!landPose && opts.frameLock && frame != null && (state === 'walk' || state === 'run' || state === 'idle')) {
        f = Math.abs(Math.floor(frame)) % 6;
      }
      ctx.translate(x + hurtShake, y + bob);
      ctx.rotate(dir * (e.lean + atkLean + airTilt + landTilt + hurtTilt));
      ctx.scale(dir * scaleX, scaleY); // resíduo ≤2% — ver scaleY acima
      if (state === 'hurt' || opts.hurt) {
        try { ctx.filter = 'brightness(2.0) sepia(1) hue-rotate(-48deg) saturate(4)'; } catch (err) {}
      } else if (opts.rim !== false) {
        /* rim light: silhueta quente um fio maior, deslocada p/ o lado
           da lanterna (frente) — só a borda luminosa aparece */
        var rim = boyRimSprite(atlas, f, row);
        if (rim) {
          ctx.save();
          ctx.globalAlpha *= opts.lit === false ? 0.38 : 0.48;
          ctx.drawImage(rim, -hgt * 0.52 + 1.6, -hgt * 1.02, hgt * 1.04, hgt * 1.04);
          ctx.restore();
        }
      }
      ctx.drawImage(atlas, f * 229, row * 229, 229, 229, -hgt / 2, -hgt, hgt, hgt);
      try { ctx.filter = 'none'; } catch (err) {}
      if (state !== 'hurt' && !opts.hurt && opts.rim !== false) {
        /* lift aditivo leve: levanta o sprite sem lavar as cores */
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha *= 0.12;
        ctx.drawImage(atlas, f * 229, row * 229, 229, 229, -hgt / 2, -hgt, hgt, hgt);
        ctx.restore();
      }
    } else {
      opts.landCrouch = landCrouch; // flexão articulada no reserva procedural
      boyProcedural(ctx, x + hurtShake, y, dir, hgt, t, state, e.phase, e, opts);
    }
    ctx.restore();
    if (opts.scarf !== false) { // volta do pescoço na frente do sprite
      drawScarfWrap(ctx, e, x + hurtShake, y + bob, dir, hgt, t, !!opts.procedural);
    }
    // brilho do golpe/conjuração na mão da frente
    if (state === 'attack' || state === 'cast') {
      var au3 = clamp(e.atkT / 0.42, 0, 1);
      var handX = x + dir * hgt * (0.18 + au3 * 0.30);
      var handY = y - hgt * 0.62 + bob;
      var orbR = hgt * (0.10 + Math.sin(clamp(au3, 0, 1) * Math.PI) * 0.16);
      drawGlow(ctx, handX, handY, orbR * 2.6, 'rgba(255,205,120,0.9)',
        Math.sin(clamp(au3, 0, 1) * Math.PI) * 0.95);
      if (au3 > 0.32 && au3 < 0.62) { // arco do golpe
        ctx.save();
        ctx.strokeStyle = 'rgba(255,232,175,' + (0.85 * (1 - (au3 - 0.32) / 0.3)) + ')';
        ctx.lineWidth = 4.5; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(x, y - hgt * 0.55, hgt * 0.52,
          dir > 0 ? -1.25 : Math.PI + 0.35, dir > 0 ? 0.55 : Math.PI + 2.15,
          dir < 0);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (opts.lantern) {
      // pêndulo da lanterna: mola angular excitada por aceleração e passos
      var targetSwing = clamp(-accel * dir / 9000, -0.34, 0.34)
        + (moving ? Math.sin(e.phase * TAU) * 0.10 : Math.sin(t * 1.9) * 0.045);
      spring(e, 'lampSwing', 'lampSwingV', targetSwing, 46, 4.2, dt);
      var lx = x + dir * hgt * 0.235;
      var ly = y - hgt * 0.395 + bob * 0.7 + Math.abs(Math.sin(e.phase * TAU)) * (moving ? 2.2 : 0);
      drawLantern(ctx, lx, ly, hgt / 118, t, {
        lit: opts.lit !== false, swing: e.lampSwing || 0,
        glowR: opts.lanternGlow || 215, poolY: (e.groundY != null ? e.groundY : y) + 5
      });
    }
    return { state: state, phase: e.phase, footstep: !!footstep, landed: !!e._justLanded };
  }

  /* ---------- Tomás ---------- */
  function grandpaProcedural(ctx, x, y, dir, hgt, t, state, phase, e, opts) {
    var u = hgt / 152;
    var moving = state === 'walk';
    var ph = phase * TAU;
    var bob = moving ? -Math.abs(Math.sin(ph)) * 3 * u : Math.sin(t * 1.7) * 1.1 * u;
    var stoop = 0.10 + (state === 'interact' || state === 'talk' ? 0.10 + Math.sin(t * 2.4) * 0.03 : 0);
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(dir, 1);
    // pernas sob o manto
    for (var side = 0; side < 2; side++) {
      var sgn = side === 0 ? -1 : 1;
      var a = moving ? Math.sin(ph) * 0.42 * sgn : sgn * 0.07;
      var hip = [sgn * 6 * u, -58 * u];
      var knee = joint(hip[0], hip[1], 30 * u, a);
      var foot = joint(knee[0], knee[1], 29 * u, a - (moving ? Math.max(0, -Math.cos(ph) * sgn) * 0.5 : 0.04));
      limb(ctx, hip[0], hip[1], knee[0], knee[1], foot[0], foot[1], 13 * u, 10 * u,
        side === 0 ? '#4e3a28' : '#5d4630');
      ctx.fillStyle = '#3c2a1c';
      rr(ctx, foot[0] - 5 * u, foot[1] - 5 * u, 16 * u, 7 * u, 3 * u); ctx.fill();
    }
    ctx.rotate(stoop * 0.6);
    // manto longo com barra ondulando
    ctx.fillStyle = '#55613f';
    ctx.beginPath();
    ctx.moveTo(-17 * u, -4 * u);
    for (var hSeg = 0; hSeg <= 4; hSeg++) {
      ctx.lineTo((-17 + hSeg * 8.5) * u,
        (-4 + Math.sin(t * 2.8 + hSeg * 1.6 + (moving ? ph : 0)) * 2.2) * u);
    }
    ctx.quadraticCurveTo(19 * u, -58 * u, 13 * u, -96 * u);
    ctx.lineTo(-9 * u, -100 * u);
    ctx.quadraticCurveTo(-19 * u, -56 * u, -17 * u, -4 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.moveTo(-17 * u, -4 * u);
    ctx.quadraticCurveTo(-19 * u, -56 * u, -9 * u, -100 * u);
    ctx.lineTo(-2 * u, -100 * u);
    ctx.quadraticCurveTo(-9 * u, -54 * u, -7 * u, -4 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9b48a'; // faixa na cintura
    ctx.fillRect(-14 * u, -66 * u, 29 * u, 7 * u);
    // braço da frente segurando cajado/lanterna; o de trás balança
    var armSwing = moving ? Math.sin(ph) * 0.3 : Math.sin(t * 1.7) * 0.04;
    var shoB = [-8 * u, -92 * u];
    var elbB = joint(shoB[0], shoB[1], 26 * u, -armSwing - 0.12);
    var handB = joint(elbB[0], elbB[1], 24 * u, -armSwing + 0.22);
    limb(ctx, shoB[0], shoB[1], elbB[0], elbB[1], handB[0], handB[1], 11 * u, 8.5 * u, '#4c5738');
    ctx.fillStyle = '#d99a68';
    ellipse(ctx, handB[0], handB[1], 5 * u, 5 * u); ctx.fill();
    var shoF = [9 * u, -92 * u];
    var reach = state === 'interact' ? 0.95 : 0.42;
    var elbF = joint(shoF[0], shoF[1], 26 * u, reach * 0.6);
    var handF = joint(elbF[0], elbF[1], 24 * u, reach);
    limb(ctx, shoF[0], shoF[1], elbF[0], elbF[1], handF[0], handF[1], 11 * u, 8.5 * u, '#5d6a46');
    ctx.fillStyle = '#e8ac7c';
    ellipse(ctx, handF[0], handF[1], 5.2 * u, 5.2 * u); ctx.fill();
    e._hand = [x + dir * handF[0], y + bob + handF[1]];
    // cajado
    if (opts.cane !== false) {
      ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 4.6 * u; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(handF[0] + 2 * u, handF[1] - 26 * u);
      ctx.quadraticCurveTo(handF[0] + 9 * u, handF[1] - 30 * u, handF[0] + 8 * u, handF[1] - 19 * u);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(handF[0] + 2 * u, handF[1] - 26 * u);
      ctx.lineTo(handF[0] + (moving ? Math.sin(ph) * 9 : 5) * u, -bob / u * u + 1 * u);
      ctx.stroke();
    }
    // cabeça: calvície, cabelo grisalho nas laterais, bigode, sobrancelha grossa
    var hx = 6 * u, hy = -116 * u + (moving ? Math.sin(ph * 2) * 1.2 * u : Math.sin(t * 1.7 + 0.5) * 0.7 * u);
    ctx.fillStyle = '#e8ac7c';
    ellipse(ctx, hx, hy, 14 * u, 15.5 * u); ctx.fill();
    ctx.fillStyle = '#d8d2c4';
    ellipse(ctx, hx - 11 * u, hy - 4 * u, 6 * u, 10 * u, 0.25); ctx.fill();
    ctx.beginPath(); ctx.arc(hx - 2 * u, hy - 8 * u, 13.5 * u, Math.PI * 1.02, Math.PI * 1.72); ctx.fill();
    var blink = blinkAmount(t, e.seed + 1);
    ctx.fillStyle = '#2c1c12';
    ellipse(ctx, hx + 8 * u, hy - 1 * u, 2 * u, 2.7 * u * (1 - blink * 0.92)); ctx.fill();
    ctx.strokeStyle = '#c9c2b2'; ctx.lineWidth = 3 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx + 3.5 * u, hy - 6 * u); ctx.lineTo(hx + 12 * u, hy - 6.8 * u); ctx.stroke();
    // bigode que mexe ao falar
    var talk = opts.talking ? Math.abs(Math.sin(t * 12)) * 1.6 * u : 0;
    ctx.strokeStyle = '#e2dccc'; ctx.lineWidth = 4.2 * u;
    ctx.beginPath();
    ctx.moveTo(hx + 2 * u, hy + 7.5 * u);
    ctx.quadraticCurveTo(hx + 9 * u, hy + 10.5 * u + talk, hx + 14.5 * u, hy + 7 * u);
    ctx.stroke();
    ctx.fillStyle = 'rgba(190,120,90,0.35)';
    ellipse(ctx, hx + 11 * u, hy + 4 * u, 3.6 * u, 2.6 * u); ctx.fill();
    ctx.restore();
  }
  function drawGrandpa(ctx, x, y, dir, frame, opts) {
    opts = opts || {};
    dir = dir < 0 ? -1 : 1;
    var e = getEnt('tomas:' + (opts.id || 'npc'));
    var dt = entDt(e);
    var t = opts.t != null ? opts.t
      : (typeof frame === 'number' && frame % 1 !== 0 ? frame : nowS());
    var hgt = charHeight(opts, 152);
    var state = normState(opts, opts.moving ? 'walk' : 'idle');
    setState(e, state);
    e.hurtT += dt;
    trackGround(e, y, true);
    var moving = state === 'walk';
    if (moving) e.phase += dt * clamp(Math.abs(opts.vx || 120) / 118, 0.7, 1.6);
    var stepIndex = Math.floor(e.phase * 2);
    var footstep = moving && e._stepIndex !== stepIndex;
    e._stepIndex = stepIndex;
    var bob = moving ? -Math.abs(Math.sin(e.phase * TAU)) * hgt * 0.018
      : Math.sin(t * 1.7) * hgt * 0.007;
    var nod = (state === 'talk' || opts.talking) ? Math.sin(t * 3.4) * 0.016 : 0;
    groundShadow(ctx, e, x, y, hgt, opts);
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    var atlas = img(PATHS.grandpa);
    if (ready(atlas) && !opts.procedural) {
      var f;
      if (moving) f = [1, 0, 2, 0][Math.floor(e.phase * 4) % 4];
      else if (state === 'interact' || state === 'give') f = 3;
      else if (state === 'talk' || opts.talking) f = Math.sin(t * 2.2) > 0.55 ? 3 : 0;
      else f = 0;
      ctx.translate(x, y + bob);
      ctx.rotate(dir * ((moving ? 0.02 : 0.008) + nod));
      ctx.scale(dir < 0 ? 1 : -1, 1 + Math.sin(t * 1.7) * 0.006); // sprite olha p/ esquerda
      ctx.drawImage(atlas, f * 180, 0, 180, 180, -hgt / 2, -hgt, hgt, hgt);
    } else {
      grandpaProcedural(ctx, x, y, dir, hgt, t, state, e.phase, e, opts);
    }
    ctx.restore();
    if (opts.lantern) {
      spring(e, 'lampSwing', 'lampSwingV',
        moving ? Math.sin(e.phase * TAU) * 0.09 : Math.sin(t * 1.6) * 0.04, 40, 4.4, dt);
      drawLantern(ctx, x + dir * hgt * 0.30, y - hgt * 0.44 + bob, hgt / 132, t, {
        lit: opts.lit !== false, swing: e.lampSwing || 0, poolY: y + 5
      });
    }
    return { state: state, phase: e.phase, footstep: !!footstep };
  }

  /* Rosto 3/4 no padrão dos sprites (Elian/Tomás): olhos grandes com branco,
   * íris, brilho e cílios, sobrancelha, nariz, boca e bochecha. Desenhar com
   * ctx já escalado por dir (olho da frente maior, em +x). */
  function chibiFace(ctx, hx, hy, u, o) {
    o = o || {};
    var blink = o.blink || 0;
    var look = o.look || 0;
    // bochechas
    ctx.fillStyle = 'rgba(232,130,105,' + (o.cheek == null ? 0.42 : o.cheek) + ')';
    ellipse(ctx, hx + 13.5 * u, hy + 6.5 * u, 5 * u, 3.4 * u); ctx.fill();
    ellipse(ctx, hx - 12.5 * u, hy + 6 * u, 4.2 * u, 3 * u); ctx.fill();
    // olhos: frente (+x) e fundo (-x)
    [[8.5, 3.6, 5.2], [-7.5, 3.0, 4.4]].forEach(function (eye) {
      var ex = hx + eye[0] * u, ey = hy + 0.5 * u;
      ctx.fillStyle = '#fff8ee';
      ellipse(ctx, ex, ey, eye[1] * u, eye[2] * u * (1 - blink * 0.92)); ctx.fill();
      if (blink < 0.8) {
        ctx.fillStyle = o.iris || '#4a2f1c';
        ellipse(ctx, ex + look * 1.3 * u, ey + 0.6 * u,
          eye[1] * 0.58 * u, eye[2] * 0.66 * u * (1 - blink * 0.7)); ctx.fill();
        ctx.fillStyle = '#241610';
        ellipse(ctx, ex + look * 1.3 * u, ey + 0.8 * u,
          eye[1] * 0.30 * u, eye[2] * 0.36 * u * (1 - blink * 0.7)); ctx.fill();
        ctx.fillStyle = '#fff';
        ellipse(ctx, ex + look * 1.3 * u + 1.1 * u, ey - 1.6 * u, 1.15 * u, 1.15 * u); ctx.fill();
        ellipse(ctx, ex + look * 1.3 * u - 1.2 * u, ey + 2.2 * u, 0.6 * u, 0.6 * u); ctx.fill();
      }
      // pálpebra/cílio superior
      ctx.strokeStyle = o.lash || '#3a2618'; ctx.lineWidth = 1.9 * u; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(ex, ey - 0.4 * u, eye[1] * 1.08 * u,
        eye[2] * (1 - blink * 0.55) * u, 0, Math.PI * 1.08, Math.PI * 1.94);
      ctx.stroke();
      if (o.lashes) {
        ctx.lineWidth = 1.5 * u;
        ctx.beginPath();
        ctx.moveTo(ex + eye[1] * 0.95 * u, ey - eye[2] * 0.62 * u);
        ctx.lineTo(ex + (eye[1] + 2.2) * u, ey - (eye[2] + 1.4) * u);
        ctx.stroke();
      }
    });
    // sobrancelhas
    ctx.strokeStyle = o.brow || '#5a3d28'; ctx.lineWidth = 2.1 * u; ctx.lineCap = 'round';
    var raise = (o.browRaise || 0) * u;
    ctx.beginPath();
    ctx.moveTo(hx + 3.5 * u, hy - 7.6 * u + raise);
    ctx.quadraticCurveTo(hx + 8.5 * u, hy - 9.4 * u + raise, hx + 13 * u, hy - 7.8 * u + raise);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx - 12 * u, hy - 7.4 * u + raise);
    ctx.quadraticCurveTo(hx - 7.5 * u, hy - 8.8 * u + raise, hx - 3.5 * u, hy - 7.6 * u + raise);
    ctx.stroke();
    // narizinho
    ctx.strokeStyle = 'rgba(165,98,62,0.75)'; ctx.lineWidth = 1.7 * u;
    ctx.beginPath();
    ctx.moveTo(hx + 2.6 * u, hy + 3.4 * u);
    ctx.quadraticCurveTo(hx + 4.6 * u, hy + 6.4 * u, hx + 2.2 * u, hy + 7.6 * u);
    ctx.stroke();
    // boca: falando abre; senão sorriso (ou neutra)
    if (o.talking) {
      var open = 0.35 + Math.abs(Math.sin(o.t * 12.5)) * 0.65;
      ctx.fillStyle = '#7a3a34';
      ellipse(ctx, hx + 3.4 * u, hy + 11.6 * u, 3.4 * u, (1.6 + open * 3.4) * u); ctx.fill();
      ctx.fillStyle = '#c96a62';
      ellipse(ctx, hx + 3.4 * u, hy + (12.6 + open * 1.8) * u, 2.2 * u, 1.3 * u); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(hx + 1.2 * u, hy + (10.2 - open * 1.2) * u, 4.4 * u, 1.7 * u);
    } else {
      ctx.strokeStyle = o.lips || '#9a4a3a'; ctx.lineWidth = 2 * u;
      ctx.beginPath();
      if (o.smile === false) {
        ctx.moveTo(hx - 0.5 * u, hy + 12 * u);
        ctx.quadraticCurveTo(hx + 3.4 * u, hy + 13 * u, hx + 7.5 * u, hy + 11.6 * u);
      } else {
        ctx.arc(hx + 3.2 * u, hy + 8.6 * u, 5.2 * u, Math.PI * 0.14, Math.PI * 0.82);
      }
      ctx.stroke();
    }
  }
  // sombra de contato suave + luz quente de manhã num lado (integra à pintura)
  function warmRim(ctx, x, y, w, h, dir) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createLinearGradient(x - dir * w, y - h, x + dir * w, y);
    g.addColorStop(0, 'rgba(255,196,120,0)');
    g.addColorStop(1, 'rgba(255,196,120,0.16)');
    ctx.fillStyle = g;
    ellipse(ctx, x, y - h / 2, w, h / 2); ctx.fill();
    ctx.restore();
  }

  /* ---------- Dona Marta (v3: padrão Elian/Tomás) ----------
   * Antes: cabeça pequena (diâmetro ~19% da altura) e vestido chapado ao lado
   * de sprites chibi (cabeça ~45%). Agora: proporção chibi coerente, rosto
   * completo, cabelo com coque/mechas grisalhas, vestido com gradiente,
   * dobras e renda, avental com bolso, xale com franja animada, braços
   * articulados (cesta-pêndulo, aceno, gestos de fala), respiração, piscar,
   * inclinação de cabeça e sombra de contato. Estados: idle|walk|talk|wave|
   * frozen|interact; opts:{t, height, basket, talking, alpha, id}. */
  function drawMarta(ctx, x, y, dir, frame, opts) {
    opts = opts || {};
    dir = dir < 0 ? -1 : 1;
    var e = getEnt('marta:' + (opts.id || 'npc'));
    var dt = entDt(e);
    var t = opts.t != null ? opts.t
      : (typeof frame === 'number' && frame % 1 !== 0 ? frame : nowS());
    var hgt = charHeight(opts, 140);
    var u = hgt / 140;
    var state = normState(opts, opts.moving ? 'walk' : 'idle');
    if (opts.frozen) state = 'frozen';
    setState(e, state);
    trackGround(e, y, true);
    var frozen = state === 'frozen';
    var moving = state === 'walk' && !frozen;
    var talking = !frozen && (state === 'talk' || !!opts.talking);
    var tt = frozen ? 1.35 : t; // pose fixa no gancho (sem piscar/respirar)
    if (moving) e.phase += dt * clamp(Math.abs(opts.vx || 105) / 104, 0.65, 1.5);
    var stepIndex = Math.floor(e.phase * 2);
    var footstep = moving && e._stepIndex !== stepIndex;
    e._stepIndex = stepIndex;
    var ph = e.phase * TAU;
    var breathe = frozen ? 0 : Math.sin(tt * 1.9) * 0.006; // respiração sutil, corpo sólido
    var bob = moving ? -Math.abs(Math.sin(ph)) * 3.6 * u
      : frozen ? 0 : Math.sin(tt * 1.9) * 1.15 * u;
    var sway = moving ? Math.sin(ph) * 0.05 : frozen ? 0.012 : Math.sin(tt * 1.9) * 0.014;
    groundShadow(ctx, e, x, y, hgt, opts);
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    ctx.translate(x, y + bob);
    ctx.scale(dir, 1);
    ctx.rotate(sway);
    ctx.scale(1, 1 + breathe);
    // sapatinhos sob a barra (andando aparecem; parada, só as pontinhas)
    for (var side = 0; side < 2; side++) {
      var sgn = side === 0 ? -1 : 1;
      var fx = moving ? Math.sin(ph) * 14 * u * sgn : sgn * 9 * u + 3 * u;
      var fy = moving ? -Math.max(0, Math.cos(ph) * sgn) * 5.5 * u : 0;
      ctx.fillStyle = side === 0 ? '#3f281c' : '#54351f';
      rr(ctx, fx - 5 * u, fy - 6 * u, 16 * u, 7 * u, 3.4 * u); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,180,0.35)';
      rr(ctx, fx + 4 * u, fy - 5.4 * u, 6 * u, 2.2 * u, 1.1 * u); ctx.fill();
    }
    // vestido: gradiente, cintura, dobras e barra com renda ondulando
    var hemWave = frozen ? 0 : moving ? 3.6 : 1.5;
    var dress = ctx.createLinearGradient(0, -88 * u, 0, 0);
    dress.addColorStop(0, '#8a4457'); dress.addColorStop(0.55, '#7a3b4d');
    dress.addColorStop(1, '#5f2a3a');
    ctx.fillStyle = dress;
    ctx.beginPath();
    ctx.moveTo(-30 * u, -2 * u);
    for (var hs = 0; hs <= 8; hs++) {
      ctx.lineTo((-30 + hs * 7.5) * u,
        (-2 + Math.sin(tt * 3.4 + hs * 1.35 + (moving ? ph : 0)) * hemWave) * u);
    }
    ctx.quadraticCurveTo(27 * u, -46 * u, 16 * u, -70 * u);
    ctx.quadraticCurveTo(14 * u, -84 * u, 9 * u, -88 * u);
    ctx.lineTo(-10 * u, -88 * u);
    ctx.quadraticCurveTo(-16 * u, -78 * u, -18 * u, -64 * u);
    ctx.quadraticCurveTo(-26 * u, -38 * u, -30 * u, -2 * u);
    ctx.closePath(); ctx.fill();
    // sombra lateral + dobras do tecido
    ctx.fillStyle = 'rgba(40,14,24,0.20)';
    ctx.beginPath();
    ctx.moveTo(-30 * u, -2 * u);
    ctx.quadraticCurveTo(-26 * u, -38 * u, -18 * u, -64 * u);
    ctx.quadraticCurveTo(-15 * u, -80 * u, -10 * u, -88 * u);
    ctx.lineTo(-3 * u, -88 * u);
    ctx.quadraticCurveTo(-10 * u, -50 * u, -15 * u, -2 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(50,18,30,0.30)'; ctx.lineWidth = 1.8 * u; ctx.lineCap = 'round';
    [-14, 2, 16].forEach(function (foldX, fi) {
      ctx.beginPath();
      ctx.moveTo((foldX * 0.55) * u, -66 * u);
      ctx.quadraticCurveTo((foldX + Math.sin(tt * 2.6 + fi * 2) * 1.6) * u, -34 * u,
        (foldX * 1.35) * u, -5 * u);
      ctx.stroke();
    });
    ctx.strokeStyle = 'rgba(255,205,190,0.28)'; ctx.lineWidth = 2.4 * u;
    ctx.beginPath();
    ctx.moveTo(24 * u, -8 * u);
    ctx.quadraticCurveTo(25 * u, -42 * u, 16 * u, -70 * u);
    ctx.stroke();
    // renda da barra
    ctx.fillStyle = 'rgba(243,231,210,0.9)';
    for (var lace = 0; lace < 8; lace++) {
      var lx = (-26.5 + lace * 7.5) * u;
      var ly = (-3.4 + Math.sin(tt * 3.4 + (lace + 0.5) * 1.35 + (moving ? ph : 0)) * hemWave) * u;
      ellipse(ctx, lx, ly, 3.6 * u, 2.2 * u); ctx.fill();
    }
    // avental com cós, bolso, renda e sombra
    var apron = ctx.createLinearGradient(0, -72 * u, 0, -4 * u);
    apron.addColorStop(0, '#f6ecd6'); apron.addColorStop(1, '#e2d0ae');
    ctx.fillStyle = apron;
    ctx.beginPath();
    ctx.moveTo(-16 * u, -8 * u);
    ctx.quadraticCurveTo(-14 * u, -42 * u, -10 * u, -64 * u);
    ctx.lineTo(14 * u, -64 * u);
    ctx.quadraticCurveTo(18 * u, -40 * u, 19 * u, -8 * u);
    ctx.quadraticCurveTo(1 * u, -3.4 * u, -16 * u, -8 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(150,118,80,0.28)';
    ctx.beginPath();
    ctx.moveTo(-16 * u, -8 * u);
    ctx.quadraticCurveTo(-14 * u, -42 * u, -10 * u, -64 * u);
    ctx.lineTo(-4 * u, -64 * u);
    ctx.quadraticCurveTo(-7 * u, -38 * u, -8 * u, -7 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d9c49c'; // cós do avental
    rr(ctx, -12 * u, -68 * u, 28 * u, 6 * u, 3 * u); ctx.fill();
    ctx.strokeStyle = 'rgba(165,132,92,0.8)'; ctx.lineWidth = 1.7 * u;
    rr(ctx, 0, -38 * u, 14 * u, 15 * u, 2.5 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -32 * u); ctx.lineTo(14 * u, -32 * u); ctx.stroke();
    ctx.fillStyle = '#c94f5e'; // florzinha bordada no bolso
    for (var pet = 0; pet < 5; pet++) {
      var pa = pet / 5 * TAU;
      ellipse(ctx, 7 * u + Math.cos(pa) * 2.6 * u, -27.5 * u + Math.sin(pa) * 2.6 * u,
        2 * u, 2 * u);
      ctx.fill();
    }
    ctx.fillStyle = '#e8b83c';
    ellipse(ctx, 7 * u, -27.5 * u, 1.7 * u, 1.7 * u); ctx.fill();
    // braço de trás: acena / gesticula falando / balança andando
    var wave = !frozen && (state === 'wave' || state === 'interact');
    var shoB = [-13 * u, -82 * u];
    var elbB, handB;
    if (wave) {
      var wob = Math.sin(tt * 9.5) * 0.38;
      elbB = joint(shoB[0], shoB[1], 20 * u, -1.95 + wob * 0.3);
      handB = joint(elbB[0], elbB[1], 18 * u, -2.75 + wob);
    } else if (talking) {
      var gest = Math.sin(tt * 6.4) * 0.30;
      elbB = joint(shoB[0], shoB[1], 20 * u, -0.55 + gest * 0.4);
      handB = joint(elbB[0], elbB[1], 18 * u, -1.25 + gest);
    } else {
      var swingB = moving ? -Math.sin(ph) * 0.36 : frozen ? 0.10 : 0.14 + Math.sin(tt * 1.9) * 0.05;
      elbB = joint(shoB[0], shoB[1], 20 * u, swingB - 0.18);
      handB = joint(elbB[0], elbB[1], 18 * u, swingB + 0.22);
    }
    limb(ctx, shoB[0], shoB[1], elbB[0], elbB[1], handB[0], handB[1], 12.5 * u, 9 * u, '#6e3446');
    ctx.fillStyle = '#d99a68';
    ellipse(ctx, handB[0], handB[1], 5.4 * u, 5.8 * u); ctx.fill();
    // xale sobre os ombros com franja animada e nó
    var shawl = ctx.createLinearGradient(0, -96 * u, 0, -58 * u);
    shawl.addColorStop(0, '#bc6338'); shawl.addColorStop(1, '#96482a');
    ctx.fillStyle = shawl;
    ctx.beginPath();
    ctx.moveTo(-19 * u, -86 * u);
    ctx.quadraticCurveTo(0, -68 * u, 20 * u, -86 * u);
    ctx.quadraticCurveTo(16 * u, -95 * u, 6 * u, -96 * u);
    ctx.lineTo(-8 * u, -96 * u);
    ctx.quadraticCurveTo(-17 * u, -94 * u, -19 * u, -86 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,180,0.45)'; ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(-17 * u, -87 * u);
    ctx.quadraticCurveTo(0, -71 * u, 18 * u, -87 * u);
    ctx.stroke();
    // ponta do xale pendurada com franja
    var flap = frozen ? 0 : Math.sin(tt * 3.1 + (moving ? ph : 0)) * 2.2 * u;
    ctx.fillStyle = '#a8542f';
    ctx.beginPath();
    ctx.moveTo(8 * u, -82 * u);
    ctx.quadraticCurveTo(17 * u, -68 * u, 15 * u + flap, -52 * u);
    ctx.lineTo(5 * u + flap, -54 * u);
    ctx.quadraticCurveTo(3 * u, -68 * u, 1 * u, -80 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7e3c20'; ctx.lineWidth = 1.6 * u;
    for (var fr2 = 0; fr2 < 4; fr2++) {
      var fx2 = (6.5 + fr2 * 2.8) * u + flap;
      ctx.beginPath(); ctx.moveTo(fx2, -53 * u);
      ctx.lineTo(fx2 + Math.sin(tt * 4 + fr2) * 1.2 * u, -47.5 * u);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a4026'; // nó
    ellipse(ctx, 4 * u, -80 * u, 4.6 * u, 4 * u); ctx.fill();
    // braço da frente segurando a cesta (pêndulo)
    var shoF = [13 * u, -82 * u];
    var elbF = joint(shoF[0], shoF[1], 20 * u, 0.52);
    var handF = joint(elbF[0], elbF[1], 18 * u, 0.92 + (talking ? Math.sin(tt * 6.4 + 1) * 0.06 : 0));
    limb(ctx, shoF[0], shoF[1], elbF[0], elbF[1], handF[0], handF[1], 12.5 * u, 9 * u, '#7f3e50');
    ctx.fillStyle = '#e8ac7c';
    ellipse(ctx, handF[0], handF[1], 5.6 * u, 6 * u); ctx.fill();
    ctx.strokeStyle = 'rgba(150,95,60,0.7)'; ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    ctx.moveTo(handF[0] - 3 * u, handF[1] + 2.6 * u);
    ctx.lineTo(handF[0] + 3.4 * u, handF[1] + 2.2 * u);
    ctx.stroke();
    if (opts.basket !== false) {
      var basketSwing = frozen ? 0.03
        : Math.sin(tt * 2.2 + (moving ? ph : 0)) * (moving ? 0.17 : 0.055);
      ctx.save();
      ctx.translate(handF[0], handF[1] + 2 * u);
      ctx.rotate(basketSwing);
      ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 3 * u; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 7 * u, 15 * u, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke();
      var weave = ctx.createLinearGradient(0, 6 * u, 0, 30 * u);
      weave.addColorStop(0, '#b07f42'); weave.addColorStop(1, '#7e5626');
      ctx.fillStyle = weave;
      ctx.beginPath();
      ctx.moveTo(-18 * u, 7 * u); ctx.lineTo(18 * u, 7 * u);
      ctx.lineTo(13.5 * u, 29 * u); ctx.lineTo(-13.5 * u, 29 * u);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(90,58,28,0.65)'; ctx.lineWidth = 1.8 * u;
      for (var wv = 0; wv < 4; wv++) {
        ctx.beginPath();
        ctx.moveTo((-17 + wv * 1.1) * u, (12.5 + wv * 5) * u);
        ctx.lineTo((17 - wv * 1.1) * u, (12.5 + wv * 5) * u);
        ctx.stroke();
      }
      for (var vs = -2; vs <= 2; vs++) {
        ctx.beginPath();
        ctx.moveTo(vs * 7 * u, 7.5 * u); ctx.lineTo(vs * 5.4 * u, 28.5 * u);
        ctx.stroke();
      }
      ctx.fillStyle = '#8a6238';
      rr(ctx, -19 * u, 4.4 * u, 38 * u, 5.4 * u, 2.6 * u); ctx.fill();
      // broas douradas com vaporzinho (some no congelado)
      ctx.fillStyle = '#e8b264';
      ellipse(ctx, -8 * u, 4.6 * u, 8.6 * u, 5.4 * u); ctx.fill();
      ellipse(ctx, 8 * u, 4.6 * u, 8.6 * u, 5.4 * u); ctx.fill();
      ctx.fillStyle = '#d99a48';
      ellipse(ctx, 0, 1.8 * u, 8 * u, 5.2 * u); ctx.fill();
      ctx.strokeStyle = 'rgba(150,95,40,0.8)'; ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.moveTo(-4.5 * u, -0.6 * u);
      ctx.quadraticCurveTo(0, 2.4 * u, 4.5 * u, -0.6 * u); ctx.stroke();
      if (!frozen) {
        ctx.strokeStyle = 'rgba(255,250,240,0.55)'; ctx.lineWidth = 1.7 * u;
        for (var st2 = 0; st2 < 2; st2++) {
          var sx3 = (st2 ? 6 : -6) * u;
          ctx.beginPath(); ctx.moveTo(sx3, -4 * u);
          ctx.bezierCurveTo(sx3 + 3.4 * u, -10 * u, sx3 - 3.4 * u, -15 * u,
            sx3 + Math.sin(tt * 2.6 + st2 * 2) * 2.6 * u, -20 * u);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    // cabeça chibi: coque com mechas grisalhas, brincos, rosto completo
    var headTilt = frozen ? 0.03
      : talking ? Math.sin(tt * 3.6) * 0.045
        : Math.sin(tt * 1.35 + 0.6) * 0.035;
    var hx = 2 * u, hy = -110 * u + (moving ? Math.sin(ph * 2) * 1.2 * u : 0);
    ctx.save();
    ctx.translate(hx, hy); ctx.rotate(headTilt); ctx.translate(-hx, -hy);
    // pescoço + orelha com brinco
    ctx.fillStyle = '#d99a68';
    rr(ctx, hx - 6 * u, hy + 16 * u, 12 * u, 12 * u, 4 * u); ctx.fill();
    var skin = ctx.createRadialGradient(hx + 7 * u, hy - 8 * u, 6 * u, hx, hy, 30 * u);
    skin.addColorStop(0, '#f4c08c'); skin.addColorStop(1, '#e0a06c');
    ctx.fillStyle = skin;
    ellipse(ctx, hx, hy, 22.5 * u, 23.5 * u); ctx.fill();
    ctx.fillStyle = '#e8ac7c';
    ellipse(ctx, hx - 20 * u, hy + 3 * u, 4.6 * u, 6 * u); ctx.fill();
    ctx.fillStyle = '#d9a441';
    ellipse(ctx, hx - 20 * u, hy + 11.5 * u, 2.6 * u, 3.6 * u); ctx.fill();
    ctx.fillStyle = '#fff0c0';
    ellipse(ctx, hx - 20.8 * u, hy + 10.2 * u, 0.9 * u, 1.2 * u); ctx.fill();
    // cabelo: touca ondulada + coque torcido + mechas grisalhas
    var hair = ctx.createLinearGradient(0, hy - 30 * u, 0, hy + 6 * u);
    hair.addColorStop(0, '#6e5644'); hair.addColorStop(1, '#4c382a');
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(hx - 1 * u, hy - 5 * u, 23.5 * u, Math.PI * 0.86, Math.PI * 2.10);
    ctx.quadraticCurveTo(hx + 14 * u, hy - 13 * u, hx + 6 * u, hy - 11 * u);
    ctx.quadraticCurveTo(hx - 2 * u, hy - 16 * u, hx - 10 * u, hy - 11.5 * u);
    ctx.quadraticCurveTo(hx - 18 * u, hy - 14 * u, hx - 21.5 * u, hy - 4 * u);
    ctx.closePath(); ctx.fill();
    ellipse(ctx, hx - 17 * u, hy - 24 * u, 11 * u, 10 * u); ctx.fill(); // coque
    ctx.strokeStyle = 'rgba(40,26,18,0.55)'; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.arc(hx - 17 * u, hy - 24 * u, 7.4 * u, Math.PI * 0.2, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(hx - 17 * u, hy - 24 * u, 4 * u, Math.PI * 1.1, Math.PI * 2.4); ctx.stroke();
    ctx.strokeStyle = 'rgba(216,210,196,0.85)'; ctx.lineWidth = 2.6 * u; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx - 19 * u, hy - 27 * u);
    ctx.quadraticCurveTo(hx - 12 * u, hy - 31 * u, hx - 6 * u, hy - 27.5 * u);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx + 2 * u, hy - 26.5 * u);
    ctx.quadraticCurveTo(hx + 10 * u, hy - 27 * u, hx + 15 * u, hy - 21 * u);
    ctx.stroke();
    ctx.fillStyle = '#c94f5e'; // grampo florido no coque
    for (var gp = 0; gp < 5; gp++) {
      var ga = gp / 5 * TAU;
      ellipse(ctx, hx - 24 * u + Math.cos(ga) * 2.8 * u,
        hy - 29 * u + Math.sin(ga) * 2.8 * u, 2.1 * u, 2.1 * u);
      ctx.fill();
    }
    ctx.fillStyle = '#e8b83c';
    ellipse(ctx, hx - 24 * u, hy - 29 * u, 1.8 * u, 1.8 * u); ctx.fill();
    chibiFace(ctx, hx, hy, u, {
      blink: frozen ? 0 : blinkAmount(tt, e.seed + 2),
      talking: talking, t: tt, lashes: true,
      brow: '#4a3828', iris: '#4a2f1c', cheek: 0.5,
      look: talking ? 0.7 : Math.sin(tt * 0.5) * 0.35
    });
    ctx.restore();
    ctx.restore();
    return { state: state, phase: e.phase, footstep: !!footstep };
  }

  /* ---------- moradores do largo (v3) ----------
   * Antes eram silhuetas chapadas sem rosto desenhadas em story1.js. Agora
   * articulados no padrão Elian/Tomás/Marta, com variantes:
   *  'homem'  — chapéu de palha, barba, colete, cesta de verduras, mão na cintura
   *  'mulher' — lenço na cabeça com ponta ao vento, vestido, avental, bilha
   * opts:{variant, color (roupa), t, height, state:idle|walk|frozen|talk,
   *       phase (defasagem do idle), id, alpha, talking}
   * (x,y) = centro dos pés; dir 1/-1. */
  function drawVillager(ctx, x, y, dir, t, opts) {
    opts = opts || {};
    dir = dir < 0 ? -1 : 1;
    var variant = opts.variant === 'mulher' || opts.variant === 1 ? 'mulher' : 'homem';
    var e = getEnt('villager:' + (opts.id || variant));
    var dt = entDt(e);
    t = t == null ? (opts.t == null ? nowS() : opts.t) : t;
    var hgt = charHeight(opts, variant === 'mulher' ? 134 : 142);
    var u = hgt / 140;
    var state = normState(opts, 'idle');
    if (opts.frozen) state = 'frozen';
    setState(e, state);
    trackGround(e, y, true);
    var frozen = state === 'frozen';
    var moving = state === 'walk' && !frozen;
    var talking = !frozen && (state === 'talk' || !!opts.talking);
    var phase = opts.phase || 0;
    var tt = frozen ? 1.1 + phase : t + phase;
    if (moving) e.phase += dt * clamp(Math.abs(opts.vx || 100) / 102, 0.6, 1.5);
    var ph = e.phase * TAU + phase;
    var bob = moving ? -Math.abs(Math.sin(ph)) * 3.4 * u
      : frozen ? 0 : Math.sin(tt * 1.8) * 1.1 * u;
    var sway = moving ? Math.sin(ph) * 0.045 : frozen ? 0.01 : Math.sin(tt * 1.8) * 0.013;
    var cloth = opts.color || (variant === 'mulher' ? '#8a5e6e' : '#5e7a8a');
    groundShadow(ctx, e, x, y, hgt, opts);
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    ctx.translate(x, y + bob);
    ctx.scale(dir, 1);
    ctx.rotate(sway);
    if (variant === 'homem') {
      // pernas articuladas + botas
      for (var side = 0; side < 2; side++) {
        var sgn = side === 0 ? -1 : 1;
        var a = moving ? Math.sin(ph) * 0.5 * sgn : sgn * 0.10;
        var hip = [sgn * 7 * u, -52 * u];
        var knee = joint(hip[0], hip[1], 27 * u, a);
        var foot = joint(knee[0], knee[1], 26 * u,
          a - (moving ? Math.max(0, -Math.cos(ph) * sgn) * 0.55 : 0.05));
        limb(ctx, hip[0], hip[1], knee[0], knee[1], foot[0], foot[1],
          13 * u, 10 * u, side === 0 ? '#5a4630' : '#6b543a');
        ctx.fillStyle = side === 0 ? '#3c2a1c' : '#4c3624';
        rr(ctx, foot[0] - 5 * u, foot[1] - 6 * u, 17 * u, 7.5 * u, 3.4 * u); ctx.fill();
      }
      // camisa + colete aberto com sombra/dobras + cinto
      var shirt = ctx.createLinearGradient(0, -92 * u, 0, -48 * u);
      shirt.addColorStop(0, '#f0e2c6'); shirt.addColorStop(1, '#dcc7a2');
      ctx.fillStyle = shirt;
      ctx.beginPath();
      ctx.moveTo(-15 * u, -50 * u);
      ctx.quadraticCurveTo(-17 * u, -80 * u, -11 * u, -90 * u);
      ctx.lineTo(12 * u, -90 * u);
      ctx.quadraticCurveTo(17 * u, -78 * u, 15 * u, -50 * u);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = cloth;
      ctx.beginPath();
      ctx.moveTo(-16 * u, -48 * u);
      ctx.quadraticCurveTo(-18 * u, -80 * u, -11 * u, -91 * u);
      ctx.lineTo(-3 * u, -91 * u); ctx.lineTo(-5 * u, -48 * u);
      ctx.closePath(); ctx.fill();
      var vest2 = ctx.createLinearGradient(0, -92 * u, 0, -46 * u);
      vest2.addColorStop(0, cloth); vest2.addColorStop(1, cloth);
      ctx.fillStyle = vest2;
      ctx.beginPath();
      ctx.moveTo(16 * u, -48 * u);
      ctx.quadraticCurveTo(18 * u, -80 * u, 12 * u, -91 * u);
      ctx.lineTo(4 * u, -91 * u); ctx.lineTo(6 * u, -48 * u);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.beginPath();
      ctx.moveTo(15.5 * u, -52 * u);
      ctx.quadraticCurveTo(17 * u, -78 * u, 12.5 * u, -89 * u);
      ctx.lineTo(10 * u, -89 * u);
      ctx.quadraticCurveTo(14 * u, -76 * u, 12.5 * u, -52 * u);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5d4028';
      rr(ctx, -15 * u, -55 * u, 30 * u, 6.5 * u, 2.5 * u); ctx.fill();
      ctx.fillStyle = '#d9a441';
      rr(ctx, 0, -54.4 * u, 6.5 * u, 5.2 * u, 1.4 * u); ctx.fill();
      // braço de trás: mão na cintura (cotovelo p/ fora), respira junto
      var shoB = [-13 * u, -84 * u];
      var elbB = joint(shoB[0], shoB[1], 20 * u, -0.78 + (frozen ? 0 : Math.sin(tt * 1.8) * 0.03));
      var handB = joint(elbB[0], elbB[1], 18 * u, 0.95);
      limb(ctx, shoB[0], shoB[1], elbB[0], elbB[1], handB[0], handB[1], 12 * u, 9 * u, cloth);
      ctx.fillStyle = '#d99a68';
      ellipse(ctx, handB[0], handB[1], 5.4 * u, 5.6 * u); ctx.fill();
      // braço da frente segurando cesta de verduras
      var shoF = [13 * u, -84 * u];
      var elbF = joint(shoF[0], shoF[1], 20 * u, 0.42);
      var handF = joint(elbF[0], elbF[1], 18 * u, 0.72);
      limb(ctx, shoF[0], shoF[1], elbF[0], elbF[1], handF[0], handF[1], 12 * u, 9 * u, '#e8d8b8');
      ctx.fillStyle = '#e8ac7c';
      ellipse(ctx, handF[0], handF[1], 5.6 * u, 5.8 * u); ctx.fill();
      var bSwing = frozen ? 0.02 : Math.sin(tt * 2.0) * 0.05;
      ctx.save();
      ctx.translate(handF[0], handF[1] + 2 * u); ctx.rotate(bSwing);
      ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 2.8 * u; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 6 * u, 13 * u, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke();
      var wv2 = ctx.createLinearGradient(0, 5 * u, 0, 26 * u);
      wv2.addColorStop(0, '#a87c40'); wv2.addColorStop(1, '#7a5426');
      ctx.fillStyle = wv2;
      ctx.beginPath();
      ctx.moveTo(-16 * u, 6 * u); ctx.lineTo(16 * u, 6 * u);
      ctx.lineTo(12 * u, 26 * u); ctx.lineTo(-12 * u, 26 * u);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(90,58,28,0.6)'; ctx.lineWidth = 1.7 * u;
      for (var w2 = 0; w2 < 3; w2++) {
        ctx.beginPath();
        ctx.moveTo((-15 + w2) * u, (11 + w2 * 5) * u);
        ctx.lineTo((15 - w2) * u, (11 + w2 * 5) * u);
        ctx.stroke();
      }
      // verduras: folhas + cenouras
      ctx.fillStyle = '#6f9a4e';
      ellipse(ctx, -7 * u, 3.4 * u, 7.5 * u, 4.6 * u, -0.3); ctx.fill();
      ellipse(ctx, 6 * u, 3 * u, 8 * u, 4.8 * u, 0.25); ctx.fill();
      ctx.fillStyle = '#8fbc62';
      ellipse(ctx, 0, 0.8 * u, 7 * u, 4.2 * u); ctx.fill();
      ctx.fillStyle = '#e07f35';
      ctx.save(); ctx.translate(9 * u, 1 * u); ctx.rotate(0.7);
      ctx.beginPath();
      ctx.moveTo(-2.4 * u, 0); ctx.lineTo(2.4 * u, 0); ctx.lineTo(0, -11 * u);
      ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.strokeStyle = '#5d8a42'; ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.moveTo(12.5 * u, -6 * u); ctx.lineTo(15.5 * u, -11 * u); ctx.stroke();
      ctx.restore();
      // cabeça: barba, chapéu de palha, rosto completo
      var hx = 2 * u, hy = -108 * u + (moving ? Math.sin(ph * 2) * 1.2 * u : 0);
      var look = frozen ? 0 : Math.sin(tt * 0.45) * 0.55;
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(frozen ? 0.02 : Math.sin(tt * 1.25) * 0.03 + look * 0.05);
      ctx.translate(-hx, -hy);
      ctx.fillStyle = '#d99a68';
      rr(ctx, hx - 6 * u, hy + 15 * u, 12 * u, 12 * u, 4 * u); ctx.fill();
      var skin2 = ctx.createRadialGradient(hx + 7 * u, hy - 8 * u, 6 * u, hx, hy, 30 * u);
      skin2.addColorStop(0, '#f0ba84'); skin2.addColorStop(1, '#d99a68');
      ctx.fillStyle = skin2;
      ellipse(ctx, hx, hy, 22 * u, 23 * u); ctx.fill();
      ctx.fillStyle = '#e0a06c';
      ellipse(ctx, hx - 19.5 * u, hy + 3 * u, 4.4 * u, 5.8 * u); ctx.fill();
      // barba grisalha ondulada (mexe de leve ao falar/respirar)
      var beardSway = frozen ? 0 : Math.sin(tt * 2.3) * 1.1 * u;
      var beard = ctx.createLinearGradient(0, hy + 4 * u, 0, hy + 30 * u);
      beard.addColorStop(0, '#8a7a68'); beard.addColorStop(1, '#6b5c4c');
      ctx.fillStyle = beard;
      ctx.beginPath();
      ctx.moveTo(hx - 19 * u, hy - 2 * u);
      ctx.quadraticCurveTo(hx - 20 * u, hy + 16 * u, hx - 10 * u + beardSway, hy + 27 * u);
      ctx.quadraticCurveTo(hx - 3 * u + beardSway, hy + 21 * u, hx + 3 * u + beardSway, hy + 28 * u);
      ctx.quadraticCurveTo(hx + 10 * u + beardSway, hy + 22 * u, hx + 16 * u, hy + 26 * u);
      ctx.quadraticCurveTo(hx + 21 * u, hy + 14 * u, hx + 19 * u, hy - 3 * u);
      ctx.quadraticCurveTo(hx + 10 * u, hy + 6 * u, hx + 2 * u, hy + 6.5 * u);
      ctx.quadraticCurveTo(hx - 10 * u, hy + 7 * u, hx - 19 * u, hy - 2 * u);
      ctx.closePath(); ctx.fill();
      chibiFace(ctx, hx, hy - 2 * u, u, {
        blink: frozen ? 0 : blinkAmount(tt, e.seed + 4),
        talking: talking, t: tt, brow: '#6b5c4c', iris: '#3f3226',
        cheek: 0.30, look: look, smile: false
      });
      // bigode sobre a boca
      ctx.strokeStyle = '#7d6c5a'; ctx.lineWidth = 4.4 * u; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx - 6 * u, hy + 9.4 * u);
      ctx.quadraticCurveTo(hx + 3 * u, hy + 13.4 * u, hx + 12 * u, hy + 9 * u);
      ctx.stroke();
      // chapéu de palha com faixa
      ctx.fillStyle = '#e3c184';
      ellipse(ctx, hx + 1 * u, hy - 17 * u, 30 * u, 7.5 * u, -0.06); ctx.fill();
      ctx.fillStyle = 'rgba(160,120,70,0.45)';
      ellipse(ctx, hx + 1 * u, hy - 15.4 * u, 30 * u, 6.4 * u, -0.06); ctx.fill();
      var hat = ctx.createLinearGradient(0, hy - 36 * u, 0, hy - 16 * u);
      hat.addColorStop(0, '#efcf96'); hat.addColorStop(1, '#d9b374');
      ctx.fillStyle = hat;
      ctx.beginPath();
      ctx.moveTo(hx - 17 * u, hy - 17 * u);
      ctx.quadraticCurveTo(hx - 15 * u, hy - 34 * u, hx + 1 * u, hy - 35 * u);
      ctx.quadraticCurveTo(hx + 17 * u, hy - 34 * u, hx + 18 * u, hy - 17 * u);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = cloth;
      ctx.beginPath();
      ctx.moveTo(hx - 17.4 * u, hy - 21.5 * u);
      ctx.quadraticCurveTo(hx + 1 * u, hy - 18.6 * u, hx + 18.4 * u, hy - 21.5 * u);
      ctx.lineTo(hx + 18 * u, hy - 16.8 * u);
      ctx.quadraticCurveTo(hx + 1 * u, hy - 14.2 * u, hx - 17 * u, hy - 16.8 * u);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(170,132,80,0.6)'; ctx.lineWidth = 1.5 * u;
      ctx.beginPath(); ctx.ellipse(hx + 1 * u, hy - 17 * u, 25 * u, 5.8 * u, -0.06,
        Math.PI * 0.08, Math.PI * 0.92); ctx.stroke();
      ctx.restore();
    } else {
      /* mulher: vestido + avental + lenço + bilha */
      for (var side2 = 0; side2 < 2; side2++) {
        var sgn2 = side2 === 0 ? -1 : 1;
        var fx3 = moving ? Math.sin(ph) * 13 * u * sgn2 : sgn2 * 8.5 * u + 3 * u;
        var fy3 = moving ? -Math.max(0, Math.cos(ph) * sgn2) * 5 * u : 0;
        ctx.fillStyle = side2 === 0 ? '#3f281c' : '#54351f';
        rr(ctx, fx3 - 5 * u, fy3 - 6 * u, 15.5 * u, 7 * u, 3.4 * u); ctx.fill();
      }
      var hemW = frozen ? 0 : moving ? 3.4 : 1.5;
      var dress2 = ctx.createLinearGradient(0, -86 * u, 0, 0);
      dress2.addColorStop(0, cloth); dress2.addColorStop(1, cloth);
      ctx.fillStyle = dress2;
      ctx.beginPath();
      ctx.moveTo(-28 * u, -2 * u);
      for (var hs2 = 0; hs2 <= 8; hs2++) {
        ctx.lineTo((-28 + hs2 * 7) * u,
          (-2 + Math.sin(tt * 3.2 + hs2 * 1.4 + phase + (moving ? ph : 0)) * hemW) * u);
      }
      ctx.quadraticCurveTo(25 * u, -44 * u, 15 * u, -68 * u);
      ctx.quadraticCurveTo(13 * u, -82 * u, 8 * u, -86 * u);
      ctx.lineTo(-10 * u, -86 * u);
      ctx.quadraticCurveTo(-15 * u, -76 * u, -17 * u, -62 * u);
      ctx.quadraticCurveTo(-24 * u, -36 * u, -28 * u, -2 * u);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(35,16,28,0.20)';
      ctx.beginPath();
      ctx.moveTo(-28 * u, -2 * u);
      ctx.quadraticCurveTo(-24 * u, -36 * u, -17 * u, -62 * u);
      ctx.quadraticCurveTo(-14 * u, -78 * u, -10 * u, -86 * u);
      ctx.lineTo(-3 * u, -86 * u);
      ctx.quadraticCurveTo(-10 * u, -48 * u, -14 * u, -2 * u);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(45,20,36,0.30)'; ctx.lineWidth = 1.8 * u; ctx.lineCap = 'round';
      [-12, 3, 15].forEach(function (foldX2, fi2) {
        ctx.beginPath();
        ctx.moveTo((foldX2 * 0.55) * u, -64 * u);
        ctx.quadraticCurveTo((foldX2 + Math.sin(tt * 2.5 + fi2 * 2.2) * 1.5) * u, -33 * u,
          (foldX2 * 1.3) * u, -5 * u);
        ctx.stroke();
      });
      // avental claro
      var apron2 = ctx.createLinearGradient(0, -68 * u, 0, -6 * u);
      apron2.addColorStop(0, '#f4e9d2'); apron2.addColorStop(1, '#ddc9a6');
      ctx.fillStyle = apron2;
      ctx.beginPath();
      ctx.moveTo(-14 * u, -9 * u);
      ctx.quadraticCurveTo(-12 * u, -40 * u, -9 * u, -60 * u);
      ctx.lineTo(13 * u, -60 * u);
      ctx.quadraticCurveTo(16 * u, -38 * u, 17 * u, -9 * u);
      ctx.quadraticCurveTo(1 * u, -4.6 * u, -14 * u, -9 * u);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d3ba92';
      rr(ctx, -11 * u, -64 * u, 26 * u, 5.6 * u, 2.8 * u); ctx.fill();
      // braço de trás gesticula de leve / segura a barra do avental
      var shoB2 = [-12 * u, -80 * u];
      var gest2 = talking ? Math.sin(tt * 6.0) * 0.3 : 0;
      var elbB2 = joint(shoB2[0], shoB2[1], 19 * u, -0.30 + gest2 * 0.4);
      var handB2 = joint(elbB2[0], elbB2[1], 17 * u, talking ? -1.15 + gest2 : 0.28);
      limb(ctx, shoB2[0], shoB2[1], elbB2[0], elbB2[1], handB2[0], handB2[1],
        11.5 * u, 8.5 * u, cloth);
      ctx.fillStyle = '#c98d5e';
      ellipse(ctx, handB2[0], handB2[1], 5.2 * u, 5.6 * u); ctx.fill();
      // xale curto nos ombros
      ctx.fillStyle = '#e8dcc8';
      ctx.beginPath();
      ctx.moveTo(-17 * u, -84 * u);
      ctx.quadraticCurveTo(0, -68 * u, 18 * u, -84 * u);
      ctx.quadraticCurveTo(14 * u, -92 * u, 5 * u, -93 * u);
      ctx.lineTo(-7 * u, -93 * u);
      ctx.quadraticCurveTo(-15 * u, -91 * u, -17 * u, -84 * u);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(170,140,105,0.7)'; ctx.lineWidth = 1.7 * u;
      ctx.beginPath();
      ctx.moveTo(-15 * u, -85 * u);
      ctx.quadraticCurveTo(0, -71 * u, 16 * u, -85 * u);
      ctx.stroke();
      // braço da frente com bilha de barro
      var shoF2 = [12 * u, -80 * u];
      var elbF2 = joint(shoF2[0], shoF2[1], 19 * u, 0.55);
      var handF2 = joint(elbF2[0], elbF2[1], 17 * u, 0.85);
      limb(ctx, shoF2[0], shoF2[1], elbF2[0], elbF2[1], handF2[0], handF2[1],
        11.5 * u, 8.5 * u, cloth);
      var jugSwing = frozen ? 0.02 : Math.sin(tt * 2.1 + 1) * 0.045;
      ctx.save();
      ctx.translate(handF2[0], handF2[1]); ctx.rotate(jugSwing);
      var clay = ctx.createLinearGradient(-12 * u, 0, 12 * u, 0);
      clay.addColorStop(0, '#8a5638'); clay.addColorStop(0.45, '#b57a4e');
      clay.addColorStop(1, '#7c4a2e');
      ctx.fillStyle = clay;
      ctx.beginPath();
      ctx.moveTo(-4.5 * u, -2 * u);
      ctx.quadraticCurveTo(-13 * u, 6 * u, -12 * u, 16 * u);
      ctx.quadraticCurveTo(-11 * u, 27 * u, 0, 28 * u);
      ctx.quadraticCurveTo(11 * u, 27 * u, 12 * u, 16 * u);
      ctx.quadraticCurveTo(13 * u, 6 * u, 4.5 * u, -2 * u);
      ctx.closePath(); ctx.fill();
      rr(ctx, -5.5 * u, -8 * u, 11 * u, 8 * u, 2.6 * u); ctx.fill();
      ctx.fillStyle = '#5d3a22';
      ellipse(ctx, 0, -8 * u, 5.5 * u, 2.2 * u); ctx.fill();
      ctx.strokeStyle = 'rgba(255,230,200,0.5)'; ctx.lineWidth = 2.2 * u; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8.5 * u, 8 * u);
      ctx.quadraticCurveTo(-10 * u, 17 * u, -6.5 * u, 24 * u);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(90,52,30,0.65)'; ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.moveTo(-11.5 * u, 14 * u);
      ctx.quadraticCurveTo(0, 17.5 * u, 11.5 * u, 14 * u); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#d99a68';
      ellipse(ctx, handF2[0], handF2[1], 5.4 * u, 5.8 * u); ctx.fill();
      // cabeça: lenço com nó e ponta ao vento, trança, rosto completo
      var hx2 = 2 * u, hy2 = -106 * u + (moving ? Math.sin(ph * 2) * 1.2 * u : 0);
      ctx.save();
      ctx.translate(hx2, hy2);
      ctx.rotate(frozen ? 0.02 : Math.sin(tt * 1.4 + 1.2) * 0.034);
      ctx.translate(-hx2, -hy2);
      ctx.fillStyle = '#c98d5e';
      rr(ctx, hx2 - 6 * u, hy2 + 15 * u, 12 * u, 12 * u, 4 * u); ctx.fill();
      var skin3 = ctx.createRadialGradient(hx2 + 7 * u, hy2 - 8 * u, 6 * u, hx2, hy2, 30 * u);
      skin3.addColorStop(0, '#eab07e'); skin3.addColorStop(1, '#c98d5e');
      ctx.fillStyle = skin3;
      ellipse(ctx, hx2, hy2, 22 * u, 23 * u); ctx.fill();
      ctx.fillStyle = '#d99a68';
      ellipse(ctx, hx2 - 19.5 * u, hy2 + 3 * u, 4.4 * u, 5.8 * u); ctx.fill();
      ctx.fillStyle = '#d9a441';
      ellipse(ctx, hx2 - 19.5 * u, hy2 + 11 * u, 2.3 * u, 3.2 * u); ctx.fill();
      // trança sobre o ombro de trás
      ctx.fillStyle = '#3f2a1e';
      for (var br = 0; br < 4; br++) {
        ellipse(ctx, hx2 - (17 - br * 1.6) * u, hy2 + (10 + br * 8.5) * u,
          (5.6 - br * 0.7) * u, 5.2 * u, 0.5);
        ctx.fill();
      }
      ctx.fillStyle = '#c94f5e';
      ellipse(ctx, hx2 - 11.5 * u, hy2 + 42 * u, 3 * u, 2.6 * u); ctx.fill();
      // lenço: touca com estampa de bolinhas, nó e ponta flutter
      var scarfC = ctx.createLinearGradient(0, hy2 - 30 * u, 0, hy2 + 4 * u);
      scarfC.addColorStop(0, '#a86a80'); scarfC.addColorStop(1, '#7e4a5e');
      ctx.fillStyle = scarfC;
      ctx.beginPath();
      ctx.arc(hx2 - 1 * u, hy2 - 5 * u, 23.5 * u, Math.PI * 0.84, Math.PI * 2.12);
      ctx.quadraticCurveTo(hx2 + 15 * u, hy2 - 12 * u, hx2 + 7 * u, hy2 - 10.5 * u);
      ctx.quadraticCurveTo(hx2 - 2 * u, hy2 - 15.5 * u, hx2 - 11 * u, hy2 - 11 * u);
      ctx.quadraticCurveTo(hx2 - 19 * u, hy2 - 13 * u, hx2 - 22 * u, hy2 - 3 * u);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(246,232,214,0.75)';
      [[-13, -21], [0, -26], [12, -20], [-6, -17], [7, -15]].forEach(function (dot) {
        ellipse(ctx, hx2 + dot[0] * u, hy2 + dot[1] * u, 1.9 * u, 1.9 * u); ctx.fill();
      });
      var tailFlap = frozen ? 0 : Math.sin(tt * 4.2) * 2.6 * u;
      ctx.fillStyle = '#8a5e6e';
      ctx.beginPath();
      ctx.moveTo(hx2 - 20 * u, hy2 - 14 * u);
      ctx.quadraticCurveTo(hx2 - 30 * u, hy2 - 6 * u, hx2 - 28 * u + tailFlap, hy2 + 8 * u);
      ctx.quadraticCurveTo(hx2 - 22 * u + tailFlap * 0.6, hy2 + 4 * u, hx2 - 18 * u, hy2 - 4 * u);
      ctx.closePath(); ctx.fill();
      ellipse(ctx, hx2 - 19 * u, hy2 - 15 * u, 5.4 * u, 4.8 * u); ctx.fill(); // nó
      chibiFace(ctx, hx2, hy2, u, {
        blink: frozen ? 0 : blinkAmount(tt, e.seed + 6),
        talking: talking, t: tt, lashes: true, brow: '#3f2a1e',
        iris: '#3a2618', cheek: 0.48,
        look: frozen ? 0 : Math.sin(tt * 0.55 + 2) * 0.4
      });
      ctx.restore();
    }
    ctx.restore();
    return { state: state, phase: e.phase };
  }

  /* ---------- Piu ---------- */
  function birdProcedural(ctx, x, y, dir, s, t, state, e, opts) {
    var flying = state === 'fly' || state === 'glide';
    var flap = state === 'frozen' ? 0.95
      : state === 'glide' ? 0.55 + Math.sin(t * 2.2) * 0.08
        : flying ? Math.sin(t * 15) * 0.85
          : Math.sin(t * 2.4) * 0.06;
    ctx.save(); ctx.translate(x, y); ctx.scale(dir * s, s);
    ctx.rotate(flying ? -0.12 + Math.sin(t * 15) * 0.05 : Math.sin(t * 2.4) * 0.04);
    // cauda com flick
    var tailFlick = state === 'perch' || state === 'idle'
      ? Math.max(0, Math.sin(t * 1.7 + e.seed)) ** 8 * 0.5 : 0;
    ctx.fillStyle = '#7a4526';
    ctx.save(); ctx.translate(-10, 2); ctx.rotate(0.35 + tailFlick - flap * 0.15);
    ctx.beginPath();
    ctx.moveTo(0, -2.5); ctx.lineTo(-17, -1); ctx.lineTo(-17, 3.4); ctx.lineTo(0, 3);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#a85a34'; // corpo
    ellipse(ctx, 0, 0, 12.5, 9.5, -0.18); ctx.fill();
    ctx.fillStyle = '#e8dcc4'; // peito
    ellipse(ctx, 4, 3.4, 7.5, 5.6, -0.2); ctx.fill();
    ctx.fillStyle = '#c94f26'; // garganta laranja do robin
    ellipse(ctx, 9.5, -1.5, 5.6, 6.4, -0.15); ctx.fill();
    // asa articulada (ombro + ponta)
    ctx.save(); ctx.translate(-2, -4); ctx.rotate(-flap * 0.95 - 0.12);
    ctx.fillStyle = '#8a4a28';
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.quadraticCurveTo(-13, -7, -21, -2);
    ctx.quadraticCurveTo(-13, 4.5, 3, 4.5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,38,18,0.55)'; ctx.lineWidth = 1.3;
    for (var fe = 0; fe < 3; fe++) {
      ctx.beginPath(); ctx.moveTo(-3 - fe * 4, 1.5);
      ctx.quadraticCurveTo(-12 - fe * 3, -1.5, -19 + fe * 1.5, -0.5 + fe);
      ctx.stroke();
    }
    ctx.restore();
    // cabeça que inclina curiosa
    var tilt = (state === 'perch' || state === 'idle')
      ? Math.sin(t * 0.9 + e.seed) > 0.72 ? -0.34 : Math.sin(t * 2.1) * 0.07 : -0.05;
    ctx.save(); ctx.translate(10, -7); ctx.rotate(tilt);
    ctx.fillStyle = '#a85a34';
    ellipse(ctx, 0, 0, 7.2, 6.8); ctx.fill();
    ctx.fillStyle = '#c94f26';
    ellipse(ctx, 2.6, 2.4, 4.6, 4.4); ctx.fill();
    ctx.fillStyle = '#e0a13c'; // bico (abre ao cantar)
    var beakOpen = opts.singing ? Math.abs(Math.sin(t * 16)) * 2.6 : 0;
    ctx.beginPath(); ctx.moveTo(6.4, -1.6); ctx.lineTo(13.4, -0.4); ctx.lineTo(6.4, 0.6);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(6.4, 0.8); ctx.lineTo(12.4, 1.6 + beakOpen); ctx.lineTo(6.4, 2.8);
    ctx.closePath(); ctx.fill();
    var blink = blinkAmount(t, e.seed + 3);
    ctx.fillStyle = '#1c1410';
    ellipse(ctx, 3.2, -1.8, 1.7, 2 * (1 - blink * 0.92)); ctx.fill();
    ctx.fillStyle = '#fff';
    ellipse(ctx, 3.8, -2.5, 0.6, 0.6); ctx.fill();
    ctx.restore();
    if (!flying && state !== 'frozen') { // perninhas
      ctx.strokeStyle = '#6e4a2c'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-1, 8); ctx.lineTo(-1.5, 15); ctx.moveTo(4.5, 8); ctx.lineTo(5, 15);
      ctx.moveTo(-4.5, 15); ctx.lineTo(1.5, 15); ctx.moveTo(2, 15); ctx.lineTo(8, 15);
      ctx.stroke();
    }
    ctx.restore();
    if (opts.singing) { // notinhas subindo
      ctx.save();
      ctx.fillStyle = 'rgba(255,238,190,0.9)';
      for (var nI = 0; nI < 3; nI++) {
        var cyc = (t * 0.55 + nI / 3) % 1;
        var nx = x + dir * (16 + cyc * 22) * s, ny = y - (14 + cyc * 34) * s;
        ctx.globalAlpha = (1 - cyc) * 0.9;
        ellipse(ctx, nx, ny, 3.4 * s, 2.6 * s, -0.4); ctx.fill();
        ctx.fillRect(nx + 2.8 * s, ny - 11 * s, 1.5 * s, 11 * s);
      }
      ctx.restore();
    }
  }
  function drawBird(ctx, x, y, dir, t, opts) {
    opts = opts || {};
    dir = dir < 0 ? -1 : 1;
    t = t || 0;
    var e = getEnt('piu:' + (opts.id || 'piu'));
    var dt = entDt(e);
    var s = opts.scale || 1;
    var state = opts.frozen ? 'frozen' : normState(opts, 'fly');
    if (state === 'idle') state = 'perch';
    setState(e, state);
    var flying = state === 'fly' || state === 'glide';
    // bob do voo sincronizado ao bater de asas; pousado respira e pula de vez em quando
    var bobY = state === 'fly' ? Math.sin(t * 15 + 0.9) * 3.2 * s
      : state === 'glide' ? Math.sin(t * 2.2) * 2.4 * s
        : state === 'perch' ? Math.sin(t * 2.6) * 0.9 * s
          - Math.max(0, Math.sin(t * 0.83 + e.seed)) ** 24 * 7 * s : 0;
    var atlas = img(PATHS.bird);
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    if (ready(atlas) && !opts.procedural) {
      var f;
      if (state === 'frozen') f = 3;
      else if (state === 'fly') f = Math.sin(t * 15) > 0 ? 3 : 2;
      else if (state === 'glide') f = 2;
      else f = Math.sin(t * 0.9 + e.seed) > 0.72 ? 1 : 0; // olha pra cima curioso
      var wdt = 58 * s, hgt = 58 * s;
      ctx.translate(x, y + bobY);
      ctx.rotate(dir * (flying ? -0.10 + Math.sin(t * 15) * 0.045 : Math.sin(t * 2.4) * 0.03));
      ctx.scale(dir < 0 ? 1 : -1, 1); // sprite olha p/ esquerda
      if (state === 'frozen') {
        try { ctx.filter = 'saturate(0.35) brightness(1.12) hue-rotate(14deg)'; } catch (err) {}
      }
      // pés do sprite ficam em ~238/240 da célula: ancora a base em y
      ctx.drawImage(atlas, f * 240, 0, 240, 240, -wdt / 2, -hgt * (flying ? 0.72 : 0.99), wdt, hgt);
      try { ctx.filter = 'none'; } catch (err) {}
    } else {
      birdProcedural(ctx, x, y + bobY - (flying ? 0 : 15 * s), dir, s, t, state, e, opts);
    }
    ctx.restore();
    if (state === 'frozen') { // geada brilhando nas asas paradas
      ctx.save();
      for (var gi = 0; gi < 9; gi++) {
        var gx = x + (rnd(gi * 3.1) - 0.5) * 52 * s;
        var gy = y - rnd(gi * 7.3) * 40 * s;
        ctx.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(t * 2.4 + gi * 1.8));
        ctx.fillStyle = '#dff2ff';
        ellipse(ctx, gx, gy, 1.7, 1.7); ctx.fill();
      }
      ctx.restore();
    }
    if (opts.singing && ready(atlas) && !opts.procedural) {
      birdProceduralNotes(ctx, x, y + bobY, dir, s, t);
    }
    return { state: state };
  }
  function birdProceduralNotes(ctx, x, y, dir, s, t) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,238,190,0.9)';
    for (var nI = 0; nI < 3; nI++) {
      var cyc = (t * 0.55 + nI / 3) % 1;
      var nx = x + dir * (20 + cyc * 24) * s, ny = y - (30 + cyc * 36) * s;
      ctx.globalAlpha = (1 - cyc) * 0.9;
      ellipse(ctx, nx, ny, 3.4 * s, 2.6 * s, -0.4); ctx.fill();
      ctx.fillRect(nx + 2.8 * s, ny - 11 * s, 1.5 * s, 11 * s);
    }
    ctx.restore();
  }

  /* ---------- Trovão, o cavalinho de balanço ---------- */
  function drawTrovao(ctx, x, y, dir, t, opts) {
    opts = opts || {};
    dir = dir < 0 ? -1 : 1;
    t = t || 0;
    var e = getEnt('trovao:' + (opts.id || 'trovao'));
    var dt = entDt(e);
    var s = opts.scale || 1;
    var state = normState(opts, 'idle');
    setState(e, state);
    // amplitude do balanço com mola: impulso (opts.rock) decai devagar;
    // 'gallop' mantém balanço forte; parado, quase imóvel (Limiar)
    if (e.rockAmp == null) e.rockAmp = 0.012;
    var targetAmp = state === 'gallop' || state === 'run' ? 0.16
      : state === 'rock' ? 0.10 : state === 'frozen' ? 0 : 0.014;
    if (opts.rock) e.rockAmp = Math.min(0.2, e.rockAmp + opts.rock);
    e.rockAmp += (targetAmp - e.rockAmp) * Math.min(1, dt * (targetAmp > e.rockAmp ? 2.2 : 0.35));
    var freq = state === 'gallop' ? 2.5 : 1.55;
    var ang = Math.sin(t * freq * TAU * 0.5 + e.seed) * e.rockAmp;
    var u = s;
    groundShadow(ctx, e, x, y, 92 * s, opts);
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    // balancins (ficam no chão, o corpo rola sobre eles)
    ctx.strokeStyle = '#6e4a2c'; ctx.lineWidth = 6 * u; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -86 * u, 88 * u, Math.PI * 0.30, Math.PI * 0.70);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,220,170,0.35)'; ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.arc(0, -86 * u, 91 * u, Math.PI * 0.36, Math.PI * 0.64);
    ctx.stroke();
    ctx.save();
    ctx.translate(0, -6 * u);
    ctx.rotate(ang);
    ctx.translate(0, 6 * u);
    var gallopBob = state === 'gallop' ? Math.abs(Math.sin(t * freq * Math.PI)) * -4 * u : 0;
    ctx.translate(0, gallopBob);
    // pernas fixas nos balancins
    ctx.strokeStyle = '#8a5f38'; ctx.lineCap = 'round';
    [[-24, -34, -30, -8], [22, -34, 28, -8], [-16, -34, -19, -9], [14, -34, 17, -9]]
      .forEach(function (leg, li) {
        ctx.lineWidth = (li < 2 ? 8.5 : 7) * u;
        ctx.strokeStyle = li < 2 ? '#96683e' : '#7c522e';
        ctx.beginPath(); ctx.moveTo(leg[0] * u, leg[1] * u);
        ctx.lineTo(leg[2] * u, leg[3] * u); ctx.stroke();
        ctx.fillStyle = '#4c3421';
        ellipse(ctx, leg[2] * u, leg[3] * u, 5.4 * u, 3.6 * u); ctx.fill();
      });
    // corpo
    var bodyG = ctx.createLinearGradient(0, -72 * u, 0, -28 * u);
    bodyG.addColorStop(0, '#c08a52'); bodyG.addColorStop(0.6, '#a87440'); bodyG.addColorStop(1, '#8a5a30');
    ctx.fillStyle = bodyG;
    ellipse(ctx, 0, -50 * u, 37 * u, 21 * u, -0.04); ctx.fill();
    ctx.fillStyle = 'rgba(255,235,200,0.35)'; // brilho do verniz
    ellipse(ctx, -6 * u, -62 * u, 24 * u, 8 * u, -0.1); ctx.fill();
    // manchas pintadas
    ctx.fillStyle = 'rgba(240,226,200,0.75)';
    ellipse(ctx, -18 * u, -48 * u, 9 * u, 6.5 * u, 0.3); ctx.fill();
    ellipse(ctx, 16 * u, -42 * u, 7 * u, 5 * u, -0.2); ctx.fill();
    // sela
    ctx.fillStyle = '#8c3b34';
    ctx.beginPath();
    ctx.moveTo(-15 * u, -66 * u);
    ctx.quadraticCurveTo(0, -58 * u, 15 * u, -66 * u);
    ctx.lineTo(12 * u, -52 * u);
    ctx.quadraticCurveTo(0, -47 * u, -12 * u, -52 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 1.8 * u; ctx.stroke();
    // rabo com mola
    var tailPts = chainStep(e, 'tail', -35 * u, -58 * u, 5, 9 * u,
      (-30 - e.rockAmp * 260) * u, 190 * u, dt, 80);
    // a corrente está em coords locais (antes do translate) — desenha direto
    drawChain(ctx, tailPts, 7.5 * u, '#5d3a20', '#7c522e');
    // pescoço e cabeça
    ctx.fillStyle = '#b07c46';
    ctx.beginPath();
    ctx.moveTo(22 * u, -62 * u);
    ctx.quadraticCurveTo(34 * u, -86 * u, 44 * u, -94 * u);
    ctx.lineTo(58 * u, -84 * u);
    ctx.quadraticCurveTo(48 * u, -66 * u, 38 * u, -48 * u);
    ctx.closePath(); ctx.fill();
    ctx.save();
    ctx.translate(50 * u, -90 * u);
    ctx.rotate(0.5 + ang * 0.7 + (state === 'gallop' ? Math.sin(t * freq * Math.PI) * 0.07 : 0));
    ctx.fillStyle = '#bc854e';
    ellipse(ctx, 0, 0, 17 * u, 10.5 * u, 0.15); ctx.fill();
    ctx.fillStyle = '#d9b083'; // focinho
    ellipse(ctx, 13 * u, 3.5 * u, 8 * u, 6.4 * u, 0.2); ctx.fill();
    ctx.fillStyle = '#5d3a20';
    ellipse(ctx, 17.5 * u, 2.5 * u, 1.9 * u, 2.5 * u); ctx.fill(); // narina
    // orelhas que mexem
    var earTwitch = Math.max(0, Math.sin(t * 0.7 + e.seed * 3)) ** 16 * 0.4;
    ctx.fillStyle = '#a87440';
    ctx.beginPath();
    ctx.moveTo(-8 * u, -8 * u); ctx.lineTo(-11 * u, -19 * u - earTwitch * 4 * u);
    ctx.lineTo(-2 * u, -11 * u); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-1 * u, -10 * u); ctx.lineTo(-2 * u, -20 * u);
    ctx.lineTo(5 * u, -11 * u); ctx.closePath(); ctx.fill();
    var blink = blinkAmount(t, e.seed + 4);
    ctx.fillStyle = '#2c1c12';
    ellipse(ctx, 4 * u, -3.5 * u, 2.6 * u, 3.2 * u * (1 - blink * 0.9)); ctx.fill();
    ctx.fillStyle = '#fff';
    ellipse(ctx, 5 * u, -4.6 * u, 0.95 * u, 0.95 * u); ctx.fill();
    // rédea
    ctx.strokeStyle = '#6e3a30'; ctx.lineWidth = 2.6 * u;
    ctx.beginPath(); ctx.moveTo(11 * u, -2 * u); ctx.lineTo(13 * u, 7 * u); ctx.stroke();
    ctx.restore();
    // crina com mola ao longo do pescoço
    var manePts = chainStep(e, 'mane', 40 * u, -100 * u, 6, 8.5 * u,
      (-46 - e.rockAmp * 320) * u, 210 * u, dt, 95);
    drawChain(ctx, manePts, 8 * u, '#5d3a20', '#7c522e');
    ctx.restore();
    ctx.restore();
    return { state: state, rock: e.rockAmp };
  }

  /* ---------- Lúcia (memória/espírito gentil) ---------- */
  function drawLucia(ctx, x, y, dir, t, opts) {
    opts = opts || {};
    dir = dir < 0 ? -1 : 1;
    t = t || 0;
    var e = getEnt('lucia:' + (opts.id || 'lucia'));
    var dt = entDt(e);
    var hgt = charHeight(opts, 150);
    var u = hgt / 150;
    var floatY = Math.sin(t * 1.25) * 4.5 * u;
    drawGlow(ctx, x, y - hgt * 0.52 + floatY, hgt * 0.78, 'rgba(255,226,175,0.65)', 0.5);
    ctx.save();
    ctx.globalAlpha = (opts.alpha == null ? 0.92 : opts.alpha);
    ctx.translate(x, y + floatY);
    ctx.scale(dir, 1);
    // vestido longo translúcido com barra em ondas (não toca o chão)
    var dressG = ctx.createLinearGradient(0, -118 * u, 0, -6 * u);
    dressG.addColorStop(0, 'rgba(244,232,214,0.96)');
    dressG.addColorStop(0.55, 'rgba(226,208,196,0.88)');
    dressG.addColorStop(1, 'rgba(205,190,215,0.25)');
    ctx.fillStyle = dressG;
    ctx.beginPath();
    ctx.moveTo(-24 * u, -8 * u);
    for (var hs = 0; hs <= 6; hs++) {
      ctx.lineTo((-24 + hs * 8) * u,
        (-8 + Math.sin(t * 2.1 + hs * 1.7) * 3.6) * u);
    }
    ctx.quadraticCurveTo(18 * u, -58 * u, 10 * u, -102 * u);
    ctx.lineTo(-9 * u, -102 * u);
    ctx.quadraticCurveTo(-18 * u, -56 * u, -24 * u, -8 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(184,140,90,0.85)'; // faixa dourada
    ctx.fillRect(-11 * u, -84 * u, 22 * u, 5.5 * u);
    // braços suaves; um segura a fatia de broa se opts.broa
    var shoF = [9 * u, -98 * u];
    var elbF = joint(shoF[0], shoF[1], 24 * u, opts.broa ? 0.72 : 0.34 + Math.sin(t * 1.25) * 0.06);
    var handF = joint(elbF[0], elbF[1], 22 * u, opts.broa ? 1.05 : 0.55);
    limb(ctx, shoF[0], shoF[1], elbF[0], elbF[1], handF[0], handF[1], 9.5 * u, 7 * u, 'rgba(238,222,205,0.95)');
    ctx.fillStyle = '#f0c8a4';
    ellipse(ctx, handF[0], handF[1], 4.6 * u, 4.6 * u); ctx.fill();
    if (opts.broa) {
      ctx.fillStyle = '#e0a857';
      ellipse(ctx, handF[0] + 5 * u, handF[1] - 3 * u, 8.5 * u, 5.4 * u); ctx.fill();
      ctx.fillStyle = '#c98d3f';
      ellipse(ctx, handF[0] + 5 * u, handF[1] - 5 * u, 6.4 * u, 3.6 * u); ctx.fill();
    }
    var shoB = [-8 * u, -98 * u];
    var elbB = joint(shoB[0], shoB[1], 24 * u, -0.22);
    var handB = joint(elbB[0], elbB[1], 22 * u, 0.06);
    limb(ctx, shoB[0], shoB[1], elbB[0], elbB[1], handB[0], handB[1], 9.5 * u, 7 * u, 'rgba(226,208,196,0.9)');
    ctx.fillStyle = '#e8bc96';
    ellipse(ctx, handB[0], handB[1], 4.6 * u, 4.6 * u); ctx.fill();
    // cabelo longo com mola atrás
    var hairPts = chainStep(e, 'hair', -7 * u, -126 * u, 7, 11 * u,
      Math.sin(t * 1.4) * 22 * u - 12 * u, 130 * u, dt, 70);
    drawChain(ctx, hairPts, 15 * u, 'rgba(74,48,34,0.92)', 'rgba(104,70,48,0.9)');
    // cabeça
    var hx = 2 * u, hy = -122 * u + Math.sin(t * 1.25 + 0.4) * 1.4 * u;
    ctx.fillStyle = '#f0c8a4';
    ellipse(ctx, hx, hy, 13 * u, 14.6 * u); ctx.fill();
    ctx.fillStyle = '#4a3022';
    ctx.beginPath(); ctx.arc(hx - 1 * u, hy - 4 * u, 13.8 * u, Math.PI * 0.88, Math.PI * 2.04); ctx.fill();
    ellipse(ctx, hx - 10.5 * u, hy + 2 * u, 5 * u, 11 * u, 0.16); ctx.fill();
    // florzinha no cabelo
    ctx.fillStyle = '#f2c9d8';
    for (var pet = 0; pet < 5; pet++) {
      var pa = pet / 5 * TAU + t * 0.2;
      ellipse(ctx, hx + 9 * u + Math.cos(pa) * 3.4 * u, hy - 10 * u + Math.sin(pa) * 3.4 * u,
        2.7 * u, 2.7 * u);
      ctx.fill();
    }
    ctx.fillStyle = '#e8b83c';
    ellipse(ctx, hx + 9 * u, hy - 10 * u, 2.2 * u, 2.2 * u); ctx.fill();
    var blink = blinkAmount(t, e.seed + 5);
    ctx.fillStyle = '#33241c';
    ellipse(ctx, hx + 7 * u, hy - 0.5 * u, 1.95 * u, 2.8 * u * (1 - blink * 0.92)); ctx.fill();
    ctx.strokeStyle = '#9a5a4a'; ctx.lineWidth = 1.7 * u; ctx.lineCap = 'round';
    ctx.beginPath();
    if (opts.talking) ctx.ellipse(hx + 7.5 * u, hy + 7 * u, 2.2 * u,
      (1.4 + Math.abs(Math.sin(t * 12)) * 1.9) * u, 0, 0, TAU);
    else ctx.arc(hx + 6 * u, hy + 4.6 * u, 4 * u, 0.12 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = 'rgba(232,140,125,0.4)';
    ellipse(ctx, hx + 10 * u, hy + 4.5 * u, 3.6 * u, 2.4 * u); ctx.fill();
    ctx.restore();
    // fagulhas de memória ao redor
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var sp = 0; sp < 10; sp++) {
      var cyc = (t * 0.16 + rnd(sp * 3.7)) % 1;
      var sx = x + Math.sin(t * 0.9 + sp * 2.4) * 34 * u;
      var sy = y - cyc * hgt * 0.95;
      ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.75;
      ctx.fillStyle = '#ffeec0';
      ellipse(ctx, sx, sy, 1.9, 1.9); ctx.fill();
    }
    ctx.restore();
    return { state: 'idle' };
  }

  /* ================= Sombras e O Chamador =================
   * drawShadow(ctx, kind, x, y, t, hp, opts)
   * kind: rastejante | investidora | tecela | chefao (aliases tecelã/chamador/boss)
   * hp: fração 0..1 ou atual com opts.maxHp. opts: {dir, scale, state:
   * idle|telegraph|dash|stun|hurt|summon|tired|dying, flash, alpha, mouth
   * 0..1, dissolve 0..1, phase 1..3, shield, id}
   * Manto de tecido: contorno por curvas de Bézier com ondas viajantes,
   * farrapos na barra, fumaça própria, olhos com glow que piscam e acendem
   * no telegraph, rastro na investida, dissolução em partículas. */
  function cloakPath(ctx, w, hgt, t, seed, opts) {
    opts = opts || {};
    var sway = opts.sway || 0;
    var compress = opts.compress || 0; // telegraph: agacha antes de investir
    var topY = -hgt * (1 - compress * 0.16);
    var hemY = -hgt * 0.02;
    var halfW = w / 2 * (1 + compress * 0.13);
    ctx.beginPath();
    // lado esquerdo subindo com ondas de tecido
    ctx.moveTo(-halfW * 0.82, hemY);
    for (var i = 1; i <= 4; i++) {
      var v = i / 4;
      var xx = -halfW * (0.82 + Math.sin(v * Math.PI) * 0.30)
        + Math.sin(t * 3.1 + v * 5.2 + seed) * w * 0.035 + sway * v;
      var yy = lerp(hemY, topY + hgt * 0.10, v);
      ctx.quadraticCurveTo(xx - w * 0.05, yy + hgt * 0.09, xx, yy);
    }
    // topo arredondado (capuz)
    ctx.quadraticCurveTo(-halfW * 0.42, topY - hgt * 0.045, sway * 0.6, topY - hgt * 0.05);
    ctx.quadraticCurveTo(halfW * 0.45, topY - hgt * 0.045, halfW * 0.78, topY + hgt * 0.12);
    // lado direito descendo
    for (var j = 3; j >= 0; j--) {
      var v2 = j / 4;
      var xx2 = halfW * (0.82 + Math.sin(v2 * Math.PI) * 0.30)
        + Math.sin(t * 2.7 + v2 * 5.8 + seed + 2) * w * 0.035 + sway * v2;
      var yy2 = lerp(hemY, topY + hgt * 0.10, v2);
      ctx.quadraticCurveTo(xx2 + w * 0.05, yy2 + hgt * 0.09, xx2, yy2);
    }
    // barra esfarrapada: pontas que ondulam como fumaça
    var tendrils = opts.tendrils || 7;
    for (var k = tendrils - 1; k >= 0; k--) {
      var u = k / (tendrils - 1);
      var tx = lerp(halfW * 0.82, -halfW * 0.82, u);
      var wave = Math.sin(t * 4.3 + k * 1.65 + seed) * hgt * 0.035;
      var len = hgt * (0.055 + 0.05 * Math.abs(Math.sin(k * 2.3 + seed))) + wave;
      ctx.quadraticCurveTo(tx + w * 0.045, hemY - len * 0.4, tx, hemY - len);
      ctx.quadraticCurveTo(tx - w * 0.045, hemY - len * 0.35, tx - w * 0.075, hemY - 2);
    }
    ctx.closePath();
  }
  function shadowSmoke(ctx, e, w, hgt, t, dt, amount) {
    // emite fumaça própria (pool do ent, teto baixo)
    if (Math.random() < amount) {
      spawn(e.particles, {
        kind: 'fumaca',
        x: (Math.random() - 0.5) * w * 0.85,
        y: -hgt * (0.25 + Math.random() * 0.7),
        vx: (Math.random() - 0.5) * 16, vy: -14 - Math.random() * 22,
        life: 0, ttl: 0.9 + Math.random() * 0.9,
        size: 5 + Math.random() * 8, rot: 0, vr: 0, seed: Math.random() * 9
      });
    }
    drawParticleList(ctx, e.particles, dt, t);
  }
  function glowEyes(ctx, x, y, gap, r, color, t, seed, intensity, angry) {
    var blink = blinkAmount(t * 0.62, seed);
    var open = 1 - blink * 0.94;
    var rr2 = r * (0.95 + (intensity || 0) * 0.55);
    drawGlow(ctx, x - gap, y, rr2 * 5.4, color, 0.58 + (intensity || 0) * 0.35);
    drawGlow(ctx, x + gap, y, rr2 * 5.4, color, 0.58 + (intensity || 0) * 0.35);
    ctx.save();
    ctx.fillStyle = '#fff6e0';
    ellipse(ctx, x - gap, y, rr2 * 0.62, rr2 * 0.95 * open, angry ? 0.38 : 0.12); ctx.fill();
    ellipse(ctx, x + gap, y, rr2 * 0.62, rr2 * 0.95 * open, angry ? -0.38 : -0.12); ctx.fill();
    ctx.restore();
  }
  function clawArm(ctx, x0, y0, x1, y1, bend, width, color, clawColor, t, seed) {
    var mx = (x0 + x1) / 2 + bend, my = (y0 + y1) / 2 + Math.abs(bend) * 0.35;
    ctx.save();
    ctx.strokeStyle = color; ctx.lineCap = 'round';
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.stroke();
    ctx.lineWidth = width * 0.62;
    ctx.beginPath(); ctx.moveTo(mx, my);
    ctx.quadraticCurveTo((mx + x1) / 2, (my + y1) / 2, x1, y1);
    ctx.stroke();
    // garras longas que abrem e fecham devagar
    ctx.strokeStyle = clawColor; ctx.lineWidth = Math.max(2, width * 0.20);
    var spread = 0.5 + Math.sin(t * 1.8 + seed) * 0.16;
    for (var c = -1; c <= 1; c++) {
      var ca = Math.PI / 2 + c * spread;
      var cl = width * (1.5 - Math.abs(c) * 0.35);
      ctx.beginPath(); ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(
        x1 + Math.cos(ca) * cl * 0.7, y1 + Math.sin(ca) * cl * 0.75,
        x1 + Math.cos(ca + c * 0.22) * cl, y1 + Math.sin(ca) * cl);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawShadow(ctx, kind, x, y, t, hp, opts) {
    opts = opts || {}; t = t || 0;
    kind = String(kind || 'rastejante').toLowerCase()
      .replace('tecelã', 'tecela').replace('chamador', 'chefao').replace('boss', 'chefao');
    var e = getEnt('shadow:' + kind + ':' + (opts.id || 'solo'));
    var dt = entDt(e);
    var dir = opts.dir != null ? (opts.dir < 0 ? -1 : 1) : (e.dir || 1);
    e.dir = dir;
    var scale = opts.scale || 1;
    var state = normState(opts, 'idle');
    if (opts.flash && state === 'idle') state = 'hurt';
    setState(e, state);
    var dissolve = clamp(opts.dissolve != null ? opts.dissolve
      : state === 'dying' ? clamp(e.stateT / 1.1, 0, 1) : 0, 0, 1);
    var flash = !!opts.flash || (state === 'hurt' && e.stateT < 0.14);
    var telegraph = state === 'telegraph';
    var dash = state === 'dash';
    var stun = state === 'stun' || state === 'tired';
    var hover = kind === 'rastejante' ? 0
      : Math.sin(t * 2.05 + e.seed) * (kind === 'chefao' ? 5 : 4.5)
        + (stun ? Math.sin(t * 3.1) * 3 : 0);
    var tremble = telegraph ? Math.sin(t * 46 + e.seed) * 2.6 : 0;
    // Sombras são criaturas de fumaça, mas sem virar gelatina: telegraph
    // agacha por pose do manto e a investida estica só 12% (era 26%).
    var compress = telegraph ? 0.38 + Math.sin(t * 13) * 0.10 : dash ? -0.12 : 0;
    var stretchX = dash ? 1.12 : 1 - compress * 0.04;
    var sink = dissolve * 26;
    var alpha = (opts.alpha == null ? 1 : opts.alpha) * (1 - dissolve * 0.92);

    // rastro da investida (silhuetas que ficam para trás)
    if (dash) {
      e.trail.push({ x: x, y: y + hover, life: 0 });
      if (e.trail.length > 7) e.trail.shift();
    }
    for (var ti = e.trail.length - 1; ti >= 0; ti--) {
      var tr = e.trail[ti];
      tr.life += dt;
      if (tr.life > 0.30) { e.trail.splice(ti, 1); continue; }
      ctx.save();
      ctx.globalAlpha = (1 - tr.life / 0.30) * 0.30 * alpha;
      ctx.translate(tr.x, tr.y);
      ctx.scale(dir * scale * stretchX, scale);
      ctx.fillStyle = '#241c52';
      var tw = kind === 'chefao' ? 200 : kind === 'investidora' ? 128 : 84;
      var th = kind === 'chefao' ? 282 : kind === 'investidora' ? 118 : 92;
      cloakPath(ctx, tw, th, t - tr.life, e.seed, { tendrils: 6 });
      ctx.fill();
      ctx.restore();
    }

    var dims = {
      rastejante: [104, 66], investidora: [138, 122],
      tecela: [82, 176], chefao: [208, 292]
    }[kind] || [104, 90];
    var bw = dims[0], bh = dims[1];

    shadowBlob(ctx, x, y + 5, bw * 0.52 * scale, 0.46 * alpha);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x + tremble * dir, y + hover + sink);
    ctx.scale(dir * scale * stretchX * (1 - dissolve * 0.25),
      scale * (1 - dissolve * 0.38));
    if (stun) ctx.rotate(Math.sin(t * 2.7 + e.seed) * 0.055);
    if (dash) ctx.rotate(0.10);

    /* corpo violeta legível contra o fundo azul (antes #16102f sumia) +
       rim forte: a silhueta se lê mesmo fora do foco da lanterna */
    var bodyCol = flash ? '#e9e4ff' : '#241a4a';
    var rimCol = flash ? 'rgba(255,255,255,0.95)'
      : telegraph ? 'rgba(255,130,100,0.92)' : 'rgba(178,158,255,0.85)';
    var eyeIntensity = telegraph ? 1 : dash ? 0.85 : stun ? -0.1 : 0.35 + Math.sin(t * 1.7 + e.seed) * 0.18;

    if (kind === 'rastejante') {
      // perninhas arrastando + garras dianteiras
      ctx.strokeStyle = flash ? '#cfc8f2' : '#100b26';
      ctx.lineCap = 'round';
      for (var i = 0; i < 6; i++) {
        var lx = -40 + i * 15;
        var ph = Math.sin(t * (dash ? 17 : 10.5) + i * 1.9 + e.seed) * 7.5;
        ctx.lineWidth = 5.2;
        ctx.beginPath(); ctx.moveTo(lx, -13);
        ctx.quadraticCurveTo(lx + ph, -4, lx + ph * 1.7 - 4, 2.5);
        ctx.stroke();
      }
      shadowSmoke(ctx, e, bw, bh, t, dt, 0.25);
      cloakPath(ctx, bw, bh + 16, t, e.seed, { compress: compress, tendrils: 8 });
      var g1 = ctx.createRadialGradient(14, -bh * 0.62, 8, 0, -bh * 0.45, bw * 0.72);
      g1.addColorStop(0, flash ? '#f2efff' : '#4a3d8c');
      g1.addColorStop(0.55, bodyCol);
      g1.addColorStop(1, 'rgba(22,16,52,0.78)');
      ctx.fillStyle = g1; ctx.fill();
      ctx.strokeStyle = rimCol; ctx.lineWidth = 2.6; ctx.stroke();
      // espinhos nas costas
      ctx.fillStyle = flash ? '#ddd6ff' : '#1f1845';
      for (var sp = 0; sp < 5; sp++) {
        var sxp = -34 + sp * 17, syp = -bh - 8 + Math.abs(sp - 2) * 5;
        var wig = Math.sin(t * 4.4 + sp * 1.7) * 2.4;
        ctx.beginPath();
        ctx.moveTo(sxp - 6, syp + 12);
        ctx.quadraticCurveTo(sxp + wig, syp - 12, sxp + 5 + wig, syp + 11);
        ctx.closePath(); ctx.fill();
      }
      glowEyes(ctx, 27, -40, 9.5, 4.6, telegraph ? 'rgba(255,96,74,0.95)' : 'rgba(255,201,92,0.95)',
        t, e.seed, eyeIntensity, telegraph);
      glowEyes(ctx, 5, -52, 7, 3.1, 'rgba(255,150,84,0.9)', t, e.seed + 3, eyeIntensity * 0.7);
      // boquinha de dentes que mastiga
      var chew = 0.5 + Math.abs(Math.sin(t * (telegraph ? 11 : 4.6))) * 0.9;
      ctx.strokeStyle = 'rgba(255,222,160,0.9)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath();
      for (var d = 0; d < 5; d++) {
        ctx.moveTo(13 + d * 6.4, -22);
        ctx.lineTo(16.2 + d * 6.4, -22 + 6.5 * chew);
        ctx.lineTo(19.4 + d * 6.4, -22);
      }
      ctx.stroke();
      clawArm(ctx, 34, -26, 52, -8 + Math.sin(t * 6) * 3, 7, 8,
        flash ? '#cfc8f2' : '#14102c', 'rgba(210,198,255,0.85)', t, e.seed);
    } else if (kind === 'investidora') {
      // patas em galope / plantadas no telegraph
      ctx.strokeStyle = flash ? '#cfc8f2' : '#100b26';
      ctx.lineCap = 'round'; ctx.lineWidth = 9.5;
      var gallop = dash ? Math.sin(t * 15) * 15
        : telegraph ? Math.sin(t * 30) * 2.5 : Math.sin(t * 6.5) * 6;
      var legs = [[36, -40, 48 + gallop, -2], [-38, -40, -50 - gallop, -2],
        [18, -36, 12 - gallop, -2], [-20, -36, -14 + gallop, -2]];
      legs.forEach(function (leg) {
        ctx.beginPath(); ctx.moveTo(leg[0], leg[1]);
        ctx.quadraticCurveTo((leg[0] + leg[2]) / 2 + 5, (leg[1] + leg[3]) / 2, leg[2], leg[3]);
        ctx.stroke();
      });
      shadowSmoke(ctx, e, bw, bh, t, dt, dash ? 0.85 : 0.35);
      ctx.save();
      ctx.rotate(-0.07 - compress * 0.10);
      cloakPath(ctx, bw, bh, t, e.seed, { compress: compress, sway: dash ? -13 : 0, tendrils: 7 });
      var g2 = ctx.createRadialGradient(22, -bh * 0.68, 10, 0, -bh * 0.5, bw * 0.74);
      g2.addColorStop(0, flash ? '#f2efff' : '#504294');
      g2.addColorStop(0.55, bodyCol);
      g2.addColorStop(1, 'rgba(22,16,52,0.78)');
      ctx.fillStyle = g2; ctx.fill();
      ctx.strokeStyle = rimCol; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.restore();
      // chifre de investida (acende no telegraph) + chifre menor
      var hornGlow = telegraph ? 0.75 + Math.sin(t * 17) * 0.25 : 0.25;
      drawGlow(ctx, 66, -84, 44, 'rgba(255,106,84,0.9)', hornGlow * alpha);
      ctx.fillStyle = flash ? '#e6e1ff' : telegraph ? '#8c3a4a' : '#2c2158';
      ctx.beginPath();
      ctx.moveTo(38, -102);
      ctx.quadraticCurveTo(78, -100, 92, -76);
      ctx.quadraticCurveTo(66, -72, 44, -78);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(20, -110);
      ctx.quadraticCurveTo(46, -126, 58, -104);
      ctx.quadraticCurveTo(38, -98, 26, -92);
      ctx.closePath(); ctx.fill();
      // crina de fumaça
      for (var mn = 0; mn < 5; mn++) {
        ctx.fillStyle = 'rgba(30,23,62,' + (0.75 - mn * 0.11) + ')';
        ellipse(ctx, 6 - mn * 15 + Math.sin(t * 3.4 + mn * 1.6) * 4,
          -108 + mn * 9 + Math.cos(t * 2.8 + mn) * 3.4, 15 - mn * 1.6, 19 - mn * 2.2, -0.5);
        ctx.fill();
      }
      glowEyes(ctx, 46, -74, 10.5, 5, 'rgba(255,96,80,0.95)', t, e.seed, eyeIntensity, true);
      // narinas fumegantes
      ctx.fillStyle = 'rgba(255,120,95,' + (0.55 + eyeIntensity * 0.4) + ')';
      ellipse(ctx, 68, -52, 3.4, 2.5); ctx.fill();
      ellipse(ctx, 57, -49, 2.7, 2); ctx.fill();
      if (telegraph || dash) { // bafo de fumaça quente
        for (var bf = 0; bf < 4; bf++) {
          var bcyc = (t * 2.2 + bf / 4) % 1;
          ctx.fillStyle = 'rgba(120,90,110,' + (1 - bcyc) * 0.30 + ')';
          ellipse(ctx, 72 + bcyc * 44, -50 + Math.sin(bf * 3 + t * 5) * 5,
            6 + bcyc * 13, 4.5 + bcyc * 8);
          ctx.fill();
        }
      }
    } else if (kind === 'tecela') {
      // fios de teia saindo das mãos, vibrando
      ctx.strokeStyle = 'rgba(198,205,255,0.38)'; ctx.lineWidth = 1.4;
      for (var wv = 0; wv < 5; wv++) {
        ctx.beginPath(); ctx.moveTo(24, -118 + wv * 19);
        ctx.quadraticCurveTo(74, -140 + wv * 32 + Math.sin(t * 2.3 + wv * 1.4) * 9,
          116, -84 + wv * 28);
        ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-24, -118 + wv * 19);
        ctx.quadraticCurveTo(-70, -134 + wv * 30 + Math.cos(t * 2.1 + wv) * 8,
          -104, -78 + wv * 26);
        ctx.stroke();
      }
      shadowSmoke(ctx, e, bw, bh, t, dt, 0.3);
      cloakPath(ctx, bw, bh, t, e.seed, { compress: compress, tendrils: 9 });
      var g3 = ctx.createRadialGradient(8, -bh * 0.78, 8, 0, -bh * 0.52, bw * 0.95);
      g3.addColorStop(0, flash ? '#f2efff' : '#53459c');
      g3.addColorStop(0.55, bodyCol);
      g3.addColorStop(1, 'rgba(22,16,52,0.76)');
      ctx.fillStyle = g3; ctx.fill();
      ctx.strokeStyle = rimCol; ctx.lineWidth = 2.6; ctx.stroke();
      // três pares de braços finos tecendo (gestos defasados)
      for (var arm = 0; arm < 3; arm++) {
        var ay = -138 + arm * 30;
        var weave = Math.sin(t * 3.3 + arm * 2.1 + e.seed) * 11;
        var weave2 = Math.cos(t * 2.9 + arm * 1.7) * 9;
        clawArm(ctx, 15, ay, 44 + weave, ay + 40 + weave2, 13, 6.4,
          flash ? '#cfc8f2' : '#171233', 'rgba(205,195,255,0.8)', t, e.seed + arm);
        clawArm(ctx, -15, ay, -44 - weave2, ay + 40 + weave, -13, 6.4,
          flash ? '#cfc8f2' : '#171233', 'rgba(205,195,255,0.8)', t, e.seed + arm + 4);
      }
      glowEyes(ctx, 7, -152, 8.5, 4.3, 'rgba(184,166,255,0.95)', t, e.seed, eyeIntensity, telegraph);
      glowEyes(ctx, 7, -137, 6.4, 2.8, 'rgba(143,216,255,0.9)', t, e.seed + 4, eyeIntensity * 0.7);
      glowEyes(ctx, 7, -125, 4.6, 2, 'rgba(255,170,220,0.85)', t, e.seed + 8, eyeIntensity * 0.5);
      // novelo de sombra carregando nas mãos (telegrafa o tiro)
      var charging = state === 'telegraph' || opts.charging;
      var orb = (charging ? 13 + Math.sin(t * 16) * 2.6 : 8.5 + Math.sin(t * 5) * 1.8);
      drawGlow(ctx, 40, -104, orb * 3.1, 'rgba(178,155,255,0.9)', (charging ? 0.95 : 0.6) * alpha);
      ctx.fillStyle = '#241a52';
      ellipse(ctx, 40, -104, orb * 0.72, orb * 0.72); ctx.fill();
      ctx.strokeStyle = 'rgba(220,208,255,0.85)'; ctx.lineWidth = 1.7;
      for (var orb2 = 0; orb2 < 3; orb2++) {
        ctx.beginPath();
        ctx.ellipse(40, -104, orb * 0.72, orb * 0.3, t * 2.6 + orb2 * 1.05, 0, TAU);
        ctx.stroke();
      }
    } else { // chefao — O Chamador
      var phase = opts.phase || (hp != null && hp <= 1 ? (hp > 0.66 ? 1 : hp > 0.33 ? 2 : 3) : 2);
      var pulse = 1 + Math.sin(t * 1.65) * 0.022 + (telegraph ? Math.sin(t * 15) * 0.012 : 0);
      // aura: anéis concêntricos + véu roxo pulsante
      drawGlow(ctx, 0, -bh * 0.52, bw * 1.28 * pulse,
        opts.shield ? 'rgba(112,84,220,0.8)' : 'rgba(92,68,190,0.72)', 0.55 * alpha);
      ctx.save();
      for (var ring = 0; ring < 3; ring++) {
        var rc = (t * 0.16 + ring / 3) % 1;
        ctx.strokeStyle = 'rgba(168,144,255,' + (1 - rc) * 0.26 + ')';
        ctx.lineWidth = 2.4;
        ellipse(ctx, 0, -bh * 0.52, bw * (0.62 + rc * 0.75), bh * (0.44 + rc * 0.5));
        ctx.stroke();
      }
      ctx.restore();
      if (state === 'summon') { // portal atrás ao invocar
        drawPortal(ctx, 0, -bh * 0.55, bw * 0.92, t, { alpha: 0.75, cold: true });
      }
      shadowSmoke(ctx, e, bw, bh, t, dt, 0.75);
      // tentáculos de fumaça ao redor
      ctx.strokeStyle = flash ? 'rgba(222,216,255,0.85)' : 'rgba(24,18,52,0.92)';
      ctx.lineCap = 'round';
      for (var tn = 0; tn < 6; tn++) {
        var side = tn < 3 ? -1 : 1, kk = tn % 3;
        ctx.lineWidth = 12 - kk * 2.6;
        ctx.beginPath();
        ctx.moveTo(side * 66, -78 - kk * 56);
        ctx.bezierCurveTo(
          side * (126 + Math.sin(t * 1.9 + tn * 1.7) * 16), -104 - kk * 50,
          side * (102 + Math.cos(t * 1.5 + tn * 2.3) * 20), -162 - kk * 42,
          side * (138 + Math.sin(t * 2.3 + tn * 3.1) * 18), -212 - kk * 36);
        ctx.stroke();
      }
      ctx.save();
      ctx.scale(pulse, pulse);
      cloakPath(ctx, bw, bh, t, e.seed, { compress: compress, sway: Math.sin(t * 0.9) * 4, tendrils: 11 });
      var g4 = ctx.createRadialGradient(0, -bh * 0.80, 14, 0, -bh * 0.52, bw * 0.86);
      g4.addColorStop(0, flash ? '#f4f1ff' : '#584aa6');
      g4.addColorStop(0.45, bodyCol);
      g4.addColorStop(1, 'rgba(20,14,50,0.80)');
      ctx.fillStyle = g4; ctx.fill();
      ctx.strokeStyle = rimCol; ctx.lineWidth = 3.4; ctx.stroke();
      // dobras internas do manto (linhas de tecido fluindo)
      ctx.strokeStyle = 'rgba(120,102,210,0.30)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      for (var fold = -2; fold <= 2; fold++) {
        ctx.beginPath();
        ctx.moveTo(fold * 26, -bh * 0.88);
        ctx.bezierCurveTo(
          fold * 38 + Math.sin(t * 2.2 + fold * 1.8) * 9, -bh * 0.60,
          fold * 46 + Math.cos(t * 1.8 + fold * 2.2) * 11, -bh * 0.32,
          fold * 42 + Math.sin(t * 2.6 + fold) * 8, -bh * 0.07);
        ctx.stroke();
      }
      ctx.restore();
      // braços longos com garras (levantam ao invocar, avançam no dash)
      var armLift = state === 'summon' ? -86 : telegraph ? -34 : dash ? 26 : 0;
      var armSway = Math.sin(t * 1.9 + e.seed) * 12;
      clawArm(ctx, 62, -196, 118 + armSway, -108 + armLift, 30, 17,
        flash ? '#ddd6ff' : '#120d2c', 'rgba(214,202,255,0.9)', t, e.seed);
      clawArm(ctx, -62, -196, -118 - armSway, -108 + armLift, -30, 17,
        flash ? '#ddd6ff' : '#120d2c', 'rgba(214,202,255,0.9)', t, e.seed + 5);
      // coroa de chifres curvados
      ctx.fillStyle = flash ? '#e9e4ff' : '#1e1750';
      for (var hn = -2; hn <= 2; hn++) {
        var hx = hn * 33, hh = 70 - Math.abs(hn) * 14;
        var hSway = Math.sin(t * 1.6 + hn) * 2.2;
        ctx.beginPath();
        ctx.moveTo(hx - 12, -bh + 26);
        ctx.quadraticCurveTo(hx + hn * 8 + hSway, -bh + 26 - hh, hx + hn * 16 + hSway, -bh + 12 - hh);
        ctx.quadraticCurveTo(hx + 7, -bh + 26 - hh * 0.42, hx + 12, -bh + 26);
        ctx.closePath(); ctx.fill();
      }
      // olhos: fileiras que abrem conforme a fase (presença crescente)
      var eyeCol = stun ? 'rgba(255,214,130,0.95)'
        : telegraph ? 'rgba(255,110,84,0.98)' : 'rgba(255,224,138,0.96)';
      glowEyes(ctx, 0, -bh + 58, 27, 8.6, eyeCol, t, e.seed, eyeIntensity, telegraph);
      if (phase >= 2) {
        glowEyes(ctx, 0, -bh + 92, 16, 4.8, 'rgba(255,138,106,0.92)', t, e.seed + 3, eyeIntensity * 0.8);
      }
      if (phase >= 3) {
        glowEyes(ctx, -52, -bh + 74, 9, 3.6, 'rgba(184,166,255,0.9)', t, e.seed + 6, eyeIntensity * 0.7);
        glowEyes(ctx, 52, -bh + 74, 9, 3.6, 'rgba(184,166,255,0.9)', t, e.seed + 9, eyeIntensity * 0.7);
        glowEyes(ctx, 0, -bh + 122, 11, 3.2, 'rgba(143,216,255,0.88)', t, e.seed + 12, eyeIntensity * 0.6);
      }
      // boca que imita vozes: abre com opts.mouth ou sozinha; vozes visuais
      var mouth = opts.mouth == null
        ? (state === 'summon' || telegraph ? 0.75 + Math.sin(t * 9) * 0.2
          : 0.34 + Math.sin(t * 1.35) * 0.20)
        : clamp(opts.mouth, 0, 1);
      if (stun) mouth *= 0.35;
      var mouthY = -bh + 148;
      var mw = 36 + mouth * 19, mh = 8 + mouth * 46;
      drawGlow(ctx, 0, mouthY, mw * 2.3, 'rgba(255,178,92,0.85)', (0.35 + mouth * 0.6) * alpha);
      var mg = ctx.createRadialGradient(0, mouthY, 2, 0, mouthY, mw);
      mg.addColorStop(0, 'rgba(255,214,140,' + (0.75 + mouth * 0.25) + ')');
      mg.addColorStop(0.55, 'rgba(168,72,58,0.72)');
      mg.addColorStop(1, 'rgba(18,8,28,0.92)');
      ctx.fillStyle = mg;
      ellipse(ctx, 0, mouthY, mw, mh); ctx.fill();
      ctx.fillStyle = 'rgba(242,240,255,0.94)'; // dentes superiores e inferiores
      for (var td = 0; td < 7; td++) {
        var tx = -mw * 0.78 + td * (mw * 1.56 / 6);
        var tLen = 9 + mouth * 9 - Math.abs(td - 3) * 1.6;
        ctx.beginPath();
        ctx.moveTo(tx - 4.4, mouthY - mh * 0.74);
        ctx.lineTo(tx, mouthY - mh * 0.74 + tLen);
        ctx.lineTo(tx + 4.4, mouthY - mh * 0.74);
        ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(tx - 3.8, mouthY + mh * 0.74);
        ctx.lineTo(tx, mouthY + mh * 0.74 - tLen * 0.72);
        ctx.lineTo(tx + 3.8, mouthY + mh * 0.74);
        ctx.closePath(); ctx.fill();
      }
      // anéis de voz + bocas menores ecoando nas laterais (fase 3)
      ctx.save();
      for (var vr = 0; vr < 3; vr++) {
        var vc = (t * 0.5 + vr / 3) % 1;
        ctx.strokeStyle = 'rgba(255,224,155,' + (1 - vc) * 0.34 * (0.35 + mouth) + ')';
        ctx.lineWidth = 2.2;
        ellipse(ctx, 0, mouthY, 44 + vc * 150, (44 + vc * 150) * 0.62);
        ctx.stroke();
      }
      ctx.restore();
      if (phase >= 3) {
        [-78, 78].forEach(function (mx2, mi) {
          var mm = 0.3 + Math.abs(Math.sin(t * 2.6 + mi * 2.4)) * 0.55;
          ctx.fillStyle = 'rgba(20,12,40,0.9)';
          ellipse(ctx, mx2, mouthY + 26, 13 + mm * 6, 4 + mm * 11); ctx.fill();
          ctx.fillStyle = 'rgba(255,205,130,' + (0.4 + mm * 0.5) + ')';
          ellipse(ctx, mx2, mouthY + 26, 7 + mm * 4, 2.4 + mm * 6); ctx.fill();
        });
      }
      if (opts.shield) { // bolha de escudo hexagonal cintilante
        ctx.save();
        ctx.strokeStyle = 'rgba(168,144,255,' + (0.5 + Math.sin(t * 5.2) * 0.22) + ')';
        ctx.lineWidth = 3.2;
        ellipse(ctx, 0, -bh * 0.52, bw * 0.72, bh * 0.56); ctx.stroke();
        ctx.strokeStyle = 'rgba(210,198,255,0.30)'; ctx.lineWidth = 1.6;
        for (var hex = 0; hex < 6; hex++) {
          var ha = hex / 6 * TAU + t * 0.24;
          var hx2 = Math.cos(ha) * bw * 0.72, hy2 = -bh * 0.52 + Math.sin(ha) * bh * 0.56;
          ctx.beginPath();
          for (var hs2 = 0; hs2 < 6; hs2++) {
            var hAng = hs2 / 6 * TAU;
            var px2 = hx2 + Math.cos(hAng) * 17, py2 = hy2 + Math.sin(hAng) * 17;
            if (hs2 === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
          }
          ctx.closePath(); ctx.stroke();
        }
        ctx.restore();
      }
    }
    if (stun) { // estrelinhas orbitando a cabeça
      ctx.save();
      ctx.fillStyle = '#ffd98a';
      for (var st2 = 0; st2 < 3; st2++) {
        var sa = t * 3.4 + st2 * TAU / 3;
        var sx3 = Math.cos(sa) * bw * 0.34;
        var sy3 = -bh - 16 + Math.sin(sa) * 9;
        ctx.globalAlpha = alpha * (0.55 + 0.45 * Math.sin(sa));
        ctx.beginPath();
        ctx.moveTo(sx3, sy3 - 8); ctx.quadraticCurveTo(sx3, sy3, sx3 + 8, sy3);
        ctx.quadraticCurveTo(sx3, sy3, sx3, sy3 + 8);
        ctx.quadraticCurveTo(sx3, sy3, sx3 - 8, sy3);
        ctx.quadraticCurveTo(sx3, sy3, sx3, sy3 - 8);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
    // dissolução: partículas subindo enquanto o corpo some
    if (dissolve > 0 && dissolve < 1) {
      for (var dp = 0; dp < 3; dp++) {
        spawn(fxPool, {
          kind: dp ? 'fumaca' : 'estrelas',
          x: x + (Math.random() - 0.5) * bw * scale,
          y: y - Math.random() * bh * scale * (1 - dissolve * 0.5),
          vx: (Math.random() - 0.5) * 30, vy: -46 - Math.random() * 60,
          life: 0, ttl: 0.8 + Math.random() * 0.7,
          size: 3 + Math.random() * 5, rot: 0, vr: 2, seed: Math.random() * 9
        });
      }
    }
    // barra de vida (só quando sabemos a fração e ela não está cheia)
    var frac = null;
    if (hp != null) frac = hp <= 1 ? hp : (opts.maxHp ? hp / opts.maxHp : null);
    if (frac != null && frac < 1 && frac > 0 && opts.hpBar !== false) {
      var bw2 = kind === 'chefao' ? 196 : 78;
      var by = y - (bh + (kind === 'chefao' ? 66 : 30)) * scale + hover;
      ctx.save();
      ctx.fillStyle = 'rgba(6,8,20,0.68)'; rr(ctx, x - bw2 / 2, by, bw2, 8.5, 4.2); ctx.fill();
      var grad = ctx.createLinearGradient(x - bw2 / 2, 0, x + bw2 / 2, 0);
      grad.addColorStop(0, frac > 0.35 ? '#8a6fe0' : '#e05a4a');
      grad.addColorStop(1, frac > 0.35 ? '#cdb8ff' : '#ff9a7a');
      ctx.fillStyle = grad;
      rr(ctx, x - bw2 / 2 + 1.6, by + 1.6, (bw2 - 3.2) * clamp(frac, 0, 1), 5.3, 2.6); ctx.fill();
      ctx.restore();
    }
    return { state: state, dissolve: dissolve };
  }

  /* ================= efeitos desenháveis ================= */
  // Fagulha (projétil de luz) com rastro. opts:{angle|vx,vy, scale, id, hue}
  function drawSpark(ctx, x, y, t, opts) {
    opts = opts || {}; t = t || 0;
    var e = getEnt('spark:' + (opts.id || 'solo'));
    var dt = entDt(e);
    var s = opts.scale || 1;
    var ang = opts.angle != null ? opts.angle
      : (opts.vx || opts.vy) ? Math.atan2(opts.vy || 0, opts.vx || 1) : 0;
    e.trail.push({ x: x, y: y, life: 0 });
    if (e.trail.length > 16) e.trail.shift();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = e.trail.length - 1; i >= 0; i--) {
      var p = e.trail[i];
      p.life += dt;
      if (p.life > 0.26) { e.trail.splice(i, 1); continue; }
      var u = 1 - p.life / 0.26;
      ctx.globalAlpha = u * 0.5;
      ctx.fillStyle = i % 2 ? '#ffb84d' : '#ffe9a8';
      ellipse(ctx, p.x, p.y, (2 + u * 5.5) * s, (2 + u * 5.5) * s); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawGlow(ctx, x, y, 34 * s, 'rgba(255,196,100,0.9)', 0.9);
    // núcleo alongado na direção do voo, pulsando
    ctx.translate(x, y); ctx.rotate(ang);
    var pulse = 1 + Math.sin(t * 34) * 0.14;
    ctx.fillStyle = '#fff3cf';
    ellipse(ctx, 0, 0, 10.5 * s * pulse, 5.2 * s); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ellipse(ctx, -3 * s, 0, 7 * s, 3.6 * s); ctx.fill();
    // línguas de chama para trás
    ctx.fillStyle = 'rgba(255,150,60,0.75)';
    for (var fl = -1; fl <= 1; fl++) {
      var flen = (17 + Math.sin(t * 29 + fl * 2.2) * 5) * s;
      ctx.beginPath();
      ctx.moveTo(-4 * s, fl * 3.4 * s);
      ctx.quadraticCurveTo(-flen * 0.6, fl * 5.2 * s, -flen, fl * 2.2 * s);
      ctx.quadraticCurveTo(-flen * 0.55, fl * 1.2 * s, -4 * s, fl * 0.8 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    if (Math.random() < 0.65) { // fagulhas se soltando
      spawn(fxPool, {
        kind: 'fagulhas', x: x, y: y,
        vx: -Math.cos(ang) * 60 + (Math.random() - 0.5) * 70,
        vy: -Math.sin(ang) * 60 + (Math.random() - 0.5) * 70,
        life: 0, ttl: 0.4 + Math.random() * 0.3, size: 1.8,
        rot: 0, vr: 0, seed: Math.random() * 9
      });
    }
  }
  // Clarão: anel de luz expansivo. progress 0..1; opts:{maxR, color}
  function drawClarao(ctx, x, y, progress, t, opts) {
    opts = opts || {}; t = t || 0;
    var u = clamp(progress == null ? 0.5 : progress, 0, 1);
    var maxR = opts.maxR || 230;
    var r = easeOut(u) * maxR;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (u < 0.22) { // clarão central inicial
      drawGlow(ctx, x, y, maxR * (0.35 + u), 'rgba(255,240,205,0.95)', (1 - u / 0.22) * 0.95);
    }
    for (var ring = 0; ring < 3; ring++) {
      var ru = clamp(u * 1.25 - ring * 0.13, 0, 1);
      if (ru <= 0) continue;
      var rr2 = easeOut(ru) * maxR * (1 - ring * 0.16);
      ctx.strokeStyle = 'rgba(255,' + (226 - ring * 26) + ',' + (160 - ring * 30) + ','
        + (1 - ru) * (0.9 - ring * 0.22) + ')';
      ctx.lineWidth = (9 - ring * 2.4) * (1 - ru * 0.55);
      ellipse(ctx, x, y, rr2, rr2 * 0.94); ctx.stroke();
    }
    // raios radiais
    ctx.lineCap = 'round';
    for (var ray = 0; ray < 12; ray++) {
      var ra = ray / 12 * TAU + 0.22;
      var r0 = r * 0.72, r1 = r * (1.02 + rnd(ray * 3.3) * 0.24);
      ctx.strokeStyle = 'rgba(255,236,190,' + (1 - u) * 0.75 + ')';
      ctx.lineWidth = 3.4 * (1 - u) + 0.6;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(ra) * r0, y + Math.sin(ra) * r0 * 0.94);
      ctx.lineTo(x + Math.cos(ra) * r1, y + Math.sin(ra) * r1 * 0.94);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Disco das sete marcas. opts:{angle (rad do anel), lit 0..7, active, scale}
  var MARKS = ['sol', 'lua', 'estrela', 'folha', 'onda', 'chama', 'olho'];
  function drawMark(ctx, kind, x, y, s, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color; ctx.fillStyle = color;
    ctx.lineWidth = 2.1 * s; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (kind === 'sol') {
      ellipse(ctx, 0, 0, 4.6 * s, 4.6 * s); ctx.stroke();
      for (var i = 0; i < 8; i++) {
        var a = i / 8 * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 6.4 * s, Math.sin(a) * 6.4 * s);
        ctx.lineTo(Math.cos(a) * 9.4 * s, Math.sin(a) * 9.4 * s);
        ctx.stroke();
      }
    } else if (kind === 'lua') {
      ctx.beginPath();
      ctx.arc(0, 0, 7.6 * s, Math.PI * 0.32, Math.PI * 1.68);
      ctx.quadraticCurveTo(4.6 * s, 0, Math.cos(Math.PI * 0.32) * 7.6 * s,
        Math.sin(Math.PI * 0.32) * 7.6 * s);
      ctx.fill();
    } else if (kind === 'estrela') {
      ctx.beginPath();
      for (var p = 0; p < 10; p++) {
        var pa = p / 10 * TAU - Math.PI / 2;
        var pr = (p % 2 ? 4 : 9.2) * s;
        if (p === 0) ctx.moveTo(Math.cos(pa) * pr, Math.sin(pa) * pr);
        else ctx.lineTo(Math.cos(pa) * pr, Math.sin(pa) * pr);
      }
      ctx.closePath(); ctx.fill();
    } else if (kind === 'folha') {
      ctx.beginPath();
      ctx.moveTo(-6 * s, 7 * s);
      ctx.quadraticCurveTo(-7 * s, -6 * s, 7 * s, -8 * s);
      ctx.quadraticCurveTo(7 * s, 6 * s, -6 * s, 7 * s);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,30,20,0.55)';
      ctx.beginPath(); ctx.moveTo(-5 * s, 6 * s);
      ctx.quadraticCurveTo(0, 0, 6 * s, -6.4 * s); ctx.stroke();
    } else if (kind === 'onda') {
      for (var wv = -1; wv <= 1; wv++) {
        ctx.beginPath();
        for (var wx = -9; wx <= 9; wx += 3) {
          var wy = wv * 4.6 * s + Math.sin(wx * 0.55) * 2.2 * s;
          if (wx === -9) ctx.moveTo(wx * s, wy); else ctx.lineTo(wx * s, wy);
        }
        ctx.stroke();
      }
    } else if (kind === 'chama') {
      ctx.beginPath();
      ctx.moveTo(0, -10 * s);
      ctx.bezierCurveTo(6 * s, -3 * s, 7.4 * s, 2 * s, 4.6 * s, 6.4 * s);
      ctx.quadraticCurveTo(0, 10 * s, -4.6 * s, 6.4 * s);
      ctx.bezierCurveTo(-7.4 * s, 2 * s, -5 * s, -3.4 * s, 0, -10 * s);
      ctx.fill();
    } else { // olho
      ctx.beginPath();
      ctx.moveTo(-10 * s, 0);
      ctx.quadraticCurveTo(0, -8.4 * s, 10 * s, 0);
      ctx.quadraticCurveTo(0, 8.4 * s, -10 * s, 0);
      ctx.stroke();
      ellipse(ctx, 0, 0, 3.4 * s, 3.4 * s); ctx.fill();
    }
    ctx.restore();
  }
  function drawDisco(ctx, x, y, r, t, opts) {
    opts = opts || {}; t = t || 0;
    r = r || 86;
    var angle = opts.angle || 0;
    var lit = opts.lit == null ? 0 : clamp(opts.lit, 0, 7);
    var active = !!opts.active || lit >= 7;
    if (active) drawGlow(ctx, x, y, r * 1.9, 'rgba(255,205,120,0.8)',
      0.55 + Math.sin(t * 3.2) * 0.14);
    ctx.save();
    ctx.translate(x, y);
    // base de pedra com veios
    var stone = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.2, 0, 0, r);
    stone.addColorStop(0, '#5c5570'); stone.addColorStop(0.7, '#3d3852'); stone.addColorStop(1, '#28243e');
    ctx.fillStyle = stone;
    ellipse(ctx, 0, 0, r, r); ctx.fill();
    ctx.strokeStyle = 'rgba(232,201,138,0.65)'; ctx.lineWidth = 2.6;
    ellipse(ctx, 0, 0, r - 2, r - 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.6;
    ellipse(ctx, 0, 0, r * 0.80, r * 0.80); ctx.stroke();
    ellipse(ctx, 0, 0, r * 0.40, r * 0.40); ctx.stroke();
    // anel giratório com as sete marcas
    ctx.save();
    ctx.rotate(angle);
    for (var i = 0; i < 7; i++) {
      var a = i / 7 * TAU - Math.PI / 2;
      var mx = Math.cos(a) * r * 0.60, my = Math.sin(a) * r * 0.60;
      var isLit = i < lit;
      var pulse = isLit ? 0.8 + Math.sin(t * 4 + i * 1.3) * 0.2 : 0;
      ctx.fillStyle = isLit ? 'rgba(255,205,120,0.30)' : 'rgba(12,10,26,0.55)';
      ellipse(ctx, mx, my, r * 0.155, r * 0.155); ctx.fill();
      ctx.strokeStyle = isLit ? 'rgba(255,220,150,0.95)' : 'rgba(190,180,220,0.4)';
      ctx.lineWidth = 1.8;
      ellipse(ctx, mx, my, r * 0.155, r * 0.155); ctx.stroke();
      if (isLit) drawGlow(ctx, mx, my, r * 0.30, 'rgba(255,205,120,0.85)', 0.65 * pulse);
      drawMark(ctx, MARKS[i], mx, my, r / 86,
        isLit ? '#ffe6ae' : 'rgba(205,196,232,0.75)');
      // entalhe entre marcas
      var na = a + TAU / 14;
      ctx.strokeStyle = 'rgba(232,201,138,0.5)'; ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(na) * r * 0.80, Math.sin(na) * r * 0.80);
      ctx.lineTo(Math.cos(na) * r * 0.92, Math.sin(na) * r * 0.92);
      ctx.stroke();
    }
    ctx.restore();
    // centro: chama gravada que acende com as marcas
    var centerGlow = lit / 7;
    if (centerGlow > 0) {
      drawFlame(ctx, 0, r * 0.20, (r / 86) * (0.34 + centerGlow * 0.5), t,
        { glow: 0.5 + centerGlow });
    } else {
      drawMark(ctx, 'chama', 0, 0, r / 62, 'rgba(205,196,232,0.6)');
    }
    // ponteiro fixo no topo (onde a marca deve parar)
    ctx.fillStyle = '#e8c98a';
    ctx.beginPath();
    ctx.moveTo(-8, -r - 4); ctx.lineTo(8, -r - 4); ctx.lineTo(0, -r + 13);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Portal / Limiar distorcido. opts:{open 0..1, cold, alpha}
  function drawPortal(ctx, x, y, r, t, opts) {
    opts = opts || {}; t = t || 0;
    r = r || 110;
    var open = opts.open == null ? 1 : clamp(opts.open, 0, 1);
    var cold = opts.cold !== false;
    var alpha = opts.alpha == null ? 1 : opts.alpha;
    ctx.save();
    ctx.globalAlpha = alpha;
    drawGlow(ctx, x, y, r * 1.55 * open,
      cold ? 'rgba(120,180,255,0.75)' : 'rgba(255,205,120,0.8)', 0.6);
    // interior: redemoinho
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.80 * open, r * open, 0, 0, TAU); ctx.clip();
    var inner = ctx.createRadialGradient(x, y, 4, x, y, r);
    inner.addColorStop(0, cold ? 'rgba(225,243,255,0.95)' : 'rgba(255,244,214,0.95)');
    inner.addColorStop(0.4, cold ? 'rgba(120,180,240,0.75)' : 'rgba(255,196,110,0.75)');
    inner.addColorStop(1, cold ? 'rgba(24,44,96,0.92)' : 'rgba(90,52,26,0.92)');
    ctx.fillStyle = inner;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'lighter';
    for (var arm = 0; arm < 3; arm++) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.30 - arm * 0.07) + ')';
      ctx.lineWidth = 5 - arm;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (var s = 0; s <= 26; s++) {
        var u = s / 26;
        var a = arm * TAU / 3 + u * 4.6 - t * 1.9;
        var rad = u * r * 0.92;
        var px = x + Math.cos(a) * rad * 0.80, py = y + Math.sin(a) * rad;
        if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
    // anéis distorcidos por ondas (a borda "respira" e treme)
    for (var ring = 0; ring < 3; ring++) {
      ctx.beginPath();
      var baseR = r * (0.86 + ring * 0.13) * open;
      for (var s2 = 0; s2 <= 44; s2++) {
        var a2 = s2 / 44 * TAU;
        var wob = 1 + Math.sin(a2 * 5 + t * 3.4 + ring * 1.7) * 0.035
          + Math.sin(a2 * 9 - t * 5.1) * 0.022;
        var px2 = x + Math.cos(a2) * baseR * 0.82 * wob;
        var py2 = y + Math.sin(a2) * baseR * wob;
        if (s2 === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
      }
      ctx.closePath();
      ctx.strokeStyle = cold
        ? 'rgba(185,226,255,' + (0.85 - ring * 0.24) + ')'
        : 'rgba(255,226,170,' + (0.85 - ring * 0.24) + ')';
      ctx.lineWidth = 3.4 - ring * 0.9;
      ctx.stroke();
    }
    // partículas espiralando para dentro
    ctx.globalCompositeOperation = 'lighter';
    for (var p = 0; p < 22; p++) {
      var cyc = (t * 0.42 + rnd(p * 3.9)) % 1;
      var pa = rnd(p * 7.1) * TAU + cyc * 5.2 + t * 0.7;
      var prad = (1 - cyc) * r * 1.35 * open;
      var px3 = x + Math.cos(pa) * prad * 0.82, py3 = y + Math.sin(pa) * prad;
      ctx.globalAlpha = alpha * Math.sin(cyc * Math.PI) * 0.9;
      ctx.fillStyle = cold ? '#cfe9ff' : '#ffe9b8';
      ellipse(ctx, px3, py3, 2.1, 2.1); ctx.fill();
    }
    ctx.restore();
  }

  /* ================= poço do largo (v3) =================
   * Escolha: usar o poço DA PINTURA como interativo. Ele já é o elemento mais
   * bonito da cena (pedra, telha, sarilho); qualquer redesenho procedural ao
   * lado vira duplicação — era o problema (poço simples em x=470 sobre a
   * banca, com o pintado em x≈366). Aqui só entram corda + balde animados
   * ancorados no sarilho pintado, com destaque discreto na boca quando a
   * interação está ativa. A âncora usa a MESMA transformada da pintura
   * principal na projeção fixa da câmera v3 (cam=0, sem Ken Burns — igual
   * ao drawPainting), então o balde acompanha o fundo pixel a pixel e
   * nunca escorrega em relação aos pés/interação (x=366).
   * Âncoras medidas na pintura (u,v): sarilho (0.436,0.498), boca (0.443,0.600).
   * opts:{bucketUp:0..1, swing, active, camX, groundY}
   * Retorna {x,y,winchX,winchY} da boca, ou false se a pintura não carregou
   * (o chamador usa o desenho de reserva). */
  var WELL_UV = { winch: [0.436, 0.498], mouth: [0.443, 0.600] };
  function drawWellOverlay(ctx, t, opts) {
    opts = opts || {};
    var im = img(PATHS.largo);
    if (!ready(im)) return false;
    t = t || 0;
    var groundY = opts.groundY == null ? GROUND : opts.groundY;
    /* projeção fixa v3: principal do drawPainting é cam=0/sem Ken Burns;
       opts.kenBurns só se o chamador também ligou na pintura (menu). */
    var breathe = opts.kenBurns ? 1 + Math.sin(t * 0.11) * 0.004 : 1;
    var tr = paintingTransform(im, groundY, 0, breathe);
    var winch = [tr.dx + WELL_UV.winch[0] * tr.dw, tr.dy + WELL_UV.winch[1] * tr.dh];
    var mouth = [tr.dx + WELL_UV.mouth[0] * tr.dw, tr.dy + WELL_UV.mouth[1] * tr.dh];
    var up = clamp(opts.bucketUp || 0, 0, 1);
    var swing = opts.swing || 0;
    var s = tr.scale; // px de tela por px da pintura (~1.16)
    // balde: dentro da boca (up=0) → encostado no sarilho (up=1)
    var bucketY = lerp(mouth[1] + 4 * s, winch[1] + 30 * s, easeInOut(up));
    var bucketX = mouth[0] + Math.sin(swing) * (mouth[1] - bucketY + 30) * 0.5;
    ctx.save();
    // destaque discreto: respiro de luz na boca só quando dá p/ interagir
    if (opts.active) {
      var pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
      drawGlow(ctx, mouth[0], mouth[1] - 6 * s, 52 * s,
        'rgba(150,210,255,0.75)', 0.09 + pulse * 0.08);
      ctx.strokeStyle = 'rgba(190,228,255,' + (0.18 + pulse * 0.20) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(mouth[0], mouth[1] - 2 * s, (28 + pulse * 4) * s, (7.5 + pulse * 1.3) * s,
        0, 0, TAU);
      ctx.stroke();
      for (var sp = 0; sp < 3; sp++) {
        var sa = t * 1.9 + sp * 2.1;
        ctx.fillStyle = 'rgba(220,242,255,' + (0.35 + pulse * 0.45) + ')';
        ellipse(ctx, mouth[0] + Math.cos(sa) * 30 * s,
          mouth[1] - 12 * s + Math.sin(sa) * 7 * s, 1.9, 1.9);
        ctx.fill();
      }
    }
    // água escura na boca com ondulação (só o brilho; a pedra é da pintura)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(mouth[0], mouth[1] - 1 * s, 27 * s, 7 * s, 0, 0, TAU);
    ctx.clip();
    ctx.fillStyle = 'rgba(16,26,40,0.38)';
    ctx.fillRect(mouth[0] - 34 * s, mouth[1] - 10 * s, 68 * s, 20 * s);
    for (var wv = 0; wv < 3; wv++) {
      var ph = (t * 0.5 + wv / 3) % 1;
      ctx.strokeStyle = 'rgba(140,200,240,' + (1 - ph) * 0.5 + ')';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(mouth[0], mouth[1] - 1 * s, (7 + ph * 27) * s, (2 + ph * 6.5) * s,
        0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    /* corda + balde recortados na linha da boca: descendo, o balde some
     * ATRÁS da parede de pedra pintada em vez de flutuar na frente dela. */
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, mouth[1] + 7 * s);
    ctx.clip();
    // voltas da corda no sarilho (giram conforme o balde sobe)
    ctx.strokeStyle = 'rgba(160,132,92,0.55)'; ctx.lineWidth = 2.1 * s;
    for (var wrap = 0; wrap < 3; wrap++) {
      var wx = winch[0] + (wrap - 1) * 7 * s + Math.sin(up * 9 + wrap) * 1.2 * s;
      ctx.beginPath();
      ctx.ellipse(wx, winch[1], 3.0 * s, 9.5 * s, 0, 0, TAU);
      ctx.stroke();
    }
    // corda com leve catenária até a alça do balde
    var handleY = bucketY - 17 * s;
    ctx.strokeStyle = '#c9b48a'; ctx.lineWidth = 3 * s; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(winch[0], winch[1] + 8 * s);
    ctx.quadraticCurveTo(
      (winch[0] + bucketX) / 2 + Math.sin(swing) * 10 * s,
      (winch[1] + handleY) / 2,
      bucketX, handleY);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,96,64,0.65)'; ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(winch[0] + 1.6 * s, winch[1] + 8 * s);
    ctx.quadraticCurveTo(
      (winch[0] + bucketX) / 2 + Math.sin(swing) * 10 * s + 1.6 * s,
      (winch[1] + handleY) / 2,
      bucketX + 1.6 * s, handleY);
    ctx.stroke();
    // balde de madeira com aros, no estilo/ escala da pintura
    ctx.save();
    ctx.translate(bucketX, bucketY);
    ctx.rotate(swing * 0.65);
    ctx.strokeStyle = '#5d4630'; ctx.lineWidth = 2.8 * s;
    ctx.beginPath();
    ctx.arc(0, -8 * s, 15 * s, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();
    var wood = ctx.createLinearGradient(-17 * s, 0, 17 * s, 0);
    wood.addColorStop(0, '#6e4e30'); wood.addColorStop(0.45, '#94703f');
    wood.addColorStop(1, '#5d4026');
    ctx.fillStyle = wood;
    ctx.beginPath();
    ctx.moveTo(-17 * s, -9 * s); ctx.lineTo(17 * s, -9 * s);
    ctx.lineTo(13.5 * s, 15 * s); ctx.lineTo(-13.5 * s, 15 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(80,54,30,0.55)'; ctx.lineWidth = 1.6 * s;
    [-9, -3, 3, 9].forEach(function (plank) {
      ctx.beginPath();
      ctx.moveTo(plank * 1.55 * s, -8.6 * s);
      ctx.lineTo(plank * 1.28 * s, 14.6 * s);
      ctx.stroke();
    });
    ctx.fillStyle = '#4c4238'; // aros de ferro
    rr(ctx, -17.6 * s, -10.6 * s, 35.2 * s, 4.4 * s, 2 * s); ctx.fill();
    rr(ctx, -15.4 * s, 4.6 * s, 30.8 * s, 4 * s, 2 * s); ctx.fill();
    ctx.fillStyle = 'rgba(255,235,200,0.35)';
    rr(ctx, -17.6 * s, -10.6 * s, 35.2 * s, 1.6 * s, 0.8 * s); ctx.fill();
    if (up > 0.22) { // água até a boca, balançando
      var wob = Math.sin(t * 4.2 + swing * 6) * 1.1 * s;
      ctx.fillStyle = 'rgba(96,150,190,0.95)';
      ctx.beginPath();
      ctx.ellipse(wob * 0.4, -9.4 * s, 15.6 * s, (3.6 + Math.sin(t * 3.4) * 0.5) * s,
        swing * 0.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(210,235,250,0.85)';
      ctx.beginPath();
      ctx.ellipse(-5 * s + wob, -10.4 * s, 5.5 * s, 1.7 * s, 0, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(24,20,16,0.85)'; // interior escuro do balde vazio
      ctx.beginPath();
      ctx.ellipse(0, -9.4 * s, 15.6 * s, 3.8 * s, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore(); // fim do recorte da boca
    // gotas pingando do balde cheio (na frente da pedra)
    if (up > 0.5) {
      ctx.fillStyle = 'rgba(160,215,250,0.85)';
      for (var dr = 0; dr < 3; dr++) {
        var cyc = (t * 0.95 + dr / 3) % 1;
        ellipse(ctx, bucketX - 10 * s + dr * 10 * s,
          bucketY + 17 * s + cyc * 40 * s, 1.8, 2.9);
        ctx.fill();
      }
    }
    ctx.restore();
    return { x: mouth[0], y: mouth[1], winchX: winch[0], winchY: winch[1] };
  }


  /* ================= retratos de diálogo =================
   * drawPortrait(ctx, who, x, y, s, t, opts) — (x,y) centro, s = diâmetro px
   * (ou escala se s<=4 → s*92). who: elian|tomas|marta|lucia|chamador|piu
   * opts:{talking, mood: feliz|triste|medo|raiva|surpreso|neutro, look:-1..1,
   *       frame:false p/ sem moldura} */
  /* Retrato a partir do SPRITE de cena (v3): o retrato procedural do Elian
   * (cabelo escuro espetado, rosto adulto) não combinava com o personagem em
   * cena (sprite chibi de cabelo castanho-claro ondulado). Recortar cabeça/
   * ombros do próprio atlas garante o mesmo personagem — inclusive piscar
   * (quadros 3/4) e o cachecol por cima do pescoço, como em cena. Idem Tomás.
   * Sem sprite carregado, cai no retrato procedural abaixo. */
  function spritePortrait(ctx, who, d, u, t, talking, look, blink) {
    if (who === 'elian') {
      var atlas = img(PATHS.boy);
      if (!ready(atlas)) return false;
      var f = blink > 0.35 ? 4 : talking ? (Math.floor(t * 5) % 2) : 0;
      var w = d * 1.06, h = w * 154 / 132;
      var dx = -w / 2 + look * 2.5 * u, dy = -d / 2 - 4 * u;
      ctx.drawImage(atlas, f * 229 + 48, 0, 132, 154, dx, dy, w, h);
      // cachecol: volta no pescoço + pontinha, igual ao de cena
      var neckY = dy + h * 104 / 154;
      ctx.fillStyle = '#a83c2a';
      ctx.beginPath();
      ctx.moveTo(6 * u, neckY + 3 * u);
      ctx.quadraticCurveTo(15 * u, neckY + 12 * u, 13.5 * u, neckY + 27 * u);
      ctx.lineTo(4.5 * u, neckY + 28 * u);
      ctx.quadraticCurveTo(3 * u, neckY + 14 * u, 0, neckY + 5 * u);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(243,223,186,0.9)'; ctx.lineWidth = 2.2 * u;
      ctx.beginPath();
      ctx.moveTo(5.4 * u, neckY + 23.5 * u); ctx.lineTo(13.6 * u, neckY + 22.6 * u);
      ctx.stroke();
      ctx.fillStyle = '#8c2f20';
      ellipse(ctx, look * 2.5 * u, neckY + 3.4 * u, 16.5 * u, 7.6 * u, 0.08); ctx.fill();
      ctx.fillStyle = '#b5462f';
      ellipse(ctx, look * 2.5 * u, neckY + 1.2 * u, 16.5 * u, 7.4 * u, 0.08); ctx.fill();
      ctx.fillStyle = 'rgba(255,214,170,0.5)';
      ellipse(ctx, look * 2.5 * u - 2 * u, neckY - 2.2 * u, 13 * u, 3 * u, 0.08); ctx.fill();
      return true;
    }
    if (who === 'tomas') {
      var avo = img(PATHS.grandpa);
      if (!ready(avo)) return false;
      var f2 = talking && Math.sin(t * 2.2) > 0.55 ? 3 : 0;
      var w2 = d * 1.02, h2 = w2 * 88 / 68;
      ctx.save();
      ctx.translate(look * 2 * u, 0);
      ctx.scale(-1, 1); // sprite olha p/ esquerda; retrato olha p/ o texto
      ctx.drawImage(avo, f2 * 180 + 53, 0, 68, 88, -w2 / 2, -d * 0.60, w2, h2);
      ctx.restore();
      return true;
    }
    return false;
  }
  function drawPortrait(ctx, who, x, y, s, t, opts) {
    opts = opts || {}; t = t || 0;
    who = String(who || 'elian').toLowerCase()
      .replace('tomás', 'tomas').replace('lúcia', 'lucia').replace('avo', 'tomas')
      .replace('avô', 'tomas').replace('menino', 'elian').replace('boss', 'chamador');
    /* nomes de exibição do diálogo -> id do retrato (v3 integração) */
    if (/chamador|voz/.test(who)) who = 'chamador';
    else if (/marta/.test(who)) who = 'marta';
    else if (/tomas/.test(who)) who = 'tomas';
    else if (/lucia/.test(who)) who = 'lucia';
    else if (/piu/.test(who)) who = 'piu';
    else if (/elian/.test(who)) who = 'elian';
    var d = s == null ? 92 : s <= 4 ? s * 92 : s;
    var r = d / 2, u = d / 92;
    var mood = opts.mood || 'neutro';
    var talking = !!opts.talking;
    var look = clamp(opts.look || 0, -1, 1);
    var blink = blinkAmount(t, who.length * 0.7);
    var bob = Math.sin(t * 2.1) * 1.1 * u;
    var mouthOpen = talking ? 0.35 + Math.abs(Math.sin(t * 12.6)) * 0.65 : 0;

    ctx.save();
    ctx.translate(x, y);
    // fundo + moldura
    if (opts.frame !== false) {
      var bg = ctx.createRadialGradient(0, -r * 0.35, r * 0.2, 0, 0, r);
      if (who === 'chamador') { bg.addColorStop(0, '#2c2158'); bg.addColorStop(1, '#0c0824'); }
      else if (who === 'lucia') { bg.addColorStop(0, '#f7ead2'); bg.addColorStop(1, '#cbb4c9'); }
      else if (who === 'piu') { bg.addColorStop(0, '#cfe8f4'); bg.addColorStop(1, '#7fb2cc'); }
      else { bg.addColorStop(0, '#f3dfba'); bg.addColorStop(1, '#c99a63'); }
      ctx.fillStyle = bg;
      ellipse(ctx, 0, 0, r, r); ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.ellipse(0, 0, r, r, 0, 0, TAU); ctx.clip();
    }
    ctx.translate(0, bob);
    var skin = { elian: '#eab07e', tomas: '#e2a878', marta: '#e8ac7c', lucia: '#f0c8a4' }[who] || '#eab07e';
    var skinShade = 'rgba(160,95,60,0.35)';

    function eye(ex, ey, er, iris) {
      ctx.fillStyle = '#fff';
      ellipse(ctx, ex, ey, er * 1.15, er * (1 - blink * 0.9)); ctx.fill();
      if (blink < 0.85) {
        ctx.fillStyle = iris || '#4a2f1c';
        ellipse(ctx, ex + look * er * 0.4, ey + er * 0.08, er * 0.52, er * 0.62 * (1 - blink)); ctx.fill();
        ctx.fillStyle = '#fff';
        ellipse(ctx, ex + look * er * 0.4 + er * 0.2, ey - er * 0.22, er * 0.2, er * 0.2); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(70,44,28,0.8)'; ctx.lineWidth = 1.7 * u; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey + er * 0.12, er * 1.12, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
    function brows(yOff, thick, color) {
      ctx.strokeStyle = color; ctx.lineWidth = thick * u; ctx.lineCap = 'round';
      var raise = mood === 'surpreso' || mood === 'medo' ? -3.4 * u
        : mood === 'raiva' ? 2.2 * u : mood === 'triste' ? -1.2 * u : 0;
      var tilt = mood === 'raiva' ? 3.2 * u : mood === 'triste' ? -2.6 * u : 0;
      ctx.beginPath();
      ctx.moveTo(-19 * u, yOff + raise - tilt * 0.4);
      ctx.quadraticCurveTo(-12 * u, yOff - 2.6 * u + raise, -5 * u, yOff + raise + tilt);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(19 * u, yOff + raise - tilt * 0.4);
      ctx.quadraticCurveTo(12 * u, yOff - 2.6 * u + raise, 5 * u, yOff + raise + tilt);
      ctx.stroke();
    }
    function mouth(my, wdt) {
      ctx.save();
      if (talking || mood === 'surpreso' || mood === 'medo') {
        var open = mood === 'surpreso' || mood === 'medo' ? 0.75 : mouthOpen;
        ctx.fillStyle = '#7a3a34';
        ellipse(ctx, 0, my, wdt * (0.5 + open * 0.26), (1.7 + open * 4.4) * u); ctx.fill();
        ctx.fillStyle = '#c96a62';
        ellipse(ctx, 0, my + (1.3 + open * 2.4) * u, wdt * 0.4, (1.1 + open * 1.8) * u); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(-wdt * 0.46, my - (1.2 + open * 3.2) * u, wdt * 0.92, 2.4 * u);
      } else {
        ctx.strokeStyle = '#9a5a44'; ctx.lineWidth = 2.3 * u; ctx.lineCap = 'round';
        ctx.beginPath();
        if (mood === 'feliz') ctx.arc(0, my - 3.4 * u, wdt, 0.12 * Math.PI, 0.88 * Math.PI);
        else if (mood === 'triste') ctx.arc(0, my + 6.4 * u, wdt * 0.82, 1.14 * Math.PI, 1.86 * Math.PI);
        else if (mood === 'raiva') { ctx.moveTo(-wdt * 0.8, my + 1.6 * u); ctx.lineTo(wdt * 0.8, my - 0.6 * u); }
        else ctx.arc(0, my - 2.2 * u, wdt * 0.9, 0.18 * Math.PI, 0.82 * Math.PI);
        ctx.stroke();
      }
      ctx.restore();
    }
    function cheeks(cy, alpha) {
      ctx.fillStyle = 'rgba(232,130,105,' + alpha + ')';
      ellipse(ctx, -19 * u, cy, 6.4 * u, 4 * u); ctx.fill();
      ellipse(ctx, 19 * u, cy, 6.4 * u, 4 * u); ctx.fill();
    }
    function faceBase(fw, fh, fy) {
      // pescoço + rosto
      ctx.fillStyle = skinShade;
      ctx.fillRect(-7 * u, fy + fh * 0.62, 14 * u, 16 * u);
      ctx.fillStyle = skin;
      ellipse(ctx, 0, fy, fw, fh); ctx.fill();
      ctx.fillStyle = skin; // orelhas
      ellipse(ctx, -fw - 1 * u, fy + 2 * u, 4.4 * u, 6 * u); ctx.fill();
      ellipse(ctx, fw + 1 * u, fy + 2 * u, 4.4 * u, 6 * u); ctx.fill();
      // nariz
      ctx.strokeStyle = 'rgba(160,95,60,0.65)'; ctx.lineWidth = 1.9 * u; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(1.6 * u, fy + 3 * u);
      ctx.quadraticCurveTo(4.4 * u, fy + 8.4 * u, 0.6 * u, fy + 10.4 * u);
      ctx.stroke();
    }

    if (who === 'chamador') {
      // capuz de sombra, olhos e boca de eco
      drawGlow(ctx, 0, 2 * u, r * 0.95, 'rgba(110,84,210,0.8)', 0.6);
      ctx.save(); ctx.translate(0, r * 0.98);
      var cg = ctx.createRadialGradient(0, -r * 0.72, 8, 0, -r * 0.3, r * 1.05);
      cg.addColorStop(0, '#3d3178'); cg.addColorStop(0.5, '#171233'); cg.addColorStop(1, '#0a0720');
      ctx.fillStyle = cg;
      cloakPath(ctx, d * 0.94, d * 1.06, t, 7, { tendrils: 9 });
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,130,240,0.55)'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.restore();
      var eyeCol = mood === 'raiva' ? 'rgba(255,110,84,0.98)' : 'rgba(255,224,138,0.96)';
      glowEyes(ctx, 0, -13 * u, 14.5 * u, 5.4 * u, eyeCol, t, 3,
        mood === 'raiva' ? 1 : 0.35 + mouthOpen * 0.4, mood === 'raiva');
      glowEyes(ctx, 0, 1 * u, 8.5 * u, 3 * u, 'rgba(255,150,100,0.9)', t, 8, 0.3);
      var mm = 0.3 + mouthOpen * 0.7 + (mood === 'raiva' ? 0.25 : 0);
      var mw = (15 + mm * 9) * u, mh = (4 + mm * 17) * u;
      drawGlow(ctx, 0, 19 * u, mw * 2.2, 'rgba(255,178,92,0.85)', 0.4 + mm * 0.5);
      ctx.fillStyle = '#1a0d26';
      ellipse(ctx, 0, 19 * u, mw, mh); ctx.fill();
      ctx.fillStyle = 'rgba(255,205,130,' + (0.55 + mm * 0.4) + ')';
      ellipse(ctx, 0, 19 * u, mw * 0.62, mh * 0.6); ctx.fill();
      ctx.fillStyle = 'rgba(242,240,255,0.95)';
      for (var td = 0; td < 6; td++) {
        var tx = -mw * 0.76 + td * (mw * 1.52 / 5);
        ctx.beginPath();
        ctx.moveTo(tx - 2.8 * u, 19 * u - mh * 0.74);
        ctx.lineTo(tx, 19 * u - mh * 0.74 + (4.5 + mm * 5) * u);
        ctx.lineTo(tx + 2.8 * u, 19 * u - mh * 0.74);
        ctx.closePath(); ctx.fill();
      }
      ctx.save();
      for (var vr = 0; vr < 2; vr++) {
        var vc = (t * 0.55 + vr / 2) % 1;
        ctx.strokeStyle = 'rgba(255,224,155,' + (1 - vc) * 0.4 * (0.3 + mm) + ')';
        ctx.lineWidth = 2;
        ellipse(ctx, 0, 19 * u, (20 + vc * 34) * u, (13 + vc * 22) * u);
        ctx.stroke();
      }
      ctx.restore();
    } else if (who === 'piu') {
      ctx.save();
      ctx.translate(0, 6 * u);
      ctx.scale(2.15 * u, 2.15 * u);
      var fakeE = { seed: 2.2 };
      birdProcedural(ctx, 0, 0, 1, 1, t, 'perch', fakeE, { singing: talking });
      ctx.restore();
    } else if ((who === 'elian' || who === 'tomas') &&
        spritePortrait(ctx, who, d, u, t, talking, look, blink)) {
      /* retrato = sprite de cena (ver spritePortrait) */
    } else if (who === 'elian') {
      // ombros: camisa, colete e cachecol
      ctx.fillStyle = '#e3d3b4';
      ctx.beginPath();
      ctx.moveTo(-30 * u, r); ctx.quadraticCurveTo(-28 * u, 26 * u, -12 * u, 22 * u);
      ctx.lineTo(12 * u, 22 * u); ctx.quadraticCurveTo(28 * u, 26 * u, 30 * u, r);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a5230';
      ctx.beginPath();
      ctx.moveTo(-30 * u, r); ctx.quadraticCurveTo(-28 * u, 26 * u, -12 * u, 22 * u);
      ctx.lineTo(-4 * u, 26 * u); ctx.lineTo(-8 * u, r); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(30 * u, r); ctx.quadraticCurveTo(28 * u, 26 * u, 12 * u, 22 * u);
      ctx.lineTo(4 * u, 26 * u); ctx.lineTo(8 * u, r); ctx.closePath(); ctx.fill();
      faceBase(25 * u, 27 * u, -8 * u);
      // cabelo espetado em tufos
      ctx.fillStyle = '#8a4f2c';
      ctx.beginPath(); ctx.arc(0, -15 * u, 26.5 * u, Math.PI * 0.94, Math.PI * 2.06); ctx.fill();
      for (var tuft = 0; tuft < 7; tuft++) {
        var ta = Math.PI + tuft * (Math.PI / 6);
        var swayT = Math.sin(t * 3.2 + tuft * 1.5) * 1.6 * u;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ta) * 22 * u, -13 * u + Math.sin(ta) * 22 * u);
        ctx.quadraticCurveTo(Math.cos(ta) * 33 * u + swayT, -16 * u + Math.sin(ta) * 33 * u,
          Math.cos(ta + 0.3) * 23 * u, -12 * u + Math.sin(ta + 0.3) * 23 * u);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#a86a3e';
      ellipse(ctx, -13 * u, -27 * u, 10 * u, 6 * u, -0.5); ctx.fill();
      brows(-19 * u, 2.6, '#6e3f22');
      eye(-12 * u, -9 * u, 4.6 * u, '#5a3a22');
      eye(12 * u, -9 * u, 4.6 * u, '#5a3a22');
      cheeks(3 * u, 0.42);
      mouth(9 * u, 7.5 * u);
      // cachecol por cima da gola
      ctx.fillStyle = '#b5462f';
      rr(ctx, -17 * u, 17 * u, 34 * u, 10 * u, 5 * u); ctx.fill();
      ctx.fillStyle = '#c95438';
      rr(ctx, 6 * u, 24 * u, 10 * u, 17 * u, 4 * u); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,170,0.65)'; ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.moveTo(7 * u, 36 * u); ctx.lineTo(15 * u, 36 * u); ctx.stroke();
    } else if (who === 'tomas') {
      ctx.fillStyle = '#55613f';
      ctx.beginPath();
      ctx.moveTo(-32 * u, r); ctx.quadraticCurveTo(-30 * u, 27 * u, -13 * u, 23 * u);
      ctx.lineTo(13 * u, 23 * u); ctx.quadraticCurveTo(30 * u, 27 * u, 32 * u, r);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c9b48a';
      ctx.beginPath();
      ctx.moveTo(-9 * u, 23 * u); ctx.lineTo(0, 38 * u); ctx.lineTo(9 * u, 23 * u);
      ctx.closePath(); ctx.fill();
      faceBase(24 * u, 28 * u, -8 * u);
      // rugas da testa e pés de galinha
      ctx.strokeStyle = 'rgba(160,95,60,0.5)'; ctx.lineWidth = 1.5 * u; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, -24 * u, 15 * u, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -21 * u, 17 * u, Math.PI * 1.22, Math.PI * 1.78); ctx.stroke();
      // cabelo grisalho nas laterais + topo ralo
      ctx.fillStyle = '#d8d2c4';
      ellipse(ctx, -22 * u, -16 * u, 7.5 * u, 14 * u, 0.22); ctx.fill();
      ellipse(ctx, 22 * u, -16 * u, 7.5 * u, 14 * u, -0.22); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -17 * u, 24 * u, Math.PI * 1.06, Math.PI * 1.94); ctx.fill();
      ctx.fillStyle = skin; // abre a careca no meio
      ellipse(ctx, 0, -24 * u, 15 * u, 10 * u); ctx.fill();
      brows(-17.5 * u, 3.8, '#c9c2b2');
      eye(-11.5 * u, -8.5 * u, 4.1 * u, '#4a4238');
      eye(11.5 * u, -8.5 * u, 4.1 * u, '#4a4238');
      cheeks(4 * u, 0.3);
      // bigode grisalho que acompanha a boca
      var mY = 8.5 * u + mouthOpen * 1.8 * u;
      ctx.strokeStyle = '#e2dccc'; ctx.lineWidth = 5.2 * u; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-13 * u, mY + 1.5 * u);
      ctx.quadraticCurveTo(0, mY + 6.4 * u, 13 * u, mY + 1.5 * u);
      ctx.stroke();
      if (talking) mouth(13.5 * u, 5.6 * u);
      else if (mood === 'feliz' || mood === 'triste') mouth(13 * u, 6.4 * u);
    } else if (who === 'marta') {
      ctx.fillStyle = '#7a3b4d';
      ctx.beginPath();
      ctx.moveTo(-32 * u, r); ctx.quadraticCurveTo(-30 * u, 27 * u, -13 * u, 23 * u);
      ctx.lineTo(13 * u, 23 * u); ctx.quadraticCurveTo(30 * u, 27 * u, 32 * u, r);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#efe3cc'; // avental sob o xale
      ctx.beginPath();
      ctx.moveTo(-13 * u, r); ctx.lineTo(-9 * u, 30 * u);
      ctx.lineTo(13 * u, 30 * u); ctx.lineTo(16 * u, r);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a8542f'; // xale com franja
      ctx.beginPath();
      ctx.moveTo(-20 * u, 24 * u); ctx.quadraticCurveTo(0, 40 * u, 20 * u, 24 * u);
      ctx.lineTo(14 * u, 18 * u); ctx.lineTo(-14 * u, 18 * u);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7e3c20'; ctx.lineWidth = 1.8 * u; ctx.lineCap = 'round';
      for (var fr3 = 0; fr3 < 7; fr3++) {
        var fx4 = (-15 + fr3 * 5) * u;
        var fy4 = (31.5 - Math.abs(fr3 - 3) * 1.7) * u;
        ctx.beginPath(); ctx.moveTo(fx4, fy4);
        ctx.lineTo(fx4 + Math.sin(t * 3.4 + fr3) * 1.1 * u, fy4 + 5.5 * u);
        ctx.stroke();
      }
      faceBase(24.5 * u, 27 * u, -8 * u);
      ctx.fillStyle = '#5d4a3a';
      ctx.beginPath(); ctx.arc(0, -14 * u, 25.5 * u, Math.PI * 0.92, Math.PI * 2.08); ctx.fill();
      ellipse(ctx, -19 * u, -30 * u, 10.5 * u, 9.5 * u); ctx.fill(); // coque
      ctx.fillStyle = '#8a7460';
      ellipse(ctx, -22 * u, -33 * u, 5 * u, 4.4 * u); ctx.fill();
      ctx.strokeStyle = 'rgba(216,210,196,0.9)'; ctx.lineWidth = 2.8 * u; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-27 * u, -34 * u);
      ctx.quadraticCurveTo(-20 * u, -38 * u, -13 * u, -34.5 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(1 * u, -31 * u);
      ctx.quadraticCurveTo(10 * u, -31.5 * u, 16 * u, -25 * u); ctx.stroke();
      ctx.fillStyle = '#c94f5e'; // grampo florido, igual ao de cena
      for (var gp2 = 0; gp2 < 5; gp2++) {
        var ga2 = gp2 / 5 * TAU;
        ellipse(ctx, -28 * u + Math.cos(ga2) * 3 * u, -37 * u + Math.sin(ga2) * 3 * u,
          2.3 * u, 2.3 * u);
        ctx.fill();
      }
      ctx.fillStyle = '#e8b83c';
      ellipse(ctx, -28 * u, -37 * u, 2 * u, 2 * u); ctx.fill();
      ctx.strokeStyle = 'rgba(70,50,38,0.7)'; ctx.lineWidth = 1.6 * u;
      ctx.beginPath(); ctx.arc(0, -15 * u, 23 * u, Math.PI * 1.14, Math.PI * 1.86); ctx.stroke();
      ctx.fillStyle = '#d9a441'; // brincos
      ellipse(ctx, -26 * u, 5 * u, 2.6 * u, 3.6 * u); ctx.fill();
      ellipse(ctx, 26 * u, 5 * u, 2.6 * u, 3.6 * u); ctx.fill();
      brows(-18.5 * u, 2.5, '#4a3828');
      eye(-11.5 * u, -9 * u, 4.4 * u, '#4a2f1c');
      eye(11.5 * u, -9 * u, 4.4 * u, '#4a2f1c');
      // cílios
      ctx.strokeStyle = '#33241c'; ctx.lineWidth = 1.7 * u; ctx.lineCap = 'round';
      [-1, 1].forEach(function (sgn) {
        for (var la = 0; la < 3; la++) {
          ctx.beginPath();
          ctx.moveTo(sgn * (14.5 + la * 1.6) * u, (-12.5 + la) * u);
          ctx.lineTo(sgn * (17 + la * 1.8) * u, (-14.5 + la) * u);
          ctx.stroke();
        }
      });
      cheeks(3 * u, 0.5);
      mouth(9 * u, 7.8 * u);
    } else { // lucia
      drawGlow(ctx, 0, -6 * u, r * 1.02, 'rgba(255,232,185,0.8)', 0.55);
      // cabelo longo atrás dos ombros
      ctx.fillStyle = '#4a3022';
      ctx.beginPath();
      ctx.moveTo(-27 * u, r);
      ctx.quadraticCurveTo(-32 * u, -16 * u, -14 * u, -32 * u);
      ctx.lineTo(14 * u, -32 * u);
      ctx.quadraticCurveTo(32 * u, -16 * u, 27 * u, r);
      ctx.quadraticCurveTo(12 * u, r - 12 * u, 0, r);
      ctx.quadraticCurveTo(-12 * u, r - 12 * u, -27 * u, r);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f0e4d2';
      ctx.beginPath();
      ctx.moveTo(-26 * u, r); ctx.quadraticCurveTo(-24 * u, 28 * u, -11 * u, 24 * u);
      ctx.lineTo(11 * u, 24 * u); ctx.quadraticCurveTo(24 * u, 28 * u, 26 * u, r);
      ctx.closePath(); ctx.fill();
      faceBase(23.5 * u, 27.5 * u, -8 * u);
      ctx.fillStyle = '#4a3022';
      ctx.beginPath(); ctx.arc(0, -14 * u, 25 * u, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
      ellipse(ctx, -21 * u, 2 * u, 6.4 * u, 17 * u, 0.12); ctx.fill();
      ellipse(ctx, 21 * u, 2 * u, 6.4 * u, 17 * u, -0.12); ctx.fill();
      ctx.fillStyle = '#6a4630';
      ellipse(ctx, -9 * u, -27 * u, 11 * u, 6 * u, -0.42); ctx.fill();
      // florzinha
      ctx.fillStyle = '#f2c9d8';
      for (var pet = 0; pet < 5; pet++) {
        var pa = pet / 5 * TAU + t * 0.25;
        ellipse(ctx, 17 * u + Math.cos(pa) * 4 * u, -24 * u + Math.sin(pa) * 4 * u,
          3.2 * u, 3.2 * u);
        ctx.fill();
      }
      ctx.fillStyle = '#e8b83c';
      ellipse(ctx, 17 * u, -24 * u, 2.6 * u, 2.6 * u); ctx.fill();
      brows(-18.5 * u, 2.3, '#5a3a28');
      eye(-11 * u, -9 * u, 4.5 * u, '#5a4632');
      eye(11 * u, -9 * u, 4.5 * u, '#5a4632');
      cheeks(3 * u, 0.44);
      mouth(9 * u, 7.2 * u);
    }
    if (opts.frame !== false) {
      ctx.restore(); // sai do clip
      ctx.strokeStyle = who === 'chamador' ? 'rgba(168,144,255,0.85)' : 'rgba(232,201,138,0.9)';
      ctx.lineWidth = 3 * u;
      ellipse(ctx, 0, 0, r - 1.6 * u, r - 1.6 * u); ctx.stroke();
      ctx.strokeStyle = 'rgba(90,64,36,0.55)'; ctx.lineWidth = 1.2 * u;
      ellipse(ctx, 0, 0, r - 4.6 * u, r - 4.6 * u); ctx.stroke();
    }
    ctx.restore();
  }

  /* ================= despachante genérico ================= */
  function drawCharacter(ctx, who, x, y, dir, t, opts) {
    opts = opts || {};
    who = String(who || 'elian').toLowerCase();
    var o = {}; for (var k in opts) o[k] = opts[k];
    if (o.t == null) o.t = t;
    if (who === 'elian' || who === 'menino' || who === 'boy') return drawBoy(ctx, x, y, dir, 0, o);
    if (who === 'tomas' || who === 'tomás' || who === 'avo' || who === 'avô') return drawGrandpa(ctx, x, y, dir, 0, o);
    if (who === 'marta') return drawMarta(ctx, x, y, dir, 0, o);
    if (who === 'morador' || who === 'moradora' || who === 'villager') {
      if (!o.variant) o.variant = who === 'moradora' ? 'mulher' : 'homem';
      return drawVillager(ctx, x, y, dir, t, o);
    }
    if (who === 'piu' || who === 'passaro' || who === 'pássaro') return drawBird(ctx, x, y, dir, t, o);
    if (who === 'trovao' || who === 'trovão' || who === 'cavalinho') return drawTrovao(ctx, x, y, dir, t, o);
    if (who === 'lucia' || who === 'lúcia') return drawLucia(ctx, x, y, dir, t, o);
    if (who === 'chamador' || who === 'chefao' || who === 'sombra') {
      return drawShadow(ctx, o.kind || 'chefao', x, y, t, o.hp, o);
    }
    return drawBoy(ctx, x, y, dir, 0, o);
  }

  window.Art = {
    W: W, H: H, GROUND: GROUND, PATHS: PATHS,
    img: img, preload: preload, ready: ready,
    drawRoom: drawRoom, drawPanel: drawPanel, drawPanorama: drawPanorama,
    drawForeground: drawForeground, drawDarkness: drawDarkness,
    drawBoy: drawBoy, drawGrandpa: drawGrandpa, drawMarta: drawMarta,
    drawVillager: drawVillager, drawWellOverlay: drawWellOverlay,
    drawBird: drawBird, drawTrovao: drawTrovao, drawHorse: drawTrovao,
    drawLucia: drawLucia, drawCharacter: drawCharacter,
    drawShadow: drawShadow, drawFlame: drawFlame, drawLantern: drawLantern,
    drawParticles: drawParticles, burst: burst, drawFx: drawFx,
    drawGlow: drawGlow, drawSpark: drawSpark, drawClarao: drawClarao,
    drawDisco: drawDisco, drawPortal: drawPortal, drawMark: drawMark,
    drawPortrait: drawPortrait,
    stars: stars, moon: moon, vignette: vignette, fogBand: fogBand
  };
  preload(); // aquece o cache (fundos/sprites/painéis) sem bloquear
})();
