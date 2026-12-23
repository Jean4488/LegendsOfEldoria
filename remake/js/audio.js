/* Legends of Eldoria — Remake · Frente B: áudio
 * window.GameAudio — 100% sintetizado com WebAudio (nenhum arquivo).
 * start() deve ser chamado num gesto do usuário; sem gesto, music()/sfx()
 * apenas registram a intenção e nada quebra. Mudo persiste em
 * localStorage 'eldoria_remake_mute'.
 */
(function () {
  'use strict';

  var MUTE_KEY = 'eldoria_remake_mute';
  var ctx = null, master = null, musicGain = null, sfxGain = null, noiseBuf = null;
  var muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { /* sem storage */ }

  var currentMood = null;   // mood tocando (ou pendente, antes do start)
  var scheduler = null;     // setInterval do sequenciador generativo
  var nextNoteTime = 0, step = 0, melodyDeg = 4, stepSide = 1;

  function ensureCtx() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20; comp.ratio.value = 6;
      comp.connect(ctx.destination);
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(comp);
      musicGain = ctx.createGain(); musicGain.gain.value = 0.9; musicGain.connect(master);
      sfxGain = ctx.createGain(); sfxGain.gain.value = 1; sfxGain.connect(master);
      // buffer de ruído branco compartilhado (passos, vento, chama…)
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return ctx;
  }

  function start() {
    try {
      if (!ensureCtx()) return false;
      if (ctx.state === 'suspended') {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () { /* bloqueado: tenta no próximo gesto */ });
      }
      if (currentMood && !scheduler) beginMusic(currentMood);
      return true;
    } catch (e) { return false; }
  }

  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* ok */ }
    if (ctx && master) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
    }
    return muted;
  }

  /* ---------- primitivas ---------- */
  function midi(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function tone(freq, t0, dur, opts) {
    opts = opts || {};
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (opts.slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t0 + dur);
    if (opts.vibrato) {
      var lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = opts.vibrato; lg.gain.value = freq * 0.012;
      lfo.connect(lg); lg.connect(o.frequency);
      lfo.start(t0); lfo.stop(t0 + dur + 0.05);
    }
    var peak = opts.vol == null ? 0.12 : opts.vol;
    var atk = opts.attack == null ? 0.012 : opts.attack;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    var dest = opts.bus || sfxGain;
    if (opts.filterFreq) {
      var f = ctx.createBiquadFilter();
      f.type = opts.filterType || 'lowpass'; f.frequency.value = opts.filterFreq;
      o.connect(f); f.connect(g);
    } else o.connect(g);
    g.connect(dest);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(t0, dur, opts) {
    opts = opts || {};
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
    src.playbackRate.value = opts.rate || 1;
    var f = ctx.createBiquadFilter();
    f.type = opts.filterType || 'lowpass';
    f.frequency.setValueAtTime(opts.freq || 800, t0);
    if (opts.freqTo) f.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqTo), t0 + dur);
    f.Q.value = opts.q || 0.7;
    var g = ctx.createGain();
    var peak = opts.vol == null ? 0.1 : opts.vol;
    var atk = opts.attack == null ? 0.01 : opts.attack;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(opts.bus || sfxGain);
    src.start(t0, Math.random() * 1.2); src.stop(t0 + dur + 0.05);
  }

  /* ---------- música generativa ----------
   * Cada mood: andamento, escala (graus em semitons), progressão de acordes
   * (raiz MIDI + qualidade), densidade da melodia e timbres. O sequenciador
   * agenda com antecedência (lookahead) em passos de colcheia.
   */
  var MOODS = {
    menu: { // contemplativo, Dó maior pentatônico
      bpm: 62, root: 60, scale: [0, 2, 4, 7, 9, 12, 14, 16],
      chords: [[48, [0, 4, 7, 11]], [45, [0, 3, 7, 10]], [41, [0, 4, 7, 11]], [43, [0, 4, 7, 10]]],
      melody: 0.42, padVol: 0.035, melVol: 0.075, melType: 'triangle', bassEvery: 8, wind: 0
    },
    casa: { // aconchego da casa do avô, Sol maior
      bpm: 72, root: 55, scale: [0, 2, 4, 7, 9, 12, 14],
      chords: [[43, [0, 4, 7]], [48, [0, 4, 7]], [45, [0, 3, 7]], [50, [0, 4, 7]]],
      melody: 0.5, padVol: 0.03, melVol: 0.07, melType: 'triangle', bassEvery: 4, wind: 0
    },
    vila: { // manhã em Brumavale, alegre e leve
      bpm: 88, root: 62, scale: [0, 2, 4, 7, 9, 12, 14, 16],
      chords: [[50, [0, 4, 7]], [55, [0, 4, 7]], [57, [0, 3, 7]], [55, [0, 4, 7]]],
      melody: 0.62, padVol: 0.026, melVol: 0.068, melType: 'sine', bassEvery: 4, wind: 0, pluck: true
    },
    noite: { // serra à noite: esparso, sininhos, vento
      bpm: 54, root: 57, scale: [0, 3, 5, 7, 10, 12, 15],
      chords: [[45, [0, 3, 7, 10]], [41, [0, 4, 7, 11]], [43, [0, 3, 7]], [40, [0, 3, 7, 10]]],
      melody: 0.3, padVol: 0.034, melVol: 0.06, melType: 'sine', bassEvery: 16, wind: 0.016
    },
    chefe: { // O Chamador: pulso grave, menor harmônica, tensão
      bpm: 96, root: 52, scale: [0, 2, 3, 6, 7, 8, 11, 12],
      chords: [[40, [0, 3, 7]], [40, [0, 3, 6]], [39, [0, 3, 7]], [38, [0, 4, 7]]],
      melody: 0.38, padVol: 0.04, melVol: 0.062, melType: 'sawtooth', melFilter: 1400,
      bassEvery: 2, wind: 0.01, drum: true
    },
    final: { // amanhecer, Fá maior luminoso
      bpm: 68, root: 65, scale: [0, 2, 4, 7, 9, 12, 14, 16],
      chords: [[41, [0, 4, 7, 11]], [48, [0, 4, 7]], [46, [0, 4, 7, 11]], [48, [0, 4, 7]]],
      melody: 0.55, padVol: 0.034, melVol: 0.078, melType: 'triangle', bassEvery: 8, wind: 0, pluck: true
    }
  };

  function scheduleStep(mood, s, t0) {
    var cfg = MOODS[mood];
    var stepDur = 60 / cfg.bpm / 2; // colcheia
    var bar = Math.floor(s / 8), inBar = s % 8;
    var chord = cfg.chords[bar % cfg.chords.length];

    if (inBar === 0) { // pad do acorde (ataque lento, dura o compasso)
      for (var i = 0; i < chord[1].length; i++) {
        tone(midi(chord[0] + 12 + chord[1][i]), t0, stepDur * 8.4, {
          type: 'triangle', vol: cfg.padVol, attack: stepDur * 2.2,
          filterFreq: 1200, bus: musicGain, vibrato: 0.4
        });
      }
      if (cfg.wind) { // rajada de vento por compasso
        noise(t0, stepDur * 8, {
          freq: 320, freqTo: 520, vol: cfg.wind, attack: stepDur * 3,
          q: 1.6, filterType: 'bandpass', bus: musicGain
        });
      }
    }
    if (s % cfg.bassEvery === 0) { // baixo esparso na raiz
      tone(midi(chord[0]), t0, stepDur * Math.min(cfg.bassEvery, 6), {
        type: 'sine', vol: 0.085, attack: 0.02, bus: musicGain
      });
    }
    if (cfg.drum && inBar % 2 === 0) { // tambor grave do chefão
      tone(inBar === 4 ? 58 : 46, t0, 0.22, {
        type: 'sine', vol: inBar === 0 ? 0.20 : 0.13,
        slideTo: 34, attack: 0.004, bus: musicGain
      });
      if (inBar === 4) noise(t0, 0.14, { freq: 1800, filterType: 'highpass', vol: 0.03, bus: musicGain });
    }
    // melodia: passeio aleatório suave pela escala
    var strong = inBar % 2 === 0;
    if (Math.random() < cfg.melody * (strong ? 1 : 0.55)) {
      if (Math.random() < 0.72) {
        melodyDeg += (Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.22 ? 2 : 1);
      } else {
        melodyDeg = 2 + Math.floor(Math.random() * 4);
      }
      melodyDeg = Math.max(0, Math.min(cfg.scale.length - 1, melodyDeg));
      var note = cfg.root + 12 + cfg.scale[melodyDeg];
      tone(midi(note), t0, stepDur * (cfg.pluck ? 1.6 : 3.2), {
        type: cfg.melType, vol: cfg.melVol, attack: cfg.pluck ? 0.004 : 0.03,
        filterFreq: cfg.melFilter || 3200, bus: musicGain,
        vibrato: cfg.melType === 'sine' ? 4.5 : 0
      });
      if (mood === 'noite' && Math.random() < 0.3) { // eco de sininho uma oitava acima
        tone(midi(note + 12), t0 + stepDur * 1.5, stepDur * 2.4, {
          type: 'sine', vol: cfg.melVol * 0.4, attack: 0.005, bus: musicGain
        });
      }
    }
  }

  function beginMusic(mood) {
    if (!ctx || !MOODS[mood]) return;
    stopScheduler();
    step = 0; melodyDeg = 4;
    nextNoteTime = ctx.currentTime + 0.08;
    // crossfade suave de entrada
    musicGain.gain.cancelScheduledValues(ctx.currentTime);
    musicGain.gain.setTargetAtTime(0.9, ctx.currentTime, 0.6);
    scheduler = setInterval(function () {
      if (!ctx || currentMood !== mood) return;
      var stepDur = 60 / MOODS[mood].bpm / 2;
      while (nextNoteTime < ctx.currentTime + 0.55) {
        try { scheduleStep(mood, step, nextNoteTime); } catch (e) { /* segue o baile */ }
        nextNoteTime += stepDur;
        step++;
      }
    }, 180);
  }
  function stopScheduler() {
    if (scheduler) { clearInterval(scheduler); scheduler = null; }
  }

  function music(mood) {
    if (!mood || !MOODS[mood]) { // music(null) para a música
      currentMood = null;
      if (ctx && musicGain) musicGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
      setTimeout(stopScheduler, 900);
      return;
    }
    if (mood === currentMood && scheduler) return;
    var changing = currentMood && currentMood !== mood;
    currentMood = mood;
    if (!ctx) return; // fica pendente até o start() no primeiro gesto
    if (ctx.state === 'suspended') start();
    if (changing && musicGain) {
      // mergulha o volume e troca de mood no fundo do mergulho
      musicGain.gain.cancelScheduledValues(ctx.currentTime);
      musicGain.gain.setTargetAtTime(0.12, ctx.currentTime, 0.35);
      var target = mood;
      setTimeout(function () { if (currentMood === target) beginMusic(target); }, 650);
      stopScheduler();
    } else {
      beginMusic(mood);
    }
  }

  /* ---------- efeitos sonoros ---------- */
  function sfx(name) {
    if (!ctx || ctx.state !== 'running') return; // sem gesto ainda: silêncio, sem erro
    var t = ctx.currentTime + 0.01;
    try {
      switch (String(name || '').toLowerCase()) {
        case 'passo': // alterna o pé
          stepSide = -stepSide;
          noise(t, 0.09, { freq: stepSide > 0 ? 420 : 340, vol: 0.055, attack: 0.004 });
          tone(stepSide > 0 ? 92 : 82, t, 0.07, { vol: 0.03, slideTo: 55 });
          break;
        case 'pulo':
          tone(300, t, 0.24, { type: 'sine', vol: 0.09, slideTo: 640, attack: 0.02 });
          noise(t, 0.16, { freq: 900, freqTo: 1800, filterType: 'bandpass', vol: 0.02, q: 2 });
          break;
        case 'dialogo': // blip de máquina de escrever, tom varia um pouco
          tone(620 + Math.random() * 260, t, 0.055, { type: 'triangle', vol: 0.045, attack: 0.004 });
          break;
        case 'item': // sininho de duas notas
          tone(midi(88), t, 0.34, { type: 'sine', vol: 0.09, attack: 0.005 });
          tone(midi(95), t + 0.11, 0.5, { type: 'sine', vol: 0.09, attack: 0.005 });
          break;
        case 'golpe': // corte de luz no ar
          noise(t, 0.18, { freq: 2600, freqTo: 500, filterType: 'bandpass', q: 3.2, vol: 0.11 });
          tone(880, t, 0.14, { type: 'triangle', vol: 0.04, slideTo: 330 });
          break;
        case 'dano':
          tone(140, t, 0.28, { type: 'sawtooth', vol: 0.10, slideTo: 62, filterFreq: 700 });
          noise(t, 0.2, { freq: 500, vol: 0.09 });
          break;
        case 'fagulha': // projétil de luz: arpejo cintilante
          [0, 7, 12, 19].forEach(function (iv, i) {
            tone(midi(81 + iv), t + i * 0.045, 0.3, { type: 'sine', vol: 0.07, attack: 0.004 });
          });
          noise(t, 0.22, { freq: 4200, filterType: 'highpass', vol: 0.025 });
          break;
        case 'clarao': case 'clarão': // onda que empurra as Sombras
          noise(t, 0.7, { freq: 300, freqTo: 3200, filterType: 'bandpass', q: 1.4, vol: 0.14, attack: 0.05 });
          tone(midi(69), t, 0.8, { type: 'triangle', vol: 0.10, attack: 0.04 });
          tone(midi(76), t + 0.08, 0.8, { type: 'triangle', vol: 0.08, attack: 0.04 });
          tone(midi(81), t + 0.16, 0.9, { type: 'sine', vol: 0.08, attack: 0.04 });
          break;
        case 'chama': // reacender: sopro quente + estalos
          noise(t, 0.9, { freq: 240, freqTo: 900, vol: 0.10, attack: 0.22 });
          for (var i = 0; i < 7; i++) {
            noise(t + 0.12 + Math.random() * 0.7, 0.03,
              { freq: 1600 + Math.random() * 1800, filterType: 'bandpass', q: 6, vol: 0.05 });
          }
          tone(midi(76), t + 0.3, 0.7, { type: 'sine', vol: 0.05, attack: 0.15 });
          break;
        case 'porta': // rangido de madeira + baque
          tone(118, t, 0.55, { type: 'sawtooth', vol: 0.045, slideTo: 168, filterFreq: 620, vibrato: 9 });
          noise(t, 0.5, { freq: 700, filterType: 'bandpass', q: 4, vol: 0.03, attack: 0.08 });
          tone(72, t + 0.52, 0.18, { vol: 0.12, slideTo: 44 });
          break;
        case 'morte': // descida menor, sino apagando
          [64, 60, 57, 52].forEach(function (m, i) {
            tone(midi(m), t + i * 0.34, 0.9, { type: 'triangle', vol: 0.10, attack: 0.01 });
          });
          noise(t, 1.6, { freq: 380, freqTo: 120, vol: 0.05, attack: 0.3 });
          break;
        case 'vitoria': case 'vitória': // fanfarra curta e luminosa
          [72, 76, 79, 84].forEach(function (m, i) {
            tone(midi(m), t + i * 0.13, 0.65, { type: 'triangle', vol: 0.11, attack: 0.008 });
            tone(midi(m - 12), t + i * 0.13, 0.65, { type: 'sine', vol: 0.06, attack: 0.008 });
          });
          tone(midi(88), t + 0.56, 1.1, { type: 'sine', vol: 0.09, attack: 0.01 });
          noise(t + 0.5, 0.8, { freq: 5200, filterType: 'highpass', vol: 0.02, attack: 0.1 });
          break;
        case 'sino':
          tone(midi(79), t, 1.6, { type: 'sine', vol: 0.10, attack: 0.004 });
          tone(midi(79) * 2.76, t, 0.7, { type: 'sine', vol: 0.03, attack: 0.004 });
          break;
        case 'clique':
          tone(980, t, 0.05, { type: 'triangle', vol: 0.05, attack: 0.003 });
          break;
        default:
          break; // nome desconhecido: ignora em silêncio
      }
    } catch (e) { /* áudio nunca derruba o jogo */ }
  }

  window.GameAudio = {
    start: start,
    music: music,
    sfx: sfx,
    toggleMute: toggleMute,
    get muted() { return muted; },
    get mood() { return currentMood; }
  };
})();
