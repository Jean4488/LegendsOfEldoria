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
  return {
    unlock() {
      try {
        context ??= new (window.AudioContext || window.webkitAudioContext)();
        if (context.state === 'suspended') context.resume().catch(() => {});
      } catch {}
    },
    tick(time, real, room, dawn) {
      if (dawn && room === 0 && time > nextBird) {
        nextBird = time + 3;
        note(1470, 1720, 0.24, 0.018);
      }
      if (real && room === 0 && time > nextBird) {
        nextBird = time + 2.8;
        note(1950, 2740, 0.14, 0.065);
        note(2610, 1850, 0.21, 0.04, 'sine', 0.17);
      }
      if (real && room === 1 && time > nextFire) {
        nextFire = time + 0.85;
        note(220, 80, 0.055, 0.025, 'triangle');
      }
    },
    call() {
      note(311, 330, 1.3, 0.08);
      note(466, 440, 1.1, 0.045, 'sine', 0.38);
    },
    quiet() {
      if (context?.state === 'running') context.suspend().catch(() => {});
    },
    close() {
      if (context) context.close().catch(() => {});
    },
  };
}
