/* Legends of Eldoria — Remake · Progressão mágica + Árvore de Habilidades
 *
 * Pedido do Jean: "não era para o personagem já ter poderes, sim ele ir
 * aprendendo, ter falhas no feitiço, ter uma árvore de habilidade algo
 * bem construído". Este arquivo é essa frente inteira:
 *
 *  - Elian começa SEM poderes. Fagulha é aprendida no treino com Tomás
 *    (cap2-inicio, instável), Clarão depois do trecho I da serra
 *    (instável), e o domínio vem ao reacender a lanterna no santuário.
 *  - Falha de feitiço: chance alta no começo que cai com a maestria
 *    (uso bem-sucedido, erro também ensina um pouco), com nós da árvore
 *    e com o domínio. Nunca é bug: fumaça, som de apagar, texto flutuante
 *    diegético ("apagou…", "saiu torta!") e custo justo (recarga um
 *    pouco maior; Clarão falho vira "clarão curto", nunca inútil).
 *    Anti-frustração: 2 falhas seguidas => a próxima é garantida.
 *  - Árvore: 15 nós em 3 ramos (Fagulha / Clarão / Lanterna-Vigília),
 *    pré-requisitos, custos em pontos de memória ganhos em marcos da
 *    história, memórias coletadas e chefão. Efeitos reais via effects().
 *  - Persistência: tudo vive em state.flags.prog (o save do core já
 *    grava flags), com migração segura de saves antigos em ensure().
 *
 * API (window.EldoriaSkills; também module.exports p/ testes em Node):
 *   ensure(state)                  cria/migra/saneia flags.prog
 *   learned(state, 'fagulha'|'clarao'|'lanterna')
 *   failChance(state, spell)       0..1 (chance atual de falhar)
 *   mastery(state, spell)          {xp, level, label, nextAt, frac, casts, fails}
 *   rollCast(state, spell, opts)   {ok, mode, chance, pity, levelUp}
 *                                  opts:{rng, guaranteed, scriptedFail}
 *                                  mode: 'ok'|'apagou'|'torta'|'estourou'|'curto'
 *   recordHit(state, spell)        maestria extra ao acertar inimigo/chefão
 *   addMastery(state, spell, xp)
 *   effects(state)                 números derivados p/ combate/luz/vida
 *   canUnlock(state, id)           {ok, reason}
 *   unlock(state, id)              {ok, reason, node} (gasta pontos, salva via chamador)
 *   tick(state, hooks)             concede pontos de marcos novos (1x cada);
 *                                  hooks:{toast(text), save(), active:bool}
 *   setDominio(state)              reacendeu a lanterna: falha cai pela metade
 *   summaryLines(state)            2 linhas p/ o diário
 *   uiReset(), uiUpdate(G, input, dt) -> 'close'|null, uiDraw(ctx, G, t)
 *
 * Interface p/ as outras frentes (flags novas, todas em state.flags):
 *   prog (objeto, ver freshProg), fagulha_treino_ok, trecho_limpo_1/2/3,
 *   santuario_entrou, lanterna_reacendida_chefe. As flags antigas
 *   fagulha_aprendida / clarao_aprendido / lanterna_recebida continuam
 *   sendo a fonte de "aprendeu ou não".
 */
