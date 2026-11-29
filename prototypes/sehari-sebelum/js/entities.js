// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// Creatures: people, rats, dogs, walkers, runners, bloaters. Perception by sight, sound and smell;
// zombie memory that grows with virus level; attacks, bashing barricades, gore, turning.
'use strict';

let G = null; // the running game: player, creatures, time, weather...
const isZombie = e => e.kind === 'walker' || e.kind === 'runner' || e.kind === 'bloater';
const isLiving = e => e.alive && !isZombie(e) && !(e.infected && e.hostile);
const hostile = e => e.alive && (isZombie(e) || e.hostile);
let ENT_ID = 1;

function addEnt(e) {
  e.id = ENT_ID++; e.alive = e.alive !== false; e.vx = 0; e.vz = 0; e.rot = e.rot ?? rr(0, 6.28); e.ai = e.ai || 'idle';
  e.percT = rr(0, 0.25); e.atkT = 0; e.atkCd = 0; e.stunT = 0; e.downT = 0; e.burnT = 0; e.path = null; e.pathI = 0; e.repath = 0; e.stuck = 0; e.deadT = 0; e.hurt = 0; e.anim = { speed: 0, mode: 'idle', atk: 0 };
  e.y = groundY(e.x, e.z);
  e.fig.root.position.set(e.x, e.y, e.z);
  GFX.scene.add(e.fig.root);
  G.ents.push(e);
  return e;
}
function removeEnt(e) { GFX.scene.remove(e.fig.root); const i = G.ents.indexOf(e); if (i >= 0) G.ents.splice(i, 1); }

function humanLook(o = {}) {
  return { skin: o.skin ?? pick(SKINS), shirt: o.shirt ?? pick(SHIRTS), pants: o.pants ?? pick(PANTS), hair: o.hair ?? pick(HAIRS), female: o.female ?? chance(0.5), sleeves: chance(0.4), scarf: chance(0.15) ? pick(SHIRTS) : 0 };
}
function spawnNpc(x, z, home, look) {
  const lk = look || humanLook();
  const e = addEnt({ kind: 'npc', x, z, r: 0.3, hp: tune.npc_hp, maxHp: tune.npc_hp, fig: makeHuman(Object.assign({ kind: 'npc' }, lk)), look: lk, home, name: pick(NPC_NAMES), ai: 'home', brave: chance(0.3), nextGo: G.time + rr(0.2, 3) });
  return e;
}
function spawnZombie(kind, x, z, look, level = 1, name) {
  const lk = look || humanLook();
  const hp = kind === 'runner' ? tune.runner_hp : kind === 'bloater' ? tune.bloater_hp : tune.walker_hp;
  const e = addEnt({ kind, x, z, r: kind === 'bloater' ? 0.42 : 0.3, hp: hp * rr(0.85, 1.15), maxHp: hp, fig: makeHuman(Object.assign({ kind, level }, lk)), look: lk, ai: 'wander', turnedAt: G.time, baseLevel: level, level, name, speedK: rr(0.8, 1.25), groanT: rr(2, 9) });
  return e;
}
function spawnRat(x, z, infected) {
  return addEnt({ kind: 'rat', x, z, r: 0.12, hp: tune.rat_hp, maxHp: tune.rat_hp, fig: makeRat(infected), infected, hostile: infected, infectedAt: infected ? G.time : null, ai: 'wander', speedK: rr(0.8, 1.2), small: true });
}
function spawnDog(x, z, home, coat) {
  return addEnt({ kind: 'dog', x, z, r: 0.28, hp: tune.dog_hp, maxHp: tune.dog_hp, fig: makeDog(false, coat), coat, home, ai: 'wander', speedK: rr(0.9, 1.1) });
}

// a person or animal becomes infected; turnAt in game hours
function infect(e, srcKind) {
  if (e.infected || !e.alive || isZombie(e)) return;
  e.infected = true; e.infectedAt = G.time;
  if (e.kind === 'npc') {
    const base = srcKind === 'zombie' ? rr(1, 3) : rr(tune.incubation_min, tune.incubation_max);
    let at = G.time + base / world.opts.virusMul;
    if (at < 30) at = Math.max(at, 30 + rr(0, 4)); // nobody turns before the morning of day 2
    e.turnAt = at;
  } else if (e.kind === 'dog') { e.turnAt = G.time + tune.animal_incubation * rr(0.7, 1.4) / world.opts.virusMul; }
  else if (e.kind === 'rat') { e.hostile = true; replaceFig(e, makeRat(true)); }
  G.stats.infected++;
}
function replaceFig(e, fig) { GFX.scene.remove(e.fig.root); e.fig = fig; fig.root.position.set(e.x, e.y, e.z); GFX.scene.add(fig.root); }

// NPC / player body rising as a zombie
function turnIntoZombie(e) {
  const kind = G.time >= tune.runner_from_hour && chance(tune.runner_chance) ? 'runner' : 'walker';
  const z = spawnZombie(kind, e.x, e.z, e.look, 1, e.name);
  z.rot = e.rot; z.ai = 'wander';
  if (e.kind === 'npc') { removeEnt(e); if (G.seenRecently(e)) logMsg(`${e.name} telah bertukar menjadi zombie...`, 'bad'); }
  return z;
}

// ---------------- noise and scent ----------------
function emitNoise(x, z, r, src) {
  const mul = (1 - G.wx.rain * (1 - tune.rain_noise_mul)) * (G.wx.thunderMask > 0 ? 0.5 : 1);
  G.noises.push({ x, z, r: r * mul, src });
  if (src === G.player && r > 4) G.lastPlayerNoise = Math.max(G.lastPlayerNoise || 0, r * mul);
}
function playerScent() {
  const p = G.player, b = p.body;
  let s = tune.scent_base + (bodyBleeding(b) > 0.1 || b.bloody > 0.3 ? tune.scent_blood : 0) + (b.blood < 90 && bodyBleeding(b) > 0 ? 2 : 0);
  s *= 1 - G.wx.rain * (1 - tune.rain_scent_mul);
  if (p.indoors) s *= 0.7;
  return s;
}

