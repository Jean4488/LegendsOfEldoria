/*
 * LEGENDS OF ELDORIA — SYSTEMS/COMBATE.JS
 * Sistema de combate da fase do adulto: inimigo Sombra, dano nos dois
 * sentidos, partículas, números de dano e morte com dissolução.
 *
 * Uso (game/game.js):
 *   const combate = new SistemaCombate();
 *   combate.adicionarSombra(x, yDoChao);          // y = topo do chão
 *   combate.atualizar(dt, player, levelPlatforms); // a cada frame
 *   combate.desenhar(ctx);                         // dentro da câmera
 *   combate.reiniciar();                           // respawn do jogador
 *
 * O sistema não depende do DOM: só lê player.attackHitbox / player.hp e
 * chama player.takeDamage(). Por isso também roda em teste Node puro
 * (game/tests/combate.test.cjs).
 */

const COMBATE_CONFIG = {
    // Dano do golpe do jogador por etapa do combo (espada de madeira).
    danoJogador: [20, 28],
    // Dano de contato da Sombra e respiro entre um toque e outro.
    danoSombra: 10,
    recargaToqueSombra: 0.9,
    vidaSombra: 60,
    velocidadePatrulha: 55,
    velocidadePerseguicao: 108,
    raioPercepcao: 340,
    raioPatrulha: 130,
    gravidade: 1800
};

/** Retângulos se sobrepõem? Aceita {x,y,width,height} ou {x,y,w,h}. */
function retangulosColidem(a, b) {
    const aw = a.width != null ? a.width : a.w;
    const ah = a.height != null ? a.height : a.h;
    const bw = b.width != null ? b.width : b.w;
    const bh = b.height != null ? b.height : b.h;
    return a.x < b.x + bw && a.x + aw > b.x &&
           a.y < b.y + bh && a.y + ah > b.y;
}

/*
 * Sombra: silhueta escura desenhada em Canvas (sem asset externo) —
 * manto esfarrapado que flutua, capuz e olhos violeta brilhantes,
 * coerente com o céu roxo da fase.
 */
class Sombra {
    /**
     * @param {number} x centro horizontal do nascimento
     * @param {number} yChao topo do chão onde ela nasce
     */
    constructor(x, yChao) {
        this.width = 38;
        this.height = 58;
        this.x = x - this.width / 2;
        this.y = yChao - this.height;
        this.spawnX = x;
        this.vx = 0;
        this.vy = 0;
        this.maxHp = COMBATE_CONFIG.vidaSombra;
        this.hp = this.maxHp;
        this.facingRight = false;
        this.direcaoPatrulha = -1;
        // patrulha | perseguicao | preparando | investida |
        // atordoada | morrendo | morta
        this.estado = 'patrulha';
        this.tempo = Math.random() * 10; // dessincroniza o flutuar
        this.flashTimer = 0;      // clarão ao receber dano
        this.atordoadaTimer = 0;
        this.preparoTimer = 0;    // telegrafia antes da investida
        this.investidaTimer = 0;
        this.recargaAtaque = 0;   // respiro entre investidas
        this.direcaoInvestida = 1;
        this.toqueTimer = 0;      // recarga do dano de contato
        this.morteTimer = 0;
        this.grounded = false;
    }

    get centroX() { return this.x + this.width / 2; }
    get centroY() { return this.y + this.height / 2; }
    get viva() { return this.estado !== 'morrendo' && this.estado !== 'morta'; }

    /**
     * Recebe um golpe. Retorna true se este golpe matou.
     * @param {number} dano
     * @param {number} direcao 1 = empurrada para a direita, -1 = esquerda
     */
    receberDano(dano, direcao) {
        if (!this.viva) return false;
        this.hp = Math.max(0, this.hp - dano);
        this.flashTimer = 0.16;
        this.vx = direcao * 240;
        if (this.hp <= 0) {
            this.estado = 'morrendo';
            this.morteTimer = 0.65;
            this.vy = -60;
            return true;
        }
        this.estado = 'atordoada';
        this.atordoadaTimer = 0.28;
        return false;
    }

