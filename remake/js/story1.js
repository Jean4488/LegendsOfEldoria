/* Legends of Eldoria — Remake · Frente C
   Cutscene "A Noite Estilhaçada" + Capítulo I "A Casa do Limiar".
   Usa apenas a API da SPEC (Game / Art / GameAudio), sempre com guardas:
   se arte ou áudio faltarem, desenha/silencia proceduralmente sem quebrar. */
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

  function drawCover(ctx, im, zoom) {
    if (!imgReady(im)) return false;
    var s = Math.max(W / im.naturalWidth, H / im.naturalHeight) * (zoom || 1);
    var w = im.naturalWidth * s, h = im.naturalHeight * s;
    ctx.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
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
      if (G.say) G.say(p.lines, done);
      else done();
    } catch (e) { done(); }
  }
  function L(who, text) { return { who: who, text: text }; }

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
  function drawBg(ctx, kind, path, t) {
    var im = img(path);
    if (!drawCover(ctx, im, 1)) {
      var drew = false;
      try { if (window.Art && window.Art.drawRoom) { window.Art.drawRoom(ctx, kind, t); drew = true; } } catch (e) {}
      if (!drew) fallbackRoom(ctx, kind, t);
    }
  }
  function limiarTint(ctx, t) {
    ctx.fillStyle = 'rgba(38,58,110,0.34)'; ctx.fillRect(0, 0, W, H);
    /* poeira parada no ar: nada se mexe no Limiar */
    ctx.fillStyle = 'rgba(210,228,255,0.5)';
    for (var i = 0; i < 46; i++) {
      var x = (i * 173) % W, y = 60 + ((i * 97) % 380);
      ctx.fillRect(x, y, 2, 2);
    }
    var v = ctx.createRadialGradient(W / 2, H / 2, 240, W / 2, H / 2, 640);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(8,12,34,0.55)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }
  function warmTint(ctx) {
    ctx.fillStyle = 'rgba(255,186,92,0.10)'; ctx.fillRect(0, 0, W, H);
  }

  function drawPiu(ctx, x, y, frozen, t) {
    ctx.save(); ctx.translate(x, y);
    var flap = frozen ? 0 : Math.sin(t * 6) * 0.25;
    ctx.fillStyle = '#3f6ea5';
    /* asas abertas e paradas: a pista do Limiar */
    ctx.save(); ctx.rotate(-0.9 - flap);
    ctx.beginPath(); ctx.ellipse(-16, 0, 20, 7, 0, 0, 7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.rotate(0.9 + flap);
    ctx.beginPath(); ctx.ellipse(16, 0, 20, 7, 0, 0, 7); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#5b8fc4';
    ctx.beginPath(); ctx.ellipse(0, 2, 13, 16, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#f2e3c2';
    ctx.beginPath(); ctx.ellipse(0, 8, 8, 10, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#2c4a6e';
    ctx.beginPath(); ctx.arc(0, -14, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8a33d';
    ctx.beginPath(); ctx.moveTo(-3, -12); ctx.lineTo(3, -12); ctx.lineTo(0, -6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#101820';
    ctx.beginPath(); ctx.arc(-3.5, -16, 1.8, 0, 7); ctx.arc(3.5, -16, 1.8, 0, 7); ctx.fill();
    ctx.restore();
  }
  function drawTrovao(ctx, x, y) {
    ctx.save(); ctx.translate(x, y);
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
    var bob = frozen ? 0 : Math.sin(t * 3) * 3;
    var g = ctx.createRadialGradient(x, y + bob, 1, x, y + bob, 26);
    g.addColorStop(0, 'rgba(255,236,170,0.95)');
    g.addColorStop(0.4, 'rgba(255,170,60,0.55)');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y + bob, 26, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3c8';
    ctx.beginPath(); ctx.arc(x, y + bob, 3.4, 0, 7); ctx.fill();
  }
  function drawBread(ctx, x, y, whole) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#c98d45';
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 15, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillRect(-30, -2, 60, 8);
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
  function drawDisco(ctx, cx, cy, r, rot, aligned, t, shake) {
    ctx.save(); ctx.translate(cx + (shake || 0), cy);
    var glow = aligned ? 0.55 + Math.sin(t * 5) * 0.2 : 0.18;
    var g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.7);
    g.addColorStop(0, 'rgba(255,190,90,' + glow + ')');
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, 7); ctx.fill();
    ctx.fillStyle = '#3d3428';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
    ctx.strokeStyle = aligned ? '#ffd98a' : '#8a7648'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, r - 3, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,170,110,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, 7); ctx.stroke();
    /* entalhe fixo no topo */
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath();
    ctx.moveTo(-9, -r - 16); ctx.lineTo(9, -r - 16); ctx.lineTo(0, -r - 2);
    ctx.closePath(); ctx.fill();
    for (var i = 0; i < 7; i++) {
      var a = -Math.PI / 2 + rot + i * (Math.PI * 2 / 7);
      var mx = Math.cos(a) * r * 0.8, my = Math.sin(a) * r * 0.8;
      var cold = (i === 0);
      if (cold) {
        ctx.fillStyle = aligned ? '#cfeaff' : '#7fa8c9';
        ctx.save(); ctx.translate(mx, my); ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -13); ctx.lineTo(8, 6); ctx.lineTo(0, 2); ctx.lineTo(-8, 6);
        ctx.closePath(); ctx.fill(); ctx.restore();
        if (aligned) drawSpark(ctx, mx, my, t, false);
      } else {
        var fg = ctx.createRadialGradient(mx, my, 1, mx, my, 15);
        fg.addColorStop(0, 'rgba(255,230,160,0.95)');
        fg.addColorStop(1, 'rgba(255,150,50,0)');
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(mx, my, 15, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffca6a';
        ctx.beginPath(); ctx.ellipse(mx, my, 4.5, 8, a + Math.PI / 2, 0, 7); ctx.fill();
      }
    }
    ctx.fillStyle = '#241d14';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, 7); ctx.fill();
    ctx.strokeStyle = '#c9a85c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, 7); ctx.stroke();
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
  function drawLantern(ctx, x, y, t) {
    var g = ctx.createRadialGradient(x, y, 2, x, y, 64);
    g.addColorStop(0, 'rgba(255,220,140,0.75)');
    g.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 64, 0, 7); ctx.fill();
    ctx.strokeStyle = '#3a2f22'; ctx.lineWidth = 3;
    rr(ctx, x - 11, y - 18, 22, 34, 5); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y - 24, 7, Math.PI, 0); ctx.stroke();
    try {
      if (window.Art && window.Art.drawFlame) { window.Art.drawFlame(ctx, x, y + 8, 1, t); return; }
    } catch (e) {}
    ctx.fillStyle = '#ffca6a';
    ctx.beginPath(); ctx.ellipse(x, y, 5, 10 + Math.sin(t * 7) * 1.6, 0, 0, 7); ctx.fill();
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
  function drawNPC(ctx, kind, x, y, t, lantern) {
    var drew = false;
    try {
      if (window.Art) {
        if (kind === 'tomas' && window.Art.drawGrandpa) { window.Art.drawGrandpa(ctx, x, y, -1, t); drew = true; }
        if (kind === 'marta' && window.Art.drawMarta) { window.Art.drawMarta(ctx, x, y, -1, t); drew = true; }
      }
    } catch (e) { drew = false; }
    if (!drew) {
      if (kind === 'tomas') drawGrandpaFallback(ctx, x, y, t, lantern);
      else drawMartaFallback(ctx, x, y, t);
    } else if (lantern) drawLantern(ctx, x + 46, y - 58, t);
  }
  function drawShadowFigure(ctx, x, y, t, alpha) {
    var drew = false;
    try {
      if (window.Art && window.Art.drawShadow) { window.Art.drawShadow(ctx, 'chamador', x, y, t, 1); drew = true; }
    } catch (e) {}
    if (drew) return;
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.fillStyle = '#0c0f1e';
    ctx.beginPath();
    ctx.moveTo(x - 26, y);
    ctx.quadraticCurveTo(x - 30, y - 150, x, y - 196 + Math.sin(t * 1.3) * 4);
    ctx.quadraticCurveTo(x + 30, y - 150, x + 26, y);
    ctx.quadraticCurveTo(x, y - 16, x - 26, y);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,220,255,0.9)';
    ctx.beginPath(); ctx.arc(x - 8, y - 168, 3, 0, 7); ctx.arc(x + 8, y - 168, 3, 0, 7); ctx.fill();
    ctx.restore();
  }
  function drawWell(ctx, x, y, bucketUp, t) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#8a8578'; rr(ctx, -58, -64, 116, 64, 8); ctx.fill();
    ctx.fillStyle = '#6e6a5e';
    for (var i = 0; i < 4; i++) rr(ctx, -52 + i * 28, -56 + (i % 2) * 22, 24, 16, 4), ctx.fill();
    ctx.fillStyle = '#141a26';
    ctx.beginPath(); ctx.ellipse(0, -64, 46, 12, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#5e4630';
    rr(ctx, -66, -168, 10, 108, 4); ctx.fill(); rr(ctx, 56, -168, 10, 108, 4); ctx.fill();
    ctx.save(); ctx.rotate(0); rr(ctx, -72, -182, 144, 14, 6); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#7a4a3a';
    ctx.beginPath(); ctx.moveTo(-82, -178); ctx.lineTo(0, -216); ctx.lineTo(82, -178); ctx.closePath(); ctx.fill();
    /* corda e balde: sobe conforme as puxadas */
    var by = -70 - bucketUp * 78;
    ctx.strokeStyle = '#c9b48a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -176); ctx.lineTo(0, by - 16); ctx.stroke();
    ctx.fillStyle = '#8a6238';
    ctx.beginPath();
    ctx.moveTo(-17, by - 16); ctx.lineTo(17, by - 16); ctx.lineTo(13, by + 14); ctx.lineTo(-13, by + 14);
    ctx.closePath(); ctx.fill();
    if (bucketUp > 0.85) {
      ctx.fillStyle = 'rgba(140,200,240,0.9)';
      ctx.beginPath(); ctx.ellipse(0, by - 15, 15, 4, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  function marker(ctx, x, y, label, t) {
    var bob = Math.sin(t * 4) * 4;
    ctx.save();
    ctx.fillStyle = 'rgba(20,16,10,0.82)';
    ctx.beginPath(); ctx.arc(x, y + bob, 15, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y + bob, 15, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffe9b0';
    ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('E', x, y + bob + 1);
    if (label) {
      ctx.font = '15px Georgia, serif';
      var w = ctx.measureText(label).width + 22;
      ctx.fillStyle = 'rgba(20,16,10,0.78)';
      rr(ctx, x - w / 2, y + bob - 46, w, 24, 12); ctx.fill();
      ctx.fillStyle = '#f2e6cc';
      ctx.fillText(label, x, y + bob - 33);
    }
    ctx.restore();
  }

  /* ---------- fábrica de cenas de exploração lateral ---------- */
  function exploreScene(cfg) {
    var scene = {
      groundY: GROUND,
      busy: false, pendingSay: null, cooldownUntil: 0, t: 0,
      mode: null, freezeX: null,
      enter: function (G) {
        scene.t = 0; scene.busy = false; scene.pendingSay = null; scene.mode = null;
        scene._prevIn = { action: true, left: false, right: false };
        try { G.state.chapter = 1; } catch (e) {}
        if (G.player) {
          var spawn = F(G, 'c1_spawn');
          G.player.x = (typeof spawn === 'number') ? spawn : cfg.spawn;
          G.player.y = GROUND; G.player.vx = 0; G.player.vy = 0;
          setF(G, 'c1_spawn', null);
        }
        refreshObjective(G);
        if (cfg.onEnter) cfg.onEnter(G, scene);
      },
      exit: function () {
        if (activeKey === scene._key) activeKey = null;
        if (activeClick === scene._click) activeClick = null;
      },
      update: function (G, dt) {
        scene.t += dt;
        pumpSay(G, scene, dt);
        var ed = edges(G, scene);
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
        if (near && ed.action) { sfx('dialogo'); near.run(G, scene); }
      },
      draw: function (G, ctx, w, h) {
        cfg.draw(G, scene, ctx);
        if (!scene.busy && !scene.mode && G.player) {
          var near = nearestPoint(G, scene);
          if (near) marker(ctx, near.x, GROUND - 128, near.label, scene.t);
        }
        if (cfg.drawOverlay) cfg.drawOverlay(G, scene, ctx);
      },
      points: cfg.points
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
    sfx('porta');
    setF(G, 'c1_spawn', spawnX);
    gotoScene(G, sceneId);
  }
  function clueToast(G, name) {
    toast(G, 'Pista do Limiar: ' + name + ' (' + clues(G) + '/4)');
    sfx('item');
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
  var cutscene = {
    noPlayer: true,
    enter: function (G) {
      this.t = 0; this.panel = 0; this.panelT = 0; this.done = false;
      this._prevIn = { action: true, left: false, right: false };
      try { G.state.chapter = 1; } catch (e) {}
      objective(G, 'A Noite Estilhaçada');
      music('noite');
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
      sfx('dialogo');
      if (this.panel >= PANELS.length - 1) this.finish(G);
      else { this.panel++; this.panelT = 0; }
    },
    finish: function (G) {
      if (this.done) return;
      this.done = true;
      setF(G, 'c1_cutscene_done', true);
      checkpoint(G, 'cap1-quarto-limiar');
      var go = function () { setF(G, 'c1_spawn', 200); gotoScene(G, 'cap1-quarto-limiar'); };
      try { if (G.fade) { G.fade(go); return; } } catch (e) {}
      go();
    },
    update: function (G, dt) {
      this.t += dt; this.panelT += dt;
      var ed = edges(G, this);
      if (ed.action) this.advance(G);
      if (this.panelT >= 7) this.advance(G);
    },
    draw: function (G, ctx) {
      ctx.fillStyle = '#070a16'; ctx.fillRect(0, 0, W, H);
      var im = img('../cutscene/art/scene-' + (this.panel + 1) + '.webp');
      var zoom = 1.04 + Math.min(this.panelT / 7, 1) * 0.05; /* aproximação lenta */
      ctx.save();
      ctx.globalAlpha = clamp(this.panelT / 0.7, 0, 1);
      if (!drawCover(ctx, im, zoom)) {
        try { if (window.Art && window.Art.drawPanel) window.Art.drawPanel(ctx, im, this.t); } catch (e) {}
      }
      ctx.restore();
      /* barras de cinema */
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, 44); ctx.fillRect(0, H - 44, W, 44);
      if (this.panel === 0 && this.panelT < 3.4) {
        ctx.save();
        ctx.globalAlpha = clamp(Math.min(this.panelT / 0.8, (3.4 - this.panelT) / 0.8), 0, 1);
        ctx.fillStyle = '#f2e6cc'; ctx.textAlign = 'center';
        ctx.font = '44px Georgia, serif';
        ctx.fillText('A Noite Estilhaçada', W / 2, 110);
        ctx.font = 'italic 18px Georgia, serif'; ctx.fillStyle = '#cbb98f';
        ctx.fillText('— abertura —', W / 2, 142);
        ctx.restore();
      }
      /* texto narrado */
      ctx.fillStyle = 'rgba(8,8,16,0.78)';
      rr(ctx, 70, H - 168, W - 140, 108, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(220,190,130,0.45)'; ctx.lineWidth = 1.5;
      rr(ctx, 70, H - 168, W - 140, 108, 14); ctx.stroke();
      ctx.fillStyle = '#f4ead2'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.font = '19px Georgia, serif';
      wrapText(ctx, PANELS[this.panel], 96, H - 132, W - 192, 26);
      /* progresso + ajuda + Pular */
      for (var i = 0; i < PANELS.length; i++) {
        ctx.fillStyle = i === this.panel ? '#ffd98a' : 'rgba(240,230,210,0.35)';
        ctx.beginPath(); ctx.arc(W / 2 - 50 + i * 20, H - 24, 4, 0, 7); ctx.fill();
      }
      ctx.fillStyle = 'rgba(240,230,210,0.65)';
      ctx.font = '14px Georgia, serif'; ctx.textAlign = 'left';
      ctx.fillText('E / clique: continuar', 24, H - 18);
      ctx.fillStyle = 'rgba(8,8,16,0.7)';
      rr(ctx, W - 138, 10, 118, 36, 18); ctx.fill();
      ctx.strokeStyle = 'rgba(220,190,130,0.6)'; rr(ctx, W - 138, 10, 118, 36, 18); ctx.stroke();
      ctx.fillStyle = '#ffe9b0'; ctx.textAlign = 'center';
      ctx.font = 'bold 16px Georgia, serif';
      ctx.fillText('Pular ▸  (P)', W - 79, 34);
    }
  };

  /* ================================================================
     CAPÍTULO I — O Limiar (quarto / sala / corredor congelados)
     ================================================================ */
  function chapterCard(ctx, title, sub, t, hint) {
    ctx.fillStyle = 'rgba(6,8,18,0.88)'; ctx.fillRect(0, 0, W, H);
    drawSpark(ctx, W / 2, 190, t, false);
    ctx.fillStyle = '#f2e6cc'; ctx.textAlign = 'center';
    ctx.font = 'italic 20px Georgia, serif'; ctx.fillStyle = '#cbb98f';
    ctx.fillText(sub, W / 2, 262);
    ctx.font = '46px Georgia, serif'; ctx.fillStyle = '#f6ecd4';
    ctx.fillText(title, W / 2, 316);
    ctx.strokeStyle = 'rgba(220,190,130,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(W / 2 - 150, 344); ctx.lineTo(W / 2 + 150, 344); ctx.stroke();
    if (hint && Math.sin(t * 3) > -0.4) {
      ctx.font = '16px Georgia, serif'; ctx.fillStyle = 'rgba(240,230,210,0.8)';
      ctx.fillText(hint, W / 2, 420);
    }
  }
  /* Cartela temporária dentro de uma cena de exploração. */
  function showCard(G, scene, card, onDone, autoSecs) {
    scene.mode = 'card'; scene.card = card; scene.cardT = 0;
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
    onEnter: function (G, scene) {
      music('casa');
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
    onUpdate: function (G, scene, dt, ed) { pumpCard(G, scene, dt, ed); },
    draw: function (G, scene, ctx) {
      drawBg(ctx, 'quarto', '../game/prologue/art/quarto.webp', scene.t);
      drawTrovao(ctx, 330, GROUND - 4);
      drawPiu(ctx, 716, 238, true, scene.t);
      limiarTint(ctx, scene.t);
      drawSpark(ctx, 716, 210, scene.t, true);
    },
    drawOverlay: function (G, scene, ctx) {
      if (scene.mode === 'card' && scene.card)
        chapterCard(ctx, scene.card.title, scene.card.sub, scene.t, 'E / clique para começar');
    },
    points: function (G, scene) {
      return [
        { x: 716, label: 'Janela — o Piu', run: function (G, sc) {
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
    onEnter: function (G, scene) {
      music('casa');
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
      drawBg(ctx, 'sala', '../game/prologue/art/sala.webp', scene.t);
      drawBread(ctx, 566, 356, true);
      limiarTint(ctx, scene.t);
      drawSpark(ctx, 300, 300, scene.t, true); /* a fagulha que não cai */
    },
    points: function () {
      return [
        { x: 300, label: 'Lareira — a fagulha', run: function (G, sc) {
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
    onEnter: function (G, scene) {
      music('casa');
      scene.notch = 3; /* marca fria a 3 giros do topo */
      scene.shake = 0; scene.lastRotate = 0;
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
      if (scene.mode === 'puzzle') {
        if (ed.left) rotateDisco(G, scene, -1);
        if (ed.right) rotateDisco(G, scene, 1);
        if (ed.action && !scene.busy) confirmDisco(G, scene);
        return;
      }
      /* depois do disco: andar até a luz no fim do corredor desperta */
      if (!scene.busy && !scene.mode && has(G, 'c1_disco_ok') && !has(G, 'c1_despertou') &&
          G.player && G.player.x > 770) {
        secondAwakening(G, scene);
      }
    },
    draw: function (G, scene, ctx) {
      drawBg(ctx, 'corredor', '../game/prologue/art/corredor.webp', scene.t);
      var aligned = has(G, 'c1_disco_ok') || scene.notch % 7 === 0;
      drawDisco(ctx, 470, 250, 74, (scene.notch || 0) * STEP, aligned, scene.t, 0);
      limiarTint(ctx, scene.t);
      if (has(G, 'c1_disco_ok') && !has(G, 'c1_despertou')) {
        var g = ctx.createRadialGradient(880, 330, 10, 880, 330, 240);
        g.addColorStop(0, 'rgba(255,240,200,0.85)');
        g.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.fillStyle = g; ctx.fillRect(620, 60, 340, 480);
        drawSpark(ctx, 872, 320, scene.t, false);
      }
    },
    drawOverlay: function (G, scene, ctx) {
      if (scene.mode === 'card' && scene.card)
        chapterCard(ctx, scene.card.title, scene.card.sub, scene.t, 'E / clique para acordar');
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

  function openPuzzle(G, scene) {
    if (typeof scene.notch !== 'number') scene.notch = 3;
    scene.mode = 'puzzle';
    scene.freezeX = G.player ? G.player.x : 470;
    objective(G, 'Gire com ◀ ▶ até a marca fria chegar ao topo. E encaixa.');
    sfx('porta');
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
    scene.mode = null; scene.freezeX = null;
    activeKey = null; activeClick = null;
    scene.cooldownUntil = now() + 300;
    refreshObjective(G);
  }
  function rotateDisco(G, scene, dir) {
    if (scene.mode !== 'puzzle' || scene.busy) return;
    if (now() - (scene.lastRotate || 0) < 170) return; /* evita giro duplo tecla+input */
    scene.lastRotate = now();
    scene.notch = ((scene.notch + dir) % 7 + 7) % 7;
    if (scene.notch === 0) { sfx('chama'); toast(G, 'A marca fria chegou ao topo… ela está esquentando!'); }
    else sfx('dialogo');
  }
  function confirmDisco(G, scene) {
    if (scene.mode !== 'puzzle' || scene.busy) return;
    if (scene.notch % 7 === 0) {
      setF(G, 'c1_disco_ok', true);
      sfx('chama');
      closePuzzle(G, scene);
      checkpoint(G, 'cap1-corredor');
      say(G, scene, [
        'CLAC. O disco encaixou com um som de pedra contente. A marca fria bebeu o calor das outras seis — e acendeu, dourada, como se nunca tivesse esfriado.',
        L('Elian', 'Consegui! As sete juntinhas de novo. E olha… a porta azul tá brilhando por baixo!'),
        'Do outro lado da porta vinha cheiro de café e um assobio desafinado que Elian conhecia de cor. Era manhã. Era o vô.'
      ], function () { refreshObjective(G); });
    } else {
      scene.shake = 1;
      sfx('porta');
      var falta = (7 - scene.notch) % 7;
      var dica = falta <= 3
        ? 'A marca fria puxa para a direita: faltam ' + falta + (falta === 1 ? ' giro' : ' giros') + ' para o topo.'
        : 'A marca fria puxa para a esquerda: faltam ' + (7 - falta) + (7 - falta === 1 ? ' giro' : ' giros') + ' para o topo.';
      toast(G, 'Ainda não encaixa. ' + dica);
    }
  }
  function drawPuzzle(G, scene, ctx) {
    ctx.fillStyle = 'rgba(8,10,24,0.82)'; ctx.fillRect(0, 0, W, H);
    var aligned = scene.notch % 7 === 0;
    var shakeX = scene.shake > 0 ? Math.sin(scene.t * 60) * 6 * scene.shake : 0;
    drawDisco(ctx, W / 2, 252, 138, scene.notch * STEP, aligned, scene.t, shakeX);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2e6cc'; ctx.font = '26px Georgia, serif';
    ctx.fillText('O disco das sete marcas', W / 2, 62);
    ctx.font = 'italic 17px Georgia, serif'; ctx.fillStyle = '#cbb98f';
    ctx.fillText(aligned
      ? 'A marca fria está no topo, esquentando… aperte E para encaixar!'
      : 'Leve a marca fria (azulada) até o entalhe no topo.', W / 2, 92);
    ctx.font = 'bold 30px Georgia, serif'; ctx.fillStyle = '#ffe9b0';
    ctx.fillText('◀', W / 2 - 215, 262);
    ctx.fillText('▶', W / 2 + 215, 262);
    ctx.font = '16px Georgia, serif'; ctx.fillStyle = 'rgba(240,230,210,0.85)';
    ctx.fillText('◀ ▶ / A D: girar      E: encaixar      Esc: sair', W / 2, 486);
  }

  function secondAwakening(G, scene) {
    if (scene.mode || scene.busy || has(G, 'c1_despertou')) return;
    setF(G, 'c1_despertou', true);
    sfx('chama');
    var show = function () {
      showCard(G, scene, { title: 'Elian acordou de novo', sub: '…e desta vez, a casa respirava' }, function () {
        checkpoint(G, 'cap1-sala');
        setF(G, 'c1_spawn', 160);
        gotoScene(G, 'cap1-sala');
      }, 0);
    };
    try { if (G.fade) { scene.busy = true; G.fade(function () { scene.busy = false; show(); }); return; } } catch (e) {}
    show();
  }

  /* ================================================================
     Brumavale de verdade — sala (Tomás) e largo (poço, Dona Marta)
     ================================================================ */
  var sala = exploreScene({
    spawn: 160,
    onEnter: function (G, scene) {
      music(has(G, 'c1_voz') ? 'noite' : 'casa');
      if (!has(G, 'c1_sala_real_intro')) {
        setF(G, 'c1_sala_real_intro', true);
        say(G, scene, [
          'Elian acordou na própria cama, com o cobertor torto e o coração disparado. Da cozinha vinha o assobio desafinado do vô Tomás e um cheiro bom de café com leite.',
          L('Elian', 'Foi um sonho. Foi só um sonho esquisito… né, Piu?'),
          'Na janela, o Piu cantava a plenos pulmões, como se nada no mundo pudesse parar. Elian desceu correndo.'
        ], function () { refreshObjective(G); });
      }
    },
    onUpdate: function (G, scene, dt, ed) { pumpCard(G, scene, dt, ed); },
    draw: function (G, scene, ctx) {
      drawBg(ctx, 'sala', '../game/prologue/art/sala.webp', scene.t);
      drawBread(ctx, 566, 356, false); /* fatia separada para a janela */
      warmTint(ctx);
      drawPiu(ctx, 716, 238 + Math.sin(scene.t * 2.4) * 3, false, scene.t);
      drawNPC(ctx, 'tomas', 640, GROUND, scene.t, has(G, 'c1_guardiao'));
      if (has(G, 'c1_broa') && !has(G, 'c1_broa_entregue')) drawBread(ctx, 566, 330, true);
    },
    drawOverlay: function (G, scene, ctx) {
      if (scene.mode === 'card' && scene.card)
        chapterCard(ctx, scene.card.title, scene.card.sub, scene.t, 'E / clique para continuar');
    },
    points: function () {
      return [
        { x: 640, label: 'Vô Tomás', radius: 110, run: talkTomas },
        { x: 566, label: 'Mesa do café', run: function (G, sc) {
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
    if (!has(G, 'c1_cafe')) {
      setF(G, 'c1_cafe', true);
      say(G, sc, [
        L('Vô Tomás', 'Bom dia, passarinho. Dormiu bem? Você tá com uma cara de quem correu a noite inteira.'),
        L('Elian', 'Vô… eu sonhei com a nossa casa, mas parada. O Piu de asa aberta, uma fagulha que não caía, o pão inteiro na mesa, sem a fatia da janela.'),
        L('Vô Tomás', 'Hm. Sonho de barriga vazia, isso aí. Senta, come. A fatia da sua vó Lúcia já tá na janela — ela sempre gostou de ver a rua acordando.'),
        L('Elian', 'O senhor acha que ela ainda olha?'),
        L('Vô Tomás', 'Acho que quem a gente ama nunca sai de verdade da casa, Elian. Só muda de cômodo. Agora escuta: a Dona Marta tá no largo, pelejando com a corda do poço. Aquele balde cheio pesa mais que ela.'),
        L('Elian', 'Eu ajudo! Sou forte, ó!'),
        L('Vô Tomás', 'É o que eu espero do meu passarinho. Vai lá — e volta pra me contar como foi.')
      ], function () { sfx('item'); refreshObjective(G); });
      return;
    }
    if (has(G, 'c1_broa') && !has(G, 'c1_broa_entregue')) {
      setF(G, 'c1_broa_entregue', true);
      setF(G, 'c1_aviso', true);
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
        toast(G, 'O vô Tomás está preocupado com alguma coisa…');
      });
      return;
    }
    if (has(G, 'c1_voz') && !has(G, 'c1_guardiao')) { revelation(G, sc); return; }
    if (has(G, 'c1_guardiao')) {
      say(G, sc, [L('Vô Tomás', 'Guarda a lanterna perto do peito, passarinho. Ao entardecer a gente sobe. Juntos.')]);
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
      L('Elian', 'Eu também? Mas eu tenho nove anos, vô.'),
      L('Vô Tomás', 'E já não respondeu quando a Sombra chamou. Tem guardião de barba branca que não passaria nesse teste, Elian. A vigília não escolhe pela idade. Escolhe pelo coração que fica.'),
      L('Elian', 'Então tá. Eu vou. Mas o senhor vai do meu lado o caminho inteiro, tá?'),
      L('Vô Tomás', 'O caminho inteiro, passarinho. Prometo.')
    ], function () {
      sfx('chama');
      toast(G, 'Você recebeu a Lanterna da Vigília!');
      refreshObjective(G);
      checkpoint(G, 'cap1-sala');
      showCard(G, sc, { title: 'Fim do Capítulo I', sub: 'A Casa do Limiar · a vigília continua na serra' }, function () {
        setF(G, 'c1_fim', true);
        if (!gotoScene(G, 'cap2-inicio')) {
          toast(G, 'O Capítulo II ainda está sendo preparado…');
          showCard(G, sc, { title: 'Fim do Capítulo I', sub: 'A Casa do Limiar · continua' }, function () {
            gotoScene(G, 'cap2-inicio');
          }, 0);
        }
      }, 0);
    });
  }

  /* ---------- largo ---------- */
  var largo = exploreScene({
    spawn: 110,
    onEnter: function (G, scene) {
      music(has(G, 'c1_voz') ? 'vila' : 'vila');
      scene.bucketAnim = (F(G, 'c1_balde') || 0) / 3;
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
      /* gancho: voltar ao largo depois da entrega dispara a voz */
      if (!scene.busy && !scene.mode && has(G, 'c1_broa_entregue') && !has(G, 'c1_voz') &&
          G.player && G.player.x > 330) {
        hookVoice(G, scene);
      }
    },
    draw: function (G, scene, ctx) {
      drawBg(ctx, 'largo', '../game/prologue/art/largo.webp', scene.t);
      warmTint(ctx);
      /* chama distante da serra (treme depois do gancho) */
      var tremble = has(G, 'c1_voz') ? Math.sin(scene.t * 22) * 2.2 : Math.sin(scene.t * 3) * 0.8;
      drawSpark(ctx, 742 + tremble, 128, scene.t, false);
      if (scene.hookPhase) {
        ctx.fillStyle = 'rgba(20,26,54,' + (0.42 * scene.hookPhase) + ')';
        ctx.fillRect(0, 0, W, H);
        drawShadowFigure(ctx, 566, GROUND, scene.t, 0.92 * scene.hookPhase);
      }
      drawWell(ctx, 470, GROUND, scene.bucketAnim || 0, scene.t);
      drawNPC(ctx, 'marta', 640, GROUND, scene.t, false);
      drawPiu(ctx, 250, 300 + Math.sin(scene.t * 2.2) * 6, !!scene.hookPhase, scene.t);
    },
    drawOverlay: function (G, scene, ctx) {
      if (scene.mode === 'card' && scene.card)
        chapterCard(ctx, scene.card.title, scene.card.sub, scene.t, 'E / clique para continuar');
    },
    points: function () {
      return [
        { x: 470, label: 'Poço', radius: 105, run: pullBucket },
        { x: 640, label: 'Dona Marta', radius: 105, run: talkMarta },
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
    if (!has(G, 'c1_marta_pediu')) {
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
      ], function () { sfx('item'); refreshObjective(G); });
      return;
    }
    if (!has(G, 'c1_broa')) {
      var give = function () {
        setF(G, 'c1_broa', true);
        say(G, sc, [
          L('Dona Marta', 'Aqui está: broa quentinha, do jeitinho que sua vó Lúcia gostava. Leva pro Tomás e diz que a primeira fatia é pra janela, como sempre.'),
          L('Elian', 'Pra janela… Dona Marta, por que a primeira fatia é sempre pra janela?'),
          L('Dona Marta', 'Ah, passarinho. Isso quem te conta é o seu avô, quando ele achar que chegou a hora. Vai, antes que esfrie!')
        ], function () { sfx('item'); toast(G, 'Você pegou a broa da Dona Marta!'); refreshObjective(G); });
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
    sfx('porta');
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
    sc.hookPhase = 0;
    music('noite');
    var phase = 0;
    var step = function () {
      phase++;
      sc.hookPhase = phase === 1 ? 0.55 : (phase >= 3 ? 0 : 1);
      if (phase === 1) {
        say(G, sc, [
          'E então, sem aviso, o largo silenciou. As galinhas pararam no meio do passo. O Piu calou. Até o vento, que brincava com as roupas no varal, prendeu a respiração.',
          L('Elian', '…Dona Marta? Por que tá todo mundo parado?'),
          'Lá longe, no alto da serra, a chaminha da vigília tremeu — e quase, quase apagou.'
        ], step);
      } else if (phase === 2) {
        sfx('dano');
        say(G, sc, [
          'Atrás do poço, onde o sol não devia deixar sombra nenhuma, uma sombra comprida esperava. Alta demais. Quieta demais.',
          L('Voz do vô Tomás?', 'Passarinho… vem cá. Vem cá, passarinho.'),
          L('Elian', '(É a voz do vô. É igualzinha. Mas o vô tá em casa… e quem conhece a casa bate na porta.)'),
          L('Voz do vô Tomás?', 'Passarinho… por que você não responde?')
        ], step);
      } else if (phase === 3) {
        setF(G, 'c1_voz', true);
        say(G, sc, [
          'Elian apertou os lábios com toda a força dos seus nove anos e não respondeu. Nem um som. Nem um "oi".',
          'A sombra esperou mais um instante — e recuou para trás do poço, como tinta voltando para o tinteiro. O largo respirou de novo: galinhas, varal, passarinhos, tudo junto.',
          L('Elian', 'Ela sabia meu apelido. Ela sabia a voz do vô. Preciso contar pra ele. Agora!')
        ], function () {
          sc.mode = null; sc.freezeX = null; sc.hookPhase = 0;
          sc.cooldownUntil = now() + 300;
          music('vila');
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