// ---------------- perception ----------------
function sightRangeOf(tgt, z) {
  let r = GFX.night || G.lightLevel < 0.35 ? tune.sight_night : tune.sight_day;
  if (tgt === G.player) { if (G.player.flash && G.lightLevel < 0.5) r = Math.max(r, tune.sight_flashlight); if (G.player.mode === 'sneak') r *= 0.6; }
  if (tgt.indoorsDark) r *= 0.8;
  r *= 1 - G.wx.fog * 0.45; r *= 1 - G.wx.rain * 0.15;
  if (z.level) r += (z.level - 1) * 0.8;
  return r;
}
function canSee(z, t) {
  const d = dist(z.x, z.z, t.x, t.z);
  if (d > sightRangeOf(t, z)) return false;
  if (d > 2.2) {
    const a = Math.atan2(t.x - z.x, t.z - z.z); const fov = tune.fov_deg * Math.PI / 360;
    if (Math.abs(wrapA(a - z.rot)) > fov) return false;
  }
  return losClear(z.x, z.z, t.x, t.z, true);
}
function memoryOf(z) { return (z.level || 1) * tune.memory_per_level * world.opts.memoryMul; }
function zombieLevel(z) { const climb = Math.floor((G.time - z.turnedAt) / tune.max_level_hours); const global = Math.floor(Math.max(0, G.time - 48) / 48); return clamp((z.baseLevel || 1) + climb + global, 1, 5); }

function perceive(z) {
  // pick the best visible prey
  let best = null, bd = 1e9;
  const cand = G.nearby(z.x, z.z, 20);
  for (const t of cand) {
    if (t === z || !t.alive) continue;
    if (isZombie(z) && !(t === G.player || t.kind === 'npc' || (t.kind === 'dog' && !t.hostile))) continue;
    if (!isZombie(z) && z.hostile && !(t === G.player || t.kind === 'npc' || ((t.kind === 'dog' || t.kind === 'rat') && !t.infected))) continue;
    if (t === G.player && G.player.sleepingHidden) continue;
    const d = dist(z.x, z.z, t.x, t.z); if (d > 20 || d >= bd) continue;
    if (canSee(z, t)) { best = t; bd = d; }
  }
  if (best) {
    if (z.ai !== 'chase' || z.target !== best) {
      if (isZombie(z)) { if (z.kind === 'runner') sfx('shriek', z.x, z.z, 0.9); else if (rng() < 0.6) sfx('groan', z.x, z.z, 1); alertNearby(z, best.x, best.z); }
      else if (z.kind === 'dog') sfx('bark', z.x, z.z, 0.9);
    }
    z.ai = 'chase'; z.target = best; z.lastSeen = { x: best.x, z: best.z, t: G.clock }; z.mem = memoryOf(z);
    if (best === G.player) { G.player.seenBy = (G.player.seenBy || 0) + 1; if (isZombie(z) && z.level >= tune.grudge_level) z.grudge = { x: best.x, z: best.z }; }
    return;
  }
  if (z.ai === 'chase') return; // memory handles losing the target
  // smell the player
  const p = G.player;
  if (p.alive && isZombie(z)) {
    const d = dist(z.x, z.z, p.x, p.z);
    if (d < 16) {
      const dx = (z.x - p.x) / (d || 1), dz = (z.z - p.z) / (d || 1);
      const down = dx * G.wx.windX + dz * G.wx.windZ; // zombie downwind of the player smells farther
      const eff = d * (1 - 0.35 * clamp(down / Math.max(0.2, Math.hypot(G.wx.windX, G.wx.windZ)), -1, 1));
      if (eff < playerScent() * (z.feedT > 0 ? 0.5 : 1)) { z.ai = 'investigate'; z.tx = p.x + rr(-1, 1); z.tz = p.z + rr(-1, 1); z.invT = 6; z.smelled = true; z.path = null; }
    }
  }
}
function alertNearby(src, x, z) {
  for (const o of G.nearby(src.x, src.z, 8)) if (o !== src && isZombie(o) && o.alive && o.ai !== 'chase' && o.downT <= 0) { o.ai = 'investigate'; o.tx = x + rr(-2, 2); o.tz = z + rr(-2, 2); o.invT = 8; o.path = null; }
}
function hearNoises(z) {
  if (!G.noises.length) return;
  let best = null, bv = 0;
  for (const n of G.noises) {
    if (n.src === z) continue;
    const d = dist(z.x, z.z, n.x, n.z); const r = n.r * (z.feedT > 0 ? 0.5 : 1) * (1 + ((z.level || 1) - 1) * 0.08);
    if (d < r && r - d > bv) { bv = r - d; best = n; }
  }
  if (!best) return;
  if (z.ai === 'chase' && z.target && dist(z.x, z.z, z.target.x, z.target.z) < 6) return;
  const err = dist(z.x, z.z, best.x, best.z) * 0.12;
  z.ai = 'investigate'; z.tx = best.x + rr(-err, err); z.tz = best.z + rr(-err, err); z.invT = 7; z.path = null; z.feedT = 0;
}

