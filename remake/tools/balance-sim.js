/* Legends of Eldoria — simulação de balanceamento (headless, sem browser)
   Uso: node remake/tools/balance-sim.js [runs]
   Extrai as constantes reais de js/story2.js (inimigos, Fagulha, chefe,
   dificuldades) e roda Monte Carlo 1D dos encontros da serra + chefe.
   Modelo do jogador: foge do cerco, atira no mais perto a cada recarga,
   pula investidas/botes com reação imperfeita, usa Clarão cercado.
   Magia (frente de progressão): fraca/instável no trecho I, média no II,
   firme no III/chefe — premissas explícitas em MAGIC abaixo. */
'use strict';
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'story2.js'), 'utf8');

function grabObj(name) {
  const m = src.match(new RegExp('var ' + name + ' = (\\{[\\s\\S]*?\\n  \\});'));
  if (!m) throw new Error('não achei ' + name);
  return eval('(' + m[1] + ')');
}
function grabNum(name) {
  const m = src.match(new RegExp('(?:var |, )' + name + ' = ([0-9.]+)'));
  if (!m) throw new Error('não achei ' + name);
  return parseFloat(m[1]);
}
const ENEMY = grabObj('ENEMY_TYPES');
const DIFF = grabObj('DIFF_FALLBACK');
const TIER = (() => {
  const m = src.match(/var TIER_SCALE = (\[[\s\S]*?\n  \]);/);
  if (!m) throw new Error('não achei TIER_SCALE');
  return eval('(' + m[1] + ')');
})();
const FAG_DMG = grabNum('FAGULHA_DMG'), FAG_CD = grabNum('FAGULHA_CD');
const CLA_DMG = grabNum('CLARAO_DMG'), CLA_CD = grabNum('CLARAO_CD');
const BOSS_HP = grabNum('BOSS_MAX_HP');
const BOSS_ORB = grabNum('BOSS_ORB_DMG'), BOSS_DASH = grabNum('BOSS_DASH_DMG');
const PLAYER_HP = 100, PLAYER_SPEED = 262, GROUND = 470;

/* premissa da progressão: dano efetivo e chance de a Fagulha falhar */
/* curva real de js/skills.js: falha 38% (xp0) -> ~16% (xp14) -> ~5% */
const MAGIC = {
  seg1: { dmgMult: 1.0, fail: 0.28 },
  seg2: { dmgMult: 1.0, fail: 0.12 },
  seg3: { dmgMult: 1.05, fail: 0.06 },
  boss: { dmgMult: 1.1, fail: 0.04 }
};
/* espelho de serraWaves() (Normal); extraWave ajusta a última onda */
const WAVES = {
  1: [['rastejante', 'rastejante'], ['rastejante', 'rastejante', 'rastejante']],
  2: [['investidora', 'rastejante'], ['rastejante', 'investidora', 'rastejante']],
  3: [['tecela', 'rastejante', 'rastejante'], ['investidora', 'tecela', 'rastejante']]
};

let seed = 1234567;
function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

function spawn(type, x, diff, tier) {
  const b = ENEMY[type];
  return {
    type, x, hp: Math.round(b.hp * diff.hp * tier.hp),
    dmg: Math.round(b.dmg * diff.dmg * tier.dmg),
    dashDmg: Math.round((b.dashDmg || b.dmg) * diff.dmg * tier.dmg),
    orbDmg: Math.round((b.orbDmg || b.dmg) * diff.dmg * tier.dmg),
    orbSpeed: (b.orbSpeed || 200) * (0.9 + 0.1 * diff.speed) * tier.speed,
    speed: b.speed * diff.speed * tier.speed,
    lungeSpeed: (b.lungeSpeed || 340) * diff.speed * tier.speed,
    dashSpeed: (b.dashSpeed || 520) * diff.speed * tier.speed,
    shootEvery: (b.shootEvery || 2.4) * diff.cd * tier.cd,
    cdMult: diff.cd * tier.cd,
    state: 'stalk', stateT: 0, lungeCd: 1.2 * diff.cd, dashCd: 1.1 * diff.cd,
    shootT: 1.4 * diff.cd, side: x < 480 ? -1 : 1, flank: rnd() < 0.5 ? -1 : 1,
    born: 0, enrageT: 0, dashDir: -1, dead: false
  };
}

/* Um encontro (lista de tipos, surgimento escalonado). Retorna
   {time, dmgTaken, died}. skill: 0..1 (reação/precisão do jogador). */
