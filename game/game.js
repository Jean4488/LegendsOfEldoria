const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;
let previousHeight = canvas.height;

const keys = {
    left: false,
    right: false,
    jump: false,
    action: false
};

function bindTouch(btnId, keyName) {
    const btn = document.getElementById(btnId);
    if (!btn) return;

    const press = (e) => {
        e.preventDefault(); 
        keys[keyName] = true;
        btn.classList.add('active');
    };
    
    const release = (e) => {
        e.preventDefault();
        keys[keyName] = false;
        btn.classList.remove('active');
    };

    btn.addEventListener('touchstart', press, { passive: false });
    btn.addEventListener('touchend', release, { passive: false });
    btn.addEventListener('touchcancel', release, { passive: false });
}

bindTouch('btn-left', 'left');
bindTouch('btn-right', 'right');
bindTouch('btn-jump', 'jump');

const actionBtn = document.getElementById('btn-attack');
if (actionBtn) actionBtn.classList.remove('disabled');
bindTouch('btn-attack', 'action');

const player = new Player(100, 100);

const camera = {
    x: player.x - window.innerWidth / 2,
    y: player.y + (player.height / 2) - (window.innerHeight / 1.5)
};

const sessionIntent = localStorage.getItem('eldoria_session_intent') || 'new';

if (sessionIntent === 'continue') {
    const rawData = localStorage.getItem('eldoria_save_data');
    if (rawData) {
        try {
            const data = JSON.parse(rawData);
            player.importSave(data);
            
            camera.x = player.x + (player.width / 2) - (canvas.width / 2);
            camera.y = player.y + (player.height / 2) - (canvas.height / 1.5);
            
            console.log("Progresso carregado do Checkpoint:", data.checkpointId);
        } catch (e) {
            console.error("Erro ao ler o Save:", e);
        }
    }
} else {
    localStorage.removeItem('eldoria_save_data');
}

const levelPlatforms = [
    { x: -1000, y: canvas.height - 40, width: 5000, height: 80 },   
    { x: 300, y: canvas.height - 130, width: 150, height: 20 },     
    { x: 500, y: canvas.height - 220, width: 150, height: 20 },     
    { x: 100, y: canvas.height - 310, width: 150, height: 20 },     
    { x: 900, y: canvas.height - 160, width: 200, height: 20 },     
    { x: 1300, y: canvas.height - 250, width: 150, height: 20 },    
    { x: 1700, y: canvas.height - 180, width: 250, height: 20 },    
    { x: -1000, y: -2000, width: 20, height: 5000 },                
    { x: 3980, y: -2000, width: 50, height: 5000 }                  
];

const checkpoints = [
    { id: 'fogueira_01', x: 1340, y: canvas.height - 250 - 60, width: 60, height: 60 }
];

function initTerrainVisuals() {
    for (let plat of levelPlatforms) {
        plat.visuals = {
            rocks: [],
            grassTop: [],
            vines: [],
            bushes: []
        };

        let renderHeight = Math.min(plat.height, 800); 
        
        let area = plat.width * renderHeight;
        let numRocks = Math.floor(area / 1200); 
        for (let i = 0; i < numRocks; i++) {
            plat.visuals.rocks.push({
                x: Math.random() * (plat.width - 20) + 5,
                y: Math.random() * (renderHeight - 30) + 15, 
                w: Math.random() * 15 + 10,
                h: Math.random() * 10 + 8,
                color: Math.random() > 0.5 ? '#3A2311' : '#52341A', 
                type: Math.random() > 0.6 ? 'rect' : 'arc'
            });
        }

        let numGrass = Math.floor(plat.width / 15);
        for(let i = 0; i <= numGrass; i++) {
            plat.visuals.grassTop.push({
                x: i * 15,
                r: Math.random() * 4 + 6
            });
        }

        let numVines = Math.floor(plat.width / 25);
        for(let i = 0; i < numVines; i++) {
            if(Math.random() > 0.5) {
                plat.visuals.vines.push({
                    x: i * 25 + Math.random() * 10,
                    len: Math.random() * 15 + 10
                });
            }
        }

        let numBushes = Math.floor(plat.width / 150);
        for(let i = 0; i < numBushes; i++) {
            plat.visuals.bushes.push({
                x: Math.random() * (plat.width - 40) + 20,
                size: Math.random() * 8 + 8
            });
        }
    }
}
initTerrainVisuals();

function drawTerrain(ctx, plat) {
    ctx.save();
    ctx.translate(plat.x, plat.y);

    ctx.fillStyle = '#4A2E1B'; 
    ctx.fillRect(0, 10, plat.width, plat.height - 10);
    ctx.fillStyle = '#2C1A0E';
    ctx.fillRect(plat.width - 5, 10, 5, plat.height - 10);
    ctx.fillRect(0, plat.height - 5, plat.width, 5);

    for (let r of plat.visuals.rocks) {
        ctx.fillStyle = r.color;
        if (r.type === 'rect') {
            ctx.fillRect(r.x, r.y, r.w, r.h);
        } else {
            ctx.beginPath();
            ctx.arc(r.x + r.w/2, r.y + r.h/2, r.h/1.5, 0, Math.PI*2);
            ctx.fill();
        }
    }

    ctx.fillStyle = '#176628';
    for (let v of plat.visuals.vines) {
        ctx.beginPath();
        ctx.moveTo(v.x, 10);
        ctx.lineTo(v.x + 5, 10 + v.len);
        ctx.lineTo(v.x + 10, 10);
        ctx.fill();
    }

    ctx.fillStyle = '#1E8A38'; 
    ctx.fillRect(0, 0, plat.width, 12);
    ctx.fillStyle = '#27AE60'; 
    ctx.fillRect(0, 0, plat.width, 8);

    for (let g of plat.visuals.grassTop) {
        ctx.fillStyle = '#27AE60';
        ctx.beginPath();
        ctx.arc(g.x, 2, g.r, 0, Math.PI*2);
        ctx.fill();
    }

    for (let b of plat.visuals.bushes) {
        ctx.fillStyle = '#1E8A38'; 
        ctx.beginPath();
        ctx.arc(b.x, -5, b.size, 0, Math.PI*2);
        ctx.arc(b.x - b.size * 0.6, -3, b.size * 0.7, 0, Math.PI*2);
        ctx.arc(b.x + b.size * 0.6, -3, b.size * 0.7, 0, Math.PI*2);
        ctx.fill();
    }

    ctx.restore();
}

