// Roda o capítulo com os desenhos reais, sem precisar de um navegador.
// DOM, tempo, toques e armazenamento são simulados. Ver docs/TESTES.md.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Image, createCanvas } = require('@napi-rs/canvas');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.resolve(root, file), 'utf8');
const output = process.argv[2];
const legacy = '{"checkpointId":"fogueira_01"}';
const key = 'eldoria_prologue_v1';
if (output) fs.mkdirSync(output, { recursive: true });

function storage(data) {
  return {
    getItem: (id) => data[id] ?? null,
    setItem: (id, value) => { data[id] = value; },
  };
}

function menu(action, data) {
  const page = {
    location: {},
    localStorage: storage(data),
    document: {
      addEventListener() {}, querySelectorAll: () => [], getElementById: () => null,
    },
    setTimeout: (fn) => fn(),
    addEventListener() {},
  };
  page.window = page;
  vm.runInNewContext(read('../../menu/menu.js'), page);
  page[action]();
  return page.location.href;
}

function element() {
  return {
    hidden: false, disabled: false, textContent: '', style: {}, classList: { toggle() {} },
    prepend() {}, setPointerCapture() {}, addEventListener() {},
    querySelector(id) { return this[id] ??= element(); },
    setAttribute(k, v) { this[k] = v; },
  };
}

class Asset extends Image {
  constructor() { super(); this.style = {}; }
  set src(file) {
    this.file = file;
    super.src = fs.readFileSync(path.resolve(root, file));
  }
}

function chapter(width, data, search = '') {
  const canvas = createCanvas(width, 360);
  const ctx = canvas.getContext('2d');
  let size = { width, height: 360 };
  canvas.getBoundingClientRect = () => size;

  // Mesmo princípio do teste de enquadramento. Ler as âncoras no desenho
  // permite testar o resultado sem expor o estado privado de house.js.
  const trace = {};
  const draw = ctx.drawImage.bind(ctx);
  ctx.drawImage = function (img, ...a) {
    const m = ctx.getTransform();
    if (/(quarto|corredor|sala|largo)\.webp$/.test(img.file)) trace.world = m;
    if (img.file.endsWith('menino.webp')) {
      const world = trace.world;
      trace.boy = [(m.e - world.e) / world.a, (m.f - world.f) / world.d]
        .map((v) => +v.toFixed(3));
    }
    if (img.file.endsWith('passaro.webp')) trace.bird = [a[4] + a[6] / 2, a[5] + a[7]];
    if (img.file.endsWith('despertar.webp')) trace.pose = a[0];
    return draw(img, ...a);
  };

  let next, now = 0;
  const events = {}, elements = {};
  const el = (id) => elements[id] ??= element();
  const html = read('index.html');
  for (const [tag, id] of html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)) {
    el(id).hidden = /\bhidden\b/.test(tag);
  }
  const listen = (name, fn) => { events[name] = fn; };
  const env = vm.createContext({
    console, devicePixelRatio: 1.5, URLSearchParams, Image: Asset,
    window: { addEventListener: listen },
    document: {
      addEventListener: listen, getElementById: el,
      querySelector: (id) => id === 'canvas' ? canvas : el(id),
    },
    matchMedia: () => ({ matches: true }),
    localStorage: storage(data), history: { replaceState() {} }, location: { search },
    performance: { now: () => now }, setTimeout, clearTimeout,
    requestAnimationFrame(fn) { next = fn; return 1; },
    cancelAnimationFrame() { next = null; },
  });
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) {
    vm.runInContext(read(file), env, { filename: file });
  }

  async function step(n = 1) {
    for (let i = 0; i < n; i++) {
      // A troca de cômodo aguarda a decodificação assíncrona dos WebP.
      for (let j = 0; !next && j < 1000; j++) await new Promise((r) => setTimeout(r, 5));
      assert(next, el('loading').textContent || 'Sem quadro após o carregamento');
      const fn = next;
      next = null;
      trace.pose = trace.boy = trace.bird = null;
      fn(now += 1000 / 30);
      if (!next) i--; // A área mudou antes de desenhar.
      else if (i % 20 === 0) ctx.getImageData(0, 0, 1, 1);
    }
  }
  const save = () => JSON.parse(data[key]);
  const press = (id) => el(id).onpointerdown({ pointerId: 1 });
  function stop() {
    for (const id of ['left', 'right']) el(id).onlostpointercapture({ pointerId: 1 });
  }
  async function lines() {
    for (let i = 0; !el('speech').hidden; i++) {
      assert(i < 20, 'Conversa não terminou');
      el('speech').onclick();
    }
    await step();
  }
  function use() {
    assert(!el('use').disabled && !el('controls').hidden, 'Interação indisponível');
    el('use').onclick();
  }
  async function walk(label, dir = 'right') {
    press(dir);
    try {
      for (let i = 0; i < 600; i++) {
        if (el('use').textContent === label && !el('use').disabled && !el('controls').hidden) return;
        if (i % 24 === 0) press('jump');
        await step();
      }
      throw Error('Alvo ausente — ' + label + ' em ' + JSON.stringify(save()));
    } finally {
      stop();
    }
  }
  async function visit(label, dir) {
    await walk(label, dir);
    use();
    await lines();
  }
  function shot(name) {
    if (output && width === 800) {
      fs.writeFileSync(path.join(output, name + '.webp'), canvas.toBuffer('image/webp', 88));
    }
  }
  async function resize() {
    size = { width: width - 30, height: 340 };
    events.resize();
    await step();
  }
  return { el, trace, step, save, lines, press, stop, use, walk, visit, shot, resize, events };
}