    /**
     * @param {number} dt segundos
     * @param {{x:number,y:number,width:number,height:number,isDead:boolean}} player
     * @param {Array} platforms plataformas da fase (AABB)
     */
    atualizar(dt, player, platforms) {
        this.tempo += dt;
        if (this.flashTimer > 0) this.flashTimer -= dt;
        if (this.toqueTimer > 0) this.toqueTimer -= dt;

        if (this.estado === 'morrendo') {
            this.morteTimer -= dt;
            this.y += this.vy * dt; // sobe se dissolvendo
            this.vx *= 0.9;
            this.x += this.vx * dt;
            if (this.morteTimer <= 0) this.estado = 'morta';
            return;
        }
        if (this.estado === 'morta') return;

        // --- IA: patrulha até perceber o jogador, então persegue ---
        const dx = (player.x + player.width / 2) - this.centroX;
        const dy = (player.y + player.height / 2) - this.centroY;
        const percebe = !player.isDead &&
            Math.abs(dx) < COMBATE_CONFIG.raioPercepcao &&
            Math.abs(dy) < 130;

        if (this.recargaAtaque > 0) this.recargaAtaque -= dt;

        if (this.estado === 'atordoada') {
            this.atordoadaTimer -= dt;
            this.vx *= Math.pow(0.001, dt); // freia o empurrão rápido
            if (this.atordoadaTimer <= 0) {
                this.estado = percebe ? 'perseguicao' : 'patrulha';
            }
        } else if (this.estado === 'preparando') {
            // Telegrafia: para, treme e encara. Um golpe aqui interrompe
            // (receberDano troca para 'atordoada').
            this.vx = 0;
            this.facingRight = dx >= 0;
            this.preparoTimer -= dt;
            if (this.preparoTimer <= 0) {
                this.estado = 'investida';
                this.investidaTimer = 0.3;
                this.direcaoInvestida = dx >= 0 ? 1 : -1;
                this.recargaAtaque = 1.8;
            }
        } else if (this.estado === 'investida') {
            this.vx = this.direcaoInvestida * 290;
            this.facingRight = this.direcaoInvestida > 0;
            this.investidaTimer -= dt;
            if (this.investidaTimer <= 0) {
                this.estado = percebe ? 'perseguicao' : 'patrulha';
            }
        } else if (percebe) {
            this.estado = 'perseguicao';
            this.facingRight = dx >= 0;
            // Mantém a distância da espada e só encosta na investida —
            // andar até grudar cancelaria o golpe do jogador sem chance
            // de revide. Perto demais, recua devagar.
            if (Math.abs(dx) > 72) {
                this.vx = Math.sign(dx) * COMBATE_CONFIG.velocidadePerseguicao;
            } else if (this.recargaAtaque <= 0) {
                this.estado = 'preparando';
                this.preparoTimer = 0.75;
                this.vx = 0;
            } else if (Math.abs(dx) < 52) {
                this.vx = -Math.sign(dx || 1) * 62;
            } else {
                this.vx = 0;
            }
        } else {
            this.estado = 'patrulha';
            this.vx = this.direcaoPatrulha * COMBATE_CONFIG.velocidadePatrulha;
            this.facingRight = this.direcaoPatrulha > 0;
            if (this.centroX < this.spawnX - COMBATE_CONFIG.raioPatrulha) {
                this.direcaoPatrulha = 1;
            } else if (this.centroX > this.spawnX + COMBATE_CONFIG.raioPatrulha) {
                this.direcaoPatrulha = -1;
            }
        }

        // --- Física simples: gravidade + colisão AABB com as plataformas ---
        this.vy = Math.min(this.vy + COMBATE_CONFIG.gravidade * dt, 800);

        this.x += this.vx * dt;
        for (const plat of platforms) {
            if (!retangulosColidem(this, plat)) continue;
            if (this.vx > 0) this.x = plat.x - this.width;
            else if (this.vx < 0) this.x = plat.x + plat.width;
            if (this.estado === 'patrulha') this.direcaoPatrulha *= -1;
        }

        this.y += this.vy * dt;
        this.grounded = false;
        for (const plat of platforms) {
            if (!retangulosColidem(this, plat)) continue;
            if (this.vy > 0) {
                this.y = plat.y - this.height;
                this.grounded = true;
            } else if (this.vy < 0) {
                this.y = plat.y + plat.height;
            }
            this.vy = 0;
        }
    }

