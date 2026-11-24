(() => {
    'use strict';
    const canvas = document.querySelector('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    const curtain = document.querySelector('#curtain');
    const play = document.querySelector('#play');
    const status = document.querySelector('#art-status');
    const mute = document.querySelector('#mute');
    const subtitle = document.querySelector('#subtitle');
    const skip = document.querySelector('#skip');
    let inset;
    // Os WebP comprimidos chegam junto com a página. Só as tomadas em uso viram imagens.
    function readPackedArt() {
        const pack = document.getElementById('artes-locais');
        if (!pack) return {};
        try {
            return JSON.parse(pack.textContent);
        } catch (error) {
            console.warn('[Eldoria] Pacote ilegível. Usando os arquivos WebP.', error);
            return {};
        } finally {
            pack.remove();
        }
    }
    const art = readPackedArt();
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

    function load(index, retry = false) {
        const shot = opening.scenes[index];
        if (!shot || images.has(index)) return;
        const assets = {img: shot.art, cast: shot.cast};
        const pending = new Set(Object.values(assets).filter(Boolean));
        const entry = { ready: false, error: '', pending };
        images.set(index, entry);
        function fail(path, reason) {
            if (disposed || images.get(index) !== entry || entry.error) return;
            clearTimeout(entry.timer);
            entry.error = path + ' (' + reason + ')';
            console.error('[Eldoria] Cena ' + (index+1), entry.error);
            if (index === scene) paint();
        }

        for (const [layer,path] of Object.entries(assets)) {
            if (!path) continue;
            const img = new Image();
            entry[layer] = img;
            img.onload = () => {
                if (disposed || images.get(index) !== entry) return;
                try {
                    if (!img.naturalWidth || !img.naturalHeight) throw Error();
                    // onload + desenho real também funcionam em WebViews sem decode().
                    const sample = document.createElement('canvas');
                    sample.width = 32;
                    sample.height = 18;
                    const brush = sample.getContext('2d');
                    if (layer === 'img') {
                        brush.scale(32/960,18/540);
                        for (const plane of shot.planes) drawPlane(brush,img,plane);
                        entry.atmosphere = sample;
                    } else brush.drawImage(img,0,0,32,18);
                } catch {
                    fail(path, 'imagem ilegível');
                    return;
                }
                pending.delete(path);
                if (pending.size) return;
                clearTimeout(entry.timer);
                entry.error = '';
                entry.ready = true;
                if (index === scene && !running) paint();
            };
            const url = new URL(path, document.baseURI);
            if (retry && /^https?:$/.test(url.protocol)) url.searchParams.set('retry', Date.now());
            let embedded = Boolean(art[path]);
            img.onerror = () => {
                if (disposed || images.get(index) !== entry) return;
                if (embedded) {
                    embedded = false;
                    img.src = url.href;
                } else {
                    fail(path, 'arquivo ausente ou inválido');
                }
            };
            img.src = embedded ? 'data:image/webp;base64,' + art[path] : url.href;
        }
    }
    function release(entry) {
        clearTimeout(entry.timer);
        for (const img of [entry.img, entry.cast]) {
            if (!img) continue;
            img.onload = img.onerror = null;
            img.removeAttribute('src');
        }
    }
    function paint() {
        let i = 0;
        while (opening.scenes[i+1] && time >= opening.scenes[i+1].start) i++;
        if (scene !== i) {
            scene = i;
            // Na ruptura, o centro superior fica acima da fenda. Na vila, a chaminé fica à direita.
            canvas.parentElement.dataset.shot = String(i+1);
            for (const [k, entry] of images) {
                if (k < i || k > i+1) { release(entry); images.delete(k); }
            }
            load(i);
            if (running) load(i+1);
        }
        const entry = images.get(i);
        if (!entry.ready) {
            // O prazo é da cena em exibição. A antecipação não consome o tempo de espera.
            if (!entry.error && !entry.timer) {
                entry.timer = setTimeout(() => {
                    if (disposed || images.get(i) !== entry || entry.ready) return;
                    entry.error = [...entry.pending][0] + ' (sem resposta)';
                    paint();
                }, 15000);
            }
            if (running) {
                running = false;
                cancelAnimationFrame(frame);
                tracks.forEach(({el}) => el.pause());
            }
            curtain.hidden = false;
            subtitle.textContent = '';
            status.textContent = entry.error ? 'Falha na cena ' + (i+1) + ': ' + entry.error : '';
            play.disabled = !entry.error;
            play.textContent = entry.error ? 'Tentar novamente' : 'Carregando a cena ' + (i+1) + '…';
            return;
        }
        if (!running) {
            status.textContent = '';
            play.disabled = false;
            play.textContent = time ? 'Retomar abertura' : 'Assistir à abertura';
        }
        film(ctx, canvas, i, running || time ? time-opening.scenes[i].start : 2,
            entry.img, inset, entry);
        const cue = opening.cues.find(([from,to]) => time >= from && time < to);
        const card = opening.intertitles.find(([from,to]) => time >= from && time < to);
        subtitle.classList.toggle('intertitle', Boolean(card));
        const text = cue?.[2] || card?.[2] || '';
        if (subtitle.textContent !== text) subtitle.textContent = text;
    }
    function captionReserve() {
        // Só ao redimensionar. Mede a fala mais larga em cada fonte, inclusive com recortes.
        const original = subtitle.textContent;
        const wasCard = subtitle.classList.contains('intertitle');
        let reserve = 0;
        for (const group of [opening.cues, opening.intertitles]) {
            subtitle.classList.toggle('intertitle', group === opening.intertitles);
            const style = getComputedStyle(subtitle);
            ctx.font = style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
            let longest = '', width = 0;
            for (const [,,text] of group) {
                const measured = ctx.measureText(text).width;
                if (measured > width) { longest = text; width = measured; }
            }
            subtitle.textContent = longest;
            reserve = Math.max(reserve, subtitle.offsetHeight + parseFloat(style.bottom));
        }
        subtitle.textContent = original;
        subtitle.classList.toggle('intertitle', wasCard);
        return reserve + 3;
    }
    function resize() {
        if (disposed) return;
        const {width,height} = canvas.getBoundingClientRect();
        if (!width || !height) return;
        const scale = Math.min(devicePixelRatio || 1, 1280/width, 720/height);
        canvas.width = Math.max(1, Math.round(width*scale));
        canvas.height = Math.max(1, Math.round(height*scale));
        const safe = getComputedStyle(document.querySelector('main'));
        inset = {
            l: parseFloat(safe.paddingLeft)*scale,
            r: parseFloat(safe.paddingRight)*scale,
            u: parseFloat(safe.paddingTop)*scale,
            d: captionReserve()*scale
        };
        paint();
    }
    function dispose() {
        if (disposed) return;
        disposed = true;
        running = false;
        cancelAnimationFrame(frame);
        for (const {el} of tracks) { el.pause(); el.removeAttribute('src'); el.load(); }
        for (const entry of images.values()) release(entry);
        images.clear();
        observer?.disconnect();
        window.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', visibility);
        canvas.width = canvas.height = 1;
    }
    function finish() {
        if (curtain.dataset.ending === '1') return;
        curtain.dataset.ending = '1';

        running = false;
        cancelAnimationFrame(frame);
        tracks.forEach(t => t.el.pause());

        curtain.hidden = false;
        subtitle.textContent = '';

        const titulo = curtain.querySelector('h1');
        if (titulo) titulo.textContent = 'Abertura concluída';

        play.hidden = true;

        const entrar = document.createElement('a');
        entrar.href = skip.href;
        entrar.textContent = 'Entrar no jogo';
        entrar.style.cssText =
            'display:inline-block;padding:15px 25px;' +
            'color:#ffe8b8;background:#251c28;' +
            'border:1px solid #c9a564;' +
            'border-radius:8px;text-decoration:none;';

        curtain.appendChild(entrar);

        setTimeout(() => {
            window.location.assign(entrar.href);
        }, 200);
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
        if (running) frame = requestAnimationFrame(tick);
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
    play.addEventListener('click', async () => {
        const entry = images.get(scene);
        if (entry?.error) {
            release(entry);
            images.delete(scene);
            load(scene, true);
            paint();
            return;
        }
        if (!entry?.ready) return;
        const firstPlay = !time;
        start();
        if (firstPlay && !document.fullscreenElement && document.documentElement.requestFullscreen) {
            try {
                await document.documentElement.requestFullscreen();
            } catch { /* A reprodução já iniciou no espaço disponível do navegador. */ }
        }
    });
    mute.addEventListener('click', () => {
        muted = !muted;
        tracks.forEach(({el}) => { el.muted = muted; });
        mute.textContent = muted ? 'Ativar som' : 'Silenciar';
        mute.setAttribute('aria-pressed', String(muted));
    });
    
    window.addEventListener('pagehide', dispose, {once:true});
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', visibility);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    resize();
})();
