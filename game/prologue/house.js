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
  const HEIGHT = houseLayout.viewHeight,
    FLOOR = houseLayout.floor,
    HALF_BODY = houseLayout.halfBody,
    BED_X = 264;
  let WIDTH = houseLayout.rooms[0].width;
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
          x: Math.max(
            HALF_BODY,
            Math.min(
              houseLayout.rooms[v.room].width - HALF_BODY,
              (v.x * houseLayout.rooms[v.room].width) / 1152,
            ),
          ),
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
  WIDTH = houseLayout.rooms[state.room].width;
  let saveWarned = false,
    saveWarnPending = false;
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify({ ...state, x: (state.x * 1152) / WIDTH }));
      saveWarned = false;
    } catch {
      // Falha de gravação não pode ser silenciosa (B08): agenda um aviso
      // único por sequência de falhas, exibido quando não houver conversa
      // aberta (a fala do despertar esconderia o aviso imediato).
      if (!saveWarned) {
        saveWarned = true;
        saveWarnPending = true;
      }
    }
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
  let y = surfaceAt(houseLayout.rooms[state.room], state.x),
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
    hookPlaying = false,
    wakeTime = state.woke ? 3 : -1,
    details = {},
    crossing = 0,
    child,
    elder,
    residents,
    stride = 0,
    nextStep = 0,
    land = 0,
    landTotal = 0.16,
    jumpBufferUntil = -1;
  const insideObjects = [
    ...houseStory.objects,
    ...Object.entries(indoorDoors).map(([id, d]) => [id, d.from, 0, d.label]),
  ];
  const realObjects = [
    ...insideObjects.filter((o) => o[0] !== 'table'),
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
    document.querySelector('main').classList.toggle('bedside', state.room === 0 && wakeTime < 2.5);
    $('controls').hidden = (state.room === 0 && wakeTime < 2.5) || speech.active || !$('disc').hidden;
    if (state.stage === 1 && state.clues.length)
      $('quest').textContent +=
        ' · ' + state.clues.map((id) => (id === 'fire' ? 'fagulha imóvel' : 'pão intacto')).join(', ');
    // A continuação da manhã (broa, entrega e gancho) vive na etapa 5, com o
    // avanço guardado em seen: saves antigos e o Continuar do menu seguem válidos.
    if (state.stage === 5) {
      const s = state.seen;
      $('quest').textContent = s.hook
        ? 'A chama que treme · Fim do trecho — continua'
        : s.delivered
          ? 'Confira o largo · Algo mudou lá fora'
          : s.broa
            ? 'Leve a broa ao avô · Pela porta azul, até a sala'
            : s.helped
              ? 'A broa prometida · Fale com a moradora no largo'
              : state.room === 3 && s.water
                ? 'O canto do poço · Há alguém esperando com uma bilha'
                : state.room !== 3
                  ? 'Uma manhã em Brumavale · Saia pela porta azul'
                  : $('quest').textContent;
    }
    $('quest').hidden = !state.journal;
    $('journal').setAttribute('aria-expanded', String(state.journal));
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
    WIDTH = houseLayout.rooms[room].width;
    state.x = x;
    y = surfaceAt(houseLayout.rooms[room], x);
    grounded = true;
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
    wakeTime = -1;
    say(L.again, () => {
      wakeTime = 0;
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
    if (indoorDoors[id]) {
      const door = indoorDoors[id];
      place(door.to, door.arrival);
      return;
    }
    if (id === 'home') {
      place(2, houseLayout.rooms[2].points.door[0]);
      return;
    }
    if (id === 'door' && state.stage === 5) {
      place(3, houseLayout.rooms[3].points.home[0]);
      return;
    }
    if (id === 'grandpa') {
      life.heal(12);
      if (state.stage < 5) say(L.grandpa, () => advance(5));
      else if (state.seen.broa && !state.seen.delivered)
        say(L.deliverBroa, () => {
          state.seen.delivered = true;
        });
      else if (state.seen.hook) say(L.grandpaEnd);
      else if (state.seen.delivered) say(L.grandpaAfterBroa);
      else if (state.seen.helped) say(L.grandpaBroaHint);
      else say([['Avô', 'Vai, o largo já está acordado.']]);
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
    if (id === 'villager' && state.seen.helped && !state.seen.broa) {
      say(L.broa, () => {
        state.seen.broa = true;
      });
      return;
    }
    if (id === 'villager' && state.seen.broa && !state.seen.delivered) {
      say(L.broaCarrying);
      return;
    }
    if (id === 'villager' && state.seen.hook) {
      say(L.villagerEnd);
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
        // A ave continua por perto (pousada ou em voo curto): a releitura
        // não pode dizer que o beiral está vazio com ela visível (B03).
        window: real() ? 'O passarinho segue por perto do beiral.' : 'As mesmas asas abertas.',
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
    return houseLayout.rooms[obj[1]].points[obj[0]][0];
  }
  function closest() {
    let best = null,
      range = 48;
    const objects = real() ? realObjects : insideObjects;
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
    if (saveWarnPending && !speech.active && wakeTime >= 2.5) {
      saveWarnPending = false;
      thought('Não consegui salvar o progresso neste aparelho.');
    }
    fade = Math.max(0, fade - dt);
    const waking = state.room === 0 && wakeTime < 2.5;
    if (waking) {
      if (wakeTime >= 0) wakeTime += dt;
      moving = false;
      if (wakeTime >= 2.5) {
        state.x = BED_X;
        y = FLOOR;
        vy = 0;
        grounded = true;
        save();
        refresh();
      } else return;
    }
    let left = false,
      right = false;
    for (const dir of held.values()) {
      if (dir < 0) left = true;
      else right = true;
    }
    const dir = Number(right) - Number(left);
    stride = dir && !speech.active ? stride + dt : 0;
    land = Math.max(0, land - dt);
    if (crossing > 0) {
      crossing = Math.max(0, crossing - dt);
      if (!crossing) awakened();
      return;
    }
    // Examinar no meio do salto abre a fala/disco sem congelar o menino no
    // ar (B02): durante a conversa ele só cai até pousar, sem andar.
    const talking = speech.active || !$('disc').hidden;
    moving = !!dir && !talking;
    if (!talking || !grounded) {
      const speed = stride > 0.85 ? 150 : 98;
      if (dir && !talking) facing = dir;
      vy += dt * 870;
      const body = moveHouseBody(
        houseLayout.rooms[state.room],
        state.x,
        y,
        talking ? 0 : dir * speed * dt,
        vy * dt,
      );
      const distance = Math.abs(body.x - state.x);
      moving = distance > 0.001;
      if (moving && grounded && time >= nextStep) {
        audio.step(state.room === 3);
        nextStep = time + (stride > 0.85 ? 0.28 : 0.39);
      }
      cycle += distance / (stride > 0.85 ? 14 : 11);
      state.x = body.x;
      y = body.y;
      if (body.grounded) {
        if (!grounded) {
          // Pouso mais suave: a compressão dura conforme a queda.
          landTotal = land = Math.min(0.24, 0.11 + Math.max(0, vy) / 2600);
          // Toque de pulo um instante antes do pouso não se perde.
          if (!talking && time <= jumpBufferUntil && wakeTime >= 2.5) {
            jumpBufferUntil = -1;
            land = 0;
            vy = -335;
            grounded = false;
            camera += (cameraGoal() - camera) * (1 - Math.exp(-dt * 7));
            target = closest();
            return;
          }
        }
        vy = 0;
      }
      grounded = body.grounded;
      const doorway = talking
        ? null
        : state.x < 21 && dir < 0
          ? ['', 'toBed', 'fromHall'][state.room]
          : state.x > WIDTH - 34 && dir > 0
            ? ['toKitchen', 'toHall'][state.room]
            : null;
      if (doorway) {
        const d = indoorDoors[doorway];
        place(d.to, d.arrival);
        return;
      }
      state.x = Math.min(WIDTH - HALF_BODY, Math.max(HALF_BODY, state.x));
      if (!talking && state.stage === 3 && state.room === 2 && state.x > WIDTH * 0.77) {
        audio.call();
        say(L.light, () => {
          crossing = 0.8;
          held.clear();
        });
      }
      // Gancho do trecho: depois de entregar a broa, voltar ao largo e caminhar
      // até perto do poço dispara o silêncio, a chama distante e a voz errada.
      // seen.hook só grava no fim da conversa; fechar no meio repete o evento.
      if (
        state.stage === 5 &&
        state.room === 3 &&
        state.seen.delivered &&
        !state.seen.hook &&
        !hookPlaying &&
        state.x > 500
      ) {
        hookPlaying = true;
        silentUntil = time + 30;
        audio.call();
        say(L.hook, () => {
          state.seen.hook = true;
          hookPlaying = false;
          silentUntil = 0;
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
    const wing = state.room === 3 ? 0 : Math.min(160, Math.max(35, (view - WIDTH) / 2));
    return Math.max(-wing, Math.min(WIDTH + wing - view, state.x - view * 0.45));
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio || 1, 1280 / rect.width, 720 / rect.height);
    canvas.width = Math.max(1, Math.round(rect.width * scale));
    canvas.height = Math.max(1, Math.round(rect.height * scale));
    // Em retrato, uma largura mínima de visão (com faixas em cima/embaixo)
    // impede o zoom extremo que jogava o menino para fora da tela.
    const aspectView = (HEIGHT * canvas.width) / canvas.height;
    view = Math.min(
      state.room === 3 ? WIDTH : WIDTH + 320,
      Math.max(aspectView, canvas.height > canvas.width ? 400 : 0),
    );
    camera = cameraGoal();
  }
  function draw() {
    const s = canvas.width / view;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#23221e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(s, 0, 0, s, -camera * s, (canvas.height - HEIGHT * s) / 2);
    const painting = paints[state.room];
    if (state.room === 3) {
      const height = (WIDTH * painting.height) / painting.width;
      ctx.drawImage(painting, 0, FLOOR - (height * 302) / 384, WIDTH, height);
      const wellX = 779,
        ropeTop = 135;
      const bucketTop = state.seen.water ? 145 : 160;
      ctx.strokeStyle = '#5b4433';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(wellX, ropeTop);
      ctx.lineTo(wellX, bucketTop);
      ctx.stroke();
      ctx.drawImage(
        details.balde,
        wellX - 18,
        bucketTop,
        36,
        (details.balde.height * 36) / details.balde.width,
      );
      for (const [anchor, outfit] of [
        [0.73, 1],
        [0.4, 0],
      ]) {
        // Durante o gancho o largo inteiro para: ninguém anda, ninguém canta.
        const phase = hookPlaying ? outfit : time * 0.55 + outfit,
          x = WIDTH * anchor + Math.sin(phase) * 25;
        ctx.save();
        ctx.translate(x, FLOOR - 2);
        ctx.scale(Math.cos(phase) > 0 ? 1 : -1, 1);
        ctx.drawImage(
          residents,
          (hookPlaying ? 0 : Math.floor(time * 3) % 4) * 80,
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
    } else ctx.drawImage(painting, -160, 0, WIDTH + 320, HEIGHT);
    if (state.room === 0) ctx.drawImage(details.leito, 122, 250, 137.5, 49.5);
    if (state.room === 1) ctx.drawImage(details.banco, 267, 262.5, 43.5, 38.5);
    if (!real()) {
      ctx.fillStyle = state.room === 2 ? 'rgba(50,79,133,.32)' : 'rgba(63,87,125,.21)';
      ctx.fillRect(camera, 0, view, HEIGHT);
    }
    if (state.room === 3 && hookPlaying) {
      // O largo escurece, uma chama distante treme na serra e uma sombra
      // comprida espera atrás do poço. Só Canvas sobre a arte existente.
      ctx.fillStyle = 'rgba(24,30,48,.30)';
      ctx.fillRect(camera, 0, view, HEIGHT);
      const flicker = 0.55 + 0.45 * Math.sin(time * 7) * Math.sin(time * 3.1);
      const flame = ctx.createRadialGradient(760, 42, 1, 760, 42, 62);
      flame.addColorStop(0, 'rgba(255,205,110,' + 0.9 * flicker + ')');
      flame.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = flame;
      ctx.fillRect(698, 0, 124, 104);
      ctx.fillStyle = 'rgba(255,226,160,' + flicker + ')';
      ctx.beginPath();
      ctx.arc(760, 42, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(16,18,32,.62)';
      ctx.beginPath();
      ctx.ellipse(790, FLOOR - 2, 120, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(838, FLOOR - 52, 13, 52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(838, FLOOR - 112, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.room === 0) {
      drawRobin(ctx, details.passaro, time, real());
    }
    if (real() && state.room === 1) {
      ctx.fillStyle = 'rgba(246,155,66,' + (0.09 + 0.05 * Math.sin(time * 9)) + ')';
      ctx.beginPath();
      ctx.ellipse(126, 270, 14, 7 + 2 * Math.sin(time * 13), 0, 0, 7);
      ctx.fill();
    }
    for (let i = 0; i < 18; i++) {
      const x = (i * 93 + time * (2 + (i % 3))) % WIDTH,
        py = 35 + ((i * 29) % 169) + Math.sin(time + i) * 4;
      ctx.fillStyle = real() ? '#fff3ce70' : '#cbdef275';
      ctx.fillRect(x, py, 1.2, 1.2);
    }
    if (state.room === 2 && state.stage === 3) {
      const x = 543,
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
      if (speech.active) drawMarks(416, 247);
    }
    if (state.room === 2 && !real()) drawMarks(333, 245);
    if (state.room === 0 && wakeTime < 2.5) {
      drawWaking(ctx, details.despertar, child, wakeTime);
      if (wakeTime < 0.8) ctx.drawImage(details.colcha, 161, 270, 98.5, 28.5);
    } else {
      ctx.fillStyle = 'rgba(41,30,29,.23)';
      ctx.beginPath();
      ctx.ellipse(state.x, surfaceAt(houseLayout.rooms[state.room], state.x), 10, 2, 0, 0, 7);
      ctx.fill();
      drawBoy(
        ctx,
        child,
        state.x,
        y,
        facing,
        !grounded || land ? 'jump' : moving ? (stride > 0.85 ? 'run' : 'walk') : 'idle',
        !grounded ? (vy + 335) / 670 : land ? 0.99 : moving ? cycle : time * 4,
        land ? 0.13 * Math.sin(Math.PI * (1 - land / landTotal)) : 0,
      );
    }
    if (target && !speech.active) {
      const x = actorX(target);
      ctx.save();
      ctx.translate(
        x,
        (houseLayout.rooms[state.room].points[target[0]]?.[1] ?? 186) - 14 + Math.sin(time * 3) * 1.5,
      );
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
    if (!ready || speech.active || crossing || wakeTime < 2.5) return;
    if (grounded) {
      vy = -335;
      grounded = false;
    } else if (vy > 0) {
      // Buffer: apertar pulo caindo agenda o salto para o pouso.
      jumpBufferUntil = time + 0.14;
    }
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
      const [painting, boy, farmer, locals, props] = await Promise.all([
        load('art/' + filename + '.webp'),
        child || load(houseCast.src),
        room === 1 && real() ? load('art/avo.webp') : null,
        room === 3 ? load('../../cutscene/art/moradores.webp') : null,
        Promise.all(
          [['leito', 'colcha', 'despertar', 'passaro'], ['banco'], [], ['balde']][room].map(
            async (id) => [id, await load('art/' + id + '.webp')],
          ),
        ),
      ]);
      if (disposed) return;
      paints.length = 0;
      paints[room] = painting;
      child = boy;
      details = Object.fromEntries(props);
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
