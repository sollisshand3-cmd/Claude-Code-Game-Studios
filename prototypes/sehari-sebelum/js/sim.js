// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// The running game: new game / load, the step (player, creatures, world), time and weather, news,
// the spread of the virus, power and water, fires, gas, throws, alarms, traps, objectives, saving.
'use strict';

const MODES = {
  survival: { name: 'Survival', desc: 'Satu hari persediaan. Satu nyawa. Dunia runtuh secara logik.', virusMul: 1, loot: 1, needsMul: 1, prep: true },
  mudah: { name: 'Mudah', desc: 'Virus lebih perlahan, barang lebih banyak, keperluan lebih lambat.', virusMul: 0.6, loot: 1.6, needsMul: 0.6, prep: true },
  wabak: { name: 'Wabak', desc: 'Tiada hari persediaan: bermula pagi hari ke-2, wabak sudah merebak.', virusMul: 1.2, loot: 1, needsMul: 1, prep: false },
  sandbox: { name: 'Sandbox', desc: 'Semua tetapan dunia di tangan anda.', virusMul: 1, loot: 1, needsMul: 1, prep: true },
};
const DEFAULT_OPTS = { seed: 1, mode: 'survival', virusMul: 1, npcs: 28, loot: 1, weather: 'biasa', hourSec: 30, powerDay: 3, waterDay: 4, memoryMul: 1, prep: true, needsMul: 1, zombieMul: 1 };

function clearGame() {
  if (!G) return;
  for (const e of [...G.ents]) GFX.scene.remove(e.fig.root);
  if (G.player) GFX.scene.remove(G.player.fig.root);
  for (const t of G.throws) GFX.scene.remove(t.mesh);
  for (const f of world.fires) removeFireFx(f);
  for (const g of FX.gibs) FX.scene.remove(g.o); FX.gibs = [];
  for (const d of FX.decals) d.m.visible = false;
  for (const P of Object.values(FX.inst)) P.list.length = 0;
  for (const g of world.ground) if (g.mesh) GFX.scene.remove(g.mesh);
  for (const t of world.traps) if (t.mesh) GFX.scene.remove(t.mesh);
}

function newGame(opts, save, menu) {
  clearGame();
  generateWorld(opts);
  buildPuddles();
  world.genContainers = world.containers.length;
  G = {
    opts, menu: !!menu, time: opts.prep ? tune.start_hour : 30 + 1, clock: 0, ents: [], hash: new Map(), noises: [], lastNoises: [], throws: [], gas: [], alarms: [], timers: [],
    stats: { kills: 0, infected: 0, deadNpc: 0, startTime: 0 }, power: true, water: true, aired: new Set(), news: null, fx: { hurt: 0, flash: 0 },
    wx: { kind: 'cerah', cloud: 0.05, rain: 0, fog: 0.1, storm: 0, wind: 0.2, windX: 0.15, windZ: 0.05, wet: 0, lightning: 0, thunderMask: 0, nextAt: 0, target: 'cerah' },
    pathBudget: 6, action: null, sleep: null, buildMode: false, buildSel: 0, events: new Set(), seen: new Map(), pings: [], removedEdges: [],
    lightLevel: 1, horde: 0,
  };
  G.stats.startTime = G.time;
  G.nearby = (x, z, r) => {
    const out = []; const k0 = Math.floor((x - r) / 4), k1 = Math.floor((x + r) / 4), j0 = Math.floor((z - r) / 4), j1 = Math.floor((z + r) / 4);
    for (let a = k0; a <= k1; a++) for (let b = j0; b <= j1; b++) { const l = G.hash.get(a * 1000 + b); if (l) for (const e of l) out.push(e); }
    return out;
  };
  G.seenRecently = e => dist(e.x, e.z, G.player.x, G.player.z) < 22;
  // the player at home, in the living room by the TV
  const home = world.playerLot.house;
  const tv = world.tvs.find(t => t.house === home.id);
  const sp = tv ? { x: tv.x + 0.6, z: tv.z + (home.front === 'N' ? 0.9 : -0.9) } : houseCenter(home);
  G.player = newPlayer(sp.x, sp.z);
  G.player.ent = true;
  if (menu) G.player.fig.root.visible = false;
  if (tv) tv.on = true;
  // shed: what the first minute asks for
  if (world.shed) {
    const shelves = world.containers.filter(c => c.house === world.shed.id);
    if (shelves[0]) { shelves[0].items = []; addItem(shelves[0].items, 'penukul'); addItem(shelves[0].items, 'papan', 6); addItem(shelves[0].items, 'paku', 24); }
    if (shelves[1]) { shelves[1].items = []; addItem(shelves[1].items, 'lampu_suluh'); addItem(shelves[1].items, 'kayu_besbol'); addItem(shelves[1].items, 'tali'); addItem(shelves[1].items, 'papan', 2); }
  }
  // the player's kitchen always has something
  for (const c of world.containers.filter(c => c.house === home.id)) { if (c.type === 'peti_sejuk') { addItem(c.items, 'air_botol', 2); addItem(c.items, 'roti'); } if (c.type === 'kabinet_mandi') addItem(c.items, 'pembalut', 2); if (c.type === 'meja') addItem(c.items, 'radio'); }
  if (save) { loadSave(save); return; }
  spawnPopulation(opts);
  G.objectives = makeObjectives();
  if (!opts.prep) { // outbreak mode: day 2 already
    G.time = 31; for (const e of G.ents) if (e.kind === 'npc' && chance(0.3)) { infect(e, 'animal'); e.turnAt = G.time + rr(0, 3); }
    for (let k = 0; k < 12; k++) { const l = pick(world.lots); spawnZombie('walker', rr(l.x0, l.x1), rr(l.z0, l.z1)); }
    for (const n of NEWS) if (n[0] < G.time) G.aired.add(n[0]);
    giveItem(G.player, 'pisau'); giveItem(G.player, 'air_botol');
  }
}

