/* Legends of Eldoria — efeitos de terreno e vento (Canvas 2D)
   Sem dependências. Não altera física, sprites ou controles.
*/
(function (root) {
  'use strict';

  class TerrainWindEffects {
    constructor() {
      this.particles = [];
      this.maxParticles = 130;
      this.lastGrounded = false;
      this.lastGliding = false;
      this.lastJumpsLeft = null;
      this.windAccumulator = 0;
      this.random = Math.random;
    }

    surface(platform) {
      const tag = String(platform.material || platform.surface || platform.type || '').toLowerCase();
      if (/stone|rock|pedra|rocha/.test(tag)) return ['#a0a2a0', '#777b7b', '#c0bcb0'];
      if (/sand|areia|desert/.test(tag)) return ['#e3bf80', '#c99b5d', '#f1d7a2'];
      if (/snow|neve|ice|gelo/.test(tag)) return ['#e9f4fc', '#b9d6e8', '#ffffff'];
      if (/grass|grama|forest|floresta/.test(tag)) return ['#a38b58', '#6e9b51', '#b6a070'];
      // Os terrenos atuais do jogo têm topo de grama e corpo de terra.
      return ['#a38b58', '#6e9b51', '#b6a070'];
    }

    groundBelow(player, platforms) {
      const footX = player.x + player.width / 2;
      const feet = player.y + player.height;
      let closest = null;
      let distance = Infinity;
      for (const platform of platforms) {
        if (footX < platform.x || footX > platform.x + platform.width) continue;
        const delta = platform.y - feet;
        if (delta >= -7 && delta < distance && delta <= 26) {
          closest = platform;
          distance = delta;
        }
      }
      return closest;
    }

    spawnDust(player, platform, amount, power) {
      if (!platform) return;
      const colors = this.surface(platform);
      const x = player.x + player.width / 2;
      const y = platform.y - 2;
      for (let i = 0; i < amount; i++) {
        const side = this.random() * 2 - 1;
        const life = 0.28 + this.random() * 0.34;
        this.add({
          kind: 'dust', x: x + side * 17, y,
          vx: side * (35 + this.random() * 85) * power,
          vy: -(18 + this.random() * 85) * power,
          gravity: 170, drag: 0.94,
          size: 1.5 + this.random() * 3.4,
          color: colors[Math.floor(this.random() * colors.length)],
          life, maxLife: life
        });
      }
    }

    spawnWind(player) {
      const cx = player.x + player.width / 2;
      const cy = player.y + player.height * (0.25 + this.random() * 0.7);
      const side = this.random() < 0.5 ? -1 : 1;
      const life = 0.27 + this.random() * 0.25;
      this.add({
        kind: 'wind', x: cx + side * (12 + this.random() * 22), y: cy,
        vx: side * (15 + this.random() * 20),
        vy: 38 + this.random() * 68,
        gravity: -8, drag: 1,
        size: 9 + this.random() * 18,
        color: '#c7ecff', life, maxLife: life,
        bend: side * (5 + this.random() * 7)
      });
    }

    add(particle) {
      if (this.particles.length >= this.maxParticles) this.particles.shift();
      this.particles.push(particle);
    }

    update(dt, player, platforms) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      dt = Math.min(dt, 0.05);
      const grounded = !!player.grounded;
      const gliding = !!player.isGliding && !grounded;
      const platform = this.groundBelow(player, platforms);
      // Saída do solo: poeira de impulso.
      if (this.lastGrounded && !grounded && player.vy < -80) {
        this.spawnDust(player, platform, 13, 1);
      }
      // Aterrissagem: poeira espalhada para os lados.
      if (!this.lastGrounded && grounded) {
        this.spawnDust(player, platform, 17, 1.15);
      }
      if (gliding) {
        this.windAccumulator += dt;
        while (this.windAccumulator >= 0.025) {
          this.windAccumulator -= 0.025;
          this.spawnWind(player);
        }
      } else {
        this.windAccumulator = 0;
      }
      this.lastGrounded = grounded;
      this.lastGliding = gliding;
      this.lastJumpsLeft = player.jumpsLeft;
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.gravity * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
      }
    }

    draw(ctx) {
      ctx.save();
      for (const p of this.particles) {
        const fade = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = (p.kind === 'wind' ? 0.65 : 0.82) * fade;
        if (p.kind === 'wind') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x - p.bend * 0.5, p.y - p.size * 0.5);
          ctx.quadraticCurveTo(p.x + p.bend, p.y, p.x, p.y + p.size * 0.5);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  root.TerrainWindEffects = TerrainWindEffects;
})(window);
