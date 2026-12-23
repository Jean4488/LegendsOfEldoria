/* Legends of Eldoria — Remake · Frente C
   Cutscene "A Noite Estilhaçada" + Capítulo I "A Casa do Limiar".
   Apresentação cinematográfica: Ken Burns + crossfade + legendas palavra a
   palavra, Limiar congelado vivo, puzzle elástico, manhã com NPCs vivos,
   gancho com silêncio e ondas de voz, lanterna que acende em cena.
   Motor de partículas/ambiente próprio (sempre funciona) + APIs novas das
   outras frentes (G.fx.*, Art.drawPortrait, opts.state, player.squash)
   chamadas só de forma defensiva. História/flags/fluxo intactos. */
(function () {
  'use strict';

  var W = 960, H = 540, GROUND = 472;

  /* ---------- utilidades ---------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function now() { return (typeof performance !== 'undefined' ? performance.now() : Date.now()); }

  function sfx(name) {
    try {
      var a = window.GameAudio || (window.Game && window.Game.audio);
      if (a && a.sfx) a.sfx(name);
    } catch (e) { /* áudio é opcional */ }
  }
  function music(mood) {
    try {
      var a = window.GameAudio || (window.Game && window.Game.audio);
      if (a && a.music) a.music(mood);
      if (a && a.start) a.start();
    } catch (e) { /* idem */ }
  }

  var imgCache = {};
  function img(path) {
    if (imgCache[path]) return imgCache[path];
    var im = null;
    try { if (window.Art && window.Art.img) im = window.Art.img(path); } catch (e) { im = null; }
    if (!im && typeof Image !== 'undefined') { im = new Image(); im.src = path; }
    imgCache[path] = im;
    return im;
  }
  function imgReady(im) { return !!(im && im.complete && im.naturalWidth > 0); }

  function drawCover(ctx, im, zoom, panX, panY) {
    if (!imgReady(im)) return false;
    var s = Math.max(W / im.naturalWidth, H / im.naturalHeight) * (zoom || 1);
    var w = im.naturalWidth * s, h = im.naturalHeight * s;
    ctx.drawImage(im, (W - w) / 2 + (panX || 0), (H - h) / 2 + (panY || 0), w, h);
    return true;
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function wrapText(ctx, text, x, y, maxW, lh) {
    var words = String(text).split(' '), line = '', yy = y;
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, yy); yy += lh; line = words[i];
      } else line = test;
    }
    if (line) { ctx.fillText(line, x, yy); yy += lh; }
    return yy;
  }


  /* ---------- apresentação: easing, partículas, juice ----------
     Motor local completo: mesmo sem G.fx/Art novos, tudo se mexe.
     As APIs novas entram como reforço, sempre atrás de guardas. */
  function lerp(a, b, u) { return a + (b - a) * u; }
  function easeOut(u) { u = clamp(u, 0, 1); return 1 - Math.pow(1 - u, 3); }
  function easeInOut(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function easeOutBack(u) {
    u = clamp(u, 0, 1); var c = 1.70158;
    return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2);
  }
  function easeOutElastic(u) {
    u = clamp(u, 0, 1);
    if (u === 0 || u === 1) return u;
    return Math.pow(2, -10 * u) * Math.sin((u * 10 - 0.75) * (2 * Math.PI / 3)) + 1;
  }
  function rnd(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function fxCall(G, name, args) {
    try { if (G && G.fx && typeof G.fx[name] === 'function') G.fx[name].apply(G.fx, args || []); } catch (e) {}
  }
  function artCall(name, args) {
    try {
      if (window.Art && typeof window.Art[name] === 'function')
        return window.Art[name].apply(window.Art, args || []);
    } catch (e) {}
    return undefined;
  }

  var particles = [], rings = [], floats = [], flashA = 0, flashColor = '255,240,210';
  function burst(x, y, opts) {
    opts = opts || {};
    var n = opts.n || 16, cols = opts.colors || ['#ffd98a', '#fff3c8', '#ffb45e'];
    for (var i = 0; i < n && particles.length < 420; i++) {
      var a = opts.angle == null ? Math.random() * Math.PI * 2
        : opts.angle + (Math.random() - 0.5) * (opts.spread || Math.PI);
      var sp = (opts.speed || 95) * (0.35 + Math.random() * 0.9);
      particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up || 34),
        t: 0, life: (opts.life || 0.85) * (0.6 + Math.random() * 0.8),
        size: (opts.size || 3) * (0.6 + Math.random() * 0.9), color: cols[i % cols.length],
        grav: opts.gravity == null ? 135 : opts.gravity,
        drag: opts.drag == null ? 1.7 : opts.drag, shape: opts.shape || 'circle',
        rot: Math.random() * 7, vr: (Math.random() - 0.5) * 9
      });
    }
  }
  function ringFx(x, y, color, maxR, dur) {
    rings.push({ x: x, y: y, t: 0, dur: dur || 0.7, maxR: maxR || 70, color: color || '255,217,138' });
  }
  function floatText(x, y, text, color, size) {
    floats.push({ x: x, y: y, t: 0, dur: 1.7, text: text, color: color || '#ffe9b0', size: size || 19 });
  }
  function localFlash(rgb, a) { flashColor = rgb; flashA = Math.max(flashA, a || 0.35); }
  function juice(G, scene, x, y, colors, n) {
    burst(x, y, { n: n || 18, colors: colors });
    ringFx(x, y, '255,217,138', 66, 0.65);
    fxCall(G, 'burst', [x, y, { count: n || 18, color: colors && colors[0] }]);
  }
  /* Shake/zoom SÓ do core (câmera única): o shake local antigo somava com
     o do core, usava Math.random por frame (jitter) e movia o cenário sem
     mover marcador/player — tudo escorregava. zoomPulse com x,y é pulso
     do core: foco fixo e retorno a 1 garantido pelo lease, mesmo se a
     cena travar em diálogo. */
  function shakeScene(G, scene, amp, dur) {
    fxCall(G, 'shake', [clamp((amp || 6) / 14, 0.08, 0.65), dur || 0.35]);
  }
  function zoomPulse(G, scene, x, y, amt) {
    fxCall(G, 'cameraZoom', [1 + (amt || 0.04), 0.6, x, y]);
  }
  function squashKick(G, v) {
    // Esforço/impulso em pose, não deformação: chute pequeno e com teto
    // (antes 1,7–2,3 na mola subamortecida = corpo de gelatina).
    try {
      if (G && G.player && typeof G.player.squashVel === 'number')
        G.player.squashVel += clamp(v, -0.6, 0.6) * 0.35;
      else if (G && G.player) G.player.squash = clamp(v * 0.01, -0.03, 0.03);
    } catch (e) {}
  }
  function triggerHop(scene, kind, amt) {
    if (!scene) return;
    scene.hop = scene.hop || {};
    scene.hop[kind] = { t: 0, amt: amt || 12 };
  }
  function hopOffset(scene, kind) {
    if (!scene || !scene.hop || !scene.hop[kind]) return 0;
    var h = scene.hop[kind];
    if (h.t > 0.55) return 0;
    return -Math.sin(h.t / 0.55 * Math.PI) * h.amt;
  }
  function updateFx(dt) {
    var i, p;
    for (i = particles.length - 1; i >= 0; i--) {
      p = particles[i]; p.t += dt;
      if (p.t >= p.life) { particles.splice(i, 1); continue; }
      var dr = Math.max(0, 1 - p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    for (i = rings.length - 1; i >= 0; i--) {
      rings[i].t += dt;
      if (rings[i].t >= rings[i].dur) rings.splice(i, 1);
    }
    for (i = floats.length - 1; i >= 0; i--) {
      floats[i].t += dt;
      if (floats[i].t >= floats[i].dur) floats.splice(i, 1);
    }
    if (flashA > 0) flashA = Math.max(0, flashA - dt * 1.9);
  }
  function drawFx(ctx) {
    var i, p, u, a;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < particles.length; i++) {
      p = particles[i]; u = p.t / p.life;
      a = Math.sin(Math.min(u, 1) * Math.PI);
      ctx.globalAlpha = a * (p.shape === 'steam' ? 0.32 : 0.95);
      ctx.fillStyle = p.color; ctx.strokeStyle = p.color;
      if (p.shape === 'spark') {
        ctx.lineWidth = Math.max(1, p.size * 0.55);
        ctx.beginPath(); ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); ctx.stroke();
      } else if (p.shape === 'feather' || p.shape === 'leaf') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.ellipse(0, 0, p.size * 1.9, p.size * 0.75, 0, 0, 7); ctx.fill();
        ctx.restore();
      } else if (p.shape === 'steam') {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + u * 2.2), 0, 7); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.6, p.size * (1 - u * 0.55)), 0, 7); ctx.fill();
      }
    }
    ctx.restore();
    ctx.save();
    for (i = 0; i < rings.length; i++) {
      var r = rings[i]; u = clamp(r.t / r.dur, 0, 1);
      ctx.globalAlpha = (1 - u) * 0.85;
      ctx.strokeStyle = 'rgba(' + r.color + ',1)';
      ctx.lineWidth = 1 + 3 * (1 - u);
      ctx.beginPath(); ctx.arc(r.x, r.y, 6 + easeOut(u) * r.maxR, 0, 7); ctx.stroke();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (i = 0; i < floats.length; i++) {
      var f = floats[i]; u = clamp(f.t / f.dur, 0, 1);
      ctx.globalAlpha = Math.sin(Math.min(u * 1.15, 1) * Math.PI);
      ctx.font = 'bold ' + f.size + 'px Georgia, serif';
      ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 6;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - easeOut(u) * 46);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
  function drawFlash(ctx) {
    if (flashA > 0.003) {
      ctx.fillStyle = 'rgba(' + flashColor + ',' + clamp(flashA, 0, 0.92) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ---------- ambiente vivo (determinístico, sem estado) ---------- */
  function vignettePulse(ctx, t, strength) {
    var s = strength + Math.sin(t * 0.9) * 0.055;
    var v = ctx.createRadialGradient(W / 2, H / 2, 225, W / 2, H / 2, 645);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(6,9,28,' + clamp(s, 0, 0.85) + ')');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }
  function frozenDust(ctx, t, n) {
    /* poeira quase parada: deriva de poucos px, cintila devagar */
    ctx.save();
    for (var i = 0; i < (n || 64); i++) {
      var x = rnd(i * 3.1) * W + Math.sin(t * 0.07 + i * 1.7) * 3;
      var y = 40 + rnd(i * 5.3) * 430 + Math.cos(t * 0.05 + i * 2.3) * 2.5;
      var tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.45 + i * 2.1));
      ctx.globalAlpha = tw * 0.55;
      ctx.fillStyle = i % 6 === 0 ? '#eaf4ff' : '#bcd6f2';
      var s = i % 9 === 0 ? 2.4 : 1.5;
      ctx.fillRect(x, y, s, s);
      if (i % 13 === 0) { /* cruz de gelo cintilando */
        ctx.globalAlpha = tw * 0.5; ctx.strokeStyle = '#dff0ff'; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - 5, y + 1); ctx.lineTo(x + 6, y + 1);
        ctx.moveTo(x + 1, y - 5); ctx.lineTo(x + 1, y + 6);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  function goldenDust(ctx, t, n) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < (n || 42); i++) {
      var cyc = (t * (0.016 + rnd(i * 2) * 0.02) + rnd(i * 7)) % 1;
      var x = rnd(i * 3.7) * W + Math.sin(t * 0.5 + i * 1.9) * 16;
      var y = H - cyc * (H - 60);
      ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.5;
      ctx.fillStyle = i % 5 === 0 ? '#fff0c0' : '#ffd98a';
      ctx.beginPath(); ctx.arc(x, y, 1.3 + rnd(i) * 1.7, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  function godRays(ctx, t, x, y, alpha) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 5; i++) {
      var ang = 0.62 + i * 0.17 + Math.sin(t * 0.24 + i * 1.4) * 0.035;
      var len = 640, wid = 26 + i * 9;
      var ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
      var px = Math.cos(ang + Math.PI / 2) * wid, py = Math.sin(ang + Math.PI / 2) * wid;
      var g = ctx.createLinearGradient(x, y, ex, ey);
      var a = (alpha || 0.14) * (0.65 + 0.35 * Math.sin(t * 0.7 + i * 2.2));
      g.addColorStop(0, 'rgba(255,226,160,' + a + ')');
      g.addColorStop(1, 'rgba(255,226,160,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(ex + px, ey + py); ctx.lineTo(ex - px, ey - py);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function smokeColumn(ctx, x, y, t, scale) {
    ctx.save();
    for (var i = 0; i < 8; i++) {
      var cyc = (t * 0.09 + i / 8) % 1;
      var px = x + Math.sin(cyc * 5 + i) * 9 * scale + cyc * 34 * scale;
      var py = y - cyc * 150 * scale;
      var r = (7 + cyc * 26) * scale;
      ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.20;
      ctx.fillStyle = '#e8ecf2';
      ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  function fallingLeaves(ctx, t) {
    ctx.save();
    var cols = ['#7fae56', '#a8c46a', '#d9b45e', '#8fbf6e'];
    for (var i = 0; i < 16; i++) {
      var cyc = (t * (0.045 + rnd(i * 3) * 0.04) + rnd(i * 11)) % 1;
      var x = rnd(i * 5.1) * W + Math.sin(t * 1.1 + i * 2.4) * 30 + cyc * 60;
      var y = -16 + cyc * (H + 30);
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (0.8 + rnd(i)) + i * 2);
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 3.2, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  function distantBirds(ctx, t) {
    ctx.save(); ctx.strokeStyle = 'rgba(40,52,80,0.75)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (var i = 0; i < 3; i++) {
      var cyc = (t * 0.018 + i * 0.37) % 1.25;
      var x = -60 + cyc * (W + 140);
      var y = 78 + i * 34 + Math.sin(t * 0.9 + i * 2.6) * 12;
      var flap = Math.sin(t * 7 + i * 2.2) * 5;
      ctx.beginPath();
      ctx.moveTo(x - 11, y - flap);
      ctx.quadraticCurveTo(x - 4, y + 3, x, y);
      ctx.quadraticCurveTo(x + 4, y + 3, x + 11, y - flap);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawChicken(ctx, x, y, t, phase) {
    var wx = x + Math.sin(t * 0.34 + phase) * 38;
    var dir = Math.cos(t * 0.34 + phase) >= 0 ? 1 : -1;
    var peck = Math.max(0, Math.sin(t * 1.7 + phase * 3)) > 0.86 ? 7 : 0;
    var bob = Math.abs(Math.sin(t * 6 + phase)) * 1.6;
    ctx.save(); ctx.translate(wx, y - bob); ctx.scale(dir, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(0, 2, 15, 3.6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath(); ctx.ellipse(0, -13, 16, 11, -0.25, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-13, -18); ctx.lineTo(-24, -30); ctx.lineTo(-8, -26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e3d5ba';
    ctx.beginPath(); ctx.ellipse(-2, -13, 9, 6, -0.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath(); ctx.arc(13, -24 + peck, 6.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#c94f43';
    ctx.beginPath(); ctx.arc(12, -30 + peck, 3.4, 0, 7); ctx.arc(16, -29 + peck, 2.8, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8a33d';
    ctx.beginPath(); ctx.moveTo(18, -25 + peck); ctx.lineTo(25, -22 + peck); ctx.lineTo(18, -20 + peck);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#201812';
    ctx.beginPath(); ctx.arc(14.5, -25 + peck, 1.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 2;
    var step = Math.sin(t * 6 + phase) * 4;
    ctx.beginPath();
    ctx.moveTo(-4, -4); ctx.lineTo(-4 + step, 0);
    ctx.moveTo(5, -4); ctx.lineTo(5 - step, 0);
    ctx.stroke();
    ctx.restore();
  }
  /* v3 (frente arte): moradores articulados de Art.drawVillager; o desenho
   * chapado abaixo vira só reserva se a arte não carregar. */
  function drawVillager(ctx, x, y, t, phase, color, frozen) {
    try {
      if (window.Art && window.Art.drawVillager) {
        window.Art.drawVillager(ctx, x, y, x < 480 ? 1 : -1, t, {
          variant: phase < 1.5 ? 'homem' : 'mulher',
          color: color, phase: phase, frozen: !!frozen,
          id: 'largo-' + Math.round(x)
        });
        return;
      }
    } catch (e) { /* cai na reserva */ }
    var bob = Math.sin(t * 1.9 + phase) * 1.6;
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(0, 2, 19, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-11, -82 + bob); ctx.lineTo(11, -82 + bob);
    ctx.lineTo(22, 0); ctx.lineTo(-22, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8dcc8'; rr(ctx, -9, -66 + bob, 18, 40, 5); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 8; ctx.lineCap = 'round';
    var swing = Math.sin(t * 1.9 + phase) * 3;
    ctx.beginPath(); ctx.moveTo(-11, -76 + bob); ctx.lineTo(-22, -42 + swing); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(11, -76 + bob); ctx.lineTo(22, -42 - swing); ctx.stroke();
    ctx.fillStyle = '#c98d5e';
    ctx.beginPath(); ctx.arc(0, -94 + bob, 13, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a3226';
    ctx.beginPath(); ctx.arc(0, -101 + bob, 13, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -112 + bob, 6, 0, 7); ctx.fill();
    ctx.fillStyle = '#9a6b35'; /* cesta */
    ctx.beginPath();
    ctx.moveTo(14, -44 - swing); ctx.lineTo(36, -44 - swing);
    ctx.lineTo(32, -28 - swing); ctx.lineTo(18, -28 - swing);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function drawAmbient(ctx, scene, kind, G) {
    var t = scene.t, ft = scene.frozenT == null ? t : scene.frozenT;
    if (kind === 'limiar') {
      frozenDust(ctx, t, 64);
      artCall('drawParticles', [ctx, t * 0.3, 'gelo', 22]);
      /* geada nos cantos, respirando */
      ctx.save();
      var corners = [[0, 0], [W, 0], [0, H], [W, H]];
      for (var i = 0; i < 4; i++) {
        var g = ctx.createRadialGradient(corners[i][0], corners[i][1], 8, corners[i][0], corners[i][1], 230);
        g.addColorStop(0, 'rgba(190,222,255,' + (0.16 + Math.sin(t * 0.8 + i) * 0.045) + ')');
        g.addColorStop(1, 'rgba(190,222,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
    } else if (kind === 'largo') {
      var dim = 1 - (scene.hookPhase || 0) * 0.75;
      ctx.save(); ctx.globalAlpha = dim;
      var sg = ctx.createRadialGradient(118, 74, 6, 118, 74, 300);
      sg.addColorStop(0, 'rgba(255,238,180,0.42)');
      sg.addColorStop(1, 'rgba(255,238,180,0)');
      ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
      smokeColumn(ctx, 152, 262, ft, 1);
      smokeColumn(ctx, 842, 244, ft + 3.7, 0.85);
      distantBirds(ctx, ft);
      fallingLeaves(ctx, ft);
      goldenDust(ctx, ft, 20);
      artCall('drawParticles', [ctx, ft, 'poeira', 14]);
      ctx.restore();
    } else { /* casa de verdade: manhã quente */
      godRays(ctx, t, 742, 84, 0.13);
      goldenDust(ctx, t, 38);
      artCall('drawParticles', [ctx, t, 'poeira', 18]);
    }
  }
  function drawForeground(ctx, scene, kind, G) {
    /* silhuetas suaves nos cantos inferiores, parallax contrário ao jogador */
    var px = G && G.player ? (480 - G.player.x) * 0.05 : 0;
    ctx.save();
    ctx.fillStyle = kind === 'limiar' ? 'rgba(10,16,38,0.30)' : 'rgba(34,26,16,0.20)';
    ctx.beginPath(); ctx.ellipse(-30 + px, H + 26, 190, 74, 0.25, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(W + 30 + px, H + 30, 210, 82, -0.25, 0, 7); ctx.fill();
    if (kind === 'largo') {
      ctx.fillStyle = 'rgba(46,74,40,0.20)';
      for (var i = 0; i < 7; i++) {
        var lx = 26 + i * 22 + px * 1.4, ly = 18 + (i % 3) * 16;
        ctx.save(); ctx.translate(lx, ly); ctx.rotate(0.7 + i * 0.35);
        ctx.beginPath(); ctx.ellipse(0, 0, 26, 9, 0, 0, 7); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }
  function drawGlowPoints(ctx, scene, pts) {
    if (!pts) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      if (!p.active) continue;
      var pulse = 0.5 + 0.5 * Math.sin(scene.t * 3.4 + i * 1.8);
      var g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 44 + pulse * 16);
      g.addColorStop(0, p.color || 'rgba(255,220,150,0.5)');
      g.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, 44 + pulse * 16, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,240,200,' + (0.35 + pulse * 0.4) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(p.x, p.y, 15 + pulse * 7, 0, 7); ctx.stroke();
      for (var j = 0; j < 3; j++) {
        var a = scene.t * 1.7 + j * 2.1 + i;
        ctx.fillStyle = 'rgba(255,246,214,0.9)';
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * 24, p.y + Math.sin(a) * 15, 1.9, 0, 7);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  function drawSpaced(ctx, text, cx, y, spacing) {
    var widths = [], total = 0, i;
    for (i = 0; i < text.length; i++) { widths[i] = ctx.measureText(text[i]).width; total += widths[i] + spacing; }
    total -= spacing;
    var x = cx - total / 2, prevAlign = ctx.textAlign;
    ctx.textAlign = 'left';
    for (i = 0; i < text.length; i++) { ctx.fillText(text[i], x, y); x += widths[i] + spacing; }
    ctx.textAlign = prevAlign;
  }

  /* ---------- retrato de diálogo (se a arte nova oferecer) ---------- */
  var portraitBroken = false;
  function portraitId(who) {
    if (!who) return null;
    if (/Tom[aá]s/.test(who)) return /Voz/.test(who) ? 'chamador' : 'tomas';
    if (/Marta/.test(who)) return 'marta';
    if (/Elian/.test(who)) return 'elian';
    if (/Chamador|Voz/.test(who)) return 'chamador';
    if (/Piu/.test(who)) return 'piu';
    return null;
  }
  function drawPortraitMedallion(ctx, scene) {
    /* v3 integração: o core desenha o retrato POR LINHA dentro da caixa
       (dialogue.current.who); este medalhão externo só entra se o core
       não expuser dialogue (reserva), p/ não duplicar retrato. */
    if (window.Game && window.Game.dialogue) return;
    if (portraitBroken || !scene.busy || !scene.talkWho) return;
    if (!(window.Art && typeof window.Art.drawPortrait === 'function')) return;
    var u = easeOutBack(clamp((scene.sayT || 0) / 0.45, 0, 1));
    var x = lerp(-56, 64, u), y = H - 170;
    ctx.save();
    ctx.globalAlpha = clamp(u, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(x, y + 40, 34, 7, 0, 0, 7); ctx.fill();
    var mood = scene.talkWho === 'chamador' ? 'medo'
      : scene.talkWho === 'elian' ? 'neutro' : 'feliz';
    try {
      window.Art.drawPortrait(ctx, scene.talkWho, x, y, 78, scene.t,
        { talking: true, mood: mood, look: 0.35 });
    } catch (e) { portraitBroken = true; }
    ctx.restore();
  }

  /* ---------- flags / objetivo ---------- */
  function F(G, name) {
    try { return G.state && G.state.flags ? G.state.flags[name] : undefined; }
    catch (e) { return undefined; }
  }
  function setF(G, name, value) {
    try { if (G.flag) G.flag(name, value === undefined ? true : value); } catch (e) {}
    try { if (G.state && G.state.flags) G.state.flags[name] = (value === undefined ? true : value); } catch (e) {}
  }
  function has(G, name) { return !!F(G, name); }
  function clues(G) {
    return (has(G, 'c1_piu') ? 1 : 0) + (has(G, 'c1_fagulha') ? 1 : 0) +
           (has(G, 'c1_pao') ? 1 : 0) + (has(G, 'c1_trovao') ? 1 : 0);
  }
  function objective(G, text) { try { if (G.setObjective) G.setObjective(text); } catch (e) {} }
  function toast(G, text) { try { if (G.toast) G.toast(text); } catch (e) {} }
  function checkpoint(G, scene) { try { if (G.checkpoint) G.checkpoint(scene); } catch (e) {} }
  function gotoScene(G, id) {
    try { G.goto(id); return true; } catch (e) { return false; }
  }

  /* Objetivo central: derivado só das flags, então nunca fica preso
     nem desatualizado, ande o jogador para onde andar. */
  function refreshObjective(G) {
    if (has(G, 'c1_guardiao')) objective(G, 'Ao entardecer, a serra espera. Fique perto do vô Tomás.');
    else if (has(G, 'c1_voz')) objective(G, 'Conte ao vô Tomás o que você ouviu no largo.');
    else if (has(G, 'c1_broa_entregue')) objective(G, 'Confira o largo — alguma coisa mudou lá fora.');
    else if (has(G, 'c1_broa')) objective(G, 'Leve a broa quentinha ao vô Tomás, na sala.');
    else if (has(G, 'c1_ajudou_marta')) objective(G, 'Fale com a Dona Marta: ela prometeu uma broa.');
    else if (has(G, 'c1_cafe')) {
      var b = F(G, 'c1_balde') || 0;
      if (b >= 3) objective(G, 'O balde está cheio. Fale com a Dona Marta.');
      else if (has(G, 'c1_marta_pediu')) objective(G, 'Erga o balde do poço no largo (' + b + '/3 puxadas).');
      else objective(G, 'Vá ao largo e veja quem precisa de ajuda.');
    }
    else if (has(G, 'c1_despertou')) objective(G, 'Encontre o vô Tomás na sala. Cheira a café…');
    else if (has(G, 'c1_disco_ok')) objective(G, 'Siga a luz no fim do corredor.');
    else if (has(G, 'c1_corredor_intro')) objective(G, 'Examine o disco das sete marcas e gire até alinhar a marca fria.');
    else if (has(G, 'c1_fagulha') || has(G, 'c1_pao')) objective(G, 'Siga pelo corredor, à direita da sala.');
    else if (has(G, 'c1_piu')) objective(G, 'Investigue a sala: por que está tudo tão quieto?');
    else objective(G, 'Olhe pela janela do quarto. O Piu está estranho…');
  }

  /* ---------- diálogo (com trava própria e pequeno atraso,
     para o mesmo toque de E que abre não pular a primeira fala) ---------- */
  function say(G, scene, lines, onDone) {
    scene.busy = true;
    scene.sayT = 0;
    if (lines && lines.length) {
      for (var i = 0; i < lines.length; i++) {
        if (lines[i] && lines[i].who) {
          scene.talkWho = portraitId(lines[i].who) || scene.talkWho;
          break;
        }
      }
    }
    scene.pendingSay = { lines: lines, onDone: onDone, t: 0.14 };
  }
  function pumpSay(G, scene, dt) {
    if (!scene.pendingSay) return;
    scene.pendingSay.t -= dt;
    if (scene.pendingSay.t > 0) return;
    var p = scene.pendingSay; scene.pendingSay = null;
    var done = function () {
      scene.busy = false;
      scene.cooldownUntil = now() + 280;
      if (p.onDone) p.onDone();
    };
    try {
      if (G.say) G.say(p.lines, done, { onLine: function (line) {
        var id = portraitId(line && line.who);
        if (id) scene.talkWho = id;
      } });
      else done();
    } catch (e) { done(); }
  }
  function L(who, text) { return { who: who, text: text, portrait: portraitId(who) }; }

  /* ---------- entrada: bordas de subida a partir de G.input ---------- */
  function edges(G, scene) {
    var inp = (G && G.input) || {};
    var cur = {
      action: !!(inp.action || (inp.pressed && (inp.pressed.action || inp.pressed.e || inp.pressed.E))),
      left: !!inp.left, right: !!inp.right
    };
    var prev = scene._prevIn || { action: false, left: false, right: false };
    scene._prevIn = cur;
    return {
      action: cur.action && !prev.action,
      left: cur.left && !prev.left,
      right: cur.right && !prev.right
    };
  }

  /* Teclado/clique próprios só para cutscene, puzzle e cartelas
     (onde não há diálogo do core para conflitar). */
  var activeKey = null, activeClick = null;
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', function (ev) {
      if (activeKey) activeKey(ev);
    });
    document.addEventListener('click', function (ev) {
      if (!activeClick) return;
      var x = ev.clientX, y = ev.clientY;
      try {
        var c = document.querySelector('canvas');
        if (c) {
          var r = c.getBoundingClientRect();
          if (r.width > 0) { x = (ev.clientX - r.left) * W / r.width; y = (ev.clientY - r.top) * H / r.height; }
        }
      } catch (e) {}
      activeClick(x, y);
    });
  }

  /* ---------- desenho procedural de apoio ---------- */
  function fallbackRoom(ctx, kind, t) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    if (kind === 'largo') { g.addColorStop(0, '#8fc3e8'); g.addColorStop(0.55, '#cfe3d8'); g.addColorStop(1, '#7a9a5e'); }
    else { g.addColorStop(0, '#5a4632'); g.addColorStop(0.7, '#7a5f42'); g.addColorStop(1, '#4a3826'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (kind !== 'largo') {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, GROUND, W, H - GROUND);
      ctx.fillStyle = '#2e4a7a'; rr(ctx, 828, 250, 74, 222, 6); ctx.fill(); /* porta azul */
      ctx.fillStyle = '#e8c96a'; ctx.beginPath(); ctx.arc(842, 366, 5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(200,225,255,0.85)'; rr(ctx, 640, 90, 150, 190, 8); ctx.fill();
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 8; rr(ctx, 640, 90, 150, 190, 8); ctx.stroke();
    } else {
      ctx.fillStyle = '#5d7a8a';
      ctx.beginPath(); ctx.moveTo(0, 330); ctx.lineTo(240, 150); ctx.lineTo(470, 330); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(380, 330); ctx.lineTo(660, 120); ctx.lineTo(960, 330); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8dcc0'; rr(ctx, 60, 300, 170, 172, 4); ctx.fill();
      ctx.fillStyle = '#2e4a7a'; rr(ctx, 118, 356, 56, 116, 4); ctx.fill();
    }
  }
  function drawBg(ctx, kind, path, t, scene, G) {
    var panX = G && G.player ? (480 - G.player.x) * 0.045 : 0;
    var drew = false;
    try {
      if (window.Art && window.Art.drawRoom) {
        window.Art.drawRoom(ctx, kind, t, { camX: panX, groundY: GROUND, parallax: panX });
        drew = true;
      }
    } catch (e) { drew = false; }
    if (drew) return;
    var im = img(path);
    if (drawCover(ctx, im, 1.07, panX, Math.sin(t * 0.11) * 4)) return;
    fallbackRoom(ctx, kind, t);
  }
  function limiarTint(ctx, t) {
    /* luz azul fria + feixe da janela + distorção lenta + vinheta que respira */
    ctx.fillStyle = 'rgba(38,58,110,0.20)'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(150,200,255,0.13)');
    g.addColorStop(0.55, 'rgba(120,170,240,0)');
    g.addColorStop(1, 'rgba(24,40,86,0.26)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var shaftA = 0.055 + Math.sin(t * 0.7) * 0.02;
    var sg = ctx.createLinearGradient(760, 60, 430, 500);
    sg.addColorStop(0, 'rgba(190,225,255,' + shaftA + ')');
    sg.addColorStop(1, 'rgba(190,225,255,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(660, 70); ctx.lineTo(800, 70); ctx.lineTo(560, 510); ctx.lineTo(340, 510);
    ctx.closePath(); ctx.fill();
    /* distorção: faixas verticais ondulantes quase imperceptíveis */
    for (var i = 0; i < 3; i++) {
      ctx.fillStyle = 'rgba(170,215,255,0.030)';
      ctx.beginPath();
      var bx = ((t * 9 + i * 340) % (W + 240)) - 120;
      ctx.moveTo(bx, 0);
      for (var y = 0; y <= H; y += 45) ctx.lineTo(bx + Math.sin(y * 0.02 + t * 1.3 + i) * 16, y);
      for (var y2 = H; y2 >= 0; y2 -= 45) ctx.lineTo(bx + 44 + Math.sin(y2 * 0.02 + t * 1.3 + i) * 16, y2);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    vignettePulse(ctx, t, 0.52);
  }
  function warmTint(ctx, t) {
    t = t || 0;
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,196,110,0.13)');
    g.addColorStop(1, 'rgba(255,150,70,0.05)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var sg = ctx.createRadialGradient(820, 60, 8, 820, 60, 340);
    sg.addColorStop(0, 'rgba(255,232,170,' + (0.20 + Math.sin(t * 0.8) * 0.04) + ')');
    sg.addColorStop(1, 'rgba(255,232,170,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
  }

  function drawPiu(ctx, x, y, frozen, t, dir, scale) {
    dir = dir < 0 ? -1 : 1; scale = scale || 1;
    var drew = false;
    try {
      if (window.Art && window.Art.drawBird) {
        window.Art.drawBird(ctx, x, y, dir, t,
          { frozen: !!frozen, scale: scale * 1.18, state: frozen ? 'frozen' : 'fly' });
        drew = true;
      }
    } catch (e) { drew = false; }
    if (drew) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(dir * scale, scale);
    if (frozen) ctx.translate(Math.sin(t * 31) * 0.55, Math.cos(t * 27) * 0.4); /* micro-tremor */
    var flap = frozen ? 0 : Math.sin(t * 9) * 0.38;
    var blink = (t % 3.7) < 0.12;
    ctx.fillStyle = '#3f6ea5';
    ctx.save(); ctx.rotate(-0.9 - flap);
    ctx.beginPath(); ctx.ellipse(-16, 0, 20, 7, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,70,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-30, 2); ctx.lineTo(-8, -2); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.rotate(0.9 + flap);
    ctx.beginPath(); ctx.ellipse(16, 0, 20, 7, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,70,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(30, 2); ctx.lineTo(8, -2); ctx.stroke();
    ctx.restore();
    /* cauda que balança quando vivo */
    ctx.fillStyle = '#2c4a6e';
    ctx.save(); ctx.translate(0, 14); ctx.rotate(frozen ? 0 : Math.sin(t * 5.2) * 0.16);
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.lineTo(3, 15); ctx.lineTo(-3, 15);
    ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#5b8fc4';
    ctx.beginPath(); ctx.ellipse(0, 2, 13, 16, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#f2e3c2';
    ctx.beginPath(); ctx.ellipse(0, 8, 8, 10, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(240,150,130,0.55)';
    ctx.beginPath(); ctx.ellipse(-7.5, -9, 3.4, 2.4, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(7.5, -9, 3.4, 2.4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#2c4a6e';
    ctx.beginPath(); ctx.arc(0, -14, 9, 0, 7); ctx.fill();
    ctx.strokeStyle = '#2c4a6e'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -22); ctx.quadraticCurveTo(2, -29, 6, -30); ctx.stroke();
    ctx.fillStyle = '#e8a33d';
    ctx.beginPath(); ctx.moveTo(-3, -12); ctx.lineTo(3, -12); ctx.lineTo(0, -6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#101820';
    if (blink && !frozen) {
      ctx.strokeStyle = '#101820'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-5.5, -16); ctx.lineTo(-1.5, -16);
      ctx.moveTo(1.5, -16); ctx.lineTo(5.5, -16);
      ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(-3.5, -16, 1.9, 0, 7); ctx.arc(3.5, -16, 1.9, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-2.9, -16.7, 0.65, 0, 7); ctx.arc(4.1, -16.7, 0.65, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  function drawTrovao(ctx, x, y, rock) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rock || 0);
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-34, 0); ctx.quadraticCurveTo(0, 16, 34, 0); ctx.stroke(); /* balancim */
    ctx.fillStyle = '#a8743c';
    ctx.beginPath(); ctx.ellipse(0, -34, 34, 17, 0, 0, 7); ctx.fill();          /* corpo */
    ctx.save(); ctx.translate(30, -52); ctx.rotate(0.5);
    rr(ctx, -9, -26, 18, 34, 8); ctx.fill(); ctx.restore();                     /* pescoço */
    ctx.beginPath(); ctx.ellipse(44, -66, 16, 10, 0.4, 0, 7); ctx.fill();       /* cabeça */
    ctx.fillStyle = '#5e3c1c';
    ctx.beginPath(); ctx.ellipse(30, -72, 7, 16, 0.5, 0, 7); ctx.fill();        /* crina */
    ctx.strokeStyle = '#8a5c2e'; ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-20, -22); ctx.lineTo(-24, 2); ctx.moveTo(18, -22); ctx.lineTo(24, 2);
    ctx.stroke();
    /* roda solta caída ao lado */
    ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(52, 6, 10, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(42, 6); ctx.lineTo(62, 6); ctx.moveTo(52, -4); ctx.lineTo(52, 16); ctx.stroke();
    ctx.restore();
  }
  function drawSpark(ctx, x, y, t, frozen) {
    var bob = frozen ? Math.sin(t * 23) * 0.8 : Math.sin(t * 3) * 3;
    var pulse = 0.82 + Math.sin(t * (frozen ? 9 : 5.5)) * 0.18;
    var R = 27 * pulse;
    var g = ctx.createRadialGradient(x, y + bob, 1, x, y + bob, R);
    g.addColorStop(0, 'rgba(255,236,170,0.95)');
    g.addColorStop(0.4, 'rgba(255,170,60,0.55)');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y + bob, R, 0, 7); ctx.fill();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,230,170,' + (0.30 + pulse * 0.25) + ')';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y + bob, 11 + pulse * 5, 0, 7); ctx.stroke();
    ctx.translate(x, y + bob); ctx.rotate(t * (frozen ? 0.35 : 1.1));
    ctx.strokeStyle = 'rgba(255,244,200,0.85)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    var L2 = 9 + pulse * 4;
    ctx.beginPath();
    ctx.moveTo(-L2, 0); ctx.lineTo(L2, 0); ctx.moveTo(0, -L2); ctx.lineTo(0, L2);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fff3c8';
    ctx.beginPath(); ctx.arc(x, y + bob, 3.4 * pulse, 0, 7); ctx.fill();
  }
  function drawBread(ctx, x, y, whole, steam, t) {
    t = t || 0;
    ctx.save(); ctx.translate(x, y);
    if (steam) {
      ctx.strokeStyle = 'rgba(255,250,238,0.55)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for (var k = -1; k <= 1; k++) {
        var sway = Math.sin(t * 2.6 + k * 2.1) * 4;
        ctx.beginPath();
        ctx.moveTo(k * 14, -16);
        ctx.bezierCurveTo(k * 14 + sway, -26, k * 14 - sway, -34, k * 14 + sway * 0.6, -44);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.beginPath(); ctx.ellipse(0, 9, 32, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c98d45';
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 15, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillRect(-30, -2, 60, 8);
    ctx.fillStyle = 'rgba(255,220,160,0.5)';
    ctx.beginPath(); ctx.ellipse(-8, -9, 17, 6, -0.25, 0, 7); ctx.fill();
    ctx.strokeStyle = '#a56c2c'; ctx.lineWidth = 3;
    for (var i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(i * 16 - 6, -12); ctx.lineTo(i * 16 + 6, -5); ctx.stroke();
    }
    if (!whole) { /* fatia separada para a janela */
      ctx.fillStyle = '#e8c98f'; rr(ctx, 38, -14, 10, 20, 4); ctx.fill();
      ctx.strokeStyle = '#c98d45'; ctx.lineWidth = 2; rr(ctx, 38, -14, 10, 20, 4); ctx.stroke();
    }
    ctx.restore();
  }
  function drawDisco(ctx, cx, cy, r, rot, aligned, t, shake, opts) {
    opts = opts || {};
    var wave = opts.wave == null ? 1 : opts.wave;   /* 0..1: marcas acendendo em sequência */
    var flare = opts.flare || 0;                    /* clarão ao encaixar */
    ctx.save(); ctx.translate(cx + (shake || 0), cy);
    var glow = (aligned ? 0.55 + Math.sin(t * 5) * 0.2 : 0.20) + flare * 0.7;
    var g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.85);
    g.addColorStop(0, 'rgba(255,190,90,' + clamp(glow, 0, 1) + ')');
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.85, 0, 7); ctx.fill();
    if (aligned || flare > 0) { /* raios do halo girando devagar */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.rotate(t * 0.22);
      for (var k = 0; k < 7; k++) {
        ctx.save(); ctx.rotate(k * Math.PI * 2 / 7);
        var rg = ctx.createLinearGradient(0, -r * 0.7, 0, -r * 1.65);
        rg.addColorStop(0, 'rgba(255,224,150,' + (0.20 + flare * 0.4) + ')');
        rg.addColorStop(1, 'rgba(255,224,150,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(-r * 0.09, -r * 0.7); ctx.lineTo(r * 0.09, -r * 0.7); ctx.lineTo(0, -r * 1.65);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    /* corpo de pedra com bevel, anéis e rachaduras entalhadas */
    var stone = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r);
    stone.addColorStop(0, '#574a38'); stone.addColorStop(0.7, '#3d3428'); stone.addColorStop(1, '#2a2318');
    ctx.fillStyle = stone;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
    ctx.strokeStyle = aligned ? '#ffd98a' : '#8a7648'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, r - 3, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(220,190,130,0.35)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,170,110,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.4;
    for (var c = 0; c < 9; c++) {
      var ca = rnd(c * 7.3) * Math.PI * 2, cr = r * (0.35 + rnd(c * 3.1) * 0.55);
      ctx.beginPath();
      ctx.moveTo(Math.cos(ca) * cr, Math.sin(ca) * cr);
      ctx.lineTo(Math.cos(ca + 0.35) * (cr + r * 0.13), Math.sin(ca + 0.35) * (cr + r * 0.13));
      ctx.stroke();
    }
    for (var rv = 0; rv < 14; rv++) { /* rebites */
      var ra = rv * Math.PI * 2 / 14 + rot * 0.0;
      ctx.fillStyle = 'rgba(216,186,120,0.75)';
      ctx.beginPath();
      ctx.arc(Math.cos(ra) * r * 0.93, Math.sin(ra) * r * 0.93, Math.max(1.6, r * 0.022), 0, 7);
      ctx.fill();
    }
    /* entalhe fixo no topo, brilhando quando a marca fria chega */
    ctx.save();
    if (aligned) { ctx.shadowColor = 'rgba(255,220,140,0.95)'; ctx.shadowBlur = 16; }
    ctx.fillStyle = aligned ? '#fff0bc' : '#cbb98f';
    ctx.beginPath();
    ctx.moveTo(-9, -r - 16); ctx.lineTo(9, -r - 16); ctx.lineTo(0, -r - 2);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    for (var i = 0; i < 7; i++) {
      var a = -Math.PI / 2 + rot + i * (Math.PI * 2 / 7);
      var mx = Math.cos(a) * r * 0.8, my = Math.sin(a) * r * 0.8;
      var cold = (i === 0);
      /* intensidade: onda sequencial depois do giro + proximidade do topo */
      var seq = clamp(wave * 8 - i, 0, 1);
      var nearTop = Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) / 1.1);
      var inten = 0.45 + seq * 0.55 + nearTop * 0.35 + flare * 0.8;
      if (cold) {
        ctx.save(); ctx.translate(mx, my); ctx.rotate(a + Math.PI / 2);
        var cg = ctx.createRadialGradient(0, 0, 1, 0, 0, 24 + flare * 22);
        cg.addColorStop(0, aligned ? 'rgba(255,232,170,0.95)' : 'rgba(150,200,255,0.8)');
        cg.addColorStop(1, 'rgba(150,200,255,0)');
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, 24 + flare * 22, 0, 7); ctx.fill();
        ctx.fillStyle = aligned ? '#ffe9b0' : '#7fa8c9';
        var cs = (0.9 + inten * 0.25) * (r / 110 + 0.35);
        ctx.scale(cs, cs);
        ctx.beginPath();
        ctx.moveTo(0, -14); ctx.lineTo(8.5, 6); ctx.lineTo(0, 2); ctx.lineTo(-8.5, 6);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = aligned ? 'rgba(255,255,240,0.9)' : 'rgba(220,240,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(0, -14); ctx.lineTo(4, 0); ctx.lineTo(0, 2); ctx.lineTo(-4, 0);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        if (aligned) drawSpark(ctx, mx, my, t, false);
      } else {
        var flick = 0.85 + Math.sin(t * 9 + i * 2.4) * 0.18;
        var fg = ctx.createRadialGradient(mx, my, 1, mx, my, 17 * inten);
        fg.addColorStop(0, 'rgba(255,230,160,' + clamp(0.95 * inten, 0, 1) + ')');
        fg.addColorStop(1, 'rgba(255,150,50,0)');
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(mx, my, 17 * inten, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffca6a';
        ctx.beginPath();
        ctx.ellipse(mx, my, 4.5 * flick * (0.7 + inten * 0.4), 8.5 * flick * (0.7 + inten * 0.4), a + Math.PI / 2, 0, 7);
        ctx.fill();
        ctx.fillStyle = '#fff3c8';
        ctx.beginPath(); ctx.ellipse(mx, my + 2, 2, 4 * flick, a + Math.PI / 2, 0, 7); ctx.fill();
      }
    }
    ctx.fillStyle = '#241d14';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, 7); ctx.fill();
    ctx.strokeStyle = '#c9a85c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, 7); ctx.stroke();
    ctx.save(); ctx.rotate(rot); /* estrela central gira junto */
    ctx.strokeStyle = 'rgba(255,220,150,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (var st = 0; st < 7; st++) {
      var sa = st * Math.PI * 2 / 7 - Math.PI / 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(sa) * r * 0.17, Math.sin(sa) * r * 0.17);
    }
    ctx.stroke(); ctx.restore();
    ctx.restore();
  }
  function drawGrandpaFallback(ctx, x, y, t, lantern) {
    ctx.save(); ctx.translate(x, y);
    var sway = Math.sin(t * 1.6) * 1.5;
    ctx.fillStyle = '#4a3b2c'; rr(ctx, -15, -58, 13, 58, 5); ctx.fill(); rr(ctx, 3, -58, 13, 58, 5); ctx.fill();
    ctx.fillStyle = '#6e5136'; rr(ctx, -24, -118 + sway * 0.3, 48, 66, 12); ctx.fill(); /* colete */
    ctx.fillStyle = '#e6d7b8'; rr(ctx, -10, -118 + sway * 0.3, 20, 66, 8); ctx.fill();  /* camisa */
    ctx.strokeStyle = '#6e5136'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-22, -108); ctx.lineTo(-32, -62); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(22, -108); ctx.lineTo(lantern ? 40 : 32, lantern ? -78 : -62); ctx.stroke();
    ctx.fillStyle = '#d9a878';
    ctx.beginPath(); ctx.arc(0, -134 + sway * 0.3, 19, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8e2d4'; /* barba e cabelo brancos */
    ctx.beginPath(); ctx.ellipse(0, -118 + sway * 0.3, 15, 18, 0, 0, Math.PI); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -146 + sway * 0.3, 18, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#2a2018';
    ctx.beginPath(); ctx.arc(-6, -136 + sway * 0.3, 2, 0, 7); ctx.arc(6, -136 + sway * 0.3, 2, 0, 7); ctx.fill();
    if (lantern) drawLantern(ctx, 46, -58, t);
    ctx.restore();
  }
  function drawLantern(ctx, x, y, t, glow) {
    glow = glow == null ? 1 : clamp(glow, 0, 1);
    var flick = 0.9 + Math.sin(t * 11) * 0.07 + Math.sin(t * 23 + 1) * 0.04;
    var R = (58 + glow * 95) * flick;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(x, y, 2, x, y, R);
    g.addColorStop(0, 'rgba(255,224,150,' + (0.34 + glow * 0.42) + ')');
    g.addColorStop(0.45, 'rgba(255,180,80,' + (0.14 + glow * 0.20) + ')');
    g.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
    ctx.restore();
    var drew = false;
    try {
      if (window.Art && window.Art.drawLantern) {
        window.Art.drawLantern(ctx, x, y, 1.12, t, { lit: glow > 0.04, glow: glow });
        drew = true;
      }
    } catch (e) { drew = false; }
    if (drew) return;
    ctx.strokeStyle = '#3a2f22'; ctx.lineWidth = 3;
    rr(ctx, x - 11, y - 18, 22, 34, 5); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y - 24, 7, Math.PI, 0); ctx.stroke();
    try {
      if (window.Art && window.Art.drawFlame) { window.Art.drawFlame(ctx, x, y + 8, 0.8 + glow * 0.35, t); return; }
    } catch (e) {}
    ctx.fillStyle = '#ffca6a';
    ctx.beginPath(); ctx.ellipse(x, y, 5, (10 + Math.sin(t * 7) * 1.6) * (0.5 + glow * 0.6), 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff0c0';
    ctx.beginPath(); ctx.ellipse(x, y + 3, 2.6, 5.5, 0, 0, 7); ctx.fill();
  }
  function drawMartaFallback(ctx, x, y, t) {
    ctx.save(); ctx.translate(x, y);
    var sway = Math.sin(t * 1.8 + 2) * 1.4;
    ctx.fillStyle = '#7a4a5e';
    ctx.beginPath();
    ctx.moveTo(-14, -104 + sway * 0.3); ctx.lineTo(14, -104 + sway * 0.3);
    ctx.lineTo(30, 0); ctx.lineTo(-30, 0); ctx.closePath(); ctx.fill(); /* vestido */
    ctx.fillStyle = '#e8dcc8'; rr(ctx, -13, -86 + sway * 0.3, 26, 52, 6); ctx.fill(); /* avental */
    ctx.strokeStyle = '#7a4a5e'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-14, -98); ctx.lineTo(-30, -56); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, -98); ctx.lineTo(30, -56); ctx.stroke();
    ctx.fillStyle = '#c98d5e';
    ctx.beginPath(); ctx.arc(0, -120 + sway * 0.3, 17, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a3226';
    ctx.beginPath(); ctx.arc(0, -132 + sway * 0.3, 17, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -146 + sway * 0.3, 8, 0, 7); ctx.fill(); /* coque */
    ctx.fillStyle = '#2a2018';
    ctx.beginPath(); ctx.arc(-5.5, -121 + sway * 0.3, 1.9, 0, 7); ctx.arc(5.5, -121 + sway * 0.3, 1.9, 0, 7); ctx.fill();
    /* bilha */
    ctx.fillStyle = '#a56c48';
    ctx.beginPath(); ctx.ellipse(-38, -34, 13, 17, 0, 0, 7); ctx.fill();
    rr(ctx, -44, -56, 12, 10, 3); ctx.fill();
    ctx.restore();
  }
  function drawNPC(ctx, kind, x, y, t, lantern, opts) {
    opts = opts || {};
    var dir = opts.dir < 0 ? -1 : 1;
    var state = opts.state || 'idle';
    var hop = opts.hop || 0;
    var talkBob = state === 'talk' ? Math.sin(t * 10.5) * 1.3 : 0;
    var idleBob = state === 'frozen' ? 0 : Math.sin(t * 1.9 + (kind === 'marta' ? 2 : 0)) * 1.1;
    var yy = y + hop + talkBob + idleBob;
    var frame = state === 'frozen' ? 0 : Math.floor(t * 2.2) % 4;
    var drew = false;
    try {
      if (window.Art) {
        var o = {
          t: t, state: state, dir: dir, lantern: !!lantern, lit: true,
          basket: kind === 'marta', squash: state === 'surprise' ? 0.02 : 0,
          wave: state === 'wave', frozen: state === 'frozen'
        };
        if (kind === 'tomas' && window.Art.drawGrandpa) { window.Art.drawGrandpa(ctx, x, yy, dir, frame, o); drew = true; }
        if (kind === 'marta' && window.Art.drawMarta) { window.Art.drawMarta(ctx, x, yy, dir, frame, o); drew = true; }
      }
    } catch (e) { drew = false; }
    if (!drew) {
      ctx.save(); ctx.translate(x, yy); ctx.scale(dir, 1); ctx.translate(-x, -yy);
      if (kind === 'tomas') drawGrandpaFallback(ctx, x, yy, state === 'frozen' ? 0 : t, lantern);
      else drawMartaFallback(ctx, x, yy, state === 'frozen' ? 0 : t);
      ctx.restore();
    } else if (lantern) {
      drawLantern(ctx, x + dir * 46, yy - 58, t, opts.glow);
    }
  }
  function drawShadowFigure(ctx, x, y, t, alpha) {
    var breathe = 1 + Math.sin(t * 1.6) * 0.008; // presença da Sombra, sem pulsar gelatinoso
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(x, y); ctx.scale(breathe, breathe); ctx.translate(-x, -y);
    var drew = false;
    try {
      if (window.Art && window.Art.drawShadow) {
        window.Art.drawShadow(ctx, 'chamador', x, y, t, 1,
          { alpha: clamp(alpha, 0, 1), state: 'chamador', mouth: 0.5 + Math.sin(t * 2.2) * 0.3 });
        drew = true;
      }
    } catch (e) {}
    if (!drew) {
      ctx.fillStyle = '#0c0f1e';
      ctx.beginPath();
      ctx.moveTo(x - 26, y);
      ctx.quadraticCurveTo(x - 30, y - 150, x, y - 196 + Math.sin(t * 1.3) * 4);
      ctx.quadraticCurveTo(x + 30, y - 150, x + 26, y);
      ctx.quadraticCurveTo(x, y - 16, x - 26, y);
      ctx.fill();
    }
    ctx.restore();
    /* olhos na sombra, pulsando com a voz */
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var eyeA = clamp(alpha, 0, 1) * (0.55 + Math.sin(t * 3.1) * 0.30);
    var eg = ctx.createRadialGradient(x, y - 168, 2, x, y - 168, 44);
    eg.addColorStop(0, 'rgba(170,150,255,' + eyeA * 0.5 + ')');
    eg.addColorStop(1, 'rgba(170,150,255,0)');
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(x, y - 168, 44, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(205,225,255,' + eyeA + ')';
    ctx.beginPath(); ctx.arc(x - 8.5, y - 168, 3.1, 0, 7); ctx.arc(x + 8.5, y - 168, 3.1, 0, 7); ctx.fill();
    ctx.restore();
  }
  function drawWell(ctx, x, y, bucketUp, t, swing) {
    t = t || 0; swing = swing || 0;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.beginPath(); ctx.ellipse(0, 4, 66, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#8a8578'; rr(ctx, -58, -64, 116, 64, 8); ctx.fill();
    ctx.fillStyle = '#6e6a5e';
    for (var i = 0; i < 4; i++) { rr(ctx, -52 + i * 28, -56 + (i % 2) * 22, 24, 16, 4); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rr(ctx, -58, -64, 116, 7, 4); ctx.fill();
    /* boca do poço: água escura com ondulação e brilho */
    ctx.fillStyle = '#141a26';
    ctx.beginPath(); ctx.ellipse(0, -64, 46, 12, 0, 0, 7); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0, -64, 46, 12, 0, 0, 7); ctx.clip();
    for (var wv = 0; wv < 3; wv++) {
      var ph = (t * 0.55 + wv / 3) % 1;
      ctx.strokeStyle = 'rgba(140,200,240,' + (1 - ph) * 0.55 + ')';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(0, -64, 8 + ph * 38, 2.5 + ph * 9, 0, 0, 7); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(190,230,255,' + (0.25 + Math.sin(t * 2.6) * 0.14) + ')';
    ctx.beginPath(); ctx.ellipse(-14 + Math.sin(t * 1.3) * 6, -66, 13, 3, 0, 0, 7); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#5e4630';
    rr(ctx, -66, -168, 10, 108, 4); ctx.fill(); rr(ctx, 56, -168, 10, 108, 4); ctx.fill();
    rr(ctx, -72, -182, 144, 14, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-72, -175); ctx.lineTo(72, -175); ctx.stroke();
    ctx.fillStyle = '#7a4a3a';
    ctx.beginPath(); ctx.moveTo(-82, -178); ctx.lineTo(0, -216); ctx.lineTo(82, -178); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,200,150,0.28)';
    ctx.beginPath(); ctx.moveTo(-82, -178); ctx.lineTo(0, -216); ctx.lineTo(6, -178); ctx.closePath(); ctx.fill();
    /* corda e balde balançando como pêndulo */
    var by = -70 - bucketUp * 78;
    var bx = Math.sin(swing) * (by + 176) * 0.55;
    ctx.strokeStyle = '#c9b48a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -176); ctx.lineTo(bx, by - 16); ctx.stroke();
    ctx.save(); ctx.translate(bx, by); ctx.rotate(swing * 0.7);
    ctx.fillStyle = '#8a6238';
    ctx.beginPath();
    ctx.moveTo(-17, -16); ctx.lineTo(17, -16); ctx.lineTo(13, 14); ctx.lineTo(-13, 14);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5e4020'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-15.5, -4); ctx.lineTo(15.5, -4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(14, 8); ctx.stroke();
    if (bucketUp > 0.25) {
      ctx.fillStyle = 'rgba(140,200,240,0.92)';
      ctx.beginPath(); ctx.ellipse(0, -15, 15, 4 + Math.sin(t * 4) * 0.7, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(230,248,255,0.85)';
      ctx.beginPath(); ctx.ellipse(-5 + Math.sin(t * 3.1) * 3, -16, 5, 1.6, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
    if (bucketUp > 0.55) { /* gotas pingando do balde cheio */
      ctx.fillStyle = 'rgba(160,215,250,0.85)';
      for (var d = 0; d < 3; d++) {
        var cyc = (t * 0.9 + d / 3) % 1;
        ctx.beginPath();
        ctx.ellipse(bx - 10 + d * 10, by + 16 + cyc * 44, 1.8, 2.8, 0, 0, 7);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  function marker(ctx, x, y, label, t) {
    var bob = Math.sin(t * 4) * 4;
    var pulse = 0.5 + 0.5 * Math.sin(t * 4.6);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,217,138,' + (0.25 + pulse * 0.45) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y + bob, 19 + pulse * 6, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(20,16,10,0.85)';
    ctx.beginPath(); ctx.arc(x, y + bob, 15, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y + bob, 15, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffe9b0';
    ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('E', x, y + bob + 1);
    ctx.fillStyle = 'rgba(255,233,176,' + (0.55 + pulse * 0.45) + ')';
    ctx.beginPath();
    ctx.moveTo(x - 7, y + bob + 22); ctx.lineTo(x + 7, y + bob + 22); ctx.lineTo(x, y + bob + 31);
    ctx.closePath(); ctx.fill();
    if (label) {
      ctx.font = '15px Georgia, serif';
      var w = ctx.measureText(label).width + 24;
      /* centro clampado na tela (core) e de volta ao mundo: a etiqueta
         não corta na borda mesmo com lookahead/zoom/shake */
      var lx = x, ly = y + bob - 35;
      try {
        var Gc = window.Game;
        if (Gc && Gc.labelPos && Gc.screenToWorld) {
          var pos = Gc.labelPos(x, ly, w, 25, 10);
          var wp = Gc.screenToWorld(pos.x, pos.y);
          lx = wp.x; ly = wp.y;
        }
      } catch (e) {}
      ctx.fillStyle = 'rgba(20,16,10,0.80)';
      rr(ctx, lx - w / 2, ly - 13, w, 25, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(255,217,138,0.45)'; ctx.lineWidth = 1.2;
      rr(ctx, lx - w / 2, ly - 13, w, 25, 12); ctx.stroke();
      ctx.fillStyle = '#f2e6cc';
      ctx.fillText(label, lx, ly);
    }
    ctx.restore();
  }

  /* ---------- fábrica de cenas de exploração lateral ---------- */
  function exploreScene(cfg) {
    var scene = {
      groundY: GROUND,
      grade: cfg.grade || (cfg.ambient === 'limiar' ? 'limiar'
        : cfg.ambient === 'largo' ? 'vila' : 'casa'),
      busy: false, pendingSay: null, cooldownUntil: 0, t: 0,
      mode: null, freezeX: null, hop: {}, talkWho: null, sayT: 0, frozenT: 0,
      enter: function (G) {
        scene.t = 0; scene.busy = false; scene.pendingSay = null; scene.mode = null;
        scene.hop = {}; scene.talkWho = null; scene.sayT = 0; scene.frozenT = 0;
        scene.shakeT = 0; scene.zoomFx = null; scene.ambT = 9 + Math.random() * 7;
        particles.length = 0; rings.length = 0; floats.length = 0;
        scene._prevIn = { action: true, left: false, right: false };
        try { G.state.chapter = 1; } catch (e) {}
        if (G.player) {
          var spawn = F(G, 'c1_spawn');
          G.player.x = (typeof spawn === 'number') ? spawn : cfg.spawn;
          G.player.y = GROUND; G.player.vx = 0; G.player.vy = 0;
          setF(G, 'c1_spawn', null);
        }
        scene._lastX = G.player ? G.player.x : cfg.spawn;
        scene._stepAcc = 0; scene._stepAlt = false;
        scene._prevGround = true; scene._prevVy = 0;
        refreshObjective(G);
        if (cfg.onEnter) cfg.onEnter(G, scene);
      },
      exit: function () {
        if (activeKey === scene._key) activeKey = null;
        if (activeClick === scene._click) activeClick = null;
      },
      update: function (G, dt) {
        scene.t += dt;
        if (scene.busy) scene.sayT = (scene.sayT || 0) + dt;
        scene.frozenT = (scene.frozenT || 0) + dt * (1 - (scene.hookPhase || 0));
        pumpSay(G, scene, dt);
        updateFx(dt);
        for (var hk in scene.hop) scene.hop[hk].t += dt;
        /* shake/zoom são do core; nada local p/ atualizar aqui */
        var ed = edges(G, scene);
        /* juice do Elian: poeira nos passos, squash no pulo/pouso */
        if (G.player) {
          var pl = G.player;
          var dx = pl.x - (scene._lastX == null ? pl.x : scene._lastX);
          scene._lastX = pl.x;
          if (!scene.busy && !scene.mode && pl.onGround && Math.abs(dx) > 0.01) {
            scene._stepAcc += Math.abs(dx);
            if (scene._stepAcc > 54) {
              scene._stepAcc = 0; scene._stepAlt = !scene._stepAlt;
              burst(pl.x - (pl.dir || 1) * 9, GROUND - 3, {
                n: 5, speed: 34, up: 16, life: 0.55, size: 2.6, gravity: 60,
                colors: cfg.ambient === 'limiar'
                  ? ['#bcd6f2', '#eaf4ff'] : ['#d8c8a8', '#efe2c4', '#b8a888']
              });
              if (scene._stepAlt) sfx('passo');
            }
          }
          if (!scene._prevGround && pl.onGround && scene._prevVy > 260) {
            burst(pl.x, GROUND - 2, {
              n: 10, speed: 58, up: 22, life: 0.6, size: 2.8, gravity: 90,
              colors: ['#d8c8a8', '#efe2c4']
            });
            ringFx(pl.x, GROUND - 4, '216,200,168', 34, 0.45);
          }
          scene._prevGround = !!pl.onGround;
          scene._prevVy = pl.vy || 0;
        }
        /* Limiar abafado: um passo distante de vez em quando, e só */
        if (cfg.ambient === 'limiar' && !scene.busy && !scene.mode) {
          scene.ambT -= dt;
          if (scene.ambT <= 0) { scene.ambT = 13 + Math.random() * 8; sfx('passo'); }
        }
        if (cfg.onUpdate) cfg.onUpdate(G, scene, dt, ed);
        if (!G.player) return;
        G.player.x = clamp(G.player.x, 36, W - 36);
        if (scene.mode || scene.busy) { /* congelado em puzzle/cartela/evento */
          if (scene.freezeX !== null && scene.mode) G.player.x = scene.freezeX;
          G.player.vx = 0;
        }
        if (scene.busy || scene.mode) return;
        if (now() < scene.cooldownUntil) return;
        var near = nearestPoint(G, scene);
        if (near && ed.action) {
          sfx('dialogo');
          if (Math.abs(near.x - G.player.x) > 24) G.player.dir = near.x > G.player.x ? 1 : -1;
          squashKick(G, 1.7);
          var cols = cfg.ambient === 'limiar' ? ['#bfe0ff', '#e8f4ff', '#7fa8c9']
            : cfg.ambient === 'largo' ? ['#ffd98a', '#fff3c8', '#a8d88a']
            : ['#ffd98a', '#fff3c8', '#ffb45e'];
          juice(G, scene, near.x, GROUND - 96, cols, 15);
          zoomPulse(G, scene, near.x, GROUND - 110, 0.035);
          near.run(G, scene);
        }
      },
      draw: function (G, ctx, w, h) {
        ctx.save();
        cfg.draw(G, scene, ctx);
        ctx.restore();
        if (cfg.lights) {
          var lts = cfg.lights(G, scene);
          for (var li = 0; li < lts.length; li++)
            fxCall(G, 'light', [lts[li].x, lts[li].y, lts[li].r, lts[li].color, lts[li].i]);
        }
        drawAmbient(ctx, scene, cfg.ambient, G);
        drawForeground(ctx, scene, cfg.ambient, G);
        if (!scene.busy && !scene.mode && cfg.glowPoints)
          drawGlowPoints(ctx, scene, cfg.glowPoints(G, scene));
        drawFx(ctx);
        if (!scene.busy && !scene.mode && G.player) {
          var near = nearestPoint(G, scene);
          if (near) marker(ctx, near.x, GROUND - 128, near.label, scene.t);
        }
        drawPortraitMedallion(ctx, scene);
        if (cfg.drawOverlay) cfg.drawOverlay(G, scene, ctx);
        drawFlash(ctx);
      },
      points: cfg.points,
      objectiveTarget: cfg.objectiveTarget || null
    };
    function nearestPoint(G, sc) {
      if (!G.player || !cfg.points) return null;
      var pts = cfg.points(G, sc), best = null, bd = 1e9;
      for (var i = 0; i < pts.length; i++) {
        var d = Math.abs(G.player.x - pts[i].x);
        if (d < (pts[i].radius || 95) && d < bd) { bd = d; best = pts[i]; }
      }
      return best;
    }
    scene.nearest = nearestPoint;
    return scene;
  }
  function doorTo(G, sceneId, spawnX) {
    /* luz vazando pela porta: clarão quente que atravessa a troca de cena */
    sfx('porta');
    localFlash('255,236,200', 0.30);
    fxCall(G, 'transition', ['fade', null, { dur: 0.28 }]);
    setF(G, 'c1_spawn', spawnX);
    gotoScene(G, sceneId);
  }
  function clueToast(G, name) {
    toast(G, 'Pista do Limiar: ' + name + ' (' + clues(G) + '/4)');
    sfx('item');
    if (G.player) {
      burst(G.player.x, GROUND - 110, {
        n: 20, colors: ['#bfe0ff', '#e8f4ff', '#ffd98a'], shape: 'spark', speed: 85
      });
      ringFx(G.player.x, GROUND - 100, '160,205,255', 58, 0.8);
      floatText(G.player.x, GROUND - 152, '✦ Pista do Limiar', '#bfe0ff', 18);
    }
  }

  /* ================================================================
     CUTSCENE — A Noite Estilhaçada
     ================================================================ */
  var PANELS = [
    'Antes de haver reis ou estradas, Eldoria dormia sob o Véu: um céu fino como vidro, que separava o mundo dos vivos de tudo o que não devia ter nome. Nas serras, famílias de guardiões mantinham acesas as Sete Chamas da Vigília, para que a noite soubesse onde terminar.',
    'Então veio a Noite Estilhaçada. O Véu rachou de ponta a ponta, e pelas fendas desceram as Sombras — levando vidas, levando lembranças, levando até o som dos sinos. Quem olhou para o céu naquela noite nunca mais dormiu do mesmo jeito.',
    'Foram os magos que costuraram o que restou: ergueram as Sete Chamas bem alto, uma em cada serra, e juraram que, enquanto uma única chama ardesse, nenhuma Sombra cruzaria inteira. O Véu se fechou. Mas cicatriz, todo mundo sabe, é só uma porta que aprendeu a esperar.',
    'Séculos depois, em Brumavale, uma casinha de porta azul guardava a chama da serra mais próxima. Tomás e Lúcia vigiaram juntos por cinquenta anos; quando Lúcia partiu, Tomás ficou — e toda manhã separa a primeira fatia do pão para a janela, como sempre.',
    'Agora, uma das Sete Chamas enfraquece. E do outro lado do Véu, alguma coisa antiga aprendeu a escutar: aprendeu os nomes, os apelidos, o jeitinho de chamar de quem a gente ama. Ela só precisa que alguém responda.',
    'Naquela manhã, Elian, de nove anos, acordou na casa do avô como em qualquer outra manhã. O cobertor dobrado do mesmo jeito, o cavalinho Trovão no canto, o Piu na janela. Só tinha um problema: a casa estava quieta. Quieta demais.'
  ];
  /* Ken Burns por painel + trilha sincronizada com a narração.
     Painel 2 = o rasgo do Véu (clímax); 5 = a voz que escuta; 6 = silêncio. */
  var PANEL_FX = [
    { z0: 1.08, z1: 1.17, px: -28, py: -8, embers: 0.30, stars: 1.0 },
    { z0: 1.13, z1: 1.25, px: 18, py: 6, embers: 1.0, stars: 0.6 },
    { z0: 1.17, z1: 1.08, px: -14, py: 10, embers: 0.70, stars: 0.4 },
    { z0: 1.06, z1: 1.13, px: 24, py: -6, embers: 0.22, stars: 0.15 },
    { z0: 1.12, z1: 1.21, px: -10, py: 4, embers: 0.12, stars: 0.55 },
    { z0: 1.05, z1: 1.11, px: 0, py: -12, embers: 0.0, stars: 0.10 }
  ];
  var PANEL_MUSIC = ['noite', 'noite', 'vila', 'casa', 'noite', null];
  function panelWords(i) { return PANELS[i].split(' '); }
  function revealDur(i) { return clamp(panelWords(i).length / 9.5, 2.8, 5.2); }
  function drawPanelKB(ctx, idx, u, alpha) {
    var fx = PANEL_FX[idx];
    var e = easeInOut(u);
    var zoom = lerp(fx.z0, fx.z1, e);
    var panX = lerp(-fx.px, fx.px, e), panY = lerp(-fx.py, fx.py, e);
    var im = img('../cutscene/art/scene-' + (idx + 1) + '.webp');
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    if (!drawCover(ctx, im, zoom, panX, panY)) {
      var drew = false;
      try {
        if (window.Art && window.Art.drawPanel) { window.Art.drawPanel(ctx, im, u * 9); drew = true; }
      } catch (err) {}
      if (!drew) {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#101a3e'); g.addColorStop(1, '#060a18');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
    }
    ctx.restore();
  }
  var cutscene = {
    noPlayer: true,
    grade: 'noite',
    enter: function (G) {
      this.t = 0; this.panel = 0; this.panelT = 0; this.done = false;
      this.prevPanel = -1; this.fadeT = 1; this.letterboxT = 0;
      this.climaxDone = false; this.shakeT = 0; this.shakeAmp = 0; this.shakeDur = 0.4;
      this._prevIn = { action: true, left: false, right: false };
      particles.length = 0; rings.length = 0; floats.length = 0;
      try { G.state.chapter = 1; } catch (e) {}
      objective(G, 'A Noite Estilhaçada');
      music(PANEL_MUSIC[0]);
      fxCall(G, 'ambient', ['brasas', true, { rate: 2.4 }]);
      for (var i = 1; i <= 6; i++) img('../cutscene/art/scene-' + i + '.webp');
      var self = this;
      this._key = function (ev) {
        var k = (ev.key || '').toLowerCase();
        if (k === 'p' || k === 'escape') self.finish(G);
        else if (k === 'e' || k === ' ' || k === 'enter') self.advance(G);
      };
      this._click = function (x, y) {
        if (x > W - 150 && y < 64) self.finish(G);
        else self.advance(G);
      };
      activeKey = this._key; activeClick = this._click;
    },
    exit: function () {
      if (activeKey === this._key) activeKey = null;
      if (activeClick === this._click) activeClick = null;
    },
    advance: function (G) {
      if (this.done || now() < (this.lockUntil || 0)) return;
      this.lockUntil = now() + 320;
      /* primeiro toque completa a legenda; o segundo avança o painel */
      if (this.panelT < revealDur(this.panel)) {
        this.panelT = revealDur(this.panel);
        sfx('dialogo');
        return;
      }
      sfx('dialogo'); sfx('fagulha');
      if (this.panel >= PANELS.length - 1) { this.finish(G); return; }
      this.prevPanel = this.panel;
      this.panel++; this.panelT = 0; this.fadeT = 0; this.climaxDone = false;
      music(PANEL_MUSIC[this.panel]);
      burst(W / 2, H - 70, {
        n: 14, colors: ['#ffd98a', '#ffb45e', '#fff3c8'], shape: 'spark',
        speed: 70, up: 60, gravity: -30, life: 1.1, size: 2.4
      });
    },
    finish: function (G) {
      if (this.done) return;
      this.done = true;
      localFlash('255,244,220', 0.45);
      music(null); /* o Limiar é silêncio */
      setF(G, 'c1_cutscene_done', true);
      checkpoint(G, 'cap1-quarto-limiar');
      var go = function () { setF(G, 'c1_spawn', 200); gotoScene(G, 'cap1-quarto-limiar'); };
      try { if (G.fade) { G.fade(go); return; } } catch (e) {}
      go();
    },
    update: function (G, dt) {
      this.t += dt; this.panelT += dt;
      this.fadeT = Math.min(1, this.fadeT + dt / 0.95);
      this.letterboxT = Math.min(1, this.letterboxT + dt / 0.9);
      if (this.shakeT > 0) this.shakeT -= dt;
      updateFx(dt);
      /* batidas sincronizadas com a narração */
      if (!this.climaxDone) {
        if (this.panel === 1 && this.panelT >= 1.15) {
          this.climaxDone = true;
          localFlash('212,232,255', 0.58);
          shakeScene(G, this, 7, 0.55);
          sfx('dano'); sfx('clarao'); sfx('vento');
          fxCall(G, 'flash', ['#d4e8ff', 0.55, 0.35]);
          fxCall(G, 'hitStop', [120]);
          burst(W / 2, 150, {
            n: 42, colors: ['#ffb45e', '#ff8a4a', '#fff3c8', '#bfe0ff'],
            shape: 'spark', speed: 190, up: 40, gravity: 150, life: 1.3, size: 2.8
          });
          ringFx(W / 2, 150, '190,220,255', 330, 1.1);
        } else if (this.panel === 2 && this.panelT >= 0.6) {
          this.climaxDone = true;
          sfx('chama');
          burst(W / 2, H - 120, {
            n: 26, colors: ['#ffd98a', '#ffb45e', '#fff3c8'],
            speed: 80, up: 90, gravity: -45, life: 1.5, size: 2.6
          });
        } else if (this.panel === 4 && this.panelT >= 0.8) {
          this.climaxDone = true;
          sfx('sussurro'); sfx('sino');
          shakeScene(G, this, 2.5, 0.6);
        } else if (this.panel === 5 && this.panelT >= 0.5) {
          this.climaxDone = true;
          sfx('passo'); /* um passo só, na casa parada */
        }
      }
      var ed = edges(G, this);
      if (ed.action) this.advance(G);
      if (this.panelT >= 7) this.advance(G);
    },
    draw: function (G, ctx) {
      var fx = PANEL_FX[this.panel];
      ctx.fillStyle = '#070a16'; ctx.fillRect(0, 0, W, H);
      ctx.save();
      /* crossfade entre painéis, cada um no seu Ken Burns */
      if (this.prevPanel >= 0 && this.fadeT < 1)
        drawPanelKB(ctx, this.prevPanel, 1, 1);
      drawPanelKB(ctx, this.panel, clamp(this.panelT / 7, 0, 1), easeInOut(this.fadeT));
      /* estrelas cintilando sobre a pintura */
      if (fx.stars > 0) {
        ctx.save();
        for (var i = 0; i < 70; i++) {
          var sx = rnd(i * 3.3) * W, sy = rnd(i * 7.1) * 300;
          ctx.globalAlpha = fx.stars * (0.25 + 0.65 * Math.abs(Math.sin(this.t * 0.9 + i * 1.7)));
          ctx.fillStyle = i % 7 === 0 ? '#ffe9b8' : '#dfe9ff';
          var ss = i % 11 === 0 ? 2.3 : 1.4;
          ctx.fillRect(sx, sy, ss, ss);
        }
        ctx.restore();
      }
      /* brasas subindo */
      if (fx.embers > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        var nEmber = Math.floor(38 * fx.embers);
        for (var j = 0; j < nEmber; j++) {
          var cyc = (this.t * (0.07 + rnd(j * 3) * 0.09) + rnd(j * 13)) % 1;
          var ex = rnd(j * 5.7) * W + Math.sin(this.t * 1.6 + j * 2.3) * 22;
          var ey = H - cyc * (H - 40);
          ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.85;
          ctx.fillStyle = j % 4 === 0 ? '#fff0c0' : '#ffab54';
          ctx.beginPath(); ctx.arc(ex, ey, 1.2 + rnd(j) * 1.9, 0, 7); ctx.fill();
        }
        ctx.restore();
      }
      /* o rasgo no céu, depois do clímax do painel 2 */
      if (this.panel === 1 && this.climaxDone) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        var crackA = 0.5 + Math.sin(this.t * 17) * 0.22 + Math.sin(this.t * 41) * 0.12;
        ctx.strokeStyle = 'rgba(205,232,255,' + crackA + ')';
        ctx.lineWidth = 2.4; ctx.shadowColor = 'rgba(160,205,255,0.9)'; ctx.shadowBlur = 14;
        ctx.beginPath();
        var cx0 = 120, cy0 = 84;
        ctx.moveTo(cx0, cy0);
        for (var s2 = 1; s2 <= 9; s2++)
          ctx.lineTo(cx0 + s2 * 82, cy0 + Math.sin(s2 * 2.7) * 34 + (s2 % 2 ? 16 : -12));
        ctx.stroke();
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(368, 96); ctx.lineTo(420, 158); ctx.lineTo(402, 206);
        ctx.moveTo(612, 78); ctx.lineTo(668, 140); ctx.lineTo(646, 188);
        ctx.stroke();
        ctx.restore();
      }
      /* olhos na sombra no painel da voz */
      if (this.panel === 4 && this.panelT > 1) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        var spots = [[150, 212], [812, 192]];
        for (var e2 = 0; e2 < spots.length; e2++) {
          var ea = clamp((this.panelT - 1) / 1.6, 0, 1) * (0.4 + Math.sin(this.t * 2.4 + e2 * 3) * 0.25);
          ctx.fillStyle = 'rgba(205,225,255,' + ea + ')';
          ctx.beginPath();
          ctx.arc(spots[e2][0] - 9, spots[e2][1], 2.8, 0, 7);
          ctx.arc(spots[e2][0] + 9, spots[e2][1], 2.8, 0, 7);
          ctx.fill();
        }
        ctx.restore();
      }
      if (this.panel === 5) frozenDust(ctx, this.t * 0.35, 46);
      vignettePulse(ctx, this.t, this.panel === 4 ? 0.66 : 0.44);
      /* grão de filme sutil */
      ctx.save(); ctx.fillStyle = '#fff';
      for (var gr = 0; gr < 70; gr++) {
        ctx.globalAlpha = Math.random() * 0.045;
        ctx.fillRect(Math.random() * W, Math.random() * H, 1.4, 1.4);
      }
      ctx.restore();
      ctx.restore(); /* fim do shake */

      drawFx(ctx);
      if (this.panel === 1 && this.climaxDone)
        fxCall(G, 'light', [W / 2, 150, 360, '#bfe0ff', 0.5]);
      else if (this.panel === 2 || this.panel === 3)
        fxCall(G, 'light', [W / 2, H - 130, 330, '#ffb84d', 0.34]);
      else if (this.panel === 4)
        fxCall(G, 'light', [812, 192, 180, '#8a7ad8', 0.30]);

      /* título de abertura */
      if (this.panel === 0 && this.panelT < 3.6) {
        ctx.save();
        var ta = clamp(Math.min(this.panelT / 0.9, (3.6 - this.panelT) / 0.9), 0, 1);
        ctx.globalAlpha = ta;
        ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 16;
        ctx.fillStyle = '#f6ecd4';
        ctx.font = '46px Georgia, serif';
        drawSpaced(ctx, 'A Noite Estilhaçada', W / 2, 118 - (1 - easeOut(clamp(this.panelT / 0.9, 0, 1))) * 14, 3);
        ctx.shadowBlur = 0;
        var ruleW = 190 * easeOut(clamp(this.panelT / 1.2, 0, 1));
        ctx.strokeStyle = 'rgba(232,201,138,0.85)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(W / 2 - ruleW, 138); ctx.lineTo(W / 2 + ruleW, 138); ctx.stroke();
        ctx.font = 'italic 18px Georgia, serif'; ctx.fillStyle = '#cbb98f';
        ctx.fillText('— abertura —', W / 2, 166);
        ctx.restore();
      }

      /* legenda: caixa elegante, palavras surgindo uma a uma */
      var boxY = H - 172, boxH = 112;
      var bg = ctx.createLinearGradient(0, boxY, 0, boxY + boxH);
      bg.addColorStop(0, 'rgba(10,10,22,0.82)');
      bg.addColorStop(1, 'rgba(6,6,16,0.90)');
      ctx.fillStyle = bg;
      rr(ctx, 70, boxY, W - 140, boxH, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(220,190,130,0.5)'; ctx.lineWidth = 1.5;
      rr(ctx, 70, boxY, W - 140, boxH, 14); ctx.stroke();
      ctx.strokeStyle = 'rgba(220,190,130,0.18)'; ctx.lineWidth = 1;
      rr(ctx, 76, boxY + 6, W - 152, boxH - 12, 10); ctx.stroke();
      ctx.font = '19px Georgia, serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      var words = panelWords(this.panel);
      var reveal = clamp(this.panelT / revealDur(this.panel), 0, 1) * words.length;
      var wx = 98, wy = boxY + 38, maxX = W - 98, spaceW = ctx.measureText(' ').width;
      ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4;
      for (var wi = 0; wi < words.length; wi++) {
        var ww = ctx.measureText(words[wi]).width;
        if (wx + ww > maxX && wx > 98) { wx = 98; wy += 27; }
        var wa = clamp((reveal - wi) * 1.6, 0, 1);
        if (wa > 0) {
          ctx.globalAlpha = wa;
          ctx.fillStyle = '#f4ead2';
          ctx.fillText(words[wi], wx, wy + (1 - easeOut(wa)) * 7);
        }
        wx += ww + spaceW;
      }
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;

      /* letterbox que entra deslizando */
      var barH = 56 * easeOut(this.letterboxT);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, barH); ctx.fillRect(0, H - barH, W, barH);

      /* progresso em segmentos */
      var segW = 36, segGap = 9, totalW = PANELS.length * segW + (PANELS.length - 1) * segGap;
      for (var si = 0; si < PANELS.length; si++) {
        var sx2 = W / 2 - totalW / 2 + si * (segW + segGap);
        ctx.fillStyle = 'rgba(240,230,210,0.22)';
        rr(ctx, sx2, H - 30, segW, 4, 2); ctx.fill();
        var fill = si < this.panel ? 1 : si === this.panel ? clamp(this.panelT / 7, 0, 1) : 0;
        if (fill > 0) {
          ctx.fillStyle = '#ffd98a';
          rr(ctx, sx2, H - 30, segW * fill, 4, 2); ctx.fill();
        }
      }
      ctx.fillStyle = 'rgba(240,230,210,' + (this.panel === 0 ? 0.75 : 0.45) + ')';
      ctx.font = '14px Georgia, serif'; ctx.textAlign = 'left';
      ctx.fillText('E / clique: continuar', 24, H - 20);
      var skipPulse = 0.75 + Math.sin(this.t * 3) * 0.25;
      ctx.fillStyle = 'rgba(8,8,16,0.72)';
      rr(ctx, W - 138, 10, 118, 36, 18); ctx.fill();
      ctx.strokeStyle = 'rgba(220,190,130,' + skipPulse + ')'; ctx.lineWidth = 1.5;
      rr(ctx, W - 138, 10, 118, 36, 18); ctx.stroke();
      ctx.fillStyle = '#ffe9b0'; ctx.textAlign = 'center';
      ctx.font = 'bold 16px Georgia, serif';
      ctx.fillText('Pular ▸  (P)', W - 79, 34);
      drawFlash(ctx);
    }
  };

  /* ================================================================
     CAPÍTULO I — O Limiar (quarto / sala / corredor congelados)
     ================================================================ */
  function chapterCard(ctx, title, sub, t, hint, cardT) {
    var u = cardT == null ? 1 : easeOut(clamp(cardT / 0.85, 0, 1));
    var bg = ctx.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.5, 640);
    bg.addColorStop(0, 'rgba(26,24,52,0.94)');
    bg.addColorStop(1, 'rgba(5,6,16,0.97)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    /* estrelas + brasas da cartela */
    ctx.save();
    for (var i = 0; i < 80; i++) {
      ctx.globalAlpha = (0.2 + 0.6 * Math.abs(Math.sin(t * 0.8 + i * 1.9))) * u;
      ctx.fillStyle = i % 7 === 0 ? '#ffe9b8' : '#dfe9ff';
      ctx.fillRect(rnd(i * 3.3) * W, rnd(i * 7.1) * H * 0.8, 1.6, 1.6);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (var j = 0; j < 22; j++) {
      var cyc = (t * (0.05 + rnd(j * 3) * 0.05) + rnd(j * 13)) % 1;
      ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.8 * u;
      ctx.fillStyle = j % 4 === 0 ? '#fff0c0' : '#ffab54';
      ctx.beginPath();
      ctx.arc(rnd(j * 5.7) * W + Math.sin(t * 1.4 + j * 2.3) * 18, H - cyc * (H - 60),
        1.2 + rnd(j) * 1.8, 0, 7);
      ctx.fill();
    }
    ctx.restore();
    /* chama da vigília sobre o título */
    ctx.save();
    ctx.globalAlpha = u;
    ctx.translate(W / 2, 196 + Math.sin(t * 2.2) * 3);
    var fs = 0.7 + u * 0.45;
    ctx.scale(fs, fs); ctx.translate(-W / 2, -196);
    var drewFlame = false;
    try {
      if (window.Art && window.Art.drawFlame) { window.Art.drawFlame(ctx, W / 2, 214, 1.05, t); drewFlame = true; }
    } catch (e) {}
    if (!drewFlame) drawSpark(ctx, W / 2, 190, t, false);
    ctx.restore();
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.save();
    ctx.globalAlpha = u;
    ctx.font = 'italic 20px Georgia, serif'; ctx.fillStyle = '#cbb98f';
    ctx.fillText(sub, W / 2, 268 - (1 - u) * 12);
    ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 18;
    ctx.font = '47px Georgia, serif'; ctx.fillStyle = '#f6ecd4';
    drawSpaced(ctx, title, W / 2, 322 - (1 - u) * 16, 2);
    ctx.shadowBlur = 0;
    var ruleW = 170 * u;
    ctx.strokeStyle = 'rgba(232,201,138,0.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(W / 2 - ruleW, 350); ctx.lineTo(W / 2 + ruleW, 350); ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.save(); ctx.translate(W / 2, 350); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-4.5, -4.5, 9, 9); ctx.restore();
    ctx.restore();
    /* letterbox */
    var barH = 54 * u;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, barH); ctx.fillRect(0, H - barH, W, barH);
    if (hint && u > 0.7) {
      ctx.save();
      ctx.globalAlpha = 0.55 + Math.sin(t * 3.2) * 0.35;
      ctx.font = '16px Georgia, serif'; ctx.fillStyle = '#f0e6d2';
      ctx.textAlign = 'center';
      ctx.fillText(hint, W / 2, 428);
      ctx.restore();
    }
    vignettePulse(ctx, t, 0.4);
  }
  /* Cartela temporária dentro de uma cena de exploração. */
  function showCard(G, scene, card, onDone, autoSecs) {
    scene.mode = 'card'; scene.card = card; scene.cardT = 0;
    localFlash('255,240,210', 0.22);
    burst(W / 2, 210, {
      n: 22, colors: ['#ffd98a', '#ffb45e', '#fff3c8'], shape: 'spark',
      speed: 90, up: 50, gravity: -25, life: 1.3, size: 2.5
    });
    scene.cardAuto = autoSecs || 0; scene.cardDone = onDone;
    scene.freezeX = G.player ? G.player.x : null;
    var advance = function () {
      if (scene.mode !== 'card') return;
      scene.mode = null; scene.card = null; scene.freezeX = null;
      activeKey = null; activeClick = null;
      scene.cooldownUntil = now() + 300;
      if (onDone) onDone();
    };
    scene._key = function (ev) {
      var k = (ev.key || '').toLowerCase();
      if (k === 'e' || k === ' ' || k === 'enter') advance();
    };
    scene._click = function () { advance(); };
    activeKey = scene._key; activeClick = scene._click;
    scene.cardAdvance = advance;
  }
  function pumpCard(G, scene, dt, ed) {
    if (scene.mode !== 'card') return;
    scene.cardT += dt;
    if (ed.action && scene.cardT > 0.5) scene.cardAdvance();
    else if (scene.cardAuto && scene.cardT >= scene.cardAuto) scene.cardAdvance();
  }

  var quarto = exploreScene({
    spawn: 200,
    ambient: 'limiar',
    objectiveTarget: function (G) {
      return !has(G, 'c1_piu') ? { x: 716, y: 300, label: 'Janela — o Piu' }
        : { x: 892, y: 340, label: 'Porta para a sala' };
    },
    onEnter: function (G, scene) {
      music(null); /* Limiar: silêncio abafado */
      scene.trovaoRock = 0;
      if (has(G, 'c1_despertou')) { doorTo(G, 'cap1-sala', 160); return; }
      if (!has(G, 'c1_intro')) {
        showCard(G, scene, { title: 'A Casa do Limiar', sub: 'Capítulo I' }, function () {
          setF(G, 'c1_intro', true);
          say(G, scene, [
            L('Elian', '…Vô? Vô Tomás?'),
            'Nenhuma resposta. Nem o rangido da madeira, nem a chaleira, nem o rádio baixinho da cozinha. A casa inteira prendia a respiração.',
            L('Elian', 'Que silêncio esquisito. Até o meu coração tá fazendo barulho demais.'),
            L('Elian', 'Piu? Você tá aí na janela… por que você não tá cantando?')
          ], function () { refreshObjective(G); });
        }, 4);
      }
    },
    onUpdate: function (G, scene, dt, ed) {
      pumpCard(G, scene, dt, ed);
      if (scene.trovaoRock > 0) scene.trovaoRock += dt;
    },
    draw: function (G, scene, ctx) {
      drawBg(ctx, 'quarto-limiar', '../game/prologue/art/quarto.webp', scene.t, scene, G);
      var rock = scene.trovaoRock > 0
        ? Math.sin(scene.trovaoRock * 9) * 0.05 * Math.max(0, 1 - scene.trovaoRock / 1.6) : 0;
      drawTrovao(ctx, 330, GROUND - 4, rock);
      /* Piu imóvel de asas abertas, só um micro-tremor */
      drawPiu(ctx, 716, 238 + Math.sin(scene.t * 23) * 0.5, true, scene.t, -1);
      limiarTint(ctx, scene.t);
      drawSpark(ctx, 716, 206, scene.t, true);
      /* luz fria vazando da porta da sala */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var dg = ctx.createLinearGradient(880, 0, 960, 0);
      dg.addColorStop(0, 'rgba(160,205,255,0)');
      dg.addColorStop(1, 'rgba(160,205,255,' + (0.16 + Math.sin(scene.t * 1.4) * 0.05) + ')');
      ctx.fillStyle = dg; ctx.fillRect(872, 240, 88, 232);
      ctx.restore();
    },
    lights: function () {
      return [
        { x: 716, y: 220, r: 200, color: '#9fc8ff', i: 0.34 },
        { x: 892, y: 356, r: 130, color: '#9fc8ff', i: 0.20 }
      ];
    },
    glowPoints: function (G) {
      return [
        { x: 716, y: 228, active: !has(G, 'c1_piu'), color: 'rgba(150,205,255,0.55)' },
        { x: 330, y: 398, active: !has(G, 'c1_trovao'), color: 'rgba(255,220,150,0.45)' },
        { x: 892, y: 356, active: has(G, 'c1_piu'), color: 'rgba(150,205,255,0.40)' }
      ];
    },
    drawOverlay: function (G, scene, ctx) {
      if (scene.mode === 'card' && scene.card)
        chapterCard(ctx, scene.card.title, scene.card.sub, scene.t, 'E / clique para começar', scene.cardT);
    },
    points: function (G, scene) {
      return [
        { x: 716, label: 'Janela — o Piu', run: function (G, sc) {
            burst(716, 232, { n: 12, colors: ['#5b8fc4', '#bfe0ff', '#f2e3c2'], shape: 'feather', speed: 55, up: 26, gravity: 55, life: 1.2, size: 3 });
            if (!has(G, 'c1_piu')) {
              setF(G, 'c1_piu', true);
              say(G, sc, [
                L('Elian', 'Piu…? Você tá de asa aberta, parado no meio do pulo. Isso não é pose de passarinho, não.'),
                'O Piu não piscava. Lá fora, as folhas também não se mexiam — como se o vento tivesse esquecido o caminho de Brumavale.',
                L('Elian', 'Tá tudo parado. Tudo, menos eu. Vô?! Vô, acorda!')
              ], function () { clueToast(G, 'o Piu parado de asas abertas'); refreshObjective(G); });
            } else {
              say(G, sc, [L('Elian', 'Calma, Piu. Eu vou descobrir o que aconteceu e já volto pra te tirar daí.')]);
            }
          } },
        { x: 330, label: 'Cavalinho Trovão', run: function (G, sc) {
            sc.trovaoRock = 0.001; sfx('porta');
            burst(330, GROUND - 30, { n: 8, colors: ['#d8c8a8', '#efe2c4'], speed: 40, up: 20, gravity: 70, life: 0.7, size: 2.4 });
            if (!has(G, 'c1_trovao')) {
              setF(G, 'c1_trovao', true);
              say(G, sc, [
                L('Elian', 'Trovão… sua rodinha soltou de novo. O vô ia consertar hoje, ele prometeu.'),
                'A roda estava caída de lado, imóvel. Nem um balanço, nem um rangidinho. O cavalinho olhava para a parede como quem espera uma ordem que nunca vem.'
              ], function () { clueToast(G, 'a roda solta do Trovão'); refreshObjective(G); });
            } else {
              say(G, sc, [L('Elian', 'Quando isso passar, eu mesmo aperto sua roda, Trovão. Prometo.')]);
            }
          } },
        { x: 150, label: 'Minha cama', run: function (G, sc) {
            burst(150, GROUND - 60, { n: 12, colors: ['#bcd6f2', '#eaf4ff'], shape: 'steam', speed: 26, up: 34, gravity: -18, life: 1.3, size: 5 });
            say(G, sc, [
              L('Elian', 'O cobertor tá dobrado do jeitinho que o vô dobra. Mas eu não lembro de ter levantado…'),
              L('Elian', 'Será que eu ainda tô dormindo? Se eu voltar pra cama, será que acordo de verdade?'),
              'Ele beliscou o próprio braço. Doeu. Sonho que dói, ou manhã que não começou — nenhuma das duas opções era boa.'
            ]);
          } },
        { x: 892, label: 'Porta para a sala', radius: 80, run: function (G) {
            doorTo(G, 'cap1-sala-limiar', 96);
          } }
      ];
    }
  });

  var salaLimiar = exploreScene({
    spawn: 96,
    ambient: 'limiar',
    objectiveTarget: function (G) {
      if (!has(G, 'c1_fagulha')) return { x: 300, y: 320, label: 'Lareira' };
      if (!has(G, 'c1_pao')) return { x: 566, y: 340, label: 'Mesa — o pão' };
      return { x: 892, y: 340, label: 'Corredor' };
    },
    onEnter: function (G, scene) {
      music(null);
      if (has(G, 'c1_despertou')) { doorTo(G, 'cap1-sala', 160); return; }
      if (!has(G, 'c1_sala_intro')) {
        setF(G, 'c1_sala_intro', true);
        say(G, scene, [
          L('Elian', 'Vô? O senhor tá na sala?'),
          'A lareira estava acesa — mas a chama não dançava. Ficava de pé, dura, como uma foto de fogo. E no ar, uma fagulha… suspensa.',
          L('Elian', 'Isso não é a nossa casa. É igualzinha, mas não é. É como a casa… esperando.')
        ], function () { refreshObjective(G); });
      }
    },
    draw: function (G, scene, ctx) {
      drawBg(ctx, 'sala-limiar', '../game/prologue/art/sala.webp', scene.t, scene, G);
      drawBread(ctx, 566, 356, true);
      limiarTint(ctx, scene.t);
      /* a fagulha suspensa, tremulando sem cair */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var fg2 = ctx.createRadialGradient(300, 300, 4, 300, 300, 130);
      fg2.addColorStop(0, 'rgba(255,190,100,' + (0.22 + Math.sin(scene.t * 9) * 0.06) + ')');
      fg2.addColorStop(1, 'rgba(255,190,100,0)');
      ctx.fillStyle = fg2; ctx.beginPath(); ctx.arc(300, 300, 130, 0, 7); ctx.fill();
      ctx.restore();
      drawSpark(ctx, 300, 300, scene.t, true);
      if (Math.random() < 0.10) /* fagulhinhas presas no ar ao redor */
        burst(300 + (Math.random() - 0.5) * 60, 300 + (Math.random() - 0.5) * 50,
          { n: 1, colors: ['#ffca6a', '#fff3c8'], speed: 7, up: 3, gravity: 0, drag: 2.4, life: 1.6, size: 1.8 });
    },
    lights: function (G, scene) {
      return [
        { x: 300, y: 300, r: 175, color: '#ffb45e', i: 0.42 + Math.sin(scene.t * 9) * 0.08 },
        { x: 566, y: 340, r: 120, color: '#ffd98a', i: 0.16 }
      ];
    },
    glowPoints: function (G) {
      return [
        { x: 300, y: 300, active: !has(G, 'c1_fagulha'), color: 'rgba(255,190,100,0.55)' },
        { x: 566, y: 340, active: !has(G, 'c1_pao'), color: 'rgba(255,220,150,0.45)' },
        { x: 892, y: 356, active: has(G, 'c1_fagulha') || has(G, 'c1_pao'), color: 'rgba(150,205,255,0.40)' }
      ];
    },
    points: function () {
      return [
        { x: 300, label: 'Lareira — a fagulha', run: function (G, sc) {
            burst(300, 300, { n: 20, colors: ['#ffca6a', '#fff3c8', '#bfe0ff'], shape: 'spark', speed: 80, up: 30, gravity: 26, life: 1.1, size: 2.4 });
            ringFx(300, 300, '255,202,106', 72, 0.8);
            zoomPulse(G, sc, 300, 300, 0.05);
            if (!has(G, 'c1_fagulha')) {
              setF(G, 'c1_fagulha', true);
              say(G, sc, [
                L('Elian', 'Uma fagulha… parada no ar. Ela devia cair, apagar, virar cinza. Mas tá aí, brilhando, sem ir pra lugar nenhum.'),
                'Elian aproximou o dedo. A fagulha não queimava — era fria como vidro de janela em noite de geada.',
                L('Elian', 'Fria. Fogo frio não existe, vô. O senhor mesmo me ensinou.')
              ], function () { clueToast(G, 'a fagulha que não cai'); refreshObjective(G); });
            } else {
              say(G, sc, [L('Elian', 'Continua aí. Esperando o quê, fagulha?')]);
            }
          } },
        { x: 566, label: 'Mesa — o pão', run: function (G, sc) {
            burst(566, 338, { n: 10, colors: ['#e8c98f', '#fff3c8'], speed: 42, up: 36, gravity: 60, life: 0.8, size: 2.4 });
            if (!has(G, 'c1_pao')) {
              setF(G, 'c1_pao', true);
              say(G, sc, [
                L('Elian', 'O pão tá inteiro na mesa. Inteirinho.'),
                L('Elian', 'O vô sempre separa a primeira fatia pra janela, antes de qualquer um comer. Sempre. Nem doente ele esquece.'),
                'Se o pão estava inteiro, então aquela manhã nunca tinha começado. Alguém — ou alguma coisa — tinha parado a casa um instante antes do café.'
              ], function () { clueToast(G, 'o pão inteiro na mesa'); refreshObjective(G); });
            } else {
              say(G, sc, [L('Elian', 'Sem a fatia da janela, não é manhã de verdade. Não é.')]);
            }
          } },
        { x: 68, label: 'Porta para o quarto', radius: 80, run: function (G) {
            doorTo(G, 'cap1-quarto-limiar', 852);
          } },
        { x: 892, label: 'Corredor', radius: 80, run: function (G) {
            doorTo(G, 'cap1-corredor', 96);
          } }
      ];
    }
  });

  /* ---------- corredor + disco das sete marcas ---------- */
  var STEP = Math.PI * 2 / 7;
  var corredor = exploreScene({
    spawn: 96,
    ambient: 'limiar',
    objectiveTarget: function (G) {
      return !has(G, 'c1_disco_ok') ? { x: 470, y: 250, label: 'Disco das sete marcas' }
        : { x: 892, y: 330, label: 'Porta azul' };
    },
    onEnter: function (G, scene) {
      music(has(G, 'c1_disco_ok') ? 'casa' : null);
      scene.notch = 3; /* marca fria a 3 giros do topo */
      scene.shake = 0; scene.lastRotate = 0;
      scene.discoFrom = scene.discoTo = scene.notch * STEP;
      scene.discoAnimT = 1; scene.discoWave = 1; scene.puzzleWinT = 0; scene.puzzleT = 0;
      if (has(G, 'c1_despertou')) { doorTo(G, 'cap1-sala', 160); return; }
      if (!has(G, 'c1_corredor_intro')) {
        setF(G, 'c1_corredor_intro', true);
        say(G, scene, [
          'O corredor era o mesmo de sempre — e comprido demais. No fim, a porta azul. Na parede, uma coisa que Elian nunca tinha visto em casa: um disco de pedra escura, com sete marcas acesas em volta.',
          L('Elian', 'Sete marcas… seis quentinhas, douradas. E uma… azulada. Fria, igual à fagulha.'),
          L('Elian', 'Tem um entalhe no topo do disco. Parece que a marca fria quer ir pra lá. Será que esse disco gira?')
        ], function () { refreshObjective(G); });
      }
    },
    onUpdate: function (G, scene, dt, ed) {
      pumpCard(G, scene, dt, ed);
      if (scene.shake > 0) scene.shake = Math.max(0, scene.shake - dt * 3);
      if (scene.discoAnimT < 1) scene.discoAnimT = Math.min(1, scene.discoAnimT + dt / 0.55);
      if (scene.discoWave < 1) scene.discoWave = Math.min(1, scene.discoWave + dt / 0.85);
      if (scene.mode === 'awaken') {
        scene.awakenT += dt;
        if (!scene.awakenMusic && scene.awakenT > 1.15) { scene.awakenMusic = true; music('casa'); }
        if (Math.random() < dt * 16)
          burst(120 + Math.random() * 720, 130 + Math.random() * 280,
            { n: 2, colors: ['#ffd98a', '#fff3c8'], speed: 30, up: 42, gravity: -22, life: 1.4, size: 2.4 });
        if ((ed.action && scene.awakenT > 0.7) || scene.awakenT >= 3.4) finishAwaken(G, scene);
        return;
      }
      if (scene.mode === 'puzzle') {
        scene.puzzleT += dt;
        if (scene.puzzleWinT > 0) {
          scene.puzzleWinT -= dt;
          if (Math.random() < dt * 30)
            burst(W / 2 + (Math.random() - 0.5) * 260, 252 + (Math.random() - 0.5) * 260,
              { n: 2, colors: ['#ffd98a', '#fff3c8', '#ffb45e'], shape: 'spark', speed: 60, up: 40, gravity: -18, life: 1.1, size: 2.4 });
          if (scene.puzzleWinT <= 0) finishPuzzleWin(G, scene);
          return;
        }
        if (ed.left) rotateDisco(G, scene, -1);
        if (ed.right) rotateDisco(G, scene, 1);
        if (ed.action && !scene.busy) confirmDisco(G, scene);
        return;
      }
      /* depois do disco: motes douradas derivando para a luz da porta */
      if (has(G, 'c1_disco_ok') && !has(G, 'c1_despertou') && Math.random() < dt * 7)
        burst(560 + Math.random() * 240, 240 + Math.random() * 200,
          { n: 1, colors: ['#ffd98a', '#fff3c8'], speed: 16, up: 8, gravity: -8, drag: 0.4, life: 2.2, size: 2.2 });
      /* andar até a luz no fim do corredor desperta */
      if (!scene.busy && !scene.mode && has(G, 'c1_disco_ok') && !has(G, 'c1_despertou') &&
          G.player && G.player.x > 770) {
        secondAwakening(G, scene);
      }
    },
    draw: function (G, scene, ctx) {
      drawBg(ctx, 'corredor-limiar', '../game/prologue/art/corredor.webp', scene.t, scene, G);
      var aligned = has(G, 'c1_disco_ok') || scene.notch % 7 === 0;
      drawDisco(ctx, 470, 250, 74, discoRot(scene), aligned, scene.t, 0,
        { wave: scene.discoWave, flare: scene.puzzleWinT > 0 ? 0.7 : 0 });
      limiarTint(ctx, scene.t);
      if (has(G, 'c1_disco_ok') && !has(G, 'c1_despertou')) {
        /* manhã vazando por baixo e pelas frestas da porta azul */
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        var g = ctx.createRadialGradient(884, 330, 10, 884, 330, 270);
        g.addColorStop(0, 'rgba(255,240,200,' + (0.72 + Math.sin(scene.t * 2.4) * 0.12) + ')');
        g.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.fillStyle = g; ctx.fillRect(600, 40, 360, 500);
        godRays(ctx, scene.t, 896, 210, 0.20);
        ctx.fillStyle = 'rgba(255,246,214,' + (0.55 + Math.sin(scene.t * 3.1) * 0.18) + ')';
        ctx.fillRect(846, 452, 96, 7); /* fresta inferior */
        ctx.fillRect(844, 252, 5, 200);
        ctx.restore();
        drawSpark(ctx, 872, 320, scene.t, false);
      } else {
        /* fresta fria na porta que só devolve pro mesmo lugar */
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(160,205,255,' + (0.20 + Math.sin(scene.t * 1.2) * 0.07) + ')';
        ctx.fillRect(846, 452, 96, 5);
        ctx.restore();
      }
    },
    lights: function (G, scene) {
      var lts = [{ x: 470, y: 250, r: 185, color: '#ffca6a',
        i: has(G, 'c1_disco_ok') || scene.notch % 7 === 0 ? 0.52 : 0.30 }];
      if (has(G, 'c1_disco_ok') && !has(G, 'c1_despertou'))
        lts.push({ x: 884, y: 330, r: 280, color: '#ffe9b0', i: 0.58 });
      return lts;
    },
    glowPoints: function (G) {
      return [
        { x: 470, y: 250, active: !has(G, 'c1_disco_ok'), color: 'rgba(255,205,120,0.55)' },
        { x: 884, y: 330, active: has(G, 'c1_disco_ok') && !has(G, 'c1_despertou'), color: 'rgba(255,240,200,0.65)' }
      ];
    },
    drawOverlay: function (G, scene, ctx) {
      if (scene.mode === 'awaken') drawAwaken(ctx, scene);
      if (scene.mode === 'card' && scene.card)
        chapterCard(ctx, scene.card.title, scene.card.sub, scene.t, 'E / clique para acordar', scene.cardT);
      if (scene.mode === 'puzzle') drawPuzzle(G, scene, ctx);
    },
    points: function () {
      return [
        { x: 470, label: 'Disco das sete marcas', radius: 110, run: function (G, sc) {
            if (has(G, 'c1_disco_ok')) {
              say(G, sc, [L('Elian', 'As sete marcas acesas, juntinhas. A fria esquentou. Agora é seguir a luz.')]);
              return;
            }
            openPuzzle(G, sc);
          } },
        { x: 68, label: 'Voltar para a sala', radius: 80, run: function (G) {
            doorTo(G, 'cap1-sala-limiar', 852);
          } },
        { x: 892, label: 'Porta azul', radius: 80, run: function (G, sc) {
            if (has(G, 'c1_disco_ok')) { secondAwakening(G, sc); return; }
            if (!has(G, 'c1_porta_loop')) {
              setF(G, 'c1_porta_loop', true);
              say(G, sc, [
                L('Elian', 'A porta azul! Se eu sair, acordo lá fora e…'),
                'Ele girou a maçaneta, empurrou — e entrou no mesmo corredor, pela outra ponta. A porta rangeu baixinho, quase rindo.',
                L('Elian', 'Tá. Entendi. Não se sai daqui andando. Tem que consertar alguma coisa primeiro. O disco…')
              ], function () { refreshObjective(G); });
            } else {
              say(G, sc, [L('Elian', 'Não adianta, porta. Você só devolve pro mesmo lugar. Primeiro o disco.')]);
            }
          } }
      ];
    }
  });

  function discoRot(scene) {
    if (scene.discoTo == null) return (scene.notch || 0) * STEP;
    return lerp(scene.discoFrom, scene.discoTo, easeOutElastic(scene.discoAnimT == null ? 1 : scene.discoAnimT));
  }
  function openPuzzle(G, scene) {
    if (typeof scene.notch !== 'number') scene.notch = 3;
    scene.mode = 'puzzle';
    scene.puzzleT = 0; scene.puzzleWinT = 0;
    scene.discoFrom = scene.discoTo = scene.notch * STEP;
    scene.discoAnimT = 1; scene.discoWave = 0;
    scene.freezeX = G.player ? G.player.x : 470;
    objective(G, 'Gire com ◀ ▶ até a marca fria chegar ao topo. E encaixa.');
    sfx('porta'); sfx('pedra');
    burst(W / 2, 252, { n: 16, colors: ['#cbb98f', '#8a7648', '#ffd98a'], speed: 70, up: 30, gravity: 110, life: 0.9, size: 2.4 });
    zoomPulse(G, scene, W / 2, 252, 0.05);
    scene._key = function (ev) {
      var k = ev.key || '';
      if (k === 'ArrowLeft' || k.toLowerCase() === 'a') rotateDisco(G, scene, -1);
      else if (k === 'ArrowRight' || k.toLowerCase() === 'd') rotateDisco(G, scene, 1);
      else if (k.toLowerCase() === 'e' || k === 'Enter') { if (!scene.busy) confirmDisco(G, scene); }
      else if (k === 'Escape') closePuzzle(G, scene);
    };
    scene._click = function (x) {
      if (scene.busy) return;
      if (x < W / 2 - 130) rotateDisco(G, scene, -1);
      else if (x > W / 2 + 130) rotateDisco(G, scene, 1);
      else confirmDisco(G, scene);
    };
    activeKey = scene._key; activeClick = scene._click;
  }
  function closePuzzle(G, scene) {
    if (scene.puzzleWinT > 0) return;
    fxCall(G, 'cameraZoom', [1, 0.5]);
    scene.mode = null; scene.freezeX = null;
    activeKey = null; activeClick = null;
    scene.cooldownUntil = now() + 300;
    refreshObjective(G);
  }
  function rotateDisco(G, scene, dir) {
    if (scene.mode !== 'puzzle' || scene.busy || scene.puzzleWinT > 0) return;
    if (now() - (scene.lastRotate || 0) < 170) return; /* evita giro duplo tecla+input */
    scene.lastRotate = now();
    scene.discoFrom = discoRot(scene);
    scene.discoTo = (scene.discoTo == null ? scene.notch * STEP : scene.discoTo) + dir * STEP;
    scene.discoAnimT = 0; scene.discoWave = 0;
    scene.notch = ((scene.notch + dir) % 7 + 7) % 7;
    sfx('pedra'); sfx('passo'); /* pedra raspando pedra */
    burst(W / 2 + dir * 120, 252 - 90, {
      n: 9, colors: ['#cbb98f', '#ffd98a'], speed: 55, up: 24, gravity: 130, life: 0.7, size: 2.2
    });
    if (scene.notch === 0) {
      sfx('chama');
      ringFx(W / 2, 252, '255,217,138', 190, 0.9);
      toast(G, 'A marca fria chegou ao topo… ela está esquentando!');
    }
  }
  function confirmDisco(G, scene) {
    if (scene.mode !== 'puzzle' || scene.busy || scene.puzzleWinT > 0) return;
    if (scene.notch % 7 === 0) {
      setF(G, 'c1_disco_ok', true);
      scene.puzzleWinT = 0.95; /* clarão das sete marcas antes de fechar */
      sfx('chama'); sfx('clarao'); sfx('item');
      localFlash('255,238,196', 0.5);
      shakeScene(G, scene, 3.5, 0.4);
      fxCall(G, 'flash', ['#ffeec4', 0.5, 0.4]);
      fxCall(G, 'hitStop', [100]);
      fxCall(G, 'burst', [W / 2, 252, { count: 40, color: '#ffd98a' }]);
      burst(W / 2, 252, {
        n: 44, colors: ['#ffd98a', '#fff3c8', '#ffb45e'], shape: 'spark',
        speed: 175, up: 60, gravity: 60, life: 1.25, size: 2.8
      });
      ringFx(W / 2, 252, '255,217,138', 260, 1.05);
      ringFx(W / 2, 252, '190,220,255', 170, 0.85);
    } else {
      scene.shake = 1;
      shakeScene(G, scene, 5, 0.35);
      localFlash('140,175,255', 0.20);
      sfx('porta'); sfx('pedra');
      burst(W / 2, 252 + 120, {
        n: 12, colors: ['#8a7648', '#cbb98f'], speed: 60, up: 10, gravity: 190, life: 0.8, size: 2.4
      });
      var falta = (7 - scene.notch) % 7;
      var dica = falta <= 3
        ? 'A marca fria puxa para a direita: faltam ' + falta + (falta === 1 ? ' giro' : ' giros') + ' para o topo.'
        : 'A marca fria puxa para a esquerda: faltam ' + (7 - falta) + (7 - falta === 1 ? ' giro' : ' giros') + ' para o topo.';
      toast(G, 'Ainda não encaixa. ' + dica);
    }
  }
  function finishPuzzleWin(G, scene) {
    scene.puzzleWinT = 0;
    closePuzzle(G, scene);
    checkpoint(G, 'cap1-corredor');
    music('casa'); /* a casa começa a respirar de novo */
    say(G, scene, [
      'CLAC. O disco encaixou com um som de pedra contente. A marca fria bebeu o calor das outras seis — e acendeu, dourada, como se nunca tivesse esfriado.',
      L('Elian', 'Consegui! As sete juntinhas de novo. E olha… a porta azul tá brilhando por baixo!'),
      'Do outro lado da porta vinha cheiro de café e um assobio desafinado que Elian conhecia de cor. Era manhã. Era o vô.'
    ], function () { refreshObjective(G); });
  }
  function drawPuzzle(G, scene, ctx) {
    var u = easeOut(clamp((scene.puzzleT || 0) / 0.5, 0, 1));
    ctx.fillStyle = 'rgba(8,10,24,' + 0.82 * u + ')'; ctx.fillRect(0, 0, W, H);
    var bg = ctx.createRadialGradient(W / 2, 252, 40, W / 2, 252, 430);
    bg.addColorStop(0, 'rgba(90,70,40,' + 0.35 * u + ')');
    bg.addColorStop(1, 'rgba(90,70,40,0)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    frozenDust(ctx, scene.t * 0.5, 34);
    var aligned = scene.notch % 7 === 0;
    var shakeX = scene.shake > 0 ? Math.sin(scene.t * 60) * 6 * scene.shake : 0;
    ctx.save();
    ctx.translate(W / 2, 252);
    var ds = 0.86 + u * 0.14 + (scene.puzzleWinT > 0 ? Math.sin(scene.t * 14) * 0.012 : 0);
    ctx.scale(ds, ds); ctx.translate(-W / 2, -252);
    drawDisco(ctx, W / 2, 252, 138, discoRot(scene), aligned, scene.t, shakeX,
      { wave: scene.discoWave, flare: scene.puzzleWinT > 0 ? clamp(scene.puzzleWinT / 0.95, 0, 1) : 0 });
    ctx.restore();
    if (aligned) { /* feixe do entalhe para a marca fria */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var beam = ctx.createLinearGradient(W / 2, 60, W / 2, 150);
      beam.addColorStop(0, 'rgba(255,240,200,0)');
      beam.addColorStop(1, 'rgba(255,240,200,' + (0.35 + Math.sin(scene.t * 6) * 0.15) + ')');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 26, 58); ctx.lineTo(W / 2 + 26, 58);
      ctx.lineTo(W / 2 + 9, 150); ctx.lineTo(W / 2 - 9, 150);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = u;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2e6cc'; ctx.font = '26px Georgia, serif';
    ctx.fillText('O disco das sete marcas', W / 2, 62 - (1 - u) * 14);
    ctx.font = 'italic 17px Georgia, serif'; ctx.fillStyle = aligned ? '#ffe9b0' : '#cbb98f';
    ctx.fillText(aligned
      ? 'A marca fria está no topo, esquentando… aperte E para encaixar!'
      : 'Leve a marca fria (azulada) até o entalhe no topo.', W / 2, 92);
    var bounce = Math.sin(scene.t * 4.2) * 6;
    ctx.font = 'bold 32px Georgia, serif'; ctx.fillStyle = '#ffe9b0';
    ctx.shadowColor = 'rgba(255,200,100,0.7)'; ctx.shadowBlur = 10;
    ctx.fillText('◀', W / 2 - 218 - bounce, 264);
    ctx.fillText('▶', W / 2 + 218 + bounce, 264);
    ctx.shadowBlur = 0;
    ctx.font = '16px Georgia, serif'; ctx.fillStyle = 'rgba(240,230,210,0.85)';
    ctx.fillText('◀ ▶ / A D: girar      E: encaixar      Esc: sair', W / 2, 492);
    ctx.restore();
  }

  function secondAwakening(G, scene) {
    if (scene.mode || scene.busy || has(G, 'c1_despertou')) return;
    setF(G, 'c1_despertou', true);
    scene.mode = 'awaken';
    scene.awakenT = 0; scene.awakenMusic = false;
    scene.freezeX = G.player ? G.player.x : 800;
    sfx('chama'); sfx('passaros'); sfx('item');
    localFlash('255,246,220', 0.55);
    zoomPulse(G, scene, 840, 300, 0.06);
    burst(860, 320, {
      n: 38, colors: ['#ffd98a', '#fff3c8', '#ffb45e'], shape: 'spark',
      speed: 150, up: 70, gravity: 40, life: 1.4, size: 2.8
    });
    ringFx(860, 320, '255,233,176', 300, 1.2);
  }
  function finishAwaken(G, scene) {
    if (scene.mode !== 'awaken') return;
    scene.mode = null; scene.freezeX = null;
    showCard(G, scene, { title: 'Elian acordou de novo', sub: '…e desta vez, a casa respirava' }, function () {
      checkpoint(G, 'cap1-sala');
      setF(G, 'c1_spawn', 160);
      gotoScene(G, 'cap1-sala');
    }, 0);
  }
  function drawAwaken(ctx, scene) {
    var t = scene.awakenT || 0;
    var u = clamp(t / 3.4, 0, 1);
    /* frio -> quente: o azul do Limiar derrete em manhã dourada */
    ctx.fillStyle = 'rgba(46,74,140,' + 0.52 * (1 - easeInOut(clamp(t / 2.2, 0, 1))) + ')';
    ctx.fillRect(0, 0, W, H);
    var warm = Math.sin(clamp(t / 2.8, 0, 1) * Math.PI);
    var wg = ctx.createRadialGradient(860, 290, 30, 860, 290, 760);
    wg.addColorStop(0, 'rgba(255,232,170,' + 0.62 * warm + ')');
    wg.addColorStop(0.55, 'rgba(255,196,110,' + 0.30 * warm + ')');
    wg.addColorStop(1, 'rgba(255,196,110,0)');
    ctx.fillStyle = wg; ctx.fillRect(0, 0, W, H);
    godRays(ctx, scene.t, 900, 150, 0.22 * warm + 0.04);
    goldenDust(ctx, scene.t, 46);
    /* passarinhos atravessando a luz */
    ctx.save();
    ctx.strokeStyle = 'rgba(70,54,34,0.85)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (var i = 0; i < 4; i++) {
      var bx = -50 + clamp((t - 0.5 - i * 0.28) / 2.2, 0, 1) * (W + 120);
      var by = 120 + i * 42 + Math.sin(t * 3 + i * 2.2) * 16;
      var flap = Math.sin(t * 11 + i * 2.6) * 6;
      ctx.beginPath();
      ctx.moveTo(bx - 12, by - flap);
      ctx.quadraticCurveTo(bx - 4, by + 3, bx, by);
      ctx.quadraticCurveTo(bx + 4, by + 3, bx + 12, by - flap);
      ctx.stroke();
    }
    ctx.restore();
    /* letterbox que fecha e abre como pálpebras */
    var lid = Math.sin(clamp(u, 0, 1) * Math.PI);
    var barH = 40 + lid * 74;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, barH); ctx.fillRect(0, H - barH, W, barH);
    if (t > 1.4 && t < 3.1) {
      ctx.save();
      ctx.globalAlpha = clamp(Math.min((t - 1.4) / 0.6, (3.1 - t) / 0.6), 0, 1);
      ctx.textAlign = 'center';
      ctx.font = 'italic 21px Georgia, serif'; ctx.fillStyle = '#fff6de';
      ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 12;
      ctx.fillText('cheiro de café… um assobio desafinado…', W / 2, H - 96);
      ctx.restore();
    }
  }

  /* ================================================================
     Brumavale de verdade — sala (Tomás) e largo (poço, Dona Marta)
     ================================================================ */
  var sala = exploreScene({
    spawn: 160,
    ambient: 'casa',
    objectiveTarget: function (G) {
      if (has(G, 'c1_cafe') && !has(G, 'c1_broa_entregue') && !has(G, 'c1_voz'))
        return { x: 892, y: 340, label: 'Porta azul — o largo' };
      return { x: 640, y: 330, label: 'Vô Tomás' };
    },
    onEnter: function (G, scene) {
      music(has(G, 'c1_voz') && !has(G, 'c1_guardiao') ? 'noite' : 'casa');
      scene.noteT = 2.2; scene.lanternGlow = has(G, 'c1_guardiao') ? 1 : 0;
      burst(716, 220, { n: 18, colors: ['#ffd98a', '#fff3c8'], speed: 60, up: 44, gravity: -20, life: 1.3, size: 2.4 });
      if (!has(G, 'c1_sala_real_intro')) {
        setF(G, 'c1_sala_real_intro', true);
        say(G, scene, [
          'Elian acordou na própria cama, com o cobertor torto e o coração disparado. Da cozinha vinha o assobio desafinado do vô Tomás e um cheiro bom de café com leite.',
          L('Elian', 'Foi um sonho. Foi só um sonho esquisito… né, Piu?'),
          'Na janela, o Piu cantava a plenos pulmões, como se nada no mundo pudesse parar. Elian desceu correndo.'
        ], function () { refreshObjective(G); });
      }
    },
    onUpdate: function (G, scene, dt, ed) {
      pumpCard(G, scene, dt, ed);
      scene.lanternGlow = scene.lanternGlow || 0;
      if (scene.mode === 'lantern') {
        scene.lanternT += dt;
        scene.lanternGlow = clamp(scene.lanternT / 0.9, 0, 1);
        if (Math.random() < dt * 26)
          burst(686, GROUND - 92, { n: 2, colors: ['#ffd98a', '#fff3c8', '#ffb45e'], shape: 'spark', speed: 52, up: 58, gravity: -30, life: 1.15, size: 2.5 });
        if (scene.lanternT > 1.35 && scene.lanternDone) {
          var cb = scene.lanternDone; scene.lanternDone = null; scene.mode = null; cb();
        }
      } else if (has(G, 'c1_guardiao')) {
        scene.lanternGlow = Math.min(1, scene.lanternGlow + dt * 1.4);
      }
      scene.lantern = has(G, 'c1_guardiao') && scene.mode !== 'lantern';
      /* o Piu canta: notinhas subindo da janela */
      scene.noteT = (scene.noteT == null ? 2.4 : scene.noteT - dt);
      if (scene.noteT <= 0) {
        scene.noteT = 3.4 + Math.random() * 2.6;
        floatText(716, 198, '♪', '#8fd4f2', 21);
      }
      /* vapor da broa quentinha nas mãos do Elian */
      if (has(G, 'c1_broa') && !has(G, 'c1_broa_entregue') && G.player && Math.random() < dt * 5)
        burst(G.player.x + 20, GROUND - 76,
          { n: 1, colors: ['#fff6e2'], shape: 'steam', speed: 9, up: 30, gravity: -16, life: 1.2, size: 4.5 });
    },
    draw: function (G, scene, ctx) {
      drawBg(ctx, 'sala', '../game/prologue/art/sala.webp', scene.t, scene, G);
      drawBread(ctx, 566, 356, false, true, scene.t); /* fatia separada + vapor do café */
      warmTint(ctx, scene.t);
      /* Piu na janela: pulinhos e canto */
      var piuPh = scene.t % 5;
      var piuHop = piuPh < 0.45 ? Math.sin(piuPh / 0.45 * Math.PI) * 11 : 0;
      drawPiu(ctx, 716, 238 - piuHop + Math.sin(scene.t * 2.4) * 2.4, false, scene.t, -1);
      /* Tomás vivo: vira para o Elian, gesticula falando, pula de surpresa */
      var tDir = G.player && Math.abs(G.player.x - 640) < 320
        ? (G.player.x >= 640 ? 1 : -1) : 1;
      var tState = scene.busy && scene.talkWho === 'tomas' ? 'talk' : 'idle';
      drawNPC(ctx, 'tomas', 640, GROUND, scene.t, scene.mode === 'lantern', {
        dir: tDir, state: tState, hop: hopOffset(scene, 'tomas'), glow: scene.lanternGlow
      });
      if (has(G, 'c1_broa') && !has(G, 'c1_broa_entregue') && G.player)
        drawBread(ctx, G.player.x + 20, GROUND - 62, true, true, scene.t);
    },
    lights: function (G, scene) {
      var lts = [{ x: 716, y: 220, r: 215, color: '#ffd98a', i: 0.26 }];
      if (has(G, 'c1_guardiao') || scene.mode === 'lantern') {
        var glow = scene.lanternGlow || 0;
        lts.push({ x: 686, y: GROUND - 92, r: 190 + glow * 190, color: '#ffb84d', i: 0.32 + glow * 0.48 });
      }
      return lts;
    },
    glowPoints: function (G) {
      return [
        { x: 640, y: 348, active: !has(G, 'c1_cafe') || (has(G, 'c1_broa') && !has(G, 'c1_broa_entregue')) || (has(G, 'c1_voz') && !has(G, 'c1_guardiao')), color: 'rgba(255,220,150,0.5)' },
        { x: 892, y: 356, active: has(G, 'c1_cafe') && !has(G, 'c1_broa_entregue') && !has(G, 'c1_voz'), color: 'rgba(255,230,170,0.42)' }
      ];
    },
    drawOverlay: function (G, scene, ctx) {
      if (scene.mode === 'lantern') {
        /* a Lanterna da Vigília acendendo: glow que toma a sala */
        var glow = scene.lanternGlow || 0;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        var lg = ctx.createRadialGradient(686, GROUND - 92, 8, 686, GROUND - 92, 130 + glow * 330);
        lg.addColorStop(0, 'rgba(255,230,165,' + 0.55 * glow + ')');
        lg.addColorStop(0.5, 'rgba(255,190,100,' + 0.24 * glow + ')');
        lg.addColorStop(1, 'rgba(255,190,100,0)');
        ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
        ctx.restore();
        godRays(ctx, scene.t, 686, GROUND - 150, 0.16 * glow);
        ctx.fillStyle = 'rgba(0,0,0,' + 0.62 * glow + ')';
        ctx.fillRect(0, 0, W, 50 * glow); ctx.fillRect(0, H - 50 * glow, W, 50 * glow);
      }
      if (scene.mode === 'card' && scene.card)
        chapterCard(ctx, scene.card.title, scene.card.sub, scene.t, 'E / clique para continuar', scene.cardT);
    },
    points: function () {
      return [
        { x: 640, label: 'Vô Tomás', radius: 110, run: talkTomas },
        { x: 566, label: 'Mesa do café', run: function (G, sc) {
            burst(566, 336, { n: 9, colors: ['#fff6e2'], shape: 'steam', speed: 16, up: 40, gravity: -20, life: 1.25, size: 5 });
            if (!has(G, 'c1_cafe')) say(G, sc, [L('Elian', 'Café com leite e pão com a fatia já separada pra janela. Agora sim, é manhã.')]);
            else if (has(G, 'c1_broa_entregue')) say(G, sc, [L('Elian', 'A broa da Dona Marta já tem a fatia dela na janela. A vó Lúcia ia gostar dessa.')]);
            else say(G, sc, [L('Elian', 'A fatia da janela já tá no lugar. O vô nunca esquece. Nunca.')]);
          } },
        { x: 892, label: 'Porta azul — o largo', radius: 80, run: function (G, sc) {
            if (!has(G, 'c1_cafe')) {
              say(G, sc, [
                L('Vô Tomás', 'Ei, passarinho. Café primeiro, rua depois. Vem cá, me conta essa cara de quem sonhou com fantasma.')
              ]);
              return;
            }
            doorTo(G, 'cap1-largo', 110);
          } },
        { x: 68, label: 'Quarto', radius: 80, run: function (G, sc) {
            say(G, sc, [L('Elian', 'Depois eu arrumo a cama. E o Trovão… a rodinha dele. Hoje eu mesmo conserto.')]);
          } }
      ];
    }
  });

  function talkTomas(G, sc) {
    sc.talkWho = 'tomas';
    if (!has(G, 'c1_cafe')) {
      triggerHop(sc, 'tomas', 7);
      setF(G, 'c1_cafe', true);
      say(G, sc, [
        L('Vô Tomás', 'Bom dia, passarinho. Dormiu bem? Você tá com uma cara de quem correu a noite inteira.'),
        L('Elian', 'Vô… eu sonhei com a nossa casa, mas parada. O Piu de asa aberta, uma fagulha que não caía, o pão inteiro na mesa, sem a fatia da janela.'),
        L('Vô Tomás', 'Hm. Sonho de barriga vazia, isso aí. Senta, come. A fatia da sua vó Lúcia já tá na janela — ela sempre gostou de ver a rua acordando.'),
        L('Elian', 'O senhor acha que ela ainda olha?'),
        L('Vô Tomás', 'Acho que quem a gente ama nunca sai de verdade da casa, Elian. Só muda de cômodo. Agora escuta: a Dona Marta tá no largo, pelejando com a corda do poço. Aquele balde cheio pesa mais que ela.'),
        L('Elian', 'Eu ajudo! Sou forte, ó!'),
        L('Vô Tomás', 'É o que eu espero do meu passarinho. Vai lá — e volta pra me contar como foi.')
      ], function () {
        sfx('item'); refreshObjective(G);
        burst(640, GROUND - 120, { n: 14, colors: ['#ffd98a', '#fff3c8'], speed: 62, up: 52, gravity: 40, life: 1, size: 2.4 });
        floatText(640, GROUND - 176, '☕', '#ffd98a', 20);
      });
      return;
    }
    if (has(G, 'c1_broa') && !has(G, 'c1_broa_entregue')) {
      setF(G, 'c1_broa_entregue', true);
      setF(G, 'c1_aviso', true);
      triggerHop(sc, 'tomas', 13); /* a mão para no ar */
      music(null); /* o assobio some da casa */
      burst(586, 330, { n: 12, colors: ['#fff6e2', '#ffd98a'], shape: 'steam', speed: 20, up: 42, gravity: -18, life: 1.2, size: 4.5 });
      say(G, sc, [
        L('Elian', 'Vô! A Dona Marta mandou a broa. Ainda tá quentinha, ó. Ela disse que a primeira fatia é pra janela, como sempre.'),
        L('Vô Tomás', 'A Marta lembra de tudo. Obrigado, passarinho. Senta aqui um instantinho… você ainda tá com aquela cara de sonho.'),
        L('Elian', 'É que no sonho tinha um disco na parede do corredor. Sete marcas acesas em volta — e uma fria, azulada. Eu girei o disco até a marca fria chegar no topo, e aí acordei.'),
        'A mão do vô Tomás parou no ar, com a faca a meio caminho da broa. Por um segundo, o assobio sumiu da casa.',
        L('Vô Tomás', '…Sete marcas, é? Se uma marca esfria, as outras sentem. Era o que os antigos diziam, ao acender as chamas da vigília.'),
        L('Elian', 'Que chamas, vô?'),
        L('Vô Tomás', 'História velha, passarinho. Coisa de quem vigiava a serra antigamente. Mas me escuta, e escuta bem: se chamarem você lá de fora — pelo nome, pelo apelido, com a voz de quem for — não responda de primeira.'),
        L('Elian', 'Nem se for o senhor chamando?'),
        L('Vô Tomás', 'Principalmente se parecer eu. Quem conhece esta casa bate na porta, Elian. Nem toda voz que sabe o seu nome sabe o caminho de volta.')
      ], function () {
        checkpoint(G, 'cap1-sala'); refreshObjective(G);
        music('casa');
        toast(G, 'O vô Tomás está preocupado com alguma coisa…');
      });
      return;
    }
    if (has(G, 'c1_voz') && !has(G, 'c1_guardiao')) { revelation(G, sc); return; }
    if (has(G, 'c1_guardiao')) {
      burst(686, GROUND - 92, { n: 12, colors: ['#ffd98a', '#fff3c8'], shape: 'spark', speed: 55, up: 44, gravity: -14, life: 1, size: 2.3 });
      say(G, sc, [
        L('Vô Tomás', 'Guarda a lanterna perto do peito, passarinho. Ao entardecer a gente sobe. Juntos.'),
        L('Vô Tomás', 'E não estranha se a tua própria luz ainda não existir: guardião nenhum nasce com poder pronto. A gente treina no entardecer — errando primeiro, que nem todo mundo.')
      ]);
      return;
    }
    if (has(G, 'c1_broa_entregue')) {
      say(G, sc, [
        L('Vô Tomás', 'Vai dar uma volta no largo, passarinho. Mas lembra do que eu te disse: chamou de fora, não responde de primeira.'),
        L('Elian', 'Tá bom, vô. Prometo.')
      ]);
      return;
    }
    say(G, sc, [
      L('Vô Tomás', 'A Dona Marta continua no largo, pelejando com aquele poço. Vai lá ajudar, passarinho.'),
      L('Elian', 'Já vou, já vou!')
    ]);
  }

  function revelation(G, sc) {
    setF(G, 'c1_guardiao', true);
    sc.talkWho = 'tomas';
    triggerHop(sc, 'tomas', 15);
    shakeScene(G, sc, 3, 0.35);
    sfx('sino');
    music('noite');
    say(G, sc, [
      L('Elian', 'Vô. Vô! No largo, tudo parou de repente. Os passarinhos calaram, o povo ficou parado… e atrás do poço tinha uma sombra comprida. E uma voz igualzinha à sua me chamou de "passarinho".'),
      L('Elian', 'Eu não respondi. Lembrei do que o senhor disse e não respondi. A sombra foi embora… mas a chama lá na serra quase apagou, vô. Eu vi.'),
      'O vô Tomás ficou muito quieto. Depois, devagar, tirou do armário uma caixa de madeira que Elian nunca tinha visto aberta.',
      L('Vô Tomás', 'Você fez certo, Elian. Fez mais certo do que muito adulto faria. E agora eu te devo a verdade inteira.'),
      L('Vô Tomás', 'Eu sou o guardião da chama desta serra. Sua vó Lúcia era a guardiã antes de mim — a fatia na janela é pra ela, sim, mas também é um sinal: esta casa ainda vigia.'),
      L('Elian', 'Então o sonho… o disco, a marca fria…'),
      L('Vô Tomás', 'Não foi sonho, passarinho. Foi o Limiar te mostrando o que os meus olhos velhos não queriam ver: uma das Sete Chamas está esfriando. E o que mora do outro lado do Véu aprendeu a chamar pelo seu apelido.'),
      'Da caixa, Tomás tirou uma lanterna de ferro escuro. Dentro dela, uma chama pequena e teimosa ardia sem pavio, sem óleo, sem pressa.',
      L('Vô Tomás', 'Esta é a Lanterna da Vigília. A chama dela não se apaga enquanto houver alguém que lembre por que ela acende. Hoje, ao entardecer, nós dois vamos subir a serra e reacender a chama grande.'),
      L('Vô Tomás', 'Mas escuta: a lanterna é dela. A tua luz, a gente ainda vai treinar — e ela vai apagar nas primeiras vezes, que nem a de todo guardião.'),
      L('Elian', 'Eu também? Mas eu tenho nove anos, vô.'),
      L('Vô Tomás', 'E já não respondeu quando a Sombra chamou. Tem guardião de barba branca que não passaria nesse teste, Elian. A vigília não escolhe pela idade. Escolhe pelo coração que fica.'),
      L('Elian', 'Então tá. Eu vou. Mas o senhor vai do meu lado o caminho inteiro, tá?'),
      L('Vô Tomás', 'O caminho inteiro, passarinho. Prometo.')
    ], function () {
      /* a lanterna acende em cena, antes da cartela */
      sfx('chama'); sfx('item'); sfx('clarao');
      toast(G, 'Você recebeu a Lanterna da Vigília!');
      refreshObjective(G);
      checkpoint(G, 'cap1-sala');
      music('vila');
      sc.mode = 'lantern'; sc.lanternT = 0; sc.lanternGlow = 0;
      sc.freezeX = G.player ? G.player.x : null;
      localFlash('255,240,205', 0.42);
      shakeScene(G, sc, 2.5, 0.4);
      fxCall(G, 'flash', ['#fff0cd', 0.5, 0.45]);
      fxCall(G, 'burst', [686, GROUND - 92, { count: 36, color: '#ffd98a' }]);
      burst(686, GROUND - 92, {
        n: 40, colors: ['#ffd98a', '#fff3c8', '#ffb45e'], shape: 'spark',
        speed: 145, up: 72, gravity: 34, life: 1.35, size: 2.8
      });
      ringFx(686, GROUND - 92, '255,217,138', 240, 1.15);
      floatText(686, GROUND - 196, '✦ Lanterna da Vigília', '#ffe9b0', 21);
      triggerHop(sc, 'tomas', 9);
      sc.lanternDone = function () {
        sc.freezeX = null;
        showCard(G, sc, { title: 'Fim do Capítulo I', sub: 'A Casa do Limiar · a vigília continua na serra' }, function () {
          setF(G, 'c1_fim', true);
          if (!gotoScene(G, 'cap2-inicio')) {
            toast(G, 'O Capítulo II ainda está sendo preparado…');
            showCard(G, sc, { title: 'Fim do Capítulo I', sub: 'A Casa do Limiar · continua' }, function () {
              gotoScene(G, 'cap2-inicio');
            }, 0);
          }
        }, 0);
      };
    });
  }

  /* ---------- largo ---------- */
  var largo = exploreScene({
    spawn: 110,
    ambient: 'largo',
    objectiveTarget: function (G, scene) {
      if (scene && scene.mode) return null;
      if (has(G, 'c1_voz') || has(G, 'c1_broa'))
        return { x: 68, y: 340, label: 'Casa do vô Tomás' };
      if (has(G, 'c1_broa_entregue')) return { x: 452, y: 320, label: '' };
      var b = F(G, 'c1_balde') || 0;
      if (has(G, 'c1_marta_pediu') && b < 3)
        return { x: 366, y: 330, label: 'Poço — o balde' };
      return { x: 548, y: 330, label: 'Dona Marta' };
    },
    onEnter: function (G, scene) {
      music('vila');
      scene.bucketAnim = (F(G, 'c1_balde') || 0) / 3;
      scene.bucketSwing = 0;
      scene.hookPhase = 0; scene.hookTarget = 0; scene.hookStage = 0; scene.voiceRingT = 0;
      burst(300, 180, { n: 12, colors: ['#a8d88a', '#ffd98a', '#fff3c8'], shape: 'leaf', speed: 46, up: 18, gravity: 52, life: 1.4, size: 3 });
      if (!has(G, 'c1_largo_intro')) {
        setF(G, 'c1_largo_intro', true);
        say(G, scene, [
          'O largo de Brumavale acordava devagar: cheiro de pão, galinha atravessando sem pressa, e a serra lá longe, com sua chaminha acesa no alto, como um olho que nunca fecha.',
          L('Dona Marta', 'Elian! Passarinho, vem cá! Essa corda do poço resolveu pesar o dobro hoje, justo hoje!')
        ], function () { refreshObjective(G); });
      }
    },
    onUpdate: function (G, scene, dt, ed) {
      pumpCard(G, scene, dt, ed);
      var target = (F(G, 'c1_balde') || 0) / 3;
      scene.bucketAnim = scene.bucketAnim + (target - scene.bucketAnim) * Math.min(1, dt * 3);
      if (scene.bucketSwing > 0) scene.bucketSwing = Math.max(0, scene.bucketSwing - dt * 0.55);
      /* escurecimento gradual do gancho (e o retorno da luz) */
      var hp = scene.hookPhase || 0, ht = scene.hookTarget || 0;
      scene.hookPhase = hp + (ht - hp) * Math.min(1, dt * 0.85);
      if (Math.abs(ht - scene.hookPhase) < 0.004) scene.hookPhase = ht;
      /* ondas da voz do Chamador saindo de trás do poço */
      if (scene.hookStage === 2) {
        scene.voiceRingT -= dt;
        if (scene.voiceRingT <= 0) {
          scene.voiceRingT = 0.85;
          ringFx(452, GROUND - 165, '180,160,255', 205, 1.55);
          burst(452, GROUND - 150, {
            n: 7, colors: ['#8a7ad8', '#b48cf2', '#5a4a9e'], shape: 'steam',
            speed: 34, up: 30, gravity: -26, life: 1.5, size: 6
          });
        }
      }
      /* gancho: voltar ao largo depois da entrega dispara a voz */
      if (!scene.busy && !scene.mode && has(G, 'c1_broa_entregue') && !has(G, 'c1_voz') &&
          G.player && G.player.x > 330) {
        hookVoice(G, scene);
      }
    },
    draw: function (G, scene, ctx) {
      var ft = scene.frozenT == null ? scene.t : scene.frozenT;
      var hp = scene.hookPhase || 0;
      drawBg(ctx, 'largo', '../game/prologue/art/largo.webp', ft, scene, G);
      warmTint(ctx, ft);
      /* chama distante da serra (treme depois do gancho) */
      var tremble = has(G, 'c1_voz') || hp > 0.05
        ? Math.sin(scene.t * 22) * 2.4 * Math.max(hp, has(G, 'c1_voz') ? 0.5 : 0)
        : Math.sin(ft * 3) * 0.8;
      drawSpark(ctx, 742 + tremble, 128, scene.t, false);
      /* moradores e galinhas: vivos na manhã, congelados no gancho */
      drawVillager(ctx, 152, GROUND, ft, 0.6, '#5e7a8a', hp > 0.35);
      drawVillager(ctx, 848, GROUND, ft, 2.9, '#8a5e6e', hp > 0.35);
      drawChicken(ctx, 252, GROUND, ft, 1.2);
      drawChicken(ctx, 748, GROUND, ft, 4.1);
      if (hp > 0.02)
        drawShadowFigure(ctx, 452, GROUND, scene.t, 0.94 * hp);
      var swing = Math.sin(scene.t * 6.4) * 0.17 * (scene.bucketSwing || 0);
      /* v3: o poço interativo é o da pintura (boca em x≈366); só corda/balde
       * animados por cima. drawWell antigo vira reserva sem pintura. */
      var wellDrew = false;
      try {
        if (window.Art && window.Art.drawWellOverlay) {
          wellDrew = !!window.Art.drawWellOverlay(ctx, ft, {
            bucketUp: scene.bucketAnim || 0, swing: swing,
            active: has(G, 'c1_marta_pediu') && (F(G, 'c1_balde') || 0) < 3 && hp < 0.35,
            camX: G.player ? (480 - G.player.x) * 0.045 : 0, groundY: GROUND
          });
        }
      } catch (e) { wellDrew = false; }
      if (!wellDrew) drawWell(ctx, 366, GROUND, scene.bucketAnim || 0, ft, swing);
      /* Dona Marta: vira para o Elian, acena, gesticula, congela no gancho */
      var mDir = G.player && Math.abs(G.player.x - 548) < 330
        ? (G.player.x >= 548 ? 1 : -1) : -1;
      var mState = hp > 0.35 ? 'frozen'
        : scene.busy && scene.talkWho === 'marta' ? 'talk'
        : !has(G, 'c1_marta_pediu') && G.player && G.player.x < 470 ? 'wave' : 'idle';
      drawNPC(ctx, 'marta', 548, GROUND, hp > 0.35 ? 0 : scene.t, false, {
        dir: mDir, state: mState, hop: hopOffset(scene, 'marta')
      });
      /* Piu voando em curvas sobre o largo (para no ar no gancho) */
      var piuX = 300 + Math.sin(ft * 0.55) * 152;
      var piuY = 248 + Math.sin(ft * 1.35) * 42 + Math.sin(ft * 3.1) * 5;
      var piuDir = Math.cos(ft * 0.55) >= 0 ? 1 : -1;
      drawPiu(ctx, piuX, piuY, hp > 0.35, hp > 0.35 ? scene.t : ft, piuDir, 0.92);
      if (hp > 0.01) {
        /* o largo escurece e dessatura; a vinheta fecha como um olho */
        ctx.fillStyle = 'rgba(18,24,54,' + 0.46 * hp + ')';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(90,100,130,' + 0.16 * hp + ')';
        ctx.fillRect(0, 0, W, H);
        var inner = lerp(360, 150, hp);
        var vg = ctx.createRadialGradient(W / 2, H / 2, inner, W / 2, H / 2, 640);
        vg.addColorStop(0, 'rgba(4,6,20,0)');
        vg.addColorStop(1, 'rgba(4,6,20,' + 0.72 * hp + ')');
        ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
        /* olhos reacendem por cima da escuridão */
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        var eyeA = hp * (0.6 + Math.sin(scene.t * 3.1) * 0.3);
        ctx.fillStyle = 'rgba(205,225,255,' + eyeA + ')';
        ctx.beginPath();
        ctx.arc(443.5, GROUND - 168, 3.2, 0, 7);
        ctx.arc(460.5, GROUND - 168, 3.2, 0, 7);
        ctx.fill();
        ctx.restore();
      }
    },
    lights: function (G, scene) {
      var hp = scene.hookPhase || 0;
      var lts = [
        { x: 118, y: 74, r: 310, color: '#ffe9b0', i: 0.28 * (1 - hp) },
        { x: 742, y: 128, r: 90, color: '#ffca6a', i: 0.30 }
      ];
      if (hp > 0.02) lts.push({ x: 452, y: GROUND - 160, r: 270, color: '#8a7ad8', i: 0.52 * hp });
      return lts;
    },
    glowPoints: function (G) {
      var b = F(G, 'c1_balde') || 0;
      return [
        { x: 366, y: 340, active: has(G, 'c1_marta_pediu') && b < 3, color: 'rgba(150,210,255,0.5)' },
        { x: 548, y: 322, active: !has(G, 'c1_marta_pediu') || (b >= 3 && !has(G, 'c1_broa')), color: 'rgba(255,220,150,0.5)' }
      ];
    },
    drawOverlay: function (G, scene, ctx) {
      if (scene.mode === 'card' && scene.card)
        chapterCard(ctx, scene.card.title, scene.card.sub, scene.t, 'E / clique para continuar', scene.cardT);
    },
    points: function () {
      return [
        { x: 366, label: 'Poço', radius: 105, run: pullBucket },
        { x: 548, label: 'Dona Marta', radius: 105, run: talkMarta },
        { x: 68, label: 'Casa do vô Tomás', radius: 80, run: function (G) {
            doorTo(G, 'cap1-sala', 852);
          } },
        { x: 892, label: 'Rua das Hortas', radius: 80, run: function (G, sc) {
            say(G, sc, [
              L('Elian', 'A rua das hortas… depois eu vou. Primeiro o que o vô pediu.'),
              'Brumavale era pequena, mas para pernas de nove anos cada rua era um país inteiro.'
            ]);
          } }
      ];
    }
  });

  function talkMarta(G, sc) {
    sc.talkWho = 'marta';
    if (!has(G, 'c1_marta_pediu')) {
      triggerHop(sc, 'marta', 10);
      setF(G, 'c1_marta_pediu', true);
      say(G, sc, [
        L('Dona Marta', 'Passarinho! Que bom que você veio. A bilha tá vazia, a corda tá pesada e minhas costas já deram o que tinham que dar hoje.'),
        L('Elian', 'Deixa comigo, Dona Marta. O vô disse que eu sou forte.'),
        L('Dona Marta', 'Então ergue esse balde pra mim, forte. Três puxadas boas e ele vem cheio. Eu seguro a bilha aqui, torcendo.')
      ], function () { refreshObjective(G); });
      return;
    }
    if ((F(G, 'c1_balde') || 0) < 3) {
      say(G, sc, [
        L('Dona Marta', 'Isso, passarinho! Puxa com as pernas, não com as costas. O balde já tá vindo…'),
        L('Elian', 'Tá vindo, tá vindo!')
      ]);
      return;
    }
    if (!has(G, 'c1_ajudou_marta')) {
      setF(G, 'c1_ajudou_marta', true);
      say(G, sc, [
        'Elian despejou a água na bilha com todo o cuidado do mundo — e só um pouquinho caiu no pé da Dona Marta.',
        L('Dona Marta', 'Pronto! Água fresquinha. Você é um anjo, Elian. Espera aqui que eu vou buscar uma coisa: assei uma broa hoje cedo e a primeira é sua.'),
        L('Elian', 'Broa da Dona Marta?! A melhor de Brumavale inteira!'),
        L('Dona Marta', 'Só um instantinho. Fala comigo de novo que eu já volto com ela quentinha.')
      ], function () {
        sfx('item'); refreshObjective(G);
        burst(548, GROUND - 130, { n: 14, colors: ['#f0a6c0', '#ffd98a', '#fff3c8'], speed: 60, up: 54, gravity: 44, life: 1, size: 2.4 });
      });
      return;
    }
    if (!has(G, 'c1_broa')) {
      var give = function () {
        setF(G, 'c1_broa', true);
        say(G, sc, [
          L('Dona Marta', 'Aqui está: broa quentinha, do jeitinho que sua vó Lúcia gostava. Leva pro Tomás e diz que a primeira fatia é pra janela, como sempre.'),
          L('Elian', 'Pra janela… Dona Marta, por que a primeira fatia é sempre pra janela?'),
          L('Dona Marta', 'Ah, passarinho. Isso quem te conta é o seu avô, quando ele achar que chegou a hora. Vai, antes que esfrie!')
        ], function () {
          sfx('item'); toast(G, 'Você pegou a broa da Dona Marta!'); refreshObjective(G);
          triggerHop(sc, 'marta', 9);
          burst(G.player ? G.player.x + 16 : 620, GROUND - 84, {
            n: 18, colors: ['#ffd98a', '#fff3c8', '#ffb45e'], speed: 66, up: 58, gravity: 36, life: 1.05, size: 2.5
          });
          floatText(G.player ? G.player.x : 620, GROUND - 156, '✦ Broa quentinha', '#ffe9b0', 18);
        });
      };
      try { if (G.fade) { sc.busy = true; G.fade(function () { sc.busy = false; give(); }); return; } } catch (e) {}
      give();
      return;
    }
    if (!has(G, 'c1_broa_entregue')) {
      say(G, sc, [L('Dona Marta', 'Corre com essa broa pro Tomás, passarinho, antes que esfrie!')]);
      return;
    }
    if (has(G, 'c1_voz') && !has(G, 'c1_guardiao')) {
      say(G, sc, [
        L('Dona Marta', 'Elian, você tá branco igual papel! Aconteceu alguma coisa?'),
        L('Elian', 'Aconteceu, Dona Marta. Preciso contar pro vô. Agora.')
      ]);
      return;
    }
    say(G, sc, [
      L('Dona Marta', 'Obrigada de novo pela ajuda, passarinho. Brumavale cuida de quem cuida dela.'),
      L('Elian', 'Quando precisar, é só chamar, Dona Marta.')
    ]);
  }

  function pullBucket(G, sc) {
    if (!has(G, 'c1_marta_pediu')) {
      setF(G, 'c1_marta_pediu', true);
      say(G, sc, [
        L('Dona Marta', 'Passarinho, é você? Graças a Deus. Me ajuda a erguer esse balde? Três puxadas boas e ele vem cheio pra minha bilha.'),
        L('Elian', 'Deixa comigo, Dona Marta!')
      ], function () { refreshObjective(G); });
      return;
    }
    var b = F(G, 'c1_balde') || 0;
    if (b >= 3) {
      say(G, sc, [
        L('Elian', 'O balde tá cheio até a boca. Água de poço de manhã é a mais geladinha que existe.'),
        L('Dona Marta', 'E a mais gostosa, passarinho.')
      ]);
      return;
    }
    b += 1;
    setF(G, 'c1_balde', b);
    sfx('porta'); sfx('agua');
    sc.bucketSwing = 1;
    squashKick(G, 2.3);
    triggerHop(sc, 'marta', 6);
    burst(366, GROUND - 108 - b * 14, {
      n: b >= 3 ? 30 : 17, colors: ['#a8dcf8', '#e4f6ff', '#6ab8e8'],
      speed: b >= 3 ? 105 : 72, up: 88, gravity: 265, life: 0.85, size: 2.6
    });
    ringFx(366, GROUND - 112, '150,210,255', b >= 3 ? 86 : 52, 0.7);
    if (b >= 3) floatText(366, GROUND - 196, '💧 Balde cheio!', '#bfe8ff', 19);
    var lines = [
      [L('Elian', 'Um… dois… PUXA!'), 'A corda rangeu, o balde lá embaixo bateu na água com um "ploc" ecoado.'],
      [L('Elian', 'Tá pesado! Tá vindo!'), L('Dona Marta', 'Isso, passarinho! Quase lá!')],
      [L('Elian', 'ÚLTIMA PUXADA!'), 'O balde surgiu na boca do poço, cheio até a borda, brilhando ao sol da manhã.']
    ][b - 1];
    say(G, sc, lines, function () {
      if (b >= 3) { sfx('item'); toast(G, 'Balde cheio! Fale com a Dona Marta.'); }
      refreshObjective(G);
    });
  }

  function hookVoice(G, sc) {
    if (sc.mode || sc.busy) return;
    sc.mode = 'hook';
    sc.freezeX = G.player ? G.player.x : 430;
    sc.hookPhase = 0; sc.hookTarget = 0.55; sc.hookStage = 1; sc.voiceRingT = 0;
    music(null); /* silêncio: nem a música ousa */
    sfx('vento'); sfx('sino');
    fxCall(G, 'ambient', ['folhas', false]);
    fxCall(G, 'ambient', ['poeira', false]);
    var phase = 0;
    var step = function () {
      phase++;
      if (phase === 1) {
        sc.hookTarget = 0.55; sc.hookStage = 1;
        say(G, sc, [
          'E então, sem aviso, o largo silenciou. As galinhas pararam no meio do passo. O Piu calou. Até o vento, que brincava com as roupas no varal, prendeu a respiração.',
          L('Elian', '…Dona Marta? Por que tá todo mundo parado?'),
          'Lá longe, no alto da serra, a chaminha da vigília tremeu — e quase, quase apagou.'
        ], step);
      } else if (phase === 2) {
        sc.hookTarget = 1; sc.hookStage = 2; sc.voiceRingT = 0;
        sc.talkWho = 'chamador';
        shakeScene(G, sc, 5, 0.45);
        localFlash('22,18,52', 0.38);
        sfx('dano'); sfx('sussurro');
        burst(452, GROUND - 120, {
          n: 26, colors: ['#5a4a9e', '#8a7ad8', '#2a2450'], shape: 'steam',
          speed: 58, up: 44, gravity: -34, life: 1.7, size: 7
        });
        ringFx(452, GROUND - 165, '180,160,255', 220, 1.6);
        say(G, sc, [
          'Atrás do poço, onde o sol não devia deixar sombra nenhuma, uma sombra comprida esperava. Alta demais. Quieta demais.',
          L('Voz do vô Tomás?', 'Passarinho… vem cá. Vem cá, passarinho.'),
          L('Elian', '(É a voz do vô. É igualzinha. Mas o vô tá em casa… e quem conhece a casa bate na porta.)'),
          L('Voz do vô Tomás?', 'Passarinho… por que você não responde?')
        ], step);
      } else if (phase === 3) {
        setF(G, 'c1_voz', true);
        sc.hookTarget = 0; sc.hookStage = 3;
        sc.talkWho = 'elian';
        say(G, sc, [
          'Elian apertou os lábios com toda a força dos seus nove anos e não respondeu. Nem um som. Nem um "oi".',
          'A sombra esperou mais um instante — e recuou para trás do poço, como tinta voltando para o tinteiro. O largo respirou de novo: galinhas, varal, passarinhos, tudo junto.',
          L('Elian', 'Ela sabia meu apelido. Ela sabia a voz do vô. Preciso contar pra ele. Agora!')
        ], function () {
          sc.mode = null; sc.freezeX = null; sc.hookTarget = 0; sc.hookStage = 0;
          sc.cooldownUntil = now() + 300;
          music('vila');
          fxCall(G, 'ambient', ['folhas', true, { rate: 1.1 }]);
          sfx('passaros'); sfx('item');
          localFlash('255,240,205', 0.30);
          burst(300, 220, { n: 20, colors: ['#a8d88a', '#ffd98a', '#fff3c8'], shape: 'leaf', speed: 70, up: 50, gravity: 58, life: 1.4, size: 3 });
          floatText(300, 196, '♪', '#8fd4f2', 22);
          triggerHop(sc, 'marta', 8);
          checkpoint(G, 'cap1-largo');
          refreshObjective(G);
        });
      }
    };
    step();
  }

  /* ---------- registro ---------- */
  function registerAll() {
    var G = window.Game;
    if (!G || !G.register) return false;
    G.register('cutscene', cutscene);
    G.register('cap1-quarto-limiar', quarto);
    G.register('cap1-sala-limiar', salaLimiar);
    G.register('cap1-corredor', corredor);
    G.register('cap1-sala', sala);
    G.register('cap1-largo', largo);
    return true;
  }
  if (!registerAll() && typeof setInterval !== 'undefined') {
    var tries = 0;
    var iv = setInterval(function () {
      if (registerAll() || ++tries > 50) clearInterval(iv);
    }, 100);
  }
})();
