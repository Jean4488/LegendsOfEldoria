/* Legends of Eldoria — Remake · Frente B: arte
 * window.Art — sprites existentes + Canvas procedural. Coordenadas 960x540.
 * Convenções: em drawBoy/drawGrandpa/drawMarta/drawShadow, (x, y) é o centro
 * dos pés. dir: 1 = olhando p/ direita, -1 = esquerda. t: segundos.
 * Linha do chão sugerida p/ as cenas: Art.GROUND (468) — as pinturas são
 * alinhadas para o piso delas cair aí.
 */
(function () {
  'use strict';
  var W = 960, H = 540, GROUND = 468;

  var PATHS = {
    boy: '../game/prologue/art/menino.webp',       // atlas 6 col x 4 lin, células 229px
    grandpa: '../game/prologue/art/avo.webp',      // 4 quadros de 180px, rosto p/ esquerda
    quarto: '../game/prologue/art/quarto.webp',    // 2020x760
    sala: '../game/prologue/art/sala.webp',        // 1924x760
    corredor: '../game/prologue/art/corredor.webp',// 1896x760
    largo: '../game/prologue/art/largo.webp',      // 1536x512
    panorama: '../cutscene/art/scene-1.webp' // castelo à noite, sem UI embutida
  };
  for (var i = 1; i <= 6; i++) PATHS['scene' + i] = '../cutscene/art/scene-' + i + '.webp';

  /* ---------- cache de imagens ---------- */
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

  /* ---------- utilidades ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, u) { return a + (b - a) * u; }
  // Pseudo-aleatório determinístico (estrelas/partículas estáveis entre quadros)
  function rnd(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function ellipse(ctx, x, y, rx, ry) {
    ctx.beginPath(); ctx.ellipse(x, y, Math.max(rx, 0.1), Math.max(ry, 0.1), 0, 0, Math.PI * 2);
  }
  function shadowBlob(ctx, x, y, rx, alpha) {
    ctx.save();
    var g = ctx.createRadialGradient(x, y, 1, x, y, rx);
    g.addColorStop(0, 'rgba(0,0,0,' + (alpha == null ? 0.35 : alpha) + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ellipse(ctx, x, y, rx, rx * 0.22); ctx.fill();
    ctx.restore();
  }
  function vignette(ctx, strength) {
    var g = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(2,4,12,' + (strength == null ? 0.45 : strength) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function stars(ctx, t, count, maxY, seed) {
    ctx.save();
    for (var i = 0; i < count; i++) {
      var x = rnd(seed + i * 3) * W, y = rnd(seed + i * 3 + 1) * (maxY || 320);
      var tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.6 + rnd(i) * 1.4) + i * 1.7));
      ctx.globalAlpha = tw * (0.35 + rnd(seed + i) * 0.65);
      ctx.fillStyle = i % 7 === 0 ? '#ffe9b8' : '#dfe9ff';
      var s = rnd(seed + i * 5) > 0.92 ? 2.2 : 1.3;
      ctx.fillRect(x, y, s, s);
    }
    ctx.restore();
  }
  function moon(ctx, x, y, r) {
    ctx.save();
    var g = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 4.2);
    g.addColorStop(0, 'rgba(220,232,255,0.35)'); g.addColorStop(1, 'rgba(220,232,255,0)');
    ctx.fillStyle = g; ellipse(ctx, x, y, r * 4.2, r * 4.2); ctx.fill();
    ctx.fillStyle = '#eef3ff'; ellipse(ctx, x, y, r, r); ctx.fill();
    ctx.fillStyle = 'rgba(180,196,226,0.55)';
    ellipse(ctx, x - r * 0.32, y - r * 0.18, r * 0.18, r * 0.18); ctx.fill();
    ellipse(ctx, x + r * 0.25, y + r * 0.34, r * 0.13, r * 0.13); ctx.fill();
    ellipse(ctx, x + r * 0.42, y - r * 0.4, r * 0.1, r * 0.1); ctx.fill();
    ctx.restore();
  }
  // Partículas ambientes: 'poeira' | 'gelo' | 'fagulhas' | 'vaga-lumes' | 'cinzas'
  function drawParticles(ctx, t, kind, count) {
    kind = kind || 'poeira'; count = count || 42;
    ctx.save();
    for (var i = 0; i < count; i++) {
      var seed = i * 17.31, x, y, a, s;
      if (kind === 'gelo') {
        x = (rnd(seed) * W + Math.sin(t * 0.4 + i) * 14 + W) % W;
        y = (rnd(seed + 1) * H + t * (7 + rnd(seed + 2) * 12)) % H;
        a = 0.25 + rnd(seed + 3) * 0.5; s = 1 + rnd(seed + 4) * 2;
        ctx.fillStyle = 'rgba(205,232,255,' + a + ')';
      } else if (kind === 'fagulhas' || kind === 'cinzas') {
        var cyc = (t * (0.12 + rnd(seed) * 0.16) + rnd(seed + 1)) % 1;
        x = rnd(seed + 2) * W + Math.sin(t * 1.6 + i * 2.1) * 18;
        y = H - cyc * (H * 0.75);
        a = (1 - cyc) * 0.8; s = 1 + rnd(seed + 3) * 2.2;
        ctx.fillStyle = kind === 'fagulhas'
          ? 'rgba(255,' + (150 + Math.floor(rnd(seed) * 70)) + ',60,' + a + ')'
          : 'rgba(190,190,205,' + a * 0.6 + ')';
      } else if (kind === 'vaga-lumes') {
        x = rnd(seed) * W + Math.sin(t * (0.3 + rnd(seed + 1) * 0.5) + i * 2.4) * 34;
        y = 300 + rnd(seed + 2) * 190 + Math.cos(t * 0.7 + i * 1.9) * 16;
        a = Math.max(0, Math.sin(t * (0.8 + rnd(seed + 3)) + i * 3.1)) * 0.9;
        s = 1.6 + rnd(seed + 4) * 1.6;
        ctx.fillStyle = 'rgba(255,236,150,' + a + ')';
        ctx.shadowColor = 'rgba(255,220,110,0.9)'; ctx.shadowBlur = 8;
      } else { // poeira dourada flutuando
        x = (rnd(seed) * W + t * (3 + rnd(seed + 1) * 6)) % W;
        y = rnd(seed + 2) * H + Math.sin(t * 0.5 + i) * 10;
        a = 0.08 + rnd(seed + 3) * 0.22; s = 1 + rnd(seed + 4) * 1.8;
        ctx.fillStyle = 'rgba(255,226,170,' + a + ')';
      }
      ellipse(ctx, x, y, s, s); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  /* ---------- chama / lanterna ---------- */
  // s: escala (1 ≈ 48px de altura); se s > 4, é tratado como altura em px.
  function drawFlame(ctx, x, y, s, t) {
    t = t || 0;
    var hgt = (s == null ? 1 : s) > 4 ? s : 48 * (s == null ? 1 : s);
    var flick = 1 + Math.sin(t * 11) * 0.06 + Math.sin(t * 23 + 1.3) * 0.045;
    var sway = Math.sin(t * 3.1) * hgt * 0.05;
    ctx.save();
    // brilho
    var g = ctx.createRadialGradient(x, y - hgt * 0.45, 2, x, y - hgt * 0.45, hgt * 2.6);
    g.addColorStop(0, 'rgba(255,190,90,0.5)');
    g.addColorStop(0.45, 'rgba(255,140,50,0.16)');
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g; ellipse(ctx, x, y - hgt * 0.45, hgt * 2.6, hgt * 2.6); ctx.fill();
    // línguas de fogo (externa -> núcleo)
    var layers = [
      [1.0, 'rgba(240,110,30,0.85)'], [0.72, 'rgba(255,165,45,0.92)'],
      [0.46, 'rgba(255,214,110,0.96)'], [0.24, 'rgba(255,248,220,1)']
    ];
    for (var i = 0; i < layers.length; i++) {
      var k = layers[i][0], hh = hgt * k * flick, ww = hgt * 0.42 * k;
      var tipX = x + sway * k, tipY = y - hh;
      ctx.fillStyle = layers[i][1];
      ctx.beginPath();
      ctx.moveTo(x - ww, y);
      ctx.bezierCurveTo(x - ww * 1.05, y - hh * 0.45, tipX - ww * 0.25, y - hh * 0.72, tipX, tipY);
      ctx.bezierCurveTo(tipX + ww * 0.3, y - hh * 0.7, x + ww * 1.05, y - hh * 0.42, x + ww, y);
      ctx.quadraticCurveTo(x, y + hh * 0.1, x - ww, y);
      ctx.fill();
    }
    // fagulhas subindo
    for (var j = 0; j < 7; j++) {
      var cyc = (t * (0.35 + rnd(j * 3) * 0.4) + rnd(j * 7)) % 1;
      var ex = x + Math.sin(t * 2 + j * 2.6) * hgt * 0.22 * cyc + (rnd(j) - 0.5) * hgt * 0.3;
      var ey = y - hgt * (0.7 + cyc * 1.15);
      ctx.fillStyle = 'rgba(255,' + (170 + Math.floor(rnd(j * 5) * 60)) + ',80,' + (1 - cyc) * 0.9 + ')';
      ellipse(ctx, ex, ey, 1.6, 1.6); ctx.fill();
    }
    ctx.restore();
  }
  // Lanterna da Vigília: (x,y) = centro do vidro. opts:{lit:true|false, scale}
  function drawLantern(ctx, x, y, s, t, opts) {
    opts = opts || {};
    var k = s == null ? 1 : s > 4 ? s / 44 : s; // 1 ≈ 44px de altura
    var lit = opts.lit !== false;
    ctx.save();
    ctx.translate(x, y); ctx.scale(k, k);
    if (lit) drawFlame(ctx, 0, 9, 0.42, t || 0);
    // armação
    ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -22, 7, Math.PI, 0); ctx.stroke(); // alça
    ctx.fillStyle = '#4a3823';
    rr(ctx, -11, -17, 22, 6, 2); ctx.fill();   // tampa
    rr(ctx, -12, 12, 24, 6, 2); ctx.fill();    // base
    ctx.strokeStyle = 'rgba(58,44,28,0.95)'; ctx.lineWidth = 2.6;
    ctx.strokeRect(-10, -11, 20, 23);
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 12); ctx.stroke();
    if (!lit) { // vidro apagado, fio de fumaça
      ctx.fillStyle = 'rgba(160,190,220,0.18)'; ctx.fillRect(-10, -11, 20, 23);
      ctx.strokeStyle = 'rgba(200,205,220,0.5)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.bezierCurveTo(4, -4, -4, -12, 2, -24 + Math.sin((t || 0) * 2) * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- fundos pintados (quarto/sala/corredor/largo) ---------- */
  // A linha de circulação das pinturas fica a ~78,6% da altura (registrado no
  // prólogo). Cobrimos a tela alinhando essa linha ao GROUND; opts.camX desloca
  // a janela de recorte (parallax) e opts.groundY muda o alinhamento.
  function drawPainting(ctx, im, t, opts) {
    opts = opts || {};
    var groundY = opts.groundY == null ? GROUND : opts.groundY;
    if (!ready(im)) { // reserva enquanto carrega / se faltar o arquivo
      var g0 = ctx.createLinearGradient(0, 0, 0, H);
      g0.addColorStop(0, '#2b2135'); g0.addColorStop(0.75, '#4a3428'); g0.addColorStop(1, '#2e2018');
      ctx.fillStyle = g0; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, groundY, W, H - groundY);
      return;
    }
    var scale = Math.max(W / im.naturalWidth, (groundY / 0.786) / im.naturalHeight);
    var dw = im.naturalWidth * scale, dh = im.naturalHeight * scale;
    var dx = (W - dw) / 2 - clamp(opts.camX || 0, -1, 1) * Math.max(0, (dw - W) / 2);
    var dy = groundY - dh * 0.786;
    if (dy > 0) { // faixa superior: estende a cor do topo da pintura
      ctx.drawImage(im, 0, 0, im.naturalWidth, 4, 0, 0, W, dy + 2);
    }
    ctx.save();
    if (opts.filter) ctx.filter = opts.filter;
    ctx.drawImage(im, dx, dy, dw, dh);
    ctx.restore();
  }
  function limiarOverlay(ctx, t) {
    // O Limiar: frio, dessaturado, geada no ar, bordas congeladas.
    ctx.fillStyle = 'rgba(70,110,170,0.20)'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(160,210,255,0.14)'); g.addColorStop(0.6, 'rgba(120,170,230,0)');
    g.addColorStop(1, 'rgba(30,50,90,0.28)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    drawParticles(ctx, t, 'gelo', 55);
    // brilho de gelo pulsando devagar nas bordas
    ctx.save();
    ctx.globalAlpha = 0.10 + Math.sin(t * 0.8) * 0.035;
    ctx.strokeStyle = '#cfe9ff'; ctx.lineWidth = 26;
    ctx.strokeRect(0, 0, W, H);
    ctx.restore();
    vignette(ctx, 0.5);
  }

  /* ---------- serra / santuário (procedural) ---------- */
  function ridge(ctx, baseY, amp, seed, color, camX) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(-40, H);
    for (var x = -40; x <= W + 40; x += 32) {
      var u = (x + (camX || 0)) * 0.004;
      var y = baseY - Math.abs(Math.sin(u * 1.7 + seed)) * amp
        - Math.sin(u * 4.3 + seed * 2) * amp * 0.28 - rnd(Math.floor(u * 8) + seed) * amp * 0.22;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 40, H); ctx.closePath(); ctx.fill();
  }
  function pine(ctx, x, y, s, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - 2 * s, y - 16 * s, 4 * s, 16 * s);
    for (var i = 0; i < 3; i++) {
      var w = (30 - i * 7) * s, top = y - (30 + i * 20) * s;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, top + 26 * s); ctx.lineTo(x, top); ctx.lineTo(x + w / 2, top + 26 * s);
      ctx.closePath(); ctx.fill();
    }
  }
  function nightSky(ctx, t, warm) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    if (warm) { g.addColorStop(0, '#1c2340'); g.addColorStop(0.55, '#4a3350'); g.addColorStop(0.82, '#8a5638'); }
    else { g.addColorStop(0, '#070d24'); g.addColorStop(0.55, '#14224a'); g.addColorStop(0.85, '#233a63'); }
    g.addColorStop(1, '#101a30');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    stars(ctx, t, 150, 360, 41);
    moon(ctx, 806, 92, 34);
  }
  function drawSerra(ctx, t, opts) {
    opts = opts || {};
    var cam = opts.camX || 0;
    nightSky(ctx, t, false);
    ridge(ctx, 392, 150, 3.1, '#1b2c52', cam * 0.15);   // parallax: longe
    ridge(ctx, 448, 110, 7.7, '#14233f', cam * 0.35);
    // névoa entre as cristas
    ctx.save();
    for (var i = 0; i < 3; i++) {
      var fy = 356 + i * 44, fx = ((t * (6 + i * 4) + i * 340) % (W + 480)) - 240;
      var fg = ctx.createRadialGradient(fx, fy, 10, fx, fy, 300);
      fg.addColorStop(0, 'rgba(170,195,235,0.13)'); fg.addColorStop(1, 'rgba(170,195,235,0)');
      ctx.fillStyle = fg; ellipse(ctx, fx, fy, 300, 42); ctx.fill();
    }
    ctx.restore();
    // pinheiros nas encostas
    for (var p = 0; p < 16; p++) {
      var px = ((rnd(p * 3.7) * (W + 160) - cam * 0.55) % (W + 160) + W + 160) % (W + 160) - 80;
      pine(ctx, px, 452 + rnd(p * 9) * 26, 0.7 + rnd(p * 5) * 0.9, '#0c1830');
    }
    // caminho de pedra (chão jogável)
    var gg = ctx.createLinearGradient(0, GROUND - 26, 0, H);
    gg.addColorStop(0, '#2c3550'); gg.addColorStop(0.25, '#232c44'); gg.addColorStop(1, '#121a2e');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.moveTo(0, GROUND - 8);
    for (var x = 0; x <= W; x += 48) ctx.lineTo(x, GROUND - 8 + Math.sin((x + cam) * 0.01) * 5);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(190,210,245,0.20)'; // luar na borda do caminho
    ctx.fillRect(0, GROUND - 10, W, 2.5);
    // pedras e tufos
    for (var s = 0; s < 26; s++) {
      var sx = ((rnd(s * 13.3) * (W + 80) - cam) % (W + 80) + W + 80) % (W + 80) - 40;
      var sy = GROUND + 8 + rnd(s * 7) * 56;
      ctx.fillStyle = 'rgba(120,140,180,' + (0.14 + rnd(s) * 0.2) + ')';
      ellipse(ctx, sx, sy, 7 + rnd(s * 3) * 15, 3 + rnd(s * 4) * 4); ctx.fill();
    }
    drawParticles(ctx, t, 'vaga-lumes', 22);
    vignette(ctx, 0.42);
  }
  function drawSantuario(ctx, t, opts) {
    opts = opts || {};
    nightSky(ctx, t, true);
    ridge(ctx, 420, 130, 5.2, '#23204a', 0);
    ridge(ctx, 468, 80, 9.4, '#191738', 0);
    // platô de pedra
    var gg = ctx.createLinearGradient(0, GROUND - 30, 0, H);
    gg.addColorStop(0, '#3d3a55'); gg.addColorStop(1, '#1d1b33');
    ctx.fillStyle = gg; ctx.fillRect(0, GROUND - 6, W, H - GROUND + 6);
    ctx.fillStyle = 'rgba(255,205,140,0.25)'; ctx.fillRect(0, GROUND - 8, W, 2.5);
    for (var i = 0; i < 12; i++) { // juntas das lajes
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(i * 84 + 20, GROUND - 4, 2, H - GROUND);
    }
    // círculo de runas no chão, respirando luz
    ctx.save();
    ctx.translate(W / 2, GROUND + 34); ctx.scale(1, 0.24);
    ctx.strokeStyle = 'rgba(255,190,100,' + (0.35 + Math.sin(t * 1.6) * 0.14) + ')';
    ctx.lineWidth = 3; ellipse(ctx, 0, 0, 210, 210); ctx.stroke();
    ctx.lineWidth = 1.6; ellipse(ctx, 0, 0, 178, 178); ctx.stroke();
    for (var r = 0; r < 14; r++) {
      var a = (r / 14) * Math.PI * 2 + t * 0.05;
      ctx.fillStyle = 'rgba(255,214,140,' + (0.4 + 0.35 * Math.sin(t * 2 + r)) + ')';
      ellipse(ctx, Math.cos(a) * 194, Math.sin(a) * 194, 5, 5); ctx.fill();
    }
    ctx.restore();
    // pilares e arco (um quebrado)
    function pillar(x, hgt, broken) {
      var pg = ctx.createLinearGradient(x - 26, 0, x + 26, 0);
      pg.addColorStop(0, '#2c2947'); pg.addColorStop(0.5, '#4c4770'); pg.addColorStop(1, '#24213d');
      ctx.fillStyle = pg;
      ctx.fillRect(x - 24, GROUND - hgt, 48, hgt);
      ctx.fillRect(x - 32, GROUND - 16, 64, 16);            // base
      if (!broken) ctx.fillRect(x - 32, GROUND - hgt - 14, 64, 14); // capitel
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      for (var f = -1; f <= 1; f++) ctx.fillRect(x + f * 15 - 1.5, GROUND - hgt + 8, 3, hgt - 26);
      ctx.fillStyle = 'rgba(255,196,120,0.16)';            // luz da chama no lado interno
      ctx.fillRect(x < W / 2 ? x + 18 : x - 24, GROUND - hgt, 6, hgt);
    }
    pillar(150, 300, false); pillar(810, 300, false);
    pillar(300, 212, true); pillar(660, 248, true);
    ctx.fillStyle = '#3a3660';                              // arquitrave
    ctx.fillRect(112, GROUND - 330, 736, 20);
    ctx.fillStyle = 'rgba(255,205,140,0.18)'; ctx.fillRect(112, GROUND - 312, 736, 3);
    // braseiro central com a Chama
    var bx = W / 2;
    ctx.fillStyle = '#2a2748';
    ctx.beginPath();
    ctx.moveTo(bx - 74, GROUND - 66); ctx.lineTo(bx + 74, GROUND - 66);
    ctx.lineTo(bx + 44, GROUND - 22); ctx.lineTo(bx - 44, GROUND - 22);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(bx - 16, GROUND - 24, 32, 24);
    ctx.fillStyle = 'rgba(255,180,90,0.5)';
    ellipse(ctx, bx, GROUND - 66, 70, 9); ctx.fill();
    if (opts.flame !== false) drawFlame(ctx, bx, GROUND - 62, opts.flameScale || 2.5, t);
    drawParticles(ctx, t, 'fagulhas', 34);
    vignette(ctx, 0.4);
  }

  /* ---------- drawRoom ---------- */
  // kinds: quarto, quarto-limiar, sala, sala-limiar, corredor, corredor-limiar,
  //        largo, largo-noite, serra, santuario (+ aliases menu/panorama)
  function drawRoom(ctx, kind, t, opts) {
    t = t || 0; opts = opts || {};
    kind = String(kind || 'quarto').toLowerCase();
    var limiar = /-limiar$/.test(kind);
    var base = kind.replace(/-limiar$/, '');
    if (base === 'serra' || base === 'caminho') { drawSerra(ctx, t, opts); return; }
    if (base === 'santuario' || base === 'santuário') { drawSantuario(ctx, t, opts); return; }
    if (base === 'menu' || base === 'panorama') { drawPanorama(ctx, t, opts); return; }
    var file = { quarto: 'quarto', sala: 'sala', corredor: 'corredor', largo: 'largo' }[base] || 'quarto';
    var o = { camX: opts.camX, groundY: opts.groundY };
    if (limiar) o.filter = 'saturate(0.22) hue-rotate(18deg) brightness(0.78) contrast(1.06)';
    if (kind === 'largo-noite') o.filter = 'saturate(0.55) brightness(0.52) hue-rotate(12deg)';
    drawPainting(ctx, img(PATHS[file]), t, o);
    if (limiar) { limiarOverlay(ctx, t); return; }
    if (kind === 'largo-noite') {
      ctx.fillStyle = 'rgba(18,30,78,0.34)'; ctx.fillRect(0, 0, W, H);
      stars(ctx, t, 110, 240, 97);
      moon(ctx, 820, 84, 30);
      drawParticles(ctx, t, 'vaga-lumes', 16);
      vignette(ctx, 0.48);
      return;
    }
    if (base === 'largo') { // manhã dourada em Brumavale
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(255,214,150,0.14)'); g.addColorStop(1, 'rgba(120,70,30,0.10)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      drawParticles(ctx, t, 'poeira', 26);
    } else {
      drawParticles(ctx, t, 'poeira', 30); // poeira na luz da casa
    }
    vignette(ctx, 0.34);
  }

  /* ---------- painel de cutscene / panorama do menu ---------- */
  // imgOrPath: Image ou caminho. t em segundos (Ken Burns lento, ~9s).
  function drawPanel(ctx, imgOrPath, t, opts) {
    t = t || 0; opts = opts || {};
    var im = typeof imgOrPath === 'string' ? img(imgOrPath) : imgOrPath;
    ctx.fillStyle = '#060a18'; ctx.fillRect(0, 0, W, H);
    if (!ready(im)) { stars(ctx, t, 130, H, 13); vignette(ctx, 0.5); return; }
    var u = clamp(t / 9, 0, 1), ease = u * u * (3 - 2 * u);
    var zoom = (opts.zoom || 1.03) + ease * 0.09;
    var scale = Math.max(W / im.naturalWidth, H / im.naturalHeight) * zoom;
    var dw = im.naturalWidth * scale, dh = im.naturalHeight * scale;
    var panX = (opts.pan == null ? 1 : opts.pan) * (ease - 0.5) * Math.min(46, (dw - W) / 2);
    ctx.drawImage(im, (W - dw) / 2 + panX, (H - dh) / 2 - ease * 8, dw, dh);
    // faixa inferior p/ o texto respirar
    var g = ctx.createLinearGradient(0, H * 0.62, 0, H);
    g.addColorStop(0, 'rgba(4,6,16,0)'); g.addColorStop(1, 'rgba(4,6,16,0.55)');
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.62, W, H * 0.38);
    vignette(ctx, 0.42);
  }
  function drawPanorama(ctx, t, opts) {
    opts = opts || {};
    var im = img(PATHS.panorama);
    if (!ready(im)) { nightSky(ctx, t, true); ridge(ctx, 460, 120, 4.4, '#1a1c3e', 0); return; }
    var scale = Math.max(W / im.naturalWidth, H / im.naturalHeight) * 1.06;
    var dw = im.naturalWidth * scale, dh = im.naturalHeight * scale;
    var drift = Math.sin(t * 0.045) * Math.min(38, (dw - W) / 2);
    ctx.drawImage(im, (W - dw) / 2 + drift, (H - dh) / 2, dw, dh);
    stars(ctx, t, 90, 210, 71);
    drawParticles(ctx, t, 'vaga-lumes', 20);
    var g = ctx.createLinearGradient(0, H * 0.55, 0, H);
    g.addColorStop(0, 'rgba(5,8,20,0)'); g.addColorStop(1, 'rgba(5,8,20,0.6)');
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.55, W, H * 0.45);
    vignette(ctx, 0.4);
  }

  /* ---------- personagens ---------- */
  // Reserva procedural do Elian (enquanto o atlas carrega): menino de capa.
  function boyProcedural(ctx, x, y, dir, hgt, t, walking) {
    var bob = walking ? Math.abs(Math.sin(t * 9)) * hgt * 0.03 : Math.sin(t * 2) * hgt * 0.008;
    ctx.save(); ctx.translate(x, y - bob); ctx.scale(dir, 1);
    var u = hgt / 100;
    ctx.fillStyle = '#37507a'; // capa
    ctx.beginPath();
    ctx.moveTo(-6 * u, -78 * u);
    ctx.quadraticCurveTo(-24 * u, -40 * u, -18 * u, -2 * u);
    ctx.lineTo(8 * u, -2 * u); ctx.quadraticCurveTo(14 * u, -45 * u, 8 * u, -78 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a5a34'; ctx.fillRect(-9 * u, -26 * u, 7 * u, 24 * u); // pernas
    ctx.fillRect(3 * u, -26 * u, 7 * u, 24 * u);
    ctx.fillStyle = '#c98d5f'; ellipse(ctx, 2 * u, -86 * u, 13 * u, 14 * u); ctx.fill(); // rosto
    ctx.fillStyle = '#4a2f1c'; // cabelo
    ctx.beginPath(); ctx.arc(0, -92 * u, 14 * u, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ellipse(ctx, -8 * u, -96 * u, 7 * u, 6 * u); ctx.fill();
    ellipse(ctx, 6 * u, -99 * u, 8 * u, 6 * u); ctx.fill();
    ctx.fillStyle = '#241a12'; ellipse(ctx, 9 * u, -86 * u, 1.8 * u, 2.4 * u); ctx.fill(); // olho
    ctx.fillStyle = '#d9a441'; ctx.fillRect(-8 * u, -74 * u, 18 * u, 7 * u); // cachecol
    ctx.restore();
  }
  // drawBoy(ctx,x,y,dir,frame,opts) — frame: índice (ou fase) do atlas;
  // opts: {action:'idle|walk|run|jump', height, lantern, lit, hurt, alpha, squash, t}
  function drawBoy(ctx, x, y, dir, frame, opts) {
    opts = opts || {};
    dir = dir < 0 ? -1 : 1;
    var hgt = opts.height || opts.size || 118;
    var action = opts.action || opts.state || 'idle';
    var t = opts.t || 0;
    shadowBlob(ctx, x, y + 3, hgt * 0.30, opts.air ? 0.18 : 0.34);
    var atlas = img(PATHS.boy);
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    if (ready(atlas)) {
      var row = { idle: 0, espera: 0, walk: 1, caminhada: 1, run: 2, corrida: 2, jump: 3, salto: 3 }[action];
      if (row == null) row = 0;
      var f;
      if (action === 'jump' || action === 'salto') {
        // frame 0..1 = progresso do salto; >1 = índice direto
        f = frame == null ? 2 : frame <= 1 ? Math.min(5, Math.floor(Math.max(0, frame) * 6)) : Math.floor(frame) % 6;
      } else {
        f = Math.abs(Math.floor(frame || 0)) % 6;
      }
      ctx.translate(x, y);
      ctx.scale(dir, 1 - (opts.squash || 0));
      if (opts.hurt) ctx.filter = 'brightness(2.1) sepia(1) hue-rotate(-48deg) saturate(4)';
      ctx.drawImage(atlas, f * 229, row * 229, 229, 229, -hgt / 2, -hgt, hgt, hgt);
    } else {
      boyProcedural(ctx, x, y, dir, hgt, t, action === 'walk' || action === 'run');
    }
    ctx.restore();
    if (opts.lantern) {
      var swing = Math.sin(t * (action === 'run' ? 9 : 5)) * 3;
      drawLantern(ctx, x + dir * hgt * 0.34, y - hgt * 0.42 + swing, hgt / 118, t,
        { lit: opts.lit !== false });
    }
  }
  // drawGrandpa(ctx,x,y,dir,frame,opts) — Tomás; opts:{height, lantern, lit, t, alpha}
  function drawGrandpa(ctx, x, y, dir, frame, opts) {
    opts = opts || {};
    dir = dir < 0 ? -1 : 1;
    var hgt = opts.height || opts.size || 152;
    var t = opts.t || 0;
    shadowBlob(ctx, x, y + 3, hgt * 0.30, 0.34);
    var atlas = img(PATHS.grandpa);
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    if (ready(atlas)) {
      var f = Math.abs(Math.floor(frame || 0)) % 4;
      ctx.translate(x, y);
      ctx.scale(dir < 0 ? 1 : -1, 1); // o sprite original olha p/ esquerda
      ctx.drawImage(atlas, f * 180, 0, 180, 180, -hgt / 2, -hgt, hgt, hgt);
    } else { // reserva: velho de barba e cajado
      ctx.translate(x, y); ctx.scale(dir, 1);
      var u = hgt / 100;
      ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 4 * u; // cajado
      ctx.beginPath(); ctx.moveTo(20 * u, -72 * u); ctx.lineTo(24 * u, 0); ctx.stroke();
      ctx.fillStyle = '#4c4438'; // manto
      ctx.beginPath();
      ctx.moveTo(-13 * u, 0); ctx.quadraticCurveTo(-17 * u, -55 * u, -6 * u, -80 * u);
      ctx.lineTo(10 * u, -80 * u); ctx.quadraticCurveTo(17 * u, -50 * u, 14 * u, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c98d5f'; ellipse(ctx, 2 * u, -88 * u, 11 * u, 12 * u); ctx.fill();
      ctx.fillStyle = '#e8e4da'; // barba e cabelo
      ctx.beginPath();
      ctx.moveTo(-7 * u, -84 * u); ctx.quadraticCurveTo(2 * u, -58 * u, 11 * u, -84 * u);
      ctx.quadraticCurveTo(2 * u, -76 * u, -7 * u, -84 * u); ctx.fill();
      ellipse(ctx, -6 * u, -96 * u, 8 * u, 6 * u); ctx.fill();
      ctx.fillStyle = '#241a12'; ellipse(ctx, 8 * u, -90 * u, 1.7 * u, 2.2 * u); ctx.fill();
    }
    ctx.restore();
    if (opts.lantern) {
      drawLantern(ctx, x + dir * hgt * 0.30, y - hgt * 0.46 + Math.sin(t * 4) * 2.5,
        hgt / 132, t, { lit: opts.lit !== false });
    }
  }
  // Dona Marta (procedural): vestido, avental, coque, xale; opts:{height,t,basket,alpha}
  function drawMarta(ctx, x, y, dir, frame, opts) {
    opts = opts || {};
    dir = dir < 0 ? -1 : 1;
    var hgt = opts.height || opts.size || 142;
    var t = opts.t || 0;
    shadowBlob(ctx, x, y + 3, hgt * 0.32, 0.34);
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    ctx.translate(x, y + Math.sin(t * 1.8) * 1.2); ctx.scale(dir, 1);
    var u = hgt / 100;
    ctx.fillStyle = '#7a3b4d'; // vestido
    ctx.beginPath();
    ctx.moveTo(-20 * u, 0); ctx.quadraticCurveTo(-15 * u, -52 * u, -8 * u, -76 * u);
    ctx.lineTo(10 * u, -76 * u); ctx.quadraticCurveTo(16 * u, -50 * u, 21 * u, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#efe3cc'; // avental
    ctx.beginPath();
    ctx.moveTo(-11 * u, -4 * u); ctx.lineTo(-7 * u, -58 * u);
    ctx.lineTo(11 * u, -58 * u); ctx.lineTo(14 * u, -4 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a8542f'; // xale
    ctx.beginPath();
    ctx.moveTo(-12 * u, -78 * u); ctx.quadraticCurveTo(2 * u, -62 * u, 14 * u, -78 * u);
    ctx.lineTo(10 * u, -86 * u); ctx.lineTo(-8 * u, -86 * u); ctx.closePath(); ctx.fill();
    // braço segurando a cesta / acenando
    ctx.strokeStyle = '#c98d5f'; ctx.lineWidth = 6 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(9 * u, -72 * u);
    ctx.quadraticCurveTo(20 * u, -58 * u, 22 * u, -44 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-9 * u, -72 * u);
    ctx.quadraticCurveTo(-18 * u, -60 * u, -16 * u, -46 * u); ctx.stroke();
    if (opts.basket !== false) { // cesta de broas
      ctx.fillStyle = '#9a6b35';
      ctx.beginPath();
      ctx.moveTo(10 * u, -46 * u); ctx.lineTo(34 * u, -46 * u);
      ctx.lineTo(30 * u, -30 * u); ctx.lineTo(14 * u, -30 * u); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.arc(22 * u, -46 * u, 11 * u, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#e0a857'; // broas
      ellipse(ctx, 17 * u, -47 * u, 6 * u, 4 * u); ctx.fill();
      ellipse(ctx, 27 * u, -47 * u, 6 * u, 4 * u); ctx.fill();
    }
    ctx.fillStyle = '#d9a06b'; ellipse(ctx, 1 * u, -92 * u, 11.5 * u, 12.5 * u); ctx.fill(); // rosto
    ctx.fillStyle = '#5d4a3a'; // cabelo + coque
    ctx.beginPath(); ctx.arc(0, -97 * u, 12.5 * u, Math.PI * 0.95, Math.PI * 2.02); ctx.fill();
    ellipse(ctx, -10 * u, -103 * u, 6.5 * u, 6 * u); ctx.fill();
    ctx.fillStyle = '#241a12';
    ellipse(ctx, 7 * u, -92 * u, 1.7 * u, 2.2 * u); ctx.fill(); // olho
    ctx.strokeStyle = '#8a4a3a'; ctx.lineWidth = 1.6 * u; // sorriso
    ctx.beginPath(); ctx.arc(6 * u, -86 * u, 4 * u, 0.15 * Math.PI, 0.75 * Math.PI); ctx.stroke();
    ctx.fillStyle = 'rgba(230,120,110,0.45)';
    ellipse(ctx, 10 * u, -87 * u, 3.4 * u, 2.2 * u); ctx.fill(); // bochecha
    ctx.restore();
  }
  // Piu, o passarinho. opts:{scale, frozen} — frozen = imóvel de asas abertas (Limiar)
  function drawBird(ctx, x, y, dir, t, opts) {
    opts = opts || {};
    var s = opts.scale || 1, flap = opts.frozen ? 0.9 : Math.sin(t * 14) * 0.7;
    ctx.save(); ctx.translate(x, y); ctx.scale((dir < 0 ? -1 : 1) * s, s);
    ctx.fillStyle = '#b5522f';
    ellipse(ctx, 0, 0, 11, 8); ctx.fill();                       // corpo
    ellipse(ctx, 9, -6, 6.5, 6); ctx.fill();                    // cabeça
    ctx.fillStyle = '#e8dcc4'; ellipse(ctx, 3, 3, 7, 5); ctx.fill(); // peito
    ctx.fillStyle = '#8a3d20';                                  // asa
    ctx.save(); ctx.translate(-2, -3); ctx.rotate(-flap * 0.8);
    ellipse(ctx, -7, 0, 10, 4.5); ctx.fill(); ctx.restore();
    ctx.beginPath(); ctx.moveTo(-10, 1); ctx.lineTo(-22, 6); ctx.lineTo(-11, 7); // cauda
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e0a13c';                                  // bico
    ctx.beginPath(); ctx.moveTo(15, -7); ctx.lineTo(21, -5); ctx.lineTo(15, -3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1c1410'; ellipse(ctx, 11, -7.5, 1.5, 1.8); ctx.fill();
    ctx.restore();
  }

  /* ---------- Sombras ---------- */
  // drawShadow(ctx,kind,x,y,t,hp,opts) — kind: rastejante|investidora|tecela|chefao
  // (aliases: tecelã, chamador, boss). hp: fração 0..1 OU atual com opts.maxHp.
  // opts: {dir, scale, flash, alpha, maxHp, mouth (chefão: 0..1 boca aberta)}
  function shadowBody(ctx, w, hgt, t, seed, flash) {
    // massa de fumaça escura com borda ondulante e barra esfarrapada
    var g = ctx.createRadialGradient(0, -hgt * 0.55, w * 0.1, 0, -hgt * 0.5, w * 0.85);
    if (flash) { g.addColorStop(0, '#e8e4ff'); g.addColorStop(1, 'rgba(160,150,220,0.25)'); }
    else {
      g.addColorStop(0, 'rgba(38,30,64,0.97)');
      g.addColorStop(0.65, 'rgba(18,14,38,0.96)');
      g.addColorStop(1, 'rgba(10,8,26,0.55)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    var steps = 26;
    for (var i = 0; i <= steps; i++) {
      var a = (i / steps) * Math.PI * 2;
      var wob = 1 + Math.sin(a * 5 + t * 3.2 + seed) * 0.055 + Math.sin(a * 9 - t * 5 + seed) * 0.035;
      var px = Math.cos(a) * (w / 2) * wob;
      var py = -hgt / 2 + Math.sin(a) * (hgt / 2) * wob;
      if (py > -hgt * 0.16) py += Math.abs(Math.sin(a * 7 + t * 4)) * hgt * 0.10; // farrapos
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    // véu de fumaça subindo
    ctx.save();
    for (var j = 0; j < 5; j++) {
      var cyc = (t * 0.22 + rnd(seed + j * 3)) % 1;
      ctx.fillStyle = 'rgba(30,24,58,' + (1 - cyc) * 0.35 + ')';
      ellipse(ctx, (rnd(seed + j) - 0.5) * w * 0.8 + Math.sin(t + j * 2) * 6,
        -hgt * (0.75 + cyc * 0.55), w * (0.13 + cyc * 0.12), hgt * 0.16);
      ctx.fill();
    }
    ctx.restore();
  }
  function shadowEyes(ctx, x, y, gap, r, color, t, blinkSeed) {
    var blink = (Math.sin(t * 0.9 + blinkSeed) > 0.985) ? 0.12 : 1;
    ctx.save();
    ctx.shadowColor = color; ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    ellipse(ctx, x - gap, y, r, r * 1.25 * blink); ctx.fill();
    ellipse(ctx, x + gap, y, r, r * 1.25 * blink); ctx.fill();
    ctx.restore();
  }
  function drawShadow(ctx, kind, x, y, t, hp, opts) {
    opts = opts || {}; t = t || 0;
    kind = String(kind || 'rastejante').toLowerCase()
      .replace('tecelã', 'tecela').replace('chamador', 'chefao').replace('boss', 'chefao');
    var dir = opts.dir < 0 ? -1 : 1;
    var scale = opts.scale || 1;
    var flash = !!opts.flash;
    var hover = Math.sin(t * 2.1 + x * 0.01) * 4;
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    ctx.translate(x, y + (kind === 'rastejante' ? 0 : hover));
    ctx.scale(dir * scale, scale);

    if (kind === 'rastejante') {
      var w1 = 96, h1 = 52;
      shadowBlob(ctx, 0, 4, 52, 0.42);
      ctx.strokeStyle = flash ? '#cfc8f2' : '#14102c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (var i = 0; i < 6; i++) { // perninhas arrastando
        var lx = -38 + i * 15, ph = Math.sin(t * 10 + i * 1.9) * 7;
        ctx.beginPath(); ctx.moveTo(lx, -14);
        ctx.quadraticCurveTo(lx + ph, -4, lx + ph * 1.6 - 4, 2); ctx.stroke();
      }
      shadowBody(ctx, w1, h1 + 18, t, 3, flash);
      shadowEyes(ctx, 26, -34, 9, 4.2, '#ffd76a', t, 1);
      shadowEyes(ctx, 6, -44, 7, 3, '#ff9d5c', t, 4);
      ctx.strokeStyle = 'rgba(255,215,106,0.8)'; ctx.lineWidth = 2; // boquinha de dentes
      ctx.beginPath();
      for (var d = 0; d < 5; d++) {
        ctx.moveTo(14 + d * 6, -20); ctx.lineTo(17 + d * 6, -14); ctx.lineTo(20 + d * 6, -20);
      }
      ctx.stroke();
    } else if (kind === 'investidora') {
      shadowBlob(ctx, 0, 4, 62, 0.45);
      ctx.strokeStyle = flash ? '#cfc8f2' : '#14102c'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      var gallop = Math.sin(t * 9) * 12;
      ctx.beginPath(); ctx.moveTo(34, -34); ctx.lineTo(44 + gallop, -2); ctx.stroke();  // patas
      ctx.beginPath(); ctx.moveTo(-36, -34); ctx.lineTo(-46 - gallop, -2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(18, -30); ctx.lineTo(14 - gallop, -2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-20, -30); ctx.lineTo(-14 + gallop, -2); ctx.stroke();
      ctx.save(); ctx.rotate(-0.10 + Math.sin(t * 9) * 0.02); // corpo inclinado p/ frente
      shadowBody(ctx, 138, 104, t, 8, flash);
      ctx.restore();
      // chifres curvados
      ctx.strokeStyle = flash ? '#e6e1ff' : '#241c48'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(40, -88);
      ctx.quadraticCurveTo(66, -112, 58, -82); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(22, -94);
      ctx.quadraticCurveTo(38, -122, 40, -92); ctx.stroke();
      shadowEyes(ctx, 44, -62, 10, 4.6, '#ff6a5c', t, 2);
      ctx.fillStyle = 'rgba(255,106,92,0.85)'; // narinas fumegantes
      ellipse(ctx, 62, -44, 3, 2.2); ctx.fill(); ellipse(ctx, 52, -42, 2.4, 1.8); ctx.fill();
    } else if (kind === 'tecela') {
      shadowBlob(ctx, 0, 4, 44, 0.4);
      // fios de teia saindo das mãos
      ctx.strokeStyle = 'rgba(200,205,255,0.35)'; ctx.lineWidth = 1.4;
      for (var wv = 0; wv < 4; wv++) {
        ctx.beginPath(); ctx.moveTo(26, -96 + wv * 16);
        ctx.quadraticCurveTo(70, -120 + wv * 30 + Math.sin(t * 2 + wv) * 8, 108, -70 + wv * 26);
        ctx.stroke();
      }
      shadowBody(ctx, 72, 168, t, 14, flash);
      ctx.strokeStyle = flash ? '#cfc8f2' : '#181233'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (var arm = 0; arm < 3; arm++) { // três pares de braços finos
        var ay = -128 + arm * 26, sway = Math.sin(t * 2.6 + arm * 1.4) * 7;
        ctx.beginPath(); ctx.moveTo(14, ay);
        ctx.quadraticCurveTo(38, ay + 12 + sway, 30, ay + 34 + sway); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-14, ay);
        ctx.quadraticCurveTo(-38, ay + 12 - sway, -30, ay + 34 - sway); ctx.stroke();
      }
      shadowEyes(ctx, 8, -142, 8, 4, '#b8a6ff', t, 6);
      shadowEyes(ctx, 8, -128, 6, 2.6, '#8fd8ff', t, 9);
      // novelo de sombra girando nas mãos (projétil prestes a sair)
      var orb = 9 + Math.sin(t * 5) * 2;
      var og = ctx.createRadialGradient(34, -92, 1, 34, -92, orb * 2);
      og.addColorStop(0, 'rgba(190,170,255,0.95)'); og.addColorStop(1, 'rgba(90,70,180,0)');
      ctx.fillStyle = og; ellipse(ctx, 34, -92, orb * 2, orb * 2); ctx.fill();
    } else { // chefao — O Chamador
      var pulse = 1 + Math.sin(t * 1.7) * 0.025;
      shadowBlob(ctx, 0, 6, 108, 0.5);
      ctx.scale(pulse, pulse);
      // tentáculos de fumaça ao redor
      ctx.strokeStyle = flash ? 'rgba(220,214,255,0.8)' : 'rgba(26,20,54,0.9)';
      ctx.lineCap = 'round';
      for (var tn = 0; tn < 6; tn++) {
        var side = tn < 3 ? -1 : 1, k = tn % 3;
        ctx.lineWidth = 11 - k * 2.5;
        ctx.beginPath();
        ctx.moveTo(side * 62, -70 - k * 52);
        ctx.bezierCurveTo(side * (118 + Math.sin(t * 1.9 + tn) * 14), -96 - k * 48,
          side * (96 + Math.cos(t * 1.5 + tn * 2) * 18), -150 - k * 40,
          side * (128 + Math.sin(t * 2.3 + tn * 3) * 16), -196 - k * 34);
        ctx.stroke();
      }
      shadowBody(ctx, 196, 272, t, 21, flash);
      // coroa de chifres
      ctx.fillStyle = flash ? '#e6e1ff' : '#1d1742';
      for (var hn = -2; hn <= 2; hn++) {
        var hx = hn * 30, hh = 62 - Math.abs(hn) * 13;
        ctx.beginPath();
        ctx.moveTo(hx - 11, -248); ctx.quadraticCurveTo(hx + hn * 7, -248 - hh, hx + hn * 13, -262 - hh);
        ctx.quadraticCurveTo(hx + 6, -250 - hh * 0.4, hx + 11, -248);
        ctx.closePath(); ctx.fill();
      }
      shadowEyes(ctx, 0, -212, 26, 8, '#ffe08a', t, 3);
      shadowEyes(ctx, 0, -182, 15, 4.4, '#ff8a6a', t, 7);
      // boca que imita vozes: abre com opts.mouth (0..1) ou sozinha devagar
      var mouth = opts.mouth == null ? 0.35 + Math.sin(t * 1.3) * 0.22 : clamp(opts.mouth, 0, 1);
      var mw = 34 + mouth * 16, mh = 7 + mouth * 40;
      var mg = ctx.createRadialGradient(0, -138, 2, 0, -138, mw);
      mg.addColorStop(0, 'rgba(255,196,110,' + (0.55 + mouth * 0.4) + ')');
      mg.addColorStop(0.6, 'rgba(160,70,60,0.55)');
      mg.addColorStop(1, 'rgba(20,10,30,0)');
      ctx.fillStyle = mg; ellipse(ctx, 0, -138, mw, mh); ctx.fill();
      ctx.fillStyle = 'rgba(240,238,255,0.9)'; // dentes
      for (var td = 0; td < 7; td++) {
        var tx = -mw * 0.78 + td * (mw * 1.56 / 6);
        ctx.beginPath();
        ctx.moveTo(tx - 4, -138 - mh * 0.72); ctx.lineTo(tx, -138 - mh * 0.72 + 9 + mouth * 7);
        ctx.lineTo(tx + 4, -138 - mh * 0.72); ctx.closePath(); ctx.fill();
      }
      // anéis de voz saindo da boca
      ctx.save();
      for (var ring = 0; ring < 3; ring++) {
        var rc = ((t * 0.45 + ring / 3) % 1);
        ctx.strokeStyle = 'rgba(255,220,150,' + (1 - rc) * 0.30 * (0.4 + mouth) + ')';
        ctx.lineWidth = 2;
        ellipse(ctx, 0, -138, 40 + rc * 130, (40 + rc * 130) * 0.62); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();

    // barra de vida (só quando sabemos a fração)
    var frac = null;
    if (hp != null) frac = hp <= 1 ? hp : (opts.maxHp ? hp / opts.maxHp : null);
    if (frac != null && frac < 1 && frac > 0) {
      var bw = kind === 'chefao' ? 190 : 76;
      var by = y - (kind === 'chefao' ? 348 : kind === 'tecela' ? 196 : kind === 'investidora' ? 140 : 84) * scale;
      ctx.save();
      ctx.fillStyle = 'rgba(6,8,20,0.65)'; rr(ctx, x - bw / 2, by, bw, 8, 4); ctx.fill();
      ctx.fillStyle = frac > 0.35 ? '#c9a6ff' : '#ff7a6a';
      rr(ctx, x - bw / 2 + 1.5, by + 1.5, (bw - 3) * clamp(frac, 0, 1), 5, 2.5); ctx.fill();
      ctx.restore();
    }
  }

  window.Art = {
    W: W, H: H, GROUND: GROUND, PATHS: PATHS,
    img: img, preload: preload, ready: ready,
    drawRoom: drawRoom, drawPanel: drawPanel, drawPanorama: drawPanorama,
    drawBoy: drawBoy, drawGrandpa: drawGrandpa, drawMarta: drawMarta, drawBird: drawBird,
    drawShadow: drawShadow, drawFlame: drawFlame, drawLantern: drawLantern,
    drawParticles: drawParticles, stars: stars, vignette: vignette
  };
  preload(); // aquece o cache (fundos/sprites/painéis) sem bloquear
})();