// ---------------- movement helpers ----------------
function steerTo(e, tx, tz, speed, dt) {
  const dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz);
  if (d < 0.05) { e.vx *= 0.8; e.vz *= 0.8; return d; }
  const want = Math.atan2(dx, dz);
  e.rot += wrapA(want - e.rot) * Math.min(1, dt * (e.kind === 'walker' ? 4 : 9));
  const sp = Math.min(speed, d / dt);
  e.vx = dx / d * sp; e.vz = dz / d * sp;
  return d;
}
function followPath(e, tx, tz, speed, dt, mode) {
  e.repath -= dt;
  const direct = dist(e.x, e.z, tx, tz) < 14 && losClear(e.x, e.z, tx, tz, false);
  if (direct) { e.path = null; return steerTo(e, tx, tz, speed, dt); }
  if (!e.path || e.repath <= 0 || (e.ptx !== undefined && dist(e.ptx, e.ptz, tx, tz) > 2)) {
    if (G.pathBudget > 0) { G.pathBudget--; e.path = findPath(e.x, e.z, tx, tz, mode); e.pathI = 0; e.ptx = tx; e.ptz = tz; e.repath = rr(1.2, 2.2); }
  }
  if (e.path && e.pathI < e.path.length) {
    const [wx, wz] = e.path[e.pathI];
    const d = steerTo(e, wx, wz, speed, dt);
    if (d < 0.4) e.pathI++;
    return dist(e.x, e.z, tx, tz);
  }
  return steerTo(e, tx, tz, speed, dt);
}
function separate(e) {
  for (const o of G.nearby(e.x, e.z, 1.2)) {
    if (o === e || !o.alive || o === G.player && false) continue;
    const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz), m = e.r + o.r;
    if (d < m && d > 1e-4) { const p = (m - d) * 0.5; e.x += dx / d * p; e.z += dz / d * p; }
  }
}

// ---------------- damage ----------------
function damageEnt(e, dmg, src, o = {}) {
  if (!e.alive) return;
  if (e === G.player) return damagePlayer(dmg, src, o);
  e.hp -= dmg; e.hurt = 1;
  const dir = o.dir || [0, 0];
  const y = e.y + (e.small ? 0.1 : e.kind === 'dog' ? 0.5 : 1.3);
  bloodBurst(e.x, y, e.z, o.gore || 1, dir);
  if (o.knock) { e.x += dir[0] * o.knock; e.z += dir[1] * o.knock; collide(e); }
  e.stunT = Math.max(e.stunT, o.stun || 0.25);
  if (isZombie(e) && src === G.player) { if (e.ai !== 'chase') { e.ai = 'chase'; e.target = G.player; e.lastSeen = { x: G.player.x, z: G.player.z, t: G.clock }; e.mem = memoryOf(e); } }
  if (e.kind === 'npc' && src && hostile(src)) { e.ai = 'flee'; e.fleeFrom = src; if (chance(0.5)) sfx('scream', e.x, e.z, 1); emitNoise(e.x, e.z, 14, e); }
  if (e.kind === 'dog' && src === G.player && !e.hostile) { e.ai = 'flee'; e.fleeFrom = src; }
  if (e.hp <= 0) killEnt(e, src, o);
  else if (o.down && (isZombie(e) || e.kind === 'npc') && e.kind !== 'bloater') { e.downT = rr(1.6, 2.8); e.ai = isZombie(e) ? e.ai : e.ai; }
}
function killEnt(e, src, o = {}) {
  e.alive = false; e.ai = 'dead'; e.deadT = 0; e.fallBack = chance(0.5);
  if (isZombie(e)) { G.stats.kills += src === G.player ? 1 : 0; if (src === G.player) state.score += 10; }
  // dismemberment
  if (o.heavy && (isZombie(e) || e.kind === 'npc') && rng() < o.heavy) {
    const which = o.head ? 'head' : pick(['head', 'armL', 'armR']);
    const gib = detachPart(e.fig, which);
    if (gib) { const d = o.dir || [0, 0]; addGib(gib, e.x, e.y + 1.5, e.z, d[0] * rr(2, 5) + rr(-1, 1), rr(2.5, 5), d[1] * rr(2, 5) + rr(-1, 1)); bloodBurst(e.x, e.y + 1.4, e.z, 2.5, d); }
  }
  bloodDecal(e.x, e.z, 0.6, isZombie(e) || e.kind === 'npc' ? 0.6 : 0.2);
  if (e.kind === 'bloater') { explode(e.x, e.z, e); }
  if (e.kind === 'npc' || isZombie(e)) {
    // the body becomes a searchable container; a bitten person rises later
    const c = { kind: 'container', type: 'mayat', x: e.x, z: e.z, items: rollLoot('mayat'), name: isZombie(e) ? 'Mayat Zombie' : `Mayat ${e.name}`, id: world.containers.length, corpse: e };
    if (isZombie(e)) c.items = c.items.slice(0, 1);
    world.containers.push(c); addInteract(c); e.corpseBox = c;
    if (e.kind === 'npc' && (e.infected || (src && isZombie(src)))) e.riseAt = G.time + rr(0.8, 2.5) / world.opts.virusMul;
  }
  if (e.kind === 'npc') { G.stats.deadNpc++; if (G.seenRecently(e)) logMsg(`${e.name} telah mati.`, 'bad'); }
  if (e.kind === 'rat') sfx('squeak', e.x, e.z, 0.6);
}