function resize() {
    canvas.width = window.innerWidth;
    const currentHeight = window.innerHeight;
    const diffY = currentHeight - previousHeight;
    
    player.y += diffY;
    camera.y += diffY;
    
    for (let plat of levelPlatforms) {
        plat.y += diffY;
    }
    for (let cp of checkpoints) {
        cp.y += diffY;
    }
    
    canvas.height = currentHeight;
    previousHeight = currentHeight;
}
window.addEventListener('resize', resize);

function drawParallaxLayer(ctx, color, parallaxSpeed, baseY, roughness, scale) {
    ctx.fillStyle = color;
    ctx.beginPath();
    let offsetX = camera.x * parallaxSpeed;
    ctx.moveTo(0, canvas.height);
    for (let x = 0; x <= canvas.width + scale; x += scale) {
        let worldX = x + offsetX;
        let height = Math.sin(worldX * 0.005) * 60 + 
                     Math.sin(worldX * 0.02) * 30 + 
                     Math.sin(worldX * 0.1) * roughness;
        ctx.lineTo(x, baseY - height);
    }
    ctx.lineTo(canvas.width, canvas.height);
    ctx.fill();
}

function drawBackground(ctx) {
    let skyGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    skyGradient.addColorStop(0, "#1c1c38"); 
    skyGradient.addColorStop(0.5, "#42275a"); 
    skyGradient.addColorStop(1, "#734b6d"); 
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawParallaxLayer(ctx, '#2a2638', 0.1, canvas.height - 200, 20, 30);
    drawParallaxLayer(ctx, '#1f1b29', 0.3, canvas.height - 120, 15, 20);
    drawParallaxLayer(ctx, '#110f17', 0.6, canvas.height - 40, 10, 10);

    let fogGradient = ctx.createLinearGradient(0, canvas.height - 300, 0, canvas.height);
    fogGradient.addColorStop(0, "rgba(115, 75, 109, 0)"); 
    fogGradient.addColorStop(1, "rgba(115, 75, 109, 0.4)"); 
    ctx.fillStyle = fogGradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

let saveMessageTimer = 0;
let canSave = true; 

function saveGame(cpId) {
    const data = player.exportSave();
    data.checkpointId = cpId;
    data.fase = 'fase_1'; 
    
    localStorage.setItem('eldoria_save_data', JSON.stringify(data));
    saveMessageTimer = 2.0; 
}

let lastTime = performance.now();

function gameLoop(timestamp) {
    let dt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;
    if (dt > 0.1) dt = 0.1;

    // 1. Atualizações
    player.update(dt, keys, levelPlatforms);
    if (window.vfx) window.vfx.update(dt);

    let isOnCheckpoint = false;
    for (let cp of checkpoints) {
        if (player.isColliding(player, cp)) {
            isOnCheckpoint = true;
            if (keys.action && canSave) {
                saveGame(cp.id);
                canSave = false; 
            }
        }
    }
    if (!keys.action) canSave = true;

    // 2. Câmera
    let targetCamX = player.x + (player.width / 2) - (canvas.width / 2);
    let targetCamY = player.y + (player.height / 2) - (canvas.height / 1.5); 
    camera.x += (targetCamX - camera.x) * 5 * dt;
    camera.y += (targetCamY - camera.y) * 5 * dt;

    // 3. Renderização Estática
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawBackground(ctx);

    // 4. Renderização Translacionada
    ctx.save();
    ctx.translate(-camera.x, -camera.y);

    for (let plat of levelPlatforms) {
        drawTerrain(ctx, plat);
    }

    ctx.fillStyle = 'rgba(255, 215, 0, 0.4)';
    for (let cp of checkpoints) {
        ctx.fillRect(cp.x, cp.y, cp.width, cp.height);
    }

    // Desenha as magias ANTES do jogador, para que as partículas saiam de trás dos pés
    if (window.vfx) window.vfx.draw(ctx);
    
    player.draw(ctx);
    ctx.restore();

    // 5. Interface
    if (saveMessageTimer > 0) {
        saveMessageTimer -= dt;
        ctx.fillStyle = "#FFD700";
        ctx.font = "bold 24px Arial";
        ctx.textAlign = "center";
        ctx.shadowColor = "black";
        ctx.shadowBlur = 4;
        ctx.fillText("PROGRESSO SALVO!", canvas.width / 2, 80);
        ctx.shadowBlur = 0; 
    }

    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
