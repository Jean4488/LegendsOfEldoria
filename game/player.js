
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

        this.sprites = {
            idle: [], walk: [], jump: [], doublejump: [],
            glide: [], attack: [], attack2: [], hurt: [], die: []
        };
        this.animLoaded = {};
        for (const name of Object.keys(this.sprites)) this.animLoaded[name] = false;
        this.currentAnim = 'idle'; this.currentFrame = 0;
        this.frameTimer = 0; this.globalScale = null;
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
        this.jumpLandingDuration = 0.10;
        this.hasJumped = false;
        this.jumpConfig = { apexThreshold: 150 };

        const analyzeImageBounds = (img, name, index) => {
            img.bbox = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
                try {
                    ctx.drawImage(img, 0, 0);
                    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                    let minX = canvas.width, minY = canvas.height, maxX = -1, maxY = -1;
                    for (let py = 0; py < canvas.height; py++) {
                        for (let px = 0; px < canvas.width; px++) {
                            if (pixels[(py * canvas.width + px) * 4 + 3] > 10) {
                                minX = Math.min(minX, px); minY = Math.min(minY, py);
                                maxX = Math.max(maxX, px); maxY = Math.max(maxY, py);
                            }
                        }
                    }
                    if (maxX >= minX && maxY >= minY) {
                        img.bbox = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
                    }
                } catch (_) { /* usa o tamanho integral se não conseguir ler pixels */ }
            }
            if (name === 'idle' && index === 1 && img.bbox.h > 0) {
                this.globalScale = 75 / img.bbox.h;
            }
        };
        const loadAnimation = (name, index = 1) => {
            const img = new Image();
            const number = String(index).padStart(2, '0');
            img.onload = () => {
                analyzeImageBounds(img, name, index);
                this.sprites[name].push(img);
                loadAnimation(name, index + 1);
            };
            img.onerror = () => { this.animLoaded[name] = true; };
            img.src = '../assets/character/hero/frames/' + name + '_' + number + '.png';
        };
        for (const name of Object.keys(this.sprites)) loadAnimation(name);
    }

    takeDamage(amount, knockbackDir = 1) {
        if (this.invulnerable || this.isDead) return;
        this.hp -= amount;
        this.isAttacking = false; this.comboStep = 0; this.comboQueued = false;
        this.jumpPreparing = false; this.jumpLanding = false;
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

        if (jumpPressed && this.jumpsLeft > 0 && !this.isDead && !this.isHurt) {
            if (this.grounded && this.jumpsLeft === this.maxJumps) {
                this.jumpPreparing = true;
                this.jumpPrepTimer = 0;
                this.jumpWasReleasedDuringPrep = false;
                this.jumpLanding = false;
            } else if (!this.jumpPreparing) this.executeJump();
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
        this.y += this.vy * dt;
        this.grounded = false;
        this.checkCollisions(platforms, 'y');

        if (!wasGrounded && this.grounded && wasFalling && this.hasJumped) {
            this.jumpLanding = true;
            this.jumpLandingTimer = 0;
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
        if (!this.animLoaded[this.currentAnim]) return;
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
        const img = frames ? frames[this.currentFrame] : null;
        if (img && img.complete && img.naturalWidth > 0 && img.bbox) {
            const settings = this.animSettings[this.currentAnim];
            let scale, drawX, drawY;
            if (this.currentAnim === 'jump') {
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
                scale = baseScale * (this.animScale[this.currentAnim] || 1);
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
