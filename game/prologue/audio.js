// Paisagem sonora original, síntese local. O contexto nasce no primeiro gesto.
function houseAudio(volume) {
  let context,
    nextBird = 0,
    nextFire = 0;
  function note(from, to, duration, level, type = 'sine', delay = 0) {
    if (!context || context.state !== 'running' || !volume) return;
    const osc = context.createOscillator(),
      gain = context.createGain();
    const at = context.currentTime + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * volume), at + duration * 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(at);
    osc.stop(at + duration + 0.01);
  }
  let grain,
    scene = '',
    ambience;
  const beds = {};
  function ambient(name) {
    if (!context || name === scene) return;
    scene = name;
    ambience?.pause();
    ambience = null;
    if (!name || !volume) return;
    ambience = beds[name] ??= new Audio('audio/' + name + '.mp3');
    ambience.loop = true;
    ambience.volume = 0.55 * volume;
    ambience.play().catch(() => {});
  }
  function rustle(duration, frequency, level) {
    if (!context || context.state !== 'running' || !volume) return;
    if (!grain) {
      grain = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = grain.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const source = context.createBufferSource(),
      filter = context.createBiquadFilter(),
      gain = context.createGain();
    source.buffer = grain;
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    gain.gain.setValueAtTime(level * volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    source.start(0, Math.random() * 0.4, duration);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }
  return {
    step(outside) {
      rustle(0.12, outside ? 1500 : 460, 0.24);
      if (!outside) note(115, 65, 0.1, 0.055, 'triangle');
    },
    object(id) {
      if (id === 'door' || id === 'home') {
        rustle(0.32, 720, 0.23);
        note(210, 96, 0.24, 0.04, 'sawtooth');
      } else if (['marks', 'well', 'table'].includes(id)) note(790, 570, 0.34, 0.07, 'triangle');
      else rustle(0.1, 1600, 0.14);
    },
    unlock() {
      try {
        context ??= new (window.AudioContext || window.webkitAudioContext)();
        if (ambience?.paused) ambience.play().catch(() => {});
        if (context.state === 'suspended') context.resume().catch(() => {});
      } catch {}
    },
    tick(time, real, room, dawn) {
      ambient(real && room === 3 ? 'largo' : real && room === 1 ? 'brasas' : '');
      if (dawn && room === 0 && time > nextBird) {
        nextBird = time + 3;
        note(1470, 1720, 0.24, 0.018);
      }
      if (real && (room === 0 || room === 3) && time > nextBird) {
        nextBird = time + 2.8;
        note(1950, 2740, 0.14, 0.065);
        note(2610, 1850, 0.21, 0.04, 'sine', 0.17);
      }
      if (real && room === 1 && time > nextFire) {
        nextFire = time + 0.15 + Math.random() * 0.62;
        rustle(0.12, 2400, 0.14);
        note(220, 80, 0.055, 0.025, 'triangle');
      }
    },
    call() {
      note(311, 330, 1.3, 0.08);
      note(466, 440, 1.1, 0.045, 'sine', 0.38);
    },
    quiet() {
      ambient('');
      if (context?.state === 'running') context.suspend().catch(() => {});
    },
    close() {
      ambient('');
      for (const el of Object.values(beds)) {
        el.removeAttribute('src');
        el.load();
      }
      if (context) context.close().catch(() => {});
    },
  };
}
