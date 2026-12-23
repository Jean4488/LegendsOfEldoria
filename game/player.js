
class Player {
    constructor(x, y) {
        this.x = x; this.y = y; this.width = 40; this.height = 60;
        this.vx = 0; this.vy = 0; this.speed = 300;
        this.jumpPower = 750; this.doubleJumpPower = 700;
        this.gravity = 1800; this.terminalVelocity = 800;
        this.glideFallSpeed = 110; this.glideGravity = 450;
        this.friction = 0.8; this.airResistance = 0.95;
        this.grounded = false; this.facingRight = true;
        this.maxJumps = 2; this.jumpsLeft = 2;
        this.isGliding = false; this.usedDoubleJump = false;
        this.prevJumpKey = false; this.prevActionKey = false;
        this.isAttacking = false; this.comboStep = 0;
        this.comboQueued = false; this.attackHitbox = null;
        this.hitEnemies = [];
        this.isHurt = false; this.isDead = false;
        this.invulnerable = false; this.invulnTimer = 0;
        this.hp = 100; this.maxHp = 100; this.xp = 0;
        this.level = 1; this.inventory = [];
        this.equipped = { weapon: 'wooden_sword' };

        this.sprites = {};
        for (const [name, bounds] of Object.entries(heroFrameBounds)) {
            this.sprites[name] = new Array(bounds.length);
        }
        // O pacote contém uma única sequência de espada para as duas etapas.
        this.sprites.attack2 = this.sprites.attack;
        this.currentAnim = 'idle'; this.currentFrame = 0;
        this.frameTimer = 0;
        this.animationFPS = {
            idle: 16, walk: 12, jump: 24, doublejump: 24,
            glide: 12, attack: 12, attack2: 12, hurt: 10, die: 8
        };
        this.animScale = {
            idle: 1, walk: 1.06, jump: 1.29, doublejump: 1.29,
            glide: 1.39, attack: 1, attack2: 1, hurt: 1, die: 1
        };
        this.animSettings = {};
        for (const name of Object.keys(this.sprites)) {
            this.animSettings[name] = {
                targetHeight: 75, offsetX: 0, offsetY: 0, customScale: null
            };
        }

        // Preparação curta: o toque é registrado, mesmo se o botão for solto.
        this.jumpPreparing = false;
        this.jumpPrepTimer = 0;
        this.jumpPrepDuration = 0.10;
        this.jumpWasReleasedDuringPrep = false;
        this.jumpLanding = false;
        this.jumpLandingTimer = 0;
        this.jumpLandingDuration = 0.16;
        // Buffer de entrada: um toque um instante antes do pouso (ou entre
        // quadros) ainda vira pulo ao tocar o chão, em vez de se perder.
        this.jumpBufferTimer = 0;
        this.jumpBufferWindow = 0.14;
        this.hasJumped = false;
        this.jumpConfig = { apexThreshold: 150 };

        this.globalScale = 75 / heroFrameBounds.idle[0][3];
        this.measureLoading = new URLSearchParams(location.search).get('perf') === '1';
    }

    async loadFrame(name, index) {
        const img = new Image();
        const file = name + '_' + String(index + 1).padStart(2, '0') + '.png';
        let timeout;
        try {
            await new Promise((resolve, reject) => {
                const fail = () => reject(new Error('Falha ao carregar ' + file));
                timeout = setTimeout(fail, 15000);
                img.onerror = fail;
                img.onload = () => {
                    if (this.measureLoading) {
                        performance.mark(file + '-carregado');
                    }
                    if (img.decode) img.decode().then(resolve, fail);
                    else resolve();
                };
                img.src = '../assets/character/hero/frames/' + file;
            });
        } catch (error) {
            img.removeAttribute('src');
            throw error;
        } finally {
            clearTimeout(timeout);
            img.onload = img.onerror = null;
        }
        if (this.measureLoading) {
            performance.measure(file + '-espera-decode', file + '-carregado');
        }
        const [x, y, w, h] = heroFrameBounds[name][index];
        img.bbox = { x, y, w, h };
        this.sprites[name][index] = img;
    }

    async loadStartupFrames(onProgress) {
        // Pose inicial e pose do começo da queda a partir do spawn.
        const required = [['idle', 0], ['jump', 9]];
        let done = 0;
        onProgress(done, required.length);
        await Promise.all(required.map(async ([name, index]) => {
            await this.loadFrame(name, index);
            onProgress(++done, required.length);
        }));
    }

