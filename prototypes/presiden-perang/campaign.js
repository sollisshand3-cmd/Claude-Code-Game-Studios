// PROTOTYPE - NOT FOR PRODUCTION
// Question: Adakah keputusan presiden (dasar dan risikan) terasa mengubah pertempuran ragdoll, dan adakah pertempuran tu seronok ditonton dan dikawal?
// Date: 2026-12-03
'use strict';
// campaign.js: the president's desk. A paper map of ten provinces, four national indices moved
// by one signed policy a turn, spies and the fog of war, rival nations with their own minds,
// and divisions whose soldiers carry their experience from one operation to the next.

const MAP = { x: 248, y: 64, cw: 392, ch: 250, s: 2 };
const PROV_DEF = [
  { name: 'Kota Aster', owner: 'aster', capital: true, c: [62, 150] },
  { name: 'Lembah Rhen', owner: 'aster', c: [116, 80] },
  { name: 'Pelabuhan Sel', owner: 'aster', c: [100, 206] },
  { name: 'Dorsk', owner: 'varn', c: [186, 62] },
  { name: 'Brenna', owner: 'varn', c: [196, 136] },
  { name: 'Kalvo', owner: 'varn', c: [264, 46] },
  { name: 'Varnheim', owner: 'varn', capital: true, c: [334, 92] },
  { name: 'Tessin', owner: 'olm', c: [186, 210] },
  { name: 'Brava', owner: 'olm', c: [266, 168] },
  { name: 'Olmara', owner: 'olm', capital: true, c: [338, 206] },
];
// starting divisions: [riflemen, machine gunners, mortars, veterans, elites]
const START_ARMY = [[7, 1, 2, 2, 0], [8, 1, 1, 1, 0], [5, 1, 0, 0, 0], [4, 1, 0, 1, 0], [6, 1, 0, 1, 0], [6, 0, 1, 1, 0], [9, 2, 2, 3, 1], [6, 1, 0, 0, 0], [6, 0, 1, 0, 0], [9, 2, 1, 1, 0]];
const IDX = [
  { k: 'economy', name: 'Ekonomi', color: '#7d8f4a' },
  { k: 'support', name: 'Sokongan Rakyat', color: '#5d7894' },
  { k: 'readiness', name: 'Kesiagaan Tentera', color: '#9a4a31' },
  { k: 'intel', name: 'Risikan', color: '#6b5a8a' },
];
const POLICIES = [
  { id: 'conscript', name: 'Wajib Tentera', fx: () => ({ support: -tune.polConscriptSupport }), money: () => 0, note: () => `+${tune.polConscriptMen} Rekrut di Kota Aster`, act(c) { const cap = c.p.find(p => p.capital && p.owner === 'aster') || c.p.find(p => p.owner === 'aster'); for (let i = 0; i < tune.polConscriptMen && cap.roster.length < tune.maxPerProvince; i++) cap.roster.push(makeRecord('rifle', 'aster', 0)); } },
  { id: 'wartax', name: 'Cukai Perang', fx: () => ({ support: -tune.polWarTaxSupport, economy: -2 }), money: () => tune.polWarTaxMoney, note: () => 'Rakyat membayar untuk perang' },
  { id: 'propaganda', name: 'Propaganda Radio', fx: () => ({ support: tune.polPropagandaSupport }), money: () => -tune.polPropagandaCost, note: () => 'Semangat askar naik' },
  { id: 'spynet', name: 'Rangkaian Perisik', fx: () => ({ intel: tune.polSpyIntel }), money: () => -tune.polSpyCost, note: () => 'Lebih ramai perisik, amaran awal' },
  { id: 'arms', name: 'Kilang Senjata', fx: () => ({ readiness: tune.polArmsReadiness, economy: -3 }), money: () => -tune.polArmsCost, note: () => 'Lebih banyak artileri' },
  { id: 'works', name: 'Kerja Raya', fx: () => ({ economy: tune.polWorksEconomy }), money: () => -tune.polWorksCost, note: () => 'Pendapatan lebih setiap giliran' },
  { id: 'training', name: 'Latihan Tentera', fx: () => ({ readiness: 4 }), money: () => -tune.polTrainingCost, note: () => `+${tune.polTrainingXp} xp setiap askar anda`, act(c) { for (const p of c.p) if (p.owner === 'aster') for (const r of p.roster) r.xp += tune.polTrainingXp; } },
  { id: 'ration', name: 'Catuan Makanan', fx: () => ({ economy: 5, support: -tune.polRationSupport }), money: () => tune.polRationMoney, note: () => 'Simpanan negara bertambah' },
  { id: 'speech', name: 'Ucapan Presiden', fx: () => ({ support: tune.polSpeechSupport }), money: () => 0, note: () => 'Rakyat mendengar anda' },
  { id: 'codebreak', name: 'Pecah Kod Musuh', fx: () => ({ intel: 6 }), money: () => -tune.polCodebreakCost, note: () => '+1 perisik giliran ini', act(c) { c.spies++; } },
];
const TYPE_W = { rifle: 1, mg: 1.7, mortar: 1.3 };
function power(roster) { return roster.reduce((a, r) => a + (r.dead ? 0 : TYPE_W[r.type] * (1 + 0.35 * rankOf(r.xp))), 0); }
function countTypes(roster) {
  const c = { rifle: 0, mg: 0, mortar: 0, r: [0, 0, 0] };
  for (const r of roster) { c[r.type]++; c.r[rankOf(r.xp)]++; }
  return c;
}

class Campaign {
  constructor() {
    this.turn = 1; this.money = tune.startMoney;
    this.idx = { economy: tune.startEconomy, support: tune.startSupport, readiness: tune.startReadiness, intel: tune.startIntel };
    this.atWar = { varn: true, olm: false };
    this.p = PROV_DEF.map((d, i) => ({ id: i, name: d.name, owner: d.owner, capital: !!d.capital, c: d.c, roster: [] }));
    this.p.forEach((p, i) => {
      const [r, m, mo, v, e] = START_ARMY[i];
      const list = [];
      for (let k = 0; k < r; k++) list.push(makeRecord('rifle', p.owner, 0));
      for (let k = 0; k < m; k++) list.push(makeRecord('mg', p.owner, 0));
      for (let k = 0; k < mo; k++) list.push(makeRecord('mortar', p.owner, 0));
      for (let k = 0; k < v; k++) list[k].xp = tune.xpVeteran;
      for (let k = 0; k < e; k++) list[v + k].xp = tune.xpElite;
      p.roster = list;
    });
    this.buildMap();
    this.sel = 3; this.src = null; this.used = new Set(); this.moved = new Set(); this.spied = new Set();
    this.arrows = []; this.pins = []; this.plans = []; this.queue = []; this.pending = null;
    this.modal = null; this.ending = null; this.signed = null; this.hand = [];
    this.steps = { signed: false, spied: false, attacked: false };
    this.stats = { won: 0, lost: 0, captured: 0, fallen: 0 };
    this.newTurn(true);
  }