(function (global) {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  /* ==================== dados da árvore ====================
     fx: chaves *Mult multiplicam, *Add somam, *Cap é teto (mínimo),
     booleanos ligam. effects() parte dos padrões e aplica os nós. */
  var BRANCHES = {
    fagulha: { name: 'Fagulha', sub: 'ofensiva', color: '#ff9a3d', soft: 'rgba(255,154,61,',
      learnFlag: 'fagulha_aprendida', learnHint: 'Elian ainda não aprendeu a Fagulha — o treino é com o vô Tomás, ao entardecer.' },
    clarao: { name: 'Clarão', sub: 'controle', color: '#ffd98a', soft: 'rgba(255,217,138,',
      learnFlag: 'clarao_aprendido', learnHint: 'Elian ainda não aprendeu o Clarão — Tomás ensina depois do primeiro trecho da serra.' },
    lanterna: { name: 'Lanterna da Vigília', sub: 'suporte', color: '#7fd4c1', soft: 'rgba(127,212,193,',
      learnFlag: 'lanterna_recebida', learnHint: 'Elian ainda não recebeu a Lanterna da Vigília.' }
  };
  // posições relativas ao centro da coluna do ramo (constelação subindo)
  var SLOT = [ { dx: 0, y: 386, r: 27 }, { dx: 0, y: 320, r: 24 },
               { dx: -62, y: 254, r: 24 }, { dx: 62, y: 254, r: 24 },
               { dx: 0, y: 188, r: 28 } ];
  var COLX = { fagulha: 188, clarao: 480, lanterna: 772 };

  var NODES = [
    /* ---- ramo Fagulha (ofensiva) ---- */
    { id: 'f1', branch: 'fagulha', slot: 0, icon: '🔥', name: 'Brasa Viva', cost: 1, req: [],
      desc: 'A lembrança acende mais forte: +25% de dano da Fagulha.',
      fx: { fagulhaDmgMult: 1.25 } },
    { id: 'f2', branch: 'fagulha', slot: 1, icon: '🎯', name: 'Mão Firme', cost: 1, req: ['f1'],
      desc: 'Tomás corrige a postura: a Fagulha falha 7 pontos percentuais menos.',
      fx: { fagulhaFailAdd: -0.07 } },
    { id: 'f3', branch: 'fagulha', slot: 2, icon: '💫', name: 'Fagulha Gêmea', cost: 2, req: ['f2'],
      desc: 'Cada conjuração solta uma segunda fagulha menor (60% do dano), um pouquinho desviada.',
      fx: { fagulhaDouble: true } },
    { id: 'f4', branch: 'fagulha', slot: 3, icon: '🌀', name: 'Ritmo da Vigília', cost: 1, req: ['f2'],
      desc: 'Respira, lembra, solta: recarga da Fagulha 30% menor.',
      fx: { fagulhaCdMult: 0.70 } },
    { id: 'f5', branch: 'fagulha', slot: 4, icon: '🌞', name: 'Chama que Não Apaga', cost: 2, req: ['f3', 'f4'],
      desc: 'A mão já sabe o caminho: a Fagulha quase nunca falha (teto de 3%) e causa +25% de dano.',
      fx: { fagulhaFailCap: 0.03, fagulhaDmgMult: 1.25 } },
    /* ---- ramo Clarão (controle) ---- */
    { id: 'c1', branch: 'clarao', slot: 0, icon: '✨', name: 'Peito Aberto', cost: 1, req: [],
      desc: 'A casa inteira acende mais longe: +30% de raio do Clarão.',
      fx: { claraoRadiusMult: 1.30 } },
    { id: 'c2', branch: 'clarao', slot: 1, icon: '🔔', name: 'Voz Firme', cost: 1, req: ['c1'],
      desc: 'O Clarão falha 8 pontos percentuais menos — e, se falhar, sai maior (65% do raio).',
      fx: { claraoFailAdd: -0.08, claraoShortFrac: 0.65 } },
    { id: 'c3', branch: 'clarao', slot: 2, icon: '🏠', name: 'Eco da Casa', cost: 2, req: ['c2'],
      desc: 'O Clarão atordoa as Sombras por +1,2s e causa +50% de dano.',
      fx: { claraoStunAdd: 1.2, claraoDmgMult: 1.5 } },
    { id: 'c4', branch: 'clarao', slot: 3, icon: '💨', name: 'Respiro Curto', cost: 1, req: ['c2'],
      desc: 'O peito enche de novo mais rápido: recarga do Clarão 35% menor.',
      fx: { claraoCdMult: 0.65 } },
    { id: 'c5', branch: 'clarao', slot: 4, icon: '🌅', name: 'Amanhecer Portátil', cost: 2, req: ['c3', 'c4'],
      desc: 'O Clarão nunca falha, empurra o dobro e aquece Elian (+12 de vida).',
      fx: { claraoFailCap: 0, claraoPushMult: 2, claraoHeal: 12 } },
    /* ---- ramo Lanterna / Vigília (suporte) ---- */
    { id: 'l1', branch: 'lanterna', slot: 0, icon: '🏮', name: 'Pavio Longo', cost: 1, req: [],
      desc: 'A chama da lanterna alcança mais longe: +35% de raio de luz no escuro.',
      fx: { lanternRadiusMult: 1.35 } },
    { id: 'l2', branch: 'lanterna', slot: 1, icon: '❤️', name: 'Coração Quente', cost: 1, req: ['l1'],
      desc: 'Quem guarda também é guardado: +20 de vida máxima (e cura 20 ao acender).',
      fx: { maxHpBonus: 20 } },
    { id: 'l3', branch: 'lanterna', slot: 2, icon: '👣', name: 'Passo de Guardião', cost: 1, req: ['l1'],
      desc: 'Pés leves na trilha: +12% de velocidade e fôlego maior depois de um golpe.',
      fx: { moveSpeedMult: 1.12, invulnAdd: 0.35 } },
    { id: 'l4', branch: 'lanterna', slot: 3, icon: '📖', name: 'Memória Viva', cost: 2, req: ['l2'],
      desc: 'Memórias curam o dobro e a maestria dos feitiços sobe 50% mais rápido.',
      fx: { memoryHealMult: 2, masteryMult: 1.5 } },
    { id: 'l5', branch: 'lanterna', slot: 4, icon: '🌙', name: 'Vigília Eterna', cost: 2, req: ['l3', 'l4'],
      desc: 'A lanterna nunca apaga de vez (o escuro tem teto) e Elian sofre 25% menos dano.',
      fx: { darkCap: 0.82, dmgTakenMult: 0.75 } }
  ];
  var NODE_BY_ID = {};
  NODES.forEach(function (n) {
    n.x = COLX[n.branch] + SLOT[n.slot].dx;
    n.y = SLOT[n.slot].y;
    n.r = SLOT[n.slot].r;
    NODE_BY_ID[n.id] = n;
  });
  var TOTAL_COST = NODES.reduce(function (s, n) { return s + n.cost; }, 0); // 21

  /* ==================== marcos -> pontos de memória ====================
     Total numa jogada completa: 14 pontos (árvore custa 21: há escolha).
     tick() concede cada marco uma única vez, quando a flag aparece. */
  var MILESTONES = [
    { id: 'disco',      flag: 'c1_disco_ok',              points: 1, label: 'o disco das sete marcas' },
    { id: 'marta',      flag: 'c1_ajudou_marta',          points: 1, label: 'ajudou Dona Marta no poço' },
    { id: 'treino',     flag: 'fagulha_treino_ok',        points: 1, label: 'primeiro treino com Tomás' },
    { id: 'trecho1',    flag: 'trecho_limpo_1',           points: 1, label: 'trecho I da serra limpo' },
    { id: 'clarao',     flag: 'clarao_aprendido',         points: 1, label: 'aprendeu o Clarão' },
    { id: 'trecho2',    flag: 'trecho_limpo_2',           points: 1, label: 'trecho II da serra limpo' },
    { id: 'trecho3',    flag: 'trecho_limpo_3',           points: 1, label: 'trecho III da serra limpo' },
    { id: 'memoria1',   flag: 'memoria_fagulha_1',        points: 1, label: 'memória da serra I', mastery: { fagulha: 5, clarao: 5 } },
    { id: 'memoria2',   flag: 'memoria_fagulha_2',        points: 1, label: 'memória da serra II', mastery: { fagulha: 5, clarao: 5 } },
    { id: 'memoria3',   flag: 'memoria_fagulha_3',        points: 1, label: 'memória da serra III', mastery: { fagulha: 5, clarao: 5 } },
    { id: 'santuario',  flag: 'santuario_entrou',         points: 1, label: 'entrou no santuário' },
    { id: 'reacender',  flag: 'lanterna_reacendida_chefe', points: 1, label: 'reacendeu a lanterna com memórias' },
    { id: 'chefao',     flag: 'chamador_derrotado',       points: 2, label: 'O Chamador foi calado' }
  ];
  var TOTAL_POINTS = MILESTONES.reduce(function (s, m) { return s + m.points; }, 0); // 14

  /* ==================== maestria / falha ====================
     Fagulha: p = 4% + 34% * e^(-xp/14)  -> xp0 38%, xp14 16,5%, xp28 8,6%, xp60 4,5%
     Clarão:  p = 3% + 27% * e^(-xp/10)  -> xp0 30%, xp10 12,9%, xp20 6,7%, xp30 4,3%
     Depois: + failAdd dos nós, domínio corta pela metade, teto dos nós,
     piso de 1% (Fagulha) — Clarão só chega a 0 com Amanhecer Portátil. */
  var FAIL_CURVE = {
    fagulha: { floor: 0.04, span: 0.34, tau: 14, min: 0.01, xpOk: 0.5, xpFail: 0.3, xpHit: 0.9 },
    clarao:  { floor: 0.03, span: 0.27, tau: 10, min: 0.01, xpOk: 1.5, xpFail: 0.5, xpHit: 1 }
  };
  var MASTERY_LEVELS = [
    { at: 0, label: 'Aprendiz' }, { at: 15, label: 'Firme' },
    { at: 40, label: 'Seguro' }, { at: 85, label: 'Mestre da Vigília' }
  ];
  var FAIL_MODES = {
    fagulha: ['apagou', 'apagou', 'torta', 'torta', 'estourou'],
    clarao: ['curto']
  };
  var FAIL_TEXTS = {
    apagou: ['apagou…', 'apagou na mão…', 'ops — de novo!'],
    torta: ['saiu torta!', 'torta, torta…'],
    estourou: ['estourou cedo!', 'puff…'],
    curto: ['clarão curto…', 'saiu fraquinho…']
  };

  function freshMastery() { return { xp: 0, casts: 0, ok: 0, fails: 0, pity: 0 }; }
  function freshProg() {
    return {
      v: 1, points: 0, nodes: {}, milestones: {}, dominio: false,
      mastery: { fagulha: freshMastery(), clarao: freshMastery() },
      tutorialFizzle: false, failHints: 0
    };
  }

  function flagsOf(state) {
    if (!state || typeof state !== 'object') return {};
    if (!state.flags || typeof state.flags !== 'object') state.flags = {};
    return state.flags;
  }

  /* Cria/migra/saneia flags.prog. Save antigo (sem prog, mas com flags de
     progresso): concede os marcos já cumpridos em silêncio e semeia a
     maestria pelo ponto da história — Continuar nunca quebra nem perde. */
  function ensure(state) {
    var flags = flagsOf(state);
    var prog = flags.prog;
    if (!prog || typeof prog !== 'object' || Array.isArray(prog)) {
      prog = freshProg();
      flags.prog = prog;
      var hadProgress = Object.keys(flags).some(function (k) { return k !== 'prog' && flags[k]; });
      if (hadProgress) migrate(state, prog);
      return prog;
    }
    // saneamento defensivo (save editado/corrompido não pode travar o jogo)
    prog.v = 1;
    prog.points = clamp(Math.floor(isNum(prog.points) ? prog.points : 0), 0, 99);
    prog.dominio = !!prog.dominio;
    prog.tutorialFizzle = !!prog.tutorialFizzle;
    prog.failHints = clamp(Math.floor(isNum(prog.failHints) ? prog.failHints : 0), 0, 99);
    if (!prog.nodes || typeof prog.nodes !== 'object') prog.nodes = {};
    Object.keys(prog.nodes).forEach(function (id) {
      if (!NODE_BY_ID[id] || !prog.nodes[id]) delete prog.nodes[id];
    });
    if (!prog.milestones || typeof prog.milestones !== 'object') prog.milestones = {};
    if (!prog.mastery || typeof prog.mastery !== 'object') prog.mastery = {};
    ['fagulha', 'clarao'].forEach(function (spell) {
      var m = prog.mastery[spell];
      if (!m || typeof m !== 'object') m = prog.mastery[spell] = freshMastery();
      m.xp = clamp(isNum(m.xp) ? m.xp : 0, 0, 999);
      ['casts', 'ok', 'fails', 'pity'].forEach(function (k) {
        m[k] = clamp(Math.floor(isNum(m[k]) ? m[k] : 0), 0, 99999);
      });
    });
    return prog;
  }
  function migrate(state, prog) {
    var flags = flagsOf(state);
    MILESTONES.forEach(function (ms) {
      if (flags[ms.flag]) { prog.milestones[ms.id] = true; prog.points += ms.points; }
    });
    // maestria semeada pelo ponto da história em que o save antigo parou
    var fx = 0, cx = 0;
    if (flags.clarao_aprendido) { fx = Math.max(fx, 12); }
    if (flags.serra_concluida) { fx = Math.max(fx, 24); cx = Math.max(cx, 10); }
    if (flags.lanterna_reacendida_chefe || flags.chamador_derrotado) prog.dominio = true;
    if (flags.chamador_derrotado) { fx = Math.max(fx, 45); cx = Math.max(cx, 18); }
    prog.mastery.fagulha.xp = fx;
    prog.mastery.clarao.xp = cx;
    if (flags.fagulha_aprendida) prog.tutorialFizzle = true;
  }
  function progOf(state) { return ensure(state); }

  function learned(state, what) {
    var flags = flagsOf(state);
    if (what === 'fagulha') return !!flags.fagulha_aprendida;
    if (what === 'clarao') return !!flags.clarao_aprendido;
    if (what === 'lanterna') return !!(flags.lanterna_recebida || flags.c1_guardiao);
    return false;
  }

  function mastery(state, spell) {
    var m = progOf(state).mastery[spell] || freshMastery();
    var level = 0;
    for (var i = 0; i < MASTERY_LEVELS.length; i++) {
      if (m.xp >= MASTERY_LEVELS[i].at) level = i;
    }
    var next = MASTERY_LEVELS[level + 1] || null;
    var base = MASTERY_LEVELS[level].at;
    return {
      xp: m.xp, casts: m.casts, ok: m.ok, fails: m.fails, pity: m.pity,
      level: level, label: MASTERY_LEVELS[level].label,
      nextAt: next ? next.at : null,
      frac: next ? clamp((m.xp - base) / (next.at - base), 0, 1) : 1
    };
  }
  function addMastery(state, spell, xp) {
    var prog = progOf(state);
    var m = prog.mastery[spell];
    if (!m || !isNum(xp)) return null;
    var before = mastery(state, spell).level;
    m.xp = clamp(m.xp + xp * effects(state).masteryMult, 0, 999);
    var after = mastery(state, spell);
    return after.level > before ? after : null;
  }
  function recordHit(state, spell) {
    var curve = FAIL_CURVE[spell];
    if (!curve) return null;
    return addMastery(state, spell, curve.xpHit);
  }

  function effects(state) {
    var prog = progOf(state);
    var eff = {
      fagulhaDmgMult: 1, fagulhaCdMult: 1, fagulhaFailAdd: 0, fagulhaFailCap: 1,
      fagulhaDouble: false,
      claraoRadiusMult: 1, claraoCdMult: 1, claraoFailAdd: 0, claraoFailCap: 1,
      claraoShortFrac: 0.45, claraoStunAdd: 0, claraoDmgMult: 1,
      claraoPushMult: 1, claraoHeal: 0,
      lanternRadiusMult: 1, maxHpBonus: 0, moveSpeedMult: 1, invulnAdd: 0,
      memoryHealMult: 1, masteryMult: 1, darkCap: 1, dmgTakenMult: 1
    };
    NODES.forEach(function (n) {
      if (!prog.nodes[n.id]) return;
      Object.keys(n.fx).forEach(function (k) {
        var v = n.fx[k];
        if (/Mult$/.test(k)) eff[k] *= v;
        else if (/Cap$/.test(k)) eff[k] = Math.min(eff[k], v);
        else if (typeof v === 'boolean') eff[k] = eff[k] || v;
        else if (k === 'claraoShortFrac') eff[k] = Math.max(eff[k], v);
        else eff[k] += v;
      });
    });
    return eff;
  }

  function failChance(state, spell) {
    var curve = FAIL_CURVE[spell];
    if (!curve) return 0;
    var prog = progOf(state);
    var eff = effects(state);
    var xp = prog.mastery[spell].xp;
    var p = curve.floor + curve.span * Math.exp(-xp / curve.tau);
    p += spell === 'fagulha' ? eff.fagulhaFailAdd : eff.claraoFailAdd;
    if (prog.dominio) p *= 0.5;
    p = Math.max(p, curve.min);
    p = Math.min(p, spell === 'fagulha' ? eff.fagulhaFailCap : eff.claraoFailCap);
    return clamp(p, 0, 0.95);
  }

  /* Rola uma conjuração e já registra maestria/pity. Quem chama desenha
     o resultado (projétil, fumaça, clarão curto) conforme o mode. */
  function rollCast(state, spell, opts) {
    opts = opts || {};
    var prog = progOf(state);
    var m = prog.mastery[spell];
    var curve = FAIL_CURVE[spell];
    var chance = failChance(state, spell);
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    var pitySave = m.pity >= 2;
    var ok;
    if (opts.scriptedFail) ok = false;
    else if (opts.guaranteed || pitySave || chance <= 0) ok = true;
    else ok = rng() >= chance;
    m.casts++;
    var mode = 'ok';
    if (ok) { m.ok++; m.pity = 0; }
    else {
      m.fails++; m.pity++;
      var modes = FAIL_MODES[spell];
      mode = modes[Math.floor(rng() * modes.length) % modes.length];
    }
    var levelUp = addMastery(state, spell, ok ? curve.xpOk : curve.xpFail);
    return {
      ok: ok, mode: mode, chance: chance, pity: pitySave && ok,
      levelUp: levelUp,
      text: ok ? '' : FAIL_TEXTS[mode][Math.floor(rng() * FAIL_TEXTS[mode].length)]
    };
  }

  function canUnlock(state, id) {
    var node = NODE_BY_ID[id];
    if (!node) return { ok: false, reason: 'Nó desconhecido.' };
    var prog = progOf(state);
    if (prog.nodes[id]) return { ok: false, reason: 'Já aceso — esse nó já é do Elian.' };
    if (!learned(state, node.branch)) {
      return { ok: false, reason: BRANCHES[node.branch].learnHint };
    }
    var missing = node.req.filter(function (r) { return !prog.nodes[r]; });
    if (missing.length) {
      return { ok: false, reason: 'Antes acenda: ' +
        missing.map(function (r) { return NODE_BY_ID[r].name; }).join(' + ') + '.' };
    }
    if (prog.points < node.cost) {
      return { ok: false, reason: 'Faltam pontos de memória: custa ' + node.cost +
        ', Elian tem ' + prog.points + '. Colete memórias e avance na história.' };
    }
    return { ok: true, reason: '' };
  }
  function unlock(state, id) {
    var check = canUnlock(state, id);
    if (!check.ok) return { ok: false, reason: check.reason, node: NODE_BY_ID[id] || null };
    var prog = progOf(state);
    var node = NODE_BY_ID[id];
    prog.points -= node.cost;
    prog.nodes[id] = true;
    return { ok: true, reason: '', node: node };
  }

  function setDominio(state) {
    var prog = progOf(state);
    var was = prog.dominio;
    prog.dominio = true;
    return !was;
  }

  /* Concede pontos dos marcos cujas flags apareceram (1x cada, p/ sempre).
     hooks.active=false (menu/morte) adia o toast, mas não perde o ponto. */
  function tick(state, hooks) {
    hooks = hooks || {};
    var flags = flagsOf(state);
    var prog = progOf(state);
    var granted = [];
    MILESTONES.forEach(function (ms) {
      if (prog.milestones[ms.id] || !flags[ms.flag]) return;
      prog.milestones[ms.id] = true;
      prog.points = clamp(prog.points + ms.points, 0, 99);
      if (ms.id === 'reacender') prog.dominio = true;
      if (ms.mastery) {
        Object.keys(ms.mastery).forEach(function (spell) {
          addMastery(state, spell, ms.mastery[spell]);
        });
      }
      granted.push(ms);
    });
    if (granted.length) {
      if (hooks.active !== false && typeof hooks.toast === 'function') {
        granted.forEach(function (ms) {
          hooks.toast('✦ +' + ms.points + (ms.points > 1 ? ' pontos' : ' ponto') +
            ' de memória — ' + ms.label + ' (árvore: H)');
        });
      }
      if (typeof hooks.save === 'function') hooks.save();
    }
    return granted;
  }

  function summaryLines(state) {
    var prog = progOf(state);
    var parts = [];
    ['fagulha', 'clarao'].forEach(function (spell) {
      var name = spell === 'fagulha' ? '🔥 Fagulha' : '✨ Clarão';
      if (!learned(state, spell)) { parts.push(name + ': ainda não aprendido' + (spell === 'fagulha' ? 'a' : '')); return; }
      var m = mastery(state, spell);
      parts.push(name + ': ' + m.label + ' · falha ' + Math.round(failChance(state, spell) * 100) + '%');
    });
    var lit = Object.keys(prog.nodes).length;
    return [
      parts.join('   '),
      '🌟 Árvore de Habilidades: ' + lit + '/' + NODES.length + ' nós acesos · ' +
        prog.points + (prog.points === 1 ? ' ponto' : ' pontos') + ' de memória — tecla H'
    ];
  }

  /* ==================== tela da árvore (constelação) ====================
     Desenhada em canvas pelo core (overlay que pausa o jogo, como o
     diário). Navegação: setas/WASD, Enter/E confirma (2 passos), Esc/H
     fecha, toque/clique seleciona e nos botões confirma/cancela. */
  var FONT_UI = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  var FONT_SERIF = 'Georgia, "Times New Roman", serif';
  var ui = {
    sel: 'f1', confirm: null, t: 0, message: '', messageT: 0,
    particles: [], rects: {}, openedAt: 0
  };
  var STARS_UI = [];
  (function () {
    var s = 987654321;
    function rnd() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }
    for (var i = 0; i < 130; i++) {
      STARS_UI.push({ x: 40 + rnd() * 880, y: 30 + rnd() * 480, r: 0.6 + rnd() * 1.6, p: rnd() * 6.28 });
    }
  })();

  function uiReset(G) {
    ui.t = 0; ui.confirm = null; ui.message = ''; ui.messageT = 0;
    ui.particles = [];
    // seleciona o primeiro nó acendível (ou a raiz da Fagulha)
    ui.sel = 'f1';
    if (G && G.state) {
      for (var i = 0; i < NODES.length; i++) {
        if (canUnlock(G.state, NODES[i].id).ok) { ui.sel = NODES[i].id; break; }
      }
    }
  }
  function nodeState(state, node) {
    var prog = progOf(state);
    if (prog.nodes[node.id]) return 'aceso';
    if (!learned(state, node.branch)) return 'nao-aprendeu';
    var missing = node.req.some(function (r) { return !prog.nodes[r]; });
    if (missing) return 'bloqueado';
    if (prog.points < node.cost) return 'sem-pontos';
    return 'disponivel';
  }
  function moveSelection(dirX, dirY) {
    var cur = NODE_BY_ID[ui.sel];
    var best = null, bestScore = 1e9;
    NODES.forEach(function (n) {
      if (n.id === cur.id) return;
      var dx = n.x - cur.x, dy = n.y - cur.y;
      var along = dx * dirX + dy * dirY;
      if (along < 18) return;
      var perp = Math.abs(dx * dirY - dy * dirX);
      var score = along + perp * 2.4;
      if (score < bestScore) { bestScore = score; best = n; }
    });
    if (best) { ui.sel = best.id; ui.confirm = null; return true; }
    return false;
  }
  function inRect(x, y, r) { return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
  function nodeAt(x, y) {
    for (var i = 0; i < NODES.length; i++) {
      var n = NODES[i];
      var dx = x - n.x, dy = y - n.y;
      if (dx * dx + dy * dy <= (n.r + 12) * (n.r + 12)) return n;
    }
    return null;
  }
  function uiSfx(G, name) { try { if (G && G.sfx) G.sfx(name); } catch (e) {} }
  function burstUi(node, color) {
    for (var i = 0; i < 42; i++) {
      var a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 170;
      ui.particles.push({ x: node.x, y: node.y, vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 46, life: 0.7 + Math.random() * 0.7, t: 0,
        color: color, r: 1.6 + Math.random() * 2.6 });
    }
  }
  function doUnlock(G, id) {
    var state = G.state;
    var hpBonusBefore = effects(state).maxHpBonus;
    var res = unlock(state, id);
    ui.confirm = null;
    if (!res.ok) {
      ui.message = res.reason; ui.messageT = 3.2;
      uiSfx(G, 'cancelar');
      return;
    }
    var node = res.node;
    burstUi(node, BRANCHES[node.branch].color);
    uiSfx(G, 'item-raro'); uiSfx(G, 'chama');
    ui.message = '✦ «' + node.name + '» acendeu na constelação de Elian!';
    ui.messageT = 3.2;
    // Coração Quente: vida máxima sobe na hora (escala do cap. II)
    var hpBonusAfter = effects(state).maxHpBonus;
    if (hpBonusAfter > hpBonusBefore && state.maxHp > 20) {
      state.maxHp = 100 + hpBonusAfter;
      state.hp = Math.min(state.maxHp, state.hp + (hpBonusAfter - hpBonusBefore));
    }
    try { if (G.toast) G.toast('🌟 ' + node.name + ' — ' + node.desc); } catch (e) {}
    try { if (G.save) G.save(); } catch (e) {}
  }

  /* Retorna 'close' quando o jogador fecha a árvore; senão null. */
  function uiUpdate(G, input, dt) {
    ui.t += dt;
    if (ui.messageT > 0) ui.messageT -= dt;
    for (var i = ui.particles.length - 1; i >= 0; i--) {
      var p = ui.particles[i];
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt;
      if (p.t >= p.life) ui.particles.splice(i, 1);
    }
    if (!input) return null;
    var pressed = input.pressed || {};
    var pointer = input.pointer || {};

    if (pressed.cancel || pressed.pause || pressed.skills || pressed.diary) {
      if (ui.confirm) { ui.confirm = null; uiSfx(G, 'cancelar'); return null; }
      uiSfx(G, 'clique');
      return 'close';
    }
    var moved = false;
    if (pressed.left) moved = moveSelection(-1, 0);
    else if (pressed.right) moved = moveSelection(1, 0);
    else if (pressed.up) moved = moveSelection(0, -1);
    else if (pressed.down) moved = moveSelection(0, 1);
    if (moved) uiSfx(G, 'clique');

    if (pointer.moved) {
      var hover = nodeAt(pointer.x, pointer.y);
      if (hover && hover.id !== ui.sel && !ui.confirm) ui.sel = hover.id;
    }
    if (pointer.clicked) {
      if (inRect(pointer.x, pointer.y, ui.rects.close)) { uiSfx(G, 'clique'); return 'close'; }
      if (ui.confirm && inRect(pointer.x, pointer.y, ui.rects.confirmBtn)) {
        doUnlock(G, ui.confirm); return null;
      }
      if (ui.confirm && inRect(pointer.x, pointer.y, ui.rects.cancelBtn)) {
        ui.confirm = null; uiSfx(G, 'cancelar'); return null;
      }
      var hit = nodeAt(pointer.x, pointer.y);
      if (hit) {
        if (hit.id === ui.sel && !ui.confirm) {
          var check = canUnlock(G.state, hit.id);
          if (check.ok) { ui.confirm = hit.id; uiSfx(G, 'clique'); }
          else { ui.message = check.reason; ui.messageT = 3.2; uiSfx(G, 'cancelar'); }
        } else {
          ui.sel = hit.id; ui.confirm = null; uiSfx(G, 'clique');
        }
        return null;
      }
      if (ui.confirm) { ui.confirm = null; return null; }
    }
    if (pressed.confirm || pressed.action || pressed.space) {
      if (ui.confirm) { doUnlock(G, ui.confirm); return null; }
      var c = canUnlock(G.state, ui.sel);
      if (c.ok) { ui.confirm = ui.sel; uiSfx(G, 'clique'); }
      else { ui.message = c.reason; ui.messageT = 3.2; uiSfx(G, 'cancelar'); }
    }
    return null;
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function wrap(ctx, text, maxW) {
    var words = String(text).split(/\s+/), lines = [], line = '';
    words.forEach(function (w) {
      var test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; }
      else line = test;
    });
    if (line) lines.push(line);
    return lines;
  }

  function uiDraw(ctx, G, t) {
    var state = G.state;
    var prog = progOf(state);
    var W = 960, H = 540;
    var open = clamp(ui.t / 0.35, 0, 1);
    var ease = 1 - Math.pow(1 - open, 3);
    ctx.save();
    ctx.fillStyle = 'rgba(3,5,18,' + (0.78 * ease) + ')';
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H / 2);
    var sc = 0.96 + 0.04 * ease;
    ctx.scale(sc, sc);
    ctx.translate(-W / 2, -H / 2);
    ctx.globalAlpha = ease;

    var px = 28, py = 18, pw = W - 56, ph = H - 36;
    var bg = ctx.createLinearGradient(0, py, 0, py + ph);
    bg.addColorStop(0, 'rgba(18,20,52,0.98)');
    bg.addColorStop(0.55, 'rgba(10,13,38,0.98)');
    bg.addColorStop(1, 'rgba(7,9,28,0.98)');
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 34;
    ctx.fillStyle = bg;
    roundRect(ctx, px, py, pw, ph, 20); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(232,201,138,0.75)'; ctx.lineWidth = 1.6;
    roundRect(ctx, px, py, pw, ph, 20); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,201,138,0.16)'; ctx.lineWidth = 1;
    roundRect(ctx, px + 7, py + 7, pw - 14, ph - 14, 15); ctx.stroke();
    // estrelas da constelação
    ctx.save();
    roundRect(ctx, px, py, pw, ph, 20); ctx.clip();
    STARS_UI.forEach(function (s) {
      ctx.globalAlpha = ease * (0.25 + 0.55 * Math.abs(Math.sin(t * 0.8 + s.p)));
      ctx.fillStyle = '#e8ecff';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
    });
    ctx.restore();
    ctx.globalAlpha = ease;

    // cabeçalho
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = '27px ' + FONT_SERIF;
    ctx.fillStyle = '#f3e9c8';
    ctx.fillText('🌟 Árvore de Habilidades', px + 30, py + 32);
    ctx.font = 'italic 13.5px ' + FONT_SERIF;
    ctx.fillStyle = '#a9a58f';
    ctx.fillText('cada memória acende um nó da constelação de Elian', px + 32, py + 54);
    // pontos
    var ptsText = '✦ ' + prog.points + (prog.points === 1 ? ' ponto' : ' pontos') + ' de memória';
    ctx.font = 'bold 17px ' + FONT_UI;
    var ptsW = ctx.measureText(ptsText).width + 34;
    var ptsX = px + pw - 64 - ptsW;
    ctx.fillStyle = prog.points > 0 ? 'rgba(84,58,16,0.9)' : 'rgba(16,18,44,0.9)';
    roundRect(ctx, ptsX, py + 18, ptsW, 36, 18); ctx.fill();
    ctx.strokeStyle = prog.points > 0 ? '#ffd98a' : 'rgba(232,201,138,0.4)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, ptsX, py + 18, ptsW, 36, 18); ctx.stroke();
    ctx.fillStyle = prog.points > 0 ? '#ffe9b0' : '#a9a58f';
    ctx.textAlign = 'center';
    ctx.fillText(ptsText, ptsX + ptsW / 2, py + 37);
    // botão fechar
    ui.rects.close = { x: px + pw - 52, y: py + 16, w: 38, h: 38 };
    ctx.fillStyle = 'rgba(16,18,44,0.9)';
    ctx.beginPath(); ctx.arc(px + pw - 33, py + 35, 18, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(232,201,138,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.font = '16px ' + FONT_UI; ctx.fillStyle = '#f3e9c8';
    ctx.fillText('✕', px + pw - 33, py + 36);

    // maestrias (chips sob o cabeçalho)
    var chipY = py + 66;
    [['fagulha', '🔥 Fagulha'], ['clarao', '✨ Clarão']].forEach(function (pair, idx) {
      var spell = pair[0], cx = px + 30 + idx * 452, cw = 436;
      ctx.fillStyle = 'rgba(12,14,40,0.72)';
      roundRect(ctx, cx, chipY, cw, 32, 10); ctx.fill();
      ctx.strokeStyle = 'rgba(232,201,138,0.25)'; ctx.lineWidth = 1;
      roundRect(ctx, cx, chipY, cw, 32, 10); ctx.stroke();
      ctx.textAlign = 'left';
      ctx.font = 'bold 14.5px ' + FONT_UI;
      ctx.fillStyle = '#f3e9c8';
      if (!learned(state, spell)) {
        ctx.fillStyle = '#8b8772';
        ctx.fillText(pair[1] + ' — ainda não aprendid' + (spell === 'fagulha' ? 'a' : 'o'), cx + 14, chipY + 17);
        return;
      }
      var m = mastery(state, spell);
      var fail = Math.round(failChance(state, spell) * 100);
      ctx.fillText(pair[1] + ' · ' + m.label, cx + 14, chipY + 17);
      ctx.font = '13px ' + FONT_UI;
      ctx.fillStyle = fail >= 20 ? '#ffb08a' : (fail >= 8 ? '#ffd98a' : '#a8e6a1');
      ctx.textAlign = 'right';
      ctx.fillText('falha ' + fail + '%' + (prog.dominio ? ' · domínio ✦' : ''), cx + cw - 14, chipY + 17);
      // barrinha de progresso p/ o próximo nível
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      roundRect(ctx, cx + 168, chipY + 13, 128, 8, 4); ctx.fill();
      ctx.fillStyle = BRANCHES[spell].color;
      if (m.frac > 0.01) { roundRect(ctx, cx + 168, chipY + 13, Math.max(8, 128 * m.frac), 8, 4); ctx.fill(); }
    });

    // títulos dos ramos
    Object.keys(BRANCHES).forEach(function (key) {
      var b = BRANCHES[key];
      ctx.textAlign = 'center';
      ctx.font = 'bold 16.5px ' + FONT_SERIF;
      ctx.fillStyle = learned(state, key) ? b.color : '#6f6a58';
      ctx.fillText(b.name, COLX[key], 132);
      ctx.font = 'italic 12px ' + FONT_SERIF;
      ctx.fillStyle = '#8b8772';
      ctx.fillText(learned(state, key) ? b.sub : 'ainda por aprender', COLX[key], 148);
      // halo suave da coluna
      var halo = ctx.createRadialGradient(COLX[key], 285, 10, COLX[key], 285, 190);
      halo.addColorStop(0, b.soft + (learned(state, key) ? '0.10)' : '0.03)'));
      halo.addColorStop(1, b.soft + '0)');
      ctx.fillStyle = halo;
      ctx.fillRect(COLX[key] - 150, 120, 300, 300);
    });

    // ligações da constelação
    NODES.forEach(function (n) {
      n.req.forEach(function (rid) {
        var r = NODE_BY_ID[rid];
        var both = prog.nodes[n.id] && prog.nodes[rid];
        var reachable = prog.nodes[rid] && learned(state, n.branch);
        ctx.save();
        ctx.strokeStyle = both ? BRANCHES[n.branch].color
          : reachable ? BRANCHES[n.branch].soft + '0.55)'
          : 'rgba(140,140,170,0.22)';
        ctx.lineWidth = both ? 2.6 : 1.6;
        if (!both && !reachable) ctx.setLineDash([4, 6]);
        ctx.shadowColor = both ? BRANCHES[n.branch].color : 'transparent';
        ctx.shadowBlur = both ? 9 : 0;
        ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(n.x, n.y); ctx.stroke();
        ctx.restore();
      });
    });

    // nós
    NODES.forEach(function (n) {
      var st = nodeState(state, n);
      var b = BRANCHES[n.branch];
      var sel = ui.sel === n.id;
      var pulse = 1 + Math.sin(t * 4.2) * 0.05;
      ctx.save();
      if (st === 'disponivel') {
        ctx.strokeStyle = b.soft + (0.45 + 0.35 * Math.sin(t * 4.2)) + ')';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(n.x, n.y, (n.r + 8) * pulse, 0, 6.283); ctx.stroke();
      }
      if (sel) {
        ctx.strokeStyle = '#fff6da'; ctx.lineWidth = 2.6;
        ctx.shadowColor = 'rgba(255,220,150,0.8)'; ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 5, 0, 6.283); ctx.stroke();
        ctx.shadowBlur = 0;
      }
      var g = ctx.createRadialGradient(n.x - 8, n.y - 10, 4, n.x, n.y, n.r + 6);
      if (st === 'aceso') {
        g.addColorStop(0, '#fff6da'); g.addColorStop(0.45, b.color); g.addColorStop(1, b.soft + '0.55)');
        ctx.shadowColor = b.color; ctx.shadowBlur = 20;
      } else if (st === 'disponivel') {
        g.addColorStop(0, 'rgba(52,46,96,0.98)'); g.addColorStop(1, 'rgba(22,22,56,0.98)');
      } else if (st === 'sem-pontos') {
        g.addColorStop(0, 'rgba(44,38,70,0.95)'); g.addColorStop(1, 'rgba(18,18,44,0.95)');
      } else {
        g.addColorStop(0, 'rgba(26,28,54,0.92)'); g.addColorStop(1, 'rgba(12,13,34,0.92)');
      }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 6.283); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = st === 'aceso' ? '#fff0c8'
        : st === 'disponivel' ? b.color
        : st === 'sem-pontos' ? 'rgba(255,190,110,0.65)'
        : 'rgba(140,140,175,0.4)';
      ctx.lineWidth = st === 'aceso' || st === 'disponivel' ? 2.4 : 1.5;
      ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.globalAlpha = ease * (st === 'bloqueado' || st === 'nao-aprendeu' ? 0.42 : 1);
      ctx.font = (n.icon.length > 2 ? 17 : 24) + 'px ' + FONT_UI;
      ctx.fillText(st === 'nao-aprendeu' ? '?' : n.icon, n.x, n.y + 1);
      ctx.globalAlpha = ease;
      if (st === 'bloqueado') {
        ctx.font = '13px ' + FONT_UI;
        ctx.fillText('🔒', n.x + n.r - 4, n.y - n.r + 6);
      }
      // nome + custo sob o nó
      ctx.font = (sel ? 'bold ' : '') + '12.5px ' + FONT_UI;
      ctx.fillStyle = st === 'aceso' ? '#ffe9b0' : sel ? '#fff6da' : '#c9c2a8';
      if (st === 'nao-aprendeu') ctx.fillStyle = '#6f6a58';
      var label = st === 'nao-aprendeu' ? '???' : n.name;
      var labelW = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(8,10,30,0.74)';
      roundRect(ctx, n.x - labelW / 2, n.y + n.r + 3, labelW, 17, 8); ctx.fill();
      ctx.fillStyle = st === 'aceso' ? '#ffe9b0' : sel ? '#fff6da' : '#c9c2a8';
      if (st === 'nao-aprendeu') ctx.fillStyle = '#6f6a58';
      ctx.fillText(label, n.x, n.y + n.r + 12);
      if (st !== 'aceso' && st !== 'nao-aprendeu') {
        // selo de custo no canto do nó (não briga com o nome)
        ctx.fillStyle = 'rgba(10,12,34,0.95)';
        ctx.beginPath(); ctx.arc(n.x + n.r - 1, n.y - n.r + 3, 11, 0, 6.283); ctx.fill();
        ctx.strokeStyle = st === 'sem-pontos' ? 'rgba(255,176,138,0.8)' : '#ffd98a';
        ctx.lineWidth = 1.3; ctx.stroke();
        ctx.font = 'bold 10.5px ' + FONT_UI;
        ctx.fillStyle = st === 'sem-pontos' ? '#ffb08a' : '#ffd98a';
        ctx.fillText('✦' + n.cost, n.x + n.r - 1, n.y - n.r + 4);
      }
      ctx.restore();
    });

    // partículas de desbloqueio
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ui.particles.forEach(function (p) {
      ctx.globalAlpha = ease * clamp(1 - p.t / p.life, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
    });
    ctx.restore();
    ctx.globalAlpha = ease;

    // painel de detalhe / confirmação
    var dy = H - 102, dh = 86;
    ctx.fillStyle = 'rgba(9,11,32,0.92)';
    roundRect(ctx, px + 18, dy, pw - 36, dh, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(232,201,138,0.4)'; ctx.lineWidth = 1.2;
    roundRect(ctx, px + 18, dy, pw - 36, dh, 14); ctx.stroke();
    var node = NODE_BY_ID[ui.confirm || ui.sel];
    var nb = BRANCHES[node.branch];
    var nst = nodeState(state, node);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = 'bold 18px ' + FONT_SERIF;
    ctx.fillStyle = nst === 'nao-aprendeu' ? '#8b8772' : nb.color;
    ctx.fillText((nst === 'nao-aprendeu' ? '???' : node.icon + ' ' + node.name) +
      '   ·   ' + nb.name, px + 40, dy + 13);
    ctx.font = '15px ' + FONT_SERIF;
    ctx.fillStyle = '#e6dfc6';
    var desc = nst === 'nao-aprendeu' ? nb.learnHint : node.desc;
    wrap(ctx, desc, pw - 330).slice(0, 2).forEach(function (line, i) {
      ctx.fillText(line, px + 40, dy + 40 + i * 20);
    });
    // estado / custo à direita do detalhe
    ctx.textAlign = 'right';
    ctx.font = 'bold 14.5px ' + FONT_UI;
    var statusText, statusColor;
    if (ui.confirm) { statusText = 'Acender por ' + node.cost + (node.cost > 1 ? ' pontos?' : ' ponto?'); statusColor = '#ffe9b0'; }
    else if (nst === 'aceso') { statusText = '✦ aceso'; statusColor = '#a8e6a1'; }
    else if (nst === 'disponivel') { statusText = 'custa ✦ ' + node.cost + ' — Enter/toque p/ acender'; statusColor = '#ffd98a'; }
    else if (nst === 'sem-pontos') { statusText = 'custa ✦ ' + node.cost + ' · faltam pontos'; statusColor = '#ffb08a'; }
    else if (nst === 'bloqueado') {
      statusText = '🔒 antes: ' + node.req.filter(function (r) { return !prog.nodes[r]; })
        .map(function (r) { return NODE_BY_ID[r].name; }).join(' + ');
      statusColor = '#a9a58f';
    } else { statusText = 'ainda por aprender'; statusColor = '#8b8772'; }
    ctx.fillStyle = statusColor;
    ctx.fillText(statusText, px + pw - 40, dy + 14);
    if (ui.confirm) {
      var bw2 = 150, bh2 = 40, by2 = dy + dh - 52;
      ui.rects.confirmBtn = { x: px + pw - 40 - bw2 * 2 - 12, y: by2, w: bw2, h: bh2 };
      ui.rects.cancelBtn = { x: px + pw - 40 - bw2, y: by2, w: bw2, h: bh2 };
      [['confirmBtn', '✦ Acender', true], ['cancelBtn', 'Voltar', false]].forEach(function (pair) {
        var r = ui.rects[pair[0]];
        ctx.fillStyle = pair[2] ? 'rgba(96,64,18,0.95)' : 'rgba(20,22,52,0.95)';
        roundRect(ctx, r.x, r.y, r.w, r.h, 12); ctx.fill();
        ctx.strokeStyle = pair[2] ? '#ffd98a' : 'rgba(232,201,138,0.45)';
        ctx.lineWidth = 1.8;
        roundRect(ctx, r.x, r.y, r.w, r.h, 12); ctx.stroke();
        ctx.font = 'bold 16px ' + FONT_UI;
        ctx.fillStyle = pair[2] ? '#ffe9b0' : '#d9d2ba';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(pair[1], r.x + r.w / 2, r.y + r.h / 2 + 1);
      });
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    } else {
      ui.rects.confirmBtn = ui.rects.cancelBtn = null;
      ctx.font = '12.5px ' + FONT_UI;
      ctx.fillStyle = '#8b8772';
      ctx.fillText('setas navegam · Enter acende · H/Esc fecha', px + pw - 40, dy + dh - 26);
    }
    if (ui.messageT > 0 && ui.message) {
      ctx.font = 'bold 14.5px ' + FONT_UI;
      var mw = ctx.measureText(ui.message).width + 36;
      ctx.fillStyle = 'rgba(12,14,40,0.94)';
      roundRect(ctx, (W - mw) / 2, dy - 44, mw, 34, 17); ctx.fill();
      ctx.strokeStyle = 'rgba(232,201,138,0.65)'; ctx.lineWidth = 1.3;
      roundRect(ctx, (W - mw) / 2, dy - 44, mw, 34, 17); ctx.stroke();
      ctx.fillStyle = '#ffe9b0';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(ui.message, W / 2, dy - 26);
    }
    ctx.restore();
  }

  var api = {
    NODES: NODES, BRANCHES: BRANCHES, MILESTONES: MILESTONES,
    TOTAL_COST: TOTAL_COST, TOTAL_POINTS: TOTAL_POINTS,
    ensure: ensure, prog: progOf, learned: learned,
    mastery: mastery, addMastery: addMastery, recordHit: recordHit,
    failChance: failChance, rollCast: rollCast, effects: effects,
    canUnlock: canUnlock, unlock: unlock, nodeState: nodeState,
    setDominio: setDominio, tick: tick, summaryLines: summaryLines,
    uiReset: uiReset, uiUpdate: uiUpdate, uiDraw: uiDraw,
    _ui: ui
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.EldoriaSkills = api;
})(typeof window !== 'undefined' ? window : null);
