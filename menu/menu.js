// --- FUNÇÕES DE SEGURANÇA PARA O ACODE ---
function getSave(key) {
    try { return localStorage.getItem(key); } catch(e) { return null; }
}
function setSave(key, value) {
    try { localStorage.setItem(key, value); } catch(e) { console.warn("Storage bloqueado"); }
}

// --- GERENCIAMENTO DE TELAS ---
window.showScreen = function(screenId) {
    document.querySelectorAll('.screen').forEach(screen => {
        screen.classList.remove('active');
    });
    const target = document.getElementById(screenId);
    if(target) target.classList.add('active');
    if(screenId !== 'screen-loading') playClickSound();
}

// --- SISTEMA DO JOGO E LIGAÇÃO COM A FASE 1 ---
window.continueGame = function() {
    playClickSound();
    
    // Verifica se os dados reais do RPG existem
    const hasSave = getSave('eldoria_save_data');
    
    if (hasSave) {
        showToast("Carregando progresso salvo...");
        showScreen('screen-loading');
        
        // Avisa a fase que devemos carregar os dados
        setSave('eldoria_session_intent', 'continue');
        
        setTimeout(() => { 
            window.location.href = "game/game.html"; 
        }, 2000);
    } else {
        showToast("Nenhum progresso salvo encontrado.");
    }
}

window.startNewGame = function() {
    playClickSound();
    showScreen('screen-loading');
    
    // Avisa a fase que é um jogo novo (apagará o save antigo)
    setSave('eldoria_session_intent', 'new');
    
    setTimeout(() => {
        showToast("Preparando a Primeira Fase...");
        window.location.href = "game/game.html"; 
    }, 2000);
}

// --- CONFIGURAÇÕES ---
window.saveAndExitSettings = function() {
    const musicSlider = document.getElementById('vol-music');
    const sfxSlider = document.getElementById('vol-sfx');
    if(musicSlider) setSave('eldoria_music', musicSlider.value);
    if(sfxSlider) setSave('eldoria_sfx', sfxSlider.value);
    showScreen('screen-main');
}

window.toggleFullscreen = function() {
    playClickSound();
    const container = document.documentElement;
    const btn = document.getElementById('btn-fullscreen');

    if (!document.fullscreenElement) {
        if (container.requestFullscreen) container.requestFullscreen();
        else if (container.webkitRequestFullscreen) container.webkitRequestFullscreen();
        if(btn) btn.innerText = "Sair da Tela Cheia";
    } else {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        if(btn) btn.innerText = "Ativar Tela Cheia";
    }
}

// --- FEEDBACKS ---
window.showToast = function(msg) {
    const toast = document.getElementById('toast');
    if(toast) {
        toast.innerText = msg;
        toast.classList.add('show');
        setTimeout(() => { toast.classList.remove('show'); }, 3000);
    }
}

window.playClickSound = function() {
    const sfx = document.getElementById('vol-sfx');
    const vol = sfx ? sfx.value : 80;
    console.log("SFX: Click (Volume: " + vol + "%)");
}

// --- SISTEMA DE PARTÍCULAS ---
let particles = [];
let canvas, ctx;

function resizeCanvas() {
    if(canvas) {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }
}

window.addEventListener('resize', resizeCanvas);

class Particle {
    constructor() {
        this.reset();
        this.x = Math.random() * (canvas ? canvas.width : 500);
        this.y = Math.random() * (canvas ? canvas.height : 500);
    }
    
    reset() {
        const w = canvas ? canvas.width : 500;
        const h = canvas ? canvas.height : 500;
        this.x = w + Math.random() * 100;
        this.y = Math.random() * h;
        this.size = Math.random() * 3 + 1;
        this.vx = (Math.random() * -1.5) - 0.5;
        this.vy = (Math.random() - 0.5) * 0.8;
        this.isMagic = Math.random() > 0.7;
        this.alpha = Math.random() * 0.6 + 0.2;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy + Math.sin(this.x * 0.03) * 0.5;
        const h = canvas ? canvas.height : 500;
        if (this.x < -10 || this.y > h + 10 || this.y < -10) {
            this.reset();
        }
    }

    draw() {
        if(!ctx) return;
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.beginPath();
        
        if (this.isMagic) {
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            ctx.fillStyle = '#FFF5CC'; 
            ctx.shadowBlur = 12;
            ctx.shadowColor = '#FFD700';
            ctx.fill();
        } else {
            ctx.translate(this.x, this.y);
            ctx.rotate(this.x * 0.03);
            ctx.rect(-this.size, -this.size, this.size * 2, this.size * 1.2);
            ctx.fillStyle = '#4CAF50'; 
            ctx.fill();
        }
        ctx.restore();
    }
}

function initParticles() {
    canvas = document.getElementById('particle-canvas');
    if(!canvas) return;
    ctx = canvas.getContext('2d');
    resizeCanvas();
    for(let i = 0; i < 45; i++) {
        particles.push(new Particle());
    }
    animateParticles();
}

function animateParticles() {
    if(!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for(let i = 0; i < particles.length; i++) {
        particles[i].update();
        particles[i].draw();
    }
    requestAnimationFrame(animateParticles);
}

// INICIALIZAÇÃO SEGURA
window.onload = function() {
    const musicSlider = document.getElementById('vol-music');
    const sfxSlider = document.getElementById('vol-sfx');

    if (musicSlider) musicSlider.value = getSave('eldoria_music') || 70;
    if (sfxSlider) sfxSlider.value = getSave('eldoria_sfx') || 80;
    
    initParticles();
};