function spawnPopulation(opts) {
  const homes = world.houses.filter(h => h.type === 'rumah' && !h.player);
  const n = Math.round(opts.npcs);
  for (let k = 0; k < n && homes.length; k++) {
    const h = homes[k % homes.length]; const c = houseCenter(h);
    const e = spawnNpc(c.x + rr(-0.8, 0.8), c.z + rr(-0.8, 0.8), h.id);
    h.npcs.push(e.id);
  }
  // dogs in yards
  for (let k = 0; k < Math.max(4, Math.round(n / 4)); k++) { const h = pick(homes); const d = houseDoor(h); const dog = spawnDog(d.x + rr(-2, 2), d.z + (h.front === 'N' ? -1 : 1), h.id, pick([0x8a6a3a, 0x3a2a1a, 0xc9a26a, 0xe0d6c0])); dog.homeX = dog.x; dog.homeZ = dog.z; }
  // rats in town alleys, a few infected ones at the lab, dead ones on the street outside home
  for (let k = 0; k < 16; k++) { const x = rr(-55, 60), z = rr(-40, 44); if (inGrid(cellOf(x), cellOf(z)) && (world.solid[cellOf(x) * N + cellOf(z)] || world.cellHouse[cellOf(x) * N + cellOf(z)])) continue; const r = spawnRat(x, z, false); r.homeX = x; r.homeZ = z; }
  for (const d of world.labDrain) { const r = spawnRat(d.x + rr(-1, 1), d.z + rr(-1, 1), true); r.homeX = r.x; r.homeZ = r.z; }
  const pl = world.playerLot; const fz = pl.front === 'N' ? pl.z0 - 3.2 : pl.z1 + 3.2;
  for (let k = 0; k < 3; k++) { const r = spawnRat(rr(pl.x0, pl.x1), fz + rr(-1.5, 1.5), true); r.alive = false; r.ai = 'dead'; r.deadT = 5; bloodDecal(r.x, r.z, 0.3); }
}

// ---------------- the step ----------------
function setTimeoutGame(fn, steps) { G.timers.push({ steps, fn }); }
function simStep(dt) {
  const p = G.player;
  const scale = G.sleep ? tune.sleep_speed : 1;
  const hourSec = G.opts.hourSec || tune.hour_seconds;
  const hours = dt * scale / hourSec;
  G.time += hours; G.clock += dt; G.hours = hours;
  G.lastNoises = G.noises; G.noises = [];
  G.pathBudget = 6;
  // entity hash
  G.hash.clear();
  const put = e => { const k = Math.floor(e.x / 4) * 1000 + Math.floor(e.z / 4); let l = G.hash.get(k); if (!l) G.hash.set(k, l = []); l.push(e); };
  for (const e of G.ents) put(e);
  if (p.alive && !G.menu) put(p);
  G.lightLevel = 1 - GFX.darkness;
  if (!G.menu && p.alive) playerStep(p, dt, hours);
  for (const e of G.ents) { if (Math.abs(e.x - p.x) > 75 || Math.abs(e.z - p.z) > 75) { farStep(e, dt); continue; } updateCreature(e, dt); }
  weatherStep(dt, hours);
  worldStep(dt, hours);
  for (let i = G.timers.length - 1; i >= 0; i--) if (--G.timers[i].steps <= 0) { const t = G.timers[i]; G.timers.splice(i, 1); t.fn(); }
  G.fx.hurt = Math.max(0, G.fx.hurt - dt * 1.5); G.fx.flash = Math.max(0, G.fx.flash - dt * 4);
  // state the checks read
  state.t = G.clock; state.day = Math.floor(G.time / 24) + 1; state.hour = Math.round((G.time % 24) * 100) / 100;
  state.hp = Math.round(bodyHealth(p.body)); state.kills = G.stats.kills; state.alive = p.alive; state.zombies = G.ents.filter(e => isZombie(e) && e.alive).length;
  state.weather = G.wx.kind; state.gained = p.alive ? '' : `Bertahan ${daysSurvived()} hari`;
  state.score = Math.floor((G.time - G.stats.startTime) * 4) + G.stats.kills * 10;
}
function daysSurvived() { return Math.max(0, (G.time - G.stats.startTime) / 24).toFixed(1); }
function farStep(e, dt) { // creatures far away: cheap drift only, timers still run
  if (!e.alive) { if (e.riseAt && G.time >= e.riseAt && !e.risen) { e.risen = true; turnIntoZombie(e); removeEnt(e); } return; }
  if (e.kind === 'npc' && e.infected && G.time >= e.turnAt) { turnIntoZombie(e); return; }
  if (e.horde) { const d = dist(e.x, e.z, 0, 4); if (d > 1) { e.x -= (e.x) / d * 0.9 * dt; e.z -= (e.z - 4) / d * 0.9 * dt; e.y = groundY(e.x, e.z); e.fig.root.position.set(e.x, e.y, e.z); } }
}

