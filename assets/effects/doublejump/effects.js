class VFXSystem {
    constructor() {
        this.particles = [];
        this.maxParticles = 150; // Limite de segurança para manter o FPS alto no Android
    }

    // Método reutilizável para o Pulo Duplo
    createDoubleJumpEffect(x, y) {
        // 1. Onda de Choque (Anel que se expande)
        this.particles.push({
            type: 'ring',
            x: x, y: y,
            radius: 5,
            maxRadius: 35,
            alpha: 0.8,
            life: 0.3,
            maxLife: 0.3
        });

        // 2. Partículas de Energia Mágica (Fagulhas)
        const colors = ['0, 255, 255', '100, 200, 255', '255, 255, 255']; // Ciano, Azul Claro e Branco
        for (let i = 0; i < 15; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 120 + 30; // Velocidade de explosão
            
            this.particles.push({
                type: 'spark',
                x: x + (Math.random() * 16 - 8),
                y: y + (Math.random() * 8 - 4),
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed + 20, // Empurra levemente para baixo (pulo no ar)
                size: Math.random() * 4 + 2,
                color: colors[Math.floor(Math.random() * colors.length)],
                alpha: 1.0,
                life: Math.random() * 0.2 + 0.2, // Vive entre 0.2s e 0.4s
                maxLife: 0.4
            });
        }

        // Remoção de segurança se exceder o limite de partículas
        if (this.particles.length > this.maxParticles) {
            this.particles.splice(0, this.particles.length - this.maxParticles);
        }
    }

    update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            let p = this.particles[i];
            p.life -= dt;
            
            // Remove partículas mortas
            if (p.life <= 0) {
                this.particles.splice(i, 1);
                continue;
            }

            if (p.type === 'ring') {
                // Expande rapidamente e suaviza
                p.radius += (p.maxRadius - p.radius) * 15 * dt;
                p.alpha = Math.max(0, p.life / p.maxLife);
            } else if (p.type === 'spark') {
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                
                // Física da partícula (Desaceleração e gravidade leve)
                p.vy += 250 * dt; 
                p.vx *= 0.92;
                p.vy *= 0.95;
                
                p.size = Math.max(0.1, p.size - 4 * dt);
                p.alpha = Math.max(0, p.life / p.maxLife);
            }
        }
    }

    draw(ctx) {
        ctx.save();
        // globalCompositeOperation = 'lighter' cria um efeito de brilho intenso se as partículas se sobrepõem
        ctx.globalCompositeOperation = 'lighter';
        
        for (let p of this.particles) {
            if (p.type === 'ring') {
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(0, 255, 255, ${p.alpha})`;
                ctx.lineWidth = 3 * p.alpha;
                ctx.stroke();
            } else if (p.type === 'spark') {
                // Brilho exterior (Glow)
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(${p.color}, ${p.alpha * 0.7})`;
                ctx.fill();
                
                // Núcleo intenso da magia
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size * 0.5, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha})`;
                ctx.fill();
            }
        }
        ctx.restore();
    }
}

// Expõe o sistema globalmente para que player.js e game.js possam usá-lo
window.vfx = new VFXSystem();
