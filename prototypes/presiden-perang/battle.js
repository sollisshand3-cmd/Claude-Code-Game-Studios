// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do the president's decisions (economy, policy, doctrine, intelligence) visibly change how intelligent soldiers fight in a god-view ragdoll battle?
// Date: 2026-12-03
'use strict';
// battle.js: the battlefield seen from above. Every soldier thinks by their kind of intelligence:
// Tactical soldiers bound from cover to cover, Technical soldiers crew field guns and mend
// bridges, agents slip behind the lines disguised, commanders hold dependent soldiers in
// formation inside their aura. Doctrine decides who obeys a deadly order and who refuses it.

const FIELD_W = 2000, FIELD_H = 1100;
const gauss = () => (rng() + rng() + rng() - 1.5) * 1.15;
function segHit(ax, ay, bx, by, cx, cy, dx, dy) { // do segments ab and cd cross?
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1, t = clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1);
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}
const SAY = {
  flank: ['Too hot! Flanking!', 'Not that way. Around!', 'I see a better route!'],
  refuse: ["Not walking into that!", 'Holding here, sir!'],
  general: ["The General's down!", "Who's in command?!", 'Where are the orders?!'],
  await: ['Awaiting orders...', 'No orders. Hold.'],
  incoming: ['Incoming!', 'Shell! Down!', 'Scatter!'],
  ambush: ['Ambush!', 'Contact, the trees!'],
  ambushCalm: ['Seen this before. Cover!', 'Ambush, steady!'],
  rout: ['Fall back!', "We can't hold!"],
  charge: ['Charge!', 'At them!'],
  last: ['Not one step back!', 'To the last man!'],
  spotted: ['Spy!', 'Agent in our lines!'],
};
const pick = a => a[Math.floor(rng() * a.length)];

class Battle {
  /**
   * o: { sandbox, title, terrain, fort, attacker: 'L'|'R', camp, L: side, R: side }
   * side: { nat, roster, doctrine, strikes, moraleBase, accBonus, ai }
   */
  constructor(o) {
    this.o = o; this.sandbox = !!o.sandbox; this.title = o.title || 'Battle';
    this.width = FIELD_W; this.height = FIELD_H; this.terrain = o.terrain || 'plains';
    this.attacker = o.attacker || 'L'; this.defender = this.attacker === 'L' ? 'R' : 'L';
    this.t = 0; this.speed = 1; this.done = false; this.over = false; this.result = null;
    this.soldiers = []; this.rags = []; this.props = []; this.bullets = []; this.shells = []; this.marks = [];
    this.parts = new Particles(); this.log = []; this.say = [];
    this.trees = []; this.houses = []; this.walls = []; this.rocks = []; this.wire = []; this.covers = [];
    this.guns = []; this.depots = []; this.bridges = []; this.river = null; this.trench = null;
    this.stats = { refused: [], sabotage: 0, ambush: 0, cmdLost: [], dodged: 0 };
    this.tries = { snipe: false, refuse: false, sabotage: false };
    this.sides = {};
    for (const k of ['L', 'R']) {
      const s = o[k];
      this.sides[k] = {
        key: k, nat: s.nat, dir: k === 'L' ? 1 : -1, doctrine: s.doctrine || 0, roster: s.roster || [],
        order: k === this.attacker ? 'advance' : 'hold', ammo: tune.ammoStart, ammoMax: tune.ammoStart,
        strikes: s.strikes || 0, moraleBase: s.moraleBase != null ? s.moraleBase : 50, acc: s.accBonus || 1,
        lost: 0, dead: [], escaped: [], start: 0, cmdDown: 0, ai: !!s.ai, strikeT: tune.enemyStrikeInterval * 0.6,
        edge: k === 'L' ? 14 : FIELD_W - 14,
      };
    }
    this.makeField();
    if (this.sandbox) { this.setup = true; this.placed = []; this.placeSide = 'L'; this.placeType = 'tac'; this.sbDoctrine = { L: 0, R: 0 }; }
    else { this.deploy('L'); this.deploy('R'); }
    this.flag = { x: this.defender === 'R' ? FIELD_W - 230 : 230, y: FIELD_H / 2, r: 120, hold: 0, side: this.defender };
    const A = this.sides[this.attacker];
    VIEW.z = 0.62; VIEW.x = FIELD_W / 2 - A.dir * 160; VIEW.y = FIELD_H / 2;
    this.camX = VIEW.x; this.camY = VIEW.y; this.zoom = VIEW.z;
  }