function playerStep(p, dt, hours) {
  const b = p.body;
  const m = bodyMods(b);
  const inside = inGrid(cellOf(p.x), cellOf(p.z)) ? world.cellHouse[cellOf(p.x) * N + cellOf(p.z)] : 0;
  p.indoors = !!inside; p.house = inside ? world.houses[inside - 1] : null;
  // needs and body
  const nearFire = world.fires.some(f => f.lit !== false && dist(f.x, f.z, p.x, p.z) < 3.5);
  const jac = p.equip.badan ? ITEMS[p.equip.badan.id] : null;
  tickBody(b, hours * (G.opts.needsMul || 1), { rain: G.wx.rain > 0.2, indoors: p.indoors, rainproof: jac && jac.rainproof, nearFire, night: GFX.night, warm: jac ? jac.warm : 0, temp: b.temp, bed: G.sleep && G.sleep.bed });
  b.stamina = Math.min(m.staminaMax, b.stamina);
  if (b.dead) { playerDies(p); return; }
  if (G.sleep) {
    G.sleep.t += dt;
    if (G.sleep.t > 0.5 && hit.size) { wake('Anda bangun.'); return; }
    const nearZ = G.ents.some(e => hostile(e) && dist(e.x, e.z, p.x, p.z) < 10 && (e.ai === 'chase' || e.ai === 'bash'));
    const loud = G.lastNoises.some(n => n.src !== p && dist(n.x, n.z, p.x, p.z) < Math.min(n.r, 12) && n.r > 9);
    if (nearZ || loud) wake('Anda terjaga oleh bunyi!');
    else if (b.fatigue < 3) wake('Anda bangun, segar.');
    else if (b.hunger > 92 || b.thirst > 92) wake('Anda terjaga, lapar dan dahaga.');
    else if (bodyBleeding(b) > 0.5) wake('Anda terjaga — anda berdarah!');
    p.anim.mode = 'cower'; p.anim.speed = 0; animateFigure(p.fig, dt, p.anim);
    return;
  }
  // movement relative to the camera
  let ix = 0, iz = 0;
  if (down.has('KeyW') || down.has('ArrowUp')) iz -= 1; if (down.has('KeyS') || down.has('ArrowDown')) iz += 1;
  if (down.has('KeyA') || down.has('ArrowLeft')) ix -= 1; if (down.has('KeyD') || down.has('ArrowRight')) ix += 1;
  const a = GFX.camAngle;
  let mx = ix * Math.cos(a) + iz * Math.sin(a), mz = -ix * Math.sin(a) + iz * Math.cos(a);
  let ml = Math.hypot(mx, mz); if (ml > 0) { mx /= ml; mz /= ml; }
  let analog = 1;
  if (TOUCH.on && Math.hypot(TOUCH.stick.x, TOUCH.stick.y) > 0.18) { // the touch stick, screen-relative like the keys
    const sx = TOUCH.stick.x, sy = TOUCH.stick.y; analog = Math.min(1, Math.hypot(sx, sy));
    mx = sx * Math.cos(a) + sy * Math.sin(a); mz = -sx * Math.sin(a) + sy * Math.cos(a);
    const l = Math.hypot(mx, mz); mx /= l; mz /= l; ml = 1;
  }
  if (pressed('KeyQ')) { p.mode = p.mode === 'sneak' ? 'walk' : 'sneak'; logMsg(p.mode === 'sneak' ? 'Menyelinap: perlahan dan senyap.' : 'Berjalan biasa.', 'info'); }
  const wantRun = down.has('ShiftLeft') || down.has('ShiftRight') || TOUCH.run;
  const running = wantRun && ml > 0 && m.canRun && b.stamina > 3 && p.mode !== 'sneak';
  const w = invWeight(p), cap = invCap(p);
  const enc = w > cap * 1.5 ? 0.45 : w > cap ? 0.72 : 1;
  const grabbed = G.nearby(p.x, p.z, 1.5).filter(e => hostile(e) && !e.small && dist(e.x, e.z, p.x, p.z) < 1.2 && e.downT <= 0).length;
  const wade = isWater(p.x, p.z) ? 0.55 : 1;
  let speed = (running ? tune.run_speed : p.mode === 'sneak' ? tune.sneak_speed : tune.walk_speed) * m.speed * enc * wade * (grabbed >= 2 ? 0.45 : 1) * (p.atkT > 0 ? 0.6 : 1) * (running ? 1 : Math.max(0.35, analog));
  if (G.action) { if (ml > 0 && !G.action.o.eat) cancelAction('Tindakan dibatalkan.'); else if (ml > 0) speed *= 0.5; else speed = 0; }
  p.vx = mx * speed; p.vz = mz * speed;
  if (running) b.stamina = Math.max(0, b.stamina - tune.stamina_run * dt); else b.stamina = Math.min(m.staminaMax, b.stamina + tune.stamina_regen * m.regen * dt * (ml > 0 ? 0.6 : 1));
  const ox = p.x, oz = p.z;
  moveEntity(p, p.vx * dt, p.vz * dt);
  const moved = dist(ox, oz, p.x, p.z);
  // window shards cut the legs
  if (moved > 0) { const ci0 = cellOf(ox), cj0 = cellOf(oz), ci1 = cellOf(p.x), cj1 = cellOf(p.z); if (ci0 !== ci1 || cj0 !== cj1) { const e = edgeBetween(ci0, cj0, ci1, cj1); if (e && e.k === 'window' && e.shards && !p.equip.kaki && chance(0.35)) { addWound(b, pick(['kakiKiri', 'kakiKanan']), 'kaca'); logMsg('Serpihan kaca menghiris kaki anda!', 'bad'); sfx('glass', p.x, p.z, 0.5); } } }
  p.y = floorY(p.x, p.z);
  // footsteps
  p.stepT += moved;
  const stride = running ? 0.95 : 0.7;
  if (p.stepT > stride) {
    p.stepT = 0;
    const surf = p.indoors ? 'stepWood' : (G.wx.wet > 0.3 || wade < 1) ? 'stepWet' : 'step';
    sfx(surf, p.x, p.z, running ? 0.9 : p.mode === 'sneak' ? 0.25 : 0.55);
    emitNoise(p.x, p.z, (running ? tune.noise_run : p.mode === 'sneak' ? tune.noise_sneak : tune.noise_walk) * (wade < 1 ? 1.6 : 1), p);
  }
  // aim at the mouse
  const gp = screenToGround(INPUT.mx, INPUT.my, p.y + 1);
  if (gp && INPUT.moved) { const ta = Math.atan2(gp.x - p.x, gp.z - p.z); p.rot += wrapA(ta - p.rot) * Math.min(1, dt * 14); }
  else if (ml > 0) p.rot += wrapA(Math.atan2(mx, mz) - p.rot) * Math.min(1, dt * 10);
  // attacks
  p.atkCd -= dt;
  if (p.atkT > 0) { p.atkT += dt / p.atkDur; if (!p.atkHit && p.atkT >= 0.42) { p.atkHit = true; resolveMelee(p); } if (p.atkT >= 1) { p.atkT = 0; } }
  if (p.shoveT > 0) { p.shoveT += dt / 0.35; if (p.shoveT >= 1) p.shoveT = 0; }
  const uiBusy = INPUT.overUI || UI.panelOpen;
  if (!uiBusy && !G.buildMode && (INPUT.mouse[0] || TOUCH.attack) && p.atkT <= 0 && p.atkCd <= 0 && !G.action) attack(p);
  if (!uiBusy && !G.buildMode && (INPUT.mouse[2] || pressed('Space')) && p.atkCd <= 0 && p.atkT <= 0 && !G.action) shove(p);
  if (pressed('KeyR') && !G.buildMode) reload(p);
  if (pressed('KeyF')) { if (countItem(p, 'lampu_suluh')) { p.flash = !p.flash; refreshGear(p); sfx('ui', undefined, undefined, 1); } else logMsg('Anda tiada lampu suluh.', 'warn'); }
  if (pressed('KeyG')) { const t = ['molotov', 'jam_loceng', 'botol_kaca'].map(id => p.inv.find(e => e.id === id)).find(Boolean); if (t) throwItem(p, t); else logMsg('Tiada barang untuk dilontar (botol, molotov, jam loceng).', 'warn'); }
  for (let k = 0; k < 5; k++) if (pressed('Digit' + (k + 1)) && !G.buildMode && !UI.panelOpen) { const e = p.quick[k]; if (e && (p.inv.includes(e) || Object.values(p.equip).includes(e))) { if (Object.values(p.equip).includes(e)) unequip(p, 'senjata'); else useItem(p, e); } }
  // interaction
  p.interact = G.action ? null : findInteraction(p);
  if (pressed('KeyE') && p.interact && !UI.panelOpen) { p.interact.run(); }
  // build mode
  if (G.buildMode) {
    const B = BUILDS[G.buildSel];
    G.buildTarget = buildTarget(p, B);
    if (!uiBusy && INPUT.mouse[0] && !G.action && !INPUT.clickUsed) { INPUT.clickUsed = true; if (G.buildTarget && G.buildTarget.ok) placeBuild(p, B, G.buildTarget); else if (G.buildTarget) logMsg(G.buildTarget.why || 'Tidak boleh bina di sini.', 'warn'); }
    if (!uiBusy && INPUT.mouse[2] && !G.action && !INPUT.clickUsed) { INPUT.clickUsed = true; dismantleAt(p); }
  }
  updateAction(dt);
  // gas and fire
  for (const g of G.gas) if (dist(g.x, g.z, p.x, p.z) < g.r) { if (!p.equip.muka) { if (!b.infected) logMsg('Anda menghidu gas virus! Darah anda kini dijangkiti.', 'bad'); b.infected = true; b.virus = Math.min(100, b.virus + dt * 1.2); b.organs.paru = Math.max(0, b.organs.paru - dt * 0.8); } }
  for (const f of world.fires) if (f.kind === 'molotov' && dist(f.x, f.z, p.x, p.z) < f.r) { p.burnTick = (p.burnTick || 0) - dt; if (p.burnTick <= 0) { p.burnTick = 1; damagePlayer(0, null, { fire: true }); logMsg('Anda terbakar!', 'bad'); } }
  // animation
  p.hurt = Math.max(0, p.hurt - dt * 3);
  const w2 = p.equip.senjata;
  p.anim.speed = Math.hypot(p.vx, p.vz); p.anim.limp = m.limp; p.anim.hurt = p.hurt;
  p.anim.mode = G.action ? (G.action.o.noise ? 'work' : 'idle') : p.atkT > 0 ? 'attack' : p.shoveT > 0 ? 'shove' : (w2 && ITEMS[w2.id].cat === 'api' && !running) ? 'aim' : running ? 'run' : p.mode === 'sneak' ? 'sneak' : 'walk';
  p.anim.atk = p.atkT > 0 ? p.atkT : p.shoveT; p.anim.t = G.clock; p.anim.carryLight = p.flash;
  animateFigure(p.fig, dt, p.anim);
  p.fig.root.position.set(p.x, p.y, p.z); p.fig.root.rotation.y = p.rot;
}

