/* Legends of Eldoria — Remake · Frente B: áudio
 * window.GameAudio — 100% sintetizado com WebAudio (nenhum arquivo).
 * API antiga mantida: start(), music(mood), sfx(name), toggleMute(), muted.
 * Novos: sfx(name, opts), voice(who), ambience(name), stinger(name),
 * setVolume(v)/volume, setMusicVolume, setSfxVolume, duck(amount, secs).
 *
 * Música generativa em camadas (pad desafinado em par, baixo, melodia
 * pentatônica com o motivo do Elian, arpejo esparso, percussão leve) com
 * crossfade de verdade entre moods (dois "decks" alternando), reverb de
 * convolução gerado e delay sincronizado p/ dar espaço. Ambiências em loop
 * (vento, lareira, grilos, chuva, vila, limiar, santuário) independentes da
 * música. start() é chamado no primeiro gesto (também ouvimos o gesto aqui);
 * sem gesto, music()/sfx() registram a intenção e nada quebra.
 * Mudo/volume persistem em localStorage.
 */
(function () {
  'use strict';

  var MUTE_KEY = 'eldoria_remake_mute';
  var VOL_KEY = 'eldoria_remake_volume';
  var ctx = null, master = null, musicBus = null, sfxBus = null, ambBus = null;
  var reverb = null, reverbGain = null, delaySend = null, noiseBuf = null;
  var muted = false, volume = 0.9, musicVol = 0.9, sfxVol = 1;
  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
    var savedVol = parseFloat(localStorage.getItem(VOL_KEY));
    if (!isNaN(savedVol)) volume = Math.max(0, Math.min(1, savedVol));
  } catch (e) { /* sem storage */ }

  var currentMood = null;
  var stepSide = 1, lastBlip = 0;

  function ensureCtx() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 22;
      comp.ratio.value = 7; comp.attack.value = 0.004; comp.release.value = 0.24;
      comp.connect(ctx.destination);
      master = ctx.createGain();
      master.gain.value = muted ? 0 : volume;
      master.connect(comp);
      musicBus = ctx.createGain(); musicBus.gain.value = musicVol; musicBus.connect(master);
      sfxBus = ctx.createGain(); sfxBus.gain.value = sfxVol; sfxBus.connect(master);
      ambBus = ctx.createGain(); ambBus.gain.value = 0.9; ambBus.connect(master);

      // reverb de convolução com impulso gerado (cauda exponencial estéreo)
      reverb = ctx.createConvolver();
      var irLen = Math.floor(ctx.sampleRate * 2.4);
      var ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var d = ir.getChannelData(ch);
        for (var i = 0; i < irLen; i++) {
          d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 2.6);
        }
      }
      reverb.buffer = ir;
      reverbGain = ctx.createGain(); reverbGain.gain.value = 0.55;
      reverb.connect(reverbGain); reverbGain.connect(master);

      // delay com realimentação (eco da melodia/sinos)
      var delay = ctx.createDelay(1.2);
      delay.delayTime.value = 0.34;
      var fb = ctx.createGain(); fb.gain.value = 0.34;
      var fbFilter = ctx.createBiquadFilter();
      fbFilter.type = 'lowpass'; fbFilter.frequency.value = 2400;
      delay.connect(fbFilter); fbFilter.connect(fb); fb.connect(delay);
      var delayOut = ctx.createGain(); delayOut.gain.value = 0.5;
      delay.connect(delayOut); delayOut.connect(master); delayOut.connect(reverb);
      delaySend = ctx.createGain(); delaySend.gain.value = 1;
      delaySend.connect(delay);

      // buffer de ruído compartilhado (passos, vento, chama…)
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      var nd = noiseBuf.getChannelData(0);
      var last = 0;
      for (var j = 0; j < nd.length; j++) {
        // leve correlação = ruído menos áspero que o branco puro
        last = last * 0.32 + (Math.random() * 2 - 1) * 0.68;
        nd[j] = last * 1.35;
      }
    } catch (e) { ctx = null; }
    return ctx;
  }

  function start() {
    try {
      if (!ensureCtx()) return false;
      if (ctx.state === 'suspended') {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () { /* bloqueado: próximo gesto tenta */ });
      }
      if (currentMood && !activeDeck) startDeck(currentMood, 0.9);
      if (pendingAmbience && !ambienceNodes) startAmbience(pendingAmbience);
      return true;
    } catch (e) { return false; }
  }
  // resume automático no primeiro gesto (clique/tecla/toque)
  if (typeof window !== 'undefined' && window.addEventListener) {
    var gesture = function () { start(); };
    window.addEventListener('pointerdown', gesture, { passive: true });
    window.addEventListener('keydown', gesture);
    window.addEventListener('touchstart', gesture, { passive: true });
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (!ctx) return;
        if (document.hidden && ctx.state === 'running') ctx.suspend();
        else if (!document.hidden && ctx.state === 'suspended') start();
      });
    }
  }

  function applyMaster() {
    if (!ctx || !master) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.05);
  }
  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* ok */ }
    if (ctx) applyMaster();
    return muted;
  }
  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v == null ? 0.9 : v));
    try { localStorage.setItem(VOL_KEY, String(volume)); } catch (e) { /* ok */ }
    if (volume > 0 && muted) { muted = false; try { localStorage.setItem(MUTE_KEY, '0'); } catch (e) {} }
    if (ctx) applyMaster();
    return volume;
  }
  function setMusicVolume(v) {
    musicVol = Math.max(0, Math.min(1, v == null ? 0.9 : v));
    if (ctx && musicBus) musicBus.gain.setTargetAtTime(musicVol, ctx.currentTime, 0.08);
    return musicVol;
  }
  function setSfxVolume(v) {
    sfxVol = Math.max(0, Math.min(1, v == null ? 1 : v));
    if (ctx && sfxBus) sfxBus.gain.setTargetAtTime(sfxVol, ctx.currentTime, 0.08);
    return sfxVol;
  }
  // abaixa a música por alguns segundos (voz do chefão, revelação…)
  function duck(amount, secs) {
    if (!ctx || !musicBus) return;
    amount = amount == null ? 0.35 : amount;
    secs = secs == null ? 1.6 : secs;
    var now = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setTargetAtTime(musicVol * amount, now, 0.12);
    musicBus.gain.setTargetAtTime(musicVol, now + secs, 0.45);
  }

  /* ---------- primitivas ---------- */
  function midi(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function connectOut(node, opts) {
    var dest = opts.bus || sfxBus;
    var out = node;
    if (opts.pan && ctx.createStereoPanner) {
      var pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-1, Math.min(1, opts.pan));
      out.connect(pan); out = pan;
    }
    out.connect(dest);
    if (opts.verb) {
      var vg = ctx.createGain(); vg.gain.value = opts.verb;
      out.connect(vg); vg.connect(reverb);
    }
    if (opts.echo) {
      var eg = ctx.createGain(); eg.gain.value = opts.echo;
      out.connect(eg); eg.connect(delaySend);
    }
  }
  function tone(freq, t0, dur, opts) {
    opts = opts || {};
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (opts.detune) o.detune.value = opts.detune;
    if (opts.slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t0 + dur);
    if (opts.vibrato) {
      var lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = opts.vibrato;
      lg.gain.value = freq * (opts.vibratoDepth || 0.012);
      lfo.connect(lg); lg.connect(o.frequency);
      lfo.start(t0); lfo.stop(t0 + dur + 0.05);
    }
    var peak = opts.vol == null ? 0.12 : opts.vol;
    var atk = opts.attack == null ? 0.012 : opts.attack;
    var rel = opts.release == null ? dur : Math.min(dur, opts.release);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + atk);
    if (opts.sustain) {
      g.gain.setTargetAtTime(peak * opts.sustain, t0 + atk, dur * 0.3);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(dur, atk + rel));
    var head = o;
    if (opts.filterFreq) {
      var f = ctx.createBiquadFilter();
      f.type = opts.filterType || 'lowpass';
      f.frequency.setValueAtTime(opts.filterFreq, t0);
      if (opts.filterTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, opts.filterTo), t0 + dur);
      f.Q.value = opts.q || 0.7;
      o.connect(f); head = f;
    }
    head.connect(g);
    connectOut(g, opts);
    o.start(t0); o.stop(t0 + Math.max(dur, atk + rel) + 0.08);
    return o;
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
    src.connect(f); f.connect(g);
    connectOut(g, opts);
    src.start(t0, Math.random() * 1.2); src.stop(t0 + dur + 0.08);
    return src;
  }
  // sino com parciais inarmônicas (item, santuário, disco)
  function bell(note, t0, dur, vol, bus) {
    var base = midi(note);
    [[1, 1], [2.02, 0.55], [2.74, 0.32], [3.76, 0.18], [5.4, 0.08]].forEach(function (p) {
      tone(base * p[0], t0, dur * (p[0] === 1 ? 1 : 0.55), {
        type: 'sine', vol: vol * p[1], attack: 0.004,
        bus: bus || sfxBus, verb: 0.5, echo: 0.16
      });
    });
  }

  /* ---------- música generativa (dois decks p/ crossfade) ----------
   * mood: andamento, escala, progressão, densidade e timbres. Sequenciador
   * com lookahead em colcheias; cada deck tem ganho próprio p/ cruzar. */
  var MOODS = {
    menu: {
      bpm: 62, root: 60, scale: [0, 2, 4, 7, 9, 12, 14, 16],
      chords: [[48, [0, 4, 7, 11]], [45, [0, 3, 7, 10]], [41, [0, 4, 7, 11]], [43, [0, 4, 7, 10]]],
      melody: 0.42, padVol: 0.034, melVol: 0.072, melType: 'triangle',
      bassEvery: 8, arp: 0.16, verb: 0.5
    },
    casa: {
      bpm: 72, root: 55, scale: [0, 2, 4, 7, 9, 12, 14],
      chords: [[43, [0, 4, 7]], [48, [0, 4, 7]], [45, [0, 3, 7]], [50, [0, 4, 7]]],
      melody: 0.5, padVol: 0.029, melVol: 0.068, melType: 'triangle',
      bassEvery: 4, arp: 0.22, pluck: true, verb: 0.34
    },
    vila: {
      bpm: 90, root: 62, scale: [0, 2, 4, 7, 9, 12, 14, 16],
      chords: [[50, [0, 4, 7]], [55, [0, 4, 7]], [57, [0, 3, 7]], [55, [0, 4, 7]]],
      melody: 0.62, padVol: 0.025, melVol: 0.066, melType: 'sine',
      bassEvery: 4, arp: 0.3, pluck: true, shaker: 0.5, verb: 0.3
    },
    limiar: { // tempo congelado: caixinha de música desafinada, quase silêncio
      bpm: 46, root: 69, scale: [0, 3, 5, 7, 10, 12, 15],
      chords: [[57, [0, 3, 7]], [53, [0, 4, 7]], [55, [0, 3, 7]]],
      melody: 0.26, padVol: 0.02, melVol: 0.052, melType: 'sine',
      bassEvery: 16, arp: 0.08, detune: 14, verb: 0.85, echo: 0.5
    },
    noite: {
      bpm: 54, root: 57, scale: [0, 3, 5, 7, 10, 12, 15],
      chords: [[45, [0, 3, 7, 10]], [41, [0, 4, 7, 11]], [43, [0, 3, 7]], [40, [0, 3, 7, 10]]],
      melody: 0.3, padVol: 0.033, melVol: 0.058, melType: 'sine',
      bassEvery: 16, arp: 0.1, wind: 0.015, verb: 0.6, echo: 0.35
    },
    tensao: { // antes do chefão: pulso contido, cordas graves
      bpm: 76, root: 52, scale: [0, 2, 3, 7, 8, 12],
      chords: [[40, [0, 3, 7]], [38, [0, 3, 7]], [41, [0, 3, 6]], [40, [0, 3, 7]]],
      melody: 0.2, padVol: 0.04, melVol: 0.05, melType: 'triangle',
      bassEvery: 4, arp: 0.06, drum: 0.5, verb: 0.55
    },
    santuario: { // coro de pads + sinos esparsos
      bpm: 58, root: 60, scale: [0, 2, 4, 7, 9, 12, 14],
      chords: [[48, [0, 4, 7, 11]], [43, [0, 4, 7, 11]], [45, [0, 3, 7, 10]], [41, [0, 4, 7, 11]]],
      melody: 0.34, padVol: 0.042, melVol: 0.06, melType: 'sine',
      bassEvery: 8, arp: 0.12, bells: 0.16, verb: 0.8, echo: 0.3
    },
    chefe: {
      bpm: 98, root: 52, scale: [0, 2, 3, 6, 7, 8, 11, 12],
      chords: [[40, [0, 3, 7]], [40, [0, 3, 6]], [39, [0, 3, 7]], [38, [0, 4, 7]]],
      melody: 0.36, padVol: 0.039, melVol: 0.06, melType: 'sawtooth', melFilter: 1350,
      bassEvery: 2, arp: 0.1, wind: 0.009, drum: 1, verb: 0.45
    },
    final: {
      bpm: 68, root: 65, scale: [0, 2, 4, 7, 9, 12, 14, 16],
      chords: [[41, [0, 4, 7, 11]], [48, [0, 4, 7]], [46, [0, 4, 7, 11]], [48, [0, 4, 7]]],
      melody: 0.55, padVol: 0.033, melVol: 0.076, melType: 'triangle',
      bassEvery: 8, arp: 0.26, pluck: true, shaker: 0.3, verb: 0.5
    }
  };
  var MOOD_ALIAS = {
    amanhecer: 'final', cutscene: 'menu', brumavale: 'vila', boss: 'chefe',
    chamador: 'chefe', serra: 'noite', casa_limiar: 'limiar'
  };
  // motivo do Elian (graus da escala) — volta de vez em quando em qualquer mood
  var MOTIF = [4, 5, 7, 5, 4, 2, 4];

  var decks = [null, null], activeDeck = null, deckFlip = 0;
  function scheduleStep(deck, s, t0) {
    var cfg = MOODS[deck.mood];
    var stepDur = 60 / cfg.bpm / 2;
    var bar = Math.floor(s / 8), inBar = s % 8;
    var chord = cfg.chords[bar % cfg.chords.length];
    var bus = deck.gain;

    if (inBar === 0) { // pad: par desafinado por nota, ataque lento
      for (var i = 0; i < chord[1].length; i++) {
        var f = midi(chord[0] + 12 + chord[1][i]);
        [-5, 5].forEach(function (det) {
          tone(f, t0, stepDur * 8.6, {
            type: 'triangle', vol: cfg.padVol * 0.62, attack: stepDur * 2.4,
            filterFreq: 1150, filterTo: 750, bus: bus, detune: det,
            vibrato: 0.35, vibratoDepth: 0.004, verb: cfg.verb || 0.4
          });
        });
      }
      if (cfg.wind) {
        noise(t0, stepDur * 8, {
          freq: 300, freqTo: 540, vol: cfg.wind, attack: stepDur * 3,
          q: 1.7, filterType: 'bandpass', bus: bus
        });
      }
      if (cfg.bells && Math.random() < cfg.bells) {
        bell(cfg.root + 12 + cfg.scale[Math.floor(Math.random() * 4)], t0, 2.6, 0.045, bus);
      }
    }
    if (s % cfg.bassEvery === 0) { // baixo: raiz, às vezes a quinta
      var fifth = cfg.bassEvery <= 4 && (s / cfg.bassEvery) % 4 === 3;
      tone(midi(chord[0] + (fifth ? 7 : 0)), t0, stepDur * Math.min(cfg.bassEvery, 6), {
        type: 'sine', vol: 0.082, attack: 0.02, bus: bus, verb: 0.12
      });
      tone(midi(chord[0] + (fifth ? 7 : 0)) * 2, t0, stepDur * 2, {
        type: 'triangle', vol: 0.016, attack: 0.01, bus: bus
      });
    }
    if (cfg.drum && inBar % 2 === 0) { // tambor grave / coração do chefão
      var strong = inBar === 0;
      tone(inBar === 4 ? 57 : 45, t0, 0.24, {
        type: 'sine', vol: (strong ? 0.21 : 0.13) * cfg.drum,
        slideTo: 33, attack: 0.004, bus: bus, verb: 0.2
      });
      if (inBar === 4) noise(t0, 0.13, { freq: 1900, filterType: 'highpass', vol: 0.028 * cfg.drum, bus: bus });
    }
    if (cfg.shaker && inBar % 2 === 1 && Math.random() < cfg.shaker) {
      noise(t0, 0.055, { freq: 6400, filterType: 'highpass', vol: 0.016, attack: 0.012, bus: bus });
    }
    // arpejo esparso do acorde (dedilhado)
    if (cfg.arp && inBar % 2 === 0 && Math.random() < cfg.arp) {
      var arpNote = chord[0] + 24 + chord[1][Math.floor(Math.random() * chord[1].length)];
      tone(midi(arpNote), t0 + stepDur * 0.5, stepDur * 2.2, {
        type: 'triangle', vol: 0.032, attack: 0.005, bus: bus,
        verb: cfg.verb || 0.4, echo: cfg.echo || 0.18, pan: Math.random() * 0.7 - 0.35
      });
    }
    // melodia: motivo do Elian em frases, senão passeio suave pela escala
    var strongStep = inBar % 2 === 0;
    if (deck.motifLeft > 0 && strongStep) {
      var deg = MOTIF[MOTIF.length - deck.motifLeft];
      deck.motifLeft--;
      deck.melodyDeg = Math.min(deg, cfg.scale.length - 1);
      playMelody(deck, cfg, t0, stepDur, 1.15);
    } else if (Math.random() < cfg.melody * (strongStep ? 1 : 0.5)) {
      if (bar % 8 === 6 && inBar === 0 && Math.random() < 0.55) {
        deck.motifLeft = MOTIF.length; // a cada ~8 compassos, o motivo volta
      } else {
        if (Math.random() < 0.72) {
          deck.melodyDeg += (Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.2 ? 2 : 1);
        } else {
          deck.melodyDeg = 2 + Math.floor(Math.random() * 4);
        }
        deck.melodyDeg = Math.max(0, Math.min(cfg.scale.length - 1, deck.melodyDeg));
        playMelody(deck, cfg, t0, stepDur, 1);
      }
    }
  }
  function playMelody(deck, cfg, t0, stepDur, volMul) {
    var note = cfg.root + 12 + cfg.scale[deck.melodyDeg];
    tone(midi(note), t0, stepDur * (cfg.pluck ? 1.7 : 3.4), {
      type: cfg.melType, vol: cfg.melVol * volMul,
      attack: cfg.pluck ? 0.004 : 0.032,
      filterFreq: cfg.melFilter || 3300, bus: deck.gain,
      detune: cfg.detune ? (Math.random() - 0.5) * cfg.detune : 0,
      vibrato: cfg.melType === 'sine' ? 4.6 : 0,
      verb: cfg.verb || 0.4, echo: cfg.echo || 0.2
    });
    if (deck.mood === 'noite' && Math.random() < 0.3) { // eco de sininho
      tone(midi(note + 12), t0 + stepDur * 1.5, stepDur * 2.4, {
        type: 'sine', vol: cfg.melVol * 0.38, attack: 0.005, bus: deck.gain, verb: 0.7
      });
    }
  }
  function startDeck(mood, fadeSecs) {
    deckFlip = 1 - deckFlip;
    var old = decks[deckFlip];
    if (old && old.scheduler) clearInterval(old.scheduler);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(1, ctx.currentTime + (fadeSecs || 1.6));
    gain.connect(musicBus);
    var deck = {
      mood: mood, gain: gain, step: 0, melodyDeg: 4, motifLeft: 0,
      nextNoteTime: ctx.currentTime + 0.09, scheduler: null
    };
    deck.scheduler = setInterval(function () {
      if (!ctx) return;
      var stepDur = 60 / MOODS[deck.mood].bpm / 2;
      while (deck.nextNoteTime < ctx.currentTime + 0.55) {
        try { scheduleStep(deck, deck.step, deck.nextNoteTime); } catch (e) { /* segue */ }
        deck.nextNoteTime += stepDur;
        deck.step++;
      }
    }, 170);
    decks[deckFlip] = deck;
    var previous = activeDeck;
    activeDeck = deck;
    if (previous && previous !== deck) { // crossfade: o antigo some e desliga
      previous.gain.gain.cancelScheduledValues(ctx.currentTime);
      previous.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, (fadeSecs || 1.6) / 3.2);
      setTimeout(function () {
        if (previous.scheduler) clearInterval(previous.scheduler);
        try { previous.gain.disconnect(); } catch (e) {}
      }, (fadeSecs || 1.6) * 1000 + 400);
    }
    return deck;
  }
  function music(mood) {
    if (mood && MOOD_ALIAS[mood]) mood = MOOD_ALIAS[mood];
    if (!mood || !MOODS[mood]) { // music(null) para a música com fade
      currentMood = null;
      if (ctx && activeDeck) {
        var prev = activeDeck;
        activeDeck = null;
        prev.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.45);
        setTimeout(function () {
          if (prev.scheduler) clearInterval(prev.scheduler);
          try { prev.gain.disconnect(); } catch (e) {}
        }, 1600);
      }
      return;
    }
    if (mood === currentMood && activeDeck) return;
    currentMood = mood;
    if (!ctx) return; // pendente até o primeiro gesto
    if (ctx.state === 'suspended') start();
    startDeck(mood, activeDeck ? 1.9 : 1.1);
  }

  /* ---------- ambiências em loop ---------- */
  var ambienceNodes = null, pendingAmbience = null, currentAmbience = null;
  function ambLoop(filterType, freq, q, vol, lfoFreq, lfoDepth) {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
    src.playbackRate.value = 0.7 + Math.random() * 0.5;
    var f = ctx.createBiquadFilter();
    f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    var g = ctx.createGain(); g.gain.value = vol;
    if (lfoFreq) {
      var lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = lfoFreq; lg.gain.value = lfoDepth;
      lfo.connect(lg); lg.connect(f.frequency);
      lfo.start();
      ambienceNodes.sources.push(lfo);
    }
    src.connect(f); f.connect(g); g.connect(ambienceNodes.gain);
    src.start(0, Math.random() * 1.5);
    ambienceNodes.sources.push(src);
    return g;
  }
  function startAmbience(name) {
    stopAmbience(0.7);
    currentAmbience = name;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.6);
    gain.connect(ambBus);
    ambienceNodes = { gain: gain, sources: [], timers: [] };
    var bus = gain;
    function every(minMs, maxMs, fn) {
      var timer = setInterval(function () {
        if (Math.random() < 0.75) { try { fn(); } catch (e) {} }
      }, minMs + Math.random() * (maxMs - minMs));
      ambienceNodes.timers.push(timer);
    }
    if (name === 'vento' || name === 'serra') {
      ambLoop('bandpass', 380, 1.5, 0.055, 0.07, 190);
      ambLoop('bandpass', 820, 2.4, 0.02, 0.11, 320);
    } else if (name === 'lareira' || name === 'casa') {
      ambLoop('lowpass', 420, 0.6, 0.05, 0.5, 90);
      every(90, 420, function () { // estalos da lenha
        noise(ctx.currentTime, 0.035, {
          freq: 1300 + Math.random() * 1900, filterType: 'bandpass', q: 7,
          vol: 0.028 + Math.random() * 0.05, bus: bus, pan: Math.random() * 0.8 - 0.4
        });
      });
    } else if (name === 'grilos' || name === 'noite') {
      ambLoop('bandpass', 300, 1.4, 0.026, 0.06, 130);
      every(700, 1900, function () { // grilo: trinados curtos
        var t0 = ctx.currentTime, base = 4200 + Math.random() * 700;
        for (var i = 0; i < 4; i++) {
          tone(base, t0 + i * 0.07, 0.045, {
            type: 'sine', vol: 0.011, attack: 0.008, bus: bus,
            pan: Math.random() * 1.4 - 0.7
          });
        }
      });
      every(9000, 20000, function () { // coruja distante
        var t0 = ctx.currentTime;
        tone(392, t0, 0.32, { type: 'sine', vol: 0.02, attack: 0.06, bus: bus, verb: 0.6, pan: -0.5 });
        tone(370, t0 + 0.42, 0.5, { type: 'sine', vol: 0.024, attack: 0.06, bus: bus, verb: 0.6, pan: -0.5 });
      });
    } else if (name === 'chuva') {
      ambLoop('lowpass', 1500, 0.4, 0.075, 0.13, 260);
      ambLoop('highpass', 4200, 0.5, 0.02, 0, 0);
      every(120, 700, function () { // gotas no telhado
        tone(900 + Math.random() * 900, ctx.currentTime, 0.07, {
          type: 'sine', vol: 0.014, slideTo: 500, bus: bus, pan: Math.random() * 1.6 - 0.8
        });
      });
    } else if (name === 'vila' || name === 'brumavale') {
      ambLoop('bandpass', 500, 1.2, 0.016, 0.08, 170);
      every(1400, 4200, function () { // passarinhos
        var t0 = ctx.currentTime, base = 2600 + Math.random() * 1500;
        var pan = Math.random() * 1.5 - 0.75;
        for (var i = 0; i < 3; i++) {
          tone(base * (1 + Math.random() * 0.24), t0 + i * 0.13, 0.09, {
            type: 'sine', vol: 0.02, attack: 0.01, slideTo: base * 1.18,
            bus: bus, pan: pan, verb: 0.3
          });
        }
      });
    } else if (name === 'limiar') {
      ambLoop('bandpass', 240, 2.2, 0.02, 0.045, 70);
      every(2600, 7000, function () { // gelo estalando longe
        var t0 = ctx.currentTime;
        noise(t0, 0.16, { freq: 3400, filterType: 'highpass', vol: 0.02, bus: bus, verb: 0.8 });
        tone(1560 + Math.random() * 700, t0 + 0.03, 0.5, {
          type: 'sine', vol: 0.012, bus: bus, verb: 0.9, echo: 0.4
        });
      });
    } else if (name === 'santuario') {
      ambLoop('bandpass', 340, 1.6, 0.03, 0.06, 120);
      every(5000, 11000, function () {
        bell(72 + [0, 4, 7, 11][Math.floor(Math.random() * 4)],
          ctx.currentTime, 3.2, 0.03, bus);
      });
      every(300, 1100, function () { // brasas da chama
        noise(ctx.currentTime, 0.04, {
          freq: 1700 + Math.random() * 1600, filterType: 'bandpass', q: 6,
          vol: 0.016 + Math.random() * 0.03, bus: bus
        });
      });
    }
  }
  function stopAmbience(fadeSecs) {
    if (!ambienceNodes) return;
    var nodes = ambienceNodes;
    ambienceNodes = null;
    if (ctx) {
      nodes.gain.gain.cancelScheduledValues(ctx.currentTime);
      nodes.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, (fadeSecs || 0.8) / 3);
    }
    nodes.timers.forEach(clearInterval);
    setTimeout(function () {
      nodes.sources.forEach(function (s) { try { s.stop(); } catch (e) {} });
      try { nodes.gain.disconnect(); } catch (e) {}
    }, (fadeSecs || 0.8) * 1000 + 300);
  }
  function ambience(name) {
    if (!name) {
      pendingAmbience = null; currentAmbience = null;
      if (ctx) stopAmbience(0.9);
      return;
    }
    name = String(name).toLowerCase();
    if (name === currentAmbience && ambienceNodes) return;
    pendingAmbience = name;
    if (!ctx) return;
    if (ctx.state === 'suspended') start();
    startAmbience(name);
  }

  /* ---------- vozes (blips por personagem) ---------- */
  var VOICES = {
    elian: { base: 660, type: 'triangle', vol: 0.042 },
    tomas: { base: 240, type: 'triangle', vol: 0.055 },
    marta: { base: 430, type: 'sine', vol: 0.05 },
    lucia: { base: 760, type: 'sine', vol: 0.04, verb: 0.65 },
    piu: { base: 2400, type: 'sine', vol: 0.03 },
    chamador: { base: 130, type: 'sawtooth', vol: 0.06 }
  };
  function voice(who, opts) {
    opts = opts || {};
    if (!ctx || ctx.state !== 'running') return;
    who = String(who || 'elian').toLowerCase()
      .replace('tomás', 'tomas').replace('lúcia', 'lucia');
    var v = VOICES[who] || VOICES.elian;
    var now = performance.now();
    if (now - lastBlip < 34 && !opts.force) return; // não empilha no typewriter
    lastBlip = now;
    var t = ctx.currentTime + 0.01;
    try {
      if (who === 'chamador') { sfxChamadorVoice(t, opts); return; }
      if (who === 'piu') {
        tone(v.base * (0.94 + Math.random() * 0.14), t, 0.09, {
          type: 'sine', vol: v.vol, slideTo: v.base * 1.22, attack: 0.008
        });
        return;
      }
      tone(v.base * (0.92 + Math.random() * 0.17), t, 0.065, {
        type: v.type, vol: v.vol, attack: 0.006,
        filterFreq: 2400, verb: v.verb || 0.12
      });
      tone(v.base * 2.02, t, 0.04, { type: 'sine', vol: v.vol * 0.28, attack: 0.004 });
    } catch (e) { /* áudio nunca derruba o jogo */ }
  }
  // voz distorcida do Chamador: saw grave + formantes + desafinação dupla
  function sfxChamadorVoice(t, opts) {
    opts = opts || {};
    var dur = opts.dur || 0.85;
    var base = opts.base || 104;
    [0, 7, -11].forEach(function (det, i) {
      tone(base * (i === 2 ? 2.02 : 1), t, dur, {
        type: 'sawtooth', vol: i === 0 ? 0.075 : 0.038,
        detune: det, attack: 0.09, slideTo: base * 0.82,
        filterFreq: 620, filterTo: 340, q: 2.2,
        vibrato: 5.4, vibratoDepth: 0.035, verb: 0.85, echo: 0.3
      });
    });
    // formantes vocálicos varrendo (parece fala sem palavras)
    [520, 940, 1480].forEach(function (f, i) {
      noise(t, dur, {
        freq: f, freqTo: f * (i % 2 ? 0.72 : 1.3), filterType: 'bandpass',
        q: 9, vol: 0.028 - i * 0.006, attack: 0.14, verb: 0.7
      });
    });
    tone(base / 2, t, dur, { type: 'sine', vol: 0.09, attack: 0.06, slideTo: base * 0.41 });
  }

  /* ---------- efeitos sonoros ---------- */
  function sfx(name, opts) {
    opts = opts || {};
    if (!ctx || ctx.state !== 'running') return;
    var t = ctx.currentTime + 0.01;
    var vol = opts.vol == null ? 1 : opts.vol;
    var pitch = opts.pitch || 1;
    try {
      switch (String(name || '').toLowerCase()) {
        case 'passo': case 'passos': {
          stepSide = -stepSide;
          var surface = opts.surface || 'terra';
          var run = !!opts.run;
          var pan = stepSide * 0.22;
          var vary = 0.9 + Math.random() * 0.22;
          if (surface === 'madeira') {
            noise(t, 0.07, { freq: 760 * vary, vol: 0.045 * vol, attack: 0.003, pan: pan });
            tone((run ? 132 : 112) * vary, t, 0.09, {
              type: 'triangle', vol: 0.05 * vol, slideTo: 68, pan: pan
            });
          } else if (surface === 'pedra') {
            noise(t, 0.06, { freq: 2100 * vary, filterType: 'bandpass', q: 1.6, vol: 0.04 * vol, pan: pan });
            tone(96 * vary, t, 0.06, { vol: 0.035 * vol, slideTo: 58, pan: pan });
          } else if (surface === 'neve') {
            noise(t, 0.13, { freq: 950 * vary, vol: 0.05 * vol, attack: 0.02, pan: pan });
            noise(t + 0.03, 0.09, { freq: 2600, filterType: 'highpass', vol: 0.018 * vol, pan: pan });
          } else if (surface === 'grama') {
            noise(t, 0.11, { freq: 1500 * vary, filterType: 'bandpass', q: 0.9, vol: 0.034 * vol, attack: 0.015, pan: pan });
          } else { // terra
            noise(t, 0.09, { freq: (stepSide > 0 ? 430 : 350) * vary, vol: 0.052 * vol, attack: 0.004, pan: pan });
            tone((stepSide > 0 ? 92 : 82) * vary, t, 0.07, { vol: 0.03 * vol, slideTo: 55, pan: pan });
          }
          break;
        }
        case 'pulo': case 'salto':
          tone(290 * pitch, t, 0.26, { type: 'sine', vol: 0.085 * vol, slideTo: 660 * pitch, attack: 0.02 });
          noise(t, 0.17, { freq: 850, freqTo: 1900, filterType: 'bandpass', q: 2, vol: 0.02 * vol });
          break;
        case 'pouso': case 'queda':
          tone(104 * pitch, t, 0.16, { vol: 0.13 * vol, slideTo: 52, attack: 0.004 });
          noise(t, 0.14, { freq: 520, vol: 0.075 * vol, attack: 0.005 });
          noise(t + 0.02, 0.2, { freq: 1500, filterType: 'bandpass', q: 1.2, vol: 0.02 * vol, attack: 0.03 });
          break;
        case 'dialogo': case 'blip':
          voice(opts.who || 'elian', opts);
          break;
        case 'item':
          bell(88, t, 0.7, 0.07 * vol);
          bell(95, t + 0.11, 0.95, 0.07 * vol);
          break;
        case 'item-raro': case 'memoria':
          [76, 81, 88, 93, 100].forEach(function (n, i) {
            bell(n, t + i * 0.13, 1.3, 0.055 * vol);
          });
          tone(midi(64), t, 1.4, { type: 'triangle', vol: 0.04 * vol, attack: 0.2, verb: 0.6 });
          break;
        case 'golpe': // corte de luz no ar + impacto grave
          noise(t, 0.19, { freq: 2800, freqTo: 480, filterType: 'bandpass', q: 3.2, vol: 0.115 * vol });
          tone(920 * pitch, t, 0.15, { type: 'triangle', vol: 0.042 * vol, slideTo: 320 });
          tone(150, t + 0.05, 0.16, { vol: 0.07 * vol, slideTo: 62, attack: 0.004 });
          break;
        case 'golpe-forte':
          noise(t, 0.26, { freq: 3200, freqTo: 380, filterType: 'bandpass', q: 2.6, vol: 0.14 * vol });
          tone(120, t + 0.06, 0.3, { vol: 0.16 * vol, slideTo: 44, attack: 0.004 });
          noise(t + 0.06, 0.3, { freq: 640, vol: 0.1 * vol });
          break;
        case 'dano':
          tone(148 * pitch, t, 0.28, { type: 'sawtooth', vol: 0.1 * vol, slideTo: 62, filterFreq: 720 });
          noise(t, 0.2, { freq: 520, vol: 0.09 * vol });
          tone(392, t, 0.18, { type: 'square', vol: 0.025 * vol, slideTo: 311, filterFreq: 1600 });
          break;
        case 'fagulha': // whoosh + arpejo cintilante com eco
          noise(t, 0.3, { freq: 700, freqTo: 4600, filterType: 'bandpass', q: 2.4, vol: 0.085 * vol, attack: 0.03, pan: opts.pan || 0 });
          [0, 7, 12, 19].forEach(function (iv, i) {
            tone(midi(81 + iv) * pitch, t + i * 0.042, 0.32, {
              type: 'sine', vol: 0.066 * vol, attack: 0.004, echo: 0.3, verb: 0.3
            });
          });
          noise(t, 0.22, { freq: 4400, filterType: 'highpass', vol: 0.022 * vol });
          break;
        case 'fagulha-impacto': case 'acerto':
          noise(t, 0.16, { freq: 3400, freqTo: 900, filterType: 'bandpass', q: 1.8, vol: 0.1 * vol });
          tone(210, t, 0.14, { vol: 0.1 * vol, slideTo: 84, attack: 0.003 });
          [0, 12, 19].forEach(function (iv, i) {
            tone(midi(88 + iv), t + i * 0.03, 0.26, { type: 'sine', vol: 0.045 * vol, echo: 0.25 });
          });
          break;
        case 'clarao': case 'clarão':
          noise(t, 0.85, { freq: 280, freqTo: 3600, filterType: 'bandpass', q: 1.3, vol: 0.15 * vol, attack: 0.05, verb: 0.5 });
          tone(64, t, 0.9, { vol: 0.16 * vol, slideTo: 38, attack: 0.03 });
          [69, 76, 81, 88].forEach(function (n, i) {
            tone(midi(n), t + i * 0.075, 1.0, {
              type: i < 2 ? 'triangle' : 'sine', vol: 0.085 * vol,
              attack: 0.04, verb: 0.65, echo: 0.25
            });
          });
          bell(93, t + 0.18, 1.6, 0.05 * vol);
          break;
        case 'chama': case 'reacender': case 'lanterna-acender':
          noise(t, 0.95, { freq: 230, freqTo: 920, vol: 0.105 * vol, attack: 0.22, verb: 0.3 });
          for (var ci = 0; ci < 8; ci++) {
            noise(t + 0.1 + Math.random() * 0.75, 0.03, {
              freq: 1600 + Math.random() * 1900, filterType: 'bandpass', q: 6,
              vol: 0.05 * vol, pan: Math.random() * 0.9 - 0.45
            });
          }
          tone(midi(76), t + 0.32, 0.8, { type: 'sine', vol: 0.05 * vol, attack: 0.16, verb: 0.5 });
          bell(88, t + 0.42, 1.1, 0.035 * vol);
          break;
        case 'apagar': case 'lanterna-apagar':
          noise(t, 0.55, { freq: 1500, freqTo: 240, filterType: 'bandpass', q: 1.6, vol: 0.09 * vol, attack: 0.02 });
          tone(midi(81), t, 0.6, { type: 'sine', vol: 0.05 * vol, slideTo: midi(64), verb: 0.5 });
          break;
        case 'porta': case 'porta-abrir':
          tone(116 * pitch, t, 0.58, {
            type: 'sawtooth', vol: 0.042 * vol, slideTo: 172 * pitch,
            filterFreq: 620, vibrato: 9, vibratoDepth: 0.03
          });
          noise(t, 0.52, { freq: 720, filterType: 'bandpass', q: 4, vol: 0.028 * vol, attack: 0.08 });
          tone(72, t + 0.54, 0.18, { vol: 0.115 * vol, slideTo: 44 });
          break;
        case 'porta-fechar':
          tone(150 * pitch, t, 0.3, { type: 'sawtooth', vol: 0.035 * vol, slideTo: 104, filterFreq: 560 });
          tone(66, t + 0.28, 0.24, { vol: 0.16 * vol, slideTo: 40, attack: 0.003 });
          noise(t + 0.28, 0.16, { freq: 480, vol: 0.07 * vol });
          break;
        case 'chave': case 'destrancar':
          noise(t, 0.05, { freq: 3200, filterType: 'bandpass', q: 8, vol: 0.05 * vol });
          noise(t + 0.09, 0.06, { freq: 2400, filterType: 'bandpass', q: 8, vol: 0.06 * vol });
          tone(1180, t + 0.16, 0.14, { type: 'triangle', vol: 0.04 * vol, slideTo: 1560 });
          break;
        case 'disco': case 'disco-girar': case 'pedra': // pedra girando com catraca
          noise(t, 0.5, { freq: 340, freqTo: 520, filterType: 'bandpass', q: 2.2, vol: 0.075 * vol, attack: 0.05 });
          for (var di = 0; di < 7; di++) {
            noise(t + di * 0.07, 0.03, {
              freq: 1500 + di * 130, filterType: 'bandpass', q: 7, vol: 0.04 * vol
            });
          }
          tone(88, t, 0.5, { vol: 0.06 * vol, slideTo: 64 });
          break;
        case 'puzzle-ok': case 'marca':
          bell(84, t, 1.2, 0.065 * vol);
          bell(91, t + 0.14, 1.5, 0.06 * vol);
          tone(midi(60), t, 1.1, { type: 'triangle', vol: 0.045 * vol, attack: 0.08, verb: 0.6 });
          break;
        case 'voz-chamador': case 'chamador': case 'rugido':
          duck(0.32, (opts.dur || 0.85) + 0.7);
          sfxChamadorVoice(t, opts);
          break;
        case 'sussurro':
          [700, 1150, 1750].forEach(function (f, i) {
            noise(t + i * 0.05, 0.8, {
              freq: f, freqTo: f * (i % 2 ? 1.35 : 0.7), filterType: 'bandpass',
              q: 10, vol: 0.03 * vol, attack: 0.22, verb: 0.8,
              pan: (i - 1) * 0.55
            });
          });
          break;
        case 'invocacao': case 'invocar':
          noise(t, 1.1, { freq: 2400, freqTo: 300, filterType: 'bandpass', q: 2.6, vol: 0.09 * vol, attack: 0.55, verb: 0.7 });
          tone(98, t + 0.35, 0.9, { type: 'sawtooth', vol: 0.05 * vol, slideTo: 196, filterFreq: 700, verb: 0.6 });
          tone(104, t + 0.35, 0.9, { type: 'sawtooth', vol: 0.04 * vol, slideTo: 208, filterFreq: 700, verb: 0.6 });
          break;
        case 'dissolucao': case 'sombra-morte': case 'dano-sombra':
          noise(t, 0.8, { freq: 2600, freqTo: 420, filterType: 'bandpass', q: 2.2, vol: 0.1 * vol, attack: 0.04, verb: 0.6 });
          tone(880 * pitch, t, 0.7, {
            type: 'sawtooth', vol: 0.045 * vol, slideTo: 130,
            filterFreq: 1800, filterTo: 420, vibrato: 13, vibratoDepth: 0.05, verb: 0.6
          });
          for (var si = 0; si < 6; si++) {
            tone(midi(88 - si * 3), t + si * 0.07, 0.3, {
              type: 'sine', vol: 0.03 * vol, echo: 0.35, pan: Math.random() - 0.5
            });
          }
          break;
        case 'escudo':
          tone(520, t, 0.4, { type: 'triangle', vol: 0.06 * vol, slideTo: 780, verb: 0.5 });
          noise(t, 0.35, { freq: 2200, filterType: 'bandpass', q: 3, vol: 0.04 * vol, attack: 0.06 });
          break;
        case 'piu': case 'passaros': case 'pássaros':
          voice('piu', opts);
          if (opts.double) setTimeout(function () { voice('piu', { force: true }); }, 150);
          break;
        case 'trovao': case 'cavalinho': // madeira rangendo + batidinha
          tone(196, t, 0.34, {
            type: 'sawtooth', vol: 0.028 * vol, slideTo: 248,
            filterFreq: 840, vibrato: 7, vibratoDepth: 0.025
          });
          noise(t + 0.3, 0.05, { freq: 900, filterType: 'bandpass', q: 4, vol: 0.045 * vol });
          tone(140, t + 0.3, 0.1, { type: 'triangle', vol: 0.05 * vol, slideTo: 92 });
          break;
        case 'comer': case 'broa':
          for (var bi = 0; bi < 3; bi++) {
            noise(t + bi * 0.17, 0.09, {
              freq: 620 + Math.random() * 300, filterType: 'bandpass', q: 1.4,
              vol: 0.05 * vol, attack: 0.02
            });
          }
          break;
        case 'coracao': case 'batimento':
          tone(58, t, 0.16, { vol: 0.2 * vol, slideTo: 40, attack: 0.006 });
          tone(54, t + 0.24, 0.14, { vol: 0.15 * vol, slideTo: 38, attack: 0.006 });
          break;
        case 'vento-rajada': case 'vento': case 'agua': case 'água':
          noise(t, 1.5, { freq: 360, freqTo: 880, filterType: 'bandpass', q: 1.5, vol: 0.11 * vol, attack: 0.45 });
          noise(t + 0.2, 1.2, { freq: 900, freqTo: 1500, filterType: 'bandpass', q: 2.4, vol: 0.04 * vol, attack: 0.4 });
          break;
        case 'tempestade': case 'trovao-ceu':
          noise(t, 2.4, { freq: 140, freqTo: 60, vol: 0.17 * vol, attack: 0.25, verb: 0.5 });
          noise(t + 0.08, 0.5, { freq: 2600, filterType: 'highpass', vol: 0.05 * vol, attack: 0.01 });
          break;
        case 'morte':
          [64, 60, 57, 52].forEach(function (n, i) {
            tone(midi(n), t + i * 0.36, 1.0, {
              type: 'triangle', vol: 0.1 * vol, attack: 0.01, verb: 0.7, echo: 0.2
            });
          });
          noise(t, 1.8, { freq: 380, freqTo: 110, vol: 0.05 * vol, attack: 0.3 });
          break;
        case 'vitoria': case 'vitória':
          [72, 76, 79, 84].forEach(function (n, i) {
            tone(midi(n), t + i * 0.13, 0.7, { type: 'triangle', vol: 0.11 * vol, attack: 0.008, verb: 0.45 });
            tone(midi(n - 12), t + i * 0.13, 0.7, { type: 'sine', vol: 0.06 * vol, attack: 0.008 });
          });
          bell(88, t + 0.56, 1.6, 0.07 * vol);
          noise(t + 0.5, 0.9, { freq: 5400, filterType: 'highpass', vol: 0.02 * vol, attack: 0.1 });
          break;
        case 'sino':
          bell(79, t, 2.2, 0.09 * vol);
          break;
        case 'sino-grave':
          bell(55, t, 3.4, 0.12 * vol);
          bell(62, t + 0.04, 2.4, 0.05 * vol);
          break;
        case 'clique':
          tone(980 * pitch, t, 0.05, { type: 'triangle', vol: 0.05 * vol, attack: 0.003 });
          break;
        case 'confirmar':
          tone(midi(76), t, 0.14, { type: 'triangle', vol: 0.06 * vol });
          tone(midi(83), t + 0.08, 0.22, { type: 'triangle', vol: 0.06 * vol, verb: 0.3 });
          break;
        case 'cancelar':
          tone(midi(71), t, 0.14, { type: 'triangle', vol: 0.055 * vol });
          tone(midi(64), t + 0.08, 0.2, { type: 'triangle', vol: 0.055 * vol });
          break;
        default:
          break; // nome desconhecido: ignora em silêncio
      }
    } catch (e) { /* áudio nunca derruba o jogo */ }
  }
  function stinger(name) {
    if (!ctx || ctx.state !== 'running') return;
    var t = ctx.currentTime + 0.01;
    try {
      if (name === 'revelacao' || name === 'revelação') {
        duck(0.4, 2.2);
        [57, 64, 69, 76].forEach(function (n, i) {
          tone(midi(n), t + i * 0.16, 1.8, {
            type: 'triangle', vol: 0.075, attack: 0.3, verb: 0.8, echo: 0.2
          });
        });
        bell(88, t + 0.55, 2.2, 0.055);
      } else if (name === 'perigo') {
        duck(0.45, 1.6);
        [40, 41].forEach(function (n) {
          tone(midi(n), t, 1.3, {
            type: 'sawtooth', vol: 0.07, attack: 0.05,
            filterFreq: 900, filterTo: 380, verb: 0.6
          });
        });
        tone(52, t, 1.1, { vol: 0.16, slideTo: 36, attack: 0.01 });
      } else if (name === 'memoria' || name === 'memória') {
        sfx('memoria');
      } else if (name === 'amanhecer') {
        [65, 69, 72, 77, 84].forEach(function (n, i) {
          tone(midi(n), t + i * 0.22, 2.0, {
            type: 'triangle', vol: 0.07, attack: 0.35, verb: 0.75
          });
        });
        bell(89, t + 0.9, 2.4, 0.05);
      }
    } catch (e) { /* ok */ }
  }

  window.GameAudio = {
    start: start,
    music: music,
    sfx: sfx,
    voice: voice,
    ambience: ambience,
    stinger: stinger,
    duck: duck,
    toggleMute: toggleMute,
    setVolume: setVolume,
    setMusicVolume: setMusicVolume,
    setSfxVolume: setSfxVolume,
    get muted() { return muted; },
    get volume() { return volume; },
    get mood() { return currentMood; },
    get ambienceName() { return currentAmbience; }
  };
})();
