// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do the president's decisions (economy, policy, doctrine, intelligence) visibly change how intelligent soldiers fight in a god-view ragdoll battle?
// Date: 2026-12-03
'use strict';
// campaign.js: the president's two views. The OFFICE: indices, the treasury and its ledger, tax,
// ministries, war bonds, decrees, rival leaders and the doctrine dial. The WORLD (god view): the
// continent, provinces with their cities and buildings, armies, spies, attacks. And the months
// between: income, upkeep, construction, rivals who grow, plot and strike.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const IDX = [
  ['economy', 'Economy', '#6f8a3c', ['Economy', 'Scales tax income.', 'Grows with factories and welfare,', 'shrinks with heavy debt.']],
  ['opinion', 'Public Opinion', '#5d7894', ['Public Opinion', 'Soldier morale rises with it.', 'At 0: a coup ends your presidency.', 'Veterans dying hurts it most.']],
  ['welfare', 'Welfare', '#a0703c', ['Welfare', 'Morale, people growth, Opinion.', 'Falls hard when veterans die.']],
  ['readiness', 'Readiness', '#a3402c', ['Readiness', 'Artillery strikes per battle', 'and aim of every soldier.']],
  ['intel', 'Intelligence', '#6c4f8c', ['Intelligence', 'Spies per month, how well you', 'see enemy armies, early warnings.']],
  ['education', 'Education', '#3f7a7a', ['Education', 'The IQ of new recruits.', 'Universities also push doctrine', 'toward initiative.']],
];
const IDX_NAME = Object.fromEntries(IDX.map(i => [i[0], i[1]]));
const MINISTRIES = [['military', 'War Ministry', 'readiness'], ['education', 'Education Ministry', 'education'], ['welfare', 'Welfare Ministry', 'welfare'], ['intel', 'Intelligence Service', 'intel']];
const TAXES = [10, 20, 30, 40];
const RIVALS = {
  varn: { leader: 'Marshal Kroth', title: 'Warmonger', line: ['Attacks early and often.', 'Obedient troops, low IQ, many guns.'], doctrine: -60, iq: 86, mix: [0.7, 0.22, 0.08], factor: 0.85, chance: 0.75, growth: 1 },
  olm: { leader: 'Chancellor Ivra', title: 'Builder', line: ['Grows rich, fortifies everything.', 'Joins the war in month 8.'], doctrine: -10, iq: 94, mix: [0.55, 0.35, 0.1], factor: 1.3, chance: 0.4, growth: 0 },
  selk: { leader: 'Premier Dask', title: 'Opportunist', line: ['Trades while you look strong.', 'Stabs when you look weak.'], doctrine: 30, iq: 97, mix: [0.5, 0.2, 0.3], factor: 1.0, chance: 0.6, growth: -1 },
};
// [tac, tech, psy, cmd] by province order (0 is the capital)
const START = {
  aster: [[5, 2, 0, 1], [8, 2, 1, 1], [4, 1, 0, 0], [3, 0, 0, 0], [4, 1, 0, 0], [3, 0, 1, 0], [3, 0, 0, 0]],
  varn: [[9, 2, 1, 1], [4, 1, 0, 0], [6, 1, 0, 0], [5, 1, 0, 1], [6, 2, 0, 0], [5, 1, 1, 0], [4, 0, 0, 0]],
  olm: [[8, 3, 1, 1], [6, 2, 0, 0], [5, 2, 0, 1], [5, 1, 1, 0], [6, 2, 0, 0], [4, 1, 0, 0], [5, 1, 0, 0]],
  selk: [[7, 2, 2, 1], [5, 1, 1, 0], [4, 1, 1, 0], [5, 1, 0, 0], [4, 0, 1, 0], [4, 1, 0, 0]],
};
const START_BUILD = {
  aster: [['factory', 'barracks', 'academy'], [], ['farm'], ['farm'], ['university'], ['radio'], []],
  varn: [['factory', 'barracks', 'radio', 'academy'], [], ['barracks'], ['factory'], ['fort'], [], []],
  olm: [['factory', 'bank', 'university'], ['farm'], ['factory'], ['fort'], ['farm'], [], []],
  selk: [['bank', 'factory', 'radio'], ['farm'], ['intel'], [], [], []],
};
const DECREES = [
  { id: 'conscript', name: 'Conscription', fx: { opinion: -8 }, doc: -5, money: 0, note: '+6 Tactical recruits', act: c => c.addTroops(c.capital(), 'tac', 6) },
  { id: 'wartax', name: 'War Tax', fx: { opinion: -6, economy: -2 }, money: 90, note: 'The people pay for the war' },
  { id: 'propaganda', name: 'Propaganda Ministry', fx: { opinion: 10 }, doc: -12, money: -30, note: 'One voice. One will.' },
  { id: 'freepress', name: 'Free Press', fx: { opinion: 4, intel: 5 }, doc: 12, money: 0, note: 'Truth makes thinkers' },
  { id: 'grants', name: 'University Grants', fx: { education: 12 }, doc: 8, money: -50, note: 'Smarter recruits' },
  { id: 'martial', name: 'Martial Law', fx: { readiness: 10, welfare: -6 }, doc: -15, money: 0, note: 'Order above all' },
  { id: 'spynet', name: 'Spy Network', fx: { intel: 18 }, money: -30, note: 'Eyes in every capital' },
  { id: 'arms', name: 'Arms Factories', fx: { readiness: 14 }, money: -25, note: 'More shells' },
  { id: 'works', name: 'Public Works', fx: { economy: 10, welfare: 3 }, money: -50, note: 'Roads, rails, jobs' },
  { id: 'drill', name: 'Officer Training', fx: { readiness: 3 }, money: -40, note: '+1 xp to every soldier', act: c => c.allSoldiers().forEach(r => { r.xp += 1; }) },
  { id: 'ration', name: 'Rationing', fx: { welfare: -6 }, money: 40, note: 'Tighten the belts' },
  { id: 'address', name: 'Presidential Address', fx: { opinion: 6 }, money: 0, note: 'The nation listens' },
  { id: 'codes', name: 'Codebreaking', fx: { intel: 4 }, money: -15, note: '+1 spy this month', act: c => { c.spies++; } },
  { id: 'pensions', name: "Veterans' Pensions", fx: { welfare: 12, opinion: 3 }, money: -40, note: 'Honour the soldiers' },
  { id: 'liberty', name: 'Civil Liberties Act', fx: { opinion: 6, readiness: -6 }, doc: 15, money: 0, note: 'Free minds, bold soldiers' },
  { id: 'oath', name: 'Loyalty Oath', fx: { opinion: -2, readiness: 6 }, doc: -10, money: 0, note: 'Swear to the Republic' },
];
const SHORT_B = { factory: 'Factory', farm: 'Farmland', barracks: 'Barracks', academy: 'Academy', university: 'University', radio: 'Radio', intel: 'Intel Bureau', hospital: 'Hospital', bank: 'Bank', fort: 'Fortress' };
const MAPX = 476, MAPY = 382, PANEL_X = 944;

class Campaign {
  constructor() {
    this.world = new World(CONFIG.mapSeed);
    this.p = this.world.prov;
    this.turn = 1; this.money = tune.startMoney; this.debt = 0; this.tax = 20;
    this.ministry = { military: 1, education: 1, welfare: 1, intel: 1 };
    this.idx = { economy: tune.startEconomy, opinion: tune.startOpinion, welfare: tune.startWelfare, readiness: tune.startReadiness, intel: tune.startIntel, education: tune.startEducation };
    this.doctrine = tune.startDoctrine;
    this.atWar = { varn: true, olm: false, selk: false };
    this.view = 'office';
    const dorsk = this.p.find(p => p.name === 'Dorsk') || this.p.find(p => p.owner === 'varn');
    this.sel = dorsk.id;
    const rv = this.p.find(p => p.name === 'Rhen Valley') || this.capital();
    this.cam = { x: (rv.cx + dorsk.cx) / 2, y: (rv.cy + dorsk.cy) / 2, z: 0.62 };
    this.steps = { signed: false, map: false, spied: false, attacked: false };
    this.defenses = []; this.plans = []; this.moved = new Set(); this.spied = new Set(); this.pins = new Set();
    this.ledger = {}; this.history = []; this.notice = ''; this.noticeT = 0; this.ending = null; this.mapDirty = true;
    this.modal = null; this.pending = null; this.signed = null; this.spies = 0; this.hand = [];
    // buildings at the start, then the people
    for (const p of this.p) { p.buildings = []; p.roster = []; }
    // the opening front: Rhen Valley holds Aster's field army, Dorsk is Varn's thin outpost
    for (const [nat, name] of [['aster', 'Rhen Valley'], ['varn', 'Dorsk']]) {
      const f = this.p.find(p => p.name === name), o = this.own(nat).find(p => p.order === 1);
      if (f && o && f !== o) { const t = f.order; f.order = o.order; o.order = t; }
    }
    for (const nat of ['aster', 'varn', 'olm', 'selk']) {
      this.own(nat).sort((a, b) => a.order - b.order).forEach((p, i) => { p.buildings = (START_BUILD[nat][i] || []).map(kind => ({ kind, left: 0 })); });
    }
    for (const nat of ['aster', 'varn', 'olm', 'selk']) {
      const opt = nat === 'aster' ? { iqBase: this.recruitIQ(), doctrine: this.doctrine } : { iqBase: RIVALS[nat].iq, doctrine: RIVALS[nat].doctrine };
      this.own(nat).sort((a, b) => a.order - b.order).forEach((p, i) => {
        const [a, b, c, d] = START[nat][i] || [3, 0, 0, 0];
        const add = (type, n, xp) => { for (let k = 0; k < n; k++) p.roster.push(makePerson(nat, type, Object.assign({ xp: xp(k) }, opt))); };
        add('tac', a, k => k < 2 && i < 2 ? tune.xpVeteran : 0); add('tech', b, () => 0); add('psy', c, () => 0); add('cmd', d, () => tune.xpVeteran);
      });
    }
    this.newTurn(true);
  }