function playerDies(p) {
  if (!p.alive) return;
  p.alive = false;
  const cause = p.body.cause || 'zombie';
  G.deathCause = DEATH_TEXT[cause] || cause;
  G.deathAt = G.clock;
  wake();
  try { localStorage.removeItem('sehari_save'); } catch (e) { /* ignore */ }
  if (cause === 'virus') { // you rise
    setTimeoutGame(() => { const z = spawnZombie('walker', p.x, p.z, p.look, 1, 'Anda'); GFX.scene.remove(p.fig.root); z.ai = 'wander'; }, 150);
  }
  bloodDecal(p.x, p.z, 1, 0.5);
  p.anim.mode = 'dead';
  const fig = p.fig; let t = 0;
  G.deathAnim = dt => { t += dt; animateFigure(fig, dt, { mode: 'dead', deadT: t * 2 }); fig.root.position.set(p.x, p.y, p.z); };
}

// ---------------- weather ----------------
const WX_KINDS = {
  cerah: { cloud: 0.05, rain: 0, fog: 0.05, storm: 0, name: 'Cerah' },
  mendung: { cloud: 0.65, rain: 0, fog: 0.12, storm: 0, name: 'Mendung' },
  hujan: { cloud: 0.85, rain: 0.6, fog: 0.18, storm: 0, name: 'Hujan' },
  ribut: { cloud: 1, rain: 1, fog: 0.25, storm: 1, name: 'Ribut Petir' },
  kabus: { cloud: 0.45, rain: 0, fog: 0.85, storm: 0, name: 'Berkabus' },
};
const WX_NEXT = {
  tenang: { cerah: [['cerah', 6], ['mendung', 3], ['kabus', 1]], mendung: [['cerah', 5], ['mendung', 2], ['hujan', 2]], hujan: [['mendung', 5], ['hujan', 2]], ribut: [['hujan', 1]], kabus: [['cerah', 3], ['mendung', 1]] },
  biasa: { cerah: [['cerah', 4], ['mendung', 4], ['kabus', 1]], mendung: [['cerah', 3], ['hujan', 4], ['ribut', 1], ['kabus', 1]], hujan: [['mendung', 4], ['hujan', 2], ['ribut', 2]], ribut: [['hujan', 3], ['mendung', 1]], kabus: [['cerah', 2], ['mendung', 2]] },
  ekstrem: { cerah: [['mendung', 4], ['cerah', 2], ['kabus', 2]], mendung: [['hujan', 4], ['ribut', 3], ['kabus', 1]], hujan: [['ribut', 4], ['hujan', 3], ['mendung', 1]], ribut: [['ribut', 2], ['hujan', 3]], kabus: [['kabus', 2], ['mendung', 2]] },
};
const DAY1_WX = [[7, 'cerah'], [13, 'mendung'], [15, 'hujan'], [17.2, 'ribut'], [18.3, 'hujan'], [20, 'mendung']];
function weatherStep(dt, hours) {
  const w = G.wx;
  if (G.time < 22 && G.opts.prep && G.opts.weather !== 'tenang' && !G.menu) {
    let k = 'cerah'; for (const [h, kind] of DAY1_WX) if (G.time >= h) k = kind; w.target = k; w.nextAt = 22;
  } else if (G.time >= w.nextAt) {
    const table = WX_NEXT[G.opts.weather] || WX_NEXT.biasa;
    let next = wpick(table[w.target] || table.cerah)[0];
    const hr = G.time % 24; if (hr > 3 && hr < 7 && chance(0.4)) next = 'kabus';
    w.target = next; w.nextAt = G.time + rr(2, 6);
  }
  const T = WX_KINDS[w.target]; const k = Math.min(1, hours * 1.2 + dt * 0.02);
  w.cloud = lerp(w.cloud, T.cloud, k); w.rain = lerp(w.rain, T.rain, k); w.fog = lerp(w.fog, T.fog, k * 0.7); w.storm = lerp(w.storm, T.storm, k);
  w.kind = w.rain > 0.75 && w.storm > 0.5 ? 'ribut' : w.rain > 0.2 ? 'hujan' : w.fog > 0.5 ? 'kabus' : w.cloud > 0.45 ? 'mendung' : 'cerah';
  w.wind = 0.15 + w.storm * 0.8 + w.rain * 0.2;
  const wa = G.time * 0.05; w.windX = Math.cos(wa) * w.wind; w.windZ = Math.sin(wa) * w.wind;
  w.wet = clamp(w.wet + (w.rain * 1.2 - (1 - w.cloud) * 0.25 - 0.05) * hours, 0, 1);
  w.lightning = Math.max(0, w.lightning - dt * 6); w.thunderMask = Math.max(0, w.thunderMask - dt);
  if (w.storm > 0.6 && rng() < dt * 0.06) {
    w.lightning = 1; G.fx.flash = 0.25;
    setTimeoutGame(() => { w.lightning = 0.8; }, 6);
    setTimeoutGame(() => { sfx('thunder', undefined, undefined, 1); w.thunderMask = 2.5; }, Math.floor(rr(40, 160)));
  }
  GFX.windStrength.value = 0.18 + w.wind * 0.5;
  for (const s of world.builds) if (s.barrel && w.rain > 0.1) s.barrel.water = Math.min(20, s.barrel.water + w.rain * hours * 3);
}

