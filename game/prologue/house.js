(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const canvas = document.querySelector('canvas'),
    ctx = canvas.getContext('2d', { alpha: false });
  const WIDTH = 1152,
    HEIGHT = 252,
    FLOOR = 238,
    HALF_BODY = 11,
    BED_X = 150;
  const key = 'eldoria_prologue_v1';
  const blank = () => ({ stage: 0, room: 0, x: BED_X, woke: false, clues: [], ended: false });
  function restore() {
    try {
      if (new URLSearchParams(location.search).has('novo')) return blank();
      const v = JSON.parse(localStorage.getItem(key));
      if (
        v &&
        Number.isInteger(v.stage) &&
        v.stage >= 0 &&
        v.stage <= 4 &&
        Number.isInteger(v.room) &&
        v.room >= 0 &&
        v.room < 3 &&
        Number.isFinite(v.x)
      ) {
        return {
          ...blank(),
          stage: v.stage,
          room: v.room,
          x: Math.max(HALF_BODY, Math.min(WIDTH - HALF_BODY, v.x)),
          woke: v.woke === true,
          clues: ['fire', 'table'].filter((id) => Array.isArray(v.clues) && v.clues.includes(id)),
          ended: v.ended === true,
        };
      }
    } catch {}
    return blank();
  }
  const state = restore();
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {}
  }
  save();
  if (location.search)
    try {
      history.replaceState(null, '', location.pathname);
    } catch {}
  let volume = 0.8;
  try {
    volume = Math.min(1, Math.max(0, Number(localStorage.getItem('eldoria_sfx') ?? 80) / 100));
  } catch {}
  const audio = houseAudio(volume),
    speech = createDialogue($('speech'));
  const held = new Map(),
    paints = [],
    L = houseStory.lines;
  let y = FLOOR,
    vy = 0,
    facing = 1,
    cycle = 0,
    camera = 0,
    view = 480,
    time = 0,
    previous = 0,
    frame = 0;
  let fade = 0,
    target = null,
    ready = false,
    moving = false,
    disposed = false;
  let silentUntil = 0,
    wakeTime = 1,
    crossing = 0,
    child;
  const realObjects = [
    ...houseStory.objects.filter((o) => o[0] !== 'table'),
    ['grandma', 1, 0.61, 'Avó'],
  ];
  const real = () => state.stage === 4;
  function refresh() {
    $('room').textContent =
      real() && state.room === 2 ? 'Corredor da casa' : houseStory.rooms[state.room];
    const hints = [
      'Caminhe até a janela',
      'Examine a mesa e a lareira',
      'Procure na mesa do corredor',
      'Vá até a porta azul',
      'Procure na sala',
    ];
    const hint =
      state.stage === 1 && state.clues.length === 2 ? 'Experimente a porta azul' : hints[state.stage];
    $('quest').textContent = houseStory.objectives[state.stage] + ' · ' + hint;
    $('controls').hidden = speech.active || state.ended;
    $('ending').hidden = !state.ended;
  }
  function say(lines, done) {
    held.clear();
    moving = false;
    speech.show(lines, () => {
      done?.();
      save();
      refresh();
    });
    refresh();
  }
  function place(room, x) {
    state.room = room;
    state.x = x;
    y = FLOOR;
    vy = 0;
    camera = cameraGoal();
    fade = 0.36;
    save();
    refresh();
  }
  function advance(stage) {
    state.stage = stage;
    save();
    refresh();
  }
  function awakened() {
    advance(4);
    place(0, BED_X);
    fade = 0.42;
    wakeTime = 0;
    say(L.again, () => {
      wakeTime = 1;
    });
  }
  function examine() {
    if (!ready || state.ended || crossing > 0) return;
    if (speech.active) {
      speech.next();
      refresh();
      return;
    }
    if (!target) return;
    const id = target[0];
    if (id === 'grandma') {
      say(L.grandma, () => {
        state.ended = true;
        save();
      });
      return;
    }
    if (id === 'window' && !real()) {
      silentUntil = time + 4;
      say(L.window, () => {
        if (state.stage === 0) advance(1);
      });
      return;
    }
    if (id === 'door' && !real()) {
      if (state.stage === 0) {
        say(L.doorEarly);
        return;
      }
      if (state.stage === 1 && state.clues.length < 2) {
        say(L.doorQuiet);
        return;
      }
      say(L.door, () => {
        if (state.stage === 1) advance(2);
        place(2, 100);
        say(L.doorBack);
      });
      return;
    }
    if (id === 'marks' && !real()) {
      if (state.stage < 2) {
        say(L.marksEarly);
        return;
      }
      say(L.marks, () => {
        if (state.stage === 2) {
          advance(3);
          audio.call();
        }
      });
      return;
    }
    if (state.stage === 1 && ['fire', 'table'].includes(id)) {
      say(L[id], () => {
        if (!state.clues.includes(id)) state.clues.push(id);
      });
      return;
    }
    const realLines = {
      window: L.realWindow,
      bed: L.realBed,
      fire: L.realFire,
      door: L.realDoor,
      marks: L.realMarks,
    };
    say((real() && realLines[id]) || L[id]);
  }
  function closest() {
    let best = null,
      range = 66;
    const objects = real() ? realObjects : houseStory.objects;
    for (const o of objects) {
      if (o[1] !== state.room) continue;
      const dx = Math.abs(state.x - o[2] * WIDTH);
      if (dx < range) {
        range = dx;
        best = o;
      }
    }
    return best;
  }
  function update(dt) {
    time += dt;
    fade = Math.max(0, fade - dt);
    wakeTime = Math.min(1, wakeTime + dt * 0.85);
    let left = false,
      right = false;
    for (const dir of held.values()) {
      if (dir < 0) left = true;
      else right = true;
    }
    const dir = Number(right) - Number(left);
    if (crossing > 0) {
      crossing = Math.max(0, crossing - dt);
      if (!crossing) awakened();
      return;
    }
    moving = !!dir && !speech.active && !state.ended;
    if (!speech.active && !state.ended) {
      if (dir) {
        facing = dir;
        state.x += dir * dt * 133;
        cycle += dt * 8;
      }
      vy += dt * 720;
      y = Math.min(FLOOR, y + vy * dt);
      if (y === FLOOR) vy = 0;
      if (state.x < HALF_BODY && state.room > 0) place(state.room - 1, WIDTH - HALF_BODY - 4);
      else if (state.x > WIDTH - HALF_BODY && state.room < 2) place(state.room + 1, HALF_BODY + 4);
      state.x = Math.min(WIDTH - HALF_BODY, Math.max(HALF_BODY, state.x));
      if (state.stage === 3 && state.room === 2 && state.x > WIDTH * 0.77) {
        audio.call();
        say(L.light, () => {
          crossing = 0.8;
          held.clear();
        });
      }
    }
    camera += (cameraGoal() - camera) * (1 - Math.exp(-dt * 7));
    target = closest();
    const label = target ? target[3] : 'Examinar';
    if ($('use').textContent !== label) $('use').textContent = label;
    $('use').disabled = !target;
    if (time > silentUntil) audio.tick(time, real(), state.room, state.stage === 0 && !speech.active);
  }
  function cameraGoal() {
    return Math.max(0, Math.min(WIDTH - view, state.x - view * 0.43));
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio || 1, 1280 / rect.width, 720 / rect.height);
    canvas.width = Math.max(1, Math.round(rect.width * scale));
    canvas.height = Math.max(1, Math.round(rect.height * scale));
    view = (HEIGHT * canvas.width) / canvas.height;
    camera = cameraGoal();
  }
  function draw() {
    const s = canvas.height / HEIGHT;
    ctx.setTransform(s, 0, 0, s, -camera * s, 0);
    ctx.drawImage(paints[state.room], 0, 0, WIDTH, HEIGHT);
    if (!real()) {
      ctx.fillStyle = state.room === 2 ? 'rgba(50,79,133,.32)' : 'rgba(63,87,125,.21)';
      ctx.fillRect(camera, 0, view, HEIGHT);
    }
    if (state.room === 0) {
      const t = real() ? time : 0;
      const x = WIDTH * 0.486 + Math.sin(t * 0.75) * 14,
        by = 94 + Math.cos(t * 1.5) * 2;
      ctx.strokeStyle = '#403638';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - 5, by - 2);
      ctx.quadraticCurveTo(x - 2, by - 3, x, by);
      ctx.quadraticCurveTo(x + 3, by - 4, x + 6, by - 2 + Math.sin(t * 6));
      ctx.stroke();
    }
    for (let i = 0; i < 18; i++) {
      const x = (i * 93 + time * (2 + (i % 3))) % WIDTH,
        py = 35 + ((i * 29) % 169) + Math.sin(time + i) * 4;
      ctx.fillStyle = real() ? '#fff3ce70' : '#cbdef275';
      ctx.fillRect(x, py, 1.2, 1.2);
    }
    if (state.room === 2 && state.stage === 3) {
      const x = WIDTH * 0.82,
        glow = ctx.createRadialGradient(x, 142, 1, x, 142, 82);
      glow.addColorStop(0, 'rgba(172,225,254,.75)');
      glow.addColorStop(1, 'rgba(99,172,245,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 82, 60, 164, 164);
    }
    if (real() && state.room === 1) {
      drawHouseActor(ctx, child, 'grandma', WIDTH * 0.64, FLOOR, 109, -1, Math.floor(time / 3));
      if (speech.active || state.ended) drawMarks(WIDTH * 0.58, 143);
    }
    if (state.room === 2 && !real()) drawMarks(WIDTH * 0.514, 134);
    const sleeping = !state.woke || (real() && wakeTime < 0.65);
    drawHouseActor(
      ctx,
      child,
      sleeping ? 'sleep' : y < FLOOR ? 'jump' : moving ? 'walk' : 'idle',
      sleeping ? BED_X - 18 : state.x,
      sleeping ? 174 : y,
      sleeping ? 30 : y < FLOOR ? 65 : 78,
      facing,
      y < FLOOR ? (vy + 235) / 470 : moving ? cycle : time,
    );
    if (target && !speech.active && !state.ended) {
      const x = target[2] * WIDTH;
      ctx.save();
      ctx.translate(x, 135 + Math.sin(time * 3) * 2);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#433722';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.strokeStyle = '#ffdc92';
      ctx.strokeRect(-4, -4, 8, 8);
      ctx.restore();
    }
    if (!state.woke && time < 1.1) {
      ctx.fillStyle = 'rgba(18,24,32,' + (1 - time / 1.1) + ')';
      ctx.fillRect(camera, 0, view, HEIGHT);
    }
    if (crossing > 0) {
      ctx.fillStyle = 'rgba(215,234,242,' + (1 - crossing / 0.8) + ')';
      ctx.fillRect(camera, 0, view, HEIGHT);
    }
    if (fade > 0) {
      ctx.fillStyle = 'rgba(223,222,197,' + fade / 0.42 + ')';
      ctx.fillRect(camera, 0, view, HEIGHT);
    }
  }
  function drawMarks(x, y) {
    ctx.fillStyle = '#55412b';
    ctx.beginPath();
    ctx.ellipse(x, y, 8, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f3cb76';
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      const a = (i * 2 * Math.PI) / 7;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 3, y + Math.sin(a) * 2);
      ctx.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 4);
      ctx.stroke();
    }
  }
  function loop(now) {
    if (disposed || document.hidden) return;
    update(Math.min(0.045, (now - previous) / 1000));
    draw();
    previous = now;
    if (!state.ended) frame = requestAnimationFrame(loop);
  }
  function jump() {
    if (ready && !speech.active && !state.ended && !crossing && y === FLOOR) vy = -235;
  }
  function clear() {
    held.clear();
    if (ready) save();
  }
  for (const [id, dir] of [
    ['left', -1],
    ['right', 1],
  ]) {
    const btn = $(id);
    btn.onpointerdown = (e) => {
      btn.setPointerCapture(e.pointerId);
      held.set(e.pointerId, dir);
    };
    btn.onlostpointercapture = (e) => held.delete(e.pointerId);
  }
  $('jump').onpointerdown = jump;
  $('use').onclick = examine;
  $('speech').onclick = examine;
  window.addEventListener('pointerdown', () => audio.unlock());
  const directions = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
  window.addEventListener('keydown', (e) => {
    if (!ready || state.ended || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(e.code in directions) && !['Space', 'ArrowUp', 'KeyW', 'KeyE', 'Enter'].includes(e.code))
      return;
    if (e.code === 'Enter' && e.target.closest('a,button')) return;
    e.preventDefault();
    if (e.repeat) return;
    audio.unlock();
    if (speech.active) {
      if (['Space', 'Enter', 'KeyE'].includes(e.code)) examine();
      return;
    }
    if (e.code in directions) held.set(e.code, directions[e.code]);
    else if (['KeyE', 'Enter'].includes(e.code)) examine();
    else jump();
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', clear);
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    clear();
    cancelAnimationFrame(frame);
    if (document.hidden) audio.quiet();
    else if (ready && !state.ended) {
      previous = performance.now();
      frame = requestAnimationFrame(loop);
    }
  });
  $('tech').onclick = (e) => {
    try {
      localStorage.setItem('eldoria_session_intent', 'continue');
    } catch {
      e.preventDefault();
    }
  };
  window.addEventListener('pagehide', () => {
    clear();
    disposed = true;
    cancelAnimationFrame(frame);
    audio.close();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload();
  });
  function load(src) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(Error(src));
      im.src = src;
    });
  }
  Promise.all(
    ['quarto', 'sala', 'corredor'].map((n) => load('art/' + n + '.webp')).concat(load(houseCast.src)),
  )
    .then((images) => {
      if (disposed) return;
      child = images.pop();
      paints.push(...images);
      ready = true;
      $('loading').hidden = true;
      resize();
      refresh();
      if (!state.woke) {
        const intro = window.matchMedia('(pointer:fine)').matches
          ? [...L.wake, ['Controles', houseStory.tutorial]]
          : L.wake;
        say(intro, () => {
          state.woke = true;
          fade = 0.36;
        });
      }
      previous = performance.now();
      frame = requestAnimationFrame(loop);
    })
    .catch((e) => {
      $('loading').textContent = 'Não foi possível abrir ' + e.message + '. ';
      const retry = document.createElement('a');
      retry.href = location.href;
      retry.textContent = 'Tentar novamente';
      $('loading').append(retry);
    });
})();
