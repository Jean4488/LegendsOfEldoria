
/*
 * LEGENDS OF ELDORIA — GAME.JS
 * Mundo, controles, câmera, checkpoints e efeitos.
 *
 * Efeitos integrados:
 * - Poeira ao pular e aterrissar
 * - Partículas adaptadas ao terreno
 * - Correntes de vento durante o planar
 */

/** @typedef {'left' | 'right' | 'jump' | 'action'} ControlKey */

/**
 * @typedef {{
 *   rocks: Array<{
 *     x: number, y: number, w: number, h: number,
 *     color: string, type: string
 *   }>,
 *   grassTop: Array<{x: number, r: number}>,
 *   vines: Array<{x: number, len: number}>,
 *   bushes: Array<{x: number, size: number}>
 * }} TerrainVisuals
 */

/**
 * @typedef {{
 *   x: number,
 *   y: number,
 *   width: number,
 *   height: number,
 *   visuals?: TerrainVisuals,
 *   material?: string
 * }} TerrainPlatform
 */

// ==========================================
// 1. CANVAS
// ==========================================

performance.mark('eldoria-canvas-inicio');
const canvas = /** @type {HTMLCanvasElement} */ (
    document.getElementById('gameCanvas')
);

const ctx = canvas.getContext('2d');

if (!ctx) {
    throw new Error('Não foi possível iniciar o Canvas 2D.');
}

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

performance.measure('eldoria-canvas', 'eldoria-canvas-inicio');

let previousHeight = canvas.height;

// ==========================================
// 2. CONTROLES MOBILE
// ==========================================

/** @type {Record<ControlKey, boolean>} */
const keys = {
    left: false,
    right: false,
    jump: false,
    action: false
};

/**
 * @param {string} btnId
 * @param {ControlKey} keyName
 */
function bindTouch(btnId, keyName) {
    const btn = document.getElementById(btnId);

    if (!btn) return;

    /** @param {TouchEvent} e */
    const press = (e) => {
        e.preventDefault();
        keys[keyName] = true;
        btn.classList.add('active');
    };

    /** @param {TouchEvent} e */
    const release = (e) => {
        e.preventDefault();
        keys[keyName] = false;
        btn.classList.remove('active');
    };

    btn.addEventListener('touchstart', press, {
        passive: false
    });

    btn.addEventListener('touchend', release, {
        passive: false
    });

    btn.addEventListener('touchcancel', release, {
        passive: false
    });
}

bindTouch('btn-left', 'left');
bindTouch('btn-right', 'right');
bindTouch('btn-jump', 'jump');

const actionBtn = document.getElementById('btn-attack');

if (actionBtn) {
    actionBtn.classList.remove('disabled');
}

bindTouch('btn-attack', 'action');

// ==========================================
// 3. JOGADOR
// ==========================================

const player = new Player(100, 100);

// ==========================================
// 4. EFEITOS DE TERRENO E VENTO
// ==========================================

// A classe é carregada pelo terrain-wind.js.
// Se o arquivo estiver ausente, o jogo continua
// funcionando, apenas sem esses efeitos.

const terrainWind =
    typeof TerrainWindEffects !== 'undefined'
        ? new TerrainWindEffects()
        : null;

if (!terrainWind) {
    console.warn(
        '[Eldoria] terrain-wind.js não carregado. ' +
        'Os efeitos de poeira e vento estão desativados.'
    );
}

// ==========================================
// 5. CÂMERA
// ==========================================

const camera = {
    x: player.x - window.innerWidth / 2,
    y: player.y + player.height / 2 -
        window.innerHeight / 1.5
};

// ==========================================
// 6. SISTEMA DE SALVAMENTO
// ==========================================

const sessionIntent =
    localStorage.getItem('eldoria_session_intent') || 'new';

if (sessionIntent === 'continue') {
    const rawData =
        localStorage.getItem('eldoria_save_data');

    if (rawData) {
        try {
            const data = JSON.parse(rawData);

            player.importSave(data);

            camera.x =
                player.x + player.width / 2 -
                canvas.width / 2;

            camera.y =
                player.y + player.height / 2 -
                canvas.height / 1.5;

            console.log(
                'Progresso carregado do Checkpoint:',
                data.checkpointId
            );
        } catch (e) {
            console.error('Erro ao ler o Save:', e);
        }
    }
} else {
    localStorage.removeItem('eldoria_save_data');
}