  // ---- Questions about the state ------------------------------------------------------------
  own(nat = 'aster') { return this.p.filter(p => p.owner === nat); }
  capital(nat = 'aster') { return this.p.find(p => p.owner === nat && p.city === 'capital' && p.home === nat) || this.own(nat)[0]; }
  allSoldiers(nat = 'aster') { return this.own(nat).flatMap(p => p.roster); }
  count(kind, nat = 'aster') { let n = 0; for (const p of this.own(nat)) for (const b of p.buildings) if (b.kind === kind && b.left <= 0) n++; return n; }
  has(p, kind) { return p.buildings.some(b => b.kind === kind && b.left <= 0); }
  slots(p) { return p.city === 'capital' ? 5 : p.city === 'city' ? 4 : p.city === 'town' ? 3 : 2; }
  adj(p) { return [...p.adj].map(j => this.p[j]); }
  borders(p) { return this.adj(p).some(q => q.owner === 'aster'); }
  recruitIQ() { return tune.iqRecruitBase + this.idx.education * tune.iqPerEducation + (this.count('academy') ? 4 : 0); }
  strikes() { return 1 + Math.floor(this.idx.readiness / tune.readinessPerStrike); }
  accBonus() { return 1 + this.idx.readiness / 250; }
  moraleBase() { return clamp(this.idx.opinion * tune.moraleOpinion + this.idx.welfare * tune.moraleWelfare + 22, 15, 85); }
  spyMax() { return 1 + Math.floor(this.idx.intel / tune.intelPerSpy) + this.count('intel'); }
  visibility(p) {
    if (p.owner === 'aster' || this.spied.has(p.id)) return 'exact';
    if (this.borders(p) || this.idx.intel >= 70) return 'estimate';
    return 'fog';
  }
  estimate(p) {
    const n = p.roster.length, e = Math.max(1, Math.round(n * (1 - this.idx.intel / 100) * 0.6));
    const off = Math.round((hash2(p.id, this.turn, 5) - 0.5) * e);
    return [Math.max(0, n - e + off), n + e + off];
  }
  upkeepOf(r) { return (r.type === 'tac' ? tune.upkeepTac : r.type === 'tech' ? tune.upkeepTech : r.type === 'psy' ? tune.upkeepPsy : tune.upkeepCmd) + rankOf(r.xp) * tune.upkeepRank; }
  ledgerNow() {
    const inc = [], exp = [], own = this.own();
    const taxes = own.reduce((a, p) => a + p.pop * this.tax / 100 * tune.taxPerPop * (0.5 + this.idx.economy / 100), 0);
    inc.push([`Taxes at ${this.tax}%`, taxes, ['Taxes', 'Population × tax rate × Economy.', 'Higher tax lowers Opinion every month.']]);
    const ind = this.count('factory') * 18 + this.count('farm') * 6;
    if (ind) inc.push(['Factories and farms', ind, ['Industry', 'Factory +18, Farmland +6 a month.']]);
    if (!this.atWar.selk) inc.push(['Trade with Selk', tune.tradeIncome, ['Trade', 'Ends if Selk goes to war with you.']]);
    const base = inc.reduce((a, l) => a + l[1], 0), banks = this.count('bank');
    if (banks) inc.push(['National Bank', base * 0.08 * banks, ['National Bank', '+8% of income each.']]);
    const soldiers = this.allSoldiers(), army = soldiers.reduce((a, r) => a + this.upkeepOf(r), 0);
    exp.push([`Army pay (${soldiers.length} soldiers)`, army, ['Army pay', 'Veterans, elites, agents and', 'commanders cost more.']]);
    const bu = own.reduce((a, p) => a + p.buildings.reduce((b, x) => b + (x.left <= 0 ? BUILDINGS[x.kind].upkeep : 0), 0), 0);
    if (bu) exp.push(['Building upkeep', bu, ['Upkeep', 'Every finished building costs a little.']]);
    const min = Object.values(this.ministry).reduce((a, v) => a + v, 0) * tune.ministryCost;
    if (min) exp.push(['Ministries', min, ['Ministries', `${tune.ministryCost} a month per funding level.`]]);
    const intr = this.debt * tune.bondInterest * (banks ? 0.5 : 1);
    if (intr) exp.push([`Bond interest (${Math.round(tune.bondInterest * (banks ? 50 : 100))}%)`, intr, ['Interest', 'Paid on the war bonds every month.', 'A National Bank halves it.']]);
    const ti = inc.reduce((a, l) => a + l[1], 0), te = exp.reduce((a, l) => a + l[1], 0);
    return { inc, exp, income: ti, expense: te, net: ti - te };
  }
  bump(fx) { for (const k in fx) this.idx[k] = clamp(this.idx[k] + fx[k], 0, 100); }
  note(s) { this.notice = s; this.noticeT = 4; }