function encounter(types, diff, tier, magic, skill, startHp) {
  const dt = 1 / 30;
  let t = 0, px = 240, php = startHp, invuln = 0, jumpT = -1, fagCd = 0, claCd = 0;
  let queue = types.map((ty, i) => ({ ty, at: i * 1.05 }));
  let enemies = [], orbs = [], dmgTaken = 0;
  const jumpH = () => jumpT < 0 ? 0 : Math.max(0, 640 * jumpT - 825 * jumpT * jumpT);
  while (t < 240) {
    t += dt;
    while (queue.length && queue[0].at <= t) {
      const q = queue.shift();
      enemies.push(spawn(q.ty, rnd() < 0.35 ? 170 : 740, diff, tier));
    }
    enemies = enemies.filter(e => !e.dead);
    if (!enemies.length && !queue.length) break;
    invuln -= dt; fagCd -= dt; claCd -= dt;
    if (jumpT >= 0) { jumpT += dt; if (jumpH() <= 0 && jumpT > 0.2) jumpT = -1; }
    const airborne = jumpH() > 78;

    /* jogador: foge da ameaça terrestre mais perto, fica longe das bordas */
    const ground = enemies.filter(e => e.type !== 'tecela');
    let mv = 0;
    if (ground.length) {
      const near = ground.reduce((a, e) => Math.abs(e.x - px) < Math.abs(a.x - px) ? e : a);
      if (Math.abs(near.x - px) < 260) mv = px < near.x ? -1 : 1;
    }
    if (px < 150) mv = 1; if (px > 730) mv = -1;
    /* reação: pula telegrafia próxima (nem sempre a tempo) */
    const tele = ground.find(e =>
      (e.state === 'telegraph' || e.state === 'lungeTele') && Math.abs(e.x - px) < 330);
    if (tele && jumpT < 0 && rnd() < skill * dt * 4.5) jumpT = 0;
    const orbNear = orbs.find(o => Math.abs(o.x - px) < 120 && Math.sign(o.vx) === Math.sign(px - o.x));
    if (orbNear && jumpT < 0 && rnd() < skill * dt * 4) jumpT = 0;
    px = Math.max(60, Math.min(820, px + mv * PLAYER_SPEED * dt));

    /* Clarão cercado */
    const close = enemies.filter(e => Math.abs(e.x - px) < 210);
    if (close.length >= 2 && claCd <= 0) {
      claCd = CLA_CD;
      close.forEach(e => { e.hp -= CLA_DMG; e.state = 'recover'; e.stateT = 1.7; if (e.hp <= 0) e.dead = true; });
    }
    /* Fagulha no mais perto (auto-mira do jogo), com falha da magia fraca */
    if (fagCd <= 0 && enemies.length) {
      fagCd = FAG_CD;
      if (rnd() >= magic.fail && rnd() < 0.55 + skill * 0.45) {
        const tgt = enemies.reduce((a, e) => Math.abs(e.x - px) < Math.abs(a.x - px) ? e : a);
        let dmg = FAG_DMG * magic.dmgMult;
        if (tgt.type === 'investidora' && tgt.state === 'tired') dmg *= 1.35;
        tgt.hp -= dmg;
        if (tgt.type === 'rastejante') tgt.enrageT = 1.6;
        if (tgt.hp <= 0) tgt.dead = true;
      }
    }

    /* inimigos */
    const pack = enemies.length;
    for (const e of enemies) {
      e.born += dt; e.enrageT = Math.max(0, e.enrageT - dt);
      const dx = px - e.x, adx = Math.abs(dx), dir = dx < 0 ? -1 : 1;
      if (e.type === 'rastejante') {
        e.lungeCd -= dt;
        if (e.state === 'lungeTele') { e.stateT -= dt; e.dashDir = dir; if (e.stateT <= 0) { e.state = 'lunge'; e.stateT = 0.4; } }
        else if (e.state === 'lunge') { e.stateT -= dt; e.x += e.dashDir * e.lungeSpeed * dt; if (e.stateT <= 0) { e.state = 'recover'; e.stateT = 0.65; e.lungeCd = 1.85 * e.cdMult; } }
        else if (e.state === 'recover') { e.stateT -= dt; if (e.stateT <= 0) e.state = 'stalk'; }
        else {
          const want = Math.max(48, Math.min(912, px + e.flank * 52));
          const spd = e.speed * (1 + Math.min(0.3, (pack - 1) * 0.1)) * (e.enrageT > 0 ? 1.45 : 1) * (airborne ? 0.72 : 1) * (adx > 320 ? 1.55 : 1);
          if (Math.abs(want - e.x) > 10) e.x += Math.sign(want - e.x) * spd * dt;
          if (!airborne && adx > 62 && adx < 218 && e.lungeCd <= 0 && e.born > 0.6) { e.state = 'lungeTele'; e.stateT = 0.38; }
        }
      } else if (e.type === 'investidora') {
        e.dashCd -= dt;
        if (e.state === 'stalk') {
          if (adx > 58) e.x += dir * e.speed * (adx > 300 ? 1.35 : 1) * dt;
          if (adx < 435 && adx > 78 && e.dashCd <= 0 && !airborne) { e.state = 'telegraph'; e.stateT = 0.66; }
        } else if (e.state === 'telegraph') { e.stateT -= dt; e.dashDir = dir; if (e.stateT <= 0) { e.state = 'dash'; e.stateT = 0.52; } }
        else if (e.state === 'dash') { e.stateT -= dt; e.x += e.dashDir * e.dashSpeed * dt; if (e.stateT <= 0 || e.x < 40 || e.x > 920) { e.state = 'tired'; e.stateT = 1.55; } }
        else if (e.state === 'tired' || e.state === 'recover') { e.stateT -= dt; if (e.stateT <= 0) { e.state = 'stalk'; e.dashCd = 1.15 * e.cdMult; } }
      } else { /* tecela */
        const hoverX = Math.max(84, Math.min(876, px + e.side * (278 + Math.sin(t * 0.9) * 52)));
        if (Math.abs(hoverX - e.x) > 8) e.x += Math.sign(hoverX - e.x) * e.speed * dt;
        e.shootT -= dt;
        if (e.shootT <= 0 && e.born > 0.6) {
          e.shootT = e.shootEvery;
          const n = (tier === TIER[3] || diff.id === 'dificil') ? 2 : 1;
          for (let i = 0; i < n; i++) {
            const a = Math.atan2((GROUND - 50 - jumpH()) - (GROUND - 114), px - e.x) + (n > 1 ? (i ? 0.13 : -0.13) : 0);
            orbs.push({ x: e.x, y: GROUND - 114, vx: Math.cos(a) * e.orbSpeed, vy: Math.sin(a) * e.orbSpeed, dmg: e.orbDmg });
          }
          if (rnd() < 0.4) e.side = -e.side;
        }
      }
      e.x = Math.max(36, Math.min(924, e.x));
      /* contato */
      if (e.type !== 'tecela' && adx < 44 && !airborne && e.born > 0.5 && invuln <= 0) {
        const d = e.state === 'dash' ? e.dashDmg : e.state === 'lunge' ? Math.round(e.dmg * 1.35) : e.dmg;
        php -= d; dmgTaken += d; invuln = diff.invuln;
        px = Math.max(60, Math.min(820, px + (px < e.x ? -70 : 70)));
        if (php <= 0) return { time: t, dmgTaken, died: true };
      }
    }
    /* orbes */
    orbs = orbs.filter(o => {
      o.x += o.vx * dt; o.y += o.vy * dt;
      if (o.x < -30 || o.x > 990 || o.y > GROUND + 6) return false;
      if (Math.abs(o.x - px) < 34 && Math.abs(o.y - (GROUND - 50 - jumpH())) < 34) {
        if (invuln <= 0) { php -= o.dmg; dmgTaken += o.dmg; invuln = diff.invuln; }
        return false;
      }
      return true;
    });
    if (php <= 0) return { time: t, dmgTaken, died: true };
  }
  return { time: t, dmgTaken, died: false, hpLeft: php };
}