// ---------------- world ----------------
function worldStep(dt, hours) {
  const t = G.time, p = G.player;
  // power and water
  const powerHour = G.opts.powerDay * 24 - 16, waterHour = G.opts.waterDay * 24 - 14;
  const wasPower = G.power; G.power = t < powerHour; G.water = t < waterHour;
  if (wasPower && !G.power) { logMsg('Bekalan elektrik terputus. Pekan menjadi gelap.', 'bad'); for (const tv of world.tvs) tv.on = false; sfx('break', p.x, p.z, 0.2); }
  if (G.waterWas && !G.water) logMsg('Air paip berhenti mengalir.', 'bad'); G.waterWas = G.water;
  // lamps and lit windows
  const dark = GFX.darkness > 0.45;
  for (const l of world.lamps) {
    l.lit = G.power && dark;
    if (l.flicker && l.lit) { l.flickerK = (Math.sin(G.clock * 23 + l.phase) > 0.6 || rng() < 0.04) ? 0.1 : 1; } else l.flickerK = 1;
    const on = l.lit && l.flickerK > 0.5;
    if (l.bulb) l.bulb.material = on ? MAT.lampBulbOn : MAT.lampBulbOff;
    if (l.pool) { l.pool.visible = l.lit; l.pool.material.opacity = (l.lab ? 0.3 : 0.25) * l.flickerK; }
  }
  if (Math.floor(G.clock * 2) !== Math.floor((G.clock - dt) * 2)) {
    for (const h of world.houses) {
      const occupied = h.player ? (p.house === h) : G.ents.some(e => e.kind === 'npc' && e.alive && e.home === h.id && e.ai !== 'walk' && e.ai !== 'chore');
      const lit = G.power && GFX.darkness > 0.35 && h.lit && (occupied || h.type === 'polis' || h.player);
      if (h.glassIM && h.type !== 'makmal') h.glassIM.material = lit ? MAT.glassLit : MAT.glassDark;
      h.isLit = lit;
    }
  }
  // scripted day-1 events and the spread
  if (G.opts.prep && !G.menu) day1Events(t);
  spreadStep(t);
  // news
  newsStep(t);
  // fires
  for (let i = world.fires.length - 1; i >= 0; i--) {
    const f = world.fires[i];
    if (f.kind === 'camp') { if (f.lit) { f.fuel -= hours; if (f.fuel <= 0 || (G.wx.rain > 0.6 && !inGrid(cellOf(f.x), cellOf(f.z)) && chance(dt * 0.01))) { f.lit = false; f.fuel = Math.max(0, f.fuel); logMsg('Unggun api padam.', 'info'); } if (GFX.night && Math.floor(G.clock / 2) !== Math.floor((G.clock - dt) / 2)) emitNoise(f.x, f.z, 12, f); if (dist(f.x, f.z, p.x, p.z) < 6 && rng() < dt * 3) sfx('fire', f.x, f.z, 0.6); } continue; }
    f.t -= dt * (1 + G.wx.rain * 1.5);
    if (rng() < dt * 2) sfx('fire', f.x, f.z, 0.9);
    for (const e of G.nearby(f.x, f.z, f.r + 0.5)) if (e.alive && dist(e.x, e.z, f.x, f.z) < f.r && e !== p) { if (e.burnT <= 0) e.burnT = 6; }
    if (f.t <= 0) { removeFireFx(f); world.fires.splice(i, 1); }
  }
  // gas
  for (let i = G.gas.length - 1; i >= 0; i--) {
    const g = G.gas[i]; g.t -= dt; if (rng() < dt * 12) spawn('gas', g.x + rr(-g.r, g.r) * 0.7, groundY(g.x, g.z) + 0.5, g.z + rr(-g.r, g.r) * 0.7, 1, 0.3, { up: 0.3, life: 2.5 });
    for (const e of G.nearby(g.x, g.z, g.r)) if (e.kind === 'npc' && e.alive && dist(e.x, e.z, g.x, g.z) < g.r) infect(e, 'zombie');
    if (g.t <= 0) G.gas.splice(i, 1);
  }
  // alarms
  for (let i = G.alarms.length - 1; i >= 0; i--) {
    const a = G.alarms[i]; if (a.delay > 0) { a.delay -= dt; continue; }
    a.t -= dt; a.next -= dt;
    if (a.next <= 0) { a.next = 1; emitNoise(a.x, a.z, a.kind === 'car' ? 38 : 26, a); sfx(a.kind === 'car' ? 'carAlarm' : 'alarm', a.x, a.z, 1); }
    if (a.t <= 0) { if (a.mesh) GFX.scene.remove(a.mesh); G.alarms.splice(i, 1); }
  }
  // throws
  for (let i = G.throws.length - 1; i >= 0; i--) {
    const th = G.throws[i];
    th.vy -= 9.8 * dt; th.x += th.vx * dt; th.y += th.vy * dt; th.z += th.vz * dt;
    th.mesh.position.set(th.x, th.y, th.z); th.mesh.rotation.x += dt * 12;
    const gy = floorY(th.x, th.z);
    const blocked = !losClear(th.x - th.vx * dt, th.z - th.vz * dt, th.x, th.z, false) && th.y < gy + 2.6;
    if (th.y <= gy + 0.05 || blocked) { G.throws.splice(i, 1); landThrow(th, gy); }
  }
  // traps
  for (const tr of world.traps) {
    tr.cd -= dt; if (tr.cd > 0) continue;
    for (const e of G.nearby(tr.x, tr.z, 1.5)) if (e.alive && e !== p && (hostile(e) || e.kind === 'npc') && dist(e.x, e.z, tr.x, tr.z) < 1.3) {
      tr.cd = 15; sfx('hitMetal', tr.x, tr.z, 1); setTimeoutGame(() => sfx('hitMetal', tr.x, tr.z, 0.8), 8); emitNoise(tr.x, tr.z, 11, tr);
      G.pings.push({ x: tr.x, z: tr.z, t: 6 }); if (dist(tr.x, tr.z, p.x, p.z) < 60) logMsg('Perangkap bunyi berbunyi!', 'warn'); break;
    }
  }
  for (let i = G.pings.length - 1; i >= 0; i--) { G.pings[i].t -= dt; if (G.pings[i].t <= 0) G.pings.splice(i, 1); }
  // food goes stale
  for (const e of p.inv) if (e.age !== undefined) e.age += hours;
  // old bodies are cleared away so the town keeps running smoothly
  if (Math.floor(G.clock) !== Math.floor(G.clock - dt)) {
    const dead = G.ents.filter(e => !e.alive && !e.riseAt);
    for (let k = 0; k < dead.length - 45; k++) { const e = dead[k]; removeEnt(e); if (e.corpseBox) { removeInteract(e.corpseBox); } }
  }
}
function landThrow(th, gy) {
  const x = th.x, z = th.z; GFX.scene.remove(th.mesh);
  if (th.id === 'botol_kaca') { sfx('glass', x, z, 1); spawn('glass', x, gy + 0.2, z, 12, 2); emitNoise(x, z, ITEMS.botol_kaca.throwNoise, th); }
  else if (th.id === 'molotov') {
    sfx('glass', x, z, 1); sfx('explode', x, z, 0.35); emitNoise(x, z, 12, th);
    const f = { kind: 'molotov', x, z, y: gy, r: 2.3, t: 12 }; world.fires.push(f); addFireFx(f); bloodDecal(x, z, 3, 0, true);
    for (const e of G.nearby(x, z, 2.5)) if (e.alive && e !== G.player && dist(e.x, e.z, x, z) < 2.3) e.burnT = 7;
  } else if (th.id === 'jam_loceng') {
    const m = new THREE.Mesh(fbox(0.2, 0.18, 0.12), fmat(0xc03a2b)); m.position.set(x, gy + 0.09, z); GFX.scene.add(m);
    G.alarms.push({ x, z, t: 15, delay: 6, next: 0, kind: 'clock', mesh: m }); sfx('hitMetal', x, z, 0.5);
  }
}

