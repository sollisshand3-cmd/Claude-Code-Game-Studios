// PROTOTYPE - NOT FOR PRODUCTION
// Question: Adakah keputusan presiden (dasar dan risikan) terasa mengubah pertempuran ragdoll, dan adakah pertempuran tu seronok ditonton dan dikawal?
// Date: 2026-12-03
'use strict';
// battle.js: the side-view battlefield. Soldiers with their own minds (cover, bounding,
// suppression, morale, grenades), bullets that fly, explosions that dig craters and throw
// bodies, and the sandbox that reuses all of it.

const WORLD_W = 2300, GROUND_BASE = 590, GSTEP = 4, HUD_TOP = 58, HUD_BOT = 662;
const ZOOM = 1.25, Y0 = 115, VW = W / ZOOM; // the battle camera: world px to screen px
const NAMES = {
  aster: ['Hamid', 'Rosli', 'Kamal', 'Idris', 'Faiz', 'Azman', 'Daud', 'Salleh', 'Razak', 'Yusof', 'Ismail', 'Hafiz', 'Zainal', 'Ramli', 'Bakar', 'Musa', 'Jamil', 'Latif', 'Nordin', 'Saiful', 'Halim', 'Kassim', 'Rahim', 'Sufian'],
  varn: ['Brask', 'Dovik', 'Harl', 'Jorev', 'Kasso', 'Lennar', 'Orvak', 'Pell', 'Rusk', 'Stavan', 'Tolv', 'Vigo', 'Wendt', 'Ysak', 'Zoran', 'Garm', 'Hosk', 'Ivek'],
  olm: ['Amadou', 'Basto', 'Cirro', 'Dalo', 'Enzo', 'Fabri', 'Gallo', 'Ilio', 'Lucan', 'Marro', 'Nilo', 'Orso', 'Pavo', 'Rino', 'Savo', 'Tullo'],
};
function rankOf(xp) { return xp >= tune.xpElite ? 2 : xp >= tune.xpVeteran ? 1 : 0; }
function makeRecord(type, nat, xp = 0) {
  const n = NAMES[nat] || NAMES.aster;
  return { name: n[Math.floor(rng() * n.length)], type, xp, kills: 0, dead: false, nat };
}
function recLabel(r) { return `${RANK_SHORT[rankOf(r.xp)]} ${r.name}`; }

class Battle {
  // o: { left:{nation, roster, role}, right:{...}, seedKey, camp, title, sandbox }
  constructor(o) {
    this.o = o; this.width = WORLD_W; this.t = 0; this.speed = 1; this.done = false; this.over = false;
    this.endT = 0; this.winner = null; this.report = null; this.shake = 0; this.sandbox = !!o.sandbox;
    this.camp = o.camp || null; this.title = o.title || '';
    this.soldiers = []; this.bullets = []; this.shells = []; this.rags = []; this.props = []; this.fx = new Particles();
    this.solids = []; this.spots = []; this.wires = []; this.feed = []; this.nextId = 1;
    this.cam = { x: 0, manual: 0 };
    const side = (key, s) => ({
      key, dir: key === 'L' ? 1 : -1, nation: s.nation, role: s.role, roster: s.roster || [],
      order: s.role === 'defend' ? 'hold' : 'advance', ai: key === 'R' || !!o.sandbox,
      strikes: s.strikes || 0, artyT: tune.enemyArtyInterval * 0.85, start: 0, lost: 0, kills: 0,
      accBonus: s.accBonus || 1, moraleBase: s.moraleBase || 61,
    });
    this.sides = { L: side('L', o.left), R: side('R', o.right) };
    this.key = o.seedKey || 1;
    this.makeField();
    if (this.sandbox) { this.setup = true; this.placed = []; this.placeSide = 'L'; this.placeType = 'rifle'; this.tries = { blast: false, wall: false, promo: false }; }
    else this.deploy();
    this.cam.x = clamp(this.focusX() - VW * 0.42, 0, this.width - VW);
  }
  static sandbox() {
    return new Battle({ left: { nation: 'aster', roster: [], role: 'attack' }, right: { nation: 'varn', roster: [], role: 'attack' }, sandbox: true, seedKey: 7 });
  }

