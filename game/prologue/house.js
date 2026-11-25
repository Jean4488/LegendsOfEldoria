(() => {
  'use strict';
  if (new URLSearchParams(location.search).has('tecnica')) {
    try {
      localStorage.setItem('eldoria_session_intent', 'continue');
      location.replace('../game.html');
      return;
    } catch {}
  }
  const $ = (id) => document.getElementById(id);
  const canvas = document.querySelector('canvas'),
    ctx = canvas.getContext('2d', { alpha: false });
  const WIDTH = 1152,
    HEIGHT = 252,
    FLOOR = 238,
    HALF_BODY = 11,
    BED_X = 150;
  const key = 'eldoria_prologue_v1';
  const blank = () => ({
    stage: 0,
    room: 0,
    x: BED_X,
    woke: false,
    clues: [],
    seen: {},
    journal: false,
    hp: 100,
  });
  function restore() {
    try {
      if (new URLSearchParams(location.search).has('novo')) return blank();
      const v = JSON.parse(localStorage.getItem(key));
      if (
        v &&
        Number.isInteger(v.stage) &&
        v.stage >= 0 &&
        v.stage <= 5 &&
        Number.isInteger(v.room) &&
        v.room >= 0 &&
        v.room <= (v.stage === 5 ? 3 : 2) &&
        Number.isFinite(v.x)
      ) {
        return {
          ...blank(),
          stage: v.ended ? 5 : v.stage,
          room: v.room,
          x: Math.max(HALF_BODY, Math.min(WIDTH - HALF_BODY, v.x)),
          woke: v.woke === true,
          clues: ['fire', 'table'].filter((id) => Array.isArray(v.clues) && v.clues.includes(id)),
          seen: v.seen && typeof v.seen === 'object' ? v.seen : {},
          journal: v.journal === true,
          hp: v.hp,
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
  const life = createVitals(state.hp, (value) => {
    state.hp = value;
    $('hp').value = value;
    $('life-count').textContent = value + '/100';
    save();
  });
  $('hp').value = state.hp = life.current;
  $('life-count').textContent = life.current + '/100';
  $('journal').onclick = () => {
    state.journal = !state.journal;
    refresh();
    save();
  };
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
  let grounded = true;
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
    child,
    elder,
    residents,
    stride = 0,
    nextStep = 0,
    land = 0;
  const realObjects = [
    ...houseStory.objects.filter((o) => o[0] !== 'table'),
    ['grandpa', 1, 0.61, 'Avô'],
    ['home', 3, 0.06, 'Porta azul'],
    ['well', 3, 0.435, 'Poço'],
    ['villager', 3, 0.73, 'Moradora'],
  ];
  const real = () => state.stage >= 4;
  function refresh() {
    $('room').textContent =
      real() && state.room === 2 ? 'Corredor da casa' : houseStory.rooms[state.room];
    const hints = [
      'Algo parece diferente dentro de casa',
      'O café ficou pela metade',
      'Algo mudou desde a primeira passagem',
      'De onde vem esse clarão?',
      'Procure na sala',
      'Explore o largo do poço',
    ];
    const hint =
      state.stage === 1 && state.clues.length === 2 ? 'Experimente a porta azul' : hints[state.stage];
    $('quest').textContent = houseStory.objectives[state.stage] + ' · ' + hint;
    $('controls').hidden = speech.active || !$('disc').hidden;
    if (state.stage === 1 && state.clues.length)
      $('quest').textContent +=
        ' · ' + state.clues.map((id) => (id === 'fire' ? 'fagulha imóvel' : 'pão intacto')).join(', ');
    if (state.room === 3 && state.seen.water)
      $('quest').textContent =
        'O canto do poço · ' +
        (state.seen.helped ? 'A moradora encheu a bilha' : 'Há alguém esperando com uma bilha');
    $('quest').hidden = !state.journal;
    $('journal').setAttribute('aria-expanded', String(state.journal));
    if (state.stage === 5 && state.room !== 3)
      $('quest').textContent = 'Uma manhã em Brumavale · Saia pela porta azul';
  }
  let thoughtUntil = 0;
  function thought(line) {
    $('thought').textContent = line;
    $('thought').hidden = false;
    thoughtUntil = time + 2.4;
  }
  function say(lines, done) {
    $('thought').hidden = true;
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
    const changed = room !== state.room;
    state.room = room;
    state.x = x;
    y = FLOOR;
    vy = 0;
    camera = cameraGoal();
    fade = 0.36;
    if (changed) prepareArea();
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
  let notch = 1;
  function showNotch() {
    $('runes').style.transform = 'rotate(' + (notch * 360) / 7 + 'deg)';
    $('angle').textContent =
      notch === 0 ? 'A luz alcança o risco.' : 'Marca ' + (notch + 1) + ' de sete';
  }
  $('turn').onclick = () => {
    notch = (notch + 1) % 7;
    showNotch();
    audio.object('marks');
  };
  $('leave').onclick = () => {
    $('disc').hidden = true;
    refresh();
  };
  $('fit').onclick = () => {
    if (notch !== 0) {
      $('angle').textContent = 'O disco balança no encaixe.';
      return;
    }
    $('disc').hidden = true;
    advance(3);
    audio.call();
    say(['Encaixou.', ['', 'A luz corre pela madeira até a porta.']]);
  };
  function examine() {
    if (!ready || crossing > 0) return;
    if (speech.active) {
      speech.next();
      refresh();
      return;
    }
    if (!target) return;
    const id = target[0];
    if (Math.abs(actorX(target) - state.x) > 2) facing = actorX(target) > state.x ? 1 : -1;
    const memory = (real() ? 'real:' : 'limiar:') + id;
    audio.object(id);
    if (id === 'home') {
      place(2, WIDTH * 0.85);
      return;
    }
    if (id === 'door' && state.stage === 5) {
      place(3, WIDTH * 0.09);
      return;
    }
    if (id === 'grandpa') {
      life.heal(12);
      say(state.stage === 5 ? [['Avô', 'Vai, o largo já está acordado.']] : L.grandpa, () => advance(5));
      return;
    }
    if (id === 'well' && state.seen['real:well'] && !state.seen.water) {
      state.seen.water = true;
      audio.object('well');
      say([['', 'A manivela dá uma volta. O balde sobe cheio.']]);
      return;
    }
    if (id === 'villager' && state.seen.water && !state.seen.helped) {
      state.seen.helped = true;
      say([
        [
          'Moradora',
          'Segura aí… Pronto! Já tenho água para a massa. Levo uma broa ao teu avô mais tarde.',
        ],
      ]);
      return;
    }
    if (id === 'villager') {
      const known = state.seen[memory];
      state.seen[memory] = true;
      say(
        state.seen['real:well']
          ? L.afterWell
          : known
            ? [['Moradora', 'Escuta quando o balde sobe.']]
            : L.villager,
      );
      return;
    }
    const repeated = state.seen[memory];
    state.seen[memory] = true;
    if (
      repeated &&
      !(id === 'window' && state.stage === 0) &&
      !['marks', 'door'].includes(id) &&
      !(state.stage === 1 && ['table', 'fire'].includes(id) && !state.clues.includes(id))
    ) {
      const echo = {
        bed: 'A ponta do cobertor continua dobrada.',
        window: real() ? 'O beiral agora está vazio.' : 'As mesmas asas abertas.',
        toy: 'A rodinha ainda range.',
        fire: real() ? 'O pão já está tostando.' : 'A fagulha continua suspensa.',
        table: 'O pão continua inteiro.',
        portrait: 'O sorriso no canto dos olhos.',
        well: 'A água volta a ficar lisa.',
      };
      thought(echo[id] || 'Tudo no mesmo lugar.');
      save();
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
      if (state.stage === 2) {
        held.clear();
        notch = 1;
        $('disc').hidden = false;
        showNotch();
        refresh();
      } else say([['', 'Uma das marcas ainda guarda um pouco de luz.']]);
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
  function actorX(obj) {
    if (obj[0] === 'grandpa') return obj[2] * WIDTH + 14 * Math.sin(time * 0.7);
    if (obj[0] === 'villager') return obj[2] * WIDTH + 25 * Math.sin(time * 0.55 + 1);
    return obj[2] * WIDTH;
  }
  function closest() {
    let best = null,
      range = 66;
    const objects = real() ? realObjects : houseStory.objects;
    for (const o of objects) {
      if (o[1] !== state.room) continue;
      const dx = Math.abs(state.x - actorX(o));
      if (dx < range) {
        range = dx;
        best = o;
      }
    }
    return best;
  }
  function update(dt) {
    time += dt;
    if (time >= thoughtUntil && !$('thought').hidden) $('thought').hidden = true;
    fade = Math.max(0, fade - dt);
    wakeTime = Math.min(1, wakeTime + dt * 0.85);
    let left = false,
      right = false;
    for (const dir of held.values()) {
      if (dir < 0) left = true;
      else right = true;
    }
    const dir = Number(right) - Number(left);
    stride = dir && !speech.active ? stride + dt : 0;
    land = Math.max(0, land - dt);
    if (!$('disc').hidden) return;
    if (crossing > 0) {
      crossing = Math.max(0, crossing - dt);
      if (!crossing) awakened();
      return;
    }
    moving = !!dir && !speech.active;
    if (!speech.active) {
      const oldX = state.x,
        oldY = y;
      if (dir) {
        facing = dir;
        state.x += dir * dt * (stride > 0.85 ? 178 : 115);
        if (time >= nextStep && grounded) {
          audio.step(state.room === 3);
          nextStep = time + (stride > 0.85 ? 0.26 : 0.37);
        }
        cycle += dt * 8;
      }
      vy += dt * 720;
      // Colchão e assento do banco ocupam a faixa de passagem; a mesa fica atrás dela.
      const solid = state.room === 0 ? [64, 420, 205] : state.room === 1 ? [615, 658, 216] : null;
      let ground = FLOOR;
      if (solid) {
        const [left, right, top] = solid;
        if (state.x + HALF_BODY > left && state.x - HALF_BODY < right) {
          if (oldY <= top + 0.1 || (oldX > left && oldX < right)) ground = top;
          else state.x = oldX <= left ? left - HALF_BODY : right + HALF_BODY;
        }
      }
      y = Math.min(ground, y + vy * dt);
      grounded = y === ground;
      if (grounded) {
        if (vy > 100) land = 0.1;
        vy = 0;
      }
      if (state.x < HALF_BODY && state.room > 0 && state.room < 3)
        place(state.room - 1, WIDTH - HALF_BODY - 4);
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
    const label =
      target?.[0] === 'well' && state.seen['real:well'] && !state.seen.water
        ? 'Erguer balde'
        : target
          ? target[3]
          : 'Examinar';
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
    const painting = paints[state.room];
    if (state.room === 3) {
      const height = (WIDTH * painting.height) / painting.width;
      ctx.drawImage(painting, 0, FLOOR - height * 0.87, WIDTH, height);
      const wind = time * 0.8;
      for (let puff = 0; puff < 4; puff++) {
        const age = (time * 0.24 + puff / 4) % 1;
        ctx.fillStyle = 'rgba(226,211,186,' + (1 - age) * 0.18 + ')';
        ctx.beginPath();
        ctx.ellipse(WIDTH * 0.666 + age * 13, 20 - age * 36, 3 + age * 8, 3 + age * 5, 0, 0, 7);
        ctx.fill();
      }
      const wellX = WIDTH * 0.44,
        lift = state.seen.water ? 12 : 0;
      ctx.strokeStyle = '#78563c';
      ctx.beginPath();
      ctx.moveTo(wellX, 145);
      ctx.lineTo(wellX + Math.sin(wind), 177 - lift);
      ctx.stroke();
      ctx.fillStyle = '#856448';
      ctx.fillRect(wellX - 4 + Math.sin(wind), 177 - lift, 8, 6);
      for (const [anchor, outfit] of [
        [0.73, 1],
        [0.4, 0],
      ]) {
        const phase = time * 0.55 + outfit,
          x = WIDTH * anchor + Math.sin(phase) * 25;
        ctx.save();
        ctx.translate(x, FLOOR - 2);
        ctx.scale(Math.cos(phase) > 0 ? 1 : -1, 1);
        ctx.drawImage(
          residents,
          (Math.floor(time * 3) % 4) * 80,
          outfit * 112,
          80,
          112,
          -36,
          -100,
          72,
          100,
        );
        ctx.restore();
      }
    } else ctx.drawImage(painting, 0, 0, WIDTH, HEIGHT);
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
    if (real() && state.room === 1) {
      ctx.fillStyle = 'rgba(246,155,66,' + (0.09 + 0.05 * Math.sin(time * 9)) + ')';
      ctx.beginPath();
      ctx.ellipse(WIDTH * 0.207, 171, 14, 7 + 2 * Math.sin(time * 13), 0, 0, 7);
      ctx.fill();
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
      drawFarmer(
        ctx,
        elder,
        WIDTH * 0.61 + 14 * Math.sin(time * 0.7),
        FLOOR,
        speech.active ? 3 : Math.floor(time * 2) % 3,
        speech.active ? state.x > WIDTH * 0.61 : Math.cos(time * 0.7) > 0,
      );
      if (speech.active) drawMarks(WIDTH * 0.58, 143);
    }
    if (state.room === 2 && !real()) drawMarks(WIDTH * 0.514, 134);
    const sleeping = !state.woke;
    const wake = sleeping ? 1 : Math.max(0, 1 - wakeTime);
    const airborne = !grounded;
    if (!sleeping) {
      ctx.fillStyle = 'rgba(41,30,29,.23)';
      ctx.beginPath();
      ctx.ellipse(state.x, grounded ? y : FLOOR, 12, 2, 0, 0, 7);
      ctx.fill();
    }
    drawBoy(
      ctx,
      child,
      state.x - wake * 16,
      y - wake * 58,
      facing,
      airborne || land ? 'jump' : moving ? (stride > 0.85 ? 'run' : 'walk') : 'idle',
      airborne ? (vy + 235) / 470 : land ? 0.99 : moving ? cycle : time * 4,
      wake,
    );
    if (state.room === 1 && state.x > 605 && state.x < 665 && y > 216) {
      const img = paints[1];
      ctx.drawImage(
        img,
        img.width * 0.53,
        img.height * 0.71,
        img.width * 0.05,
        img.height * 0.21,
        WIDTH * 0.53,
        HEIGHT * 0.71,
        WIDTH * 0.05,
        HEIGHT * 0.21,
      );
    }
    if (target && !speech.active) {
      const x = actorX(target);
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
    if (disposed || document.hidden || !ready) return;
    update(Math.min(0.045, (now - previous) / 1000));
    if (!ready) return;
    draw();
    previous = now;
    frame = requestAnimationFrame(loop);
  }
  function jump() {
    if (ready && !speech.active && !crossing && grounded) vy = -235;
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
    if (!ready && e.code in directions && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      held.set(e.code, directions[e.code]);
      return;
    }
    if (!$('disc').hidden || !ready || e.altKey || e.ctrlKey || e.metaKey) return;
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
    else if (ready) {
      previous = performance.now();
      frame = requestAnimationFrame(loop);
    }
  });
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
      const timer = setTimeout(() => reject(Error(src + ' (sem resposta)')), 15000);
      im.onload = () => {
        clearTimeout(timer);
        resolve(im);
      };
      im.onerror = () => {
        clearTimeout(timer);
        reject(Error(src));
      };
      im.src = src;
    });
  }
  async function prepareArea() {
    const room = state.room;
    ready = false;
    $('loading').hidden = false;
    const filename = ['quarto', 'sala', 'corredor', 'largo'][room];
    try {
      const [painting, boy, farmer, locals] = await Promise.all([
        load('art/' + filename + '.webp'),
        child || load(houseCast.src),
        room === 1 && real() ? load('art/avo.webp') : null,
        room === 3 ? load('../../cutscene/art/moradores.webp') : null,
      ]);
      if (disposed) return;
      paints.length = 0;
      paints[room] = painting;
      child = boy;
      elder = farmer;
      residents = locals;
      ready = true;
      $('loading').hidden = true;
      resize();
      refresh();
      if (!state.woke)
        say(L.wake, () => {
          wakeTime = 0;
          state.woke = true;
          fade = 0.36;
        });
      previous = performance.now();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(loop);
    } catch (e) {
      $('loading').textContent = 'Não foi possível abrir ' + e.message + '. ';
      const retry = document.createElement('a');
      retry.href = location.href;
      retry.textContent = 'Tentar novamente';
      $('loading').append(retry);
    }
  }
  prepareArea();
})();