function ratWave(n) {
  for (let k = 0; k < Math.round(n * G.opts.virusMul); k++) { const d = pick(world.labDrain); const r = spawnRat(d.x + rr(-1, 1), d.z + rr(-1, 1), true); r.homeX = r.x; r.homeZ = r.z; }
}
function once(id, cond, fn) { if (!G.events.has(id) && cond) { G.events.add(id); fn(); } }
function day1Events(t) {
  once('rats1', t > 9.5, () => ratWave(2));
  once('heli1', t > 11, () => sfx('heli', G.player.x + 40, G.player.z - 30, 1));
  once('rats2', t > 12, () => ratWave(3));
  once('siren1', t > 13, () => sfx('siren', 40, 0, 1));
  once('rats3', t > 14.5, () => ratWave(4));
  once('heli2', t > 16, () => sfx('heli', G.player.x - 30, G.player.z + 20, 1));
  once('dogs', t > 16.5, () => { const healthy = G.ents.filter(e => e.kind === 'dog' && !e.infected); if (G.ents.filter(e => e.kind === 'dog' && e.infected).length < 1 && healthy.length) infect(pick(healthy), 'animal'); });
  once('rats4', t > 17, () => ratWave(5));
  once('rats5', t > 19, () => ratWave(6));
  once('siren2', t > 21, () => sfx('siren', -30, 20, 1));
  once('spread', t > 22, () => {
    const npcs = G.ents.filter(e => e.kind === 'npc' && e.alive);
    const need = Math.max(2, Math.round(npcs.length * 0.12 * G.opts.virusMul)) - npcs.filter(e => e.infected).length;
    for (let k = 0; k < need; k++) { const n = pick(npcs.filter(e => !e.infected)); if (n) infect(n, 'animal'); }
  });
  once('shots', t > 23.3, () => { for (let k = 0; k < 4; k++) setTimeoutGame(() => sfx('gun', G.player.x + 70, G.player.z - 40, 0.6), 20 + k * 25); });
  once('scream', t > 26, () => sfx('scream', G.player.x - 40, G.player.z + 30, 0.7));
}
function spreadStep(t) {
  if (G.menu) return;
  // groups wander in from the highway and the bridge from day 3
  if (t > 54 && t > (G.nextHorde || 54)) {
    G.nextHorde = t + tune.horde_hours;
    const alive = G.ents.filter(e => isZombie(e) && e.alive).length;
    if (alive < tune.max_zombies * G.opts.zombieMul) {
      const gates = [[-104, 4], [104, 4], [26, 104]]; const [gx, gz] = pick(gates); const n = ri(4, 8);
      for (let k = 0; k < n; k++) { const z = spawnZombie(chance(0.15) && GFX.night ? 'runner' : 'walker', gx + rr(-3, 3), gz + rr(-3, 3), null, 2); z.horde = true; z.ai = 'investigate'; z.tx = rr(-20, 30); z.tz = rr(-10, 30); z.invT = 4; }
      if (G.player.radioOn) logMsg('Radio: sekumpulan dijangkiti dilihat menghampiri pekan.', 'warn');
    }
  }
  // old walkers swell into bloaters
  if (t > tune.bloater_from_hour && Math.floor(t) !== Math.floor(t - G.hours)) {
    for (const z of G.ents) if (z.kind === 'walker' && z.alive && z.level >= 3 && chance(tune.bloater_chance * 0.2)) {
      const b = spawnZombie('bloater', z.x, z.z, z.look, z.level, z.name); b.turnedAt = z.turnedAt; b.ai = z.ai; removeEnt(z); break;
    }
  }
}