function explode(x, z, src) {
  sfx('explode', x, z, 1);
  emitNoise(x, z, 22, src);
  spawn('gas', x, groundY(x, z) + 0.6, z, 40, 2.5, { up: 0.4, life: 3 });
  bloodBurst(x, groundY(x, z) + 1, z, 4);
  for (let k = 0; k < 5; k++) bloodDecal(x + rr(-2, 2), z + rr(-2, 2), rr(0.6, 1.3));
  G.gas.push({ x, z, r: 3.6, t: 14 });
  for (const o of G.nearby(x, z, 3)) {
    if (!o.alive || o === src) continue;
    const d = dist(x, z, o.x, o.z); if (d > 2.6) continue;
    const dir = [(o.x - x) / (d || 1), (o.z - z) / (d || 1)];
    if (o === G.player) { damagePlayer(14, src, { blast: true, dir }); }
    else damageEnt(o, 28 * (1 - d / 3), src, { dir, knock: 1.2, down: true });
  }
  GFX.shake = Math.max(GFX.shake, dist(x, z, G.player.x, G.player.z) < 12 ? 0.9 : 0.2);
}

// creature hits the player: choose body part and wound
function zombieHitsPlayer(z) {
  const p = G.player, b = p.body;
  const small = z.kind === 'rat', dog = z.kind === 'dog';
  let part;
  const r = rng();
  if (small) part = r < 0.5 ? 'kakiKiri' : 'kakiKanan';
  else if (dog) part = pick(['kakiKiri', 'kakiKanan', 'lenganKiri', 'lenganKanan']);
  else part = r < 0.12 ? 'kepala' : r < 0.45 ? 'badan' : r < 0.62 ? 'lenganKiri' : r < 0.8 ? 'lenganKanan' : r < 0.9 ? 'kakiKiri' : 'kakiKanan';
  const slot = part === 'kepala' ? 'kepala' : part.startsWith('kaki') ? 'kaki' : 'badan';
  const prot = p.equip[slot] ? ITEMS[p.equip[slot].id].protect || 0 : 0;
  if (rng() < prot * 0.6) { logMsg(`Serangan tersekat oleh ${ITEMS[p.equip[slot].id].name}.`, 'info'); sfx('hitWood', p.x, p.z, 0.5); return; }
  const roll = rng() * (1 - prot * 0.5);
  let kind = small ? (roll < 0.6 ? 'calar' : 'gigitan') : roll < 0.45 ? 'calar' : roll < 0.75 ? 'luka' : 'gigitan';
  if (z.kind === 'runner' && chance(0.12) && part.startsWith('kaki')) kind = 'patah';
  if (dog && chance(0.08)) kind = 'patah';
  const vChance = { calar: small ? 0.25 : 0.12, luka: 0.35, gigitan: small ? 0.6 : 0.95, patah: 0 }[kind];
  const virus = (z.infected || isZombie(z)) && rng() < vChance;
  addWound(b, part, kind, { virus, mul: tune.zombie_damage });
  if (kind === 'patah') { addWound(b, part, 'luka', { mul: 0.3 }); }
  p.hurt = 1; G.fx.hurt = 1;
  sfx('hurt', p.x, p.z, 1); sfx('hitFlesh', p.x, p.z, 0.7);
  bloodBurst(p.x, p.y + 1.1, p.z, 1.2, [Math.sin(z.rot), Math.cos(z.rot)]);
  const names = { calar: 'Calar', luka: 'Luka dalam', gigitan: 'GIGITAN', patah: 'TULANG PATAH' };
  logMsg(`${names[kind]} pada ${PART_NAMES[part].toLowerCase()}!${virus && kind === 'gigitan' ? ' Anda rasa panas menjalar...' : ''}`, 'bad');
  if (b.parts.badan.hp <= 0 || b.parts.kepala.hp <= 0) die(b, 'zombie');
}
function damagePlayer(dmg, src, o = {}) {
  const p = G.player, b = p.body;
  if (o.blast) { addWound(b, 'badan', 'luka', { mul: 0.8 }); if (chance(0.4)) addWound(b, pick(['kakiKiri', 'kakiKanan']), 'patah'); p.x += o.dir[0] * 1.5; p.z += o.dir[1] * 1.5; collide(p); p.hurt = 1; G.fx.hurt = 1; logMsg('Letupan menghentam anda!', 'bad'); if (b.parts.badan.hp <= 0) die(b, 'blast'); return; }
  if (o.fire) { addWound(b, pick(PARTS), 'terbakar', { mul: 0.5 }); p.hurt = 0.6; G.fx.hurt = 0.6; if (b.parts.badan.hp <= 0) die(b, 'fire'); return; }
}

// ---------------- per-creature update ----------------
function updateCreature(e, dt) {
  const f = e.fig;
  if (!e.alive) {
    e.deadT += dt;
    animateFigure(f, dt, { mode: 'dead', deadT: e.deadT * 2, fallBack: e.fallBack });
    f.root.position.set(e.x, e.y, e.z);
    if (e.riseAt && G.time >= e.riseAt && !e.risen) { e.risen = true; const z = turnIntoZombie(e); if (e.corpseBox) { removeInteract(e.corpseBox); z.items = e.corpseBox.items; } removeEnt(e); }
    return;
  }
  e.hurt = Math.max(0, e.hurt - dt * 4);
  e.stunT -= dt; e.atkCd -= dt; e.percT -= dt;
  if (e.burnT > 0) { e.burnT -= dt; if (rng() < dt * 4) spawn('ember', e.x, e.y + 1, e.z, 2, 1, { up: 1 }); e.hp -= dt * 9; if (e.hp <= 0) { killEnt(e, null); return; } }
  if (e.downT > 0) {
    e.downT -= dt; e.vx = e.vz = 0;
    animateFigure(f, dt, { mode: 'down', deadT: Math.min(1, (2.5 - e.downT) * 3) });
    f.root.position.set(e.x, e.y, e.z); f.root.rotation.y = e.rot;
    return;
  }
  if (e.kind === 'npc') updateNpc(e, dt);
  else if (isZombie(e)) updateZombie(e, dt);
  else if (e.kind === 'rat') updateRat(e, dt);
  else if (e.kind === 'dog') updateDog(e, dt);
  if (e.stunT > 0) { e.vx *= 0.3; e.vz *= 0.3; }
  moveEntity(e, e.vx * dt, e.vz * dt);
  separate(e);
  e.y = groundY(e.x, e.z);
  const hIdx = inGrid(cellOf(e.x), cellOf(e.z)) ? world.cellHouse[cellOf(e.x) * N + cellOf(e.z)] : 0;
  if (hIdx) e.y = Math.max(e.y, world.houses[hIdx - 1].base + 0.06);
  const sp = Math.hypot(e.vx, e.vz);
  e.anim.speed = sp; e.anim.hurt = e.hurt; e.anim.infected = e.hostile;
  animateFigure(f, dt, e.anim);
  f.root.position.set(e.x, e.y, e.z); f.root.rotation.y = e.rot;
}