    async loadRemainingFrames() {
        const pending = [];
        for (const [name, bounds] of Object.entries(heroFrameBounds)) {
            bounds.forEach((_, index) => {
                if (!this.sprites[name][index]) pending.push({ name, index });
            });
        }
        const worker = async () => {
            while (pending.length) {
                const active = this.currentAnim === 'attack2' ? 'attack' : this.currentAnim;
                const next = pending.findIndex(frame => frame.name === active);
                const [frame] = pending.splice(Math.max(0, next), 1);
                try {
                    await this.loadFrame(frame.name, frame.index);
                } catch (error) {
                    console.warn('[Eldoria]', error.message);
                }
            }
        };
        await Promise.all([worker(), worker(), worker()]);
    }

    takeDamage(amount, knockbackDir = 1) {
        if (this.invulnerable || this.isDead) return;
        this.hp -= amount;
        this.isAttacking = false; this.comboStep = 0; this.comboQueued = false;
        this.jumpPreparing = false; this.jumpLanding = false;
        this.jumpBufferTimer = 0;
        if (this.hp <= 0) {
            this.hp = 0; this.isDead = true;
        } else {
            this.isHurt = true; this.invulnerable = true;
            this.invulnTimer = 1; this.vx = knockbackDir * 150;
            this.vy = -200; this.grounded = false;
        }
    }

    exportSave() {
        return {
            x: this.x, y: this.y, hp: this.hp, maxHp: this.maxHp,
            xp: this.xp, level: this.level, inventory: this.inventory,
            equipped: this.equipped
        };
    }
    importSave(data) { if (data) Object.assign(this, data); }

    executeJump() {
        if (this.isDead || this.isHurt || this.jumpsLeft <= 0) return;
        const first = this.jumpsLeft === this.maxJumps;
        this.vy = first ? -this.jumpPower : -this.doubleJumpPower;
        if (!first) {
            this.usedDoubleJump = true;
            if (typeof window !== 'undefined' && window.vfx &&
                typeof window.vfx.createDoubleJumpEffect === 'function') {
                window.vfx.createDoubleJumpEffect(this.x + this.width / 2, this.y + this.height);
            }
        }
        this.jumpsLeft--;
        this.grounded = false; this.isGliding = false;
        this.jumpPreparing = false; this.jumpLanding = false;
        this.jumpBufferTimer = 0;
        this.hasJumped = true;
        this.currentAnim = first ? 'jump' : 'doublejump';
        this.currentFrame = first ? 3 : 0;
        this.frameTimer = 0;
        if (first && this.jumpWasReleasedDuringPrep) this.vy *= 0.5;
        this.jumpWasReleasedDuringPrep = false;
    }