    /** @param {CanvasRenderingContext2D} ctx coordenadas do mundo */
    desenhar(ctx) {
        if (this.estado === 'morta') return;

        const flutuar = Math.sin(this.tempo * 3) * 3;
        const cx = this.centroX;
        const baseY = this.y + this.height + flutuar;
        const topoY = this.y + flutuar;
        const largura = this.width;

        let alpha = 0.94;
        let escala = 1;
        if (this.estado === 'morrendo') {
            const p = Math.max(0, this.morteTimer / 0.65);
            alpha = p * 0.94;
            escala = 0.55 + 0.45 * p;
        }

        ctx.save();
        ctx.globalAlpha = alpha;
        // Preparando a investida ela treme; investindo, estica.
        const tremor = this.estado === 'preparando'
            ? Math.sin(this.tempo * 42) * 2.2 : 0;
        ctx.translate(cx + tremor, baseY);
        ctx.scale(escala * (this.estado === 'investida' ? 1.18 : 1), escala);

        // Sombra no chão (não flutua junto: ancora a silhueta).
        ctx.fillStyle = 'rgba(5, 3, 12, 0.45)';
        ctx.beginPath();
        ctx.ellipse(0, -flutuar + 2, largura * 0.55, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        const dir = this.facingRight ? 1 : -1;

        // Brilho violeta ao redor do manto.
        ctx.shadowColor = 'rgba(147, 92, 255, 0.85)';
        ctx.shadowBlur = this.estado === 'perseguicao' ? 22 : 13;

        // Manto: capuz arredondado afunilando até a barra esfarrapada.
        const altura = this.height * 1.14;
        const gradiente = ctx.createLinearGradient(0, -altura, 0, 0);
        if (this.flashTimer > 0) {
            gradiente.addColorStop(0, '#f3e8ff');
            gradiente.addColorStop(1, '#a855f7');
        } else {
            gradiente.addColorStop(0, '#241a3d');
            gradiente.addColorStop(0.55, '#120d24');
            gradiente.addColorStop(1, 'rgba(8, 5, 18, 0.92)');
        }
        ctx.fillStyle = gradiente;
        ctx.beginPath();
        ctx.moveTo(dir * 4, -altura - 7); // ponta do capuz, inclinada
        ctx.bezierCurveTo(largura * 0.5, -altura * 0.96, largura * 0.48, -altura * 0.62,
            largura * 0.42, -altura * 0.3);
        // Barra inferior ondulada, como tecido de fumaça.
        const pontas = 5;
        for (let i = 0; i <= pontas; i++) {
            const px = largura * 0.42 - (largura * 0.84 * i) / pontas;
            const onda = Math.sin(this.tempo * 6 + i * 1.7) * 4;
            const py = -6 + (i % 2 === 0 ? onda : -4 + onda * 0.5);
            ctx.lineTo(px, py);
        }
        ctx.bezierCurveTo(-largura * 0.48, -altura * 0.62, -largura * 0.42, -altura * 0.94,
            dir * 4, -altura - 7);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Garras de fumaça dos lados, apontando para onde ela olha.
        ctx.strokeStyle = this.flashTimer > 0 ? '#e9d5ff' : 'rgba(30, 20, 54, 0.95)';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        for (const lado of [-1, 1]) {
            const alcance = lado === dir ? 19 : 11;
            ctx.beginPath();
            ctx.moveTo(lado * largura * 0.34, -altura * 0.48);
            ctx.quadraticCurveTo(
                lado * (largura * 0.34 + alcance),
                -altura * 0.4 + Math.sin(this.tempo * 4 + lado) * 3,
                lado * (largura * 0.34 + alcance * 0.8),
                -altura * 0.24
            );
            ctx.stroke();
        }

        // Olhos brilhantes sob o capuz (somem ao morrer).
        if (this.estado !== 'morrendo') {
            const olhoY = -altura + 17;
            const desloca = dir * 3;
            ctx.shadowColor = '#c084fc';
            ctx.shadowBlur = this.estado === 'preparando' ? 22 : 12;
            ctx.fillStyle = this.estado === 'preparando' ||
                this.estado === 'investida' ? '#f5d0fe' :
                this.estado === 'perseguicao' ? '#f0abfc' : '#c084fc';
            const olhoRaio = this.estado === 'preparando' ? 1.45 : 1;
            for (const lado of [-1, 1]) {
                ctx.beginPath();
                ctx.ellipse(desloca + lado * 6.5, olhoY,
                    3.4 * olhoRaio, 4.2 * olhoRaio,
                    lado * -0.55, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.shadowBlur = 0;
        }

        ctx.restore();

        // Barra de vida sobre a cabeça, só depois do primeiro golpe.
        if (this.viva && this.hp < this.maxHp) {
            const bw = 44;
            const bx = cx - bw / 2;
            const by = topoY - 14;
            ctx.save();
            ctx.fillStyle = 'rgba(10, 6, 20, 0.75)';
            ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
            ctx.fillStyle = '#7e22ce';
            ctx.fillRect(bx, by, bw, 5);
            ctx.fillStyle = '#e879f9';
            ctx.fillRect(bx, by, bw * (this.hp / this.maxHp), 5);
            ctx.restore();
        }
    }
}

/*
 * Coordena as Sombras da fase: nascimento, IA, golpes do jogador,
 * dano de contato, partículas e números de dano.
 */
class SistemaCombate {
    constructor() {
        /** @type {Sombra[]} */
        this.inimigos = [];
        this.nascimentos = []; // {x, yChao} para reiniciar no respawn
        this.particulas = [];
        this.textos = [];      // números de dano flutuantes
        this.derrotadas = 0;
    }

    /** Planta uma Sombra sobre o chão em (x, yChao). */
    adicionarSombra(x, yChao) {
        this.nascimentos.push({ x, yChao });
        const sombra = new Sombra(x, yChao);
        this.inimigos.push(sombra);
        return sombra;
    }

    /** Revive todas as Sombras (respawn do jogador). */
    reiniciar() {
        this.inimigos = this.nascimentos.map(n => new Sombra(n.x, n.yChao));
        this.particulas = [];
        this.textos = [];
        this.derrotadas = 0;
    }

    /** Acompanha o deslocamento vertical das plataformas no resize. */
    deslocarY(dy) {
        for (const n of this.nascimentos) n.yChao += dy;
        for (const inimigo of this.inimigos) inimigo.y += dy;
        for (const p of this.particulas) p.y += dy;
        for (const t of this.textos) t.y += dy;
    }

    get total() { return this.nascimentos.length; }
    get vivas() { return this.inimigos.filter(i => i.viva).length; }

    gerarParticulas(x, y, quantidade, cores, velocidade = 190) {
        for (let i = 0; i < quantidade; i++) {
            const angulo = Math.random() * Math.PI * 2;
            const forca = velocidade * (0.35 + Math.random() * 0.85);
            this.particulas.push({
                x, y,
                vx: Math.cos(angulo) * forca,
                vy: Math.sin(angulo) * forca - 70,
                vida: 0,
                vidaMax: 0.45 + Math.random() * 0.55,
                tamanho: 2 + Math.random() * 4,
                cor: cores[Math.floor(Math.random() * cores.length)]
            });
        }
    }

    gerarTextoDano(x, y, texto, cor) {
        this.textos.push({ x, y, texto, cor, vida: 0, vidaMax: 0.85 });
    }

    /**
     * @param {number} dt segundos
     * @param {object} player instância de Player (game/player.js)
     * @param {Array} platforms plataformas da fase
     */
    atualizar(dt, player, platforms) {
        for (const inimigo of this.inimigos) {
            inimigo.atualizar(dt, player, platforms);
        }

        // Sombras não se atravessam: empurrão mútuo suave.
        for (let i = 0; i < this.inimigos.length; i++) {
            for (let j = i + 1; j < this.inimigos.length; j++) {
                const a = this.inimigos[i];
                const b = this.inimigos[j];
                if (!a.viva || !b.viva || !retangulosColidem(a, b)) continue;
                const empurra = (a.centroX <= b.centroX ? -1 : 1) * 40 * dt;
                a.x += empurra;
                b.x -= empurra;
            }
        }

        this.resolverGolpesDoJogador(player);
        this.resolverContato(player);
        this.atualizarEfeitos(dt);
    }

    resolverGolpesDoJogador(player) {
        const hitbox = player.attackHitbox;
        if (!hitbox || player.isDead) return;
        const etapa = Math.max(1, player.comboStep || 1);
        const dano = COMBATE_CONFIG.danoJogador[etapa - 1] ??
            COMBATE_CONFIG.danoJogador[0];

        for (const inimigo of this.inimigos) {
            if (!inimigo.viva) continue;
            // Cada golpe (etapa do combo) acerta cada Sombra uma vez só;
            // player.hitEnemies é zerado a cada golpe novo em player.js.
            if (player.hitEnemies && player.hitEnemies.includes(inimigo)) continue;
            if (!retangulosColidem(hitbox, inimigo)) continue;

            if (player.hitEnemies) player.hitEnemies.push(inimigo);
            const direcao = inimigo.centroX >= player.x + player.width / 2 ? 1 : -1;
            const matou = inimigo.receberDano(dano, direcao);

            this.gerarParticulas(inimigo.centroX, inimigo.centroY, matou ? 30 : 12,
                ['#c084fc', '#7e22ce', '#2a1b4a', '#f0abfc'], matou ? 260 : 200);
            this.gerarTextoDano(inimigo.centroX, inimigo.y - 20,
                '-' + dano, '#f0abfc');

            if (matou) {
                this.derrotadas++;
                this.gerarTextoDano(inimigo.centroX, inimigo.y - 44,
                    'Sombra derrotada!', '#ffd700');
            }
        }
    }

    resolverContato(player) {
        if (player.isDead || player.invulnerable) return;
        for (const inimigo of this.inimigos) {
            if (!inimigo.viva || inimigo.toqueTimer > 0) continue;
            if (!retangulosColidem(player, inimigo)) continue;

            inimigo.toqueTimer = COMBATE_CONFIG.recargaToqueSombra;
            const direcao = player.x + player.width / 2 >= inimigo.centroX ? 1 : -1;
            player.takeDamage(COMBATE_CONFIG.danoSombra, direcao);
            // A Sombra recua atordoada depois de acertar: abre a janela
            // para o jogador revidar em vez de trocar dano sem parar.
            inimigo.estado = 'atordoada';
            inimigo.atordoadaTimer = 0.55;
            inimigo.vx = -direcao * 220;
            this.gerarParticulas(player.x + player.width / 2,
                player.y + player.height / 2, 10,
                ['#ef4444', '#991b1b', '#fca5a5'], 170);
            this.gerarTextoDano(player.x + player.width / 2, player.y - 16,
                '-' + COMBATE_CONFIG.danoSombra, '#f87171');
            break; // um toque por vez; a invencibilidade cobre o resto
        }
    }

    atualizarEfeitos(dt) {
        for (const p of this.particulas) {
            p.vida += dt;
            p.vy += 520 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
        }
        this.particulas = this.particulas.filter(p => p.vida < p.vidaMax);

        for (const t of this.textos) {
            t.vida += dt;
            t.y -= 42 * dt;
        }
        this.textos = this.textos.filter(t => t.vida < t.vidaMax);
    }

    /** Desenha Sombras, partículas e números (coordenadas do mundo). */
    desenhar(ctx) {
        for (const inimigo of this.inimigos) inimigo.desenhar(ctx);

        for (const p of this.particulas) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, 1 - p.vida / p.vidaMax);
            ctx.fillStyle = p.cor;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.tamanho, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        ctx.save();
        ctx.font = 'bold 17px Arial';
        ctx.textAlign = 'center';
        ctx.shadowColor = 'black';
        ctx.shadowBlur = 4;
        for (const t of this.textos) {
            ctx.globalAlpha = Math.max(0, 1 - t.vida / t.vidaMax);
            ctx.fillStyle = t.cor;
            ctx.fillText(t.texto, t.x, t.y);
        }
        ctx.restore();
    }
}

if (typeof window !== 'undefined') {
    window.EldoriaCombate = { SistemaCombate, Sombra, COMBATE_CONFIG };
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { SistemaCombate, Sombra, COMBATE_CONFIG, retangulosColidem };
}