function attackTarget(e, t, dt, reach, onHit) {
  const d = dist(e.x, e.z, t.x, t.z);
  if (e.atkT > 0) {
    e.atkT += dt / tune.zombie_attack_time; e.anim.mode = 'attack'; e.anim.atk = e.atkT;
    e.vx *= 0.2; e.vz *= 0.2;
    e.rot += wrapA(Math.atan2(t.x - e.x, t.z - e.z) - e.rot) * Math.min(1, dt * 6);
    if (e.atkT >= 1) { e.atkT = 0; e.atkCd = e.kind === 'rat' ? 1.0 : e.kind === 'dog' ? 1.1 : 1.3; if (d < reach + 0.35 && t.alive) onHit(); }
    return true;
  }
  if (d < reach && e.atkCd <= 0 && e.stunT <= 0) { e.atkT = 0.001; return true; }
  return false;
}

function hitCreature(e, t) {
  if (t === G.player) { zombieHitsPlayer(e); return; }
  const dmg = e.kind === 'rat' ? 4 : e.kind === 'dog' ? 9 : 14 * tune.zombie_damage;
  damageEnt(t, dmg, e, { dir: [Math.sin(e.rot), Math.cos(e.rot)] });
  if (t.alive && (isZombie(e) || e.hostile) && rng() < (e.kind === 'rat' ? 0.7 : 0.9)) infect(t, isZombie(e) ? 'zombie' : 'animal');
  if (!t.alive && isZombie(e)) { e.feedT = rr(8, 16); e.feedOn = t; e.ai = 'feed'; }
}

function updateZombie(z, dt) {
  z.level = zombieLevel(z);
  if (z.fig.eyes.length && z.lvlShown !== z.level) { z.lvlShown = z.level; const em = z.kind === 'runner' ? 0xff3010 : 0xc8ff40; for (const m of z.fig.eyes) m.material = fmat(0x111111, em, 0.3 + z.level * 0.35); }
  const night = GFX.night;
  let speed = z.kind === 'runner' ? tune.runner_speed * (night ? 1 : 0.6) : z.kind === 'bloater' ? tune.bloater_speed : tune.walker_speed * z.speedK * (1 + (z.level - 1) * 0.05);
  if (G.wx.fog > 0.5) speed *= 1.05;
  z.anim.mode = 'walk';
  if (z.percT <= 0) { z.percT = 0.22; if (z.ai !== 'bash' || chance(0.3)) perceive(z); }
  hearNoises(z);
  z.groanT -= dt; if (z.groanT <= 0) { z.groanT = rr(4, 12); sfx(z.kind === 'runner' && z.ai === 'chase' ? 'shriek' : 'groan', z.x, z.z, z.ai === 'chase' ? 1 : 0.7); }
  // bloaters burst when they reach you
  if (z.kind === 'bloater' && z.ai === 'chase' && z.target && dist(z.x, z.z, z.target.x, z.target.z) < 1.3) { z.popT = (z.popT || 0) + dt; if (z.popT > 1.2) { killEnt(z, null); return; } }
  switch (z.ai) {
    case 'feed': {
      z.feedT -= dt; z.anim.mode = 'feed'; z.vx = z.vz = 0;
      if (rng() < dt * 2) { spawn('blood', z.x, z.y + 0.4, z.z, 2, 1.2, { life: 0.6 }); }
      if (z.feedT <= 0 || !z.feedOn) z.ai = 'wander';
      break;
    }
    case 'chase': {
      const t = z.target;
      if (!t || !t.alive) { z.ai = 'wander'; z.target = null; break; }
      const seen = z.lastSeen && G.clock - z.lastSeen.t < 0.35;
      if (!seen) { z.mem -= dt; if (z.mem <= 0) { z.ai = 'investigate'; z.tx = z.lastSeen.x; z.tz = z.lastSeen.z; z.invT = 5 + z.level * 2; z.target = null; break; } }
      const gx = seen ? t.x : z.lastSeen.x, gz = seen ? t.z : z.lastSeen.z;
      if (attackTarget(z, t, dt, z.kind === 'runner' ? 1.0 : 0.95, () => hitCreature(z, t))) break;
      followPath(z, gx, gz, z.kind === 'runner' && seen ? speed : z.kind === 'runner' ? speed * 0.7 : speed, dt, 'zombie');
      if (!seen && dist(z.x, z.z, gx, gz) < 0.8) { z.mem -= dt * 2; z.vx = z.vz = 0; }
      break;
    }
    case 'investigate': {
      const d = followPath(z, z.tx, z.tz, speed * 0.8, dt, 'zombie');
      if (d < 1.0) { z.invT -= dt; z.vx *= 0.5; z.vz *= 0.5; z.rot += Math.sin(G.clock * 0.8 + z.id) * dt; if (z.invT <= 0) z.ai = 'wander'; }
      break;
    }
    case 'bash': {
      const e = z.bashEdge;
      if (!e || !blocksMove(e) || getEdge(e.d, e.i, e.j) !== e) { z.ai = z.target ? 'chase' : 'wander'; z.bashEdge = null; break; }
      const c = edgeCenter(e); z.vx = z.vz = 0;
      z.rot += wrapA(Math.atan2(c.x - z.x, c.z - z.z) - z.rot) * Math.min(1, dt * 5);
      z.anim.mode = 'bash'; z.bashT = (z.bashT || 0) + dt; z.anim.atk = (z.bashT % 1.4) / 1.4;
      if (z.bashT > 1.4) { z.bashT = 0; hitEdge(e, rr(6, 11) * (z.kind === 'bloater' ? 1.6 : 1), z); }
      if (dist(z.x, z.z, c.x, c.z) > 1.6) z.ai = z.target ? 'chase' : 'wander';
      if (z.percT <= 0.01 && z.target && z.target.alive && canSee(z, z.target) && losClear(z.x, z.z, z.target.x, z.target.z, false)) z.ai = 'chase';
      break;
    }
    default: { // wander
      z.wT = (z.wT || 0) - dt;
      if (z.wT <= 0) {
        z.wT = rr(4, 10);
        if (z.grudge && z.level >= tune.grudge_level && chance(0.35)) { z.tx = z.grudge.x + rr(-2, 2); z.tz = z.grudge.z + rr(-2, 2); z.ai = 'investigate'; z.invT = 6; break; }
        if (z.horde && chance(0.7)) { z.tx = rr(-30, 30); z.tz = rr(-20, 30); z.ai = 'investigate'; z.invT = 4; break; }
        z.wx = z.x + rr(-5, 5); z.wz = z.z + rr(-5, 5); z.idle = chance(0.4);
      }
      if (!z.idle && z.wx !== undefined) { const d = steerTo(z, z.wx, z.wz, speed * 0.45, dt); if (d < 0.3) z.idle = true; }
      else { z.vx *= 0.8; z.vz *= 0.8; z.rot += Math.sin(G.clock * 0.5 + z.id) * dt * 0.3; }
    }
  }
  // blocked by a breakable edge on the way: bash it
  if ((z.ai === 'chase' || z.ai === 'investigate') && z.hitEdge && breakable(z.hitEdge) && blocksMove(z.hitEdge)) {
    z.stuck += dt;
    if (z.stuck > 0.35) { z.ai = 'bash'; z.bashEdge = z.hitEdge; z.bashT = 0; z.stuck = 0; }
  } else z.stuck = Math.max(0, z.stuck - dt);
}