  // ---- The field: ground, a trench for the defender, cover, wire, wrecks -------------------
  makeField() {
    const n = Math.ceil(this.width / GSTEP) + 2, k = this.key;
    this.h = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i * GSTEP;
      this.h[i] = GROUND_BASE - 40 * (fbm(x / 520, k * 3.1, 21) - 0.5) - 12 * (fbm(x / 110, k, 22) - 0.5);
    }
    const def = this.sides.L.role === 'defend' ? 'L' : this.sides.R.role === 'defend' ? 'R' : null;
    this.defender = def;
    if (def) {
      const D = this.sides[def], tx = def === 'L' ? 560 : this.width - 560;
      this.trenchX = tx;
      for (let i = 0; i < n; i++) {
        const d = Math.abs(i * GSTEP - tx);
        if (d < 78) this.h[i] += 27 * clamp((78 - d) / 12, 0, 1);
      }
      this.addSolid(tx + D.dir * 84, 32, 30, 'sandbag', 140);
      this.addSolid(tx + D.dir * 250, 30, 26, 'sandbag', 110);
      const hasMg = D.roster.some(r => r.type === 'mg');
      if (hasMg) this.addSolid(tx + D.dir * 140, 56, 36, 'bunker', 420);
      this.wires.push([tx + D.dir * 330, tx + D.dir * 400].sort((a, b) => a - b));
      for (let j = -3; j <= 3; j++) this.spots.push({ x: tx + j * 22, from: 0, occ: 0, trench: true });
    }
    if (!this.sandbox) { // no-man's land: craters, a wreck, scattered sandbags
      for (let c = 0; c < 4; c++) {
        const x = 800 + hash2(c, k, 31) * (this.width - 1600);
        this.dig(x, 34 + hash2(c, k, 32) * 14, 11 + hash2(c, k, 33) * 5);
        this.spots.push({ x, from: 0, occ: 0, crater: true });
      }
      this.addSolid(this.width / 2 + (hash2(k, 1, 34) - 0.5) * 300, 74, 30, 'wreck', 99999);
      for (let c = 0; c < 2; c++) this.addSolid(this.width * (0.35 + c * 0.3) + (hash2(c, k, 35) - 0.5) * 120, 30, 24, 'sandbag', 100);
      this.wires.push([this.width / 2 - 60 - hash2(k, 2, 36) * 120, this.width / 2 - 10 - hash2(k, 2, 36) * 120]);
    } else {
      this.addSolid(this.width / 2, 74, 30, 'wreck', 99999);
      this.addSolid(this.width / 2 - 420, 32, 30, 'sandbag', 140);
      this.addSolid(this.width / 2 + 420, 32, 30, 'sandbag', 140);
      this.addSolid(this.width / 2 + 760, 56, 36, 'bunker', 420);
      this.dig(this.width / 2 - 200, 40, 14); this.spots.push({ x: this.width / 2 - 200, from: 0, occ: 0, crater: true });
      this.dig(this.width / 2 + 220, 40, 14); this.spots.push({ x: this.width / 2 + 220, from: 0, occ: 0, crater: true });
      this.wires.push([this.width / 2 + 520, this.width / 2 + 600]);
    }
    // the far hills, for the parallax backdrop
    this.hills = [0, 1].map(l => Array.from({ length: 80 }, (_, i) => fbm(i / (6 - l * 2), l * 9 + k, 41 + l)));
  }
  addSolid(x, w, hgt, kind, hp) {
    const g = this.groundAt(x);
    const s = { x0: x - w / 2, x1: x + w / 2, y0: g - hgt, y1: g + 6, kind, hp, max: hp, alive: true, x };
    this.solids.push(s);
    if (kind !== 'wreck' || true) {
      this.spots.push({ x: s.x0 - 10, from: 1, occ: 0, solid: s });
      this.spots.push({ x: s.x1 + 10, from: -1, occ: 0, solid: s });
    }
    return s;
  }
  wx(sx) { return this.cam.x + sx / ZOOM; }
  wy(sy) { return Y0 + sy / ZOOM; }
  groundAt(x) {
    const f = clamp(x, 0, this.width - 1) / GSTEP, i = Math.floor(f), t = f - i;
    return this.h[i] * (1 - t) + this.h[i + 1] * t;
  }
  dig(x, r, depth) {
    const i0 = Math.max(0, Math.floor((x - r) / GSTEP)), i1 = Math.min(this.h.length - 1, Math.ceil((x + r) / GSTEP));
    for (let i = i0; i <= i1; i++) {
      const d = Math.abs(i * GSTEP - x) / r;
      if (d < 1) this.h[i] = Math.min(GROUND_BASE + 80, this.h[i] + depth * (1 - d * d));
    }
  }

  // ---- Soldiers --------------------------------------------------------------------------
  makeSoldier(sideKey, rec, x) {
    const S = this.sides[sideKey], rank = rankOf(rec.xp);
    const s = {
      id: this.nextId++, rec, side: sideKey, dir: S.dir, nat: S.nation, type: rec.type, rank, rank0: rank,
      x, y: this.groundAt(x), hp: tune.soldierHp + rank * tune.rankHp, alive: true, gone: false,
      state: 'idle', st: rng() * 2, cd: 0.5 + rng() * 2, burst: 0, burstT: 0, sup: 0,
      morale: clamp(S.moraleBase + rank * tune.rankMorale, 5, 100), spot: null, dest: null, destSpot: null,
      group: this.soldiers.filter(o => o.side === sideKey).length % 2, phase: rng() * 6.28, aim: 0, setup: 0,
      gcd: tune.grenadeCooldown * (0.3 + rng() * 0.7), throwT: -1, fireT: 0, vx: 0, target: null, retargetT: 0, J: null,
    };
    rec.rank0 = rec.rank0 === undefined ? rank : rec.rank0;
    this.soldiers.push(s); S.start++;
    return s;
  }
  deploy() {
    for (const key of ['L', 'R']) {
      const S = this.sides[key];
      const edge = key === 'L' ? 0 : this.width;
      const recs = S.roster.filter(r => !r.dead);
      if (S.role === 'defend') {
        const zone = this.spots.filter(p => Math.abs(p.x - this.trenchX) < 300 && (p.from === 0 || p.from === S.dir))
          .sort((a, b) => (a.solid && a.solid.kind === 'bunker' ? -1 : 0) - (b.solid && b.solid.kind === 'bunker' ? -1 : 0) || Math.abs(a.x - this.trenchX) - Math.abs(b.x - this.trenchX));
        const mgs = recs.filter(r => r.type === 'mg'), rif = recs.filter(r => r.type === 'rifle'), mor = recs.filter(r => r.type === 'mortar');
        const place = (r, spot, fallbackX) => {
          const s = this.makeSoldier(key, r, spot ? spot.x : fallbackX);
          if (spot) { s.spot = spot; spot.occ++; }
          s.setup = tune.mgSetup;
        };
        let zi = 0;
        const nextSpot = () => { while (zi < zone.length * 2) { const p = zone[zi % zone.length]; zi++; if (p.occ < 2) return p; } return null; };
        mgs.forEach((r, i) => place(r, nextSpot(), this.trenchX + (rng() - 0.5) * 60));
        rif.forEach((r, i) => place(r, nextSpot(), this.trenchX - S.dir * (30 + i * 12)));
        mor.forEach((r, i) => place(r, null, this.trenchX - S.dir * (150 + i * 26)));
      } else {
        recs.forEach((r, i) => {
          const back = r.type === 'mortar' ? 50 + (i % 4) * 26 : 110 + (i % 8) * 46 + rng() * 16;
          this.makeSoldier(key, r, Math.abs(edge - back * (key === 'L' ? -1 : 1)));
        });
      }
    }
  }
  focusX() {
    const mine = this.soldiers.filter(s => s.side === 'L' && s.alive && !s.gone);
    if (this.sandbox && this.setup) return this.cam.x + VW * 0.42;
    if (!mine.length) return this.cam.x + VW * 0.42;
    const xs = mine.map(s => s.x).sort((a, b) => b - a);
    const front = xs.slice(0, 4).reduce((a, b) => a + b, 0) / Math.min(4, xs.length);
    return front + 120;
  }
  enemiesOf(s) { return this.soldiers.filter(o => o.side !== s.side && o.alive && !o.gone); }
  protects(spot, dir) { return spot && !spot.dead && (spot.from === 0 || spot.from === dir); }
  inCover(s) { return !!(s.spot && !s.spot.dead && Math.abs(s.x - s.spot.x) < 7 && this.protects(s.spot, s.dir)); }
  release(s) { if (s.spot) { s.spot.occ = Math.max(0, s.spot.occ - 1); s.spot = null; } }
  stance(s) {
    if (s.state === 'retreat') return 'run';
    if (s.state === 'move') return s.dodging ? 'run' : 'walk';
    if (s.type === 'mg' && s.setup > 0.3) return 'prone';
    if (s.type === 'mortar' && s.state !== 'move') return 'crouch';
    if (this.inCover(s) || s.sup > tune.suppressPin * 0.5) return 'crouch';
    return 'stand';
  }
  poseOf(s) {
    const st = this.stance(s);
    let hold = 'aim';
    if (s.state === 'retreat') hold = s.type === 'mortar' ? 'none' : 'low';
    else if (s.state === 'move') hold = s.type === 'mortar' ? 'none' : 'carry';
    else if (s.throwT >= 0) hold = 'throw';
    else if (s.type === 'mg' && st === 'prone') hold = 'mg';
    else if (s.type === 'mortar') hold = 'mortar';
    const dir = s.state === 'retreat' ? -s.dir : s.dir;
    const pinned = s.sup > tune.suppressPin * (1 + tune.rankNerve * s.rank);
    return pose(s.x, s.y, dir, { stance: st, phase: s.phase, hold, aim: pinned ? 0.5 : s.aim, type: s.type, throwT: s.throwT, duck: pinned || (this.inCover(s) && s.fireT <= 0), fire: s.fireT });
  }
  hitbox(s) {
    const st = this.stance(s);
    if (st === 'prone') return [s.x - 22, s.x + 22, s.y - 11, s.y];
    if (st === 'crouch') return [s.x - 7, s.x + 7, s.y - 41, s.y];
    return [s.x - 6, s.x + 6, s.y - 53, s.y];
  }
  aimPoint(t) {
    const st = this.stance(t);
    if (st === 'prone') return { x: t.x, y: t.y - 6 };
    if (st === 'crouch') return { x: t.x, y: t.y - (this.inCover(t) ? 35 : 24) };
    return { x: t.x, y: t.y - 32 };
  }
  pickCover(s, E) {
    const S = this.sides[s.side];
    const front = E.length ? E.reduce((m, e) => (s.dir > 0 ? Math.min(m, e.x) : Math.max(m, e.x)), s.dir > 0 ? 1e9 : -1e9) : (s.dir > 0 ? this.width : 0);
    let best = null, bs = 1e9;
    for (const p of this.spots) {
      if (p.dead || p.occ >= 2 || !this.protects(p, s.dir)) continue;
      const fwd = (p.x - s.x) * s.dir;
      if (fwd < 25 || fwd > tune.boundReach) continue;
      if ((front - p.x) * s.dir < 55) continue;
      const sc = Math.abs(fwd - 150) + p.occ * 40 + rng() * 30;
      if (sc < bs) { bs = sc; best = p; }
    }
    if (best) return { x: best.x, spot: best };
    const step = 70 + rng() * 70, x = s.x + s.dir * step;
    if ((front - x) * s.dir < 70) return null;
    return { x: clamp(x, 10, this.width - 10), spot: null };
  }
  setMove(s, d) {
    this.release(s);
    s.state = 'move'; s.dest = d.x; s.destSpot = d.spot; s.setup = 0; s.st = 0;
    if (d.spot) d.spot.occ++;
  }
  think(s, dt) {
    const S = this.sides[s.side], E = this.enemiesOf(s);
    s.st += dt; s.sup = Math.max(0, s.sup - tune.suppressDecay * dt);
    s.cd -= dt; s.gcd -= dt; s.fireT -= dt; s.retargetT -= dt;
    const nerve = 1 + tune.rankNerve * s.rank, pinned = s.sup > tune.suppressPin * nerve;
    const covered = this.inCover(s);
    if (pinned) s.morale -= 2.4 * dt / nerve;
    else if (covered || s.state === 'idle') s.morale = Math.min(100, s.morale + tune.moraleRegen * dt * (covered ? 1 : 0.4));
    s.morale = clamp(s.morale, 0, 100);
    if (s.spot && s.spot.dead) this.release(s);
    // nearest enemy
    if (s.retargetT <= 0 || !s.target || !s.target.alive || s.target.gone) {
      s.retargetT = 0.4; s.target = null; let bd = 1e9;
      for (const e of E) { const d = Math.abs(e.x - s.x) + (this.inCover(e) ? 60 : 0); if (d < bd) { bd = d; s.target = e; } }
    }
    const tgt = s.target, tdist = tgt ? Math.abs(tgt.x - s.x) : 1e9;
    // see it coming: leave the red circle or the grenade's reach; trench men just keep their heads down
    if (s.state !== 'retreat' && !(this.inCover(s) && s.spot.trench) && rng() < (0.03 + 0.05 * s.rank) * 60 * dt) {
      for (const sh of this.shells) {
        const danger = sh.kind === 'arty' ? (sh.wait > 0 && sh.wait < 2.2 && Math.abs(sh.tx - s.x) < tune.artyRadius * 0.7)
          : sh.kind === 'grenade' ? (sh.fuse > 0.6 && sh.side !== s.side && Math.abs(sh.x - s.x) < tune.grenadeRadius * 0.8 && sh.vy >= 0) : false;
        if (!danger) continue;
        const from = sh.kind === 'arty' ? sh.tx : sh.x, away = Math.sign(s.x - from) || -s.dir;
        this.setMove(s, { x: clamp(s.x + away * (tune.artyRadius * 0.8), 10, this.width - 10), spot: null });
        s.dodging = true;
        if (s.side === 'L' && s.rank > 0 && rng() < 0.3) this.fx.spawn('text', s.x, s.y - 62, 0, 0, 1.2, 1, { text: 'Berlindung!', color: '#ffe8b0' });
        break;
      }
    }
    // rout and rally
    if (s.state !== 'retreat' && (S.order === 'retreat' || s.morale < tune.routMorale)) {
      this.release(s); s.state = 'retreat'; s.throwT = -1; s.setup = 0;
      if (S.order !== 'retreat' && s.side === 'L') this.say(`${recLabel(s.rec)} panik dan berundur!`, '#e9a37a');
    }
    if (s.state === 'retreat') {
      const goal = s.side === 'L' ? 0 : this.width;
      const sp = tune.runSpeed * (1 + tune.rankSpeed * s.rank);
      s.x += Math.sign(goal - s.x) * sp * dt; s.phase += dt * 11; s.vx = Math.sign(goal - s.x) * sp;
      if (tdist > 420) s.morale = Math.min(100, s.morale + tune.moraleRegen * 1.5 * dt);
      if (Math.abs(goal - s.x) < 14) { s.gone = true; s.alive = true; return; }
      if (S.order !== 'retreat' && s.morale > tune.rallyMorale) { s.state = 'idle'; s.st = 0; if (s.side === 'L') this.say(`${recLabel(s.rec)} kembali bertempur`, '#cfe3b0'); }
      return;
    }
    if (s.state === 'move') {
      const inWire = this.wires.some(w => s.x > w[0] && s.x < w[1]);
      const sp = tune.walkSpeed * (1 + tune.rankSpeed * s.rank) * (s.type === 'mg' ? 0.75 : 1) * (inWire ? 0.45 : 1) * (pinned ? 0.3 : 1);
      const dx = s.dest - s.x;
      if (s.dodging) { s.x += Math.sign(dx) * Math.min(Math.abs(dx), tune.runSpeed * dt); s.vx = Math.sign(dx) * tune.runSpeed; s.phase += dt * 11; if (Math.abs(dx) < 3) { s.dodging = false; s.state = 'idle'; s.st = 0; } return; }
      if (Math.abs(dx) < 3 || pinned && rng() < 0.02) {
        s.state = 'idle'; s.st = 0; s.vx = 0;
        if (s.destSpot && Math.abs(dx) < 3) s.spot = s.destSpot; else if (s.destSpot) { s.destSpot.occ = Math.max(0, s.destSpot.occ - 1); }
        s.destSpot = null;
      } else { s.x += Math.sign(dx) * Math.min(Math.abs(dx), sp * dt); s.vx = Math.sign(dx) * sp; s.phase += dt * 8; }
      return;
    }
    // idle: deploy, fire, throw, decide to bound forward
    s.vx = 0;
    if (s.type === 'mg') s.setup += dt;
    if (s.throwT >= 0) {
      s.throwT += dt / 0.7;
      if (s.throwT >= 0.45 && !s.thrown) { s.thrown = true; this.throwGrenade(s); }
      if (s.throwT >= 1) { s.throwT = -1; s.thrown = false; }
      return;
    }
    if (tgt && !pinned) {
      if (s.type === 'rifle' && tdist <= tune.rifleRange) {
        if (s.gcd <= 0 && this.tryGrenade(s, E)) return;
        if (s.cd <= 0) { this.fire(s, tgt, 'rifle'); s.cd = tune.rifleCooldown * (1 - tune.rankSpeed * s.rank) * (0.75 + rng() * 0.5); }
      } else if (s.type === 'mg' && s.setup >= tune.mgSetup && tdist <= tune.mgRange) {
        if (s.burst > 0) { s.burstT -= dt; if (s.burstT <= 0) { this.fire(s, tgt, 'mg'); s.burst--; s.burstT = tune.mgRate; if (!s.burst) s.cd = tune.mgCooldown * (0.8 + rng() * 0.4); } }
        else if (s.cd <= 0) { s.burst = tune.mgBurst; s.burstT = 0; }
      } else if (s.type === 'mortar' && s.cd <= 0 && tdist >= tune.mortarMinRange && tdist <= tune.mortarRange) {
        this.lobMortar(s, E); s.cd = tune.mortarCooldown * (1 - tune.rankSpeed * s.rank) * (0.85 + rng() * 0.3);
      }
    } else if (tgt && pinned && s.type === 'rifle' && s.rank >= 2 && s.cd <= 0) { // an Elit still answers back
      this.fire(s, tgt, 'rifle'); s.cd = tune.rifleCooldown * 1.6;
    }
    if (tgt) { const ap = this.aimPoint(tgt), mx = s.x + s.dir * 14, my = s.y - 36; const a = Math.atan2(ap.y - my, ap.x - mx); s.aim = clamp(Math.atan2(Math.sin(a), Math.cos(a) * s.dir), -0.6, 0.6); }
    // moving on
    const phaseOK = Math.floor(this.t / tune.boundTime) % 2 === s.group;
    if (pinned || s.st < 0.8) return;
    if (S.order === 'advance') {
      if (s.type === 'mortar') {
        if (tdist > tune.mortarRange * 0.95) { const d = { x: s.x + s.dir * 110, spot: null }; this.setMove(s, d); }
        return;
      }
      const far = tdist > (s.type === 'mg' ? tune.mgRange * 0.85 : tune.rifleRange * 0.85);
      if (s.type === 'mg' && !far) return;
      if (phaseOK || far) {
        if (tdist < 120 && covered) return; // close enough: fight from here
        const d = this.pickCover(s, E);
        if (d && (!covered || far || rng() < 0.5)) this.setMove(s, d);
      }
    } else if (S.order === 'hold' && !covered && s.type !== 'mortar') {
      let best = null, bd = 160;
      for (const p of this.spots) { if (p.dead || p.occ >= 2 || !this.protects(p, s.dir)) continue; const d = Math.abs(p.x - s.x); if (d < bd) { bd = d; best = p; } }
      if (best) this.setMove(s, { x: best.x, spot: best });
    }
  }
  tryGrenade(s, E) {
    for (const e of E) {
      const d = Math.abs(e.x - s.x);
      if (d < tune.grenadeMinRange || d > tune.grenadeRange) continue;
      const near = E.filter(o => Math.abs(o.x - e.x) < 70).length;
      if (near >= 2 || this.inCover(e)) { s.throwT = 0; s.thrown = false; s.gtarget = e.x; s.gcd = tune.grenadeCooldown; return true; }
    }
    s.gcd = 1.5; return false;
  }
  throwGrenade(s) {
    const x0 = s.x + s.dir * 4, y0 = s.y - 50, tx = s.gtarget + (rng() - 0.5) * 60 * (1 - tune.rankAccuracy * s.rank), T = 1.0;
    const gy = this.groundAt(tx) - 3, g = tune.gravity;
    this.shells.push({ kind: 'grenade', x: x0, y: y0, vx: (tx - x0) / T, vy: (gy - y0 - 0.5 * g * T * T) / T, fuse: tune.grenadeFuse, side: s.side, by: s, rot: 0 });
  }
  lobMortar(s, E) {
    // the thickest knot of enemies within reach
    let bx = s.target.x, bn = 0;
    for (const e of E) { const d = Math.abs(e.x - s.x); if (d < tune.mortarMinRange || d > tune.mortarRange) continue; const n = E.filter(o => Math.abs(o.x - e.x) < 80).length; if (n > bn) { bn = n; bx = e.x; } }
    const err = tune.mortarError * (1 - tune.rankAccuracy * s.rank * 1.5) * (rng() * 2 - 1);
    const tx = clamp(bx + err, 10, this.width - 10), x0 = s.x + s.dir * 32, y0 = s.y - 22, T = 2.3, gy = this.groundAt(tx), g = tune.gravity;
    this.shells.push({ kind: 'mortar', x: x0, y: y0, vx: (tx - x0) / T, vy: (gy - y0 - 0.5 * g * T * T) / T, side: s.side, by: s, rot: 0 });
    s.fireT = 0.5;
    this.fx.spawn('smoke', x0, y0 - 6, 0, -30, 1.4, 8, { shade: 150 });
    this.fx.spawn('flash', x0, y0, 0, 0, 0.08, 14, { grow: 60 });
    this.sound('boom', s.x, 0.25);
  }
  fire(s, t, kind) {
    const J = this.poseOf(s);
    const mx = J.gB ? J.gB.x : s.x + s.dir * 20, my = J.gB ? J.gB.y : s.y - 36;
    const ap = this.aimPoint(t), S = this.sides[s.side];
    const moving = s.state === 'move' ? 1.8 : 1;
    const base = kind === 'mg' ? tune.mgSpread : tune.rifleSpread;
    const spread = base * (1 - tune.rankAccuracy * s.rank) * (1 + s.sup / 50) * moving * S.accBonus;
    const a = Math.atan2(ap.y - my, ap.x - mx) + (rng() + rng() - 1) * spread * 1.6;
    const sp = tune.bulletSpeed;
    this.bullets.push({ x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, side: s.side, by: s, dmg: kind === 'mg' ? tune.mgDamage : tune.rifleDamage, life: 1.1, trav: 0, sup: tune.suppressNearMiss * (kind === 'mg' ? 1.4 : 1), passed: null, px: mx, py: my });
    this.fx.spawn('flash', mx, my, 0, 0, 0.05, kind === 'mg' ? 7 : 9, { grow: 40 });
    this.fx.spawn('smoke', mx, my, s.dir * 20, -10, 0.8, 3, { shade: 170 });
    if (rng() < 0.5) this.fx.spawn('casing', s.x, s.y - 34, -s.dir * (40 + rng() * 40), -120 - rng() * 60, 3, 1);
    this.sound(kind === 'mg' ? 'mg' : 'shot', s.x, 1);
  }
  sound(kind, x, v) {
    const d = Math.abs(x - (this.cam.x + VW / 2)), f = clamp(1 - d / 1600, 0.12, 1) * v;
    sfx[kind](f);
  }
  say(msg, color = '#f3e6c4') { this.feed.push({ msg, color, t: 0 }); if (this.feed.length > 6) this.feed.shift(); }

  kill(s, hit, killer, noFeed) {
    if (!s.alive) return;
    s.alive = false; s.hp = 0;
    const J = this.poseOf(s);
    this.rags.push(new Ragdoll(J, s.vx, 0, s.nat, s.type, s.rank, hit));
    if (this.rags.length > tune.maxCorpses) { const r = this.rags.find(r => !r.fading); if (r) r.fading = true; }
    if (J.gA && J.gB) this.props.push(new Prop(s.type, J.gA, J.gB, hit.vx * 0.35, hit.vy * 0.35 - 80, (rng() - 0.5) * 90));
    if (rng() < 0.55) this.fx.spawn('helmet', J.head.x, J.head.y - 3, hit.vx * 0.45 + (rng() - 0.5) * 90, -160 - rng() * 170, 30, 1, { nat: s.nat });
    s.rec.dead = true;
    this.release(s); if (s.destSpot) { s.destSpot.occ = Math.max(0, s.destSpot.occ - 1); s.destSpot = null; }
    const S = this.sides[s.side]; S.lost++;
    const O = this.sides[s.side === 'L' ? 'R' : 'L']; O.kills++;
    if (killer && killer.alive && killer.rec && killer.side !== s.side) this.giveXp(killer, 1, true);
    for (const f of this.soldiers) if (f.alive && f.side === s.side && f !== s && Math.abs(f.x - s.x) < 220) f.morale -= tune.moraleFriendDied / (1 + f.rank * 0.4);
    if (s.side === 'L' && !noFeed && !this.sandbox) this.say(`${recLabel(s.rec)} gugur`, '#e98f7a');
    events.push({ type: 'kill', side: s.side });
  }
  giveXp(s, n, kill) {
    s.rec.xp += n; if (kill) s.rec.kills++;
    const r = rankOf(s.rec.xp);
    if (r > s.rank) {
      s.rank = r; s.morale = Math.min(100, s.morale + 15); s.hp += tune.rankHp;
      this.fx.spawn('text', s.x, s.y - 66, 0, 0, 2.2, 1, { text: `Naik pangkat: ${RANK_NAMES[r]}!`, color: '#ffe08a' });
      this.say(`${s.rec.name} naik pangkat ke ${RANK_NAMES[r]}`, '#ffe08a');
      if (this.tries) this.tries.promo = true;
      events.push({ type: 'promote', rank: r });
    }
  }
  explode(x, y, R, side, by) {
    const fx = this.fx;
    fx.spawn('flash', x, y - 10, 0, 0, 0.16, R * 0.5, { grow: R * 2.5 });
    fx.spawn('ring', x, y - 6, 0, 0, 0.3, R * 0.3, { grow: R * 3 });
    for (let i = 0; i < 9; i++) fx.spawn('smoke', x + (rng() - 0.5) * R * 0.6, y - rng() * R * 0.4, (rng() - 0.5) * 40, -30 - rng() * 50, 2.5 + rng() * 2.5, R * 0.18 + rng() * R * 0.12, { shade: 70 + Math.floor(rng() * 50) });
    for (let i = 0; i < 20; i++) { const a = -Math.PI / 2 + (rng() - 0.5) * 2.2, v = 250 + rng() * 500 * (R / 100); fx.spawn('dirt', x, y - 4, Math.cos(a) * v, Math.sin(a) * v, 5 + rng() * 4, 2 + rng() * 4, { color: rng() < 0.5 ? PAL.mudDark : PAL.mud }); }
    for (let i = 0; i < 10; i++) { const a = rng() * 6.28, v = 150 + rng() * 300; fx.spawn('spark', x, y - 8, Math.cos(a) * v, Math.sin(a) * v - 120, 0.4 + rng() * 0.3, 2.5); }
    this.shake = Math.max(this.shake, R / 10);
    this.sound('boom', x, R / 120);
    this.dig(x, R * 0.5, R * 0.12);
    let killed = 0;
    for (const s of this.soldiers) {
      if (!s.alive || s.gone) continue;
      const cx = s.x, cy = s.y - 22, dx = cx - x, dy = cy - y, d = Math.hypot(dx, dy) || 1;
      if (d >= R) { if (d < R * 2) s.sup += 30 * (1 - d / (R * 2)); continue; }
      const f = 1 - d / R, nx = dx / d;
      let shield = 1; // a trench soaks any blast but a direct hit; cover soaks one from the front
      if (this.inCover(s) && (s.spot.trench || s.spot.crater || Math.sign(x - s.x) === s.dir)) shield = s.spot.trench ? 0.4 : 0.55;
      const push = { x, y, r: 0, vx: nx * (130 + 260 * f), vy: -220 - 380 * f };
      if (d < R * 0.32 * shield + 6) { this.kill(s, push, by && by.side !== s.side ? by : null); killed++; continue; }
      s.hp -= 115 * f * f * shield; s.sup += 95 * f; s.morale -= 12 * f;
      if (s.hp <= 0) { this.kill(s, { x, y, r: 0, vx: push.vx * 0.6, vy: push.vy * 0.6 }, by && by.side !== s.side ? by : null); killed++; }
    }
    for (const r of this.rags) { const p = r.p.hip, dx = p.x - x, d = Math.hypot(dx, p.y - y) || 1; if (d < R * 1.2) r.push(x, y, R * 1.3, dx / d * 260, -300); }
    for (const p of this.props) { const dx = p.a.x - x, d = Math.hypot(dx, p.a.y - y) || 1; if (d < R) p.push(x, y, R * 1.2, dx / d * 240, -280); }
    for (const p of this.fx.list) if ((p.kind === 'helmet' || p.kind === 'chunk' || p.kind === 'dirt') && p.rest && Math.abs(p.x - x) < R) { p.rest = false; p.vy = -300 * (1 - Math.abs(p.x - x) / R); p.vx = Math.sign(p.x - x) * 200; }
    for (const s of this.solids) {
      if (!s.alive) continue;
      const cx = clamp(x, s.x0, s.x1), cy = clamp(y, s.y0, s.y1), d = Math.hypot(cx - x, cy - y);
      if (d < R * 0.65) { s.hp -= 150 * (1 - d / (R * 0.65)); if (s.hp <= 0) this.breakSolid(s); }
    }
    if (R >= 75 && !this.spots.some(p => p.crater && Math.abs(p.x - x) < 45)) this.spots.push({ x, from: 0, occ: 0, crater: true });
    if (killed >= 4 && this.tries) this.tries.blast = true;
    if (killed >= 3 && !this.sandbox) this.say(`Satu letupan, ${killed} tumbang`, '#ffd28a');
  }
  breakSolid(s) {
    s.alive = false;
    for (const p of this.spots) if (p.solid === s) p.dead = true;
    const n = s.kind === 'bunker' ? 16 : 12;
    for (let i = 0; i < n; i++) {
      const x = lerp(s.x0, s.x1, rng()), y = lerp(s.y0, s.y1 - 6, rng());
      this.fx.spawn('chunk', x, y, (rng() - 0.5) * 420, -200 - rng() * 320, 18 + rng() * 10, 4 + rng() * 3, s.kind === 'bunker' ? {} : {});
    }
    this.fx.spawn('dust', s.x, s.y0 + 10, 0, -20, 1.6, 30);
    if (this.tries) this.tries.wall = true;
    this.say(s.kind === 'bunker' ? 'Kubu musnah!' : 'Tembok karung pasir pecah', '#f0d9a8');
  }

  // ---- Player commands ---------------------------------------------------------------------
  strike(x, sideKey, unlimited) {
    const S = this.sides[sideKey];
    if (!unlimited) { if (S.strikes <= 0) { if (sideKey === 'L') this.say('Tiada lagi tembakan artileri', '#e9a37a'); return false; } S.strikes--; }
    const warn = sideKey === 'R';
    for (let i = 0; i < tune.artyShells; i++) {
      const tx = clamp(x + (rng() * 2 - 1) * tune.artySpread, 10, this.width - 10);
      this.shells.push({ kind: 'arty', wait: tune.artyDelay + (warn ? 1.2 : 0) + i * 0.28, x: tx, y: -60, vx: (rng() - 0.5) * 60, vy: 950, side: sideKey, tx, whistled: false, rot: 0 });
    }
    if (sideKey === 'L') this.say(`Artileri ditembak${unlimited ? '' : ` (baki ${S.strikes})`}`, '#ffd28a');
    else this.say('Artileri musuh masuk! Lihat bulatan merah', '#e98f7a');
    return true;
  }
  densest(sideKey) {
    const E = this.soldiers.filter(s => s.side === sideKey && s.alive && !s.gone);
    if (!E.length) return null;
    let best = E[0].x, bn = 0;
    for (const e of E) { const n = E.filter(o => Math.abs(o.x - e.x) < 90).length + (e.type === 'mg' ? 1 : 0); if (n > bn) { bn = n; best = e.x; } }
    return best;
  }
  reinforce(type) {
    const cost = { rifle: tune.costReinfRifle, mg: tune.costReinfMG, mortar: tune.costReinfMortar }[type];
    if (!this.camp || this.over) return;
    if (this.camp.money < cost) { this.say(`Perbendaharaan tidak cukup (${cost})`, '#e9a37a'); return; }
    this.camp.money -= cost;
    const n = type === 'rifle' ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const rec = makeRecord(type, 'aster', 0); rec.fresh = true;
      this.sides.L.roster.push(rec);
      const s = this.makeSoldier('L', rec, 20 + i * 18);
      s.state = 'idle';
    }
    this.say(`Bala bantuan tiba: ${n} ${TYPE_MS[type]}`, '#cfe3b0'); sfx.thump();
  }
  command(order) {
    const S = this.sides.L; if (S.order === order) return;
    S.order = order;
    this.say(order === 'advance' ? 'Arahan: MARA!' : order === 'hold' ? 'Arahan: TAHAN kedudukan' : 'Arahan: UNDUR', '#f3e6c4');
    if (order !== 'retreat') for (const s of this.soldiers) if (s.side === 'L' && s.state === 'retreat' && s.morale > tune.routMorale) s.state = 'idle';
  }

  // ---- Update ------------------------------------------------------------------------------
  update(dt) {
    if (this.report) { if (pressed('Enter') || pressed('Space') || UI.click()) this.done = true; return; }
    this.input(dt);
    if (this.sandbox && this.setup) { this.camera(dt); return; }
    for (let i = 0; i < this.speed; i++) this.sim(dt);
    this.camera(dt);
  }
  input(dt) {
    // camera: keys, drag, wheel
    let pan = 0;
    if (down.has('KeyA') || down.has('ArrowLeft')) pan -= 1;
    if (down.has('KeyD') || down.has('ArrowRight')) pan += 1;
    if (pan) { this.cam.x += pan * tune.camPanSpeed * dt; this.cam.manual = 3; }
    if (mouse.dragDX) { this.cam.x -= mouse.dragDX / ZOOM; this.cam.manual = 3; }
    if (mouse.wheel) { this.cam.x += mouse.wheel * 120; this.cam.manual = 3; }
    if (pressed('KeyT')) { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 4 : 1; }
    if (this.sandbox) return this.sandboxInput();
    if (this.over) return;
    if (UI.click()) return;
    if (mouse.clicked && mouse.y > HUD_TOP && mouse.y < HUD_BOT) this.strike(this.wx(mouse.x), 'L');
    if (pressed('KeyF')) { const x = this.densest('R'); if (x !== null) this.strike(x, 'L'); }
    if (pressed('Digit1')) this.reinforce('rifle');
    if (pressed('Digit2')) this.reinforce('mg');
    if (pressed('Digit3')) this.reinforce('mortar');
    if (pressed('KeyQ')) this.command('advance');
    if (pressed('KeyW')) this.command('hold');
    if (pressed('KeyX')) this.command('retreat');
  }
  camera(dt) {
    this.cam.manual -= dt;
    if (this.cam.manual <= 0 && !(this.sandbox && this.setup)) {
      const target = this.focusX() - VW * 0.55;
      this.cam.x += (target - this.cam.x) * Math.min(1, 1.6 * dt);
    }
    this.cam.x = clamp(this.cam.x, 0, this.width - VW);
    this.shake = Math.max(0, this.shake - 30 * dt);
    for (const f of this.feed) f.t += dt;
  }
  sim(dt) {
    this.t += dt;
    for (const s of this.soldiers) if (s.alive && !s.gone) { this.think(s, dt); s.y = this.groundAt(s.x); }
    this.updateBullets(dt);
    this.updateShells(dt);
    for (const r of this.rags) { r.update(this); if (r.fading) r.alpha -= dt / 3; }
    this.rags = this.rags.filter(r => r.alpha > 0);
    for (const p of this.props) p.update(this);
    if (this.props.length > 60) this.props.splice(0, this.props.length - 60);
    this.fx.update(this);
    // computer-run sides: orders and artillery
    for (const key of ['L', 'R']) {
      const S = this.sides[key]; if (!S.ai || this.over) continue;
      const O = this.sides[key === 'L' ? 'R' : 'L'];
      const mine = this.soldiers.filter(s => s.side === key && s.alive && !s.gone).length;
      const theirs = this.soldiers.filter(s => s.side !== key && s.alive && !s.gone).length;
      if (!this.sandbox) {
        if (S.role === 'attack' && mine < S.start * 0.3 && theirs > O.start * 0.5 && S.order !== 'retreat') { S.order = 'retreat'; this.say(`${NATIONS[S.nation].short} membatalkan serangan dan berundur!`, '#cfe3b0'); }
        if (S.role === 'defend' && S.order === 'hold' && this.t > 20 && mine > theirs * 2.2 && theirs > 0) { S.order = 'advance'; this.say(`${NATIONS[S.nation].short} melancar serangan balas!`, '#e98f7a'); }
      }
      S.artyT -= dt;
      if (S.artyT <= 0 && S.strikes > 0) { const x = this.densest(key === 'L' ? 'R' : 'L'); if (x !== null) this.strike(x, key); S.artyT = tune.enemyArtyInterval; }
    }
    this.checkEnd(dt);
  }
  updateBullets(dt) {
    const sub = 4;
    for (const b of this.bullets) {
      b.px = b.x; b.py = b.y;
      for (let k = 0; k < sub && b.life > 0; k++) {
        b.x += b.vx * dt / sub; b.y += b.vy * dt / sub; b.trav += tune.bulletSpeed * dt / sub;
        if (b.x < 0 || b.x > this.width || b.y > GROUND_BASE + 120) { b.life = 0; break; }
        if (b.y > this.groundAt(b.x)) { b.life = 0; this.fx.spawn('dust', b.x, b.y, -b.vx * 0.01, -25, 0.6, 3); break; }
        if (b.trav > 45) {
          let hitSolid = null;
          for (const s of this.solids) if (s.alive && b.x > s.x0 && b.x < s.x1 && b.y > s.y0 && b.y < s.y1) { hitSolid = s; break; }
          if (hitSolid) {
            b.life = 0; if (hitSolid.kind !== 'wreck') { hitSolid.hp -= 1.5; if (hitSolid.hp <= 0) this.breakSolid(hitSolid); }
            this.fx.spawn(hitSolid.kind === 'sandbag' ? 'dust' : 'spark', b.x, b.y, -b.vx * 0.05, -40, 0.4, 3); break;
          }
        }
        for (const s of this.soldiers) {
          if (!s.alive || s.gone || s.side === b.side) continue;
          if (Math.abs(s.x - b.x) > 40) continue;
          const hb = this.hitbox(s);
          if (b.x > hb[0] && b.x < hb[1] && b.y > hb[2] && b.y < hb[3]) {
            const head = b.y < hb[2] + 10 && this.stance(s) !== 'prone';
            s.hp -= b.dmg * (head ? 1.7 : 1); s.sup += 25; b.life = 0;
            this.fx.spawn('dust', b.x, b.y, b.vx * 0.02, -10, 0.35, 2);
            if (s.hp <= 0) this.kill(s, { x: b.x, y: b.y, r: 34, vx: b.vx * 0.18, vy: b.vy * 0.18 - 60 }, b.by);
            break;
          }
          if (Math.abs(s.y - 25 - b.y) < 38 && Math.abs(s.x - b.x) < 30) {
            if (!b.passed) b.passed = new Set();
            if (!b.passed.has(s.id)) { b.passed.add(s.id); s.sup += b.sup / (1 + tune.rankNerve * s.rank * 0.5); }
          }
        }
        if (b.life <= 0) break;
        for (const r of this.rags) { const p = r.p.hip; if (Math.abs(p.x - b.x) < 24 && Math.abs(p.y - b.y) < 24 && r.push(b.x, b.y, 16, b.vx * 0.12, b.vy * 0.12)) { b.life = 0; break; } }
      }
      b.life -= dt;
    }
    this.bullets = this.bullets.filter(b => b.life > 0);
  }
  updateShells(dt) {
    const g = tune.gravity;
    for (const s of this.shells) {
      if (s.kind === 'arty' && s.wait > 0) { s.wait -= dt; if (s.wait <= 1.1 && !s.whistled) { s.whistled = true; sfx.whistle(); } continue; }
      s.vy += g * dt * (s.kind === 'arty' ? 0.3 : 1); s.x += s.vx * dt; s.y += s.vy * dt; s.rot += dt * 10;
      const gy = this.groundAt(s.x);
      if (s.kind === 'grenade') {
        s.fuse -= dt;
        if (s.y > gy - 3) { s.y = gy - 3; s.vy *= -0.3; s.vx *= 0.55; }
        if (s.fuse <= 0) { this.explode(s.x, s.y, tune.grenadeRadius, s.side, s.by); s.dead = true; }
      } else if (s.y >= gy) {
        this.explode(s.x, gy, s.kind === 'arty' ? tune.artyRadius : tune.mortarRadius, s.side, s.by);
        s.dead = true;
      } else if (s.kind !== 'arty' && rng() < 0.3) this.fx.spawn('smoke', s.x, s.y, 0, 0, 0.6, 2, { shade: 160 });
    }
    this.shells = this.shells.filter(s => !s.dead);
  }
  active(key) { return this.soldiers.filter(s => s.side === key && s.alive && !s.gone && s.state !== 'retreat').length; }
  checkEnd(dt) {
    if (this.t < 1.5) return;
    if (this.sandbox) {
      if (!this.over) {
        const l = this.active('L'), r = this.active('R');
        if (l === 0 || r === 0) { this.over = true; this.winner = l === 0 && r === 0 ? null : l === 0 ? 'R' : 'L'; }
      }
      return;
    }
    if (!this.over) {
      const l = this.active('L'), r = this.active('R');
      const def = this.defender || 'R';
      if (l === 0 || r === 0 || this.t > tune.battleMaxTime) {
        this.over = true; this.winner = l === 0 ? 'R' : r === 0 ? 'L' : def;
        this.say(this.winner === 'L' ? 'Kemenangan! Medan dikuasai.' : 'Kita tewas di medan ini.', this.winner === 'L' ? '#cfe3b0' : '#e98f7a');
        if (this.t > tune.battleMaxTime && l && r) this.say('Masa tamat: pihak bertahan kekal', '#f3e6c4');
      }
    } else {
      this.endT += dt;
      if (this.endT > 3 && !this.report) this.finalize();
    }
  }
  finalize() {
    const lines = [], promos = [], fallen = [];
    for (const key of ['L', 'R']) {
      const S = this.sides[key], won = this.winner === key;
      for (const r of S.roster) {
        if (r.dead) { if (key === 'L') fallen.push(recLabel(r)); continue; }
        const was = r.rank0 === undefined ? rankOf(r.xp) : r.rank0;
        r.xp += 1 + (won ? 1 : 0);
        if (key === 'L' && rankOf(r.xp) > was) promos.push(`${r.name} → ${RANK_NAMES[rankOf(r.xp)]}`);
        delete r.rank0;
      }
    }
    const L = this.sides.L, R = this.sides.R;
    const aliveL = L.roster.filter(r => !r.dead).length, aliveR = R.roster.filter(r => !r.dead).length;
    this.report = {
      win: this.winner === 'L',
      lines: [
        `${NATIONS[L.nation].short}: ${L.lost} gugur, ${aliveL} terselamat`,
        `${NATIONS[R.nation].short}: ${R.lost} gugur, ${aliveR} terselamat`,
      ],
      promos, fallen,
    };
    events.push({ type: 'battle', win: this.report.win });
  }

  // ---- Sandbox ------------------------------------------------------------------------------
  sandboxInput() {
    if (pressed('Tab')) this.placeSide = this.placeSide === 'L' ? 'R' : 'L';
    const types = { Digit1: 'rifle', Digit2: 'mg', Digit3: 'mortar', Digit4: 'wall' };
    for (const k in types) if (pressed(k)) this.placeType = types[k];
    if (pressed('KeyR')) { this.resetSandbox(); return; }
    if (UI.click()) return;
    if (this.setup) {
      if (pressed('KeyZ')) this.undo();
      if (pressed('Enter')) this.startSandbox();
      if (mouse.clicked && mouse.y > HUD_TOP + 40 && mouse.y < HUD_BOT) this.place(this.wx(mouse.x));
    } else {
      if (mouse.clicked && mouse.y > HUD_TOP && mouse.y < HUD_BOT) this.strike(this.wx(mouse.x), 'L', true);
      if (pressed('KeyF')) { const x = this.densest('R'); if (x !== null) this.strike(x, 'L', true); }
    }
  }
  undo() {
    if (!this.setup || !this.placed.length) return;
    const p = this.placed.pop();
    if (p.solid) { p.solid.alive = false; this.spots = this.spots.filter(s => s.solid !== p.solid); this.solids = this.solids.filter(s => s !== p.solid); }
  }
  place(x) {
    if (this.placeType === 'wall') { const s = this.addSolid(x, 32, 30, 'sandbag', 140); this.placed.push({ solid: s, x, side: this.placeSide, type: 'wall' }); }
    else this.placed.push({ x, side: this.placeSide, type: this.placeType });
    sfx.click();
  }
  startSandbox() {
    if (!this.placed.some(p => p.type !== 'wall')) { this.say('Letak askar dahulu (klik medan)', '#e9a37a'); return; }
    this.setup = false; this.t = 0; this.over = false;
    this.layout = this.placed.slice();
    for (const p of this.placed) if (p.type !== 'wall') {
      const rec = makeRecord(p.type, this.sides[p.side].nation, 0);
      this.sides[p.side].roster.push(rec);
      const s = this.makeSoldier(p.side, rec, p.x);
      if (p.type === 'mg') s.setup = tune.mgSetup;
    }
    this.sides.L.order = 'advance'; this.sides.R.order = 'advance';
  }
  resetSandbox() { // the whole space back to the last layout
    const keep = (this.layout || this.placed).slice(), tries = this.tries, cam = this.cam.x;
    const b = new Battle({ left: { nation: 'aster', roster: [], role: 'attack' }, right: { nation: 'varn', roster: [], role: 'attack' }, sandbox: true, seedKey: 7 });
    Object.assign(this, b);
    this.tries = tries; this.cam.x = cam; this.cam.manual = 3;
    for (const p of keep) { if (p.type === 'wall') { const s = this.addSolid(p.x, 32, 30, 'sandbag', 140); this.placed.push({ solid: s, x: p.x, side: p.side, type: 'wall' }); } else this.placed.push(Object.assign({}, p)); }
  }

  // ---- Draw ---------------------------------------------------------------------------------
  draw() {
    const cx = this.cam.x, sh = this.shake, ox = sh ? (rng() - 0.5) * sh : 0, oy = sh ? (rng() - 0.5) * sh : 0;
    this.drawSky(cx);
    ctx.save(); ctx.translate(ox, oy); ctx.scale(ZOOM, ZOOM); ctx.translate(-cx, -Y0);
    this.drawGround(cx);
    for (const s of this.solids) if (s.alive) this.drawSolid(s);
    this.fx.draw('back');
    for (const p of this.props) p.draw();
    for (const r of this.rags) r.draw();
    for (const s of this.soldiers) if (s.alive && !s.gone && s.x > cx - 60 && s.x < cx + VW + 60) {
      s.J = this.poseOf(s);
      drawSoldier(s.J, s.nat, s.type, s.rank);
    }
    if (this.sandbox && this.setup) for (const p of this.placed) if (p.type !== 'wall') {
      const S = this.sides[p.side], J = pose(p.x, this.groundAt(p.x), S.dir, { stance: p.type === 'mg' ? 'prone' : p.type === 'mortar' ? 'crouch' : 'stand', hold: p.type === 'mg' ? 'mg' : p.type === 'mortar' ? 'mortar' : 'aim', type: p.type });
      drawSoldier(J, S.nation, p.type, 0, { alpha: 0.85 });
    }
    this.drawShells();
    ctx.lineCap = 'round';
    for (const b of this.bullets) { // tracers
      ctx.strokeStyle = 'rgba(255,226,150,0.9)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(b.x - b.vx * 0.012, b.y - b.vy * 0.012); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    this.drawWire();
    this.fx.draw('front');
    this.drawMarks();
    this.drawHover(cx);
    ctx.restore();
    // vignette and haze
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,14,8,0.45)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    if (this.sandbox) this.drawSandboxHud(); else this.drawHud();
    if (this.report) this.drawReport();
  }
  drawSky(cx) {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#6f6a62'); g.addColorStop(0.55, '#b3a68b'); g.addColorStop(1, '#c9b998');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,236,190,0.14)'; ctx.beginPath(); ctx.arc(W * 0.72 - cx * 0.03, 150, 46, 0, 6.283); ctx.fill();
    const cols = ['#857d70', '#6d665b'];
    [0, 1].forEach(l => {
      const par = 0.15 + l * 0.2, base = 420 + l * 60, amp = 90 - l * 30;
      ctx.fillStyle = cols[l]; ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 16) {
        const wx = x + cx * par, i = Math.floor(wx / 64), t = (wx / 64) - i, hs = this.hills[l];
        const hgt = lerp(hs[((i % 80) + 80) % 80], hs[(((i + 1) % 80) + 80) % 80], t * t * (3 - 2 * t));
        ctx.lineTo(x, base - hgt * amp);
      }
      ctx.lineTo(W, H); ctx.fill();
      if (l === 0) { // far smoke columns from other fronts
        for (let k = 0; k < 3; k++) {
          const x = ((k * 700 + 300 - cx * par) % (W + 400) + W + 400) % (W + 400) - 200;
          for (let j = 0; j < 18; j++) { // a plume of puffs leaning with the wind
            const t = j / 17, px = x + t * t * 110 + Math.sin(j * 1.7) * 6, py = 405 - t * 250, r = 12 + t * 40;
            ctx.fillStyle = `rgba(62,58,54,${0.16 * (1 - t * 0.6)})`; ctx.beginPath(); ctx.arc(px, py, r, 0, 6.283); ctx.fill();
          }
        }
      }
    });
  }
  drawGround(cx) {
    const x0 = Math.max(0, Math.floor((cx - 20) / 8) * 8), x1 = Math.min(this.width, cx + VW + 20);
    const g = ctx.createLinearGradient(0, GROUND_BASE - 40, 0, H); g.addColorStop(0, PAL.mudLight); g.addColorStop(0.25, PAL.mud); g.addColorStop(1, PAL.mudDark);
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, H + 10);
    for (let x = x0; x <= x1; x += 8) ctx.lineTo(x, this.groundAt(x));
    ctx.lineTo(x1, H + 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3a2e20'; ctx.lineWidth = 3; ctx.beginPath();
    for (let x = x0; x <= x1; x += 8) x === x0 ? ctx.moveTo(x, this.groundAt(x)) : ctx.lineTo(x, this.groundAt(x));
    ctx.stroke();
    for (let x = x0; x <= x1; x += 12) { // tufts, stones, puddles
      const i = Math.floor(x / 12), hh = hash2(i, 3, this.key), y = this.groundAt(x);
      if (hh < 0.35) { ctx.strokeStyle = PAL.olive; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y - 6); ctx.moveTo(x + 2, y); ctx.lineTo(x + 4, y - 7); ctx.stroke(); }
      else if (hh > 0.9) { ctx.fillStyle = '#6d6556'; ctx.beginPath(); ctx.ellipse(x, y + 3, 4, 2.5, 0, 0, 6.283); ctx.fill(); }
      if (hash2(i, 4, this.key) > 0.93) { ctx.fillStyle = 'rgba(130,140,140,0.35)'; ctx.beginPath(); ctx.ellipse(x, y + 8, 14, 2.5, 0, 0, 6.283); ctx.fill(); }
    }
    if (this.trenchX) { // revetment: planks and posts on the trench walls
      ctx.strokeStyle = '#4e3824'; ctx.lineWidth = 3;
      for (let x = this.trenchX - 76; x <= this.trenchX + 76; x += 11) { const y = this.groundAt(x); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 10); ctx.stroke(); }
    }
  }
  drawSolid(s) {
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2;
    const dmg = 1 - s.hp / s.max;
    if (s.kind === 'sandbag') {
      const rows = Math.max(1, Math.round((s.y1 - 6 - s.y0) / 9 * (1 - dmg * 0.4)));
      for (let r = 0; r < rows; r++) {
        const y = s.y1 - 8 - r * 9, off = r % 2 ? 6 : 0;
        for (let x = s.x0 + off - (r % 2 ? 6 : 0); x < s.x1 - 2; x += 12) {
          ctx.fillStyle = (r + Math.floor(x / 12)) % 3 ? '#a08e64' : '#8f7e56';
          ctx.beginPath(); ctx.ellipse(x + 6, y, 6.6, 4.8, 0, 0, 6.283); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x + 3, y - 1); ctx.lineTo(x + 9, y - 1); ctx.strokeStyle = 'rgba(42,35,29,0.4)'; ctx.stroke(); ctx.strokeStyle = PAL.ink;
        }
      }
    } else if (s.kind === 'bunker') {
      const w = s.x1 - s.x0, h = s.y1 - s.y0;
      ctx.fillStyle = '#7d7a70'; ctx.fillRect(s.x0, s.y0 + 6, w, h - 6); ctx.strokeRect(s.x0, s.y0 + 6, w, h - 6);
      ctx.fillStyle = '#8f8b80'; ctx.fillRect(s.x0 - 5, s.y0, w + 10, 8); ctx.strokeRect(s.x0 - 5, s.y0, w + 10, 8);
      ctx.fillStyle = '#1e1b17'; ctx.fillRect(s.x0 + 8, s.y0 + 12, w - 16, 5);
      ctx.fillStyle = 'rgba(80,90,50,0.5)'; ctx.fillRect(s.x0 - 5, s.y0, w * 0.4, 3);
      if (dmg > 0.4) { ctx.strokeStyle = '#2a2622'; ctx.beginPath(); ctx.moveTo(s.x0 + w * 0.3, s.y0 + 8); ctx.lineTo(s.x0 + w * 0.4, s.y0 + 20); ctx.lineTo(s.x0 + w * 0.35, s.y1 - 4); ctx.stroke(); }
    } else if (s.kind === 'wreck') { // a burnt-out lorry
      const w = s.x1 - s.x0, b = s.y1 - 6;
      ctx.fillStyle = '#3c342c'; ctx.fillRect(s.x0, b - 22, w * 0.68, 16); ctx.strokeRect(s.x0, b - 22, w * 0.68, 16);
      ctx.beginPath(); ctx.moveTo(s.x0 + w * 0.7, b - 6); ctx.lineTo(s.x0 + w * 0.7, b - 28); ctx.lineTo(s.x0 + w * 0.88, b - 28); ctx.lineTo(s.x1, b - 14); ctx.lineTo(s.x1, b - 6); ctx.closePath();
      ctx.fillStyle = '#463b30'; ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#8a4a2a'; ctx.fillRect(s.x0 + 8, b - 18, 10, 4); ctx.fillRect(s.x0 + 30, b - 12, 6, 3);
      ctx.fillStyle = '#1c1915';
      for (const wx of [s.x0 + 12, s.x0 + w * 0.55, s.x1 - 10]) { ctx.beginPath(); ctx.arc(wx, b - 3, 7, 0, 6.283); ctx.fill(); }
      ctx.strokeStyle = 'rgba(30,28,25,0.35)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(s.x0 + 20, b - 24); ctx.quadraticCurveTo(s.x0 + 10, b - 60, s.x0 + 40, b - 90); ctx.stroke();
    }
  }
  drawWire() {
    for (const [a, b] of this.wires) {
      ctx.strokeStyle = '#3a3028'; ctx.lineWidth = 2;
      for (let x = a; x <= b; x += 35) { const y = this.groundAt(x); ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y - 20); ctx.moveTo(x + 6, y); ctx.lineTo(x - 6, y - 20); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(70,64,58,0.9)'; ctx.lineWidth = 1;
      for (let x = a; x < b; x += 8) { const y = this.groundAt(x); ctx.beginPath(); ctx.ellipse(x + 4, y - 10, 6, 9, 0.4, 0, 6.283); ctx.stroke(); }
    }
  }
  drawShells() {
    for (const s of this.shells) {
      if (s.kind === 'arty' && s.wait > 0) continue;
      ctx.save(); ctx.translate(s.x, s.y);
      if (s.kind === 'grenade') { ctx.rotate(s.rot); ctx.fillStyle = '#3b3a30'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(0, 0, 3, 4, 0, 0, 6.283); ctx.fill(); ctx.stroke(); ctx.fillRect(-1, -8, 2, 5); }
      else { ctx.rotate(Math.atan2(s.vy, s.vx)); ctx.fillStyle = '#4a463c'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(0, 0, 7, 3, 0, 0, 6.283); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#6a6250'; ctx.fillRect(-9, -2, 3, 4); }
      ctx.restore();
    }
  }
  drawMarks() { // where artillery is about to land: red dashes for the enemy's, pencil for ours
    for (const s of this.shells) {
      if (s.kind !== 'arty' || s.wait <= 0) continue;
      const y = this.groundAt(s.tx), a = 0.4 + 0.4 * Math.sin(this.t * 10);
      ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
      ctx.strokeStyle = s.side === 'R' ? `rgba(200,40,30,${a + 0.2})` : `rgba(240,230,200,${a})`;
      ctx.beginPath(); ctx.ellipse(s.tx, y - 2, tune.artyRadius * 0.45, 10, 0, 0, 6.283); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  drawHover(cx) {
    if (mouse.y < HUD_TOP || mouse.y > HUD_BOT) return;
    const wx = this.wx(mouse.x), wy = this.wy(mouse.y);
    let best = null, bd = 26;
    for (const s of this.soldiers) if (s.alive && !s.gone && s.side === 'L') { const d = Math.hypot(s.x - wx, s.y - 25 - wy); if (d < bd) { bd = d; best = s; } }
    if (!best) return;
    ctx.strokeStyle = 'rgba(255,240,200,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(best.x, best.y + 2, 16, 5, 0, 0, 6.283); ctx.stroke();
    const r = best.rec;
    UI.tips.push([`${recLabel(r)} · ${TYPE_MS[best.type]}`, `Pangkat: ${RANK_NAMES[best.rank]} (xp ${r.xp})`, `Musuh ditumbangkan: ${r.kills}`, `Semangat: ${Math.round(best.morale)} · Tekanan: ${Math.round(best.sup)}`, this.inCover(best) ? 'Berlindung' : best.state === 'move' ? 'Sedang mara' : best.state === 'retreat' ? 'Berundur!' : 'Terdedah']);
  }
  hudStrip() {
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, HUD_TOP, W, 4);
    drawPaper(0, 0, W, HUD_TOP, 21);
    ctx.fillStyle = 'rgba(42,35,29,0.85)'; ctx.fillRect(0, HUD_BOT, W, H - HUD_BOT);
  }
  sideTag(key, x, align) {
    const S = this.sides[key], N = NATIONS[S.nation];
    const all = this.soldiers.filter(s => s.side === key && s.alive && !s.gone);
    const n = all.length, mor = n ? all.reduce((a, s) => a + s.morale, 0) / n / 100 : 0;
    const vet = all.filter(s => s.rank > 0).length;
    ctx.fillStyle = N.main; ctx.fillRect(align === 'left' ? x : x - 16, 12, 16, 16); ctx.strokeStyle = PAL.ink; ctx.strokeRect(align === 'left' ? x : x - 16, 12, 16, 16);
    const tx = align === 'left' ? x + 24 : x - 24;
    text(`${N.short.toUpperCase()}  ${n} askar${vet ? ` (${vet} berpengalaman)` : ''}`, tx, 20, 16, PAL.ink, align, FONT, 'bold');
    text('semangat', tx + (align === 'left' ? 0 : -150), 42, 13, PAL.inkSoft, 'left');
    bar(tx + (align === 'left' ? 80 : -70), 36, 70, 11, mor, mor > 0.4 ? PAL.green : PAL.red);
    UI.tip(align === 'left' ? x : x - 340, 6, 340, 46, [`${N.name}`, `${n} askar di medan, ${S.lost} gugur`, `Semangat purata ${Math.round(mor * 100)}: bawah ${tune.routMorale} askar lari`, key === 'L' ? `Semangat awal datang dari Sokongan Rakyat dan pangkat` : '']);
  }
  drawHud() {
    this.hudStrip();
    this.sideTag('L', 14, 'left'); this.sideTag('R', W - 14, 'right');
    const left = Math.max(0, tune.battleMaxTime - this.t), mm = Math.floor(left / 60), ss = Math.floor(left % 60);
    text(this.title, W / 2, 16, 15, PAL.inkSoft);
    text(`${mm}:${String(ss).padStart(2, '0')}   Artileri ×${this.sides.L.strikes}   Perbendaharaan ${this.camp ? this.camp.money : 0}`, W / 2, 40, 17, PAL.ink, 'center', FONT, 'bold');
    UI.tip(W / 2 - 210, 28, 420, 24, ['Masa · Artileri · Perbendaharaan', `Masa tamat: pihak bertahan menang`, `Artileri dari Kesiagaan Tentera: klik medan, atau F`, `Bala bantuan dibayar dari perbendaharaan`]);
    // feed
    this.feed.forEach((f, i) => { const a = clamp(1 - (f.t - 6) / 2, 0, 1); if (a <= 0) return; ctx.globalAlpha = a; text(f.msg, W - 16, HUD_TOP + 22 + i * 22, 15, f.color, 'right', FONT, 'bold'); ctx.globalAlpha = 1; });
    // orders and reinforcements
    const S = this.sides.L, y = HUD_BOT + 8, hh = 42;
    UI.button(12, y, 118, hh, 'Q MARA', () => this.command('advance'), S.order === 'advance', !this.over, ['Mara', 'Askar mara berselang dari perlindungan', 'ke perlindungan: separuh bergerak,', 'separuh lagi menembak.'], 15);
    UI.button(136, y, 118, hh, 'W TAHAN', () => this.command('hold'), S.order === 'hold', !this.over, ['Tahan', 'Askar kekal di perlindungan dan menembak.'], 15);
    UI.button(260, y, 118, hh, 'X UNDUR', () => this.command('retreat'), S.order === 'retreat', !this.over, ['Undur', 'Semua askar lari ke belakang.', 'Pertempuran kalah, tetapi', 'yang terselamat kekal dalam divisyen.'], 15);
    const m = this.camp ? this.camp.money : 0;
    UI.button(410, y, 210, hh, `1 +3 SENAPANG (${tune.costReinfRifle})`, () => this.reinforce('rifle'), false, !this.over && m >= tune.costReinfRifle, ['Bala bantuan: 3 Rifleman (Rekrut)', 'Tiba dari kiri. Dibayar dari perbendaharaan.'], 14);
    UI.button(626, y, 190, hh, `2 +MESINGAN (${tune.costReinfMG})`, () => this.reinforce('mg'), false, !this.over && m >= tune.costReinfMG, ['Bala bantuan: 1 Machine Gunner', 'Menekan musuh dengan tembakan berturut.'], 14);
    UI.button(822, y, 180, hh, `3 +MORTAR (${tune.costReinfMortar})`, () => this.reinforce('mortar'), false, !this.over && m >= tune.costReinfMortar, ['Bala bantuan: 1 Mortar', 'Menembak melengkung ke kumpulan musuh.'], 14);
    UI.button(1034, y, 110, hh, `T ×${this.speed}`, () => { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 4 : 1; }, this.speed > 1, true, ['Kelajuan simulasi'], 15);
    text('klik = artileri', 1210, y + 13, 14, '#e8dcc0'); text('A/D = kamera', 1210, y + 31, 14, '#e8dcc0');
  }
  drawSandboxHud() {
    this.hudStrip();
    text('SANDBOX PERTEMPURAN', 18, 20, 18, PAL.ink, 'left', SERIF, 'bold');
    if (this.setup) {
      text(`Letak untuk: ${NATIONS[this.sides[this.placeSide].nation].short.toUpperCase()} (Tab tukar) · klik medan untuk letak · Enter mula · Z undo · R reset`, 18, 42, 14, PAL.inkSoft, 'left');
    } else {
      const l = this.active('L'), r = this.active('R');
      text(`Aster ${l}  ·  Varn ${r}   ·  klik = artileri (tanpa had) · F auto · R reset · T laju ×${this.speed}`, 18, 42, 14, PAL.inkSoft, 'left');
      if (this.over) text(this.winner ? `${NATIONS[this.sides[this.winner].nation].short} menang · R untuk ulang susunan` : 'Semua tumbang · R untuk ulang', W / 2, HUD_TOP + 40, 22, '#fff2cf', 'center', FONT, 'bold');
    }
    const y = HUD_BOT + 8, hh = 42, opts = [['rifle', '1 SENAPANG'], ['mg', '2 MESINGAN'], ['mortar', '3 MORTAR'], ['wall', '4 KARUNG PASIR']];
    opts.forEach(([t, l], i) => UI.button(12 + i * 176, y, 168, hh, l, () => { this.placeType = t; }, this.placeType === t, this.setup, null, 14));
    UI.button(724, y, 150, hh, this.placeSide === 'L' ? 'TAB: ASTER' : 'TAB: VARN', () => { this.placeSide = this.placeSide === 'L' ? 'R' : 'L'; }, true, this.setup, null, 14);
    UI.button(880, y, 120, hh, 'ENTER MULA', () => this.startSandbox(), false, this.setup, null, 14);
    UI.button(1006, y, 110, hh, 'R RESET', () => this.resetSandbox(), false, true, null, 14);
    UI.button(1122, y, 70, hh, 'Z', () => this.undo(), false, this.setup, ['Undo: buang yang terakhir diletak'], 14);
    // the try-list
    const tl = [['blast', 'Tumbangkan 4 askar dengan satu letupan'], ['wall', 'Pecahkan tembok karung pasir atau kubu'], ['promo', 'Seorang askar naik pangkat di medan']];
    drawPaper(W - 360, HUD_TOP + 12, 344, 96, 33);
    text('CUBA:', W - 346, HUD_TOP + 28, 14, PAL.ink, 'left', FONT, 'bold');
    tl.forEach(([k, l], i) => {
      const yy = HUD_TOP + 50 + i * 20, ok = this.tries[k];
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.strokeRect(W - 346, yy - 6, 12, 12);
      if (ok) { ctx.strokeStyle = PAL.red; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(W - 344, yy); ctx.lineTo(W - 340, yy + 5); ctx.lineTo(W - 331, yy - 8); ctx.stroke(); }
      text(l, W - 328, yy, 13, ok ? PAL.inkSoft : PAL.ink, 'left');
    });
    if (this.setup && mouse.y > HUD_TOP + 40 && mouse.y < HUD_BOT) { // ghost of what a click places
      const wx = this.wx(mouse.x), S = this.sides[this.placeSide];
      ctx.save(); ctx.scale(ZOOM, ZOOM); ctx.translate(-this.cam.x, -Y0); ctx.globalAlpha = 0.45;
      if (this.placeType === 'wall') { ctx.fillStyle = '#a08e64'; const g = this.groundAt(wx); ctx.fillRect(wx - 16, g - 30, 32, 30); }
      else drawSoldier(pose(wx, this.groundAt(wx), S.dir, { stance: 'stand', hold: this.placeType === 'mortar' ? 'none' : 'aim', type: this.placeType }), S.nation, this.placeType, 0);
      ctx.restore(); ctx.globalAlpha = 1;
    }
    this.feed.forEach((f, i) => { const a = clamp(1 - (f.t - 5) / 2, 0, 1); if (a <= 0) return; ctx.globalAlpha = a; text(f.msg, 18, HUD_TOP + 22 + i * 22, 15, f.color, 'left', FONT, 'bold'); ctx.globalAlpha = 1; });
  }
  drawReport() {
    const r = this.report;
    ctx.fillStyle = 'rgba(20,14,10,0.55)'; ctx.fillRect(0, 0, W, H);
    const x = W / 2 - 330, y = 110, w = 660, h = 470;
    drawPaper(x, y, w, h, 51);
    text('LAPORAN OPERASI', W / 2, y + 40, 28, PAL.ink, 'center', SERIF, 'bold');
    text(this.title, W / 2, y + 74, 16, PAL.inkSoft);
    stamp(r.win ? 'BERJAYA' : 'GAGAL', x + w - 110, y + 46, -0.2, r.win ? PAL.green : PAL.red, 22);
    r.lines.forEach((l, i) => text(l, x + 40, y + 116 + i * 26, 17, PAL.ink, 'left'));
    let yy = y + 186;
    text('NAIK PANGKAT:', x + 40, yy, 15, PAL.ink, 'left', FONT, 'bold');
    const pr = r.promos.length ? r.promos.slice(0, 6).join(', ') + (r.promos.length > 6 ? ` +${r.promos.length - 6}` : '') : 'tiada';
    this.wrap(pr, x + 40, yy + 24, w - 80, 15, PAL.green);
    yy += 96;
    text('GUGUR:', x + 40, yy, 15, PAL.ink, 'left', FONT, 'bold');
    const fl = r.fallen.length ? r.fallen.slice(0, 8).join(', ') + (r.fallen.length > 8 ? ` +${r.fallen.length - 8} lagi` : '') : 'tiada';
    this.wrap(fl, x + 40, yy + 24, w - 80, 15, PAL.red);
    text('Askar yang terselamat dapat pengalaman: +1 xp, +1 lagi jika menang.', W / 2, y + h - 62, 14, PAL.inkSoft);
    UI.button(W / 2 - 120, y + h - 44, 240, 34, 'ENTER: KEMBALI KE MEJA', () => { this.done = true; }, true, true, null, 14);
  }
  wrap(s, x, y, w, size, color) {
    ctx.font = `${size}px ${FONT}`;
    const words = s.split(' '); let line = '', yy = y;
    for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (ctx.measureText(t).width > w && line) { text(line, x, yy, size, color, 'left'); line = wd; yy += size + 6; } else line = t; }
    if (line) text(line, x, yy, size, color, 'left');
  }
}