  // ---- The map: provinces drawn on a raster with wandering borders ------------------------
  buildMap() {
    const { cw, ch } = MAP;
    this.grid = new Int8Array(cw * ch).fill(-1);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const wx = x + (fbm(x / 24, y / 24, 1) - 0.5) * 34, wy = y + (fbm(x / 24, y / 24, 2) - 0.5) * 34;
      let b = -1, bd = 1e9;
      for (let i = 0; i < PROV_DEF.length; i++) { const c = PROV_DEF[i].c, d = (wx - c[0]) ** 2 + (wy - c[1]) ** 2; if (d < bd) { bd = d; b = i; } }
      const edge = Math.min(x, y, cw - 1 - x, ch - 1 - y);
      const coast = 60 + (fbm(x / 14, y / 14, 3) - 0.5) * 30;
      if (Math.sqrt(bd) < coast && edge > 5 + fbm(x / 9, y / 9, 4) * 8) this.grid[y * cw + x] = b;
    }
    const cnt = {};
    for (let y = 0; y < ch - 1; y++) for (let x = 0; x < cw - 1; x++) {
      const a = this.grid[y * cw + x];
      if (a < 0) continue;
      for (const b of [this.grid[y * cw + x + 1], this.grid[(y + 1) * cw + x]]) {
        if (b >= 0 && b !== a) { const k = Math.min(a, b) + ',' + Math.max(a, b); cnt[k] = (cnt[k] || 0) + 1; }
      }
    }
    this.adj = this.p.map(() => new Set());
    for (const k in cnt) if (cnt[k] >= 4) { const [a, b] = k.split(',').map(Number); this.adj[a].add(b); this.adj[b].add(a); }
    this.masks = this.p.map((p, i) => { // a white silhouette of each province, for the hover glow
      const c = document.createElement('canvas'); c.width = cw; c.height = ch;
      const g = c.getContext('2d'), img = g.createImageData(cw, ch);
      for (let j = 0; j < cw * ch; j++) if (this.grid[j] === i) { img.data[j * 4] = 255; img.data[j * 4 + 1] = 250; img.data[j * 4 + 2] = 230; img.data[j * 4 + 3] = 255; }
      g.putImageData(img, 0, 0); return c;
    });
    this.mapCanvas = document.createElement('canvas'); this.mapCanvas.width = cw; this.mapCanvas.height = ch;
    this.mapDirty = true;
  }
  renderMap() {
    const { cw, ch } = MAP, g = this.mapCanvas.getContext('2d'), img = g.createImageData(cw, ch), d = img.data;
    const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const paper = hex(PAL.paper), sea = hex(PAL.sea), ink = hex(PAL.ink), cols = {};
    for (const k in NATIONS) cols[k] = hex(NATIONS[k].map);
    const vis = this.p.map(p => this.visibility(p));
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const j = y * cw + x, id = this.grid[j], n = fbm(x / 7, y / 7, 8, 2);
      let c;
      if (id < 0) {
        const near = [this.grid[j - 1], this.grid[j + 1], this.grid[j - cw], this.grid[j + cw]].some(v => v >= 0);
        c = near ? ink : sea.map(v => v * (0.93 + n * 0.12) - ((x + y) % 9 === 0 ? 14 : 0));
      } else {
        const border = [this.grid[j + 1], this.grid[j + cw], this.grid[j - 1], this.grid[j - cw]].some(v => v >= 0 && v !== id);
        const coast = [this.grid[j + 1], this.grid[j + cw], this.grid[j - 1], this.grid[j - cw]].some(v => v < 0);
        const p = this.p[id], nc = cols[p.owner];
        const fog = vis[id] === 'fog';
        c = paper.map((v, k) => lerp(v, nc[k], fog ? 0.22 : 0.62) * (0.9 + n * 0.16));
        if (fog && (x - y + 400) % 6 === 0) c = c.map(v => v - 38);
        if (!fog && (x * 3 + y) % 11 === 0) c = c.map(v => v - 10); // pencil shading
        if (border) c = [ink[0] + 30, ink[1] + 26, ink[2] + 20];
        if (coast) c = ink;
      }
      d[j * 4] = c[0]; d[j * 4 + 1] = c[1]; d[j * 4 + 2] = c[2]; d[j * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    this.mapDirty = false;
  }
  center(p) { return { x: MAP.x + p.c[0] * MAP.s, y: MAP.y + p.c[1] * MAP.s }; }
  provinceAt(mx, my) {
    const x = Math.floor((mx - MAP.x) / MAP.s), y = Math.floor((my - MAP.y) / MAP.s);
    if (x < 0 || y < 0 || x >= MAP.cw || y >= MAP.ch) return -1;
    return this.grid[y * MAP.cw + x];
  }
  borders(p) { return [...this.adj[p.id]].some(i => this.p[i].owner === 'aster'); }
  visibility(p) {
    if (p.owner === 'aster' || this.spied.has(p.id)) return 'exact';
    if (this.borders(p)) return 'estimate';
    return 'fog';
  }
  estimate(p) {
    const n = p.roster.length, err = Math.max(1, Math.round(n * Math.max(0.08, 0.6 - this.idx.intel / 200)));
    const off = hash2(this.turn, p.id, 77), lo = Math.max(0, Math.round(n - err * 2 * off));
    return [lo, lo + 2 * err];
  }

  // ---- Numbers the president steers ---------------------------------------------------------
  income() { const n = this.p.filter(p => p.owner === 'aster').length; return Math.round(tune.baseIncome + this.idx.economy * tune.incomeEconomy + n * tune.incomeProvince); }
  strikes() { return 1 + Math.floor(this.idx.readiness / tune.readinessPerStrike); }
  spyCount() { return 1 + Math.floor(this.idx.intel / tune.intelPerSpy); }
  moraleBase() { return 40 + this.idx.support * tune.moraleSupport; }
  accBonus() { return clamp(1 - (this.idx.readiness - 40) / 300, 0.7, 1.15); }
  bump(fx) { for (const k in fx) this.idx[k] = clamp(this.idx[k] + fx[k], 0, 100); }
  enemyStrikes(nat) { return nat === 'varn' ? tune.enemyStrikesVarn : tune.enemyStrikesOlm; }

  newTurn(first) {
    const lines = [];
    if (!first) {
      this.turn++;
      if (this.turn > tune.turnLimit) { this.finish('limit'); return; }
      const inc = this.income(); this.money += inc;
      lines.push(`Pendapatan negara: +${inc} (Ekonomi ${Math.round(this.idx.economy)}, ${this.p.filter(p => p.owner === 'aster').length} wilayah)`);
      this.bump({ support: -tune.warWeariness, intel: -tune.intelDecay });
      if (tune.warWeariness) lines.push(`Keletihan perang: Sokongan Rakyat -${tune.warWeariness}`);
      if (this.idx.support <= 0) { this.finish('coup'); return; }
      this.growRivals(lines);
      if (!this.atWar.olm && this.turn >= tune.olmJoinTurn) { this.atWar.olm = true; lines.push('PERANG: Konfederasi Olm menyertai perang menentang kita!'); }
    } else {
      lines.push('Tuan Presiden, Kesatuan Varn telah menyerang sempadan kita.');
      lines.push('Konfederasi Olm masih berkecuali, buat masa ini.');
      lines.push('Tandatangan satu dasar, hantar perisik, kemudian serang Dorsk.');
    }
    this.spies = this.spyCount(); this.spied = new Set(); this.used = new Set(); this.moved = new Set(); this.signed = null;
    this.hand = this.drawHand();
    this.plans = this.planRivals();
    const seen = this.plans.filter(pl => this.idx.intel >= tune.intelWarn);
    for (const pl of seen) lines.push(`AMARAN RISIKAN: ${NATIONS[pl.nat].short} mengumpul ~${this.p[pl.from].roster.length} askar di ${this.p[pl.from].name} untuk menyerang ${this.p[pl.to].name}!`);
    if (this.idx.intel < tune.intelWarn && !first) lines.push(`Risikan lemah (${Math.round(this.idx.intel)}): pergerakan musuh tidak diketahui.`);
    this.mapDirty = true;
    this.modal = { kind: 'summary', title: `LAPORAN GILIRAN ${this.turn}`, lines, button: 'ENTER: KE MEJA' };
  }
  drawHand() {
    const ids = POLICIES.map((_, i) => i), out = [];
    while (out.length < 3) { const k = Math.floor(rng() * ids.length); out.push(POLICIES[ids.splice(k, 1)[0]]); }
    return out;
  }
  sign(i) {
    const pol = this.hand[i];
    if (!pol || this.signed || this.modal) return;
    const m = pol.money();
    if (this.money + m < 0) return;
    this.money += m; this.bump(pol.fx()); if (pol.act) pol.act(this);
    this.signed = pol; this.steps.signed = true; this.mapDirty = true;
    sfx.stamp(); events.push({ type: 'policy', id: pol.id });
    if (this.idx.support <= 0) this.finish('coup');
  }
  spy(id) {
    const p = this.p[id];
    if (!p || p.owner === 'aster' || this.spied.has(id) || this.spies <= 0 || this.modal) return;
    this.spies--; this.spied.add(id); this.steps.spied = true; this.mapDirty = true; sfx.type();
    events.push({ type: 'spy', id });
  }
  recruit(id, type) {
    const p = this.p[id], cost = { rifle: tune.costRifle, mg: tune.costMG, mortar: tune.costMortar }[type];
    if (!p || p.owner !== 'aster' || this.money < cost || p.roster.length >= tune.maxPerProvince) return;
    this.money -= cost; p.roster.push(makeRecord(type, 'aster', 0)); sfx.click();
  }
  relieve(id) { // pull soldiers in from the strongest friendly neighbour
    const p = this.p[id];
    if (!p || p.owner !== 'aster' || this.moved.has(id)) return;
    const from = [...this.adj[id]].map(i => this.p[i]).filter(q => q.owner === 'aster' && q.roster.length > tune.garrisonKeep + 1).sort((a, b) => b.roster.length - a.roster.length)[0];
    if (!from) return;
    const n = Math.min(tune.reliefSize, from.roster.length - tune.garrisonKeep, tune.maxPerProvince - p.roster.length);
    if (n <= 0) return;
    from.roster.sort((a, b) => a.xp - b.xp);
    p.roster.push(...from.roster.splice(from.roster.length - n, n));
    this.moved.add(id); sfx.thump();
  }
  sources(t) { // our divisions that can strike province t this turn
    return [...this.adj[t.id]].map(i => this.p[i]).filter(q => q.owner === 'aster' && !this.used.has(q.id) && q.roster.length > tune.garrisonKeep);
  }
  attackSource(t) {
    const s = this.sources(t);
    if (!s.length) return null;
    if (this.src !== null && s.some(q => q.id === this.src)) return this.p[this.src];
    return s.sort((a, b) => power(b.roster) - power(a.roster))[0];
  }
  splitForce(roster, keep) { // the weakest riflemen stay behind as the garrison
    const sorted = roster.slice().sort((a, b) => (a.type === 'rifle' ? 0 : 1) - (b.type === 'rifle' ? 0 : 1) || a.xp - b.xp);
    return { stay: sorted.slice(0, keep), go: sorted.slice(keep) };
  }
  forecast(src, t) {
    const go = this.splitForce(src.roster, tune.garrisonKeep).go;
    const att = power(go) * (1 + (this.idx.support - 50) / 250) * (1 + this.strikes() * 0.12);
    const chance = defP => 1 / (1 + Math.exp(-3 * (att / Math.max(0.5, defP) - 1)));
    const defMul = tune.defenderBonus * (1 + this.enemyStrikes(t.owner) * 0.08);
    const vis = this.visibility(t);
    if (vis === 'exact') { const c = chance(power(t.roster) * defMul); return { lo: c, hi: c, n: go.length }; }
    const [lo, hi] = this.estimate(t), per = t.roster.length ? power(t.roster) / t.roster.length : 1.1;
    return { lo: chance(hi * per * defMul), hi: chance(Math.max(0.5, lo * per) * defMul), n: go.length };
  }
  attack(id) {
    const t = this.p[id];
    if (!t || t.owner === 'aster' || this.modal) return;
    const src = this.attackSource(t);
    if (!src) return;
    const { stay, go } = this.splitForce(src.roster, tune.garrisonKeep);
    src.roster = stay; this.used.add(src.id); this.steps.attacked = true;
    if (t.owner === 'olm' && !this.atWar.olm) { this.atWar.olm = true; }
    this.pending = { kind: 'attack', src, t, force: go, nat: t.owner };
    const b = new Battle({
      left: { nation: 'aster', roster: go, role: 'attack', strikes: this.strikes(), accBonus: this.accBonus(), moraleBase: this.moraleBase() },
      right: { nation: t.owner, roster: t.roster, role: 'defend', strikes: this.enemyStrikes(t.owner), moraleBase: 61 },
      seedKey: t.id + 1 + this.turn * 13, camp: this, title: `Operasi: ${src.name} → ${t.name}`,
    });
    state.battle = b; state.mode = 'battle'; sfx.stamp();
    events.push({ type: 'attack', from: src.id, to: t.id });
  }

  // ---- Rivals --------------------------------------------------------------------------------
  growRivals(lines) {
    for (const nat of ['varn', 'olm']) {
      const mine = this.p.filter(p => p.owner === nat);
      if (!mine.length) continue;
      const front = mine.filter(p => this.borders(p));
      const n = nat === 'varn' ? tune.varnGrowth : tune.olmGrowth;
      for (let i = 0; i < n; i++) {
        const pool = front.length && rng() < 0.75 ? front : mine;
        const p = pool[Math.floor(rng() * pool.length)];
        if (p.roster.length >= tune.maxPerProvince) continue;
        const r = rng(), type = r < 0.7 ? 'rifle' : r < 0.85 ? 'mg' : 'mortar';
        p.roster.push(makeRecord(type, nat, nat === 'varn' && rng() < 0.25 ? tune.xpVeteran : 0));
      }
    }
    if (this.turn % 4 === 0) lines.push('Laporan: musuh terus menambah askar di sempadan.');
  }
  aiForce(from) { return this.splitForce(from.roster, tune.garrisonKeep).go; }
  planRivals() {
    const plans = [];
    for (const nat of ['varn', 'olm']) {
      if (!this.atWar[nat]) continue;
      if (nat === 'varn' && this.turn < tune.varnFirstAttackTurn) continue;
      let best = null, br = 0;
      for (const from of this.p.filter(p => p.owner === nat)) {
        const go = this.aiForce(from);
        if (go.length < tune.aiMinForce) continue;
        for (const i of this.adj[from.id]) {
          const to = this.p[i]; if (to.owner !== 'aster') continue;
          const r = power(go) / (power(to.roster) * tune.defenderBonus + 0.5) + (to.capital ? 0.1 : 0);
          if (r > br) { br = r; best = { nat, from: from.id, to: to.id }; }
        }
      }
      const ratio = nat === 'varn' ? tune.varnAttackRatio : tune.olmAttackRatio;
      const chance = nat === 'varn' ? tune.varnAttackChance : tune.olmAttackChance;
      const forced = nat === 'varn' && this.turn === tune.varnFirstAttackTurn;
      if (best && (forced ? br > 0.6 : br >= ratio && rng() < chance)) plans.push(best);
    }
    return plans;
  }
  endTurn() {
    if (this.modal) return;
    sfx.thump();
    this.queue = [];
    const notes = [];
    for (const pl of this.plans) {
      const from = this.p[pl.from], to = this.p[pl.to];
      if (from.owner !== pl.nat || to.owner !== 'aster') continue;
      const go = this.aiForce(from);
      const r = power(go) / (power(to.roster) * tune.defenderBonus + 0.5);
      if (go.length < tune.aiMinForce || r < tune.aiCancelRatio) { notes.push(`${NATIONS[pl.nat].short} membatalkan serangan ke ${to.name}: pertahanan anda terlalu kuat.`); continue; }
      this.queue.push(pl);
    }
    this.carry = notes;
    this.nextDefense();
  }
  nextDefense() {
    const pl = this.queue.shift();
    if (!pl) { this.newTurn(false); if (this.modal && this.carry && this.carry.length) this.modal.lines.unshift(...this.carry); this.carry = []; return; }
    const from = this.p[pl.from], to = this.p[pl.to];
    if (from.owner !== pl.nat || to.owner !== 'aster') return this.nextDefense();
    const n = this.aiForce(from).length;
    const lines = [`${NATIONS[pl.nat].name} menyerang ${to.name} dari ${from.name}`, `dengan ${n} askar. Divisyen anda di sana: ${to.roster.length} askar.`];
    if (!to.roster.length) lines.push('Tiada askar untuk bertahan!');
    else lines.push('Askar anda bertahan di parit. Pimpin mereka.');
    this.modal = { kind: 'incoming', title: 'SERANGAN MUSUH!', lines, button: 'ENTER: KE MEDAN', plan: pl };
  }
  startDefense(pl) {
    const from = this.p[pl.from], to = this.p[pl.to];
    const { stay, go } = this.splitForce(from.roster, tune.garrisonKeep);
    from.roster = stay;
    this.pending = { kind: 'defend', from, t: to, force: go, nat: pl.nat };
    if (!to.roster.length) { this.pending = null; this.resolveLoss(to, from, go, pl.nat, true); this.afterBattle('defend'); return; }
    const b = new Battle({
      left: { nation: 'aster', roster: to.roster, role: 'defend', strikes: this.strikes(), accBonus: this.accBonus(), moraleBase: this.moraleBase() },
      right: { nation: pl.nat, roster: go, role: 'attack', strikes: this.enemyStrikes(pl.nat), moraleBase: 61 },
      seedKey: to.id + 31 + this.turn * 7, camp: this, title: `Pertahanan: ${to.name} (diserang dari ${from.name})`,
    });
    state.battle = b; state.mode = 'battle';
  }
  retreatTo(prov, nat, survivors) { // the beaten side falls back to a friendly neighbour, if any
    const back = [...this.adj[prov.id]].map(i => this.p[i]).filter(q => q.owner === nat);
    if (!back.length || !survivors.length) return 0;
    back.sort((a, b) => a.roster.length - b.roster.length);
    const room = Math.max(0, tune.maxPerProvince - back[0].roster.length), n = Math.min(room, survivors.length);
    back[0].roster.push(...survivors.slice(0, n));
    return n;
  }
  resolveLoss(to, from, attackers, nat, empty) {
    const survivors = to.roster.filter(r => !r.dead);
    to.owner = nat; to.roster = attackers.filter(r => !r.dead);
    this.retreatTo(to, 'aster', survivors);
    this.bump({ support: -(tune.supportLoss + tune.supportProvinceLost), economy: -4 });
    this.stats.lost++;
    this.arrows.push({ from: from.id, to: to.id, nat });
    this.pins = this.pins.filter(i => i !== to.id);
    this.notice = empty ? `${to.name} jatuh tanpa perlawanan.` : `${to.name} jatuh ke tangan ${NATIONS[nat].short}.`;
    if (to.capital && to.name === 'Kota Aster') this.finish('capital');
  }
  battleFinished(b) {
    const pd = this.pending; this.pending = null;
    if (!pd) return;
    const won = b.winner === 'L';
    const fallen = b.sides.L.roster.filter(r => r.dead).length; this.stats.fallen += fallen;
    if (pd.kind === 'attack') {
      const alive = pd.force.filter(r => !r.dead);
      const defenders = pd.t.roster.filter(r => !r.dead);
      if (won) {
        const old = pd.t.owner;
        pd.t.owner = 'aster'; pd.t.roster = alive;
        this.retreatTo(pd.t, old, defenders);
        this.bump({ support: tune.supportWin, economy: 3 });
        this.arrows.push({ from: pd.src.id, to: pd.t.id, nat: 'aster' }); this.pins.push(pd.t.id);
        this.stats.won++; this.stats.captured++;
        this.notice = `${pd.t.name} ditawan! Sokongan Rakyat +${tune.supportWin}.`;
      } else {
        pd.src.roster.push(...alive); pd.t.roster = defenders;
        this.bump({ support: -tune.supportLoss }); this.stats.lost++;
        this.notice = `Serangan ke ${pd.t.name} gagal. Yang terselamat kembali ke ${pd.src.name}.`;
      }
    } else {
      const alive = pd.t.roster.filter(r => !r.dead), enemy = pd.force.filter(r => !r.dead);
      if (won) {
        pd.t.roster = alive; pd.from.roster.push(...enemy);
        this.bump({ support: tune.supportWin }); this.stats.won++;
        this.notice = `${pd.t.name} dipertahankan! Sokongan Rakyat +${tune.supportWin}.`;
      } else {
        this.resolveLoss(pd.t, pd.from, pd.force, pd.nat, false);
      }
    }
    for (const p of this.p) p.roster = p.roster.filter(r => !r.dead);
    this.mapDirty = true;
    this.afterBattle(pd.kind);
  }
  afterBattle(kind) {
    if (this.ending) return;
    if (this.idx.support <= 0) { this.finish('coup'); return; }
    if (!this.p.some(p => p.capital && p.owner !== 'aster')) { this.finish('victory'); return; }
    if (kind === 'defend') this.nextDefense(); // the rivals' turn goes on: the next attack, or a new turn
  }
  finish(kind) {
    const owned = this.p.filter(p => p.owner === 'aster').length;
    const vets = this.p.filter(p => p.owner === 'aster').reduce((a, p) => a + p.roster.filter(r => rankOf(r.xp) > 0).length, 0);
    const base = [`Wilayah dikuasai: ${owned} / ${this.p.length}`, `Pertempuran menang ${this.stats.won} · kalah ${this.stats.lost}`, `Askar gugur: ${this.stats.fallen} · Veteran & Elit masih hidup: ${vets}`];
    if (kind === 'coup') this.ending = { win: false, title: 'Kudeta! Rakyat menggulingkan anda', lines: ['Sokongan Rakyat jatuh ke 0.'].concat(base) };
    else if (kind === 'capital') this.ending = { win: false, title: 'Kota Aster telah jatuh', lines: ['Ibu negara ditawan musuh.'].concat(base) };
    else if (kind === 'victory') this.ending = { win: true, title: 'Kemenangan! Varnheim dan Olmara ditawan', lines: [`Perang tamat pada giliran ${this.turn}.`].concat(base) };
    else this.ending = { win: true, title: 'Gencatan senjata', lines: [`${tune.turnLimit} giliran berlalu: perang berhenti.`].concat(base) };
  }
  score() {
    const owned = this.p.filter(p => p.owner === 'aster');
    const vets = owned.reduce((a, p) => a + p.roster.filter(r => rankOf(r.xp) > 0).length, 0);
    return owned.length * 100 + Math.round(this.idx.support) * 2 + Math.round(this.idx.economy) + vets * 15 + (this.ending && this.ending.title.startsWith('Kemenangan') ? (tune.turnLimit - this.turn) * 20 : 0);
  }

  // ---- Input ---------------------------------------------------------------------------------
  update(dt) {
    if (this.modal) {
      if (pressed('Enter') || pressed('Space') || UI.click()) this.closeModal();
      return;
    }
    if (this.notice && (pressed('Enter') || pressed('Space'))) { this.notice = null; return; }
    if (UI.click()) return;
    if (mouse.clicked) {
      const id = this.provinceAt(mouse.x, mouse.y);
      if (id >= 0) { this.sel = id; this.src = null; sfx.click(); this.notice = null; }
    }
    const order = this.p.slice().sort((a, b) => a.c[0] - b.c[0] || a.c[1] - b.c[1]).map(p => p.id);
    if (pressed('ArrowRight') || pressed('Tab')) { this.sel = order[(order.indexOf(this.sel) + 1) % order.length]; this.src = null; }
    if (pressed('ArrowLeft')) { this.sel = order[(order.indexOf(this.sel) + order.length - 1) % order.length]; this.src = null; }
    for (let i = 0; i < 3; i++) if (pressed('Digit' + (i + 1))) this.sign(i);
    const p = this.p[this.sel];
    if (pressed('KeyS')) this.spy(this.sel);
    if (pressed('Enter') && p.owner !== 'aster') this.attack(this.sel);
    if (pressed('KeyC') && p.owner !== 'aster') this.cycleSource(p);
    if (pressed('KeyR')) this.recruit(this.sel, 'rifle');
    if (pressed('KeyH')) this.relieve(this.sel);
    if (pressed('KeyE')) this.endTurn();
  }
  cycleSource(t) {
    const s = this.sources(t); if (s.length < 2) return;
    const cur = this.attackSource(t), i = s.findIndex(q => q.id === cur.id);
    this.src = s[(i + 1) % s.length].id;
  }
  closeModal() {
    const m = this.modal; this.modal = null;
    if (m.kind === 'incoming') this.startDefense(m.plan);
  }

  // ---- Draw ---------------------------------------------------------------------------------
  draw() {
    if (this.mapDirty) this.renderMap();
    drawWood();
    this.drawTop();
    this.drawIndices();
    this.drawMapPaper();
    this.drawDossier();
    this.drawCards();
    UI.button(16, 584, 220, 58, 'E · TAMAT GILIRAN', () => this.endTurn(), false, !this.modal, ['Tamat giliran', 'Musuh bergerak. Serangan yang dirancang', 'berlaku sekarang. Kemudian giliran baru:', `pendapatan +${this.income()}.`], 17);
    text(`Giliran ${this.turn} / ${tune.turnLimit}`, 126, 664, 16, '#f0e2c0');
    text('M bisu · P jeda', 126, 690, 14, '#cdbd98');
    this.drawHint();
    if (this.notice && !this.modal) this.drawNotice();
    if (this.modal) this.drawModal();
  }
  drawTop() {
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 0, W, 54);
    ctx.fillStyle = PAL.brass; ctx.fillRect(16, 12, 330, 32); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5; ctx.strokeRect(16.5, 12.5, 329, 31);
    text('MEJA PRESIDEN · REPUBLIK ASTER', 181, 29, 15, PAL.ink, 'center', FONT, 'bold');
    const items = [
      [`Giliran ${this.turn}/${tune.turnLimit}`, ['Giliran', `Perang berakhir selepas giliran ${tune.turnLimit}.`]],
      [`Perbendaharaan ${this.money} (+${this.income()})`, ['Perbendaharaan', `+${this.income()} setiap giliran:`, `${tune.baseIncome} asas + Ekonomi × ${tune.incomeEconomy} + ${tune.incomeProvince} setiap wilayah.`, 'Dibelanja untuk dasar, rekrut, bala bantuan.']],
      [`Perisik ${this.spies}/${this.spyCount()}`, ['Perisik', `1 + 1 setiap ${tune.intelPerSpy} Risikan.`, 'Klik wilayah musuh, kemudian S.']],
      [`Artileri ${this.strikes()}/pertempuran`, ['Artileri', `1 + 1 setiap ${tune.readinessPerStrike} Kesiagaan Tentera.`]],
    ];
    let x = 370;
    for (const [t, tip] of items) {
      ctx.font = `bold 16px ${FONT}`; const w = ctx.measureText(t).width + 24;
      ctx.fillStyle = 'rgba(232,220,188,0.92)'; ctx.fillRect(x, 13, w, 30); ctx.strokeStyle = PAL.ink; ctx.strokeRect(x + 0.5, 13.5, w - 1, 29);
      text(t, x + w / 2, 29, 16, PAL.ink, 'center', FONT, 'bold');
      UI.tip(x, 13, w, 30, tip); x += w + 10;
    }
  }
  drawIndices() {
    const x = 16, y = 64, w = 220, h = 506;
    drawPaper(x, y, w, h, 4);
    text('INDEKS NEGARA', x + w / 2, y + 22, 17, PAL.ink, 'center', FONT, 'bold');
    const tips = {
      economy: ['Ekonomi', `Pendapatan +${(this.idx.economy * tune.incomeEconomy).toFixed(0)} setiap giliran.`, 'Naik: Kerja Raya. Turun: wilayah hilang.'],
      support: ['Sokongan Rakyat', `Semangat awal askar: ${Math.round(this.moraleBase())}.`, 'Semangat rendah = askar mudah lari.', 'SAMPAI 0 = KUDETA.', `Turun ${tune.warWeariness} setiap giliran (keletihan perang).`],
      readiness: ['Kesiagaan Tentera', `Artileri: ${this.strikes()} tembakan setiap pertempuran.`, `Ketepatan menembak ×${(1 / this.accBonus()).toFixed(2)}.`],
      intel: ['Risikan', `Perisik: ${this.spyCount()} setiap giliran.`, `Amaran serangan musuh jika ≥ ${tune.intelWarn}.`, 'Anggaran kekuatan musuh lebih tepat.', `Turun ${tune.intelDecay} setiap giliran.`],
    };
    IDX.forEach((d, i) => {
      const yy = y + 52 + i * 62, v = this.idx[d.k];
      text(d.name, x + 14, yy, 15, PAL.ink, 'left', FONT, 'bold');
      text(String(Math.round(v)), x + w - 14, yy, 16, PAL.ink, 'right', FONT, 'bold');
      bar(x + 14, yy + 12, w - 28, 16, v / 100, d.color);
      if (d.k === 'support' && v < 25) text('BAHAYA KUDETA', x + w / 2, yy + 40, 13, PAL.red, 'center', FONT, 'bold');
      if (d.k === 'intel' && v < tune.intelWarn) text(`buta di bawah ${tune.intelWarn}`, x + w / 2, yy + 40, 13, PAL.inkSoft);
      UI.tip(x, yy - 12, w, 50, tips[d.k]);
    });
    let yy = y + 312;
    ctx.fillStyle = PAL.ink; ctx.fillRect(x + 14, yy - 14, w - 28, 1);
    text('NEGARA', x + 14, yy, 14, PAL.ink, 'left', FONT, 'bold');
    for (const nat of ['aster', 'varn', 'olm']) {
      yy += 24;
      ctx.fillStyle = NATIONS[nat].map; ctx.fillRect(x + 14, yy - 7, 14, 14); ctx.strokeStyle = PAL.ink; ctx.strokeRect(x + 14.5, yy - 6.5, 13, 13);
      const st = nat === 'aster' ? 'anda' : this.atWar[nat] ? 'PERANG' : `berkecuali (g.${tune.olmJoinTurn})`;
      text(`${NATIONS[nat].short}: ${st}`, x + 36, yy, 14, nat !== 'aster' && this.atWar[nat] ? PAL.red : PAL.ink, 'left');
    }
    yy += 34;
    ctx.fillStyle = PAL.ink; ctx.fillRect(x + 14, yy - 14, w - 28, 1);
    const all = this.p.filter(p => p.owner === 'aster').flatMap(p => p.roster), c = countTypes(all);
    text('TENTERA ANDA', x + 14, yy, 14, PAL.ink, 'left', FONT, 'bold');
    text(`${all.length} askar`, x + 14, yy + 22, 14, PAL.inkSoft, 'left');
    text(`Rekrut ${c.r[0]} · Vet ${c.r[1]} · Elit ${c.r[2]}`, x + 14, yy + 42, 13, PAL.inkSoft, 'left');
    UI.tip(x, yy - 10, w, 64, ['Pengalaman', `Rekrut → Veteran pada ${tune.xpVeteran} xp, Elit pada ${tune.xpElite} xp.`, 'xp: +1 setiap musuh ditumbangkan,', '+1 terselamat, +1 lagi jika menang.', 'Pangkat tinggi: lebih tepat, berani, laju.']);
  }
  drawMapPaper() {
    const x = MAP.x - 8, y = MAP.y - 8, w = MAP.cw * MAP.s + 16, h = MAP.ch * MAP.s + 16;
    drawPaper(x, y, w, h, 9);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.mapCanvas, MAP.x, MAP.y, MAP.cw * MAP.s, MAP.ch * MAP.s);
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = 'rgba(230,218,186,0.10)'; ctx.fillRect(MAP.x, MAP.y, MAP.cw * MAP.s, MAP.ch * MAP.s);
    ctx.strokeStyle = 'rgba(80,60,40,0.18)'; ctx.lineWidth = 1; // fold lines
    ctx.beginPath(); ctx.moveTo(MAP.x + MAP.cw * MAP.s / 2, MAP.y); ctx.lineTo(MAP.x + MAP.cw * MAP.s / 2, MAP.y + MAP.ch * MAP.s);
    ctx.moveTo(MAP.x, MAP.y + MAP.ch * MAP.s / 2); ctx.lineTo(MAP.x + MAP.cw * MAP.s, MAP.y + MAP.ch * MAP.s / 2); ctx.stroke();
    // hover and selection glow
    const hov = this.modal ? -1 : this.provinceAt(mouse.x, mouse.y);
    for (const id of [hov, this.sel]) {
      if (id < 0) continue;
      ctx.globalAlpha = id === this.sel ? 0.28 + 0.1 * Math.sin(clock.now() * 4) : 0.16;
      ctx.drawImage(this.masks[id], MAP.x, MAP.y, MAP.cw * MAP.s, MAP.ch * MAP.s);
      ctx.globalAlpha = 1;
    }
    // pencil arrows of past operations, red dashes for attacks our spies have seen coming
    for (const a of this.arrows) this.arrow(this.center(this.p[a.from]), this.center(this.p[a.to]), a.nat === 'aster' ? 'rgba(50,45,40,0.6)' : 'rgba(140,40,30,0.55)', false);
    for (const pl of this.plans) if (this.idx.intel >= tune.intelWarn || this.spied.has(pl.from)) this.arrow(this.center(this.p[pl.from]), this.center(this.p[pl.to]), 'rgba(190,30,20,0.9)', true);
    const t = this.p[this.sel];
    if (t.owner !== 'aster' && !this.modal) { const s = this.attackSource(t); if (s) this.arrow(this.center(s), this.center(t), 'rgba(40,70,120,0.85)', true); }
    // labels, capitals, division tokens
    for (const p of this.p) {
      const c = this.center(p), vis = this.visibility(p);
      ctx.font = `bold 14px ${FONT}`; const tw = ctx.measureText(p.name).width;
      ctx.fillStyle = 'rgba(236,226,196,0.85)'; ctx.fillRect(c.x - tw / 2 - 5, c.y - 30, tw + 10, 19);
      text(p.name, c.x, c.y - 20, 14, PAL.ink, 'center', FONT, 'bold');
      if (p.capital) starShape(c.x - tw / 2 - 14, c.y - 21, 7, PAL.gold);
      ctx.save(); ctx.translate(c.x - 14, c.y + 22); ctx.scale(0.62, 0.62);
      if (vis === 'fog') { ctx.globalAlpha = 0.35; }
      drawSoldier(pose(0, 0, p.owner === 'aster' ? 1 : -1, { stance: 'stand', hold: 'carry', type: 'rifle' }), p.owner, 'rifle', 0);
      ctx.restore(); ctx.globalAlpha = 1;
      const label = vis === 'exact' ? String(p.roster.length) : vis === 'estimate' ? (() => { const [lo, hi] = this.estimate(p); return `~${lo}-${hi}`; })() : '?';
      ctx.font = `bold 15px ${FONT}`; const lw = ctx.measureText(label).width + 12;
      ctx.fillStyle = p.owner === 'aster' ? '#dfe8f0' : '#f2e3d0'; ctx.fillRect(c.x - 2, c.y + 2, lw, 22);
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.strokeRect(c.x - 1.5, c.y + 2.5, lw - 1, 21);
      text(label, c.x - 2 + lw / 2, c.y + 13, 15, PAL.ink, 'center', FONT, 'bold');
      const vets = p.roster.filter(r => rankOf(r.xp) > 0).length;
      if (vis === 'exact' && vets) { ctx.strokeStyle = '#8a6a1a'; ctx.lineWidth = 1.6; for (let k = 0; k < Math.min(3, vets); k++) { ctx.beginPath(); ctx.moveTo(c.x + lw + 2, c.y + 6 + k * 5); ctx.lineTo(c.x + lw + 6, c.y + 9 + k * 5); ctx.lineTo(c.x + lw + 10, c.y + 6 + k * 5); ctx.stroke(); } }
      if (this.spied.has(p.id) && p.owner !== 'aster') stamp('DIINTIP', c.x + 30, c.y - 44, 0.15, '#4f3b78', 11);
      if (this.used.has(p.id)) text('sudah bergerak', c.x + 14, c.y + 36, 12, PAL.inkSoft);
    }
    for (const id of this.pins) { const c = this.center(this.p[id]); pin(c.x + 40, c.y - 2, PAL.red); }
    UI.region(MAP.x, MAP.y, MAP.cw * MAP.s, MAP.ch * MAP.s, null, hov >= 0 ? this.provTip(this.p[hov]) : null);
  }
  provTip(p) {
    const vis = this.visibility(p);
    const own = p.owner === 'aster' ? 'Wilayah anda' : `${NATIONS[p.owner].name}${this.atWar[p.owner] ? '' : ' (berkecuali)'}`;
    if (vis === 'exact') { const c = countTypes(p.roster); return [p.name, own, `${p.roster.length} askar: Senapang ${c.rifle}, Mesingan ${c.mg}, Mortar ${c.mortar}`, `Rekrut ${c.r[0]} · Veteran ${c.r[1]} · Elit ${c.r[2]}`]; }
    if (vis === 'estimate') { const [lo, hi] = this.estimate(p); return [p.name, own, `Anggaran ${lo}-${hi} askar (Risikan ${Math.round(this.idx.intel)})`, 'Hantar perisik untuk tahu tepat.']; }
    return [p.name, own, 'Tiada maklumat: jauh dari sempadan.', 'Hantar perisik untuk melihat.'];
  }
  arrow(a, b, color, dashed) {
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - 30;
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.setLineDash(dashed ? [10, 6] : []);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y - 4); ctx.stroke(); ctx.setLineDash([]);
    const ang = Math.atan2(b.y - 4 - my, b.x - mx);
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(b.x, b.y - 4); ctx.lineTo(b.x - Math.cos(ang - 0.4) * 14, b.y - 4 - Math.sin(ang - 0.4) * 14); ctx.lineTo(b.x - Math.cos(ang + 0.4) * 14, b.y - 4 - Math.sin(ang + 0.4) * 14); ctx.closePath(); ctx.fill();
  }
  drawDossier() {
    const x = 1044, y = 64, w = 224, h = 506, p = this.p[this.sel], vis = this.visibility(p);
    drawPaper(x, y, w, h, 13, '#e3d6b2');
    stamp('FAIL', x + w - 40, y + 22, 0.12, '#6a5a40', 12);
    text(p.name.toUpperCase(), x + 14, y + 26, 18, PAL.ink, 'left', SERIF, 'bold');
    text(p.owner === 'aster' ? 'Wilayah anda' : NATIONS[p.owner].name, x + 14, y + 50, 14, p.owner === 'aster' ? PAL.inkSoft : PAL.red, 'left');
    if (p.capital) text('Ibu negara', x + 14, y + 68, 13, '#8a6a1a', 'left', FONT, 'bold');
    let yy = y + 94;
    const line = (s, c = PAL.ink, b = '') => { text(s, x + 14, yy, 14, c, 'left', FONT, b); yy += 20; };
    if (vis === 'exact') {
      const c = countTypes(p.roster);
      line(`${p.roster.length} askar`, PAL.ink, 'bold');
      line(`Snp ${c.rifle} · MG ${c.mg} · Mortar ${c.mortar}`, PAL.inkSoft);
      line(`Rek ${c.r[0]} · Vet ${c.r[1]} · Elit ${c.r[2]}`, PAL.inkSoft);
      yy += 4;
      const best = p.roster.slice().sort((a, b) => b.xp - a.xp).slice(0, 4);
      for (const r of best) line(`${recLabel(r)} ${r.kills ? `(${r.kills})` : ''}`, rankOf(r.xp) ? '#6b4f12' : PAL.inkSoft);
      UI.tip(x, y + 84, w, 160, ['Divisyen', 'Nama: pangkat dan bilangan musuh', 'yang pernah ditumbangkan.', 'Askar terselamat membawa', 'pengalaman ke operasi seterusnya.']);
    } else if (vis === 'estimate') {
      const [lo, hi] = this.estimate(p);
      line(`Anggaran: ${lo}-${hi} askar`, PAL.ink, 'bold');
      line('Ketepatan ikut Risikan', PAL.inkSoft);
      line(`(Risikan ${Math.round(this.idx.intel)})`, PAL.inkSoft);
      yy += 46;
    } else { line('Tiada maklumat.', PAL.ink, 'bold'); line('Jauh dari sempadan kita.', PAL.inkSoft); yy += 64; }
    const threat = this.plans.find(pl => (pl.to === p.id || pl.from === p.id) && (this.idx.intel >= tune.intelWarn || this.spied.has(pl.from)));
    if (threat) { const f = this.p[threat.from], t = this.p[threat.to]; yy += 4; text('AMARAN:', x + 14, yy, 14, PAL.red, 'left', FONT, 'bold'); yy += 18; text(`${f.name} → ${t.name}`, x + 14, yy, 13, PAL.red, 'left'); yy += 18; text('serangan giliran ini', x + 14, yy, 13, PAL.red, 'left'); yy += 22; }
    yy = Math.max(yy, y + 300);
    const bw = w - 28, bx = x + 14;
    if (p.owner === 'aster') {
      const full = p.roster.length >= tune.maxPerProvince;
      UI.button(bx, yy, bw, 30, `R +Senapang (${tune.costRifle})`, () => this.recruit(p.id, 'rifle'), false, !full && this.money >= tune.costRifle, ['Rekrut seorang Rifleman', 'Mula sebagai Rekrut (0 xp).'], 14);
      UI.button(bx, yy + 36, bw, 30, `+Mesingan (${tune.costMG})`, () => this.recruit(p.id, 'mg'), false, !full && this.money >= tune.costMG, ['Rekrut seorang Machine Gunner', 'Tembakan berturut menekan musuh.'], 14);
      UI.button(bx, yy + 72, bw, 30, `+Mortar (${tune.costMortar})`, () => this.recruit(p.id, 'mortar'), false, !full && this.money >= tune.costMortar, ['Rekrut seorang Mortar', 'Tembakan melengkung ke kumpulan musuh.'], 14);
      const can = !this.moved.has(p.id) && [...this.adj[p.id]].some(i => this.p[i].owner === 'aster' && this.p[i].roster.length > tune.garrisonKeep + 1);
      UI.button(bx, yy + 108, bw, 30, `H Tarik ${tune.reliefSize} dari jiran`, () => this.relieve(p.id), false, can, ['Hantar bantuan', `Ambil ${tune.reliefSize} askar dari wilayah jiran anda`, 'yang paling kuat. Sekali setiap giliran.'], 14);
      text(`Perbendaharaan: ${this.money}`, x + w / 2, yy + 160, 14, PAL.inkSoft);
    } else {
      const canSpy = this.spies > 0 && !this.spied.has(p.id);
      UI.button(bx, yy, bw, 30, this.spied.has(p.id) ? 'Sudah diintip' : `S Hantar perisik (${this.spies})`, () => this.spy(p.id), false, canSpy, ['Hantar perisik', 'Dedahkan bilangan tepat, jenis', 'askar, pangkat dan rancangan musuh.'], 14);
      const src = this.attackSource(p);
      if (src) {
        const f = this.forecast(src, p), pc = v => Math.round(v * 100);
        text(`Dari: ${src.name}`, bx, yy + 50, 14, PAL.ink, 'left', FONT, 'bold');
        text(`${f.n} askar akan mara`, bx, yy + 70, 13, PAL.inkSoft, 'left');
        if (this.sources(p).length > 1) UI.button(bx, yy + 82, bw, 26, 'C Tukar asal serangan', () => this.cycleSource(p), false, true, null, 13);
        const fl = f.lo === f.hi ? `~${pc(f.lo)}%` : `${pc(f.lo)}-${pc(f.hi)}%`;
        text('Ramalan menang:', bx, yy + 124, 14, PAL.ink, 'left', FONT, 'bold');
        text(fl, x + w - 14, yy + 124, 16, f.lo > 0.55 ? PAL.green : f.hi < 0.45 ? PAL.red : '#8a6a1a', 'right', FONT, 'bold');
        UI.tip(bx, yy + 112, bw, 24, ['Ramalan', 'Kekuatan, pangkat, parit musuh,', 'Sokongan Rakyat dan artileri anda.', f.lo === f.hi ? 'Tepat: wilayah sudah diintip.' : 'Julat lebar: belum diintip.']);
        if (p.owner === 'olm' && !this.atWar.olm) text('Akan isytihar perang dgn Olm', bx, yy + 144, 12, PAL.red, 'left', FONT, 'bold');
        UI.button(bx, yy + 154, bw, 40, 'ENTER · SERANG', () => this.attack(p.id), true, true, ['Lancar operasi', 'Anda memimpin pertempuran di medan.'], 16);
      } else {
        text(this.borders(p) ? 'Divisyen sempadan sudah' : 'Tiada sempadan dengan', bx, yy + 56, 13, PAL.inkSoft, 'left');
        text(this.borders(p) ? 'bergerak giliran ini.' : 'wilayah anda.', bx, yy + 74, 13, PAL.inkSoft, 'left');
      }
    }
  }
  drawCards() {
    const y = 584, cw = 252, chh = 128;
    text(this.signed ? 'Dasar giliran ini sudah ditandatangani' : 'TANDATANGAN SATU DASAR (1/2/3)', MAP.x + 392, y - 6, 13, '#f0e2c0', 'center', FONT, 'bold');
    this.hand.forEach((pol, i) => {
      const x = MAP.x + i * (cw + 14), m = pol.money(), fx = pol.fx(), afford = this.money + m >= 0;
      const isSigned = this.signed === pol, dim = this.signed && !isSigned;
      const yy = y + 4 + (UI.hover(x, y + 4, cw, chh) && !this.signed ? -4 : 0);
      ctx.globalAlpha = dim ? 0.55 : 1;
      drawPaper(x, yy, cw, chh, 60 + i, isSigned ? '#efe6c8' : PAL.paper);
      text(`${i + 1}`, x + 14, yy + 16, 14, PAL.inkSoft, 'left', FONT, 'bold');
      text(pol.name.toUpperCase(), x + cw / 2, yy + 18, 16, PAL.ink, 'center', SERIF, 'bold');
      ctx.fillStyle = PAL.ink; ctx.fillRect(x + 12, yy + 32, cw - 24, 1);
      let ly = yy + 48;
      const nm = { economy: 'Ekonomi', support: 'Sokongan', readiness: 'Kesiagaan', intel: 'Risikan' };
      for (const k in fx) { text(`${nm[k]} ${fx[k] > 0 ? '+' : ''}${fx[k]}`, x + 14, ly, 14, fx[k] > 0 ? PAL.green : PAL.red, 'left', FONT, 'bold'); ly += 18; }
      if (m) { text(`Wang ${m > 0 ? '+' : ''}${m}`, x + 14, ly, 14, m > 0 ? PAL.green : PAL.red, 'left', FONT, 'bold'); ly += 18; }
      text(pol.note(), x + 14, ly, 13, PAL.inkSoft, 'left');
      stamp('SULIT', x + cw - 44, yy + 54, -0.25, 'rgba(160,40,30,0.55)', 12);
      if (isSigned) stamp('DITANDATANGANI', x + cw / 2, yy + chh - 26, -0.12, PAL.red, 15);
      else if (!afford) text('Wang tidak cukup', x + cw / 2, yy + chh - 14, 13, PAL.red);
      ctx.globalAlpha = 1;
      UI.region(x, yy, cw, chh, !this.signed && afford && !this.modal ? () => this.sign(i) : null, null);
    });
  }
  drawHint() { // the first turn teaches by doing: a pencilled note on the map
    if (this.turn > 1 || this.modal) return;
    const s = this.steps;
    const msg = !s.signed ? '① Tandatangan satu dasar di bawah (tekan 1, 2 atau 3)'
      : !s.spied ? '② Dorsk dipilih. Hantar perisik ke sana (S)'
        : !s.attacked ? '③ Lihat ramalan, kemudian SERANG Dorsk (Enter)' : null;
    if (!msg) return;
    ctx.font = `bold 15px ${FONT}`; const w = ctx.measureText(msg).width + 30;
    const x = MAP.x + MAP.cw * MAP.s / 2 - w / 2, y = MAP.y + MAP.ch * MAP.s - 46;
    ctx.save(); ctx.translate(x + w / 2, y + 16); ctx.rotate(-0.012);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-w / 2 + 4, -16 + 5, w, 34);
    ctx.fillStyle = '#efe08f'; ctx.fillRect(-w / 2, -16, w, 34);
    ctx.strokeStyle = 'rgba(80,60,20,0.5)'; ctx.strokeRect(-w / 2 + 0.5, -15.5, w - 1, 33);
    ctx.restore();
    text(msg, x + w / 2, y + 17, 15, PAL.ink, 'center', FONT, 'bold');
  }
  drawNotice() {
    ctx.font = `bold 16px ${FONT}`; const w = ctx.measureText(this.notice).width + 40;
    const x = MAP.x + MAP.cw * MAP.s / 2 - w / 2, y = MAP.y + 8;
    drawPaper(x, y, w, 34, 71, '#f1e4bf');
    text(this.notice, x + w / 2, y + 18, 16, PAL.ink, 'center', FONT, 'bold');
  }
  drawModal() {
    const m = this.modal;
    ctx.fillStyle = 'rgba(20,14,10,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.font = `15px ${FONT}`;
    const w = clamp(Math.max(...m.lines.map(l => ctx.measureText(l).width)) + 90, 560, 1000), h = 150 + m.lines.length * 28;
    const x = W / 2 - w / 2, y = H / 2 - h / 2;
    drawPaper(x, y, w, h, 81);
    text(m.title, W / 2, y + 36, 26, m.kind === 'incoming' ? PAL.red : PAL.ink, 'center', SERIF, 'bold');
    stamp(m.kind === 'incoming' ? 'SEGERA' : 'SULIT', x + w - 70, y + 34, -0.18, PAL.red, 15);
    m.lines.forEach((l, i) => {
      const yy = y + 80 + i * 28, warn = l.startsWith('AMARAN') || l.startsWith('PERANG');
      ctx.fillStyle = warn ? PAL.red : PAL.ink; ctx.fillRect(x + 32, yy - 3, 6, 6);
      text(l, x + 48, yy, 15, warn ? PAL.red : PAL.ink, 'left', FONT, warn ? 'bold' : '');
    });
    UI.button(W / 2 - 130, y + h - 54, 260, 38, m.button, () => this.closeModal(), true, true, null, 15);
  }
}
