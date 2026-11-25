
'use strict';

// ==========================================
// LEGENDS OF ELDORIA — MENU V3
// ==========================================

// Mantém as chaves de salvamento do jogo.

function getSave(key) {
    try {
        return localStorage.getItem(key);
    } catch (e) {
        return null;
    }
}

function setSave(key, value) {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch (e) {
        console.warn('Storage bloqueado', e);
        return false;
    }
}

// ==========================================
// SONS E TELAS
// ==========================================

window.playClickSound = function () {
    // Reservado para o sistema de áudio.
};

window.showScreen = function (screenId) {
    document.querySelectorAll('.screen').forEach(screen => {
        screen.classList.toggle(
            'active',
            screen.id === screenId
        );
    });

    const container = document.getElementById(
        'game-container'
    );

    if (container) {
        container.classList.toggle(
            'main-screen',
            screenId === 'screen-main'
        );
    }

    if (screenId !== 'screen-loading') {
        window.playClickSound();
    }
};

// ==========================================
// MENSAGENS
// ==========================================

let toastTimer;

window.showToast = function (msg) {
    const toast = document.getElementById('toast');

    if (!toast) return;

    toast.textContent = msg;
    toast.classList.add('show');

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
};

// ==========================================
// CONTINUAR JOGO
// ==========================================

window.continueGame = function () {
    const saved = getSave('eldoria_save_data');

    let chapter;
    try { chapter = JSON.parse(getSave('eldoria_prologue_v1')); } catch {}
    if (Number.isInteger(chapter?.stage) && chapter.stage >= 0 && chapter.stage <= 5 && Number.isInteger(chapter.room) && chapter.room >= 0 && chapter.room <= (chapter.stage===5 ? 3 : 2) && Number.isFinite(chapter.x)) {
        window.location.href = 'game/prologue/index.html';
        return;
    }

    if (!saved) {
        showToast('Nenhum progresso salvo encontrado.');
        return;
    }

    try {
        JSON.parse(saved);
    } catch (e) {
        showToast('O progresso salvo está inválido.');
        return;
    }

    if (!setSave('eldoria_session_intent', 'continue')) {
        showToast('Não foi possível acessar o salvamento.');
        return;
    }

    showScreen('screen-loading');

    // Carregamento rápido: 0,1 segundo.
    setTimeout(() => {
        window.location.href = 'game/game.html';
    }, 100);
};

// ==========================================
// NOVO JOGO
// ==========================================

window.startNewGame = function () {
    if (!setSave('eldoria_session_intent', 'new')) {
        showToast('Não foi possível iniciar o salvamento.');
        return;
    }

    showScreen('screen-loading');

    // Carregamento rápido: 0,1 segundo.
    setTimeout(() => {
        window.location.href = 'cutscene/index.html';
    }, 100);
};

// ==========================================
// CONFIGURAÇÕES
// ==========================================

window.saveAndExitSettings = function () {
    const music = document.getElementById('vol-music');
    const sfx = document.getElementById('vol-sfx');

    if (music) {
        setSave('eldoria_music', music.value);
    }

    if (sfx) {
        setSave('eldoria_sfx', sfx.value);
    }

    showScreen('screen-main');
};

// ==========================================
// TELA CHEIA
// ==========================================

window.toggleFullscreen = async function () {
    try {
        if (!document.fullscreenElement) {
            if (!document.documentElement.requestFullscreen) {
                showToast(
                    'Tela cheia indisponível neste navegador.'
                );
                return;
            }

            await document.documentElement.requestFullscreen();
        } else if (document.exitFullscreen) {
            await document.exitFullscreen();
        }
    } catch (e) {
        showToast('Não foi possível alterar a tela cheia.');
    }
};

document.addEventListener('fullscreenchange', () => {
    const btn = document.getElementById('btn-fullscreen');

    if (btn) {
        btn.textContent = document.fullscreenElement
            ? 'Sair da Tela Cheia'
            : 'Ativar Tela Cheia';
    }
});

// ==========================================
// PARTÍCULAS DO MENU
// ==========================================

let particles = [];

let canvas;
let ctx;
let lastTime = 0;

class Particle {
    constructor(w, h, anywhere = false) {
        this.reset(w, h, anywhere);
    }

    reset(w, h, anywhere = false) {
        this.x = anywhere
            ? Math.random() * w
            : -10;

        this.y = Math.random() * h;

        this.size = 1 + Math.random() * 2;

        this.vx = 5 + Math.random() * 14;
        this.vy = -3 + Math.random() * 6;

        this.alpha = 0.18 + Math.random() * 0.36;

        this.magic = Math.random() > 0.6;

        this.phase = Math.random() * Math.PI * 2;
    }

    update(dt, w, h) {
        this.x += this.vx * dt;

        this.y += (
            this.vy +
            Math.sin(
                this.phase + this.x * 0.015
            ) * 4
        ) * dt;

        if (
            this.x > w + 10 ||
            this.y > h + 10 ||
            this.y < -10
        ) {
            this.reset(w, h);
        }
    }

    draw(context) {
        context.globalAlpha = this.alpha;

        context.fillStyle = this.magic
            ? '#fff2c4'
            : '#e3c46a';

        if (this.magic) {
            context.beginPath();

            context.arc(
                this.x,
                this.y,
                this.size,
                0,
                Math.PI * 2
            );

            context.fill();
        } else {
            context.fillRect(
                this.x,
                this.y,
                this.size * 2.5,
                this.size
            );
        }
    }
}

// ==========================================
// AJUSTE DO CANVAS
// ==========================================

function resizeCanvas() {
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();

    canvas.width = Math.max(
        1,
        Math.round(rect.width)
    );

    canvas.height = Math.max(
        1,
        Math.round(rect.height)
    );
}

// ==========================================
// ANIMAÇÃO DAS PARTÍCULAS
// ==========================================

function animateParticles(time) {
    if (!ctx || !canvas) return;

    const dt = Math.min(
        0.05,
        Math.max(
            0,
            (time - lastTime) / 1000
        )
    );

    lastTime = time;

    ctx.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
    );

    ctx.save();

    for (const p of particles) {
        p.update(
            dt,
            canvas.width,
            canvas.height
        );

        p.draw(ctx);
    }

    ctx.restore();

    requestAnimationFrame(animateParticles);
}

// ==========================================
// INICIALIZAÇÃO DO MENU
// ==========================================

window.addEventListener('resize', resizeCanvas);

window.addEventListener('DOMContentLoaded', () => {
    const music = document.getElementById('vol-music');
    const sfx = document.getElementById('vol-sfx');

    if (music) {
        music.value = getSave('eldoria_music') ?? '70';
    }

    if (sfx) {
        sfx.value = getSave('eldoria_sfx') ?? '80';
    }

    canvas = document.getElementById('particle-canvas');

    if (!canvas) return;

    ctx = canvas.getContext('2d');

    if (!ctx) return;

    resizeCanvas();

    if (
        window.matchMedia &&
        window.matchMedia(
            '(prefers-reduced-motion: reduce)'
        ).matches
    ) {
        return;
    }

    particles = Array.from(
        { length: 28 },
        () => new Particle(
            canvas.width,
            canvas.height,
            true
        )
    );

    requestAnimationFrame(animateParticles);
});