  // ---- Months -------------------------------------------------------------------------------
  newTurn(first) {
    const lines = [];
    if (!first) {
      if (!this.atWar.olm && this.turn >= tune.olmJoinTurn) { this.atWar.olm = true; lines.push(`WAR: ${RIVALS.olm.leader} brings the Olm Confederacy into the war!`); }
      if (!this.atWar.selk && this.turn >= tune.selkWatchTurn) {
        const sp = this.own('selk').filter(p => this.borders(p)).reduce((a, p) => a + powerOf(p.roster), 0);
        const ap = this.own().filter(p => this.adj(p).some(q => q.owner === 'selk')).reduce((a, p) => a + powerOf(p.roster), 0);
        if (sp > ap * 1.5 && rng() < 0.5) { this.atWar.selk = true; lines.push(`WAR: ${RIVALS.selk.leader} smells weakness. Selk declares war!`); }
      }
      this.growRivals();
    }
    this.spied = new Set(); this.moved = new Set(); this.signed = null;
    this.spies = this.spyMax();
    const pool = DECREES.slice(); this.hand = [];
    for (let i = 0; i < 3; i++) this.hand.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    this.plans = this.planRivals();
    if (this.idx.intel >= tune.intelWarn) for (const pl of this.plans) lines.push(`INTEL: ${NATIONS[pl.nat].short} is massing in ${this.p[pl.from].name} to strike ${this.p[pl.to].name}`);
    else if (this.plans.length) lines.push(`Intelligence ${Math.round(this.idx.intel)} is too low to read enemy plans (needs ${tune.intelWarn})`);
    this.mapDirty = true;
    if (first) this.modal = { title: `${MONTHS[0]} 1941`, kind: 'start', lines: ['You are the President of Aster. Varn has invaded our border.', 'OFFICE (Tab): money, tax, ministries, decrees, doctrine.', 'WORLD (Tab): the god view of the continent, armies, cities, buildings.', 'Every soldier is a person: an IQ type, a personality, a doctrine.', 'Sign a decree, then take Dorsk back from Varn.'] };
    else this.modal = { title: `${this.monthName()}: monthly report`, kind: 'summary', lines: lines.concat(this.history.slice(-7)) };
    this.history = [];
    events.push({ type: 'turn', turn: this.turn });
  }
  monthName(t = this.turn) { return `${MONTHS[(t - 1) % 12]} ${1941 + Math.floor((t - 1) / 12)}`; }
  growRivals() {
    for (const nat of ['varn', 'olm', 'selk']) {
      const R = RIVALS[nat], ps = this.own(nat); if (!ps.length) continue;
      const n = Math.max(0, tune.rivalGrowth + R.growth + this.count('barracks', nat));
      const border = ps.filter(p => this.borders(p)), cap = this.capital(nat);
      for (let i = 0; i < n; i++) {
        const p = (this.atWar[nat] && border.length && rng() < 0.7) ? border[Math.floor(rng() * border.length)] : cap;
        if (p.roster.length >= tune.maxPerProvince) continue;
        const x = rng(), type = x < R.mix[0] ? 'tac' : x < R.mix[0] + R.mix[1] ? 'tech' : 'psy';
        p.roster.push(makePerson(nat, type, { iqBase: R.iq + this.turn * 0.4, doctrine: R.doctrine }));
      }
      if (this.turn % 6 === 0) { const b = border.find(p => !p.roster.some(r => r.type === 'cmd')); if (b) b.roster.push(makePerson(nat, 'cmd', { iqBase: R.iq, doctrine: R.doctrine, xp: tune.xpVeteran })); }
      if (nat === 'olm' && this.turn % 3 === 0) { // the builder builds
        const p = (border.length ? border : ps).find(q => q.buildings.length < this.slots(q) && !this.has(q, 'fort')) || ps.find(q => q.buildings.length < this.slots(q));
        if (p) p.buildings.push({ kind: this.has(p, 'fort') ? 'factory' : 'fort', left: 0 });
      }
    }
  }
  planRivals() {
    const plans = [];
    for (const nat of ['varn', 'olm', 'selk']) {
      if (!this.atWar[nat]) continue;
      if (nat === 'varn' && this.turn < tune.varnFirstAttack) continue;
      const R = RIVALS[nat], forced = nat === 'varn' && this.turn === tune.varnFirstAttack;
      let best = null, bs = 0;
      for (const p of this.own(nat)) {
        if (p.roster.length < tune.aiMinForce + 2) continue;
        for (const a of this.adj(p)) {
          if (a.owner !== 'aster') continue;
          const n = Math.floor(p.roster.length * 0.75), force = p.roster.slice().sort((x, y) => powerOf([y]) - powerOf([x])).slice(0, n);
          const ratio = powerOf(force) / Math.max(0.5, powerOf(a.roster) * tune.defenderBonus * (this.has(a, 'fort') ? 1.3 : 1));
          const sc = ratio + (a.city === 'capital' ? 0.3 : 0);
          if (sc > bs) { bs = sc; best = { nat, from: p.id, to: a.id, n, ratio }; }
        }
      }
      if (best && (forced || (best.ratio >= tune.attackRatio * R.factor && rng() < R.chance))) plans.push(best);
    }
    return plans;
  }
  endTurn() {
    if (this.modal || this.ending) return;
    const L = this.ledgerNow();
    this.money += L.net;
    if (this.money < 0) { const loan = -this.money + 20; this.debt += loan; this.history.push(`Treasury empty: emergency loans of ${Math.round(loan)}`); this.money = 20; this.bump({ economy: -3, opinion: -3 }); }
    for (const [k, , ix] of MINISTRIES) { const lv = this.ministry[k]; this.bump({ [ix]: lv ? lv * tune.ministryGain : -tune.ministryDecay }); }
    for (const p of this.own()) for (const b of p.buildings) if (b.left > 0 && --b.left === 0) this.history.push(`${BUILDINGS[b.kind].name} finished in ${p.name}`);
    this.bump({ readiness: this.count('factory'), welfare: this.count('farm') + this.count('hospital') * 2, opinion: this.count('radio'), intel: this.count('intel') * 2, education: this.count('university') * 2 });
    for (const p of this.own()) if (this.has(p, 'barracks') && p.roster.length < tune.maxPerProvince) p.roster.push(makePerson('aster', 'tac', { iqBase: this.recruitIQ(), doctrine: this.doctrine }));
    this.doctrine = clamp(this.doctrine + this.count('university') * 2 - this.count('radio') * 2, -100, 100);
    const war = Object.values(this.atWar).some(v => v);
    const dOp = -(war ? tune.warWeariness : 0) - Math.max(0, this.tax - 15) * tune.taxOpinion + (this.tax < 15 ? 1 : 0) + (this.idx.welfare - 50) / 25;
    const dEc = 0.5 + this.count('factory') * 0.4 + (this.idx.welfare - 50) / 50 - (this.debt > tune.debtLimit ? 3 : 0) - (war ? 0.5 : 0);
    this.bump({ opinion: dOp, economy: dEc, welfare: war ? -1 : 0 });
    for (const p of this.own()) p.pop = Math.round(p.pop * (1 + tune.popGrowth * (this.idx.welfare / 50) * (this.has(p, 'farm') ? 1.5 : 1)) * 10) / 10;
    if (this.debt > tune.debtLimit * 2) return this.finish('bankrupt');
    if (this.idx.opinion <= 0) return this.finish('coup');
    // the rivals strike
    this.defenses = [];
    for (const pl of this.plans) {
      const from = this.p[pl.from], to = this.p[pl.to];
      if (from.owner !== pl.nat || to.owner !== 'aster') continue;
      const force = from.roster.slice().sort((x, y) => powerOf([y]) - powerOf([x])).slice(0, Math.min(pl.n, from.roster.length - 2));
      if (force.length < tune.aiMinForce) continue;
      from.roster = from.roster.filter(r => !force.includes(r));
      if (!to.roster.length) { this.lose(to, pl.nat, force); this.history.push(`${to.name} fell without a fight to ${NATIONS[pl.nat].short}`); continue; }
      this.defenses.push({ nat: pl.nat, from, to, force });
    }
    this.turn++;
    sfx.thump();
    if (this.ending) return;
    this.nextDefense();
  }
  nextDefense() {
    const d = this.defenses.shift();
    if (!d) {
      if (this.turn > tune.turnLimit) return this.finish('time');
      return this.newTurn(false);
    }
    const warned = this.idx.intel >= tune.intelWarn;
    this.modal = { title: 'INCOMING ATTACK', kind: 'incoming', lines: [
      `${RIVALS[d.nat].leader}'s ${NATIONS[d.nat].name} attacks ${d.to.name} from ${d.from.name}.`,
      `${d.force.length} enemy soldiers against our ${d.to.roster.length}.${this.has(d.to, 'fort') ? ' Our Fortress Line holds the front.' : ''}`,
      warned ? 'Our spies warned us: the trenches are ready.' : 'No warning: Intelligence was too low.',
      'You command the defence.'], next: () => this.startDefense(d) };
  }
  startDefense(d) {
    this.pending = { kind: 'defend', src: d.from, t: d.to, nat: d.nat };
    const b = new Battle({
      title: `Defence of ${d.to.name}`, terrain: d.to.terrain, fort: this.has(d.to, 'fort'), attacker: 'R', camp: this,
      L: { nat: 'aster', roster: d.to.roster, doctrine: this.doctrine, strikes: this.strikes(), moraleBase: this.moraleBase() + (this.idx.intel >= tune.intelWarn ? 5 : -5), accBonus: this.accBonus() },
      R: { nat: d.nat, roster: d.force, doctrine: RIVALS[d.nat].doctrine, strikes: d.nat === 'varn' ? tune.enemyStrikes : Math.max(0, tune.enemyStrikes - 1), moraleBase: 55, ai: true, exact: true },
    });
    state.battle = b; state.mode = 'battle';
  }
  lose(p, nat, force) {
    p.owner = nat; p.roster = force; this.mapDirty = true;
    this.bump({ opinion: -tune.provinceLost });
    if (p.city === 'capital' && p.home === 'aster') this.finish('capital');
  }

