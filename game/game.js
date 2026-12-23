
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
// 2. CONTROLES: TOQUE, TECLADO E CLIQUE
// ==========================================
// Três fontes alimentam o mesmo `keys` que o Player lê: botões de
// toque, teclado (mesmo padrão do prólogo da criança) e clique para
// atacar. Cada fonte tem seu estado e `atualizarKeys` funde tudo,
// para soltar o dedo não cancelar uma tecla ainda segurada (e vice-versa).

/** @type {Record<ControlKey, boolean>} */
const keys = {
    left: false,
    right: false,
    jump: false,
    action: false
};

/** @type {Record<ControlKey, boolean>} */
const touchKeys = {
    left: false,
    right: false,
    jump: false,
    action: false
};

/** Códigos de tecla (e.code) segurados agora. */
const teclasPressionadas = new Set();
let cliqueAtaque = false;

// Buffer de entrada: um toque/clique/tecla muito rápido pode começar
// e terminar entre dois frames, antes de o Player amostrar `keys`.
// Guardar o comando por 0,18s garante que ele seja visto uma vez.
let bufferPulo = 0;
let bufferAcao = 0;

/** @type {Record<string, ControlKey>} */
const MAPA_TECLAS = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    Space: 'jump',
    ArrowUp: 'jump',
    KeyW: 'jump',
    KeyJ: 'action',
    KeyK: 'action',
    KeyF: 'action',
    KeyE: 'action'
};

function atualizarKeys() {
    keys.left = touchKeys.left ||
        teclasPressionadas.has('ArrowLeft') ||
        teclasPressionadas.has('KeyA');
    keys.right = touchKeys.right ||
        teclasPressionadas.has('ArrowRight') ||
        teclasPressionadas.has('KeyD');
    keys.jump = touchKeys.jump || bufferPulo > 0 ||
        teclasPressionadas.has('Space') ||
        teclasPressionadas.has('ArrowUp') ||
        teclasPressionadas.has('KeyW');
    keys.action = touchKeys.action || cliqueAtaque || bufferAcao > 0 ||
        teclasPressionadas.has('KeyJ') ||
        teclasPressionadas.has('KeyK') ||
        teclasPressionadas.has('KeyF') ||
        teclasPressionadas.has('KeyE');
}

function limparControles() {
    teclasPressionadas.clear();
    cliqueAtaque = false;
    bufferPulo = 0;
    bufferAcao = 0;
    touchKeys.left = touchKeys.right = false;
    touchKeys.jump = touchKeys.action = false;
    atualizarKeys();
}

/**
 * @param {string} btnId
 * @param {ControlKey} keyName
 */
function bindTouch(btnId, keyName) {
    const btn = document.getElementById(btnId);

    if (!btn) return;

    // Toque muito rápido em pulo/ataque podia começar e terminar entre
    // dois quadros e nunca ser visto pelo loop. A trava mantém a tecla
    // "pressionada" por um instante mínimo para o toque sempre registrar.
    const latchMs = keyName === 'jump' || keyName === 'action' ? 90 : 0;
    let pressedAt = 0;
    let releaseTimer = 0;

    const press = (e) => {
        e.preventDefault();
        clearTimeout(releaseTimer);
        pressedAt = performance.now();
        touchKeys[keyName] = true;
        if (keyName === 'jump') bufferPulo = 0.18;
        if (keyName === 'action') bufferAcao = 0.18;
        atualizarKeys();
        btn.classList.add('active');
    };

    const release = (e) => {
        e.preventDefault();
        const wait = latchMs - (performance.now() - pressedAt);
        const finish = () => {
            touchKeys[keyName] = false;
            atualizarKeys();
            btn.classList.remove('active');
        };
        if (wait > 0) {
            clearTimeout(releaseTimer);
            releaseTimer = setTimeout(finish, wait);
        } else finish();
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

    // Mouse/caneta também jogam (e o botão responde ao clique no desktop).
    btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'touch') press(e);
    });
    btn.addEventListener('pointerup', (e) => {
        if (e.pointerType !== 'touch') release(e);
    });
    btn.addEventListener('pointercancel', (e) => {
        if (e.pointerType !== 'touch') release(e);
    });
    btn.addEventListener('pointerleave', (e) => {
        if (e.pointerType !== 'touch' && keys[keyName]) release(e);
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

// Teclado: setas/A-D movem, Espaço/W/seta-cima pulam, J/K/F/E atacam.
window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;

    // Na tela de game over, Enter ou R retenta (respawnJogador é
    // declarada mais abaixo; declaração de função é içada).
    if (e.code === 'Enter' || e.code === 'KeyR') {
        const painel = document.getElementById('game-over');
        if (painel && !painel.hidden) {
            e.preventDefault();
            respawnJogador();
            return;
        }
    }

    if (!(e.code in MAPA_TECLAS)) return;
    e.preventDefault(); // Espaço/setas não rolam a página
    if (!e.repeat) {
        if (MAPA_TECLAS[e.code] === 'jump') bufferPulo = 0.18;
        if (MAPA_TECLAS[e.code] === 'action') bufferAcao = 0.18;
    }
    teclasPressionadas.add(e.code);
    atualizarKeys();
});