// zombies (and the player) damage doors, windows, boards and built walls
function hitEdge(e, dmg, src) {
  const c = edgeCenter(e);
  if (e.k === 'window' && e.glass && e.boards === 0) { breakGlass(e, src); return; }
  if (e.k === 'window' && e.boards > 0) {
    e.boardHp = (e.boardHp ?? 70) - dmg;
    sfx('hitWood', c.x, c.z, 1); emitNoise(c.x, c.z, tune.noise_door_bash, src); spawn('debris', c.x, groundY(c.x, c.z) + 1.3, c.z, 4, 2);
    if (e.boardHp <= 0) { e.boards--; e.boardHp = 70; updateWindowMesh(e); sfx('break', c.x, c.z, 0.7); if (e.boards === 0 && e.glass) breakGlass(e, src); }
    return;
  }
  e.hp -= dmg;
  sfx(e.k === 'fence' && e.deco ? 'hitWood' : 'bash', c.x, c.z, 1);
  emitNoise(c.x, c.z, tune.noise_door_bash, src);
  spawn('debris', c.x, groundY(c.x, c.z) + 1, c.z, 3, 2);
  if (e.mesh && e.mesh.children[0]) { e.shakeT = 0.15; }
  if (e.hp <= 0) destroyEdge(e);
}
function breakGlass(e, src) {
  if (!e.glass) return;
  e.glass = false; updateWindowMesh(e);
  const c = edgeCenter(e); const h = world.houses[e.house]; const y = (h ? h.base : groundY(c.x, c.z)) + 1.4;
  spawn('glass', c.x, y, c.z, 18, 2.4, { up: 0.3, life: 2 });
  sfx('glass', c.x, c.z, 1); emitNoise(c.x, c.z, tune.noise_glass, src);
  e.shards = true;
}
function destroyEdge(e) {
  const c = edgeCenter(e);
  sfx('break', c.x, c.z, 1);
  spawn('debris', c.x, groundY(c.x, c.z) + 1, c.z, 14, 3, { life: 2 });
  if (e.mesh) { e.mesh.parent && e.mesh.parent.remove(e.mesh); }
  if (e.deco && world.fenceMeshes) { /* decorative fence stays drawn but broken: hide by edge only */ e.brokenDeco = true; }
  clearEdge(e);
  if (!e.build && G.removedEdges) G.removedEdges.push([e.d, e.i, e.j]);
  if (e.build) { const i = world.builds.indexOf(e.build); if (i >= 0) world.builds.splice(i, 1); }
  logMsg(e.k === 'bwall' ? 'Dinding kayu anda telah dipecahkan!' : e.k === 'door' || e.k === 'bdoor' ? 'Sebuah pintu telah dipecahkan.' : 'Sesuatu telah dipecahkan.', dist(c.x, c.z, G.player.x, G.player.z) < 20 ? 'bad' : 'info');
}
function updateWindowMesh(e) { if (e.boards > 0 && !e.boardMeshes) makeBoards(e); if (e.boardMeshes) e.boardMeshes.forEach((m, k) => m.visible = k < e.boards); if (e.glassIM) setGlassMatrix(e); }