  // ---- The president's actions --------------------------------------------------------------
  sign(i) {
    if (this.signed || this.modal) return;
    const d = this.hand[i]; if (!d) return;
    if (this.money + d.money < 0) { this.note('Not enough money for that decree'); return; }
    this.money += d.money; this.bump(d.fx); if (d.doc) this.doctrine = clamp(this.doctrine + d.doc, -100, 100);
    if (d.act) d.act(this);
    this.signed = d; this.steps.signed = true; sfx.stamp();
    this.history.push(`Decree signed: ${d.name}`);
    events.push({ type: 'decree', id: d.id });
  }
  spy(id) {
    const p = this.p[id]; if (!p || p.owner === 'aster' || this.modal) return;
    if (this.spied.has(id)) { this.note('Already spied on this month'); return; }
    if (this.spies <= 0) { this.note('No spies left this month'); return; }
    this.spies--; this.spied.add(id); this.mapDirty = true;
    if (this.turn === 1) this.steps.spied = true;
    sfx.type(); this.note(`Spies report from ${p.name}: ${p.roster.length} soldiers, average IQ ${avgIQ(p.roster)}`);
    events.push({ type: 'spy', id });
  }
  recruit(id, type) {
    const p = this.p[id]; if (!p || p.owner !== 'aster' || this.modal) return;
    let cost = type === 'tac' ? tune.costTac : type === 'tech' ? tune.costTech : type === 'psy' ? tune.costPsy : tune.costCmd;
    if (this.has(p, 'barracks')) cost = Math.round(cost * 0.75);
    if (type === 'cmd' && !this.count('academy')) { this.note('Commanders need a Military Academy'); return; }
    if (type === 'cmd' && p.roster.some(r => r.type === 'cmd')) { this.note('This province already has a commander'); return; }
    const n = type === 'tac' ? 3 : type === 'tech' ? 2 : 1;
    if (p.roster.length + n > tune.maxPerProvince) { this.note('No room for more soldiers here'); return; }
    if (this.money < cost) { this.note('Not enough money'); return; }
    this.money -= cost; this.addTroops(p, type, n); sfx.stamp();
    this.note(`${n} ${IQ_TYPES[type].name} recruited in ${p.name} (IQ ~${Math.round(this.recruitIQ() + (type === 'cmd' ? 22 : type === 'psy' ? 8 : 0))})`);
    events.push({ type: 'recruit', kind: type, id });
  }
  addTroops(p, type, n) { for (let i = 0; i < n; i++) p.roster.push(makePerson('aster', type, { iqBase: this.recruitIQ(), doctrine: this.doctrine, xp: type === 'cmd' ? tune.xpVeteran : 0 })); }
  build(id, kind) {
    const p = this.p[id], B = BUILDINGS[kind]; if (!p || p.owner !== 'aster' || this.modal) return;
    if (p.buildings.length >= this.slots(p)) { this.note('No free building slot here'); return; }
    if (p.buildings.some(b => b.kind === kind)) { this.note(`${p.name} already has a ${B.name}`); return; }
    if (this.money < B.cost) { this.note('Not enough money'); return; }
    this.money -= B.cost; p.buildings.push({ kind, left: tune.buildTurns }); sfx.thump();
    this.note(`${B.name} under construction in ${p.name}: ready in ${tune.buildTurns} months`);
    events.push({ type: 'build', kind, id });
  }
  moveTroops(from, to) {
    if (this.moved.has(from.id) || this.moved.has(to.id) || this.modal) return;
    const keep = from.roster.filter(r => r.type === 'tac').sort((a, b) => iqOf(a) - iqOf(b)).slice(0, tune.garrisonKeep);
    const go = from.roster.filter(r => !keep.includes(r)).slice(0, Math.max(0, tune.maxPerProvince - to.roster.length));
    if (!go.length) return;
    from.roster = from.roster.filter(r => !go.includes(r)); to.roster = to.roster.concat(go);
    this.moved.add(from.id); this.moved.add(to.id); sfx.thump();
    this.note(`${go.length} soldiers marched from ${from.name} to ${to.name}`);
  }
  setTax(v) { this.tax = v; }
  setMinistry(k, d) { this.ministry[k] = clamp(this.ministry[k] + d, 0, 3); }
  borrow() { this.money += tune.bondSize; this.debt += tune.bondSize; sfx.stamp(); this.note(`War bonds sold: +${tune.bondSize}. Debt ${Math.round(this.debt)}`); }
  repay() { const v = Math.min(tune.bondSize, this.debt, this.money); if (v <= 0) return; this.money -= v; this.debt -= v; }
  splitForce(src) {
    const stay = src.roster.filter(r => r.type === 'tac').sort((a, b) => iqOf(a) - iqOf(b)).slice(0, tune.garrisonKeep);
    return { go: src.roster.filter(r => !stay.includes(r)), stay };
  }
  attackSource(t) {
    let best = null, bp = 0;
    for (const q of this.adj(t)) if (q.owner === 'aster' && !this.moved.has(q.id)) { const pw = powerOf(this.splitForce(q).go); if (pw > bp) { bp = pw; best = q; } }
    return best;
  }
  forecast(src, t) {
    const go = this.splitForce(src).go, my = powerOf(go) * (0.8 + this.moraleBase() / 250) * this.accBonus() * (1 + this.strikes() * 0.06);
    const def = (this.has(t, 'fort') ? 1.3 : 1) * tune.defenderBonus, vis = this.visibility(t);
    const chance = e => clamp(1 / (1 + Math.exp(-3 * (my / Math.max(0.3, e) - 1))), 0.03, 0.97);
    if (vis === 'exact') { const c = chance(powerOf(t.roster) * def); return { lo: c, hi: c }; }
    const [lo, hi] = vis === 'estimate' ? this.estimate(t) : [0, 20];
    const per = t.roster.length ? powerOf(t.roster) / t.roster.length : 1;
    return { lo: chance(hi * per * def), hi: chance(Math.max(0.5, lo * per) * def) };
  }
  attack(id) {
    const t = this.p[id]; if (!t || t.owner === 'aster' || this.modal) return;
    const src = this.attackSource(t);
    if (!src) { this.note('No province of ours next to it can attack this month'); return; }
    const { go, stay } = this.splitForce(src);
    if (!go.length) { this.note(`${src.name} has nobody to send`); return; }
    if (!this.atWar[t.owner]) { this.atWar[t.owner] = true; this.bump({ opinion: -5 }); this.history.push(`We declared war on ${NATIONS[t.owner].name}`); }
    src.roster = stay; this.moved.add(src.id);
    this.pending = { kind: 'attack', src, t, nat: t.owner };
    if (this.turn === 1) this.steps.attacked = true;
    const b = new Battle({
      title: `Operation ${t.name}: from ${src.name}`, terrain: t.terrain, fort: this.has(t, 'fort'), attacker: 'L', camp: this,
      L: { nat: 'aster', roster: go, doctrine: this.doctrine, strikes: this.strikes(), moraleBase: this.moraleBase(), accBonus: this.accBonus() },
      R: { nat: t.owner, roster: t.roster, doctrine: RIVALS[t.owner].doctrine, strikes: t.owner === 'varn' ? tune.enemyStrikes : Math.max(0, tune.enemyStrikes - 1), moraleBase: 55, ai: true, exact: this.visibility(t) === 'exact' },
    });
    state.battle = b; state.mode = 'battle'; sfx.stamp();
    events.push({ type: 'attack', from: src.id, to: t.id });
  }
  mourn(dead) { // concept 3: losing veterans hurts the nation far more than losing recruits
    let cost = 0;
    for (const r of dead) cost += r.type === 'cmd' || rankOf(r.xp) === 2 ? tune.deathElite : rankOf(r.xp) === 1 ? tune.deathVeteran : tune.deathRecruit;
    this.bump({ opinion: -cost, welfare: -cost * 0.6 });
    return cost;
  }
  battleFinished(b) {
    const r = b.result, pend = this.pending; this.pending = null;
    if (!r || !pend) return;
    const won = r.winner === 'L', t = pend.t, src = pend.src;
    let saved = [];
    if (this.count('hospital') && r.L.dead.length) saved = r.L.dead.slice(0, Math.floor(r.L.dead.length * tune.hospitalSave));
    const fallen = r.L.dead.filter(d => !saved.includes(d));
    const grief = this.mourn(fallen);
    const home = r.L.survivors.concat(saved);
    const vets = fallen.filter(d => rankOf(d.xp) > 0 || d.type === 'cmd').length;
    const msg = [];
    if (pend.kind === 'attack') {
      if (won) {
        t.owner = 'aster'; t.roster = home; this.pins.add(t.id);
        const lostB = t.buildings.length ? t.buildings.splice(Math.floor(rng() * t.buildings.length), 1)[0] : null;
        this.bump({ opinion: tune.opinionWin });
        msg.push(`${t.name} captured!${lostB ? ` Its ${BUILDINGS[lostB.kind].name} was destroyed in the fighting.` : ''}`);
        if (t.city === 'capital') msg.push(`${NATIONS[t.home].name}'s capital is ours!`);
      } else {
        src.roster = src.roster.concat(home); t.roster = r.R.survivors;
        this.bump({ opinion: -tune.opinionLoss }); msg.push(`The attack on ${t.name} failed.`);
      }
    } else if (won) { t.roster = home; src.roster = src.roster.concat(r.R.survivors); this.bump({ opinion: 3 }); msg.push(`${t.name} held!`); }
    else {
      const back = this.adj(t).find(q => q.owner === 'aster');
      if (back) back.roster = back.roster.concat(home).slice(0, tune.maxPerProvince + 10);
      this.lose(t, pend.nat, r.R.survivors); this.bump({ opinion: -tune.opinionLoss });
      msg.push(`${t.name} has fallen to ${NATIONS[pend.nat].short}.${back && home.length ? ` ${home.length} survivors fell back to ${back.name}.` : ''}`);
    }
    if (saved.length) msg.push(`Hospitals saved ${saved.length} wounded.`);
    if (fallen.length) msg.push(`${fallen.length} of ours fell (${vets} veterans): Opinion −${Math.round(grief)}, Welfare −${Math.round(grief * 0.6)}.`);
    this.history.push(...msg); this.note(msg[0]);
    this.mapDirty = true;
    this.checkWin();
    if (this.ending) return;
    if (pend.kind === 'defend') this.nextDefense();
  }
  checkWin() {
    if (this.idx.opinion <= 0) return this.finish('coup');
    const cap = this.p.find(p => p.city === 'capital' && p.home === 'aster');
    if (cap.owner !== 'aster') return this.finish('capital');
    const vc = this.p.find(p => p.city === 'capital' && p.home === 'varn'), oc = this.p.find(p => p.city === 'capital' && p.home === 'olm');
    if (vc.owner === 'aster' && oc.owner === 'aster') return this.finish('victory');
  }
  score() {
    const vets = this.allSoldiers().filter(r => rankOf(r.xp) > 0).length;
    return Math.max(0, Math.round(this.own().length * 10 + this.idx.opinion + this.idx.welfare / 2 + this.money / 10 - this.debt / 20 + vets * 2));
  }
  finish(kind) {
    if (this.ending) return;
    const s = `Month ${Math.min(this.turn, tune.turnLimit)} · ${this.own().length} provinces · Opinion ${Math.round(this.idx.opinion)} · debt ${Math.round(this.debt)}`;
    const E = {
      coup: { win: false, title: "COUP D'ÉTAT", lines: ['Public Opinion fell to nothing.', 'The generals have taken the palace.', s] },
      capital: { win: false, title: 'THE CAPITAL HAS FALLEN', lines: ['Asterholm is in enemy hands.', 'The Republic surrenders.', s] },
      bankrupt: { win: false, title: 'THE STATE IS BANKRUPT', lines: ['The war bonds cannot be paid.', 'The government collapses.', s] },
      victory: { win: true, title: 'VICTORY', lines: ['Varnheim and Olmara fly the flag of Aster.', 'The war is won.', s] },
      time: { win: true, title: 'THE WAR ENDS', lines: [`${tune.turnLimit} months of war end in an armistice.`, 'History will judge your score.', s] },
    };
    this.ending = E[kind]; events.push({ type: 'campaignEnd', kind });
  }