function infectedShare() {
  let tot = 0, inf = 0;
  for (const e of G.ents) if (e.kind === 'npc' || isZombie(e)) { tot++; if (isZombie(e) || e.infected) inf++; }
  tot += G.stats.deadNpc; inf += G.stats.deadNpc;
  return tot ? Math.round(inf / tot * 100) : 0;
}
function canHear(src) {
  const p = G.player;
  if (src === 'radio' || p.radioOn) { if (p.radioOn && countItem(p, 'radio')) return 'radio'; }
  if (G.power) for (const tv of world.tvs) if (tv.on && dist(tv.x, tv.z, p.x, p.z) < 9 && (p.house && p.house.id === tv.house)) return 'tv';
  return null;
}
function newsStep(t) {
  if (G.menu) return;
  for (const n of NEWS) {
    if (n[0] > t || G.aired.has(n[0])) continue;
    G.aired.add(n[0]);
    const how = canHear(n[1]);
    if (how) showNews(n[1] === 'radio' ? 'radio' : how, n[2]);
    G.lastNews = n;
  }
  const how = canHear();
  if (how === 'tv' && G.tvRepeat !== undefined && t - G.tvRepeat > 1.5 && G.lastNews) { G.tvRepeat = t; showNews('tv', G.lastNews[2]); }
  if (how === 'radio' && G.radioRepeat !== undefined && t - G.radioRepeat > 2 && G.lastNews) { G.radioRepeat = t; showNews('radio', G.lastNews[2]); }
  if (G.news) { G.news.t -= G.hours * (G.opts.hourSec || tune.hour_seconds) / (G.sleep ? tune.sleep_speed : 1); if (G.news.t <= 0) G.news = null; }
}
function showNews(how, text) { G.news = { src: how, text: text.replace('{pct}', infectedShare() + '%'), t: 14 }; }

// ---------------- day-one objectives ----------------
function makeObjectives() {
  const p = () => G.player;
  const home = world.playerLot.house;
  const list = [
    { id: 'alat', text: 'Ambil penukul dan papan di bangsal belakang rumah', test: () => hasTool(p(), 'penukul') },
    { id: 'tingkap', text: 'Paku papan pada 3 tingkap rumah (B)', test: () => home.litWin.filter(e => e.boards > 0).length >= 3, prog: () => `${home.litWin.filter(e => e.boards > 0).length}/3` },
    { id: 'makanan', text: 'Kumpul 6 makanan atau minuman', test: () => p().inv.filter(e => ITEMS[e.id].cat === 'makanan' || ITEMS[e.id].cat === 'minuman').reduce((s, e) => s + e.n, 0) >= 6, prog: () => `${Math.min(6, p().inv.filter(e => ITEMS[e.id].cat === 'makanan' || ITEMS[e.id].cat === 'minuman').reduce((s, e) => s + e.n, 0))}/6` },
    { id: 'ubat', text: 'Cari ubat: pembalut, alkohol atau antibiotik', test: () => ['pembalut', 'alkohol', 'antibiotik'].some(id => countItem(p(), id)) },
    { id: 'senjata', text: 'Pegang senjata', test: () => !!p().equip.senjata },
    { id: 'cahaya', text: 'Bawa lampu suluh untuk malam', test: () => countItem(p(), 'lampu_suluh') > 0 },
  ];
  return { list, check() { for (const o of list) if (!o.done && o.test()) { o.done = true; logMsg(`Objektif selesai: ${o.text}`, 'good'); sfx('ui', undefined, undefined, 1); } } };
}