function updateRat(r, dt) {
  r.anim.mode = 'walk';
  const speed = tune.rat_speed * r.speedK;
  if (r.infected) {
    if (G.time - r.infectedAt > tune.rat_life_hours * rr(0.8, 1.2) && !r.immortal) { killEnt(r, null); return; }
    if (r.percT <= 0) {
      r.percT = 0.3; r.target = null; let bd = 9;
      for (const t of G.nearby(r.x, r.z, 9)) { if (t === r || !t.alive || isZombie(t) || t.infected || t.sleepingHidden) continue; const d = dist(r.x, r.z, t.x, t.z); if (d < bd && losClear(r.x, r.z, t.x, t.z, false)) { bd = d; r.target = t; } }
    }
    if (r.target && r.target.alive && !r.target.infected) {
      if (attackTarget(r, r.target, dt, 0.5, () => { sfx('squeak', r.x, r.z, 0.8); hitCreature(r, r.target); })) return;
      steerTo(r, r.target.x, r.target.z, speed * 1.3, dt); return;
    }
    // the plague spreads out from the lab as the day goes on: a leash that grows by the hour
    r.wT = (r.wT || 0) - dt;
    if (r.wT <= 0) {
      r.wT = rr(1, 3);
      const reach = 8 + Math.max(0, G.time - 8) * 7 * G.opts.virusMul;
      const dl = dist(r.x, r.z, 0, -60);
      if (dl > reach) { r.wx = r.x - (r.x) / dl * 4; r.wz = r.z - (r.z + 60) / dl * 4; }
      else { r.wx = r.x + rr(-6, 6); r.wz = r.z + rr(-3, 6) * (r.z < 30 ? 1 : -0.3); }
    }
    steerTo(r, r.wx, r.wz, speed * 0.6, dt);
    return;
  }
  const p = G.player;
  if (dist(r.x, r.z, p.x, p.z) < 3) { const a = Math.atan2(r.x - p.x, r.z - p.z); steerTo(r, r.x + Math.sin(a) * 3, r.z + Math.cos(a) * 3, speed * 1.4, dt); return; }
  r.wT = (r.wT || 0) - dt;
  if (r.wT <= 0) { r.wT = rr(1, 4); r.wx = r.homeX + rr(-4, 4); r.wz = r.homeZ + rr(-4, 4); r.idle = chance(0.4); }
  if (!r.idle) steerTo(r, r.wx, r.wz, speed * 0.5, dt); else { r.vx = r.vz = 0; }
}

function updateDog(d, dt) {
  d.anim.mode = 'walk';
  if (d.infected && !d.hostile && G.time >= d.turnAt) { d.hostile = true; replaceFig(d, makeDog(true, d.coat)); sfx('growl', d.x, d.z, 1); d.ai = 'wander'; }
  const speed = tune.dog_speed * d.speedK;
  if (d.hostile) {
    if (d.percT <= 0) { d.percT = 0.25; perceive(d); }
    hearNoises(d);
    if (d.ai === 'chase' && d.target && d.target.alive && !(d.target.infected && d.target.kind !== 'npc' && d.target !== G.player)) {
      if (attackTarget(d, d.target, dt, 0.85, () => { sfx('bark', d.x, d.z, 0.8); hitCreature(d, d.target); })) return;
      const seen = G.clock - d.lastSeen.t < 0.4;
      if (!seen) { d.mem -= dt; if (d.mem <= 0) d.ai = 'wander'; }
      followPath(d, seen ? d.target.x : d.lastSeen.x, seen ? d.target.z : d.lastSeen.z, speed, dt, 'animal');
      return;
    }
    if (d.ai === 'investigate') { const r = followPath(d, d.tx, d.tz, speed * 0.6, dt, 'animal'); if (r < 1) { d.invT -= dt; if (d.invT <= 0) d.ai = 'wander'; } return; }
  }
  if (d.ai === 'flee' && d.fleeFrom) { const a = Math.atan2(d.x - d.fleeFrom.x, d.z - d.fleeFrom.z); steerTo(d, d.x + Math.sin(a) * 4, d.z + Math.cos(a) * 4, speed, dt); if (dist(d.x, d.z, d.fleeFrom.x, d.fleeFrom.z) > 12) d.ai = 'wander'; return; }
  // a healthy dog barks at zombies near it
  if (!d.hostile && d.percT <= 0) { d.percT = 0.5; for (const o of G.nearby(d.x, d.z, 8)) if (hostile(o) && o !== d) { sfx('bark', d.x, d.z, 0.9); emitNoise(d.x, d.z, 10, d); d.ai = 'flee'; d.fleeFrom = o; break; } }
  d.wT = (d.wT || 0) - dt;
  if (d.wT <= 0) { d.wT = rr(2, 6); const hx = d.homeX ?? d.x, hz = d.homeZ ?? d.z; d.wx = hx + rr(-5, 5); d.wz = hz + rr(-5, 5); d.idle = chance(0.45); }
  if (!d.idle) steerTo(d, d.wx, d.wz, speed * (d.hostile ? 0.3 : 0.25), dt); else { d.vx *= 0.8; d.vz *= 0.8; }
}