    update(dt, keys, platforms) {
        if (!Number.isFinite(dt) || dt <= 0) return;
        keys = keys || {};
        platforms = platforms || [];
        if (this.invulnerable) {
            this.invulnTimer -= dt;
            if (this.invulnTimer <= 0) this.invulnerable = false;
        }

        if (!this.isDead && !this.isHurt) {
            let dir = 0;
            if (keys.left) dir--;
            if (keys.right) dir++;
            if (dir !== 0) {
                this.vx = dir * this.speed;
                this.facingRight = dir > 0;
            } else this.vx *= this.grounded ? this.friction : this.airResistance;
        } else this.vx *= this.grounded ? this.friction : this.airResistance;

        const jumpPressed = !!keys.jump && !this.prevJumpKey;
        const jumpReleased = !keys.jump && this.prevJumpKey;
        const actionPressed = !!keys.action && !this.prevActionKey;

        if (jumpPressed) this.jumpBufferTimer = this.jumpBufferWindow;
        else this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

        // O pulo sai do toque atual ou do buffer, se o pouso acabou de
        // acontecer. No ar, com pulos restantes, o toque continua imediato
        // (pulo duplo); o buffer só espera quando não há pulo disponível.
        const bufferedLandingJump =
            this.jumpBufferTimer > 0 && this.grounded && this.jumpsLeft === this.maxJumps;
        if (
            (jumpPressed || bufferedLandingJump) &&
            this.jumpsLeft > 0 &&
            !this.isDead &&
            !this.isHurt
        ) {
            if (this.grounded && this.jumpsLeft === this.maxJumps) {
                this.jumpPreparing = true;
                this.jumpPrepTimer = 0;
                this.jumpWasReleasedDuringPrep = !keys.jump;
                this.jumpLanding = false;
                this.jumpBufferTimer = 0;
            } else if (jumpPressed && !this.jumpPreparing) {
                this.jumpBufferTimer = 0;
                this.executeJump();
            }
        }
        if (this.jumpPreparing) {
            this.jumpPrepTimer += dt;
            if (jumpReleased) this.jumpWasReleasedDuringPrep = true;
            if (this.jumpPrepTimer >= this.jumpPrepDuration) this.executeJump();
        }

        if (!this.grounded && this.vy > 0 && keys.jump &&
            !this.isDead && !this.isHurt && this.usedDoubleJump) {
            this.isGliding = true;
            this.vy = Math.min(this.vy + this.glideGravity * dt, this.glideFallSpeed);
        } else {
            this.isGliding = false;
            this.vy = Math.min(this.vy + this.gravity * dt, this.terminalVelocity);
        }

        // A primeira saída do chão por queda consome somente o primeiro pulo.
        if (!this.grounded && this.jumpsLeft === this.maxJumps && !this.jumpPreparing) {
            this.jumpsLeft = 1;
        }
        if (jumpReleased && !this.jumpPreparing && this.vy < 0 &&
            !this.isDead && !this.isHurt) this.vy *= 0.5;

        if (actionPressed && !this.isDead && !this.isHurt) {
            if (!this.isAttacking) {
                this.isAttacking = true; this.comboStep = 1;
                this.comboQueued = false; this.hitEnemies = [];
            } else if (this.comboStep === 1 && this.currentFrame >= 2) {
                this.comboQueued = true;
            }
        }

        this.x += this.vx * dt;
        this.checkCollisions(platforms, 'x');
        const wasGrounded = this.grounded;
        const wasFalling = this.vy > 0;
        const impactVy = this.vy;
        this.y += this.vy * dt;
        this.grounded = false;
        this.checkCollisions(platforms, 'y');

        // Pouso mais suave: a animação de aterrissagem dura conforme a
        // velocidade da queda (também ao cair de uma plataforma, não só
        // depois de pular) e um pouso forte amortece o avanço horizontal.
        if (!wasGrounded && this.grounded && wasFalling && impactVy > 180) {
            this.jumpLanding = true;
            this.jumpLandingTimer = 0;
            this.jumpLandingDuration = Math.min(0.26, 0.12 + impactVy / 5000);
            if (impactVy > 520) this.vx *= 0.55;
            this.hasJumped = false;
        }
        if (this.jumpPreparing && !this.grounded) this.executeJump();
        if (this.jumpLanding) {
            this.jumpLandingTimer += dt;
            if (this.jumpLandingTimer >= this.jumpLandingDuration) this.jumpLanding = false;
        }

        if (this.isAttacking && this.currentFrame >= 2 && this.currentFrame <= 4) {
            const range = 45;
            this.attackHitbox = {
                x: this.facingRight ? this.x + this.width : this.x - range,
                y: this.y + 10, w: range, h: 40
            };
        } else this.attackHitbox = null;

        let nextAnim = 'idle';
        if (this.isDead) nextAnim = 'die';
        else if (this.isHurt) nextAnim = 'hurt';
        else if (this.isAttacking) nextAnim = this.comboStep === 1 ? 'attack' : 'attack2';
        else if (this.jumpPreparing || this.jumpLanding) nextAnim = 'jump';
        else if (this.isGliding) nextAnim = 'glide';
        else if (!this.grounded) nextAnim = this.usedDoubleJump ? 'doublejump' : 'jump';
        else if (Math.abs(this.vx) > 10) nextAnim = 'walk';

        if (nextAnim !== this.currentAnim) {
            this.currentAnim = nextAnim;
            this.currentFrame = 0;
            this.frameTimer = 0;
        }
        this.prevJumpKey = !!keys.jump;
        this.prevActionKey = !!keys.action;

        const fps = this.animationFPS[this.currentAnim] || 10;
        const frameDuration = 1 / fps;
        this.frameTimer += dt;
        let advances = 0;
        while (this.frameTimer >= frameDuration && advances < 5) {
            this.frameTimer -= frameDuration;
            advances++;
        }
        if (this.frameTimer >= frameDuration) this.frameTimer %= frameDuration;
        const frames = this.sprites[this.currentAnim];
        if (!frames || !frames.length) return;

        if (this.currentAnim === 'jump') {
            const last = frames.length - 1;
            const setFrame = n => {
                this.currentFrame = Math.max(0, Math.min(last, n));
            };
            if (this.jumpPreparing) {
                const p = Math.min(1, this.jumpPrepTimer / this.jumpPrepDuration);
                setFrame(Math.floor(p * 2));
            } else if (this.jumpLanding) {
                const p = Math.min(1, this.jumpLandingTimer / this.jumpLandingDuration);
                setFrame(13 + Math.floor(p * 2));
            } else {
                const t = this.jumpConfig.apexThreshold;
                if (this.vy < -t) {
                    const p = Math.max(0, Math.min(1,
                        (this.vy + this.jumpPower) / (this.jumpPower - t)));
                    setFrame(3 + Math.floor(p * 4));
                } else if (this.vy > t) {
                    const p = Math.max(0, Math.min(1,
                        (this.vy - t) / (this.terminalVelocity - t)));
                    setFrame(10 + Math.floor(p * 2));
                } else setFrame(this.vy < 0 ? 8 : 9);
            }
            return;
        }

        for (let i = 0; i < advances; i++) {
            const anim = this.currentAnim;
            const oneShot = ['doublejump', 'attack', 'attack2', 'hurt', 'die'].includes(anim);
            if (!oneShot) {
                this.currentFrame = (this.currentFrame + 1) % frames.length;
                continue;
            }
            if (this.currentFrame < frames.length - 1) {
                this.currentFrame++;
                continue;
            }
            if (anim === 'attack' || anim === 'attack2') {
                if (this.comboStep === 1 && this.comboQueued) {
                    this.comboStep = 2;
                    this.comboQueued = false;
                    this.currentAnim = 'attack2';
                    this.currentFrame = 0;
                    this.frameTimer = 0;
                    this.hitEnemies = [];
                } else {
                    this.isAttacking = false;
                    this.comboStep = 0;
                }
            }
            if (anim === 'hurt') this.isHurt = false;
            break;
        }
    }