/* Chefe: fases 1/2 por DPS do jogador com pressão (orbes/invocações/
   investidas simplificadas como encontros), fase 3 = 18s coletando
   memórias sob orbes+cerco. Aproximação declarada, não frame-perfect. */
function bossFight(diff, skill) {
  const maxHp = Math.round(BOSS_HP * diff.hp);
  let php = PLAYER_HP, totalT = 0, totalDmg = 0;
  const phases = [
    { hp: maxHp * 0.34, press: ['rastejante', 'rastejante'], orbEvery: 2.3, orbN: diff.id === 'dificil' ? 2 : 1 },
    { hp: maxHp * 0.33, press: ['tecela', 'rastejante'], orbEvery: 3.4, orbN: 2, dash: true },
    { hp: maxHp * 0.33, press: [], orbEvery: 3.6, orbN: 2, memories: true }
  ];
  for (const ph of phases) {
    if (ph.memories) {
      /* 18s de coleta: 5 volleys de orbe + cerco de 2 Rastejantes */
      const enc = encounter(['rastejante', 'rastejante'], diff, TIER[3], MAGIC.boss, skill, php);
      totalT += 18; totalDmg += enc.dmgTaken; php -= enc.dmgTaken;
      const volleys = 18 / ph.orbEvery;
      const orbHitP = (1 - skill) * 0.55;
      const od = Math.round(volleys * ph.orbN * orbHitP) * Math.round(BOSS_ORB * diff.dmg);
      totalDmg += od; php -= od;
      php = Math.min(PLAYER_HP, php + 3 * Math.round(12 * diff.heal)); /* memórias curam */
      if (php <= 0) return { time: totalT, dmgTaken: totalDmg, died: true };
      continue;
    }
    /* tempo de DPS: atira ~70% do tempo (resto é desviar), punição na fase 2 */
    const dps = FAG_DMG * MAGIC.boss.dmgMult * (1 - MAGIC.boss.fail) / FAG_CD *
      (0.55 + skill * 0.3) * (ph.dash ? 1.18 : 1);
    const phaseT = ph.hp / dps;
    totalT += phaseT;
    const enc = encounter(ph.press, diff, TIER[ph.dash ? 2 : 1], MAGIC.boss, skill, php);
    totalDmg += enc.dmgTaken; php -= enc.dmgTaken;
    const volleys = phaseT / (ph.orbEvery * diff.cd);
    const od = Math.round(volleys * ph.orbN * (1 - skill) * 0.5) * Math.round(BOSS_ORB * diff.dmg);
    totalDmg += od; php -= od;
    if (ph.dash) { /* investidas: uma a cada ~4.5s, acerta quem não pula */
      const dashes = phaseT / 4.5;
      const dd = Math.round(dashes * (1 - skill) * 0.8) * Math.round(BOSS_DASH * diff.dmg);
      totalDmg += dd; php -= dd;
    }
    if (ph === phases[0]) php = Math.min(PLAYER_HP, php + Math.round(15 * diff.heal));
    if (php <= 0) return { time: totalT, dmgTaken: totalDmg, died: true };
  }
  return { time: totalT, dmgTaken: totalDmg, died: false, hpLeft: php };
}