// ==========================================
// 7. PLATAFORMAS E TERRENO
// ==========================================

/** @type {TerrainPlatform[]} */
const levelPlatforms = [
    {
        x: -1000,
        y: canvas.height - 40,
        width: 5000,
        height: 80,
        material: 'grass'
    },
    {
        x: 300,
        y: canvas.height - 130,
        width: 150,
        height: 20,
        material: 'grass'
    },
    {
        x: 500,
        y: canvas.height - 220,
        width: 150,
        height: 20,
        material: 'grass'
    },
    {
        x: 100,
        y: canvas.height - 310,
        width: 150,
        height: 20,
        material: 'grass'
    },
    {
        x: 900,
        y: canvas.height - 160,
        width: 200,
        height: 20,
        material: 'grass'
    },
    {
        x: 1300,
        y: canvas.height - 250,
        width: 150,
        height: 20,
        material: 'grass'
    },
    {
        x: 1700,
        y: canvas.height - 180,
        width: 250,
        height: 20,
        material: 'grass'
    },
    {
        x: -1000,
        y: -2000,
        width: 20,
        height: 5000,
        material: 'stone'
    },
    {
        x: 3980,
        y: -2000,
        width: 50,
        height: 5000,
        material: 'stone'
    }
];

// ==========================================
// 8. CHECKPOINTS
// ==========================================

const checkpoints = [
    {
        id: 'fogueira_01',
        x: 1340,
        y: canvas.height - 250 - 60,
        width: 60,
        height: 60
    }
];

// ==========================================
// 9. DETALHES VISUAIS DO TERRENO
// ==========================================

function initTerrainVisuals() {
    for (const plat of levelPlatforms) {
        const visuals = {
            rocks: [],
            grassTop: [],
            vines: [],
            bushes: []
        };

        plat.visuals = visuals;

        const renderHeight = Math.min(plat.height, 800);
        const area = plat.width * renderHeight;
        const numRocks = Math.floor(area / 1200);

        for (let i = 0; i < numRocks; i++) {
            visuals.rocks.push({
                x: Math.random() * (plat.width - 20) + 5,
                y: Math.random() * (renderHeight - 30) + 15,
                w: Math.random() * 15 + 10,
                h: Math.random() * 10 + 8,
                color: Math.random() > 0.5
                    ? '#3A2311'
                    : '#52341A',
                type: Math.random() > 0.6
                    ? 'rect'
                    : 'arc'
            });
        }

        const numGrass = Math.floor(plat.width / 15);

        for (let i = 0; i <= numGrass; i++) {
            visuals.grassTop.push({
                x: i * 15,
                r: Math.random() * 4 + 6
            });
        }

        const numVines = Math.floor(plat.width / 25);

        for (let i = 0; i < numVines; i++) {
            if (Math.random() > 0.5) {
                visuals.vines.push({
                    x: i * 25 + Math.random() * 10,
                    len: Math.random() * 15 + 10
                });
            }
        }

        const numBushes = Math.floor(plat.width / 150);

        for (let i = 0; i < numBushes; i++) {
            visuals.bushes.push({
                x: Math.random() *
                    (plat.width - 40) + 20,
                size: Math.random() * 8 + 8
            });
        }
    }
}

initTerrainVisuals();

// ==========================================
// 10. DESENHO DO TERRENO
// ==========================================

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {TerrainPlatform} plat
 */