// ---------------- save / load ----------------
function saveGame() {
  if (!G || G.menu || !G.player.alive) return false;
  const edges = [];
  for (const arr of [world.eV, world.eH]) for (const e of arr) if (e && (e.k === 'door' || e.k === 'window') && !e.build) edges.push([e.d, e.i, e.j, e.open ? 1 : 0, e.glass ? 1 : 0, e.boards || 0, Math.round(e.hp), e.shards ? 1 : 0]);
  const s = {
    v: 1, opts: G.opts, time: G.time, clock: G.clock, wx: G.wx, stats: G.stats, aired: [...G.aired], events: [...G.events], nextHorde: G.nextHorde, removed: G.removedEdges,
    player: (() => { const p = G.player; return { x: p.x, z: p.z, rot: p.rot, body: p.body, inv: p.inv, equip: p.equip, flash: p.flash, radioOn: p.radioOn, mode: p.mode }; })(),
    ents: G.ents.filter(e => e.alive || e.kind === 'npc').map(e => ({ kind: e.kind, x: e.x, z: e.z, rot: e.rot, hp: e.hp, alive: e.alive, infected: e.infected, infectedAt: e.infectedAt, turnAt: e.turnAt, hostile: e.hostile, look: e.look, name: e.name, home: e.home, baseLevel: e.baseLevel, turnedAt: e.turnedAt, riseAt: e.riseAt, homeX: e.homeX, homeZ: e.homeZ, coat: e.coat, grudge: e.grudge, horde: e.horde, ai: e.ai })),
    edges, builds: world.builds.map(b => ({ type: b.type, on: b.on, d: b.d, i: b.i, j: b.j, n: b.n, lit: b.fire ? b.fire.lit : undefined, fuel: b.fire ? b.fire.fuel : undefined, water: b.barrel ? b.barrel.water : undefined, items: b.items, hp: b.on === 'edge' ? (getEdge(b.d, b.i, b.j) || {}).hp : undefined })),
    containers: world.containers.slice(0, world.genContainers).map(c => c.items),
    ground: world.ground.map(g => ({ x: g.x, z: g.z, items: g.items })),
    trees: world.trees.map((t, k) => t.cut ? k : -1).filter(k => k >= 0),
    tvs: world.tvs.map(t => t.on ? 1 : 0), objectives: G.objectives ? G.objectives.list.map(o => o.done ? 1 : 0) : [],
    traps: world.traps.map(t => [t.x, t.z]),
  };
  try { localStorage.setItem('sehari_save', JSON.stringify(s)); return true; } catch (e) { return false; }
}
function readSave() { try { const s = JSON.parse(localStorage.getItem('sehari_save') || 'null'); return s && s.v === 1 ? s : null; } catch (e) { return null; } }
function loadSave(s) {
  Object.assign(G, { time: s.time, clock: s.clock, nextHorde: s.nextHorde });
  Object.assign(G.wx, s.wx); Object.assign(G.stats, s.stats);
  G.aired = new Set(s.aired); G.events = new Set(s.events);
  const p = G.player; Object.assign(p, { x: s.player.x, z: s.player.z, rot: s.player.rot, flash: s.player.flash, radioOn: s.player.radioOn, mode: s.player.mode || 'walk' });
  p.body = s.player.body; p.inv = s.player.inv; p.equip = s.player.equip; refreshGear(p);
  for (const e of s.edges) { const ed = getEdge(e[0], e[1], e[2]); if (!ed) continue; ed.open = !!e[3]; ed.glass = !!e[4]; ed.boards = e[5]; ed.hp = e[6]; ed.shards = !!e[7]; if (ed.k === 'door' && ed.mesh) ed.mesh.rotation.y = ed.open ? -Math.PI / 2 : 0; if (ed.k === 'window') updateWindowMesh(ed); if (ed.hp <= 0) destroyEdge(ed); }
  for (const r of s.removed || []) { const ed = getEdge(r[0], r[1], r[2]); if (ed) { if (ed.mesh && ed.mesh.parent) ed.mesh.parent.remove(ed.mesh); clearEdge(ed); } }
  G.removedEdges = s.removed || [];
  s.containers.forEach((items, k) => { if (world.containers[k]) world.containers[k].items = items; });
  for (const b of s.builds) { const o = Object.assign({}, b); createBuild(o, true); if (o.fire && b.lit !== undefined) { o.fire.lit = b.lit; o.fire.fuel = b.fuel; } if (o.barrel && b.water !== undefined) o.barrel.water = b.water; if (b.on === 'edge' && b.hp !== undefined) { const e = getEdge(b.d, b.i, b.j); if (e) e.hp = b.hp; } world.builds.push(o); }
  for (const g of s.ground) { const gg = groundAt(g.x, g.z, true); gg.items = g.items; refreshGroundMesh(gg); }
  for (const k of s.trees) { const t = world.trees[k]; if (t) { t.cut = true; const m4 = new THREE.Matrix4(); t.im.getMatrixAt(t.idx, m4); const pos = new THREE.Vector3(); pos.setFromMatrixPosition(m4); m4.compose(pos, new THREE.Quaternion(), new THREE.Vector3(0, 0, 0)); t.im.setMatrixAt(t.idx, m4); t.im.instanceMatrix.needsUpdate = true; const ks = world.shash[hashKey(t.x, t.z)]; if (ks) { const i = ks.indexOf(t.col); if (i >= 0) ks.splice(i, 1); } } }
  s.tvs.forEach((v, k) => { if (world.tvs[k]) world.tvs[k].on = !!v; });
  for (const [x, z] of s.traps || []) { const t = { x, z, cd: 0 }; t.mesh = trapMesh(t); world.traps.push(t); t.inter = addInteract({ kind: 'trap', x, z, trap: t, name: 'Perangkap Bunyi' }); }
  for (const e of s.ents) {
    let n;
    if (e.kind === 'npc') { n = spawnNpc(e.x, e.z, e.home, e.look); n.name = e.name; Object.assign(n, { infected: e.infected, infectedAt: e.infectedAt, turnAt: e.turnAt }); if (!e.alive) { n.alive = false; n.ai = 'dead'; n.deadT = 5; n.riseAt = e.riseAt; } }
    else if (isZombie(e)) { n = spawnZombie(e.kind, e.x, e.z, e.look, e.baseLevel || 1, e.name); n.turnedAt = e.turnedAt; n.grudge = e.grudge; n.horde = e.horde; }
    else if (e.kind === 'rat') { n = spawnRat(e.x, e.z, e.infected); n.infectedAt = e.infectedAt; n.homeX = e.homeX; n.homeZ = e.homeZ; }
    else if (e.kind === 'dog') { n = spawnDog(e.x, e.z, e.home, e.coat); Object.assign(n, { infected: e.infected, turnAt: e.turnAt, homeX: e.homeX, homeZ: e.homeZ }); if (e.hostile) { n.hostile = true; replaceFig(n, makeDog(true, e.coat)); } }
    if (n) { n.hp = e.hp; n.rot = e.rot; }
  }
  G.objectives = makeObjectives(); (s.objectives || []).forEach((d, k) => { if (G.objectives.list[k]) G.objectives.list[k].done = !!d; });
  logMsg('Permainan dimuatkan.', 'good');
}