async function run(width) {
  const data = { eldoria_save_data: legacy };
  const { el, trace, step, save, lines, press, stop, use, walk, visit, shot, resize, events } =
    chapter(width, data, '?novo=1');
  const notes = [];
  await step(38);
  assert.equal(trace.pose, 5);
  shot('despertar');
  await lines();
  await step(15);
  assert.equal(trace.pose, 245);
  await step(13);
  assert.equal(trace.pose, 540);
  await step(60);
  assert.equal(trace.boy[1], 300);
  shot('quarto');

  // Os avisos registram sintomas sem exigir que um defeito continue existindo.
  const start = trace.boy[0], firstBird = trace.bird;
  press('right');
  await step(32);
  stop();
  if (trace.boy[0] - start < 5) notes.push('B01 — pouco espaço para andar ao despertar');
  assert(firstBird);
  assert.deepEqual(trace.bird, firstBird);
  // Com B01 corrigido o menino anda livre ao despertar; volta para perto
  // da cama para exercitar o exame no meio do salto (B02).
  await walk('Cama', 'left');
  await step(2);
  press('jump');
  press('right');
  await step(6);
  stop();
  if (trace.boy[1] < 300 && !el('use').disabled) {
    const y = trace.boy[1];
    use();
    await step(65);
    if (!el('speech').hidden && trace.boy[1] === y) notes.push('B02 — salto pausado na fala');
    await lines();
    await step(25);
  }
  await visit('Janela');
  assert.equal(save().stage, 1);
  await visit('Brinquedo');
  await visit('Lareira');
  await step(30);
  press('right');
  await step(75);
  stop();
  assert.deepEqual(trace.boy, [261, 300]);
  await step(2);
  press('jump');
  press('right');
  await step(14);
  stop();
  await step(15);
  assert.equal(trace.boy[1], 263);
  press('right');
  await step(39);
  stop();
  assert.equal(trace.boy[1], 300);
  press('left');
  await step(60);
  stop();
  assert.equal(trace.boy[0], 315);
  await visit('Mesa');
  assert.equal(save().clues.length, 2);
  await visit('Retrato');
  await visit('Porta azul');
  assert.equal(save().stage, 2);
  await walk('Sete marcas');
  use();
  assert(!el('disc').hidden);
  el('fit').onclick();
  assert.match(el('angle').textContent, /balança/);
  for (let i = 0; i < 6; i++) el('turn').onclick();
  el('fit').onclick();
  await lines();
  assert.equal(save().stage, 3);
  press('right');
  for (let i = 0; i < 90 && el('speech').hidden; i++) await step();
  stop();
  assert(!el('speech').hidden);
  await lines();
  await step(35);
  assert.equal(save().stage, 4);
  assert.equal(trace.pose, 5);
  await lines();
  await step(90);
  await visit('Janela');
  await step(24);
  use();
  if (el('thought').textContent.includes('vazio') && trace.bird) {
    notes.push('B03 — texto e pássaro discordam');
  }
  let last = trace.bird;
  for (let i = 0; i < 225; i++) {
    await step();
    const bird = trace.bird;
    if (last && bird && Math.abs(last[0] - bird[0]) > 10) {
      notes.push('B04 — salto na trajetória da ave');
      break;
    }
    last = bird;
  }
  await visit('Lareira');
  await visit('Avô');
  assert.equal(save().stage, 5);
  press('left');
  await step(10);
  stop();
  await step(24);
  assert.equal(trace.boy[1], 300);
  shot('sala');
  await walk('Porta azul');
  use();
  await step(24);
  assert.equal(save().room, 3);
  await visit('Poço');
  press('right');
  await step(11);
  stop();
  await step(24);
  shot('brumavale');
  await visit('Erguer balde');
  await visit('Moradora');
  assert(save().seen.helped);
  el('journal').onclick();
  assert(save().journal && el('quest').textContent.includes('broa prometida'));
  // Continuação: a moradora entrega a broa e o menino a leva ao avô.
  await visit('Moradora');
  assert.equal(save().seen.broa, true);
  assert(el('quest').textContent.includes('Leve a broa ao avô'));
  await visit('Moradora');
  assert.equal(save().seen.delivered, undefined);
  await visit('Porta azul', 'left');
  await visit('Sala', 'left');
  await visit('Avô', 'left');
  assert.equal(save().seen.delivered, true);
  assert(el('quest').textContent.includes('Confira o largo'));
  await visit('Avô');
  assert.equal(save().seen.hook, undefined);
  // Gancho: voltar ao largo e caminhar até perto do poço.
  await walk('Porta azul');
  use();
  await step(24);
  assert.equal(save().room, 3);
  press('right');
  for (let i = 0; i < 300 && el('speech').hidden; i++) await step();
  stop();
  assert(!el('speech').hidden, 'O gancho do largo não disparou');
  await lines();
  assert.equal(save().seen.hook, true);
  assert(el('quest').textContent.includes('continua'));
  // Rejogar depois do fim do trecho não quebra nem repete o evento.
  await visit('Moradora');
  assert.equal(save().seen.hook, true);
  const x = trace.boy[0];
  await resize();
  assert(Math.abs(trace.boy[0] - x) < 0.01);
  events.blur();
  const snapshot = { ...data };
  assert.equal(menu('continueGame', snapshot), 'game/prologue/index.html');
  const restored = chapter(width, snapshot);
  await restored.step();
  assert.equal(restored.save().room, 3);
  assert.equal(restored.save().seen.helped, true);
  assert.equal(restored.save().seen.broa, true);
  assert.equal(restored.save().seen.delivered, true);
  assert.equal(restored.save().seen.hook, true);
  assert.equal(restored.el('quest').hidden, false);
  assert(restored.el('quest').textContent.includes('continua'));
  assert.equal(snapshot.eldoria_save_data, legacy);
  await visit('Porta azul', 'left');
  await visit('Sala', 'left');
  await visit('Avô', 'left');
  await visit('Quarto', 'left');
  assert.equal(save().room, 0);
  console.log('PASS', width + '×360', 'percurso, banco, disco, save e retorno');
  for (const note of notes) console.log('AVISO', note);
}

(async () => {
  const old = { eldoria_save_data: legacy };
  assert.equal(menu('continueGame', old), 'game/game.html');
  assert.equal(old.eldoria_session_intent, 'continue');
  assert.equal(menu('continueGame', { ...old, [key]: '{' }), 'game/game.html');
  assert.equal(menu('continueGame', {}), undefined);
  assert.equal(menu('startNewGame', old), 'cutscene/index.html');
  assert.equal(old.eldoria_session_intent, 'new');
  assert.match(read('../../cutscene/index.html'), /href="\.\.\/game\/prologue\/index.html\?novo=1"/);
  const fromOld = { stage: 4, room: 1, x: 600, ended: true, woke: true, hp: 150 };
  const migrated = chapter(800, { [key]: JSON.stringify(fromOld) });
  await migrated.step();
  assert.equal(migrated.save().stage, 5);
  assert.equal(migrated.save().hp, 100);
  for (const width of [800, 640, 720, 840]) await run(width);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