// ---------------- people ----------------
function houseCenter(h) { const r = h.rooms[0]; return r && r.center ? { x: r.center[0], z: r.center[1] } : { x: (h.x0 + h.x1) / 2 - OFF, z: (h.z0 + h.z1) / 2 - OFF }; }
function houseDoor(h) {
  const fj = h.front === 'N' ? h.z0 : h.z1;
  for (let i = h.x0; i < h.x1; i++) { const e = getEdge('H', i, fj); if (e && (e.k === 'door')) return { x: i - OFF + 0.5, z: fj - OFF + (h.front === 'N' ? -1.2 : 1.2), e }; }
  return { x: (h.x0 + h.x1) / 2 - OFF, z: fj - OFF };
}
function updateNpc(n, dt) {
  const day1 = G.time < 30;
  const he = n.hitEdge; if (he && (he.k === 'door' || he.k === 'bdoor') && !he.open && !he.boards && n.ai !== 'hide') setDoor(he, true);
  const hour = G.time % 24;
  n.anim.mode = 'walk';
  // infection: coughs, then turns
  if (n.infected) {
    n.coughT = (n.coughT ?? rr(10, 30)) - dt;
    if (n.coughT <= 0) { n.coughT = rr(12, 30); sfx('cough', n.x, n.z, 0.8); }
    if (G.time >= n.turnAt) { const z = turnIntoZombie(n); z.ai = 'wander'; return; }
  }
  // fear: sees a hostile
  if (n.percT <= 0) {
    n.percT = 0.4; n.threat = null;
    for (const o of G.nearby(n.x, n.z, 12)) if (hostile(o) && o !== n && losClear(n.x, n.z, o.x, o.z, true)) { n.threat = o; break; }
    if (n.threat && n.ai !== 'flee') { n.ai = 'flee'; n.fleeFrom = n.threat; if (chance(0.4)) sfx('scream', n.x, n.z, 0.9); n.say = { t: 2.5, text: pick(NPC_LINES.panic) }; }
  }
  const speed = tune.npc_walk * (n.infected ? 0.8 : 1);
  switch (n.ai) {
    case 'flee': {
      const t = n.fleeFrom;
      n.anim.mode = 'panic';
      if (n.brave && t && t.alive && dist(n.x, n.z, t.x, t.z) < 1.2) { // fights back
        if (attackTarget(n, t, dt, 1.1, () => { damageEnt(t, 16, n, { dir: [Math.sin(n.rot), Math.cos(n.rot)], down: chance(0.3) }); sfx('hitWood', n.x, n.z, 0.8); })) return;
      }
      const h = n.home ? world.houses[n.home] : null;
      if (h) {
        const c = houseCenter(h);
        const d = followPath(n, c.x, c.z, tune.npc_flee, dt, 'npc');
        if (d < 1.2) { n.ai = 'hide'; closeHomeDoor(h); }
      } else if (t) { const a = Math.atan2(n.x - t.x, n.z - t.z); steerTo(n, n.x + Math.sin(a) * 5, n.z + Math.cos(a) * 5, tune.npc_flee, dt); }
      if (!t || !t.alive || dist(n.x, n.z, t.x, t.z) > 18) n.ai = n.home !== undefined ? 'flee_home' : 'idle';
      break;
    }
    case 'flee_home': case 'gohome': {
      const h = world.houses[n.home]; const c = houseCenter(h);
      const d = followPath(n, c.x, c.z, n.ai === 'flee_home' ? tune.npc_flee * 0.8 : speed, dt, 'npc');
      if (d < 1.2) { n.ai = day1 && hour < 18.5 ? 'home' : 'hide'; if (!day1 || hour > 18.5) closeHomeDoor(h); n.nextGo = G.time + rr(0.5, 2.5); }
      break;
    }
    case 'hide': { n.vx *= 0.7; n.vz *= 0.7; n.anim.mode = n.threat ? 'cower' : 'idle'; break; }
    case 'home': {
      n.vx *= 0.8; n.vz *= 0.8; n.anim.mode = 'idle';
      if (day1 && hour > 7.5 && hour < 18.5 && G.time > n.nextGo) {
        // go out: a neighbour's yard, a shop, or sweep the front yard
        const r = rng();
        if (r < 0.35) { const d = houseDoor(world.houses[n.home]); n.dest = { x: d.x + rr(-2, 2), z: d.z, chore: true }; }
        else { const l = pick(world.lots); const h = l.house; n.dest = h ? houseDoor(h) : { x: (l.x0 + l.x1) / 2, z: (l.z0 + l.z1) / 2 }; n.dest.chore = chance(0.5); }
        n.ai = 'walk'; n.outT = rr(0.6, 2.2);
      }
      break;
    }
    case 'walk': {
      const d = followPath(n, n.dest.x, n.dest.z, speed, dt, 'npc');
      if (d < 0.8) { n.ai = 'chore'; n.choreT = rr(20, 70); }
      if (hour > 18.8 || !day1) n.ai = 'gohome';
      break;
    }
    case 'chore': {
      n.vx = n.vz = 0; n.anim.mode = n.dest.chore ? 'sweep' : 'idle'; n.choreT -= dt;
      if (n.choreT <= 0 || hour > 18.8 || !day1) { n.ai = 'gohome'; }
      break;
    }
    default: n.ai = 'home';
  }
  if (!day1 && (n.ai === 'home' || n.ai === 'walk' || n.ai === 'chore')) n.ai = 'gohome';
  if (n.say) { n.say.t -= dt; if (n.say.t <= 0) n.say = null; }
}
function closeHomeDoor(h) {
  for (let i = h.x0; i < h.x1; i++) for (const j of [h.z0, h.z1]) { const e = getEdge('H', i, j); if (e && e.k === 'door' && e.open && e.hp > 0) setDoor(e, false); }
}
function setDoor(e, open) {
  if (e.boards > 0 && open) return false;
  e.open = open;
  if (e.mesh) { const target = open ? -Math.PI / 2 * (e.openSign || 1) : 0; e.mesh.rotation.y = target; }
  const c = edgeCenter(e); sfx('door', c.x, c.z, 0.8);
  return true;
}