    checkCollisions(platforms, axis) {
        for (const plat of platforms) {
            if (!this.isColliding(this, plat)) continue;
            if (axis === 'x') {
                if (this.vx > 0) this.x = plat.x - this.width;
                else if (this.vx < 0) this.x = plat.x + plat.width;
                this.vx = 0;
            } else if (axis === 'y') {
                if (this.vy > 0) {
                    this.y = plat.y - this.height;
                    this.grounded = true;
                    this.usedDoubleJump = false;
                    if (!this.isDead && !this.isHurt) this.jumpsLeft = this.maxJumps;
                } else if (this.vy < 0) this.y = plat.y + plat.height;
                this.vy = 0;
            }
        }
    }

    isColliding(a, b) {
        return a.x < b.x + b.width && a.x + a.width > b.x &&
               a.y < b.y + b.height && a.y + a.height > b.y;
    }

    draw(ctx) {
        ctx.save();
        if (this.invulnerable && Math.floor(this.invulnTimer * 10) % 2 === 0) {
            ctx.globalAlpha *= 0.5;
        }
        if (!this.facingRight) {
            ctx.translate(this.x + this.width, this.y);
            ctx.scale(-1, 1);
        } else ctx.translate(this.x, this.y);

        const frames = this.sprites[this.currentAnim];
        let pose = this.currentAnim;
        let img = frames[this.currentFrame];
        if (!img) {
            // Enquanto decodifica, usa o quadro disponível mais próximo da mesma ação.
            for (let distance = 1; distance < frames.length && !img; distance++) {
                img = frames[this.currentFrame - distance] || frames[this.currentFrame + distance];
            }
            if (!img) {
                pose = 'idle';
                img = this.sprites.idle[0];
            }
        }
        if (img && img.complete && img.naturalWidth > 0 && img.bbox) {
            const settings = this.animSettings[pose];
            let scale, drawX, drawY;
            if (pose === 'jump') {
                // Dimensões dos PNGs de Jump: 445 x 223.
                // Escala e âncora constantes evitam variação de tamanho entre quadros.
                scale = 75 / 195;
                const spriteCenterX = 225;
                const spriteBaseY = 207;
                drawX = this.width / 2 - spriteCenterX * scale + settings.offsetX;
                drawY = this.height - spriteBaseY * scale + settings.offsetY;
            } else {
                // Mantém exatamente o comportamento anterior de Idle/Walk/etc.
                const baseScale = this.globalScale ||
                    settings.targetHeight / Math.max(1, img.bbox.h);
                scale = baseScale * (this.animScale[pose] || 1);
                if (settings.customScale != null) scale = settings.customScale;
                const centerX = (img.bbox.x + img.bbox.w / 2) * scale;
                const bottomY = (img.bbox.y + img.bbox.h) * scale;
                drawX = this.width / 2 - centerX + settings.offsetX;
                drawY = this.height - bottomY + settings.offsetY;
            }
            ctx.drawImage(img, drawX, drawY,
                img.naturalWidth * scale, img.naturalHeight * scale);
        } else {
            ctx.fillStyle = '#2C3E50'; ctx.fillRect(5, 20, 30, 30);
            ctx.fillStyle = '#C0392B'; ctx.fillRect(-5, 20, 10, 35);
            ctx.fillStyle = '#F1C40F'; ctx.fillRect(10, 0, 20, 20);
        }
        ctx.restore();
    }
}