const RUNS = parseInt(process.argv[2] || '400', 10);
const SKILL = 0.65; /* jogador mediano: reage, mas erra */
console.log('=== Analítico (Normal, trecho I) ===');
for (const [name, b] of Object.entries(ENEMY)) {
  console.log(`${name}: hp ${b.hp} (${Math.ceil(b.hp / FAG_DMG)} Fagulhas firmes, ` +
    `${Math.ceil(b.hp / (FAG_DMG * MAGIC.seg1.dmgMult))} c/ falha inicial) · dano ${b.dmg}` +
    `${b.dashDmg ? '/' + b.dashDmg + ' investida' : ''}${b.orbDmg ? ' · orbe ' + b.orbDmg : ''} · vel ${b.speed}`);
}
console.log(`chefe: hp ${BOSS_HP} · orbe ${BOSS_ORB} · investida ${BOSS_DASH} · Elian ${PLAYER_HP}hp`);

for (const id of ['facil', 'normal', 'dificil']) {
  const diff = DIFF[id];
  console.log(`\n=== ${id.toUpperCase()} (hp x${diff.hp} · dano x${diff.dmg} · vel x${diff.speed} · cd x${diff.cd} · cura x${diff.heal}) ===`);
  for (const seg of [1, 2, 3]) {
    let waves = WAVES[seg].map(w => w.slice());
    if (diff.extraWave > 0) waves[waves.length - 1].push('rastejante');
    if (diff.extraWave < 0) waves[waves.length - 1].pop();
    let tt = 0, td = 0, deaths = 0;
    for (let r = 0; r < RUNS; r++) {
      let hp = PLAYER_HP, segT = 0, segD = 0, died = false;
      for (const w of waves) {
        const enc = encounter(w, diff, TIER[seg], MAGIC['seg' + seg], SKILL, hp);
        segT += enc.time; segD += enc.dmgTaken; hp -= enc.dmgTaken;
        if (enc.died || hp <= 0) { died = true; break; }
      }
      tt += segT; td += segD; if (died) deaths++;
    }
    console.log(`trecho ${seg}: ${(tt / RUNS).toFixed(1)}s · dano esperado ${(td / RUNS).toFixed(0)}` +
      ` · morte ${(100 * deaths / RUNS).toFixed(0)}% (checkpoint no início, vida cheia)`);
  }
  let tt = 0, td = 0, deaths = 0;
  for (let r = 0; r < RUNS; r++) {
    const b = bossFight(diff, SKILL);
    tt += b.time; td += b.dmgTaken; if (b.died) deaths++;
  }
  console.log(`O Chamador: ${(tt / RUNS).toFixed(0)}s · dano esperado ${(td / RUNS).toFixed(0)}` +
    ` · morte ${(100 * deaths / RUNS).toFixed(0)}% (vida cheia no checkpoint)`);
}