window.addEventListener('keyup', (e) => {
    if (!(e.code in MAPA_TECLAS)) return;
    teclasPressionadas.delete(e.code);
    atualizarKeys();
});

// Clique no cenário ataca (o painel de game over cobre o canvas,
// então clicar em Retentar não dispara golpe).
canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    cliqueAtaque = true;
    bufferAcao = 0.18;
    atualizarKeys();
});

window.addEventListener('mouseup', () => {
    if (!cliqueAtaque) return;
    cliqueAtaque = false;
    atualizarKeys();
});

// Perder o foco com tecla segurada não deixa o herói andando sozinho.
window.addEventListener('blur', limparControles);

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

// Sem intenção registrada (entrada direta/técnica na fase), o checkpoint
// existente é preservado: só um Novo Jogo explícito ('new') o apaga (B09).
let sessionIntent = null;
try {
    sessionIntent = localStorage.getItem('eldoria_session_intent');
} catch {}

if (sessionIntent === 'continue') {
    let rawData = null;
    try {
        rawData = localStorage.getItem('eldoria_save_data');
    } catch {}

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
} else if (sessionIntent === 'new') {
    try {
        localStorage.removeItem('eldoria_save_data');
    } catch {}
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
// 8.1 COMBATE: SOMBRAS, HUD E RESPAWN
// ==========================================

// Três Sombras ao longo do chão da fase: a primeira depois das
// plataformas iniciais, para dar tempo de aprender os controles.
const combate = new SistemaCombate();
const yChao = levelPlatforms[0].y;
combate.adicionarSombra(650, yChao);
combate.adicionarSombra(1200, yChao);
combate.adicionarSombra(1950, yChao);

const hudVidaPreenchimento =
    document.getElementById('hud-vida-preenchimento');
const hudVidaTrilho = document.getElementById('hud-vida-trilho');
const hudVidaTexto = document.getElementById('hud-vida-texto');
const hudSombras = document.getElementById('hud-sombras');
const gameOverEl = document.getElementById('game-over');

let hudUltimoEstado = '';

function atualizarHUD() {
    const estado = player.hp + '/' + player.maxHp + ':' +
        combate.derrotadas + '/' + combate.total;
    if (estado === hudUltimoEstado) return;
    hudUltimoEstado = estado;

    const percentual = Math.max(0, (player.hp / player.maxHp) * 100);
    hudVidaPreenchimento.style.width = percentual + '%';
    hudVidaPreenchimento.classList.toggle('baixa', percentual <= 30);
    hudVidaTexto.textContent = player.hp + '/' + player.maxHp;
    hudVidaTrilho.setAttribute('aria-valuenow', String(player.hp));
    hudVidaTrilho.setAttribute('aria-valuemax', String(player.maxHp));
    hudSombras.textContent = 'Sombras derrotadas: ' +
        combate.derrotadas + '/' + combate.total;
}

let tempoMorte = 0;

/** Volta ao início da fase com vida cheia e as Sombras revividas. */
function respawnJogador() {
    player.x = 100;
    player.y = levelPlatforms[0].y - player.height;
    player.vx = 0;
    player.vy = 0;
    player.hp = player.maxHp;
    player.isDead = false;
    player.isHurt = false;
    player.invulnerable = false;
    player.invulnTimer = 0;
    player.isAttacking = false;
    player.comboStep = 0;
    player.comboQueued = false;
    player.attackHitbox = null;
    player.facingRight = true;
    player.jumpsLeft = player.maxJumps;
    player.usedDoubleJump = false;
    player.isGliding = false;
    player.currentAnim = 'idle';
    player.currentFrame = 0;

    combate.reiniciar();
    limparControles();
    tempoMorte = 0;
    gameOverEl.hidden = true;
    if (document.activeElement) document.activeElement.blur();

    camera.x = player.x + player.width / 2 - canvas.width / 2;
    camera.y = player.y + player.height / 2 - canvas.height / 1.5;
    atualizarHUD();
}

document.getElementById('btn-retentar')
    .addEventListener('click', respawnJogador);

atualizarHUD();

// Acesso para testes automatizados e depuração no console.
window.eldoriaJogo = { player, combate, keys, camera, respawnJogador };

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

    combate.deslocarY(diffY);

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

    try {
        localStorage.setItem(
            'eldoria_save_data',
            JSON.stringify(data)
        );
    } catch {
        console.warn('[Eldoria] Não foi possível salvar o checkpoint.');
        return;
    }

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

    // O buffer já foi amostrado neste frame; conta o tempo dele.
    if (bufferPulo > 0 || bufferAcao > 0) {
        bufferPulo = Math.max(0, bufferPulo - dt);
        bufferAcao = Math.max(0, bufferAcao - dt);
        atualizarKeys();
    }

    // Combate: IA das Sombras, golpes, contato e efeitos
    combate.atualizar(dt, player, levelPlatforms);
    atualizarHUD();

    // Morte: deixa a animação de queda tocar antes do game over
    if (player.isDead && gameOverEl.hidden) {
        tempoMorte += dt;
        if (tempoMorte >= 1.4) {
            gameOverEl.hidden = false;
            document.getElementById('btn-retentar').focus();
        }
    }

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

    // Sombras, partículas e números de dano
    combate.desenhar(ctx);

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