function drawTerrain(ctx, plat) {
    if (!plat.visuals) return;

    const visuals = plat.visuals;

    ctx.save();
    ctx.translate(plat.x, plat.y);

    // Corpo da terra
    ctx.fillStyle = '#4A2E1B';
    ctx.fillRect(
        0,
        10,
        plat.width,
        plat.height - 10
    );

    // Bordas escuras
    ctx.fillStyle = '#2C1A0E';

    ctx.fillRect(
        plat.width - 5,
        10,
        5,
        plat.height - 10
    );

    ctx.fillRect(
        0,
        plat.height - 5,
        plat.width,
        5
    );

    // Pedras
    for (const r of visuals.rocks) {
        ctx.fillStyle = r.color;

        if (r.type === 'rect') {
            ctx.fillRect(r.x, r.y, r.w, r.h);
        } else {
            ctx.beginPath();

            ctx.arc(
                r.x + r.w / 2,
                r.y + r.h / 2,
                r.h / 1.5,
                0,
                Math.PI * 2
            );

            ctx.fill();
        }
    }

    // Trepadeiras
    ctx.fillStyle = '#176628';

    for (const v of visuals.vines) {
        ctx.beginPath();
        ctx.moveTo(v.x, 10);
        ctx.lineTo(v.x + 5, 10 + v.len);
        ctx.lineTo(v.x + 10, 10);
        ctx.fill();
    }

    // Camada de grama
    ctx.fillStyle = '#1E8A38';
    ctx.fillRect(0, 0, plat.width, 12);

    ctx.fillStyle = '#27AE60';
    ctx.fillRect(0, 0, plat.width, 8);

    // Grama irregular
    for (const g of visuals.grassTop) {
        ctx.fillStyle = '#27AE60';
        ctx.beginPath();

        ctx.arc(
            g.x,
            2,
            g.r,
            0,
            Math.PI * 2
        );

        ctx.fill();
    }

    // Arbustos
    for (const b of visuals.bushes) {
        ctx.fillStyle = '#1E8A38';
        ctx.beginPath();

        ctx.arc(
            b.x,
            -5,
            b.size,
            0,
            Math.PI * 2
        );

        ctx.arc(
            b.x - b.size * 0.6,
            -3,
            b.size * 0.7,
            0,
            Math.PI * 2
        );

        ctx.arc(
            b.x + b.size * 0.6,
            -3,
            b.size * 0.7,
            0,
            Math.PI * 2
        );

        ctx.fill();
    }

    ctx.restore();
}

// ==========================================
// 11. REDIMENSIONAMENTO DA TELA
// ==========================================

function resize() {
    canvas.width = window.innerWidth;

    const currentHeight = window.innerHeight;
    const diffY = currentHeight - previousHeight;

    player.y += diffY;
    camera.y += diffY;

    for (const plat of levelPlatforms) {
        plat.y += diffY;
    }

    for (const cp of checkpoints) {
        cp.y += diffY;
    }

    canvas.height = currentHeight;
    previousHeight = currentHeight;
}

window.addEventListener('resize', resize);

// ==========================================
// 12. PARALAXE
// ==========================================

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} color
 * @param {number} parallaxSpeed
 * @param {number} baseY
 * @param {number} roughness
 * @param {number} scale
 */
function drawParallaxLayer(
    ctx,
    color,
    parallaxSpeed,
    baseY,
    roughness,
    scale
) {
    ctx.fillStyle = color;
    ctx.beginPath();

    const offsetX = camera.x * parallaxSpeed;

    ctx.moveTo(0, canvas.height);

    for (
        let x = 0;
        x <= canvas.width + scale;
        x += scale
    ) {
        const worldX = x + offsetX;

        const height =
            Math.sin(worldX * 0.005) * 60 +
            Math.sin(worldX * 0.02) * 30 +
            Math.sin(worldX * 0.1) * roughness;

        ctx.lineTo(x, baseY - height);
    }

    ctx.lineTo(canvas.width, canvas.height);
    ctx.fill();
}

// ==========================================
// 13. CENÁRIO DE FUNDO
// ==========================================

/**
 * @param {CanvasRenderingContext2D} ctx
 */
function drawBackground(ctx) {
    const skyGradient = ctx.createLinearGradient(
        0, 0, 0, canvas.height
    );

    skyGradient.addColorStop(0, '#1c1c38');
    skyGradient.addColorStop(0.5, '#42275a');
    skyGradient.addColorStop(1, '#734b6d');

    ctx.fillStyle = skyGradient;

    ctx.fillRect(
        0,
        0,
        canvas.width,
        canvas.height
    );

    drawParallaxLayer(
        ctx, '#2a2638', 0.1,
        canvas.height - 200, 20, 30
    );

    drawParallaxLayer(
        ctx, '#1f1b29', 0.3,
        canvas.height - 120, 15, 20
    );

    drawParallaxLayer(
        ctx, '#110f17', 0.6,
        canvas.height - 40, 10, 10
    );

    const fogGradient = ctx.createLinearGradient(
        0,
        canvas.height - 300,
        0,
        canvas.height
    );

    fogGradient.addColorStop(
        0,
        'rgba(115, 75, 109, 0)'
    );

    fogGradient.addColorStop(
        1,
        'rgba(115, 75, 109, 0.4)'
    );

    ctx.fillStyle = fogGradient;

    ctx.fillRect(
        0,
        0,
        canvas.width,
        canvas.height
    );
}

