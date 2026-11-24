(() => {
    'use strict';
    const canvas = document.querySelector('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    const curtain = document.querySelector('#curtain');
    const play = document.querySelector('#play');
    const mute = document.querySelector('#mute');
    const subtitle = document.querySelector('#subtitle');
    const skip = document.querySelector('#skip');
    const images = new Map();
    const tracks = [];
    let running = false, disposed = false, muted = false;
    let time = 0, scene = -1, frame = 0, previous = 0, lastPaint = 0;
    let master = null, mediaTime = -1, lastAdvance = 0;
    if (!ctx) {
        play.textContent = 'Canvas indisponível. Use Pular para entrar na fase.';
        return;
    }

    function audio(path, volume) {
        if (!path) return null;
        const el = new Audio();
        el.preload = 'auto';
        el.volume = volume;
        const track = { el, failed: false };
        el.addEventListener('error', () => { track.failed = true; });
        el.src = path;
        tracks.push(track);
        return track;
    }
    let musicVolume = .7;
    try {
        const saved = localStorage.getItem('eldoria_music');
        if (saved !== null && Number.isFinite(Number(saved))) {
            musicVolume = Math.max(0, Math.min(1, Number(saved)/100));
        }
    } catch { /* O filme também roda com armazenamento bloqueado. */ }
    const score = audio(opening.score, musicVolume);
    const voice = audio(opening.narration, 1);

    function load(index) {
        if (!opening.scenes[index] || images.has(index)) return;
        const img = new Image();
        const entry = { img, ready: false };
        images.set(index, entry);
        img.decoding = 'async';
        img.onload = async () => {
            try {
                if (img.decode) await img.decode();
                entry.ready = true;
            } catch { /* Mantém o cenário procedural de reserva. */ }
            if (!disposed && !running) paint();
            if (!index) enable();
        };
        img.onerror = () => { if (!index) enable(); };
        img.src = opening.scenes[index].art;
    }
    function release(entry) {
        entry.img.onload = entry.img.onerror = null;
        entry.img.removeAttribute('src');
    }
    function paint() {
        let i = 0;
        while (opening.scenes[i+1] && time >= opening.scenes[i+1].start) i++;
        if (scene !== i) {
            scene = i;
            for (const [k, entry] of images) {
                if (k < i || k > i+1) { release(entry); images.delete(k); }
            }
            load(i);
            if (running) load(i+1);
        }
        const entry = images.get(i);
        film(ctx, canvas, i, running || time ? time-opening.scenes[i].start : 2,
            entry?.ready ? entry.img : null);
        const cue = opening.cues.find(([from,to]) => time >= from && time < to);
        const card = opening.intertitles.find(([from,to]) => time >= from && time < to);
        subtitle.classList.toggle('intertitle', Boolean(card));
        const text = cue?.[2] || card?.[2] || '';
        if (subtitle.textContent !== text) subtitle.textContent = text;
    }
    function resize() {
        const scale = Math.min(devicePixelRatio || 1, 1280/innerWidth, 720/innerHeight);
        canvas.width = Math.max(1, Math.round(innerWidth*scale));
        canvas.height = Math.max(1, Math.round(innerHeight*scale));
        paint();
    }
    function enable() {
        if (disposed || running || time) return;
        play.disabled = false;
        play.textContent = 'Assistir à abertura';
    }
    function dispose() {
        if (disposed) return;
        disposed = true;
        running = false;
        cancelAnimationFrame(frame);
        clearTimeout(prepareTimeout);
        for (const {el} of tracks) { el.pause(); el.removeAttribute('src'); el.load(); }
        for (const entry of images.values()) release(entry);
        images.clear();
        window.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', visibility);
        canvas.width = canvas.height = 1;
    }
    function finish() {
        dispose();
        location.replace(skip.href);
    }
    function align(track, target) {
        const el = track.el;
        const drift = target-el.currentTime;
        if (Math.abs(drift) <= .12) {
            if (el.playbackRate !== 1) el.playbackRate = 1;
            return;
        }
        // O http.server do Termux pode não aceitar pedidos HTTP Range.
        const ranges = el.seekable;
        for (let i = 0; i < ranges.length; i++) {
            if (target >= ranges.start(i) && target < ranges.end(i)) {
                el.currentTime = target;
                return;
            }
        }
        el.playbackRate = drift > 0 ? 1.06 : .94;
    }
    function tick(now) {
        if (!running) return;
        const delta = Math.max(0,(now-previous)/1000);
        previous = now;
        if (master && !master.failed && !master.el.ended) {
            const sample = master.el.currentTime;
            if (sample !== mediaTime) { lastAdvance = now; mediaTime = sample; }
            if (now-lastAdvance < 2400) {
                time = Math.max(time,sample);
            } else {
                // Uma faixa travada não pode aprisionar legendas nem o jogador.
                master.failed = true;
                master.el.pause();
                master = null;
            }
        } else { master = null; }
        if (!master) time += delta;
        if (time >= opening.duration) { finish(); return; }
        if (now-lastPaint >= 1000/30-1) {
            lastPaint = now;
            if (voice && master === voice && score && !score.failed && score.el.readyState >= 2) align(score, time);
            paint();
        }
        frame = requestAnimationFrame(tick);
    }
    function start() {
        if (disposed || running) return;
        running = true;
        curtain.hidden = true;
        load(scene+1);
        previous = lastAdvance = performance.now();
        mediaTime = -1;
        master = voice && !voice.failed ? voice : score;
        // Ambas as chamadas ocorrem diretamente no gesto, inclusive após voltar à aba.
        for (const track of tracks) {
            if (track.failed) continue;
            if (time && track !== master) align(track, time);
            track.el.play().catch(() => { if (running) track.failed = true; });
        }
        frame = requestAnimationFrame(tick);
    }
    function visibility() {
        if (!document.hidden || !running) return;
        running = false;
        cancelAnimationFrame(frame);
        tracks.forEach(({el}) => el.pause());
        curtain.hidden = false;
        play.disabled = false;
        play.textContent = 'Retomar abertura';
    }
    play.addEventListener('click', start);
    mute.addEventListener('click', () => {
        muted = !muted;
        tracks.forEach(({el}) => { el.muted = muted; });
        mute.textContent = muted ? 'Ativar som' : 'Silenciar';
        mute.setAttribute('aria-pressed', String(muted));
    });
    skip.addEventListener('click', event => { event.preventDefault(); finish(); });
    window.addEventListener('pagehide', dispose, {once:true});
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', visibility);
    const prepareTimeout = setTimeout(enable, 3000);
    resize();
})();