  // ---- The field ----------------------------------------------------------------------------
  makeField() {
    const D = this.sides[this.defender], tx = this.defender === 'R' ? FIELD_W - 470 : 470;
    const g = document.createElement('canvas'); g.width = FIELD_W; g.height = Math.ceil(FIELD_H * FLAT);
    const gc = g.getContext('2d'); this.ground = g; this.gc = gc;
    // soft ground colour, built at quarter size and scaled up
    const lw = 250, lh = Math.ceil(lw * g.height / g.width), low = document.createElement('canvas'); low.width = lw; low.height = lh;
    const lc = low.getContext('2d'), img = lc.createImageData(lw, lh), mud = this.terrain === 'town' ? 0.15 : 0;
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const n = fbm(x / 22, y / 22, 31, 3), m = fbm(x / 9 + 40, y / 9, 32, 2), i = (y * lw + x) * 4;
      const wet = clamp((m - 0.55 + mud) * 3, 0, 1);
      img.data[i] = lerp(lerp(96, 128, n), 92, wet); img.data[i + 1] = lerp(lerp(104, 122, n), 76, wet); img.data[i + 2] = lerp(lerp(58, 72, n), 52, wet); img.data[i + 3] = 255;
    }
    lc.putImageData(img, 0, 0);
    gc.imageSmoothingEnabled = true; gc.drawImage(low, 0, 0, g.width, g.height);
    for (let i = 0; i < 2600; i++) { // grass tufts and stones
      const x = rng() * g.width, y = rng() * g.height;
      gc.strokeStyle = rng() < 0.5 ? 'rgba(60,70,34,0.5)' : 'rgba(140,140,80,0.35)'; gc.lineWidth = 1;
      gc.beginPath(); gc.moveTo(x, y); gc.lineTo(x - 2, y - 4); gc.moveTo(x, y); gc.lineTo(x + 2, y - 4); gc.stroke();
    }
    // a dirt road across the field
    gc.strokeStyle = 'rgba(120,100,70,0.55)'; gc.lineWidth = 26; gc.beginPath();
    for (let x = 0; x <= FIELD_W; x += 40) { const y = (FIELD_H * 0.5 + Math.sin(x / 260) * 90) * FLAT; x ? gc.lineTo(x, y) : gc.moveTo(x, y); } gc.stroke();
    const T = this.terrain;
    // trees: a few everywhere, forests in clusters
    const tree = (x, y) => { if (Math.abs(x - tx) < 50) return; this.trees.push({ x, y, r: 16 + rng() * 10, s: Math.floor(rng() * 999), hp: 1 }); };
    for (let i = 0; i < 10; i++) tree(200 + rng() * (FIELD_W - 400), 60 + rng() * (FIELD_H - 120));
    if (T === 'forest' || T === 'plains') {
      const n = T === 'forest' ? 6 : 2;
      for (let c = 0; c < n; c++) {
        const cx = FIELD_W * (0.28 + rng() * 0.44), cy = 140 + rng() * (FIELD_H - 280), k = 7 + Math.floor(rng() * 8);
        for (let i = 0; i < k; i++) { const a = rng() * 6.28, r = Math.sqrt(rng()) * 80; tree(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8); }
      }
    }
    if (T === 'town') {
      for (let i = 0; i < 9; i++) {
        const x = FIELD_W * 0.38 + (i % 3) * 150 + rng() * 30, y = 260 + Math.floor(i / 3) * 230 + rng() * 40;
        this.houses.push({ x, y, w: 60 + rng() * 30, d: 44 + rng() * 20, h: 34 + rng() * 14, hp: 3, ruin: rng() < 0.3 });
      }
    }
    if (T === 'hills' || T === 'plains') {
      for (let i = 0; i < (T === 'hills' ? 16 : 6); i++) this.rocks.push({ x: 300 + rng() * (FIELD_W - 600), y: 80 + rng() * (FIELD_H - 160), r: 12 + rng() * 14 });
      for (let i = 0; i < 4; i++) { // hedgerows: long, low, soft cover
        const x = FIELD_W * (0.3 + rng() * 0.4), y = 150 + rng() * (FIELD_H - 380);
        this.walls.push({ x1: x, y1: y, x2: x + (rng() - 0.5) * 40, y2: y + 160 + rng() * 100, hp: 6, kind: 'hedge' });
      }
    }
    if (T === 'river') {
      const rx = y => FIELD_W * 0.47 + Math.sin(y / 170) * 34;
      this.river = { x: rx, w: 26 };
      gc.fillStyle = '#5f7f86'; gc.strokeStyle = 'rgba(40,50,40,0.6)'; gc.lineWidth = 3;
      gc.beginPath(); for (let y = 0; y <= FIELD_H; y += 20) gc.lineTo(rx(y) - 26, y * FLAT); for (let y = FIELD_H; y >= 0; y -= 20) gc.lineTo(rx(y) + 26, y * FLAT); gc.closePath(); gc.fill(); gc.stroke();
      const broken = rng() < 0.6 ? 0 : 1;
      for (const [i, by] of [[0, 320], [1, 790]]) this.bridges.push({ y: by, x: rx(by), intact: i === broken ? 0 : 1 });
    }
    // craters in no man's land
    for (let i = 0; i < 12; i++) this.crater(FIELD_W * (0.3 + rng() * 0.4), 100 + rng() * (FIELD_H - 200), 18 + rng() * 14, true);
    // the defender's trench, sandbags in front, wire further out
    this.trench = { x: tx, y0: 220, y1: FIELD_H - 220, dir: D.dir };
    gc.fillStyle = '#3b2f22'; gc.strokeStyle = '#2a2016'; gc.lineWidth = 2;
    gc.beginPath(); for (let y = 220; y <= FIELD_H - 220; y += 20) gc.lineTo(tx - 10 + Math.sin(y / 40) * 4, y * FLAT); for (let y = FIELD_H - 220; y >= 220; y -= 20) gc.lineTo(tx + 10 + Math.sin(y / 40) * 4, y * FLAT); gc.closePath(); gc.fill(); gc.stroke();
    for (let y = 240; y < FIELD_H - 220; y += 26) this.covers.push({ x: tx + Math.sin(y / 40) * 4, y, q: 0.85, nx: D.dir, trench: true });
    const front = tx + D.dir * 46;
    for (let y = 250; y < FIELD_H - 250; y += 120 + rng() * 40) this.walls.push({ x1: front, y1: y, x2: front + (rng() - 0.5) * 10, y2: y + 70, hp: 5, kind: 'sand' });
    const fort = this.o.fort;
    for (let k = 0; k < (fort ? 3 : 1); k++) { const wx = tx + D.dir * (150 + k * 70); for (let y = 200; y < FIELD_H - 200; y += 170) this.wire.push({ x1: wx, y1: y, x2: wx + (rng() - 0.5) * 30, y2: y + 110 }); }
    if (fort) this.houses.push({ x: tx - D.dir * 70, y: FIELD_H / 2, w: 70, d: 46, h: 22, hp: 8, bunker: true });
    // cover spots from everything solid
    for (const w of this.walls) this.wallCovers(w);
    for (const t of this.trees) for (let a = 0; a < 6.28; a += 2.1) this.covers.push({ x: t.x + Math.cos(a) * 16, y: t.y + Math.sin(a) * 16, q: 0.35, nx: 0, tree: t });
    for (const r of this.rocks) for (const sgn of [-1, 1]) this.covers.push({ x: r.x + sgn * (r.r + 8), y: r.y, q: 0.55, nx: -sgn, rock: r });
    for (const h of this.houses) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.covers.push({ x: h.x + a * (h.w / 2 + 9), y: h.y + b * (h.d / 2 - 4), q: h.bunker ? 0.9 : 0.7, nx: 0, house: h });
    // field guns and ammo dumps behind each line
    for (const k of ['L', 'R']) {
      const S = this.sides[k], bx = k === 'L' ? 120 : FIELD_W - 120;
      this.depots.push({ x: bx, y: FIELD_H / 2 + 200, side: k, hp: 1 });
    }
  }
  wallCovers(w) {
    const n = Math.max(2, Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / 24));
    for (let i = 0; i <= n; i++) {
      const x = lerp(w.x1, w.x2, i / n), y = lerp(w.y1, w.y2, i / n);
      for (const sgn of [-1, 1]) this.covers.push({ x: x + sgn * 11, y, q: w.kind === 'hedge' ? 0.45 : 0.7, nx: -sgn, wall: w });
    }
  }
  crater(x, y, r, quiet) {
    const g = this.gc, Y = y * FLAT;
    g.fillStyle = 'rgba(40,30,20,0.75)'; g.beginPath(); g.ellipse(x, Y, r, r * FLAT, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(130,110,80,0.6)'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, Y, r + 3, (r + 3) * FLAT, 0, 0, Math.PI * 2); g.stroke();
    if (this.covers.length < 600) this.covers.push({ x, y, q: 0.3, nx: 0, crater: true });
    if (!quiet) for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(60,45,30,0.5)'; g.beginPath(); g.arc(x + (rng() - 0.5) * r * 3, Y + (rng() - 0.5) * r * 2, 2 + rng() * 4, 0, 6.3); g.fill(); }
  }

  // ---- People on the field ------------------------------------------------------------------
  makeSoldier(rec, k, x, y) {
    const S = this.sides[k], T = TRAITS[rec.trait], rank = rankOf(rec.xp);
    const s = {
      rec, side: k, type: rec.type, x, y, vx: 0, vy: 0, face: k === 'L' ? 0 : Math.PI, alive: true,
      hp: tune.soldierHp + rank * 10, morale: clamp(S.moraleBase + rank * tune.rankMorale + (T.morale || 0), 10, 100),
      sup: 0, state: 'fight', goal: null, cover: null, cd: 1 + rng() * 2, think: rng() * 0.4, phase: rng() * 6,
      iq: iqOf(rec), rank, T, ini: initiativeOf(rec), auto: isAutonomous(rec), group: this.soldiers.filter(o => o.side === k).length % 2,
      hidden: false, revealT: 0, detected: false, crewing: null, task: null, disarray: 0, dodge: 0, melee: null,
      sayT: 0, shelled: false, ambushed: false, cmd: null, slot: 0, plant: 0, route: null, escaped: false, refuseCd: 0,
    };
    if (rec.type === 'psy') s.hidden = true;
    this.soldiers.push(s); S.start++;
    return s;
  }
  deploy(k) {
    const S = this.sides[k], rs = S.roster, atk = k === this.attacker, dir = S.dir;
    const back = x => k === 'L' ? x : FIELD_W - x;
    const tac = rs.filter(r => r.type === 'tac'), tech = rs.filter(r => r.type === 'tech'), psy = rs.filter(r => r.type === 'psy'), cmd = rs.filter(r => r.type === 'cmd');
    const nGuns = Math.min(3, Math.floor(tech.length / 2) + (tech.length % 2 && tech.length > 2 ? 0 : 0));
    for (let i = 0; i < nGuns; i++) this.guns.push({ x: back(150 + (i % 2) * 40), y: FIELD_H / 2 - 160 + i * 160, side: k, cd: 4 + i * 2, face: k === 'L' ? 0 : Math.PI, hp: 1, recoil: 0 });
    const ambushOK = S.ai && !atk && (this.terrain === 'forest' || this.terrain === 'town' || this.terrain === 'plains') && this.trees.length + this.houses.length > 8;
    let ambushers = ambushOK ? Math.floor(tac.length * 0.35) : 0;
    const spots = this.covers.filter(c => c.trench).sort((a, b) => Math.abs(a.y - FIELD_H / 2) - Math.abs(b.y - FIELD_H / 2));
    tac.forEach((r, i) => {
      let x, y;
      if (atk) { x = back(100 + (i % 3) * 34 + rng() * 20); y = 230 + (i + 0.5) / tac.length * (FIELD_H - 460) + gauss() * 10; }
      else if (ambushers > 0) {
        const hide = this.covers.filter(c => (c.tree || c.house) && dir * (c.x - this.trench.x) > 200 && dir * (c.x - this.trench.x) < 850 && !c.taken);
        const c = hide[Math.floor(rng() * hide.length)];
        if (c) { c.taken = true; const s = this.makeSoldier(r, k, c.x, c.y); s.hidden = true; s.ambush = true; s.cover = c; ambushers--; return; }
        x = this.trench.x; y = FIELD_H / 2;
      } else { const c = spots[i % spots.length]; x = c.x; y = c.y + (i >= spots.length ? 10 : 0); }
      const s = this.makeSoldier(r, k, x, y); if (!atk) s.cover = this.covers.find(c => c.trench && Math.abs(c.y - y) < 2 && Math.abs(c.x - x) < 2) || null;
    });
    cmd.forEach((r, i) => this.makeSoldier(r, k, atk ? back(70) : this.trench.x - dir * 70, FIELD_H / 2 + (i - (cmd.length - 1) / 2) * 260));
    tech.forEach((r, i) => this.makeSoldier(r, k, back(170 + rng() * 40), FIELD_H / 2 + (i - tech.length / 2) * 50));
    psy.forEach((r, i) => this.makeSoldier(r, k, back(110), (i % 2 ? 160 : FIELD_H - 160) + gauss() * 20));
    this.assignCommand(k);
  }
  assignCommand(k) { // each dependent follows the nearest commander; slots make the formation
    const mine = this.soldiers.filter(s => s.alive && s.side === k), cmds = mine.filter(s => s.type === 'cmd');
    const count = new Map(cmds.map(c => [c, 0]));
    for (const s of mine) {
      if (s.type === 'cmd' || s.type === 'psy') continue;
      let best = null, bd = 1e9; for (const c of cmds) { const d = Math.abs(c.y - s.y); if (d < bd) { bd = d; best = c; } }
      s.cmd = best; if (best) { s.slot = count.get(best); count.set(best, s.slot + 1); }
    }
    for (const c of cmds) c.followers = count.get(c);
  }
  aura(c) { return c.acting ? (tune.auraBase + (c.iq - 100) * tune.auraPerIQ) * 0.6 : tune.auraBase + (c.iq - 100) * tune.auraPerIQ; }
  inAura(s) {
    if (!s.cmd || !s.cmd.alive) return false;
    return Math.hypot(s.x - s.cmd.x, s.y - s.cmd.y) < this.aura(s.cmd);
  }
  enemyOf(k) { return k === 'L' ? 'R' : 'L'; }
  visibleTo(e, k) { // can side k see soldier e?
    if (!e.alive || e.escaped) return false;
    if (e.hidden && !e.detected) return false;
    if (e.revealT > 0) return true;
    const inTrees = this.trees.some(t => t.hp > 0 && Math.abs(t.x - e.x) < 26 && Math.abs(t.y - e.y) < 26);
    if (!inTrees) return true;
    for (const o of this.soldiers) if (o.side === k && o.alive && Math.abs(o.x - e.x) < 300 && Math.abs(o.y - e.y) < 300) return true;
    return false;
  }
  inCover(s) { return s.cover && Math.abs(s.cover.x - s.x) < 9 && Math.abs(s.cover.y - s.y) < 9; }
  danger(x, y, k) { // how deadly a spot looks to side k
    let d = 0;
    for (const e of this.soldiers) {
      if (e.side === k || !this.visibleTo(e, k) || e.sup > tune.suppressPin) continue;
      const r = Math.hypot(e.x - x, e.y - y); if (r < 360) d += e.type === 'tac' ? 1 : 0.6;
    }
    for (const m of this.marks) if (m.side !== k && Math.hypot(m.x - x, m.y - y) < 130) d += 6;
    for (const sh of this.shells) if (sh.side !== k && Math.hypot(sh.tx - x, sh.ty - y) < sh.R + 20) d += 4;
    return d;
  }
  talk(s, lines, force) {
    if (!force && (s.sayT > 0 || rng() < 0.35)) return;
    s.sayT = 3.2; this.say = this.say.filter(b => b.s !== s); this.say.push({ s, text: pick(lines), t: 2.4 });
  }
  note(msg, color) { this.log.push({ msg, t: 6, color: color || '#f3e6c4' }); if (this.log.length > 6) this.log.shift(); events.push({ type: 'battle', msg }); }

  // ---- Thinking -----------------------------------------------------------------------------
  think(s) {
    const S = this.sides[s.side], dir = S.dir, k = s.side, ek = this.enemyOf(k);
    if (s.ambush && s.hidden) return;
    const obedient = s.ini <= tune.obedientHold, creative = s.ini >= tune.initiativeDisobey;
    // shell sense: learned from surviving shellfire, sharpened by rank and IQ
    if (s.dodge <= 0) for (const sh of this.shells) {
      const tLeft = sh.T - sh.t, d = Math.hypot(sh.tx - s.x, sh.ty - s.y);
      if (tLeft < 1.3 && d < sh.R * 0.9 + 10 && !sh.seen.has(s)) {
        sh.seen.add(s);
        const sense = s.rec.learn.arty * 0.85 + s.rank * 0.08 + Math.max(0, s.iq - 100) / 250;
        if (rng() < sense) {
          const a = Math.atan2(s.y - sh.ty, s.x - sh.tx) || rng() * 6.28;
          s.goal = { x: clamp(s.x + Math.cos(a) * 80, 20, FIELD_W - 20), y: clamp(s.y + Math.sin(a) * 80, 20, FIELD_H - 20) };
          s.dodge = 1.1; s.cover = null; this.stats.dodged++; this.talk(s, SAY.incoming, true);
          if (!this.sandbox) events.push({ type: 'dodge', who: s.rec.id });
          return;
        }
      }
    }
    // morale: rout, unless orders and an obedient nature hold them
    const routAt = tune.routMorale + (s.T.rout || 0);
    if (s.state !== 'rout' && S.order !== 'retreat' && s.morale < routAt && !(obedient && s.type !== 'psy')) {
      s.state = 'rout'; this.talk(s, SAY.rout, true);
    }
    if (s.state === 'rout') {
      if (s.morale > tune.rallyMorale && (this.inAura(s) || s.auto)) { s.state = 'fight'; }
      else { s.goal = { x: S.edge, y: s.y }; s.cover = null; return; }
    }
    if (S.order === 'retreat') { s.goal = { x: S.edge, y: s.y + (rng() - 0.5) * 20 }; s.cover = null; s.state = 'retreat'; return; }
    if (s.state === 'retreat') s.state = 'fight';
    if (obedient && s.morale < routAt && rng() < 0.05) this.talk(s, SAY.last);
    // target
    s.target = this.pickTarget(s);
    // melee: close enough to touch
    if (!s.melee && s.type !== 'psy' && s.type !== 'tech') {
      for (const e of this.soldiers) {
        if (e.side === k || !e.alive || e.melee || !this.visibleTo(e, k)) continue;
        if (Math.abs(e.x - s.x) < tune.meleeRange && Math.abs(e.y - s.y) < tune.meleeRange) { s.melee = { foe: e, t: 0.7 }; e.melee = { foe: s, t: 0.7 }; s.goal = null; return; }
      }
    }
    if (s.type === 'psy') return this.thinkAgent(s, S);
    if (s.type === 'tech' && this.thinkTech(s, S)) return;
    if (s.type === 'cmd') return this.thinkCommander(s, S);
    // a dependent whose commander fell: chaos, or for the obedient, frozen waiting
    if (s.disarray > 0) {
      if (obedient) { s.goal = null; if (rng() < 0.08) this.talk(s, SAY.await); return; }
      if (rng() < 0.4) { const c = this.nearestCover(s.x + (rng() - 0.5) * 200, s.y + (rng() - 0.5) * 200, s); s.goal = c ? { x: c.x, y: c.y } : null; s.cover = c; }
      if (rng() < 0.06) this.talk(s, SAY.general);
      return;
    }
    // hothead: sometimes charges a close enemy, forgets cover
    if (s.T.charge && s.target && Math.hypot(s.target.x - s.x, s.target.y - s.y) < 170 && S.order === 'advance' && rng() < 0.25) {
      s.goal = { x: s.target.x, y: s.target.y }; s.cover = null; s.charging = 1.5; this.talk(s, SAY.charge); return;
    }
    if (S.order === 'hold') return this.thinkHold(s, S, creative);
    // advance
    const bound = Math.floor((this.t + (s.side === 'L' ? 0 : 1.6)) / tune.boundTime) % 2 === s.group;
    if (this.inCover(s) && !bound) return; // the other half moves while this half covers
    let goal;
    if (this.inAura(s) && !s.auto) goal = this.formationSpot(s);
    else goal = this.advanceSpot(s, S, obedient);
    if (!goal) return;
    // a creative soldier looks at where the order sends them and may refuse it
    if (creative && s.refuseCd <= 0) {
      const here = this.danger(goal.x, goal.y, k);
      if (here >= 5) {
        let best = null, bd = here * 0.6;
        for (const dy of [-230, 230, -130, 130]) {
          const gy = clamp(goal.y + dy, 60, FIELD_H - 60), d = this.danger(goal.x - dir * 40, gy, k);
          if (d < bd) { bd = d; best = { x: goal.x - dir * 40, y: gy }; }
        }
        s.refuseCd = 12; s.rec.disobeyed++; this.tries.refuse = true;
        this.stats.refused.push({ rec: s.rec, kind: best ? 'flank' : 'hold', side: k });
        if (best) { const c = this.nearestCover(best.x, best.y, s, 60); goal = c ? { x: c.x, y: c.y, c } : best; this.talk(s, SAY.flank, true); }
        else { const c = this.nearestCover(s.x, s.y, s, 120); goal = c ? { x: c.x, y: c.y, c } : null; this.talk(s, SAY.refuse, true); }
        if (k === 'L') this.parts.label(s.x, s.y, 'refused order', '#e9c46a');
      }
    }
    if (goal) { s.goal = { x: goal.x, y: goal.y }; s.cover = goal.c || null; }
  }
  pickTarget(s) {
    const k = s.side, range = tune.rifleRange * (s.type === 'cmd' ? 0.8 : 1);
    const sniper = s.T.sniper || (s.type === 'tac' && s.iq >= tune.autonomousIQ);
    let best = null, bs = -1e9;
    for (const e of this.soldiers) {
      if (e.side === k || !this.visibleTo(e, k)) continue;
      const d = Math.hypot(e.x - s.x, e.y - s.y); if (d > range) continue;
      let sc = -d;
      if (sniper && e.type === 'cmd') sc += 600;
      if (sniper && e.crewing) sc += 200;
      if (s.target === e) sc += 60;
      if (sc > bs) { bs = sc; best = e; }
    }
    return best;
  }
  nearestCover(x, y, s, max = 200) {
    let best = null, bd = max;
    for (const c of this.covers) {
      if (c.taken && c.taken !== s && c.taken.alive) continue;
      const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  formationSpot(s) { // a line abreast in front of the commander, ranks of ten
    const c = s.cmd, n = c.followers || 1, dir = this.sides[s.side].dir;
    const row = Math.floor(s.slot / 10), col = s.slot % 10, cols = Math.min(10, n - row * 10);
    const x = c.x + dir * (70 - row * 34), y = c.y + (col - (cols - 1) / 2) * 34;
    const cv = this.nearestCover(x, y, s, 40);
    return cv ? { x: cv.x, y: cv.y, c: cv } : { x: clamp(x, 20, FIELD_W - 20), y: clamp(y, 30, FIELD_H - 30) };
  }
  advanceSpot(s, S, obedient) { // autonomous: smart bounds; leaderless dependents: clumsy ones
    const dir = S.dir, smart = s.auto, k = s.side, goalX = this.flag.x;
    if (dir * (goalX - s.x) < 40) return this.nearestCover(s.x, s.y, s, 120) || null;
    let best = null, bs = -1e9;
    for (const c of this.covers) {
      const ahead = dir * (c.x - s.x); if (ahead < 25 || ahead > tune.boundReach) continue;
      if (c.taken && c.taken !== s && c.taken.alive) continue;
      const dy = Math.abs(c.y - s.y); if (obedient && dy > 40) continue;
      let sc = ahead * 0.12 - dy * 0.1 + c.q * 30;
      if (c.nx === -dir) sc -= 20; // that cover faces the wrong way
      if (smart) sc -= this.danger(c.x, c.y, k) * 3 * (s.iq / 100);
      else sc += (rng() - 0.5) * 30;
      if (sc > bs) { bs = sc; best = c; }
    }
    if (best) return { x: best.x, y: best.y, c: best };
    return { x: clamp(s.x + dir * tune.boundReach * 0.6, 20, FIELD_W - 20), y: s.y };
  }
  thinkHold(s, S, creative) {
    if (this.inCover(s)) {
      if (creative && s.refuseCd <= 0 && this.danger(s.x, s.y, s.side) >= 7) { // the shells are coming here: move
        const c = this.nearestCover(s.x - S.dir * 90, s.y + (rng() - 0.5) * 200, s, 180);
        if (c) { s.goal = { x: c.x, y: c.y }; s.cover = c; s.refuseCd = 10; s.rec.disobeyed++; this.stats.refused.push({ rec: s.rec, kind: 'move', side: s.side }); this.talk(s, SAY.flank, true); this.tries.refuse = true; }
      }
      return;
    }
    const c = this.nearestCover(s.x, s.y, s, 160);
    if (c) { s.goal = { x: c.x, y: c.y }; s.cover = c; }
  }
  thinkCommander(s, S) {
    const dir = S.dir;
    s.target = this.pickTarget(s);
    const fol = this.soldiers.filter(o => o.alive && o.cmd === s);
    if (S.order === 'hold') { if (!this.inCover(s)) { const c = this.nearestCover(s.x, s.y, s, 120); if (c) { s.goal = { x: c.x, y: c.y }; s.cover = c; } } return; }
    // advance the formation one step when most of it is in place and the way ahead is not a wall of fire
    s.stepT = (s.stepT || 0) - 0.25;
    const ready = fol.length === 0 || fol.filter(o => o.goal == null || Math.hypot(o.goal.x - o.x, o.goal.y - o.y) < 14).length >= fol.length * 0.6;
    const front = s.x + dir * 70, foes = this.soldiers.filter(e => e.side !== s.side && this.visibleTo(e, s.side) && Math.abs(e.x - front) < tune.rifleRange * 0.7).length;
    if (s.stepT <= 0 && ready && (foes <= 2 || s.iq > 125)) {
      s.stepT = tune.boundTime * 2;
      let gx = s.x + dir * tune.boundReach * 0.7; if (dir * (gx - (this.flag.x - dir * 60)) > 0) gx = this.flag.x - dir * 60;
      const c = this.nearestCover(gx, s.y, s, 50);
      s.goal = c ? { x: c.x, y: c.y } : { x: gx, y: s.y }; s.cover = c;
    }
  }
  thinkTech(s, S) {
    // crew a gun that needs hands
    if (!s.crewing) for (const g of this.guns) if (g.side === s.side && g.hp > 0 && (g.crew || []).filter(c => c.alive).length < 2) { g.crew = (g.crew || []).filter(c => c.alive); g.crew.push(s); s.crewing = g; break; }
    if (s.crewing) {
      const g = s.crewing; if (g.hp <= 0) { s.crewing = null; return false; }
      const i = g.crew.indexOf(s); s.goal = { x: g.x - S.dir * 16, y: g.y + (i ? 14 : -14) }; s.cover = null; return true;
    }
    // mend a broken bridge on the way
    if (s.side === this.attacker) for (const b of this.bridges) if (!b.intact && Math.abs(b.y - s.y) < 400) {
      s.goal = { x: b.x - S.dir * 34, y: b.y + (rng() - 0.5) * 16 }; s.task = b; return true;
    }
    s.task = null;
    // otherwise a second line, well behind the riflemen
    const own = this.soldiers.filter(o => o.alive && o.side === s.side && o.type === 'tac');
    const fx = own.length ? own.reduce((m, o) => S.dir > 0 ? Math.max(m, o.x) : Math.min(m, o.x), S.dir > 0 ? -1e9 : 1e9) : s.x;
    const want = fx - S.dir * 130;
    if (S.order === 'advance' && S.dir * (want - s.x) > 30) { const c = this.nearestCover(want, s.y, s, 80); s.goal = c ? { x: c.x, y: c.y } : { x: want, y: s.y }; s.cover = c; }
    else if (!this.inCover(s)) { const c = this.nearestCover(s.x, s.y, s, 120); if (c) { s.goal = { x: c.x, y: c.y }; s.cover = c; } }
    return true;
  }
  thinkAgent(s, S) {
    const k = s.side, ek = this.enemyOf(k), dir = S.dir;
    if (s.detected) { // blown: run home
      s.goal = { x: S.edge, y: s.y }; s.target = this.pickTarget(s); return;
    }
    if (!s.route) {
      const fy = s.y < FIELD_H / 2 ? 70 : FIELD_H - 70, ex = this.trench ? this.trench.x : FIELD_W / 2;
      const deep = k === this.attacker ? ex + dir * 160 : (k === 'L' ? 1700 : 300);
      s.route = [{ x: FIELD_W / 2, y: fy }, { x: deep, y: fy }];
    }
    // next sabotage target: a gun, then the ammo dump
    const tgt = this.guns.find(g => g.side === ek && g.hp > 0 && !g.planted) || this.depots.find(d => d.side === ek && d.hp > 0 && !d.planted);
    if (s.route.length) { const w = s.route[0]; if (Math.hypot(w.x - s.x, w.y - s.y) < 20) s.route.shift(); else { s.goal = { x: w.x, y: w.y }; return; } }
    if (tgt) {
      const d = Math.hypot(tgt.x - s.x, tgt.y - s.y);
      if (d < 22) { s.goal = null; s.plant += 0.25; if (s.plant >= tune.sabotageTime) { s.plant = 0; tgt.planted = true; this.sabotage(s, tgt); } }
      else s.goal = { x: tgt.x - dir * 10, y: tgt.y + 10 };
      return;
    }
    // nothing left to blow up: walk among the enemy, breaking their nerve
    const foe = this.soldiers.filter(e => e.side === ek && e.alive).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
    if (foe) s.goal = { x: foe.x - dir * 90, y: foe.y + 40 };
  }
  sabotage(s, tgt) {
    this.stats.sabotage++; this.tries.sabotage = true;
    this.explode(tgt.x, tgt.y, 60, s.side, true);
    tgt.hp = 0;
    const own = s.side === 'L', E = this.sides[this.enemyOf(s.side)];
    if (tgt.ammo === undefined && this.depots.includes(tgt)) { E.ammo *= 0.35; this.note(`${own ? 'Our' : 'An enemy'} agent blew the ${own ? 'enemy' : 'our'} ammo dump!`, own ? '#bfe3a0' : '#f0a090'); }
    else this.note(`${own ? recLabel(s.rec) + ' sabotaged an enemy gun!' : 'Sabotage! One of our guns is gone.'}`, own ? '#bfe3a0' : '#f0a090');
    s.rec.xp += 1;
  }

  // ---- Moving, every step -------------------------------------------------------------------
  move(s, dt) {
    const S = this.sides[s.side];
    s.sayT -= dt; s.refuseCd -= dt; s.revealT -= dt; if (s.dodge > 0) s.dodge -= dt; if (s.charging > 0) s.charging -= dt;
    if (s.disarray > 0) s.disarray -= dt;
    // suppression fades, morale mends in cover and inside an aura, cheerful friends help
    s.sup = Math.max(0, s.sup - tune.suppressDecay * dt);
    let regen = this.inCover(s) && s.sup < tune.suppressPin ? tune.moraleRegen : 0;
    if (this.inAura(s)) regen += tune.auraMorale;
    if (regen) s.morale = Math.min(100, s.morale + regen * dt);
    if (s.melee) {
      s.melee.t -= dt; s.face = Math.atan2(s.melee.foe.y - s.y, s.melee.foe.x - s.x);
      if (!s.melee.foe.alive) s.melee = null;
      else if (s.melee.t <= 0 && s.rec.id < s.melee.foe.rec.id) this.resolveMelee(s, s.melee.foe);
      return;
    }
    if (s.ambush && s.hidden) { // lying in wait until the enemy is close
      for (const e of this.soldiers) if (e.side !== s.side && e.alive && Math.hypot(e.x - s.x, e.y - s.y) < 210) { this.springAmbush(s); break; }
      return;
    }
    const g = s.goal;
    if (g) {
      const dx = g.x - s.x, dy = g.y - s.y, d = Math.hypot(dx, dy);
      if (d > 3) {
        const run = s.state === 'rout' || s.state === 'retreat' || s.dodge > 0 || s.charging > 0 || s.type === 'cmd' && d > 120;
        let sp = (run ? tune.runSpeed : tune.walkSpeed) * (1 + s.rank * 0.05);
        if (s.type === 'tech' && !run) sp *= 0.9;
        if (s.sup > tune.suppressPin * 0.6 && !run) sp *= 0.6;
        if (s.disarray > 0) sp *= 0.7;
        sp *= this.slowAt(s.x, s.y);
        const m = Math.min(d, sp * dt);
        s.vx = dx / d * sp; s.vy = dy / d * sp; s.x += dx / d * m; s.y += dy / d * m; s.phase += dt * (run ? 12 : 8);
        s.face = Math.atan2(dy, dx);
        s.moving = true;
      } else { s.moving = false; s.vx = s.vy = 0; if (s.cover && this.inCover(s)) s.cover.taken = s; }
    } else { s.moving = false; s.vx = s.vy = 0; }
    if (s.target && !s.moving) s.face = Math.atan2(s.target.y - s.y, s.target.x - s.x);
    // the edge of the field: those who run off it live to fight another day
    if ((s.state === 'rout' || s.state === 'retreat' || s.detected) && Math.abs(s.x - S.edge) < 6) { s.escaped = true; s.alive = false; S.escaped.push(s.rec); }
    // repair work on a bridge
    if (s.task && s.task.intact === 0 && Math.hypot(s.task.x - S.dir * 34 - s.x, s.task.y - s.y) < 22) {
      s.task.progress = (s.task.progress || 0) + tune.repairRate * dt * (s.iq / 100);
      s.working = true;
      if (s.task.progress >= 1) { s.task.intact = 1; this.note(`${s.side === 'L' ? recLabel(s.rec) + ' repaired the bridge' : 'The enemy repaired a bridge'}`, '#bfe3a0'); s.rec.xp += 1; s.task = null; }
    } else s.working = !!(s.crewing && !s.moving);
    // agents: discovered by sharp eyes nearby; otherwise their whispers break enemy nerve
    if (s.type === 'psy' && s.hidden && !s.detected) {
      let near = 0;
      for (const e of this.soldiers) {
        if (e.side === s.side || !e.alive) continue;
        const d = Math.hypot(e.x - s.x, e.y - s.y);
        if (d < (e.iq > 110 ? 130 : 90) && rng() < tune.agentDetect * dt * clamp(1 + (e.iq - s.iq) / 60, 0.2, 3)) { this.detect(s, e); break; }
        if (d < 170) { near++; e.morale -= tune.agentDrain * (s.iq / 100) * dt; }
      }
      if (near >= 2 && rng() < dt * 2) this.parts.add('leaflet', s.x + (rng() - 0.5) * 60, s.y + (rng() - 0.5) * 60, 60, (rng() - 0.5) * 20, (rng() - 0.5) * 20, 0, 6, 3);
    }
  }
  slowAt(x, y) {
    if (this.river) {
      const rx = this.river.x(y);
      if (Math.abs(x - rx) < 30) { for (const b of this.bridges) if (b.intact && Math.abs(b.y - y) < 26) return 1; return 0.35; }
    }
    for (const w of this.wire) if (segDist(x, y, w.x1, w.y1, w.x2, w.y2) < 14) return 0.4;
    return 1;
  }
  detect(s, by) {
    s.detected = true; s.hidden = false; s.revealT = 99;
    this.talk(by, SAY.spotted, true); this.parts.label(s.x, s.y, 'SPY!', '#f0a090');
    this.note(s.side === 'L' ? `${recLabel(s.rec)}, our agent, has been spotted!` : 'We caught an enemy agent!', s.side === 'L' ? '#f0a090' : '#bfe3a0');
  }
  springAmbush(s) {
    const k = s.side, ek = this.enemyOf(k);
    const all = this.soldiers.filter(o => o.side === k && o.ambush && o.hidden);
    for (const o of all) { o.hidden = false; o.ambush = false; o.revealT = 3; }
    this.stats.ambush++;
    this.note(k === 'R' ? 'AMBUSH! The enemy was hiding in cover!' : 'Our ambush is sprung!', '#f0a090');
    for (const e of this.soldiers) {
      if (e.side !== ek || !e.alive || Math.hypot(e.x - s.x, e.y - s.y) > 380) continue;
      e.ambushed = true;
      if (e.rec.learn.ambush >= 0.5 || e.rank === 2) { // they have seen this before
        const c = this.nearestCover(e.x, e.y, e, 90); if (c) { e.goal = { x: c.x, y: c.y }; e.cover = c; }
        this.talk(e, SAY.ambushCalm);
      } else { e.morale -= tune.ambushShock * (e.T.grim ? 0.5 : 1); e.sup += 60; this.talk(e, SAY.ambush); }
    }
  }
  resolveMelee(a, b) {
    const sc = s => s.iq + s.rank * 15 + (s.T.morale || 0) + (s.type === 'tac' ? 10 : 0) + rng() * 45;
    const [w, l] = sc(a) >= sc(b) ? [a, b] : [b, a];
    a.melee = b.melee = null;
    this.kill(l, w, [Math.cos(w.face) * 120, Math.sin(w.face) * 120, 60]);
    sfx.thump();
  }

  // ---- Shooting -----------------------------------------------------------------------------
  fire(s, dt) {
    s.cd -= dt;
    const t = s.target; if (!t || !t.alive || s.melee || s.state === 'rout' || s.state === 'retreat' || s.dodge > 0) return;
    if (s.type === 'psy' && !s.detected) return; // agents never give themselves away
    if (s.ambush && s.hidden) return;
    if (s.crewing || s.working) return;
    const pin = tune.suppressPin * (1 + tune.rankNerve * s.rank + (s.T.nerve || 0));
    if (s.sup > pin && !s.T.charge) return;
    if (s.cd > 0) return;
    const S = this.sides[s.side];
    const d = Math.hypot(t.x - s.x, t.y - s.y); if (d > tune.rifleRange * 1.05) return;
    let spread = tune.rifleSpread * (1 - tune.rankAccuracy * s.rank) * (1 - (s.T.acc || 0)) / S.acc;
    if (s.type === 'tac' || s.type === 'cmd') spread *= clamp(1 - (s.iq - 100) * tune.iqAccuracy, 0.4, 1.4);
    if (s.type === 'tech' || s.type === 'psy') spread /= tune.techFightPenalty;
    if (s.moving) spread *= 2;
    spread *= 1 + s.sup / 70;
    if (!s.auto && s.type !== 'cmd') spread *= this.inAura(s) ? 1 - tune.auraAccuracy : 1 + tune.leaderlessPenalty;
    if (s.disarray > 0) spread *= 1.8;
    if ((s.T.sniper || s.iq >= tune.autonomousIQ) && t.type === 'cmd') spread *= 0.6;
    const a = Math.atan2(t.y - s.y, t.x - s.x) + gauss() * spread;
    const sp = tune.bulletSpeed;
    this.bullets.push({ x: s.x + Math.cos(a) * 10, y: s.y + Math.sin(a) * 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, side: s.side, from: s, life: tune.rifleRange * 1.2 / sp, dmg: tune.rifleDamage, z: 20 });
    s.face = Math.atan2(t.y - s.y, t.x - s.x); s.revealT = 2;
    const cool = tune.rifleCooldown * (1 - s.rank * 0.06) * (s.type === 'cmd' ? 1.8 : 1) * (0.8 + rng() * 0.4);
    s.cd = S.ammo > 0 ? cool : cool * 3;
    S.ammo = Math.max(0, S.ammo - this.ammoUse(s.side));
    this.parts.add('flash', s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 20, 20, 0, 0, 0, 0.06, 4);
    this.parts.add('casing', s.x, s.y, 18, (rng() - 0.5) * 60, (rng() - 0.5) * 60, 60, 1.5, 1);
    sfx.shot(clamp(1.2 - Math.abs(s.x - VIEW.x) / 900, 0.1, 1) * 0.6);
  }
  ammoUse(k) {
    let tech = 0; for (const o of this.soldiers) if (o.side === k && o.alive && o.type === 'tech') tech++;
    return Math.max(tune.ammoSaveMin, 1 - tune.ammoSaveTech * tech);
  }
  updateBullets(dt) {
    for (const b of this.bullets) {
      const x0 = b.x, y0 = b.y; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      // walls and houses stop bullets that cross them (unless the shooter is leaning on that wall)
      for (const w of this.walls) {
        if (w.hp <= 0) continue;
        if (segHit(x0, y0, b.x, b.y, w.x1, w.y1, w.x2, w.y2) && segDist(b.from.x, b.from.y, w.x1, w.y1, w.x2, w.y2) > 18 && rng() < (w.kind === 'hedge' ? 0.4 : 0.75)) {
          b.life = 0; this.parts.add('dust', b.x, b.y, 8, 0, 0, 10, 0.5, 4); w.hp -= 0.05; break;
        }
      }
      if (b.life <= 0) continue;
      for (const h of this.houses) if (Math.abs(b.x - h.x) < h.w / 2 && Math.abs(b.y - h.y) < h.d / 2) { b.life = 0; this.parts.add('dust', b.x, b.y, 15, 0, 0, 10, 0.5, 3); break; }
      if (b.life <= 0) continue;
      for (const s of this.soldiers) {
        if (!s.alive || s.side === b.side) continue;
        const d = segDist(s.x, s.y, x0, y0, b.x, b.y);
        if (d < 26) s.sup += tune.suppressNearMiss * dt * 8 * (1 - (s.T.nerve || 0) * 0.5);
        if (d > (this.stance(s) === 'prone' ? 5 : 7)) continue;
        if (s.hidden && !s.detected && !s.ambush) continue; // nobody aims at a man they cannot see
        const c = this.inCover(s) ? s.cover : null;
        if (c && (c.nx === 0 || c.nx === -Math.sign(b.vx)) && rng() < c.q + (this.stance(s) === 'prone' ? 0.08 : 0)) {
          b.life = 0; this.parts.add('dust', s.x, s.y, 10, 0, 0, 12, 0.5, 4); s.sup += 10; break;
        }
        b.life = 0; s.hp -= b.dmg * (0.8 + rng() * 0.4);
        this.parts.add('spark', s.x, s.y, 18, (rng() - 0.5) * 50, (rng() - 0.5) * 50, 60, 0.3, 2);
        if (s.hp <= 0) this.kill(s, b.from, [b.vx * 0.08, b.vy * 0.08, 50]);
        else s.sup += 30;
        break;
      }
    }
    this.bullets = this.bullets.filter(b => b.life > 0);
  }

  // ---- Death, rank, command -----------------------------------------------------------------
  kill(s, by, v) {
    if (!s.alive) return;
    s.alive = false; s.melee = null;
    const S = this.sides[s.side];
    S.lost++; S.dead.push(s.rec);
    const p = pose3(s.x, s.y, s.face, this.poseOf(s));
    const look = { nat: S.nat, type: s.type, rank: s.rank, face: s.face };
    this.rags.push(new Ragdoll(p.J, v, look, this));
    if (p.gun) this.props.push(new Prop(p.gun[0], p.gun[1], [v[0] * 0.8, v[1] * 0.8, v[2] * 0.9 + 40], 'gun', '#5a4a3a', this));
    if (v[2] > 150 && s.type !== 'psy') this.props.push(new Prop(p.J[0], [p.J[0][0] + 2, p.J[0][1], p.J[0][2] + 2], [v[0] * 1.2, v[1] * 1.2, v[2] * 1.3], 'helmet', NATIONS[S.nat].helmet, this));
    if (this.rags.length > tune.maxCorpses) { const r = this.rags.find(r => !r.fading); if (r) r.fading = true; }
    if (by && by.alive && by.side !== s.side) this.giveXp(by, 1, true);
    for (const o of this.soldiers) {
      if (!o.alive || o.side !== s.side || o.T.grim) continue;
      if (Math.hypot(o.x - s.x, o.y - s.y) < 150) o.morale -= tune.moraleFriendDied * (s.rank + 1) * 0.7;
    }
    if (s.type === 'cmd') this.commanderDown(s, by);
    else if (s.side === 'L' && s.rank === 2) this.note(`${recLabel(s.rec)} (${TRAITS[s.rec.trait].name}, Elite) has fallen`, '#f0a090');
  }
  giveXp(s, n, kill) {
    const before = rankOf(s.rec.xp);
    s.rec.xp += n; if (kill) s.rec.kills++;
    const r = rankOf(s.rec.xp);
    if (r > before) {
      s.rank = r; s.iq = iqOf(s.rec); s.auto = isAutonomous(s.rec);
      this.parts.label(s.x, s.y, `${RANK_NAMES[r]}!`, PAL.gold);
      if (s.side === 'L') this.note(`${s.rec.first} ${s.rec.last} promoted to ${RANK_NAMES[r]} in the field`, '#e9c46a');
    }
  }
  commanderDown(c, by) {
    const k = c.side, own = k === 'L', S = this.sides[k];
    this.stats.cmdLost.push({ rec: c.rec, side: k });
    if (by && by.side !== k && (by.T.sniper || by.iq >= tune.autonomousIQ)) this.tries.snipe = true;
    if (own) this.tries.snipe = this.tries.snipe || this.sandbox;
    this.note(own ? `General ${c.rec.last} is down! The formation is breaking!` : `Enemy commander ${c.rec.last} killed! Their line is in chaos!`, own ? '#f0a090' : '#bfe3a0');
    this.parts.label(c.x, c.y, 'COMMANDER DOWN', '#f0a090');
    const other = this.soldiers.find(o => o.alive && o.side === k && o.type === 'cmd');
    for (const o of this.soldiers) {
      if (!o.alive || o.side !== k || o.cmd !== c) continue;
      o.cmd = other || null;
      if (o.auto || other) continue;
      o.disarray = tune.disarrayTime * (o.ini <= tune.obedientHold ? 1.4 : 1) * (o.rec.learn.ambush > 0.5 ? 0.7 : 1);
      o.morale -= tune.commanderDownMorale * (o.T.grim ? 0.5 : 1);
      if (rng() < 0.4) this.talk(o, SAY.general, true);
    }
    // after the chaos, the sharpest survivor takes charge, with a smaller aura
    S.actingT = tune.disarrayTime;
  }
  acting(k) {
    const S = this.sides[k]; S.actingT = 0;
    if (this.soldiers.some(o => o.alive && o.side === k && o.type === 'cmd')) return;
    const cands = this.soldiers.filter(o => o.alive && o.side === k && o.type === 'tac' && o.iq >= 108).sort((a, b) => b.iq - a.iq);
    const n = cands[0]; if (!n) return;
    n.type = 'cmd'; n.acting = true; n.auto = true;
    for (const o of this.soldiers) if (o.alive && o.side === k && o !== n && o.type !== 'psy') o.cmd = n;
    let i = 0; for (const o of this.soldiers) if (o.cmd === n) o.slot = i++; n.followers = i;
    this.note(`${recLabel(n.rec)} takes command${k === 'L' ? ' (acting, smaller aura)' : ' of the enemy'}`, k === 'L' ? '#e9c46a' : '#f3e6c4');
  }

  // ---- Shells: field guns, presidential strikes, sabotage -----------------------------------
  shell(x0, y0, tx, ty, T, side, R, whistle) {
    this.shells.push({ x0, y0, tx, ty, t: 0, T, side, R, seen: new Set() });
    if (whistle) sfx.whistle();
  }
  strike(x, y, k, free) {
    const S = this.sides[k];
    if (!free) { if (S.strikes <= 0) return false; S.strikes--; }
    this.marks.push({ x, y, side: k, t: tune.strikeDelay + 0.3 * tune.strikeShells });
    for (let i = 0; i < tune.strikeShells; i++) {
      const a = rng() * 6.28, r = Math.sqrt(rng()) * tune.strikeSpread;
      this.shell(S.edge - S.dir * 200, y, x + Math.cos(a) * r, y + Math.sin(a) * r, tune.strikeDelay + i * 0.3, k, tune.shellRadius, i === 0);
    }
    if (k === 'L') this.note('Artillery strike ordered', '#e9c46a'); else this.note('Enemy artillery incoming!', '#f0a090');
    return true;
  }
  densest(k) { // the best spot to shell side k's soldiers that the other side can see
    let best = null, bn = 0; const ek = this.enemyOf(k);
    for (const s of this.soldiers) {
      if (s.side !== k || !this.visibleTo(s, ek)) continue;
      let n = 0; for (const o of this.soldiers) if (o.side === k && o.alive && Math.abs(o.x - s.x) < 90 && Math.abs(o.y - s.y) < 90) n++;
      if (n > bn) { bn = n; best = s; }
    }
    return best ? { x: best.x, y: best.y, n: bn } : null;
  }
  updateGuns(dt) {
    for (const g of this.guns) {
      if (g.hp <= 0) continue;
      g.recoil = Math.max(0, g.recoil - dt * 3);
      const crew = (g.crew || []).filter(c => c.alive && !c.moving && Math.hypot(c.x - g.x, c.y - g.y) < 30);
      if (!crew.length) continue;
      g.cd -= dt * (crew.length >= 2 ? 1 : 0.5);
      if (g.cd > 0) continue;
      const tgt = this.densest(this.enemyOf(g.side));
      if (!tgt || Math.hypot(tgt.x - g.x, tgt.y - g.y) > tune.gunRange) { g.cd = 1; continue; }
      const iq = crew.reduce((a, c) => a + c.iq, 0) / crew.length;
      const err = tune.gunError * Math.pow(100 / iq, 1.4) * (crew.length >= 2 ? 1 : 1.3) * (1 - crew[0].rank * 0.12);
      const a = rng() * 6.28, r = Math.abs(gauss()) * err;
      const d = Math.hypot(tgt.x - g.x, tgt.y - g.y);
      g.face = Math.atan2(tgt.y - g.y, tgt.x - g.x); g.recoil = 1;
      this.shell(g.x, g.y, tgt.x + Math.cos(a) * r, tgt.y + Math.sin(a) * r, 1.2 + d / 900, g.side, tune.shellRadius * 0.85, false);
      this.parts.add('flash', g.x + Math.cos(g.face) * 26, g.y + Math.sin(g.face) * 26, 12, 0, 0, 0, 0.1, 10);
      for (let i = 0; i < 4; i++) this.parts.add('smoke', g.x + Math.cos(g.face) * 26, g.y + Math.sin(g.face) * 26, 14, (rng() - 0.5) * 20, (rng() - 0.5) * 20, 18, 2, 6);
      sfx.boom(0.35);
      g.cd = tune.gunCooldown * (0.85 + rng() * 0.3);
    }
  }
  updateShells(dt) {
    for (const sh of this.shells) { sh.t += dt; if (sh.t >= sh.T) { sh.done = true; this.explode(sh.tx, sh.ty, sh.R, sh.side); } }
    this.shells = this.shells.filter(s => !s.done);
    for (const m of this.marks) m.t -= dt; this.marks = this.marks.filter(m => m.t > 0);
  }
  explode(x, y, R, side, small) {
    this.crater(x, y, R * (small ? 0.2 : 0.28));
    this.parts.add('flash', x, y, 10, 0, 0, 0, 0.18, R * 0.45);
    this.parts.add('ring', x, y, 0, 0, 0, 0, 0.45, R);
    for (let i = 0; i < 10; i++) this.parts.add('smoke', x + (rng() - 0.5) * R * 0.5, y + (rng() - 0.5) * R * 0.5, 10 + rng() * 30, (rng() - 0.5) * 30, (rng() - 0.5) * 30, 20 + rng() * 30, 2.5 + rng() * 2, 10 + rng() * 12);
    for (let i = 0; i < 18; i++) { const a = rng() * 6.28, v = 80 + rng() * 220; this.parts.add('dirt', x, y, 4, Math.cos(a) * v, Math.sin(a) * v, 150 + rng() * 300, 2, 2 + rng() * 3); }
    for (let i = 0; i < 4; i++) this.parts.add('fire', x + (rng() - 0.5) * 20, y + (rng() - 0.5) * 20, 6, 0, 0, 30, 0.5, 10);
    sfx.boom(clamp(1.2 - Math.abs(x - VIEW.x) / 1400, 0.25, 1));
    for (const s of this.soldiers) {
      if (!s.alive) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < R * 1.6) s.shelled = true;
      if (d > R) continue;
      const f = 1 - d / R;
      const st = this.stance(s);
      const shield = this.inCover(s) && s.cover.trench ? 0.4 : this.inCover(s) ? 0.6 : st === 'prone' ? 0.75 : 1;
      s.sup += 90 * f;
      if (s.hidden && !s.detected && s.type === 'psy') { s.detected = true; s.hidden = false; }
      if (d < R * 0.35 * shield + 6 || (s.hp -= 170 * f * shield) <= 0) {
        const a = Math.atan2(s.y - y, s.x - x) || rng() * 6.28, k = 0.4 + f;
        this.kill(s, null, [Math.cos(a) * tune.blastPush * k, Math.sin(a) * tune.blastPush * k, tune.blastLift * k]);
      }
    }
    for (const r of this.rags) { const d = Math.hypot(r.x - x, r.y - y); if (d < R) { const f = 1 - d / R; r.push(x, y, tune.blastPush * f, tune.blastLift * f * 0.8); } }
    for (const w of this.walls) if (w.hp > 0 && segDist(x, y, w.x1, w.y1, w.x2, w.y2) < R * 0.5) { w.hp -= 3; if (w.hp <= 0) this.breakWall(w); }
    for (const b of this.bridges) if (b.intact && Math.hypot(b.x - x, b.y - y) < R * 0.7) { b.intact = 0; b.progress = 0; this.note('A bridge is down!', '#f3e6c4'); }
    for (const g of this.guns) if (g.hp > 0 && Math.hypot(g.x - x, g.y - y) < R * 0.45) { g.hp = 0; this.note(g.side === 'L' ? 'One of our field guns is destroyed' : 'Enemy field gun destroyed!', g.side === 'L' ? '#f0a090' : '#bfe3a0'); }
    for (const t of this.trees) if (t.hp > 0 && Math.hypot(t.x - x, t.y - y) < R * 0.4) { t.hp = 0; this.covers = this.covers.filter(c => c.tree !== t); }
    for (const h of this.houses) if (!h.ruin && Math.hypot(h.x - x, h.y - y) < R * 0.6 && (h.hp -= 1) <= 0) h.ruin = true;
  }
  breakWall(w) {
    this.covers = this.covers.filter(c => c.wall !== w);
    for (let i = 0; i < 10; i++) this.parts.add('chunk', lerp(w.x1, w.x2, rng()), lerp(w.y1, w.y2, rng()), 6, (rng() - 0.5) * 160, (rng() - 0.5) * 160, 150 + rng() * 150, 3, 3 + rng() * 3, '#b9a274');
    this.note(w.kind === 'hedge' ? 'A hedgerow is blown apart' : 'Sandbag wall destroyed', '#f3e6c4');
  }

  // ---- Reinforcements bought from the treasury ----------------------------------------------
  reinforce(type) {
    const camp = this.o.camp; if (!camp || this.over) return;
    const cost = type === 'tac' ? tune.costReinfTac : type === 'tech' ? tune.costReinfTech : tune.costReinfPsy;
    if (camp.money < cost) { this.note('Not enough money in the treasury', '#f0a090'); return; }
    camp.money -= cost; camp.ledger.spentBattle = (camp.ledger.spentBattle || 0) + cost;
    const n = type === 'tac' ? 3 : type === 'tech' ? 2 : 1, S = this.sides.L;
    for (let i = 0; i < n; i++) {
      const r = makePerson(S.nat, type, { doctrine: S.doctrine, iqBase: camp.recruitIQ() });
      S.roster.push(r);
      const s = this.makeSoldier(r, 'L', 30 + i * 20, FIELD_H / 2 + (i - 1) * 60 + gauss() * 30);
      s.cmd = this.soldiers.find(o => o.alive && o.side === 'L' && o.type === 'cmd') || null;
      if (s.cmd) s.slot = s.cmd.followers++;
    }
    this.note(`Reinforcements: ${n} ${IQ_TYPES[type].name}`, '#bfe3a0'); sfx.stamp();
  }

  // ---- The loop -----------------------------------------------------------------------------
  update(dt) {
    if (this.sandbox && this.setup) { this.sandboxInput(); this.camera(dt); return; }
    if (this.over) {
      this.camera(dt);
      if (pressed('Enter') || pressed('Space') || (mouse.clicked && UI.click())) this.done = !this.sandbox || this.done;
      if (this.sandbox && (pressed('KeyR') || pressed('Enter'))) this.resetSandbox();
      this.parts.update(dt); for (const r of this.rags) r.update();
      return;
    }
    this.input(); this.camera(dt);
    const n = this.speed;
    for (let i = 0; i < n; i++) this.sim(dt);
  }
  input() {
    if (UI.click()) return;
    const L = this.sides.L;
    if (pressed('KeyQ')) this.order('advance');
    if (pressed('KeyW')) this.order('hold');
    if (pressed('KeyX')) this.order('retreat');
    if (pressed('KeyT')) this.speed = this.speed >= 4 ? 1 : this.speed * 2;
    if (!this.sandbox) { if (pressed('Digit1')) this.reinforce('tac'); if (pressed('Digit2')) this.reinforce('tech'); if (pressed('Digit3')) this.reinforce('psy'); }
    if (pressed('KeyF')) { const d = this.densest('R'); if (d) this.strike(d.x, d.y, 'L', this.sandbox); else this.note('No enemy in sight to shell', '#f3e6c4'); }
    if (pressed('KeyC')) { const c = this.soldiers.find(o => o.alive && o.side === 'L' && o.type === 'cmd'); if (c) { this.camX = c.x; this.camY = c.y; } }
    if (mouse.clicked && mouse.y > 64 && mouse.y < H - 62) {
      const [x, y] = toWorld(mouse.x, mouse.y);
      if (x > 0 && x < FIELD_W && y > 0 && y < FIELD_H) { if (!this.strike(x, y, 'L', this.sandbox)) this.note('No artillery left. Readiness sets the number of strikes.', '#f3e6c4'); }
    }
  }
  order(o) {
    const L = this.sides.L; if (L.order === o) return;
    L.order = o; sfx.click();
    this.note(o === 'advance' ? 'Order: ADVANCE' : o === 'hold' ? 'Order: HOLD' : 'Order: RETREAT', '#e9c46a');
    for (const s of this.soldiers) if (s.side === 'L' && s.alive) { s.think = rng() * 0.3; if (o !== 'retreat' && s.state === 'retreat') s.state = 'fight'; }
  }
  camera(dt) {
    const sp = tune.camPanSpeed * dt / this.zoom;
    if (down.has('ArrowLeft') || down.has('KeyA')) this.camX -= sp;
    if (down.has('ArrowRight') || down.has('KeyD')) this.camX += sp;
    if (down.has('ArrowUp')) this.camY -= sp; if (down.has('ArrowDown')) this.camY += sp;
    if (mouse.dragging) { this.camX -= mouse.dragDX / this.zoom; this.camY -= mouse.dragDY / this.zoom / FLAT; }
    if (mouse.wheel) this.zoom = clamp(this.zoom * (mouse.wheel > 0 ? 0.9 : 1.1), 0.45, 2.2);
    if (pressed('Equal') || pressed('NumpadAdd')) this.zoom = clamp(this.zoom * 1.2, 0.45, 2.2);
    if (pressed('Minus') || pressed('NumpadSubtract')) this.zoom = clamp(this.zoom / 1.2, 0.45, 2.2);
    const hw = W / 2 / this.zoom, hh = H / 2 / this.zoom / FLAT;
    this.camX = clamp(this.camX, Math.min(hw - 60, FIELD_W / 2), Math.max(FIELD_W - hw + 60, FIELD_W / 2));
    this.camY = clamp(this.camY, Math.min(hh - 80, FIELD_H / 2), Math.max(FIELD_H - hh + 80, FIELD_H / 2));
    VIEW.x = this.camX; VIEW.y = this.camY; VIEW.z = this.zoom;
  }
  sim(dt) {
    this.t += dt;
    const L = this.sides.L, R = this.sides.R;
    // the AI side: attackers press on until they are broken
    const rAlive = this.soldiers.filter(s => s.side === 'R' && s.alive).length;
    if (R.ai || this.sandbox) {
      if (rAlive < R.start * 0.3 && this.attacker === 'R' && R.order !== 'retreat') { R.order = 'retreat'; this.note('The enemy is retreating!', '#bfe3a0'); }
      if ((R.ai || this.sandbox && false) && R.strikes > 0 && (R.strikeT -= dt) <= 0) { R.strikeT = tune.enemyStrikeInterval; const d = this.densest('L'); if (d && d.n >= 2) { const e = 40 + rng() * 60, a = rng() * 6.28; this.strike(d.x + Math.cos(a) * e, d.y + Math.sin(a) * e, 'R'); } }
    }
    for (const k of ['L', 'R']) { const S = this.sides[k]; if (S.actingT > 0 && (S.actingT -= dt) <= 0) this.acting(k); }
    for (const s of this.soldiers) {
      if (!s.alive) continue;
      if ((s.think -= dt) <= 0) { s.think = (s.auto || this.inAura(s) ? 0.25 : 0.25 * (1 + tune.leaderlessPenalty * 2)) * (s.disarray > 0 ? 2 : 1); this.think(s); }
      this.move(s, dt);
      this.fire(s, dt);
    }
    // keep people from standing inside each other
    const live = this.soldiers.filter(s => s.alive);
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j], dx = b.x - a.x, dy = b.y - a.y;
      if (Math.abs(dx) > 12 || Math.abs(dy) > 12) continue;
      const d = Math.hypot(dx, dy) || 0.1; if (d < 11) { const k = (11 - d) / d * 0.25; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
    }
    this.updateBullets(dt); this.updateShells(dt); this.updateGuns(dt);
    for (const r of this.rags) r.update(); this.rags = this.rags.filter(r => r.alpha > 0);
    for (const p of this.props) p.update(); this.props = this.props.filter(p => p.life > 0);
    this.parts.update(dt);
    for (const l of this.log) l.t -= dt; for (const b of this.say) b.t -= dt; this.say = this.say.filter(b => b.t > 0 && b.s.alive);
    this.checkEnd(dt);
  }
  checkEnd(dt) {
    const A = this.attacker, D = this.defender;
    const onField = k => this.soldiers.filter(s => s.side === k && s.alive && !s.escaped && s.state !== 'rout').length;
    const f = this.flag;
    let a = 0, d = 0;
    for (const s of this.soldiers) {
      if (!s.alive || s.state === 'rout' || s.state === 'retreat') continue;
      const r = Math.hypot(s.x - f.x, s.y - f.y);
      if (s.side === A && r < f.r) a++;
      if (s.side === D && r < f.r + 80 && !(s.hidden && s.type === 'psy')) d++;
    }
    f.hold = a > 0 && d === 0 ? f.hold + dt : Math.max(0, f.hold - dt * 0.5);
    let winner = null, why = '';
    if (f.hold >= tune.holdToWin) { winner = A; why = 'The flag is taken'; }
    else if (onField(D) === 0) { winner = A; why = 'The defenders are beaten'; }
    else if (onField(A) === 0) { winner = D; why = 'The attack is broken'; }
    else if (this.t >= tune.battleMaxTime) { winner = D; why = 'Time is up: the defender holds'; }
    if (winner) this.finish(winner, why);
  }
  finish(winner, why) {
    this.over = true; this.speed = 1;
    const L = this.sides.L, R = this.sides.R, won = winner === 'L';
    const surv = k => this.soldiers.filter(s => s.side === k && (s.alive || s.escaped));
    const lessons = { arty: 0, ambush: 0 }, promos = [];
    for (const s of surv('L').concat(surv('R'))) {
      const r = s.rec, before = rankOf(r.xp);
      r.battles++; r.xp += 1 + (s.side === winner ? 1 : 0);
      if (s.shelled) { r.learn.arty = Math.min(1, r.learn.arty + tune.learnArty); if (s.side === 'L') lessons.arty++; }
      if (s.ambushed) { r.learn.ambush = Math.min(1, r.learn.ambush + tune.learnAmbush); if (s.side === 'L') lessons.ambush++; }
      if (s.side === 'L' && rankOf(r.xp) > before) promos.push(r);
    }
    this.result = {
      winner, why, attackerWon: winner === this.attacker,
      L: { survivors: surv('L').map(s => s.rec), dead: L.dead.slice() },
      R: { survivors: surv('R').map(s => s.rec), dead: R.dead.slice() },
      lessons, promos, refused: this.stats.refused.filter(r => r.side === 'L'), sabotage: this.stats.sabotage, cmdLost: this.stats.cmdLost,
    };
    this.note(won ? `VICTORY: ${why}` : `DEFEAT: ${why}`, won ? '#bfe3a0' : '#f0a090');
    events.push({ type: 'battle_end', winner, why, lostL: L.dead.length, lostR: R.dead.length });
    if (won) sfx.fanfare(); else sfx.dirge();
  }

  // ---- Sandbox ------------------------------------------------------------------------------
  static sandbox() {
    return new Battle({ sandbox: true, title: 'Battle Sandbox', terrain: 'forest', attacker: 'L', L: { nat: 'aster', roster: [], strikes: 99 }, R: { nat: 'varn', roster: [], strikes: 0 } });
  }
  sandboxInput() {
    if (UI.click()) return;
    const keys = { Digit1: 'tac', Digit2: 'tech', Digit3: 'psy', Digit4: 'cmd', Digit5: 'elite', Digit6: 'sand' };
    for (const k in keys) if (pressed(k)) { this.placeType = keys[k]; sfx.click(); }
    if (pressed('Tab')) { this.placeSide = this.placeSide === 'L' ? 'R' : 'L'; sfx.click(); }
    if (pressed('KeyD')) { const v = this.sbDoctrine[this.placeSide]; this.sbDoctrine[this.placeSide] = v < 0 ? 0 : v === 0 ? 70 : -70; sfx.click(); }
    if (pressed('KeyZ')) this.undo();
    if (pressed('KeyR')) this.resetSandbox();
    if (pressed('Enter')) this.startSandbox();
    if (mouse.clicked && mouse.y > 64 && mouse.y < H - 62) { const [x, y] = toWorld(mouse.x, mouse.y); this.place(x, y); }
  }
  place(x, y) {
    if (x < 20 || x > FIELD_W - 20 || y < 20 || y > FIELD_H - 20) return;
    const k = this.placeSide, S = this.sides[k], t = this.placeType;
    if (t === 'sand') {
      const w = { x1: x, y1: y - 35, x2: x, y2: y + 35, hp: 5, kind: 'sand' }; this.walls.push(w); this.wallCovers(w); this.placed.push({ wall: w }); sfx.thump(); return;
    }
    const type = t === 'elite' ? 'tac' : t, opt = { doctrine: this.sbDoctrine[k], iqBase: t === 'elite' ? 128 : undefined, xp: t === 'elite' ? tune.xpElite : 0 };
    const r = makePerson(S.nat, type, opt); S.roster.push(r);
    const s = this.makeSoldier(r, k, x, y); s.face = k === 'L' ? 0 : Math.PI;
    this.placed.push({ s }); sfx.thump();
  }
  undo() {
    const p = this.placed.pop(); if (!p) return;
    if (p.wall) { this.walls = this.walls.filter(w => w !== p.wall); this.covers = this.covers.filter(c => c.wall !== p.wall); }
    else { this.soldiers = this.soldiers.filter(s => s !== p.s); const S = this.sides[p.s.side]; S.roster = S.roster.filter(r => r !== p.s.rec); S.start--; }
  }
  startSandbox() {
    if (!this.soldiers.some(s => s.side === 'L') || !this.soldiers.some(s => s.side === 'R')) { this.note('Place soldiers on both sides first (Tab switches side)', '#f3e6c4'); return; }
    for (const k of ['L', 'R']) {
      this.assignCommand(k);
      const tech = this.soldiers.filter(s => s.side === k && s.type === 'tech').length;
      for (let i = 0; i < Math.floor(tech / 2); i++) this.guns.push({ x: k === 'L' ? 120 : FIELD_W - 120, y: FIELD_H / 2 - 120 + i * 120, side: k, cd: 4, face: k === 'L' ? 0 : Math.PI, hp: 1, recoil: 0 });
    }
    this.sides.R.order = 'hold'; this.sides.L.order = 'advance';
    this.setup = false; this.note('Battle! Click the field for artillery.', '#e9c46a'); sfx.stamp();
  }
  resetSandbox() { const b = Battle.sandbox(); b.tries = this.tries; state.battle = b; }

  // ---- Drawing ------------------------------------------------------------------------------
  stance(s) {
    if (!s.alive) return 'prone';
    if (s.moving) return s.state === 'rout' || s.state === 'retreat' || s.dodge > 0 || s.charging > 0 ? 'run' : s.sup > tune.suppressPin * 0.6 ? 'crouch' : 'walk';
    if (s.dodge > 0 || s.sup > tune.suppressPin * 1.2) return 'prone';
    if (s.type === 'cmd' && !s.target) return 'stand';
    if (this.inCover(s) || s.working || s.melee) return s.cover && s.cover.q < 0.4 && s.sup > 30 ? 'prone' : 'crouch';
    return s.target ? 'crouch' : 'stand';
  }
  poseOf(s) {
    const st = this.stance(s);
    let hold = s.moving ? (st === 'run' ? 'carry' : 'low') : 'aim';
    if (s.type === 'cmd') hold = s.moving ? 'none' : s.target ? 'point' : 'binoc';
    if (s.type === 'psy' && !s.detected) hold = 'none';
    if (s.working) hold = 'wrench';
    if (s.melee) hold = 'low';
    return { stance: st, phase: s.phase, hold, pitch: 0 };
  }
  draw() {
    clear('#2b241c');
    const z = VIEW.z;
    ctx.drawImage(this.ground, sx(0), sy(0), FIELD_W * z, FIELD_H * FLAT * z);
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 3; ctx.strokeRect(sx(0), sy(0), FIELD_W * z, FIELD_H * FLAT * z);
    this.drawGroundThings();
    this.parts.draw('ground');
    // auras on the ground, under everyone
    for (const s of this.soldiers) if (s.alive && s.type === 'cmd' && (s.side === 'L' || this.visibleTo(s, 'L'))) {
      const r = this.aura(s), col = s.side === 'L' ? '217,180,90' : '210,110,80';
      ctx.fillStyle = `rgba(${col},0.07)`; ctx.strokeStyle = `rgba(${col},0.75)`; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.ellipse(sx(s.x), sy(s.y), r * z, r * z * FLAT, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
    }
    // everything that stands, sorted by depth
    const items = [];
    const vis = (x, y, m = 80) => { const X = sx(x), Y = sy(y); return X > -m && X < W + m && Y > -m * 1.5 && Y < H + m; };
    for (const t of this.trees) if (vis(t.x, t.y)) items.push({ y: t.y, f: () => this.drawTree(t) });
    for (const h of this.houses) if (vis(h.x, h.y, 120)) items.push({ y: h.y + h.d / 2, f: () => this.drawHouse(h) });
    for (const w of this.walls) if (w.hp > 0 && vis((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, 120)) items.push({ y: Math.max(w.y1, w.y2), f: () => this.drawWall(w) });
    for (const r of this.rocks) if (vis(r.x, r.y)) items.push({ y: r.y, f: () => this.drawRock(r) });
    for (const g of this.guns) if (vis(g.x, g.y)) items.push({ y: g.y, f: () => this.drawGun(g) });
    for (const d of this.depots) if (vis(d.x, d.y)) items.push({ y: d.y, f: () => this.drawDepot(d) });
    for (const r of this.rags) if (vis(r.x, r.y)) items.push({ y: r.y, f: () => r.draw() });
    for (const p of this.props) items.push({ y: p.y, f: () => p.draw() });
    for (const s of this.soldiers) if (s.alive && vis(s.x, s.y)) {
      const seen = s.side === 'L' || this.visibleTo(s, 'L');
      if (!seen) continue;
      items.push({ y: s.y, f: () => this.drawSoldier(s) });
    }
    items.push({ y: this.flag.y, f: () => this.drawFlag() });
    items.sort((a, b) => a.y - b.y).forEach(it => it.f());
    // bullets, shells, smoke
    ctx.lineCap = 'round';
    for (const b of this.bullets) {
      ctx.strokeStyle = 'rgba(255,236,170,0.85)'; ctx.lineWidth = 1.6 * z;
      ctx.beginPath(); ctx.moveTo(sx(b.x), sy(b.y, b.z)); ctx.lineTo(sx(b.x - b.vx * 0.02), sy(b.y - b.vy * 0.02, b.z)); ctx.stroke();
    }
    for (const sh of this.shells) {
      const k = sh.t / sh.T, x = lerp(sh.x0, sh.tx, k), y = lerp(sh.y0, sh.ty, k), h = 4 * 320 * k * (1 - k) + 10;
      drawShadow(x, y, 4);
      ctx.fillStyle = '#2a2622'; ctx.beginPath(); ctx.arc(sx(x), sy(y, h), 3 * z, 0, Math.PI * 2); ctx.fill();
      if (k > 0.55) { ctx.strokeStyle = `rgba(200,60,40,${(k - 0.55) * 1.6})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(sx(sh.tx), sy(sh.ty), sh.R * z * 0.5, sh.R * z * 0.5 * FLAT, 0, 0, Math.PI * 2); ctx.stroke(); }
    }
    for (const m of this.marks) if (m.side === 'L') { // a red smoke flare where our shells will land
      ctx.fillStyle = 'rgba(200,50,40,0.5)'; ctx.beginPath(); ctx.arc(sx(m.x), sy(m.y, 6 + (1 - m.t % 1) * 20), 6 * z, 0, Math.PI * 2); ctx.fill();
    }
    this.parts.draw('air');
    this.drawBubbles();
    this.drawHud();
    if (this.over) this.drawReport();
  }
  drawGroundThings() {
    const z = VIEW.z;
    for (const w of this.wire) {
      ctx.strokeStyle = 'rgba(40,36,30,0.85)'; ctx.lineWidth = 1;
      const n = 14; ctx.beginPath();
      for (let i = 0; i <= n; i++) { const x = lerp(w.x1, w.x2, i / n), y = lerp(w.y1, w.y2, i / n); const X = sx(x) + Math.sin(i * 2.1) * 4 * z, Y = sy(y, 4 + Math.cos(i * 1.7) * 3); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
      ctx.stroke();
      for (let i = 0; i <= 3; i++) { const x = lerp(w.x1, w.x2, i / 3), y = lerp(w.y1, w.y2, i / 3); ctx.beginPath(); ctx.moveTo(sx(x) - 4 * z, sy(y)); ctx.lineTo(sx(x) + 4 * z, sy(y, 10)); ctx.moveTo(sx(x) + 4 * z, sy(y)); ctx.lineTo(sx(x) - 4 * z, sy(y, 10)); ctx.stroke(); }
    }
    for (const b of this.bridges) {
      const x = sx(b.x), y = sy(b.y), w = 70 * z, h = 30 * z * FLAT;
      if (b.intact) {
        ctx.fillStyle = '#8a6a44'; ctx.fillRect(x - w / 2, y - h / 2, w, h); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5; ctx.strokeRect(x - w / 2, y - h / 2, w, h);
        ctx.strokeStyle = 'rgba(40,30,20,0.5)'; for (let i = 1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(x - w / 2 + i * w / 8, y - h / 2); ctx.lineTo(x - w / 2 + i * w / 8, y + h / 2); ctx.stroke(); }
      } else {
        ctx.fillStyle = '#6a5034'; ctx.fillRect(x - w / 2, y - h / 2, w * 0.28, h); ctx.fillRect(x + w / 2 - w * 0.28, y - h / 2, w * 0.28, h);
        if (b.progress) { ctx.fillStyle = '#9a7a50'; ctx.fillRect(x - w * 0.22, y - h / 2, w * 0.44 * b.progress, h); }
        ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5; ctx.strokeRect(x - w / 2, y - h / 2, w * 0.28, h); ctx.strokeRect(x + w / 2 - w * 0.28, y - h / 2, w * 0.28, h);
        text(b.progress ? `repair ${Math.round(b.progress * 100)}%` : 'BROKEN BRIDGE', x, y - h, 12 * Math.max(1, z), '#f3e6c4', 'center', FONT, 'bold');
      }
    }
    // the objective
    const f = this.flag;
    ctx.strokeStyle = 'rgba(240,230,200,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.ellipse(sx(f.x), sy(f.y), f.r * z, f.r * z * FLAT, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  drawTree(t) {
    const z = VIEW.z, x = sx(t.x), y = sy(t.y);
    if (t.hp <= 0) { ctx.fillStyle = '#3a2a1a'; ctx.beginPath(); ctx.ellipse(x, y, 5 * z, 3 * z, 0, 0, 6.3); ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.stroke(); return; }
    ctx.fillStyle = 'rgba(20,20,10,0.3)'; ctx.beginPath(); ctx.ellipse(x + 6 * z, y + 2 * z, t.r * z, t.r * z * FLAT * 0.8, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#4a3523'; ctx.fillRect(x - 2.5 * z, y - 22 * z, 5 * z, 22 * z);
    const g = ['#41532c', '#506636', '#5f7740'];
    for (let i = 0; i < 3; i++) {
      const ox = (hash2(t.s, i) - 0.5) * t.r * 0.8 * z, oy = (hash2(t.s, i + 5) - 0.5) * t.r * 0.5 * z;
      ctx.fillStyle = g[i]; ctx.strokeStyle = 'rgba(30,36,18,0.8)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x + ox, y - 30 * z + oy - i * 4 * z, t.r * z * (1 - i * 0.18), 0, 6.3); ctx.fill(); ctx.stroke();
    }
  }
  drawHouse(h) {
    const z = VIEW.z, x = sx(h.x), y = sy(h.y + h.d / 2), w = h.w * z, d = h.d * z * FLAT, hh = (h.ruin ? h.h * 0.4 : h.h) * z;
    const wall = h.bunker ? '#8e8a80' : '#c9b893', roof = h.bunker ? '#6e6a62' : '#8a4f3a';
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2;
    ctx.fillStyle = wall; ctx.fillRect(x - w / 2, y - hh, w, hh); ctx.strokeRect(x - w / 2, y - hh, w, hh);
    ctx.fillStyle = h.ruin ? '#7a6a55' : roof; ctx.fillRect(x - w / 2, y - hh - d, w, d); ctx.strokeRect(x - w / 2, y - hh - d, w, d);
    if (h.bunker) { ctx.fillStyle = '#1d1a16'; ctx.fillRect(x - w * 0.3, y - hh * 0.7, w * 0.6, hh * 0.2); }
    else if (!h.ruin) { ctx.fillStyle = '#3a3024'; for (let i = 0; i < 3; i++) ctx.fillRect(x - w / 2 + (i + 0.6) * w / 3.6, y - hh * 0.75, 6 * z, 7 * z); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.moveTo(x - w / 2, y - hh - d / 2); ctx.lineTo(x + w / 2, y - hh - d / 2); ctx.stroke(); }
    else { ctx.fillStyle = '#5a4a38'; for (let i = 0; i < 5; i++) ctx.fillRect(x - w / 2 + hash2(i, h.x) * w, y - hh - d * hash2(i, h.y), 6 * z, 4 * z); }
  }
  drawWall(w) {
    const z = VIEW.z, n = Math.max(2, Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / 9));
    for (let i = 0; i <= n; i++) {
      const x = lerp(w.x1, w.x2, i / n), y = lerp(w.y1, w.y2, i / n);
      if (w.kind === 'hedge') { ctx.fillStyle = i % 2 ? '#4f6233' : '#5b6e3a'; ctx.strokeStyle = 'rgba(30,36,18,0.8)'; ctx.beginPath(); ctx.arc(sx(x), sy(y, 8), 8 * z, 0, 6.3); ctx.fill(); ctx.stroke(); }
      else for (let r = 0; r < 2; r++) { ctx.fillStyle = r ? '#c9b88a' : '#b5a274'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(sx(x), sy(y, 3 + r * 5), 6 * z, 3.6 * z, 0, 0, 6.3); ctx.fill(); ctx.stroke(); }
    }
  }
  drawRock(r) {
    const z = VIEW.z, x = sx(r.x), y = sy(r.y);
    ctx.fillStyle = '#8a857a'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(x, y - r.r * 0.4 * z, r.r * z, r.r * 0.7 * z, 0, 0, 6.3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.ellipse(x - r.r * 0.3 * z, y - r.r * 0.7 * z, r.r * 0.4 * z, r.r * 0.2 * z, 0, 0, 6.3); ctx.fill();
  }
  drawGun(g) {
    const z = VIEW.z, n = NATIONS[this.sides[g.side].nat];
    if (g.hp <= 0) { ctx.fillStyle = '#2a2420'; ctx.beginPath(); ctx.ellipse(sx(g.x), sy(g.y), 16 * z, 8 * z, 0, 0, 6.3); ctx.fill(); this.parts.add('smoke', g.x, g.y, 10, 0, 0, 15, 1.5, 5); return; }
    const c = Math.cos(g.face), s = Math.sin(g.face), back = -g.recoil * 5;
    const P = (f, side, h) => [sx(g.x + c * f - s * side), sy(g.y + s * f + c * side, h)];
    drawShadow(g.x, g.y, 16);
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2; // trail legs
    const t1 = P(-26, -8, 2), t2 = P(-26, 8, 2), ax = P(0, 0, 8);
    ctx.beginPath(); ctx.moveTo(ax[0], ax[1]); ctx.lineTo(t1[0], t1[1]); ctx.moveTo(ax[0], ax[1]); ctx.lineTo(t2[0], t2[1]); ctx.stroke();
    for (const sd of [-11, 11]) { const w = P(0, sd, 8); ctx.fillStyle = '#3a3026'; ctx.beginPath(); ctx.ellipse(w[0], w[1], 3 * z, 8 * z, 0, 0, 6.3); ctx.fill(); ctx.stroke(); }
    const b0 = P(back - 4, 0, 11), b1 = P(back + 30, 0, 13);
    ctx.lineWidth = 7 * z; ctx.strokeStyle = PAL.ink; ctx.beginPath(); ctx.moveTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.stroke();
    ctx.lineWidth = 4.5 * z; ctx.strokeStyle = n.dark; ctx.beginPath(); ctx.moveTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.stroke();
    const sh = [P(4, -12, 6), P(4, 12, 6), P(4, 12, 22), P(4, -12, 22)];
    ctx.fillStyle = n.main; ctx.beginPath(); sh.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke();
  }
  drawDepot(d) {
    const z = VIEW.z, x = sx(d.x), y = sy(d.y);
    if (d.hp <= 0) { ctx.fillStyle = '#2a2420'; ctx.beginPath(); ctx.ellipse(x, y, 24 * z, 12 * z, 0, 0, 6.3); ctx.fill(); if (rng() < 0.3) this.parts.add('smoke', d.x, d.y, 10, 0, 0, 20, 2, 6); return; }
    for (const [ox, oy, oz] of [[-10, 0, 0], [8, 2, 0], [-1, -4, 9]]) {
      ctx.fillStyle = '#6b5a3a'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1;
      ctx.fillRect(x + ox * z - 8 * z, y + oy * z - (oz + 9) * z, 16 * z, 9 * z); ctx.strokeRect(x + ox * z - 8 * z, y + oy * z - (oz + 9) * z, 16 * z, 9 * z);
      ctx.fillStyle = '#857250'; ctx.fillRect(x + ox * z - 8 * z, y + oy * z - (oz + 13) * z, 16 * z, 4 * z); ctx.strokeRect(x + ox * z - 8 * z, y + oy * z - (oz + 13) * z, 16 * z, 4 * z);
    }
    text('AMMO', x, y + 8 * z, 10 * Math.max(1, z), '#f3e6c4', 'center', FONT, 'bold');
  }
  drawFlag() {
    const f = this.flag, z = VIEW.z, n = NATIONS[this.sides[f.side].nat], x = sx(f.x), y = sy(f.y);
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 50 * z); ctx.stroke();
    ctx.fillStyle = n.main; ctx.beginPath(); ctx.moveTo(x, y - 50 * z); ctx.lineTo(x + (22 + Math.sin(this.t * 4) * 2) * z, y - 44 * z); ctx.lineTo(x, y - 37 * z); ctx.closePath(); ctx.fill(); ctx.lineWidth = 1; ctx.stroke();
    if (f.hold > 0) { const w = 70; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - w / 2, y + 8, w, 8); ctx.fillStyle = PAL.gold; ctx.fillRect(x - w / 2, y + 8, w * f.hold / tune.holdToWin, 8); }
  }
  drawSoldier(s) {
    const S = this.sides[s.side], o = this.poseOf(s), p = pose3(s.x, s.y, s.face, o);
    const ghost = s.type === 'psy' && s.hidden && !s.detected;
    drawShadow(s.x, s.y, 8);
    if (ghost) ctx.globalAlpha = 0.5;
    if (s.ambush && s.hidden) ctx.globalAlpha = 0.6;
    drawFigure(p.J, { nat: S.nat, type: s.type, rank: s.rank, face: s.face, hold: o.hold }, p.gun);
    ctx.globalAlpha = 1;
    const z = VIEW.z, x = sx(s.x), y = sy(s.y);
    if (ghost && s.side === 'L') { ctx.strokeStyle = 'rgba(180,150,220,0.9)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, y, 12 * z, 12 * z * FLAT, 0, 0, 6.3); ctx.stroke(); ctx.setLineDash([]); }
    if (s.plant > 0) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - 15, y + 6, 30, 5); ctx.fillStyle = '#e07050'; ctx.fillRect(x - 15, y + 6, 30 * s.plant / tune.sabotageTime, 5); }
    if (s.disarray > 0 && s.side === 'L') text('?', x + 8 * z, y - 42 * z, 14, '#f0a090', 'center', FONT, 'bold');
    if (s.state === 'rout') text('!', x + 8 * z, y - 42 * z, 14, '#f0a090', 'center', FONT, 'bold');
    if (this.showIQ && s.side === 'L') {
      const c = IQ_TYPES[s.type].color; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, 10 * z, 10 * z * FLAT, 0, 0, 6.3); ctx.stroke();
      text(String(s.iq), x, y + 12 * z + 4, 11, '#fff', 'center', FONT, 'bold');
    }
    if (Math.hypot(mouse.x - x, mouse.y - (y - 16 * z)) < 16 * Math.max(0.8, z)) this.hover = s;
  }
  drawBubbles() {
    for (const b of this.say) {
      const s = b.s; if (s.side === 'R' && !this.visibleTo(s, 'L')) continue;
      const x = sx(s.x), y = sy(s.y, 40) - 6;
      if (x < 0 || x > W || y < 60 || y > H - 60) continue;
      ctx.font = `bold 12px ${FONT}`; const w = ctx.measureText(b.text).width + 12;
      ctx.globalAlpha = Math.min(1, b.t * 2);
      ctx.fillStyle = s.side === 'L' ? '#f6edd2' : '#f0d6c8'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1;
      ctx.fillRect(x - w / 2, y - 18, w, 17); ctx.strokeRect(x - w / 2 + 0.5, y - 17.5, w - 1, 16);
      ctx.beginPath(); ctx.moveTo(x - 4, y - 1); ctx.lineTo(x, y + 5); ctx.lineTo(x + 4, y - 1); ctx.fill();
      text(b.text, x, y - 9, 12, PAL.ink, 'center', FONT, 'bold');
      ctx.globalAlpha = 1;
    }
  }
  sideLine(k) {
    const S = this.sides[k], alive = this.soldiers.filter(s => s.side === k && s.alive);
    const cmd = alive.find(s => s.type === 'cmd');
    const mor = alive.length ? alive.reduce((a, s) => a + s.morale, 0) / alive.length : 0;
    return { S, n: alive.length, cmd, mor, vet: alive.filter(s => s.rank > 0).length };
  }
  drawHud() {
    // top: both sides, the clock
    ctx.fillStyle = 'rgba(232,220,188,0.94)'; ctx.fillRect(0, 0, W, 60); ctx.fillStyle = PAL.ink; ctx.fillRect(0, 60, W, 2);
    for (const k of ['L', 'R']) {
      const d = this.sideLine(k), n = NATIONS[d.S.nat], left = k === 'L', x = left ? 14 : W - 14, al = left ? 'left' : 'right';
      ctx.fillStyle = n.main; ctx.fillRect(left ? 14 : W - 30, 9, 16, 16); ctx.strokeStyle = PAL.ink; ctx.strokeRect(left ? 14.5 : W - 29.5, 9.5, 15, 15);
      const enemyCount = left || this.sandbox ? String(d.n) : this.o.R && this.o.R.exact ? String(d.n) : `~${Math.max(0, d.n - 2)}-${d.n + 2}`;
      text(`${n.short.toUpperCase()}  ${enemyCount} soldiers`, left ? 38 : W - 38, 17, 16, PAL.ink, al, FONT, 'bold');
      const cl = d.cmd ? `${d.cmd.acting ? 'Acting: ' : ''}${recLabel(d.cmd.rec)} IQ ${d.cmd.iq}` : 'NO COMMANDER';
      text(cl, left ? 38 : W - 38, 36, 13, d.cmd ? PAL.inkSoft : PAL.red, al, FONT, 'bold');
      const bx = left ? 280 : W - 430;
      text('morale', bx, 13, 12, PAL.inkSoft, 'left'); bar(bx + 54, 7, 90, 11, d.mor / 100, PAL.green);
      text('ammo', bx, 31, 12, PAL.inkSoft, 'left'); bar(bx + 54, 25, 90, 11, d.S.ammo / d.S.ammoMax, d.S.ammo > 0 ? PAL.brass : PAL.red);
      text(`order: ${d.S.order}`, bx, 48, 12, PAL.inkSoft, 'left');
      UI.tip(left ? 0 : W - 430, 0, 430, 60, [`${n.name}`, `${d.n} soldiers on the field, ${d.S.dead.length} fallen, ${d.vet} veterans`, `Commander: ${d.cmd ? recFull(d.cmd.rec) + ', aura ' + Math.round(this.aura(d.cmd)) : 'none: dependent soldiers fight worse'}`, `Ammo ${Math.round(d.S.ammo)}: Technical soldiers make it last longer`, `Doctrine: ${doctrineWord(d.S.doctrine / 100)}`]);
    }
    const left = Math.max(0, tune.battleMaxTime - this.t), mm = Math.floor(left / 60), ss = Math.floor(left % 60);
    text(this.title, W / 2, 14, 14, PAL.inkSoft);
    const money = this.o.camp ? `   Treasury ${Math.round(this.o.camp.money)}` : '';
    text(`${mm}:${String(ss).padStart(2, '0')}   Artillery ×${this.sandbox ? '∞' : this.sides.L.strikes}${money}`, W / 2, 36, 16, PAL.ink, 'center', FONT, 'bold');
    // the log
    this.log.forEach((l, i) => { if (l.t <= 0) return; ctx.globalAlpha = Math.min(1, l.t); text(l.msg, W - 16, 80 + i * 20, 14, 'rgba(0,0,0,0.8)', 'right', FONT, 'bold'); text(l.msg, W - 17, 79 + i * 20, 14, l.color, 'right', FONT, 'bold'); ctx.globalAlpha = 1; });
    // bottom: orders, reinforcements, speed
    ctx.fillStyle = 'rgba(30,24,18,0.9)'; ctx.fillRect(0, H - 60, W, 60);
    if (this.sandbox && this.setup) return this.drawSandboxHud();
    const L = this.sides.L, y = H - 50, hh = 40;
    UI.button(10, y, 116, hh, 'Q ADVANCE', () => this.order('advance'), L.order === 'advance', true, ['Advance', 'Soldiers bound from cover to cover.', 'Creative soldiers may refuse a deadly route.']);
    UI.button(132, y, 100, hh, 'W HOLD', () => this.order('hold'), L.order === 'hold', true, ['Hold', 'Stay in cover and fire.']);
    UI.button(238, y, 110, hh, 'X RETREAT', () => this.order('retreat'), L.order === 'retreat', true, ['Retreat', 'Everyone runs for our edge.', 'The battle is lost, but survivors live.']);
    if (!this.sandbox) {
      const m = this.o.camp ? this.o.camp.money : 0;
      UI.button(370, y, 190, hh, `1 +3 TACTICAL (${tune.costReinfTac})`, () => this.reinforce('tac'), false, m >= tune.costReinfTac, IQ_TYPES.tac.desc, 14);
      UI.button(566, y, 190, hh, `2 +2 TECHNICAL (${tune.costReinfTech})`, () => this.reinforce('tech'), false, m >= tune.costReinfTech, IQ_TYPES.tech.desc, 14);
      UI.button(762, y, 160, hh, `3 +AGENT (${tune.costReinfPsy})`, () => this.reinforce('psy'), false, m >= tune.costReinfPsy, IQ_TYPES.psy.desc, 14);
    }
    UI.button(940, y, 64, hh, `T×${this.speed}`, () => { this.speed = this.speed >= 4 ? 1 : this.speed * 2; }, this.speed > 1, true, ['Battle speed'], 14);
    UI.button(1010, y, 56, hh, 'IQ', () => { this.showIQ = !this.showIQ; }, !!this.showIQ, true, ['Show IQ type and score', 'red Tactical · amber Technical', 'violet Agent · gold Commander'], 14);
    text('click = artillery · F auto', 1172, H - 40, 13, '#e8dcc0');
    text('drag / arrows · wheel zoom', 1172, H - 22, 13, '#e8dcc0');
    this.drawHoverCard();
    this.hover = null;
  }
  drawHoverCard() {
    const s = this.hover; if (!s || (s.side === 'R' && !this.visibleTo(s, 'L'))) return;
    const r = s.rec, T = TRAITS[r.trait], own = s.side === 'L';
    const lines = [
      recFull(r) + (own ? '' : ` (${NATIONS[this.sides[s.side].nat].short})`),
      `${IQ_TYPES[r.type].name} · IQ ${s.iq} · ${RANK_NAMES[s.rank]}${r.kills ? ` · ${r.kills} kills` : ''}`,
      `${T.name}: ${T.line}`,
      `${s.auto ? 'Autonomous: needs no commander' : s.cmd && s.cmd.alive ? (this.inAura(s) ? 'In formation (commander aura)' : 'Out of the aura: clumsy') : 'Leaderless: clumsy'}`,
      `Doctrine: ${doctrineWord(s.ini)}${r.disobeyed ? ` · refused ${r.disobeyed} order(s)` : ''}`,
      `Learned: shells ${Math.round(r.learn.arty * 100)}% · ambush ${Math.round(r.learn.ambush * 100)}%`,
      `Morale ${Math.round(s.morale)} · ${s.state === 'rout' ? 'ROUTING' : s.disarray > 0 ? 'in disarray' : s.sup > tune.suppressPin ? 'pinned' : 'fighting'}`,
    ];
    UI.tips.push(lines);
  }
  drawSandboxHud() {
    const y = H - 50, hh = 40, t = this.placeType;
    const tl = [['tac', '1 TACTICAL'], ['tech', '2 TECHNICAL'], ['psy', '3 AGENT'], ['cmd', '4 COMMANDER'], ['elite', '5 ELITE'], ['sand', '6 SANDBAGS']];
    tl.forEach(([k, l], i) => UI.button(10 + i * 132, y, 126, hh, l, () => { this.placeType = k; }, t === k, true, k === 'sand' ? ['Sandbag wall: cover'] : k === 'elite' ? ['Elite: IQ ~128, needs no commander'] : IQ_TYPES[k].desc, 13));
    const n = NATIONS[this.sides[this.placeSide].nat];
    UI.button(808, y, 120, hh, `TAB: ${n.short.toUpperCase()}`, () => { this.placeSide = this.placeSide === 'L' ? 'R' : 'L'; }, true, true, ['Which side you place for'], 13);
    UI.button(934, y, 132, hh, `D: ${doctrineWord(this.sbDoctrine[this.placeSide] / 100).toUpperCase()}`, () => { const v = this.sbDoctrine[this.placeSide]; this.sbDoctrine[this.placeSide] = v < 0 ? 0 : v === 0 ? 70 : -70; }, false, true, ['Doctrine of new soldiers', 'Obedient: never break, never adapt', 'Creative: may refuse deadly orders'], 13);
    UI.button(1072, y, 100, hh, 'ENTER', () => this.startSandbox(), false, true, ['Start the battle'], 14);
    UI.button(1178, y, 46, hh, 'Z', () => this.undo(), false, this.placed.length > 0, ['Undo the last placement'], 14);
    UI.button(1228, y, 46, hh, 'R', () => this.resetSandbox(), false, true, ['Reset the field'], 14);
    text(`Place ${this.placeType === 'sand' ? 'sandbags' : 'soldiers'} for ${n.name}: click the field`, W / 2, 84, 16, '#f6ecd0', 'center', FONT, 'bold');
    // the try list
    drawPaper(W - 330, 100, 316, 104, 31);
    text('TRY:', W - 316, 118, 14, PAL.ink, 'left', FONT, 'bold');
    [['snipe', 'Kill a commander: watch the chaos'], ['refuse', 'A Creative soldier refuses an order'], ['sabotage', 'An agent sabotages a field gun']].forEach(([k, l], i) => {
      const yy = 142 + i * 20; ctx.strokeStyle = PAL.ink; ctx.strokeRect(W - 316.5, yy - 6.5, 11, 11);
      if (this.tries[k]) text('✓', W - 311, yy, 14, PAL.green, 'center', FONT, 'bold');
      text(l, W - 298, yy, 13, PAL.ink, 'left');
    });
  }
  drawReport() {
    const r = this.result; if (!r) return;
    ctx.fillStyle = 'rgba(20,14,10,0.55)'; ctx.fillRect(0, 0, W, H);
    const x = W / 2 - 380, y = 70, w = 760, h = 560, won = r.winner === 'L';
    drawPaper(x, y, w, h, 51);
    text('AFTER-ACTION REPORT', W / 2, y + 34, 28, PAL.ink, 'center', SERIF, 'bold');
    stamp(won ? 'VICTORY' : 'DEFEAT', x + w - 110, y + 36, -0.18, won ? PAL.green : PAL.red, 18);
    text(`${this.title} · ${r.why}`, W / 2, y + 66, 15, PAL.inkSoft);
    const L = this.sides.L, R = this.sides.R;
    let yy = y + 100;
    const line = (s, c = PAL.ink, b = '') => { text(s, x + 36, yy, 14, c, 'left', FONT, b); yy += 20; };
    line(`${NATIONS[L.nat].short}: ${L.dead.length} fallen, ${r.L.survivors.length} came home`, PAL.ink, 'bold');
    line(`${NATIONS[R.nat].short}: ${R.dead.length} fallen, ${r.R.survivors.length} survived`, PAL.ink, 'bold');
    yy += 6;
    const fallen = L.dead.slice().sort((a, b) => b.xp - a.xp).slice(0, 5).map(d => `${recLabel(d)} (${TRAITS[d.trait].name}, IQ ${iqOf(d)})`);
    line('FALLEN:', PAL.red, 'bold'); line(fallen.length ? fallen.join(', ').slice(0, 92) : 'none', PAL.red);
    if (L.dead.length > 5) line(`and ${L.dead.length - 5} more`, PAL.red);
    yy += 6; line('PROMOTED:', PAL.ink, 'bold');
    line(r.promos.length ? r.promos.slice(0, 5).map(p => `${p.first} ${p.last} → ${RANK_NAMES[rankOf(p.xp)]}`).join(', ').slice(0, 92) : 'none', PAL.green);
    yy += 6; line('LESSONS LEARNED (adaptive IQ):', PAL.ink, 'bold');
    line(`${r.lessons.arty} survivors learned to read incoming shells`, PAL.inkSoft);
    line(`${r.lessons.ambush} survivors learned to spot an ambush`, PAL.inkSoft);
    yy += 6; line('ORDERS REFUSED (initiative):', PAL.ink, 'bold');
    const rf = r.refused.slice(0, 3).map(o => `${recLabel(o.rec)} ${o.kind === 'flank' ? 'flanked' : o.kind === 'move' ? 'moved out of the shelling' : 'held back'}`);
    line(rf.length ? rf.join('; ').slice(0, 92) : 'none: everyone obeyed', PAL.inkSoft);
    const cl = r.cmdLost.map(c => `${c.side === 'L' ? 'Our' : 'Enemy'} General ${c.rec.last} fell`);
    if (cl.length || r.sabotage) { yy += 6; line('NOTES:', PAL.ink, 'bold'); line([...cl, r.sabotage ? `${r.sabotage} sabotage(s)` : ''].filter(Boolean).join('; ').slice(0, 92), PAL.inkSoft); }
    UI.button(W / 2 - 140, y + h - 56, 280, 40, this.sandbox ? 'ENTER: NEW SANDBOX' : 'ENTER: BACK TO THE OFFICE', () => { if (this.sandbox) this.resetSandbox(); else this.done = true; }, true);
  }
}
