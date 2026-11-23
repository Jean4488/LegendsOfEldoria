class Player {
    constructor(x, y) {
        // Posição e Dimensões (Hitbox principal)
        this.x = x;
        this.y = y;
        this.width = 40;
        this.height = 60;

        // Física e Movimentação
        this.vx = 0;
        this.vy = 0;
        this.speed = 300;         // Velocidade de caminhada/corrida
        this.jumpPower = 600;     // Força inicial do pulo
        this.gravity = 1800;      // Gravidade puxando para baixo
        this.terminalVelocity = 800; // Limite de velocidade de queda
        this.friction = 0.8;      // Fricção no chão
        this.airResistance = 0.95;// Controle no ar

        // Estados
        this.grounded = false;
        this.isJumping = false;
        this.facingRight = true;
        this.state = 'idle'; // idle, walk, jump, fall
    }

    update(dt, keys, platforms) {
        // 1. MOVIMENTAÇÃO HORIZONTAL
        let moveDir = 0;
        if (keys.left) moveDir -= 1;
        if (keys.right) moveDir += 1;

        if (moveDir !== 0) {
            this.vx = moveDir * this.speed;
            this.facingRight = moveDir > 0;
        } else {
            // Desaceleração
            if (this.grounded) {
                this.vx *= this.friction;
            } else {
                this.vx *= this.airResistance;
            }
        }

        // 2. MOVIMENTAÇÃO VERTICAL (GRAVIDADE E PULO)
        this.vy += this.gravity * dt;

        // Limite de queda
        if (this.vy > this.terminalVelocity) {
            this.vy = this.terminalVelocity;
        }

        // Início do Pulo
        if (keys.jump && this.grounded) {
            this.vy = -this.jumpPower;
            this.grounded = false;
            this.isJumping = true;
        }

        // Pulo Variável: Se soltar o botão no ar, corta a velocidade vertical
        if (!keys.jump && this.isJumping && this.vy < 0) {
            this.vy *= 0.5; 
            this.isJumping = false; 
        }

        // 3. RESOLUÇÃO DE COLISÕES
        // Move em X
        this.x += this.vx * dt;
        this.checkCollisions(platforms, 'x');

        // Move em Y
        this.y += this.vy * dt;
        this.grounded = false; // Assume que está no ar até colidir com o chão
        this.checkCollisions(platforms, 'y');

        // 4. MÁQUINA DE ESTADOS (Animação)
        if (!this.grounded) {
            if (this.vy < 0) this.state = 'jump';
            else this.state = 'fall';
        } else {
            if (Math.abs(this.vx) > 10) this.state = 'walk';
            else this.state = 'idle';
        }
    }

    checkCollisions(platforms, axis) {
        for (let plat of platforms) {
            if (this.isColliding(this, plat)) {
                if (axis === 'x') {
                    // Colisão horizontal (Paredes)
                    if (this.vx > 0) { // Batendo na direita
                        this.x = plat.x - this.width;
                    } else if (this.vx < 0) { // Batendo na esquerda
                        this.x = plat.x + plat.width;
                    }
                    this.vx = 0;
                } else if (axis === 'y') {
                    // Colisão vertical (Teto ou Chão)
                    if (this.vy > 0) { // Caindo no chão
                        this.y = plat.y - this.height;
                        this.grounded = true;
                        this.isJumping = false;
                    } else if (this.vy < 0) { // Batendo no teto
                        this.y = plat.y + plat.height;
                    }
                    this.vy = 0;
                }
            }
        }
    }

    isColliding(rect1, rect2) {
        return (
            rect1.x < rect2.x + rect2.width &&
            rect1.x + rect1.width > rect2.x &&
            rect1.y < rect2.y + rect2.height &&
            rect1.y + rect1.height > rect2.y
        );
    }

    draw(ctx) {
        ctx.save();
        
        // Espelha o personagem dependendo da direção
        if (!this.facingRight) {
            ctx.translate(this.x + this.width, this.y);
            ctx.scale(-1, 1);
        } else {
            ctx.translate(this.x, this.y);
        }

        // --- ARTE PROVISÓRIA: Aventureiro Medieval ---
        // Corpo (Capa e Roupa)
        ctx.fillStyle = '#2C3E50'; // Cor da túnica
        ctx.fillRect(5, 20, 30, 30);
        
        // Capa esvoaçante (vermelha) atrás
        ctx.fillStyle = '#C0392B';
        ctx.fillRect(-5, 20, 10, 35);
        
        // Rosto/Cabeça
        ctx.fillStyle = '#F1C40F'; // Tom de pele provisório ou elmo dourado
        ctx.fillRect(10, 0, 20, 20);

        // Botas
        ctx.fillStyle = '#8E44AD';
        ctx.fillRect(5, 50, 12, 10); // Bota esquerda
        ctx.fillRect(23, 50, 12, 10); // Bota direita

        // Espada nas costas
        ctx.fillStyle = '#BDC3C7';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(10, 10);
        ctx.lineTo(35, 45); // Lâmina cruzando as costas
        ctx.stroke();

        ctx.restore();
    }
}