  // ---- Input --------------------------------------------------------------------------------
  closeModal() { const m = this.modal; this.modal = null; if (m && m.next) m.next(); }
  update(dt) {
    this.noticeT -= dt;
    if (this.modal) {
      if (pressed('Enter') || pressed('Space')) { this.closeModal(); sfx.click(); } else UI.click();
      return;
    }
    if (UI.click()) return;
    if (pressed('Tab')) { this.toggleView(); sfx.click(); return; }
    if (pressed('KeyE')) { this.endTurn(); return; }
    if (this.view === 'office') {
      if (pressed('Digit1')) this.sign(0); if (pressed('Digit2')) this.sign(1); if (pressed('Digit3')) this.sign(2);
      return;
    }
    const p = this.p[this.sel];
    if (pressed('KeyS') && p) this.spy(p.id);
    if (pressed('Enter') && p && p.owner !== 'aster') this.attack(p.id);
    if (p && p.owner === 'aster') { if (pressed('Digit1')) this.recruit(p.id, 'tac'); if (pressed('Digit2')) this.recruit(p.id, 'tech'); if (pressed('Digit3')) this.recruit(p.id, 'psy'); if (pressed('Digit4')) this.recruit(p.id, 'cmd'); }
    // the god camera
    const c = this.cam, sp = 700 * dt / c.z;
    if (down.has('ArrowLeft') || down.has('KeyA')) c.x -= sp; if (down.has('ArrowRight') || down.has('KeyD')) c.x += sp;
    if (down.has('ArrowUp') || down.has('KeyW')) c.y -= sp; if (down.has('ArrowDown')) c.y += sp;
    if (mouse.dragging && mouse.sx < PANEL_X) { c.x -= mouse.dragDX / c.z; c.y -= mouse.dragDY / c.z; }
    if (mouse.wheel && mouse.x < PANEL_X) c.z = clamp(c.z * (mouse.wheel > 0 ? 0.9 : 1.1), 0.36, 1.6);
    if (pressed('Equal') || pressed('NumpadAdd')) c.z = clamp(c.z * 1.2, 0.36, 1.6);
    if (pressed('Minus') || pressed('NumpadSubtract')) c.z = clamp(c.z / 1.2, 0.36, 1.6);
    c.x = clamp(c.x, 100, WORLD_W - 100); c.y = clamp(c.y, 100, WORLD_H - 100);
    if (mouse.clicked && mouse.x < PANEL_X && mouse.y > 46) {
      const k = this.world.at((mouse.x - MAPX) / c.z + c.x, (mouse.y - MAPY) / c.z + c.y);
      if (k >= 0) { this.sel = k; sfx.click(); }
    }
  }
  toggleView() { this.view = this.view === 'office' ? 'world' : 'office'; if (this.view === 'world') this.steps.map = true; }