// ==========================================
// 14. SALVAMENTO NO CHECKPOINT
// ==========================================

let saveMessageTimer = 0;
let canSave = true;

/** @param {string} cpId */
function saveGame(cpId) {
    const data = player.exportSave();

    data.checkpointId = cpId;
    data.fase = 'fase_1';

    localStorage.setItem(
        'eldoria_save_data',
        JSON.stringify(data)
    );

    saveMessageTimer = 2.0;
}

// ==========================================
// 15. LOOP PRINCIPAL
// ==========================================

let lastTime = performance.now();

/** @param {number} timestamp */
function gameLoop(timestamp) {
    let dt = (timestamp - lastTime) / 1000;

    lastTime = timestamp;

    if (dt > 0.1) dt = 0.1;

    // Atualização do personagem
    player.update(dt, keys, levelPlatforms);

    // ======================================
    // NOVO: POEIRA E VENTO
    // ======================================

    if (terrainWind) {
        terrainWind.update(
            dt,
            player,
            levelPlatforms
        );
    }

    // Efeitos anteriores do salto duplo
    if (window.vfx) {
        window.vfx.update(dt);
    }

    // ======================================
    // CHECKPOINTS
    // ======================================

    for (const cp of checkpoints) {
        if (player.isColliding(player, cp)) {
            if (keys.action && canSave) {
                saveGame(cp.id);
                canSave = false;
            }
        }
    }

    if (!keys.action) {
        canSave = true;
    }

    // ======================================
    // CÂMERA
    // ======================================

    const targetCamX =
        player.x + player.width / 2 -
        canvas.width / 2;

    const targetCamY =
        player.y + player.height / 2 -
        canvas.height / 1.5;

    camera.x +=
        (targetCamX - camera.x) * 5 * dt;

    camera.y +=
        (targetCamY - camera.y) * 5 * dt;

    // ======================================
    // RENDERIZAÇÃO
    // ======================================

    ctx.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
    );

    drawBackground(ctx);

    ctx.save();

    ctx.translate(
        -camera.x,
        -camera.y
    );

    // Plataformas
    for (const plat of levelPlatforms) {
        drawTerrain(ctx, plat);
    }

    // Checkpoints
    ctx.fillStyle = 'rgba(255, 215, 0, 0.4)';

    for (const cp of checkpoints) {
        ctx.fillRect(
            cp.x,
            cp.y,
            cp.width,
            cp.height
        );
    }

    // ======================================
    // NOVO: DESENHO DA POEIRA E DO VENTO
    // ======================================

    if (terrainWind) {
        terrainWind.draw(ctx);
    }

    // Efeito de salto duplo já existente
    if (window.vfx) {
        window.vfx.draw(ctx);
    }

    // Personagem por cima dos efeitos
    player.draw(ctx);

    ctx.restore();

    // ======================================
    // MENSAGEM DE SALVAMENTO
    // ======================================

    if (saveMessageTimer > 0) {
        saveMessageTimer -= dt;

        ctx.fillStyle = '#FFD700';
        ctx.font = 'bold 24px Arial';
        ctx.textAlign = 'center';

        ctx.shadowColor = 'black';
        ctx.shadowBlur = 4;

        ctx.fillText(
            'PROGRESSO SALVO!',
            canvas.width / 2,
            80
        );

        ctx.shadowBlur = 0;
    }

    requestAnimationFrame(gameLoop);
}

// ==========================================
// 16. INICIAR O JOGO
// ==========================================

async function startStage() {
    const panel = document.getElementById('stage-loading');
    const progress = document.getElementById('stage-progress');
    const status = document.getElementById('stage-status');
    try {
        await player.loadStartupFrames((done, total) => {
            if (panel.dataset.failed) return;
            progress.max = total;
            progress.value = done;
            status.textContent = 'Carregando sprites iniciais: ' + done + '/' + total;
        });
        requestAnimationFrame(timestamp => {
            lastTime = timestamp;
            gameLoop(timestamp);
            panel.hidden = true;
            performance.mark('eldoria-fase-jogavel');
            player.loadRemainingFrames();
        });
    } catch (error) {
        showStageError(error.message + '. Tente novamente.');
    }
}

startStage();
