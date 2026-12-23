/*
 * Testes do sistema de combate (systems/combate.js) em Node puro,
 * sem navegador: node game/tests/combate.test.cjs
 */
'use strict';

const assert = require('node:assert');
const { SistemaCombate, COMBATE_CONFIG } =
    require('../../systems/combate.js');

const CHAO = [{ x: -1000, y: 600, width: 5000, height: 80 }];

function jogadorFake(x = 100) {
    return {
        x, y: 600 - 60, width: 40, height: 60,
        hp: 100, maxHp: 100,
        isDead: false, invulnerable: false,
        attackHitbox: null, comboStep: 0, hitEnemies: [],
        takeDamage(dano) {
            if (this.invulnerable || this.isDead) return;
            this.hp -= dano;
            if (this.hp <= 0) { this.hp = 0; this.isDead = true; }
            else this.invulnerable = true;
        }
    };
}

function avancar(combate, player, segundos) {
    const passo = 1 / 60;
    for (let t = 0; t < segundos; t += passo) {
        combate.atualizar(passo, player, CHAO);
    }
}

// 1. Sombra nasce viva, patrulha longe e persegue de perto.
{
    const combate = new SistemaCombate();
    const sombra = combate.adicionarSombra(900, 600);
    const player = jogadorFake(100);
    avancar(combate, player, 1);
    assert.strictEqual(sombra.estado, 'patrulha');
    assert.strictEqual(sombra.hp, COMBATE_CONFIG.vidaSombra);

    player.x = sombra.centroX - 200;
    avancar(combate, player, 0.2);
    assert.strictEqual(sombra.estado, 'perseguicao');
    console.log('ok 1 - patrulha longe, persegue de perto');
}

// 2. Golpes do jogador: dano por etapa, um acerto por golpe, morte no 3º.
{
    const combate = new SistemaCombate();
    const sombra = combate.adicionarSombra(300, 600);
    const player = jogadorFake(230);
    const golpe = (etapa) => {
        player.comboStep = etapa;
        player.hitEnemies = []; // player.js zera a cada golpe novo
        player.attackHitbox = { x: player.x + 40, y: player.y + 10, w: 45, h: 40 };
        combate.atualizar(1 / 60, player, CHAO);
        player.attackHitbox = null;
    };

    golpe(1);
    assert.strictEqual(sombra.hp, 60 - COMBATE_CONFIG.danoJogador[0]);
    // Mesmo golpe (hitbox ainda ativa) não acerta de novo.
    player.attackHitbox = { x: player.x + 40, y: player.y + 10, w: 45, h: 40 };
    combate.atualizar(1 / 60, player, CHAO);
    player.attackHitbox = null;
    assert.strictEqual(sombra.hp, 60 - COMBATE_CONFIG.danoJogador[0]);

    golpe(2);
    assert.strictEqual(sombra.hp,
        60 - COMBATE_CONFIG.danoJogador[0] - COMBATE_CONFIG.danoJogador[1]);
    assert.ok(sombra.viva);

    golpe(1);
    assert.strictEqual(sombra.hp, 0);
    assert.ok(!sombra.viva);
    assert.strictEqual(combate.derrotadas, 1);
    avancar(combate, player, 1); // dissolução termina
    assert.strictEqual(sombra.estado, 'morta');
    console.log('ok 2 - dano por etapa do combo, sem acerto duplo, morte');
}

// 3. Contato machuca o jogador, respeita invencibilidade e mata.
{
    const combate = new SistemaCombate();
    const sombra = combate.adicionarSombra(300, 600);
    const player = jogadorFake(sombra.x); // encostado
    combate.atualizar(1 / 60, player, CHAO);
    assert.strictEqual(player.hp, 100 - COMBATE_CONFIG.danoSombra);

    // Invencível: encostar de novo não tira mais vida.
    combate.atualizar(1 / 60, player, CHAO);
    assert.strictEqual(player.hp, 100 - COMBATE_CONFIG.danoSombra);

    // Sem invencibilidade e com recarga vencida, o toque volta a doer —
    // e com vida baixa, mata.
    player.invulnerable = false;
    player.hp = COMBATE_CONFIG.danoSombra;
    avancar(combate, player, COMBATE_CONFIG.recargaToqueSombra + 0.1);
    assert.strictEqual(player.hp, 0);
    assert.ok(player.isDead);
    console.log('ok 3 - dano de contato, invencibilidade e morte do jogador');
}

// 4. Reiniciar revive as Sombras e zera o placar (respawn).
{
    const combate = new SistemaCombate();
    combate.adicionarSombra(300, 600);
    combate.adicionarSombra(900, 600);
    combate.inimigos[0].receberDano(999, 1);
    combate.derrotadas = 1;
    combate.reiniciar();
    assert.strictEqual(combate.vivas, 2);
    assert.strictEqual(combate.derrotadas, 0);
    assert.strictEqual(combate.inimigos[0].hp, COMBATE_CONFIG.vidaSombra);
    console.log('ok 4 - reiniciar revive as Sombras');
}

// 5. Perto do jogador ela telegrafa (preparando) e investe; golpe
//    durante o preparo interrompe a investida.
{
    const combate = new SistemaCombate();
    const sombra = combate.adicionarSombra(300, 600);
    const player = jogadorFake(sombra.centroX - 80); // centro a 60px
    avancar(combate, player, 0.1);
    assert.strictEqual(sombra.estado, 'preparando');
    sombra.receberDano(20, 1);
    assert.strictEqual(sombra.estado, 'atordoada');
    console.log('ok 5a - preparo da investida é interrompido por golpe');

    const combate2 = new SistemaCombate();
    const sombra2 = combate2.adicionarSombra(300, 600);
    const player2 = jogadorFake(sombra2.centroX - 80);
    avancar(combate2, player2, 0.1);
    assert.strictEqual(sombra2.estado, 'preparando');
    avancar(combate2, player2, 1.2); // preparo + investida até o contato
    assert.ok(player2.hp < 100, 'investida atingiu o jogador');
    console.log('ok 5b - investida telegrafada atinge quem fica parado');
}

console.log('\nTodos os testes de combate passaram.');