  // ---- Drawing: shared ----------------------------------------------------------------------
  draw() {
    if (this.mapDirty) { this.world.render(p => this.visibility(p)); this.mapDirty = false; }
    if (this.view === 'office') this.drawOffice(); else this.drawWorld();
    this.drawTop();
    this.drawHint();
    if (this.noticeT > 0 && this.notice) this.drawNotice();
    if (this.modal) this.drawModal();
  }
  drawTop() {
    ctx.fillStyle = '#2a1d13'; ctx.fillRect(0, 0, W, 46);
    let x = 10;
    const chip = (s, w, tip, hot) => { drawPaper(x, 7, w, 30, x, hot ? '#f1c9a5' : PAL.paper); text(s, x + w / 2, 23, 15, PAL.ink, 'center', FONT, 'bold'); if (tip) UI.tip(x, 7, w, 30, tip); x += w + 8; };
    chip(`${this.monthName()} · ${this.turn}/${tune.turnLimit}`, 230, ['Month', `The war ends after ${tune.turnLimit} months.`]);
    const L = this.ledgerNow();
    chip(`Treasury ${Math.round(this.money)} (${L.net >= 0 ? '+' : ''}${Math.round(L.net)})`, 250, ['Treasury', `Income ${Math.round(L.income)}, spending ${Math.round(L.expense)} a month.`, 'The Office (Tab) has the ledger.'], L.net < 0);
    chip(`Debt ${Math.round(this.debt)}`, 112, ['War bonds', `Interest ${Math.round(tune.bondInterest * 100)}% a month.`, `Above ${tune.debtLimit} the Economy shrinks;`, `above ${tune.debtLimit * 2} the state is bankrupt.`], this.debt > tune.debtLimit);
    chip(`Opinion ${Math.round(this.idx.opinion)}`, 130, IDX[1][3], this.idx.opinion < 25);
    chip(`Spies ${this.spies}/${this.spyMax()}`, 116, ['Spies', 'Each reveals one province this month:', 'its exact army, IQ and commander.']);
    chip(`Shells ${this.strikes()}/battle`, 156, ['Artillery', 'Presidential strikes per battle.', `One more for every ${tune.readinessPerStrike} Readiness.`]);
    UI.button(W - 216, 7, 206, 30, this.view === 'office' ? 'TAB: WORLD MAP' : 'TAB: OFFICE', () => this.toggleView(), false, true, ['Switch view', 'Office: money, laws, doctrine', 'World: the god view of the war'], 14);
  }
  drawHint() { // the first month teaches by doing
    if (this.turn > 1 || this.modal) return;
    const s = this.steps;
    const msg = !s.signed ? (this.view === 'office' ? '① Sign one decree below (press 1, 2 or 3)' : '① Press Tab: sign a decree in the Office first')
      : !s.map || this.view !== 'world' ? '② Press Tab: the world map, your god view'
        : !s.spied ? '③ Dorsk is selected: send a spy (S) to read its soldiers'
          : !s.attacked ? '④ Read the forecast on the right, then ATTACK (Enter)' : null;
    if (!msg) return;
    ctx.font = `bold 15px ${FONT}`; const w = ctx.measureText(msg).width + 30, x = (this.view === 'world' ? MAPX : W / 2) - w / 2, y = this.view === 'world' ? 58 : 442;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 4, y + 5, w, 32);
    ctx.fillStyle = '#efe08f'; ctx.fillRect(x, y, w, 32); ctx.strokeStyle = 'rgba(80,60,20,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 31);
    text(msg, x + w / 2, y + 17, 15, PAL.ink, 'center', FONT, 'bold');
  }
  drawNotice() {
    ctx.font = `bold 16px ${FONT}`; const w = Math.min(900, ctx.measureText(this.notice).width + 40);
    const x = (this.view === 'world' ? MAPX : W / 2) - w / 2, y = 100;
    ctx.globalAlpha = clamp(this.noticeT * 2, 0, 1);
    drawPaper(x, y, w, 34, 71, '#f1e4bf'); text(this.notice, x + w / 2, y + 18, 16, PAL.ink, 'center', FONT, 'bold');
    ctx.globalAlpha = 1;
  }
  drawModal() {
    const m = this.modal;
    ctx.fillStyle = 'rgba(20,14,10,0.6)'; ctx.fillRect(0, 0, W, H);
    ctx.font = `15px ${FONT}`;
    const lines = m.lines.length ? m.lines : ['A quiet month.'];
    const w = clamp(Math.max(...lines.map(l => ctx.measureText(l).width)) + 100, 600, 1200), h = 150 + lines.length * 28;
    const x = W / 2 - w / 2, y = H / 2 - h / 2;
    drawPaper(x, y, w, h, 81);
    text(m.title, W / 2, y + 38, 26, m.kind === 'incoming' ? PAL.red : PAL.ink, 'center', SERIF, 'bold');
    stamp(m.kind === 'incoming' ? 'URGENT' : 'CLASSIFIED', x + w - 90, y + 34, -0.18, PAL.red, 14);
    lines.forEach((l, i) => {
      const yy = y + 82 + i * 28, warn = /^(WAR|INTEL)/.test(l) || /fallen|failed|fell/.test(l);
      ctx.fillStyle = warn ? PAL.red : PAL.ink; ctx.fillRect(x + 34, yy - 3, 6, 6);
      text(l, x + 50, yy, 15, warn ? PAL.red : PAL.ink, 'left');
    });
    UI.button(W / 2 - 130, y + h - 54, 260, 38, m.kind === 'incoming' ? 'ENTER: TO THE FRONT' : 'ENTER: CONTINUE', () => this.closeModal(), true);
  }

  // ---- Drawing: the office ------------------------------------------------------------------
  drawOffice() {
    drawWood();
    // indices and doctrine
    drawPaper(16, 56, 322, 500, 21);
    text('THE NATION', 177, 80, 20, PAL.ink, 'center', SERIF, 'bold');
    IDX.forEach(([k, name, col, tip], i) => {
      const y = 108 + i * 50, v = this.idx[k];
      text(name, 32, y, 15, PAL.ink, 'left', FONT, 'bold'); text(String(Math.round(v)), 320, y, 15, PAL.ink, 'right', FONT, 'bold');
      bar(32, y + 12, 288, 14, v / 100, col); UI.tip(24, y - 10, 304, 44, tip);
    });
    const dy = 420;
    text('DOCTRINE', 177, dy, 15, PAL.ink, 'center', FONT, 'bold');
    const dx0 = 40, dw = 274, f = (this.doctrine + 100) / 200;
    const g = ctx.createLinearGradient(dx0, 0, dx0 + dw, 0); g.addColorStop(0, '#8a4a3a'); g.addColorStop(0.5, '#cbb98f'); g.addColorStop(1, '#3f7a7a');
    ctx.fillStyle = g; ctx.fillRect(dx0, dy + 14, dw, 14); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.strokeRect(dx0 + 0.5, dy + 14.5, dw - 1, 13);
    ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.moveTo(dx0 + dw * f, dy + 32); ctx.lineTo(dx0 + dw * f - 6, dy + 42); ctx.lineTo(dx0 + dw * f + 6, dy + 42); ctx.closePath(); ctx.fill();
    text('Obedient', dx0, dy + 52, 13, '#7a3a2a', 'left', FONT, 'bold'); text('Creative', dx0 + dw, dy + 52, 13, '#2f6a6a', 'right', FONT, 'bold');
    text(`${doctrineWord(this.doctrine / 100)} (${Math.round(this.doctrine)})`, 177, dy + 74, 14, PAL.inkSoft);
    UI.tip(24, dy - 12, 304, 100, ['Doctrine: obedience vs initiative', 'Obedient (propaganda, martial law):', ' never break under orders, but rigid.', 'Creative (free press, universities):', ' may refuse a deadly order and', ' take a smarter route instead.', "New recruits take today's doctrine."]);
    // the treasury
    drawPaper(352, 56, 520, 380, 22);
    text('TREASURY', 612, 80, 20, PAL.ink, 'center', SERIF, 'bold');
    const L = this.ledgerNow();
    let y = 108;
    text('INCOME', 372, y, 14, PAL.green, 'left', FONT, 'bold'); text('SPENDING', 622, y, 14, PAL.red, 'left', FONT, 'bold');
    L.inc.forEach((l, i) => { const yy = y + 22 + i * 20; text(l[0], 372, yy, 13, PAL.ink, 'left'); text(`+${Math.round(l[1])}`, 602, yy, 13, PAL.green, 'right', FONT, 'bold'); UI.tip(366, yy - 9, 244, 18, l[2]); });
    L.exp.forEach((l, i) => { const yy = y + 22 + i * 20; text(l[0], 622, yy, 13, PAL.ink, 'left'); text(`−${Math.round(l[1])}`, 856, yy, 13, PAL.red, 'right', FONT, 'bold'); UI.tip(616, yy - 9, 244, 18, l[2]); });
    y = 222; ctx.fillStyle = PAL.ink; ctx.fillRect(372, y - 10, 484, 1);
    text(`Each month: ${L.net >= 0 ? '+' : ''}${Math.round(L.net)}`, 372, y + 4, 16, L.net >= 0 ? PAL.green : PAL.red, 'left', FONT, 'bold');
    text(`Treasury ${Math.round(this.money)} · Debt ${Math.round(this.debt)}`, 856, y + 4, 14, PAL.ink, 'right', FONT, 'bold');
    // tax and bonds
    y = 252; text('Tax', 372, y + 14, 14, PAL.ink, 'left', FONT, 'bold');
    TAXES.forEach((v, i) => UI.button(414 + i * 66, y, 60, 28, `${v}%`, () => this.setTax(v), this.tax === v, true, ['Tax rate', 'More money, less Opinion.', `Above 15%: −${tune.taxOpinion} Opinion a month per point.`], 14));
    UI.button(700, y, 76, 28, 'BORROW', () => this.borrow(), false, true, ['Sell war bonds', `+${tune.bondSize} now, debt +${tune.bondSize},`, `${Math.round(tune.bondInterest * 100)}% interest a month.`], 13);
    UI.button(782, y, 74, 28, 'REPAY', () => this.repay(), false, this.debt > 0 && this.money > 0, ['Repay war bonds', `Up to ${tune.bondSize} at a time.`], 13);
    // ministries
    y = 304; text(`MINISTRIES (funding 0-3, ${tune.ministryCost} a month per level)`, 372, y, 13, PAL.ink, 'left', FONT, 'bold');
    MINISTRIES.forEach(([k, name, ix], i) => {
      const yy = y + 26 + i * 28, lv = this.ministry[k];
      text(name, 372, yy, 14, PAL.ink, 'left');
      for (let j = 0; j < 3; j++) { ctx.fillStyle = j < lv ? IDX.find(d => d[0] === ix)[2] : 'rgba(60,45,30,0.2)'; ctx.fillRect(562 + j * 28, yy - 7, 22, 14); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.strokeRect(562.5 + j * 28, yy - 6.5, 21, 13); }
      UI.button(652, yy - 11, 26, 22, '−', () => this.setMinistry(k, -1), false, lv > 0, null, 15);
      UI.button(682, yy - 11, 26, 22, '+', () => this.setMinistry(k, 1), false, lv < 3, null, 15);
      text(`${IDX_NAME[ix]} ${lv ? '+' + lv * tune.ministryGain : '−' + tune.ministryDecay}/mo`, 856, yy, 12, PAL.inkSoft, 'right');
      UI.tip(366, yy - 12, 310, 24, [name, `Raises ${IDX_NAME[ix]} by ${tune.ministryGain} per level a month.`, `Unfunded: ${IDX_NAME[ix]} falls ${tune.ministryDecay} a month.`]);
    });
    // rivals
    drawPaper(886, 56, 378, 380, 23);
    text('RIVAL LEADERS', 1075, 80, 20, PAL.ink, 'center', SERIF, 'bold');
    ['varn', 'olm', 'selk'].forEach((nat, i) => {
      const R = RIVALS[nat], yy = 108 + i * 108, n = this.own(nat).length;
      this.drawPortrait(928, yy + 42, nat);
      text(R.leader, 970, yy + 6, 15, PAL.ink, 'left', FONT, 'bold');
      text(`${NATIONS[nat].short}: ${R.title}`, 970, yy + 25, 13, NATIONS[nat].dark, 'left', FONT, 'bold');
      R.line.forEach((l, j) => text(l, 970, yy + 44 + j * 17, 12, PAL.inkSoft, 'left'));
      text(`${n} provinces · ${this.atWar[nat] ? 'AT WAR' : nat === 'olm' ? `neutral until month ${tune.olmJoinTurn}` : 'neutral, trading'}`, 970, yy + 82, 12, this.atWar[nat] ? PAL.red : PAL.green, 'left', FONT, 'bold');
      UI.tip(890, yy - 8, 370, 100, [`${R.leader} of the ${NATIONS[nat].name}`, `Doctrine ${doctrineWord(R.doctrine / 100)}, recruits IQ ~${R.iq}`, `Army ${this.allSoldiers(nat).length} soldiers (as far as we know)`]);
    });
    // notable soldiers
    drawPaper(16, 568, 322, 144, 24);
    text('NOTABLE SOLDIERS', 177, 588, 15, PAL.ink, 'center', FONT, 'bold');
    const best = this.allSoldiers().slice().sort((a, b) => b.xp * 10 + iqOf(b) - (a.xp * 10 + iqOf(a))).slice(0, 5);
    best.forEach((r, i) => {
      const yy = 610 + i * 20;
      text(`${recLabel(r)} ${IQ_TYPES[r.type].short} IQ ${iqOf(r)} ${TRAITS[r.trait].name}`, 30, yy, 13, rankOf(r.xp) ? '#6b4f12' : PAL.inkSoft, 'left');
      UI.tip(24, yy - 9, 306, 18, [recFull(r), `${IQ_TYPES[r.type].name}, ${RANK_NAMES[rankOf(r.xp)]}, ${r.battles} battles, ${r.kills} kills`, `${TRAITS[r.trait].name}: ${TRAITS[r.trait].line}`, `Doctrine: ${doctrineWord(r.ini)}`]);
    });
    // decrees
    this.drawCards(352, 478);
  }
  drawPortrait(x, y, nat) { // a leader's head and shoulders, drawn
    const n = NATIONS[nat];
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = n.dark; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-26, 30); ctx.quadraticCurveTo(-24, 6, 0, 4); ctx.quadraticCurveTo(24, 6, 26, 30); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PAL.gold; ctx.fillRect(-18, 14, 6, 3); ctx.fillRect(12, 14, 6, 3);
    ctx.fillStyle = PAL.skin; ctx.beginPath(); ctx.ellipse(0, -10, 13, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(-5, -12, 1.6, 0, 6.3); ctx.arc(5, -12, 1.6, 0, 6.3); ctx.fill();
    if (nat === 'varn') { ctx.fillStyle = '#3a2a20'; ctx.beginPath(); ctx.ellipse(0, -3, 9, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = n.helmet; ctx.beginPath(); ctx.ellipse(0, -22, 15, 9, 0, Math.PI, 0); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, -40); ctx.stroke(); }
    else if (nat === 'olm') { ctx.beginPath(); ctx.arc(-5, -12, 4, 0, 6.3); ctx.stroke(); ctx.beginPath(); ctx.arc(5, -12, 4, 0, 6.3); ctx.stroke(); ctx.fillStyle = '#c8c0b0'; ctx.beginPath(); ctx.ellipse(0, -25, 12, 5, 0, Math.PI, 0); ctx.fill(); }
    else { ctx.fillStyle = '#2a2420'; ctx.beginPath(); ctx.ellipse(0, -24, 16, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(-10, -36, 20, 12); ctx.fillStyle = n.main; ctx.fillRect(-10, -28, 20, 3); ctx.beginPath(); ctx.arc(0, -4, 5, 0.2, Math.PI - 0.2); ctx.stroke(); }
    ctx.restore();
  }
  drawCards(x0, y) {
    if (!(this.turn === 1 && !this.steps.attacked)) text(this.signed ? "This month's decree is signed. E: end the month" : 'SIGN ONE DECREE THIS MONTH (1 / 2 / 3)', x0 + 456, y - 18, 15, '#f0e2c0', 'center', FONT, 'bold');
    const cw = 296, chh = 226;
    this.hand.forEach((d, i) => {
      const x = x0 + i * (cw + 10), afford = this.money + d.money >= 0, isSigned = this.signed === d, dim = this.signed && !isSigned;
      const yy = y + (UI.hover(x, y, cw, chh) && !this.signed ? -4 : 0);
      ctx.globalAlpha = dim ? 0.55 : 1;
      drawPaper(x, yy, cw, chh, 60 + i, isSigned ? '#efe6c8' : PAL.paper);
      text(`${i + 1}`, x + 16, yy + 20, 15, PAL.inkSoft, 'left', FONT, 'bold');
      text(d.name.toUpperCase(), x + cw / 2, yy + 20, 15, PAL.ink, 'center', SERIF, 'bold');
      ctx.fillStyle = PAL.ink; ctx.fillRect(x + 12, yy + 36, cw - 24, 1);
      let ly = yy + 56;
      for (const k in d.fx) { text(`${IDX_NAME[k]} ${d.fx[k] > 0 ? '+' : ''}${d.fx[k]}`, x + 16, ly, 14, d.fx[k] > 0 ? PAL.green : PAL.red, 'left', FONT, 'bold'); ly += 20; }
      if (d.money) { text(`Money ${d.money > 0 ? '+' : ''}${d.money}`, x + 16, ly, 14, d.money > 0 ? PAL.green : PAL.red, 'left', FONT, 'bold'); ly += 20; }
      if (d.doc) { text(`Doctrine: ${d.doc < 0 ? 'Obedient' : 'Creative'} +${Math.abs(d.doc)}`, x + 16, ly, 14, d.doc < 0 ? '#7a3a2a' : '#2f6a6a', 'left', FONT, 'bold'); ly += 20; }
      text(d.note, x + 16, ly + 4, 13, PAL.inkSoft, 'left');
      stamp('SECRET', x + cw - 52, yy + 72, -0.25, 'rgba(160,40,30,0.5)', 12);
      if (isSigned) stamp('SIGNED', x + cw / 2, yy + chh - 34, -0.12, PAL.red, 20);
      else if (!afford) text('Not enough money', x + cw / 2, yy + chh - 20, 13, PAL.red);
      ctx.globalAlpha = 1;
      UI.region(x, yy, cw, chh, !this.signed && afford ? () => this.sign(i) : null, null);
    });
  }

  // ---- Drawing: the world (god view) --------------------------------------------------------
  X(x) { return (x - this.cam.x) * this.cam.z + MAPX; }
  Y(y) { return (y - this.cam.y) * this.cam.z + MAPY; }
  drawWorld() {
    clear('#6f8280');
    const z = this.cam.z, t = clock.now();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.world.canvas, this.X(0), this.Y(0), WORLD_W * z, WORLD_H * z);
    const sel = this.p[this.sel];
    if (sel) { const m = this.world.mask(sel.id); ctx.globalAlpha = 0.6 + Math.sin(t * 4) * 0.25; ctx.drawImage(m.c, this.X(m.x), this.Y(m.y), m.w * z, m.h * z); ctx.globalAlpha = 1; }
    // threats our intelligence can see, and the attack the president could order
    for (const pl of this.plans) if (this.idx.intel >= tune.intelWarn || this.spied.has(pl.from)) this.arrow(this.p[pl.from], this.p[pl.to], PAL.red, 'THREAT');
    if (sel && sel.owner !== 'aster') { const src = this.attackSource(sel); if (src) this.arrow(src, sel, NATIONS.aster.dark, null); }
    const s = clamp(z * 1.2, 0.55, 1.5), detail = z >= 0.55;
    const order = this.p.slice().sort((a, b) => a.cy - b.cy);
    for (const p of order) {
      const X = this.X(p.cx), Y = this.Y(p.cy);
      if (X < -120 || X > PANEL_X + 80 || Y < -40 || Y > H + 80) continue;
      const tint = NATIONS[p.owner].main, vis = this.visibility(p);
      if (p.city) drawBuilding(p.city, X - 30 * s, Y + 8 * s, s * 1.1, t, tint);
      if (detail) p.buildings.forEach((b, i) => {
        const bx = X + (i - (p.buildings.length - 1) / 2) * 34 * s, by = Y + 50 * s;
        if (b.left > 0) ctx.globalAlpha = 0.45;
        drawBuilding(b.kind, bx, by, s * 0.85, t, tint);
        ctx.globalAlpha = 1;
        if (b.left > 0) text(`${b.left}mo`, bx, by + 8 * s, 11, PAL.ink, 'center', FONT, 'bold');
      });
      // the army: a soldier of that nation and a number
      const n = p.roster.length;
      if (n || vis !== 'exact') {
        const ax = X + 22 * s, ay = Y + 14 * s, type = vis === 'exact' && p.roster.some(r => r.type === 'cmd') ? 'cmd' : 'tac';
        withView(ax, ay, s * 0.9, () => drawPerson(0, 0, p.owner === 'aster' ? 0.4 : Math.PI - 0.4, { nat: p.owner, type, rank: 0, mark: false }, { stance: 'stand', hold: type === 'cmd' ? 'binoc' : 'carry' }));
        const label = vis === 'exact' ? String(n) : vis === 'estimate' ? this.estimate(p).join('-') : '?';
        const fs = Math.round(14 * Math.max(0.85, s));
        ctx.font = `bold ${fs}px ${FONT}`; const w = ctx.measureText(label).width + 10, lx = ax + 12 * s, ly = ay - 34 * s;
        ctx.fillStyle = vis === 'fog' ? '#d8cfb6' : '#f6edd2'; ctx.fillRect(lx, ly, w, 20); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.3; ctx.strokeRect(lx + 0.5, ly + 0.5, w - 1, 19);
        text(label, lx + w / 2, ly + 10, fs, PAL.ink, 'center', FONT, 'bold');
        if (this.moved.has(p.id) && p.owner === 'aster') text('moved', lx + w / 2, ly + 30, 11, PAL.ink, 'center', FONT, 'bold');
      }
      // the name tag
      const fs = Math.round(13 * Math.max(0.85, s));
      ctx.font = `bold ${fs}px ${FONT}`; const nw = ctx.measureText(p.name).width + 12, ny = Y - 44 * s;
      ctx.fillStyle = p === sel ? '#f4e2a0' : 'rgba(240,230,205,0.9)'; ctx.fillRect(X - nw / 2, ny, nw, 18);
      ctx.strokeStyle = p.owner === 'aster' ? NATIONS.aster.dark : 'rgba(42,35,29,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(X - nw / 2 + 0.5, ny + 0.5, nw - 1, 17);
      text(p.name, X, ny + 9, fs, PAL.ink, 'center', FONT, 'bold');
      if (p.city === 'capital') starShape(X - nw / 2 - 9, ny + 9, 7, PAL.gold);
      if (this.pins.has(p.id)) pin(X + nw / 2 + 6, ny + 4, PAL.red);
      UI.tip(X - nw / 2, ny, nw, 18, this.provTip(p));
    }
    this.drawLegend();
    this.drawPanel(sel);
  }
  provTip(p) {
    const vis = this.visibility(p), own = p.owner === 'aster';
    const l = [`${p.name} (${NATIONS[p.owner].short})`, `${TERRAIN_NAMES[p.terrain]} · ${p.city || 'countryside'} · ${Math.round(p.pop)}k people`];
    if (vis === 'exact') { const c = countTypes(p.roster); l.push(`${p.roster.length} soldiers: TAC ${c.tac} TEC ${c.tech} PSY ${c.psy} CMD ${c.cmd}`, `Average IQ ${avgIQ(p.roster)}`); }
    else if (vis === 'estimate') { const [lo, hi] = this.estimate(p); l.push(`Estimate: ${lo}-${hi} soldiers (Intelligence ${Math.round(this.idx.intel)})`); }
    else l.push('No information: send a spy');
    if (p.buildings.length) l.push(p.buildings.map(b => BUILDINGS[b.kind].name + (b.left > 0 ? ' (building)' : '')).join(', '));
    if (!own) l.push(this.atWar[p.owner] ? 'At war' : 'Not at war: attacking declares war');
    return l;
  }
  arrow(a, b, color, label) {
    const x1 = this.X(a.cx), y1 = this.Y(a.cy), x2 = this.X(b.cx), y2 = this.Y(b.cy), mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - 40;
    ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.setLineDash(label ? [] : [10, 6]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke(); ctx.setLineDash([]);
    const ang = Math.atan2(y2 - my, x2 - mx);
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - Math.cos(ang - 0.4) * 18, y2 - Math.sin(ang - 0.4) * 18); ctx.lineTo(x2 - Math.cos(ang + 0.4) * 18, y2 - Math.sin(ang + 0.4) * 18); ctx.closePath(); ctx.fill();
    if (label) text(label, mx, my + 14, 13, color, 'center', FONT, 'bold');
  }
  drawLegend() {
    drawPaper(10, H - 104, 300, 94, 41);
    ['aster', 'varn', 'olm', 'selk'].forEach((nat, i) => {
      const x = 22 + (i % 2) * 146, y = H - 86 + Math.floor(i / 2) * 22;
      ctx.fillStyle = NATIONS[nat].map; ctx.fillRect(x, y - 7, 14, 14); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y - 6.5, 13, 13);
      text(`${NATIONS[nat].short}${nat === 'aster' ? ' (you)' : this.atWar[nat] ? ' WAR' : ''}`, x + 20, y, 13, nat !== 'aster' && this.atWar[nat] ? PAL.red : PAL.ink, 'left', FONT, 'bold');
    });
    text('drag / arrows pan · wheel zoom', 160, H - 38, 12, PAL.inkSoft);
    UI.button(320, H - 50, 170, 40, 'E: END MONTH', () => this.endTurn(), false, true, ['End the month', 'Income, upkeep, construction,', 'then the rivals move.'], 14);
  }
  drawPanel(p) {
    const x = PANEL_X, y = 54, w = W - PANEL_X - 8, h = H - y - 8;
    drawPaper(x, y, w, h, 33);
    if (!p) { text('Click a province', x + w / 2, y + 40, 16, PAL.inkSoft); return; }
    const own = p.owner === 'aster', vis = this.visibility(p), n = NATIONS[p.owner];
    text(p.name.toUpperCase(), x + 16, y + 24, 20, PAL.ink, 'left', SERIF, 'bold');
    if (p.city === 'capital') stamp('CAPITAL', x + w - 60, y + 24, -0.15, PAL.red, 12);
    text(`${n.name}${own ? ' (ours)' : this.atWar[p.owner] ? ' · AT WAR' : ' · neutral'}`, x + 16, y + 48, 13, own ? n.dark : this.atWar[p.owner] ? PAL.red : PAL.green, 'left', FONT, 'bold');
    text(`${TERRAIN_NAMES[p.terrain]} · ${p.city || 'countryside'} · ${Math.round(p.pop)}k people`, x + 16, y + 68, 13, PAL.inkSoft, 'left');
    let yy = y + 96;
    const line = (s, c = PAL.ink, b = '', size = 13) => { text(s, x + 16, yy, size, c, 'left', FONT, b); yy += 19; };
    // the army
    if (vis === 'exact') {
      const c = countTypes(p.roster), cmd = p.roster.find(r => r.type === 'cmd');
      line(`${p.roster.length} SOLDIERS · avg IQ ${avgIQ(p.roster)}`, PAL.ink, 'bold', 14);
      line(`TAC ${c.tac} · TEC ${c.tech} · PSY ${c.psy} · CMD ${c.cmd}`, PAL.inkSoft);
      line(`Rec ${c.r[0]} · Vet ${c.r[1]} · Elite ${c.r[2]} · autonomous ${p.roster.filter(r => r.type !== 'cmd' && isAutonomous(r)).length}`, PAL.inkSoft);
      line(cmd ? `${recLabel(cmd)}, IQ ${iqOf(cmd)} (${TRAITS[cmd.trait].name})` : 'No commander: dependents fight clumsily', cmd ? '#6b4f12' : PAL.red, 'bold');
      UI.tip(x, y + 86, w, 80, ['The army', 'TAC Tactical: front line', 'TEC Technical: guns, bridges, ammo', 'PSY Agents: sabotage, morale', 'CMD Commander: formation aura', `autonomous: IQ ${tune.autonomousIQ}+, needs no commander`]);
      const best = p.roster.slice().sort((a, b) => b.xp * 10 + iqOf(b) - (a.xp * 10 + iqOf(a))).slice(0, own ? 3 : 2);
      for (const r of best) { UI.tip(x, yy - 9, w, 19, [recFull(r), `${TRAITS[r.trait].name}: ${TRAITS[r.trait].line}`, `Doctrine: ${doctrineWord(r.ini)}`, `Learned: shells ${Math.round(r.learn.arty * 100)}%, ambush ${Math.round(r.learn.ambush * 100)}%`]); line(`${recLabel(r)} ${IQ_TYPES[r.type].short} ${iqOf(r)} ${TRAITS[r.trait].name} ${doctrineWord(r.ini)}`, PAL.inkSoft, '', 12); }
    } else if (vis === 'estimate') { const [lo, hi] = this.estimate(p); line(`About ${lo}-${hi} soldiers`, PAL.ink, 'bold', 14); line(`Accuracy from Intelligence (${Math.round(this.idx.intel)})`, PAL.inkSoft); line('Spy for IQ, types and commander', PAL.inkSoft); yy += 38; }
    else { line('No information.', PAL.ink, 'bold', 14); line('Beyond our borders: send a spy.', PAL.inkSoft); yy += 57; }
    yy += 4;
    // buildings
    text(`BUILDINGS ${p.buildings.length}/${this.slots(p)}`, x + 16, yy, 13, PAL.ink, 'left', FONT, 'bold'); yy += 10;
    p.buildings.forEach((b, i) => {
      const bx = x + 36 + (i % 5) * 62, by = yy + 36 + Math.floor(i / 5) * 50;
      ctx.globalAlpha = b.left > 0 ? 0.45 : 1; drawBuilding(b.kind, bx, by, 1.05, clock.now(), n.main); ctx.globalAlpha = 1;
      text(b.left > 0 ? `${b.left}mo` : SHORT_B[b.kind], bx, by + 10, 10, PAL.inkSoft);
      UI.tip(bx - 30, by - 34, 60, 48, [BUILDINGS[b.kind].name, BUILDINGS[b.kind].line, `Upkeep ${BUILDINGS[b.kind].upkeep} a month`]);
    });
    yy += p.buildings.length > 5 ? 108 : p.buildings.length ? 58 : 12;
    if (own) {
      const free = p.buildings.length < this.slots(p);
      const opts = BUILDING_KEYS.filter(k => !p.buildings.some(b => b.kind === k));
      if (free) opts.forEach((k, i) => {
        const B = BUILDINGS[k];
        UI.button(x + 12 + (i % 2) * 154, yy + Math.floor(i / 2) * 25, 150, 22, `${SHORT_B[k]} ${B.cost}`, () => this.build(p.id, k), false, this.money >= B.cost, [B.name, B.line, `Cost ${B.cost}, upkeep ${B.upkeep}/mo, ${tune.buildTurns} months to build`], 12);
      });
      else text('All building slots used', x + 16, yy + 8, 12, PAL.inkSoft, 'left');
      yy += free ? Math.ceil(opts.length / 2) * 25 + 8 : 24;
      // recruits
      const cheap = this.has(p, 'barracks') ? 0.75 : 1;
      text(`RECRUIT (IQ ~${Math.round(this.recruitIQ())}, ${doctrineWord(this.doctrine / 100)})`, x + 16, yy + 6, 13, PAL.ink, 'left', FONT, 'bold'); yy += 18;
      [['tac', '1 +3 TAC', tune.costTac], ['tech', '2 +2 TEC', tune.costTech], ['psy', '3 +1 AGENT', tune.costPsy], ['cmd', '4 +GENERAL', tune.costCmd]].forEach(([k, l, cost], i) => {
        const c = Math.round(cost * cheap), ok = this.money >= c && (k !== 'cmd' || (this.count('academy') && !p.roster.some(r => r.type === 'cmd')));
        UI.button(x + 12 + (i % 2) * 154, yy + Math.floor(i / 2) * 29, 150, 25, `${l} ${c}`, () => this.recruit(p.id, k), false, ok, IQ_TYPES[k].desc.concat(k === 'cmd' ? ['Needs a Military Academy.'] : []), 12);
      });
      yy += 64;
      // marching in from neighbours
      const from = this.adj(p).filter(q => q.owner === 'aster' && q.roster.length > tune.garrisonKeep).slice(0, 2);
      from.forEach((q, i) => UI.button(x + 12 + i * 154, yy, 150, 24, `← ${q.name.slice(0, 10)} ${q.roster.length}`, () => this.moveTroops(q, p), false, !this.moved.has(p.id) && !this.moved.has(q.id), ['March troops here', `From ${q.name}, leaving ${tune.garrisonKeep} behind.`, 'Once a month per province.'], 12));
    } else {
      UI.button(x + 12, yy, w - 24, 30, this.spied.has(p.id) ? 'SPIED THIS MONTH' : `S: SEND A SPY (${this.spies} left)`, () => this.spy(p.id), false, this.spies > 0 && !this.spied.has(p.id), ['Send a spy', 'Exact count, IQ, types, commander.'], 14);
      yy += 46;
      const src = this.attackSource(p);
      if (src) {
        const f = this.forecast(src, p), pc = v => Math.round(v * 100), go = this.splitForce(src).go;
        text(`From ${src.name}: ${go.length} soldiers`, x + 16, yy, 13, PAL.ink, 'left', FONT, 'bold'); yy += 20;
        const c = countTypes(go); text(`TAC ${c.tac} TEC ${c.tech} PSY ${c.psy} CMD ${c.cmd} · IQ ${avgIQ(go)}`, x + 16, yy, 12, PAL.inkSoft, 'left'); yy += 24;
        text('Forecast', x + 16, yy, 14, PAL.ink, 'left', FONT, 'bold');
        text(f.lo === f.hi ? `${pc(f.lo)}%` : `${pc(f.lo)}-${pc(f.hi)}%`, x + w - 16, yy, 18, f.lo > 0.55 ? PAL.green : f.hi < 0.4 ? PAL.red : '#8a6a1a', 'right', FONT, 'bold');
        UI.tip(x, yy - 54, w, 66, ['Battle forecast', 'From army power (IQ, rank, commander),', 'morale (Opinion), aim and shells (Readiness).', 'A range means your spies have not looked.']);
        yy += 24;
        UI.button(x + 12, yy, w - 24, 40, this.atWar[p.owner] ? 'ENTER: ATTACK' : 'ENTER: DECLARE WAR', () => this.attack(p.id), true, true, this.atWar[p.owner] ? ['Attack: you command the battle'] : ['Not at war: attacking declares war', 'and costs 5 Opinion.'], 15);
      } else text(this.adj(p).some(q => q.owner === 'aster') ? 'Our neighbours have moved this month' : 'Not on our border', x + 16, yy + 10, 13, PAL.inkSoft, 'left');
    }
  }
}
