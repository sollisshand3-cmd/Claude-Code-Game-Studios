// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// The player: movement, melee, guns, shove, throw, interactions, inventory, crafting, building, sleep.
'use strict';

const INPUT = { mx: innerWidth / 2, my: innerHeight / 2, mouse: [false, false, false], moved: false, overUI: false, wheel: 0 };

function newPlayer(x, z) {
  const look = { skin: 0xd8a070, shirt: 0x3f5a3a, pants: 0x2a3550, hair: 0x1a1410, female: false, sleeves: true };
  const fig = makeHuman(Object.assign({ kind: 'player' }, look));
  const p = { kind: 'player', x, z, y: 0, r: 0.3, fig, look, body: newBody(), inv: [], equip: { senjata: null, beg: null, badan: null, kepala: null, kaki: null, muka: null }, quick: [null, null, null, null, null], alive: true, rot: Math.PI, mode: 'walk', flash: false, radioOn: false, atkT: 0, atkCd: 0, stepT: 0, hurt: 0, anim: { speed: 0, mode: 'idle', atk: 0 }, id: 0 };
  fig.root.position.set(x, groundY(x, z), z);
  GFX.scene.add(fig.root);
  p.weaponMesh = new THREE.Group(); fig.parts.handR.add(p.weaponMesh);
  p.flashMesh = new THREE.Group(); fig.parts.handL.add(p.flashMesh);
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.22, 6), fmat(0x2d3136)); fl.rotation.x = Math.PI / 2; fl.position.set(0, -0.06, 0.08); p.flashMesh.add(fl); p.flashMesh.visible = false;
  p.bagMesh = part(fig.parts.torso, 0.36, 0.45, 0.18, 0, 0.32, -0.23, 0x3d6ea8); p.bagMesh.visible = false;
  p.helmetMesh = part(fig.parts.head, 0.32, 0.14, 0.32, 0, 0.3, 0, 0xc9a227); p.helmetMesh.visible = false;
  p.maskMesh = part(fig.parts.head, 0.22, 0.14, 0.06, 0, 0.1, 0.15, 0x3a3f44); p.maskMesh.visible = false;
  // x-ray silhouette when behind walls
  p.xray = new THREE.Group();
  addXray(fig.root);
  return p;
}

function addXray(root) {
  const list = []; root.traverse(o => { if (o.isMesh && !o.userData.x) list.push(o); });
  for (const o of list) { o.userData.x = 1; const m = new THREE.Mesh(o.geometry, MAT.xray); m.userData.x = 1; m.renderOrder = 10; m.castShadow = false; o.add(m); }
}

// ---------------- inventory ----------------
function invWeight(p) {
  let w = 0; for (const e of p.inv) w += ITEMS[e.id].w * e.n;
  for (const k in p.equip) if (p.equip[k]) w += ITEMS[p.equip[k].id].w * 0.5; // worn things weigh less
  return w;
}
function invCap(p) { return tune.bag_base + (p.equip.beg ? ITEMS[p.equip.beg.id].cap : 0); }
function countItem(p, id) { let n = 0; for (const e of p.inv) if (e.id === id) n += e.n; for (const k in p.equip) if (p.equip[k] && p.equip[k].id === id) n += 1; return n; }
function hasTool(p, tool) {
  for (const e of p.inv) { const it = ITEMS[e.id]; if (it.tool === tool || (tool === 'kapak' && it.chop) || e.id === tool) return true; }
  const w = p.equip.senjata; if (w && (ITEMS[w.id].tool === tool || w.id === tool || (tool === 'kapak' && ITEMS[w.id].chop))) return true;
  return false;
}
function takeItem(p, id, n = 1) { // remove n from inventory (inventory first, then equipped)
  for (let i = p.inv.length - 1; i >= 0 && n > 0; i--) { const e = p.inv[i]; if (e.id !== id) continue; const k = Math.min(n, e.n); e.n -= k; n -= k; if (e.n <= 0) p.inv.splice(i, 1); }
  for (const s in p.equip) if (n > 0 && p.equip[s] && p.equip[s].id === id) { p.equip[s] = null; n--; refreshGear(p); }
  return n === 0;
}
function giveItem(p, id, n = 1) { addItem(p.inv, id, n); }
function hasOpener(p) { return p.inv.some(e => ITEMS[e.id].opener) || (p.equip.senjata && ITEMS[p.equip.senjata.id].opener); }

function refreshGear(p) {
  const w = p.equip.senjata;
  p.weaponMesh.clear(); if (w) p.weaponMesh.add(makeWeaponMesh(w.id));
  p.weaponMesh.rotation.set(ITEMS[w?.id]?.cat === 'api' ? Math.PI / 2 : 0.2, 0, 0);
  const bag = p.equip.beg; p.bagMesh.visible = !!bag; if (bag) p.bagMesh.material = fmat(ITEMS[bag.id].c || 0x3d6ea8);
  p.helmetMesh.visible = !!p.equip.kepala;
  p.maskMesh.visible = !!p.equip.muka;
  const jac = p.equip.badan; p.fig.parts.chest.material = fmat(jac ? (jac.id === 'jaket_kulit' ? 0x4a2f22 : 0xe3c22a) : p.look.shirt);
  p.flashMesh.visible = p.flash;
  // re-add x-ray children for new meshes
  addXray(p.weaponMesh);
}
function equipItem(p, entry) {
  const it = ITEMS[entry.id];
  const slot = it.cat === 'senjata' || it.cat === 'api' ? 'senjata' : it.slot;
  if (!slot) return;
  const i = p.inv.indexOf(entry); if (i < 0) return;
  p.inv.splice(i, 1);
  if (p.equip[slot]) p.inv.push(p.equip[slot]);
  p.equip[slot] = entry;
  refreshGear(p); sfx('zip', p.x, p.z, 0.6);
  logMsg(`Dipakai: ${it.name}.`, 'info');
}
function unequip(p, slot) { const e = p.equip[slot]; if (!e) return; p.equip[slot] = null; p.inv.push(e); refreshGear(p); if (ITEMS[e.id].light) p.flash = false; }

function useItem(p, entry) {
  const it = ITEMS[entry.id];
  if (G.action) return;
  const b = p.body;
  if (it.cat === 'makanan' || it.cat === 'minuman') {
    if (it.needOpener && !hasOpener(p)) { logMsg('Perlu pisau atau pembuka tin untuk membuka tin ini.', 'warn'); return; }
    startAction(it.cat === 'makanan' ? `Makan ${it.name}` : `Minum ${it.name}`, 2.2, () => {
      if (!p.inv.includes(entry)) return;
      takeOne(p, entry);
      if (it.hunger) b.hunger = clamp(b.hunger - it.hunger, 0, 100);
      if (it.thirst) b.thirst = clamp(b.thirst - it.thirst, 0, 100);
      if (it.mood) b.panic = Math.max(0, b.panic - it.mood * 2);
      const stale = it.rot && entry.age > it.rot;
      if ((it.sick && chance(it.sick)) || (stale && chance(0.6))) { b.sickness = Math.min(100, b.sickness + 45); b.organs.perut = Math.max(0, b.organs.perut - 10); logMsg(stale ? 'Makanan itu basi. Perut anda memulas.' : 'Perut anda memulas...', 'bad'); }
      if (it.leaves) giveItem(p, it.leaves);
      sfx(it.cat === 'makanan' ? 'eat' : 'drink', p.x, p.z, 0.8);
      G.objectives && G.objectives.check();
    }, { eat: true });
    return;
  }
  if (it.cat === 'ubat') { applyMedical(p, entry, null); return; }
  if (it.cat === 'pakaian' || it.cat === 'beg' || it.cat === 'senjata' || it.cat === 'api') { equipItem(p, entry); return; }
  if (it.light) { p.flash = !p.flash; refreshGear(p); sfx('ui', undefined, undefined, 1); return; }
  if (it.radio) { p.radioOn = !p.radioOn; logMsg(p.radioOn ? 'Radio dihidupkan. Lembah FM...' : 'Radio dimatikan.', 'info'); if (p.radioOn) G.radioRepeat = G.time - 2; return; }
  if (it.place === 'perangkap') { takeOne(p, entry); const t = { x: p.x, z: p.z, cd: 0 }; t.mesh = trapMesh(t); world.traps.push(t); t.inter = addInteract({ kind: 'trap', x: t.x, z: t.z, trap: t, name: 'Perangkap Bunyi' }); logMsg('Perangkap bunyi dipasang.', 'info'); return; }
  if (it.cat === 'lontar') { throwItem(p, entry); return; }
  if (entry.id === 'botol_kosong') { logMsg('Isi botol di sinki, sungai atau tong air hujan (E).', 'info'); return; }
}
function takeOne(p, entry) { entry.n--; if (entry.n <= 0) { const i = p.inv.indexOf(entry); if (i >= 0) p.inv.splice(i, 1); for (let k = 0; k < 5; k++) if (p.quick[k] === entry) p.quick[k] = null; } }

// part: a body part, or null to choose the most urgent
function applyMedical(p, entry, part) {
  const it = ITEMS[entry.id], b = p.body;
  const pickPart = test => part || PARTS.slice().sort((a, c) => score(c) - score(a)).find(test);
  const score = q => b.parts[q].wounds.reduce((s, w) => s + (w.bleed && !w.bandaged ? 10 * w.bleed : 0) + (w.kind === 'patah' && !w.splinted ? 5 : 0) + (w.dirty && !w.clean ? 2 : 0), 0);
  let msg = null, dur = 2.5, fn;
  if (it.med === 'balut' || it.med === 'balut_kotor') { const q = pickPart(q => b.parts[q].wounds.some(w => !w.bandaged && w.kind !== 'patah')); if (!q) { logMsg('Tiada luka untuk dibalut.', 'info'); return; } fn = () => treat(b, q, it.med); }
  else if (it.med === 'basmi') { const q = pickPart(q => b.parts[q].wounds.some(w => w.kind !== 'patah' && !w.clean)); if (!q) { logMsg('Tiada luka untuk dibersihkan.', 'info'); return; } fn = () => treat(b, q, 'basmi'); }
  else if (it.med === 'belat') { const q = pickPart(q => b.parts[q].wounds.some(w => w.kind === 'patah' && !w.splinted)); if (!q) { logMsg('Tiada tulang patah.', 'info'); return; } dur = 4; fn = () => treat(b, q, 'belat'); }
  else if (it.med === 'antibiotik') { dur = 1; fn = () => { b.antibioticH = 12; return 'Antibiotik diambil. Jangkitan akan reda.'; }; }
  else if (it.med === 'sakit') { dur = 1; fn = () => { b.painkillerH = 6; b.pain = Math.max(0, b.pain - 40); return 'Sakit berkurang.'; }; }
  else if (it.med === 'serum') { dur = 3; fn = () => { const had = b.infected; b.infected = false; b.virus = 0; for (const pp of PARTS) for (const w of b.parts[pp].wounds) w.virus = false; return had ? 'Serum BG-7 menyerang virus dalam darah anda. Anda selamat... buat masa ini.' : 'Serum disuntik. Tiada virus dalam darah anda.'; }; }
  startAction(`Rawat: ${it.name}`, dur, () => {
    if (!p.inv.includes(entry)) return;
    const m = fn(); if (!m) return;
    if (it.med !== 'basmi' || chance(0.3)) takeOne(p, entry); // alcohol lasts several uses
    logMsg(m, 'good'); sfx('zip', p.x, p.z, 0.5);
  });
}

function dropItem(p, entry, n = entry.n) {
  const i = p.inv.indexOf(entry); if (i < 0) return;
  const g = groundAt(p.x, p.z, true);
  if (n >= entry.n) { p.inv.splice(i, 1); g.items.push(entry); } else { entry.n -= n; g.items.push(Object.assign({}, entry, { n })); }
  for (let k = 0; k < 5; k++) if (p.quick[k] === entry && !p.inv.includes(entry)) p.quick[k] = null;
  refreshGroundMesh(g);
}
function groundAt(x, z, create) {
  let g = world.ground.find(g => dist(g.x, g.z, x, z) < 1.0);
  if (!g && create) {
    g = { kind: 'container', type: 'lantai', x, z, items: [], name: 'Barang di Tanah', id: world.containers.length, ground: true };
    world.ground.push(g); world.containers.push(g); addInteract(g);
  }
  return g;
}
function refreshGroundMesh(g) {
  if (g.mesh) { GFX.scene.remove(g.mesh); g.mesh = null; }
  if (!g.items.length) { removeInteract(g); world.ground.splice(world.ground.indexOf(g), 1); return; }
  const grp = new THREE.Group();
  const y = floorY(g.x, g.z);
  const n = Math.min(4, g.items.length);
  for (let k = 0; k < n; k++) { const m = new THREE.Mesh(fbox(0.28, 0.16, 0.22), fmat(pick([0x8a7356, 0x6a5a3a, 0x9a8a6a]))); m.position.set(rr(-0.2, 0.2), 0.08 + k * 0.05, rr(-0.2, 0.2)); m.rotation.y = rr(0, 3); m.castShadow = true; grp.add(m); }
  grp.position.set(g.x, y, g.z); GFX.scene.add(grp); g.mesh = grp;
}
function floorY(x, z) { const i = cellOf(x), j = cellOf(z); const h = inGrid(i, j) ? world.cellHouse[i * N + j] : 0; return h ? world.houses[h - 1].base + 0.06 : groundY(x, z); }

// ---------------- timed actions ----------------
function startAction(label, dur, done, o = {}) { G.action = { label, t: 0, dur, done, o }; }
function updateAction(dt) {
  const a = G.action; if (!a) return;
  a.t += dt;
  if (a.o.noise && Math.floor(a.t / 0.5) !== Math.floor((a.t - dt) / 0.5)) { emitNoise(G.player.x, G.player.z, a.o.noise, G.player); if (a.o.sound) sfx(a.o.sound, G.player.x, G.player.z, 0.9); }
  if (a.t >= a.dur) { G.action = null; a.done(); }
}
function cancelAction(why) { if (G.action) { if (why) logMsg(why, 'warn'); G.action = null; } }

// ---------------- combat ----------------
function currentWeapon(p) { return p.equip.senjata; }
function attack(p) {
  if (TOUCH.on && TOUCH.attack) touchAutoAim(p);
  const w = currentWeapon(p); const it = w ? ITEMS[w.id] : null;
  if (it && it.cat === 'api') { fireGun(p, w, it); return; }
  if (!it) { shove(p); return; }
  const m = bodyMods(p.body);
  const tired = p.body.stamina < it.stam;
  p.atkT = 0.0001; p.atkDur = it.cd * (tired ? 1.5 : 1) / Math.max(0.6, m.attack); p.atkHit = false; p.atkItem = w; p.atkTired = tired;
  p.body.stamina = Math.max(0, p.body.stamina - it.stam);
  sfx('swing', p.x, p.z, 0.7);
}
function resolveMelee(p) {
  const w = p.atkItem; const it = ITEMS[w.id]; const m = bodyMods(p.body);
  let hit = false;
  const reach = it.reach, arc = it.arc * Math.PI / 360;
  const targets = G.nearby(p.x, p.z, reach + 1).filter(e => e !== p && e.alive).sort((a, b) => dist(p.x, p.z, a.x, a.z) - dist(p.x, p.z, b.x, b.z));
  let n = 0;
  for (const e of targets) {
    const d = dist(p.x, p.z, e.x, e.z); if (d > reach + e.r) continue;
    const a = Math.atan2(e.x - p.x, e.z - p.z); if (Math.abs(wrapA(a - p.rot)) > arc && d > 0.6) continue;
    if (!losClear(p.x, p.z, e.x, e.z, false)) continue;
    const dir = [Math.sin(p.rot), Math.cos(p.rot)];
    let dmg = it.dmg * m.attack * (p.atkTired ? 0.6 : 1) * rr(0.85, 1.15);
    const unaware = isZombie(e) && e.ai !== 'chase' && Math.abs(wrapA(a - e.rot)) < 1.2;
    let head = chance(0.12);
    if (e.downT > 0 && isZombie(e)) { dmg *= 2.6; head = true; logMsg('Hentaman ke kepala!', 'good'); }
    if (unaware) { dmg *= it.stab ? 4 : 2.2; head = true; }
    if (head) dmg *= 1.6;
    damageEnt(e, dmg, p, { dir, knock: 0.35, down: chance(it.knock), heavy: it.heavy * (head ? 1.4 : 1), head, gore: it.heavy > 0.2 ? 1.8 : 1.1, stun: 0.35 });
    hit = true; n++;
    if (!it.heavy || n >= 2) break; // heavy swings can catch two
  }
  if (hit) {
    sfx(it.icon === 'pipe' || it.icon === 'pan' || it.icon === 'crowbar' ? 'hitMetal' : 'hitFlesh', p.x, p.z, 1);
    emitNoise(p.x, p.z, it.noise, p);
    w.dur -= 1;
    if (w.dur <= 0) { logMsg(`${it.name} anda patah!`, 'bad'); p.equip.senjata = null; refreshGear(p); sfx('break', p.x, p.z, 0.6); }
  } else {
    // a swing at a door, window or barricade in front
    const e = edgeInFront(p, 1.1);
    if (e && breakable(e)) { if (e.k === 'window' && e.glass) breakGlass(e, p); else if (e.k !== 'window' || e.boards) hitEdge(e, it.dmg * 0.5, p); w.dur -= 1; }
    else if (it.chop) { const t = treeNear(p.x, p.z, 1.6); if (t) { sfx('hitWood', p.x, p.z, 0.8); spawn('debris', t.x, t.y + 1, t.z, 4, 2); } }
  }
}
function shove(p) {
  if (p.body.stamina < 4) return;
  p.shoveT = 0.0001; p.atkCd = 0.65;
  p.body.stamina = Math.max(0, p.body.stamina - tune.shove_cost);
  sfx('swing', p.x, p.z, 0.5);
  for (const e of G.nearby(p.x, p.z, 1.6)) {
    if (e === p || !e.alive) continue;
    const d = dist(p.x, p.z, e.x, e.z); if (d > 1.3 + e.r) continue;
    const a = Math.atan2(e.x - p.x, e.z - p.z); if (Math.abs(wrapA(a - p.rot)) > 1.1) continue;
    const dir = [Math.sin(a), Math.cos(a)];
    e.x += dir[0] * 1.1; e.z += dir[1] * 1.1; collide(e);
    e.stunT = 0.8; e.atkT = 0;
    if (isZombie(e) && e.kind !== 'bloater' && chance(e.kind === 'runner' ? 0.3 : 0.55)) e.downT = rr(1.6, 2.6);
    if (e.kind === 'rat' || e.kind === 'dog') damageEnt(e, 6, p, { dir });
  }
  emitNoise(p.x, p.z, 4, p);
}
function fireGun(p, w, it) {
  if (w.ammo <= 0) { sfx('empty', p.x, p.z, 1); p.atkCd = 0.3; logMsg('Peluru habis. Tekan R untuk isi semula.', 'warn'); return; }
  w.ammo--; p.atkCd = it.cd;
  const m = bodyMods(p.body);
  const moving = Math.hypot(p.vx || 0, p.vz || 0) > 0.5;
  const spread = it.spread + m.aimShake + (moving ? 0.05 : 0);
  const hx = p.x + Math.sin(p.rot) * 0.6, hz = p.z + Math.cos(p.rot) * 0.6, hy = p.y + 1.35;
  muzzleFlash(hx, hy, hz);
  sfx(w.id === 'senapang' ? 'shotgun' : 'gun', p.x, p.z, 1);
  emitNoise(p.x, p.z, it.noise, p);
  const cands = G.nearby(p.x, p.z, it.reach).filter(e => e !== p && e.alive);
  for (let k = 0; k < it.pellets; k++) {
    const a = p.rot + rr(-spread, spread);
    const dx = Math.sin(a), dz = Math.cos(a);
    let best = null, bt = it.reach;
    for (const e of cands) {
      const ox = e.x - p.x, oz = e.z - p.z; const t = ox * dx + oz * dz; if (t < 0.2 || t > bt) continue;
      const perp = Math.abs(ox * dz - oz * dx); if (perp > e.r + 0.12) continue;
      if (!losClear(p.x, p.z, e.x, e.z, true)) continue;
      best = e; bt = t;
    }
    // walls stop bullets: march to the first blocking edge
    let ex = p.x + dx * bt, ez = p.z + dz * bt;
    if (!best) { for (let s = 0.5; s < bt; s += 0.5) if (!losClear(p.x, p.z, p.x + dx * s, p.z + dz * s, true)) { ex = p.x + dx * s; ez = p.z + dz * s; spawn('spark', ex, hy, ez, 5, 2); break; } }
    tracer(hx, hy, hz, ex, best ? best.y + 1.2 : hy, ez);
    if (best) {
      const head = chance(it.pellets > 1 ? 0.1 : 0.22);
      const fall = it.pellets > 1 ? clamp(1.3 - bt / it.reach, 0.3, 1) : 1;
      damageEnt(best, it.dmg * fall * (head ? 2.5 : 1) * rr(0.9, 1.1), p, { dir: [dx, dz], knock: it.pellets > 1 ? 0.25 : 0.15, heavy: (it.heavy || 0.1) * (head ? 2 : 1), head, gore: it.pellets > 1 ? 1.4 : 1.2, down: it.pellets > 1 && chance(0.2) });
    }
  }
  // a window in the line of fire shatters
  const e = edgeInFront(p, 2); if (e && e.k === 'window' && e.glass) breakGlass(e, p);
}
function reload(p) {
  const w = p.equip.senjata; if (!w) return; const it = ITEMS[w.id]; if (it.cat !== 'api') return;
  if (w.ammo >= it.mag) return;
  const have = countItem(p, it.ammo); if (!have) { logMsg(`Tiada ${ITEMS[it.ammo].name}.`, 'warn'); return; }
  startAction('Isi peluru', it.pellets > 1 ? 1.8 : 1.2, () => { const n = Math.min(it.mag - w.ammo, countItem(p, it.ammo)); takeItem(p, it.ammo, n); w.ammo += n; sfx('reload', p.x, p.z, 1); });
}
function throwItem(p, entry) {
  const it = ITEMS[entry.id];
  const tgt = (TOUCH.on ? null : screenToGround(INPUT.mx, INPUT.my, p.y)) || new THREE.Vector3(p.x + Math.sin(p.rot) * 8, p.y, p.z + Math.cos(p.rot) * 8);
  let dx = tgt.x - p.x, dz = tgt.z - p.z; const d = Math.min(14, Math.hypot(dx, dz)) || 1; const k = d / (Math.hypot(dx, dz) || 1); dx *= k; dz *= k;
  takeOne(p, entry);
  const T = 0.55 + d * 0.03;
  const mesh = new THREE.Group(); mesh.add(makeWeaponMesh(entry.id === 'molotov' ? 'botol_kaca' : 'botol_kaca'));
  const mm = new THREE.Mesh(fbox(0.1, 0.22, 0.1), fmat(entry.id === 'jam_loceng' ? 0xc03a2b : entry.id === 'molotov' ? 0x6f8f3f : 0x4f8f62)); mesh.add(mm);
  mesh.position.set(p.x, p.y + 1.5, p.z); GFX.scene.add(mesh);
  G.throws.push({ id: entry.id, x: p.x, y: p.y + 1.5, z: p.z, vx: dx / T, vz: dz / T, vy: 4.9 * T, t: T, mesh });
  p.shoveT = 0.0001; sfx('swing', p.x, p.z, 0.6);
}
function edgeInFront(p, range) {
  let best = null, bd = range;
  const ci = cellOf(p.x), cj = cellOf(p.z);
  for (let i = ci - 1; i <= ci + 2; i++) for (let j = cj - 1; j <= cj + 2; j++) for (const d of ['V', 'H']) {
    const e = getEdge(d, i, j); if (!e) continue;
    const c = edgeCenter(e); const dd = dist(p.x, p.z, c.x, c.z); if (dd > bd) continue;
    const a = Math.atan2(c.x - p.x, c.z - p.z); if (Math.abs(wrapA(a - p.rot)) > 0.9) continue;
    best = e; bd = dd;
  }
  return best;
}
function treeNear(x, z, r) { let best = null, bd = r; for (const t of world.trees) { if (t.cut || t.kind === 'rock') continue; const d = dist(x, z, t.x, t.z); if (d < bd) { bd = d; best = t; } } return best; }

// ---------------- interaction ----------------
// returns {label, run} for the best thing to do with E, or null
function findInteraction(p) {
  const opts = [];
  const fx = p.x + Math.sin(p.rot) * 0.5, fz = p.z + Math.cos(p.rot) * 0.5;
  for (const o of nearbyInteracts(p.x, p.z, 1.9)) {
    const d = dist(fx, fz, o.x, o.z); if (d > 1.7) continue;
    if (!losClear(p.x, p.z, o.x, o.z, false) && dist(p.x, p.z, o.x, o.z) > 0.9) continue;
    opts.push([d, o]);
  }
  // doors and windows
  const ci = cellOf(p.x), cj = cellOf(p.z);
  for (let i = ci - 1; i <= ci + 2; i++) for (let j = cj - 1; j <= cj + 2; j++) for (const dd of ['V', 'H']) {
    const e = getEdge(dd, i, j); if (!e || !(e.k === 'door' || e.k === 'bdoor' || e.k === 'window')) continue;
    const c = edgeCenter(e); const d = dist(fx, fz, c.x, c.z); if (d < 1.3) opts.push([d + (e.k === 'window' && e.glass && !e.boards ? 0.7 : -0.2), { kind: 'edge', e, x: c.x, z: c.z }]);
  }
  for (const n of G.nearby(p.x, p.z, 2)) if (n.kind === 'npc' && n.alive) opts.push([dist(fx, fz, n.x, n.z) - 0.1, { kind: 'npc', n }]);
  if (isWater(fx + Math.sin(p.rot) * 0.6, fz + Math.cos(p.rot) * 0.6) || isWater(p.x, p.z)) opts.push([1.5, { kind: 'water' }]);
  opts.sort((a, b) => a[0] - b[0]);
  for (const [, o] of opts) { const r = interactionFor(p, o); if (r) return r; }
  return null;
}
function interactionFor(p, o) {
  const power = G.power, water = G.water;
  switch (o.kind) {
    case 'container': {
      if (o.ground && !o.items.length) return null;
      return { label: o.corpse ? `Geledah ${o.name}` : `Buka ${o.name}`, run: () => { openLoot(o); if (o.car && o.alarm && !o.alarmDone) { o.alarmDone = true; G.alarms.push({ x: o.x, z: o.z, t: 20, kind: 'car', next: 0 }); logMsg('PENGGERA KERETA BERBUNYI!', 'bad'); } } };
    }
    case 'edge': {
      const e = o.e;
      if (e.k === 'door' || e.k === 'bdoor') {
        if (e.boards > 0) return { label: 'Pintu ini dipaku', run: () => {} };
        return { label: e.open ? 'Tutup Pintu' : 'Buka Pintu', run: () => setDoor(e, !e.open) };
      }
      if (e.k === 'window') {
        if (e.glass && !e.boards) return { label: 'Pecahkan Kaca (bising)', run: () => { breakGlass(e, p); if (!p.equip.senjata) { addWound(p.body, pick(['lenganKiri', 'lenganKanan']), 'kaca'); logMsg('Tangan anda terluka oleh kaca!', 'bad'); } } };
        if (e.shards && !e.boards) return { label: 'Bersihkan Serpihan Kaca', run: () => startAction('Bersihkan kaca', 2.5, () => { e.shards = false; logMsg('Serpihan kaca dibersihkan.', 'info'); }) };
        if (e.boards > 0 && hasTool(p, 'penukul')) return { label: `Cabut Papan (${e.boards})`, run: () => startAction('Cabut papan', 2.5, () => { e.boards--; updateWindowMesh(e); giveItem(p, 'papan'); }, { noise: 8, sound: 'hammer' }) };
      }
      return null;
    }
    case 'tv': return { label: power ? (o.on ? 'Matikan TV' : 'Hidupkan TV') : 'TV (tiada elektrik)', run: () => { if (power) { o.on = !o.on; if (o.on) G.tvRepeat = G.time - 2; } } };
    case 'bed': return { label: 'Tidur', run: () => trySleep(p, true) };
    case 'sink': return { label: water ? 'Minum / Isi Botol' : 'Sinki (air terputus)', run: () => { if (!water) return; drinkWater(p, 'air_botol'); } };
    case 'stove': return null;
    case 'pump': return { label: power ? 'Isi Petrol (botol kosong)' : 'Pam (tiada elektrik)', run: () => { if (!power) return; if (!takeItem(p, 'botol_kosong', 1)) { logMsg('Perlu botol plastik kosong.', 'warn'); return; } startAction('Isi petrol', 2, () => { giveItem(p, 'petrol'); logMsg('Botol petrol diisi.', 'good'); }); } };
    case 'tree': {
      const t = o.tree; if (t.cut) return null;
      if (!hasTool(p, 'kapak')) return { label: 'Pokok (perlu kapak/parang)', run: () => {} };
      return { label: 'Tebang Pokok', run: () => startAction('Menebang', 5, () => cutTree(t, p), { noise: 11, sound: 'hitWood' }) };
    }
    case 'npc': { const n = o.n; return { label: `Bercakap dengan ${n.name}`, run: () => { const lines = n.infected ? NPC_LINES.sick : G.time < 30 ? NPC_LINES.day1 : NPC_LINES.panic; n.say = { t: 4, text: pick(lines) }; n.rot = Math.atan2(p.x - n.x, p.z - n.z); } }; }
    case 'fire': {
      const f = o.fire;
      if (!f.lit) return { label: hasTool(p, 'api') ? 'Nyalakan Unggun Api' : 'Unggun Api (perlu pemetik api)', run: () => { if (!hasTool(p, 'api')) return; if (f.fuel <= 0 && !addFuel(p, f)) { logMsg('Perlu bahan api: papan, batang atau kayu balak.', 'warn'); return; } f.lit = true; logMsg('Unggun api menyala. Hangat... tetapi cahayanya kelihatan dari jauh.', 'info'); } };
      return { label: `Tambah Bahan Api (${Math.round(f.fuel)} jam)`, run: () => { if (!addFuel(p, f)) logMsg('Tiada bahan api.', 'warn'); } };
    }
    case 'barrel': return { label: `Tong Air (${Math.round(o.barrel.water)}) Minum / Isi`, run: () => { if (o.barrel.water < 1) { logMsg('Tong kosong. Tunggu hujan.', 'info'); return; } o.barrel.water -= 1; drinkWater(p, 'air_botol'); } };
    case 'trap': return { label: 'Ambil Perangkap', run: () => { const t = o.trap; GFX.scene.remove(t.mesh); world.traps.splice(world.traps.indexOf(t), 1); removeInteract(o); giveItem(p, 'perangkap'); } };
    case 'water': return { label: 'Minum Air Sungai / Isi Botol', run: () => drinkWater(p, 'air_kotor') };
    case 'buildbed': return { label: 'Tidur', run: () => trySleep(p, true) };
  }
  return null;
}
function drinkWater(p, kind) {
  const b = p.body;
  const bottle = p.inv.find(e => e.id === 'botol_kosong');
  if (bottle) { startAction('Isi botol', 1.5, () => { if (takeItem(p, 'botol_kosong', 1)) { giveItem(p, kind); logMsg(`Botol diisi: ${ITEMS[kind].name}.`, 'good'); } }); return; }
  startAction('Minum', 2, () => { b.thirst = Math.max(0, b.thirst - 35); if (kind === 'air_kotor' && chance(0.4)) { b.sickness += 40; logMsg('Air sungai itu kotor...', 'bad'); } sfx('drink', p.x, p.z, 0.8); });
}
function addFuel(p, f) {
  for (const id of ['batang', 'papan', 'kayu_balak']) if (countItem(p, id) && takeItem(p, id, 1)) { f.fuel += ITEMS[id].fuel; return true; }
  return false;
}
function cutTree(t, p) {
  t.cut = true; const m4 = new THREE.Matrix4(); t.im.getMatrixAt(t.idx, m4);
  const pos = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m4.decompose(pos, q, s);
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 * 0.97));
  m4.compose(pos.add(new THREE.Vector3(0, 0.25, 0)), q, s.multiplyScalar(0.98)); t.im.setMatrixAt(t.idx, m4); t.im.instanceMatrix.needsUpdate = true;
  setTimeoutGame(() => { m4.compose(pos, q, new THREE.Vector3(0, 0, 0)); t.im.setMatrixAt(t.idx, m4); t.im.instanceMatrix.needsUpdate = true; }, 40);
  const ks = world.shash[hashKey(t.x, t.z)]; if (ks) { const i = ks.indexOf(t.col); if (i >= 0) ks.splice(i, 1); }
  const i = cellOf(t.x), j = cellOf(t.z); if (inGrid(i, j)) world.solid[i * N + j] = Math.max(0, world.solid[i * N + j] - 1);
  giveItem(p, 'kayu_balak', t.kind === 'pine' ? 2 : 1); giveItem(p, 'batang', 2);
  sfx('break', t.x, t.z, 1); spawn('debris', t.x, t.y + 1.5, t.z, 20, 3, { life: 2 }); emitNoise(t.x, t.z, 14, p);
  logMsg('Pokok tumbang. Dapat kayu balak dan batang kayu.', 'good');
}
function trySleep(p, onBed) {
  const danger = G.ents.some(e => hostile(e) && dist(e.x, e.z, p.x, p.z) < 18 && (e.ai === 'chase' || e.ai === 'investigate'));
  if (danger) { logMsg('Anda tidak boleh tidur — ada bahaya berdekatan!', 'warn'); return; }
  if (p.body.fatigue < 25) { logMsg('Anda belum mengantuk.', 'info'); return; }
  G.sleep = { bed: onBed, t: 0 }; p.body.sleeping = true; logMsg('Anda tertidur...', 'info');
}
function wake(why) { if (!G.sleep) return; G.sleep = null; G.player.body.sleeping = false; if (why) logMsg(why, why.includes('!') ? 'bad' : 'info'); }

// ---------------- crafting ----------------
function craftStatus(p, r) {
  const missing = [];
  for (const [id, n] of r.needs) { const have = countItem(p, id); if (have < Math.max(1, n)) missing.push(`${ITEMS[id].name}${n > 1 ? ' x' + n : ''}`); }
  if (r.tool && !hasTool(p, r.tool)) missing.push(`alat: ${ITEMS[r.tool] ? ITEMS[r.tool].name : r.tool}`);
  if (r.near === 'api' && !nearHeat(p)) missing.push('unggun api / dapur');
  return missing;
}
function nearHeat(p) { return world.fires.some(f => f.lit !== false && dist(f.x, f.z, p.x, p.z) < 3) || (G.power && nearbyInteracts(p.x, p.z, 2.5).some(o => o.kind === 'stove')); }
function craft(p, r) {
  if (craftStatus(p, r).length || G.action) return;
  startAction(r.name, r.time, () => {
    if (craftStatus(p, r).length) return;
    for (const [id, n] of r.needs) if (n > 0) takeItem(p, id, n);
    for (const [id, n] of r.gives) giveItem(p, id, n);
    logMsg(`Dibuat: ${r.name}.`, 'good'); sfx('zip', p.x, p.z, 0.6);
  }, { noise: r.noise || 0, sound: r.noise ? 'hitWood' : null });
}

// ---------------- building ----------------
function buildTarget(p, b) {
  const pt = screenToGround(INPUT.mx, INPUT.my, floorY(p.x, p.z)); if (!pt) return null;
  if (dist(pt.x, pt.z, p.x, p.z) > 4.5) return { ok: false, why: 'Terlalu jauh', x: pt.x, z: pt.z, cell: true, i: cellOf(pt.x), j: cellOf(pt.z) };
  if (b.on === 'cell') {
    const i = cellOf(pt.x), j = cellOf(pt.z);
    let ok = inGrid(i, j) && world.solid[i * N + j] === 0 && !world.deep[i * N + j] && !isWater(i - OFF + 0.5, j - OFF + 0.5);
    if (ok && world.builds.some(s => s.i === i && s.j === j && s.on === 'cell')) ok = false;
    if (ok && dist(i - OFF + 0.5, j - OFF + 0.5, p.x, p.z) < 0.7) ok = false;
    return { cell: true, i, j, x: i - OFF + 0.5, z: j - OFF + 0.5, ok, why: ok ? '' : 'Tempat tidak sesuai' };
  }
  const fx = pt.x - Math.floor(pt.x), fz = pt.z - Math.floor(pt.z);
  const ci = cellOf(pt.x), cj = cellOf(pt.z);
  const cands = [['V', ci, cj, fx], ['V', ci + 1, cj, 1 - fx], ['H', ci, cj, fz], ['H', ci, cj + 1, 1 - fz]].sort((a, b2) => a[3] - b2[3]);
  if (b.on === 'window') {
    for (const [d, i, j] of cands) { const e = getEdge(d, i, j); if (e && e.k === 'window') return { d, i, j, e, ok: e.boards < 4, why: e.boards >= 4 ? 'Sudah penuh' : '', ...edgeCenter({ d, i, j }) }; }
    // also any window within reach
    return { d: cands[0][0], i: cands[0][1], j: cands[0][2], ok: false, why: 'Pilih tingkap', ...edgeCenter({ d: cands[0][0], i: cands[0][1], j: cands[0][2] }) };
  }
  const [d, i, j] = cands[0];
  const e = getEdge(d, i, j);
  let ok = !e || (e.brokenDeco);
  const c = edgeCenter({ d, i, j });
  const a = d === 'V' ? [i - 1, j] : [i, j - 1], bb = [i, j];
  if (ok && (!inGrid(a[0], a[1]) || !inGrid(bb[0], bb[1]))) ok = false;
  if (ok && (world.deep[a[0] * N + a[1]] || world.deep[bb[0] * N + bb[1]])) ok = false;
  if (ok && dist(c.x, c.z, p.x, p.z) < 0.45) ok = false;
  return { d, i, j, ok, why: ok ? '' : 'Tempat tidak sesuai', x: c.x, z: c.z };
}
function buildCost(p, b) {
  const miss = [];
  for (const [id, n] of b.cost) if (countItem(p, id) < n) miss.push(`${ITEMS[id].name} ${countItem(p, id)}/${n}`);
  if (b.tool && !hasTool(p, b.tool)) miss.push(`alat: ${ITEMS[b.tool].name}`);
  return miss;
}
function placeBuild(p, b, t) {
  if (!t || !t.ok || G.action) return;
  const miss = buildCost(p, b); if (miss.length) { logMsg('Tidak cukup: ' + miss.join(', '), 'warn'); return; }
  startAction(`Membina ${b.name}`, b.time, () => {
    if (buildCost(p, b).length) return;
    const t2 = Object.assign({}, t);
    if (b.on !== 'window' && b.on !== 'cell') { const e = getEdge(t2.d, t2.i, t2.j); if (e && !e.brokenDeco) return; }
    for (const [id, n] of b.cost) takeItem(p, id, n);
    createBuild({ type: b.id, on: b.on, d: t2.d, i: t2.i, j: t2.j });
    G.objectives && G.objectives.check();
  }, { noise: b.tool ? tune.noise_build : 6, sound: b.tool ? 'hammer' : 'hitWood' });
}
const BUILD_GROUP = () => world.buildGroup || (world.buildGroup = (() => { const g = new THREE.Group(); world.root.add(g); return g; })());
function createBuild(s, restore) {
  const B = BUILDS.find(b => b.id === s.type);
  if (s.on === 'window') {
    const e = getEdge(s.d, s.i, s.j); if (!e || e.k !== 'window') return;
    e.boards = Math.min(4, e.boards + (restore ? s.n || 1 : 1)); e.boardHp = 70; updateWindowMesh(e);
    if (!restore) { const ex = world.builds.find(x => x.on === 'window' && x.d === s.d && x.i === s.i && x.j === s.j); if (ex) ex.n = e.boards; else world.builds.push({ type: s.type, on: 'window', d: s.d, i: s.i, j: s.j, n: e.boards }); }
    return;
  }
  if (s.on === 'edge') {
    const old = getEdge(s.d, s.i, s.j); if (old && old.brokenDeco) clearEdge(old);
    const k = s.type === 'dinding' ? 'bwall' : s.type === 'pintu' ? 'bdoor' : 'fence';
    const e = setEdge(s.d, s.i, s.j, { k, hp: s.hp ?? B.hp, maxHp: B.hp, open: false, boards: 0, build: s });
    const c = edgeCenter(e); const y = floorY(c.x + (s.d === 'V' ? -0.3 : 0), c.z + (s.d === 'H' ? -0.3 : 0));
    const gb = new GeoBuilder();
    const L = 1.04, H = k === 'fence' ? 1.15 : 2.4, T = 0.16;
    const along = s.d === 'V' ? [0, 1] : [1, 0];
    if (k === 'bwall') {
      for (let r = 0; r < 6; r++) gb.box(s.d === 'V' ? T : L, 0.36, s.d === 'V' ? L : T, c.x, y + 0.2 + r * 0.39, c.z, r % 2 ? 0xb58a55 : 0xa47a48);
      for (const o of [-0.5, 0.5]) gb.box(0.14, H + 0.1, 0.14, c.x + along[0] * o, y + H / 2, c.z + along[1] * o, 0x7a5a32);
    } else if (k === 'fence') {
      for (let r = 0; r < 4; r++) gb.box(s.d === 'V' ? 0.06 : 0.16, H, s.d === 'V' ? 0.16 : 0.06, c.x + along[0] * (-0.38 + r * 0.25), y + H / 2, c.z + along[1] * (-0.38 + r * 0.25), 0xb58a55);
      gb.box(s.d === 'V' ? 0.08 : L, 0.12, s.d === 'V' ? L : 0.08, c.x, y + 0.85, c.z, 0x8a6a3a);
    } else {
      gb.box(s.d === 'V' ? T : L, 0.25, s.d === 'V' ? L : T, c.x, y + H - 0.12, c.z, 0x7a5a32);
      for (const o of [-0.5, 0.5]) gb.box(0.14, H, 0.14, c.x + along[0] * o, y + H / 2, c.z + along[1] * o, 0x7a5a32);
    }
    const m = new THREE.Mesh(gb.build(), MAT.built); m.castShadow = true; m.receiveShadow = true;
    const grp = new THREE.Group(); grp.add(m);
    if (k === 'bdoor') {
      const pv = new THREE.Group(); pv.position.set(c.x - along[0] * 0.45, y, c.z - along[1] * 0.45);
      const pn = new THREE.Mesh(new THREE.BoxGeometry(s.d === 'V' ? 0.08 : 0.88, 2.1, s.d === 'V' ? 0.88 : 0.08), MAT.door); pn.position.set(along[0] * 0.44, 1.05, along[1] * 0.44); pn.castShadow = true; pv.add(pn); grp.add(pv);
      e.mesh = pv; e.openSign = 1; e.frame = grp;
    }
    BUILD_GROUP().add(grp); e.buildMesh = grp; if (k !== 'bdoor') e.mesh = grp; else e.mesh = e.mesh;
    e.destroyMesh = grp;
    if (!restore) world.builds.push(s);
    if (!restore) logMsg(`${B.name} siap.`, 'good');
    return;
  }
  // cell builds
  const x = s.i - OFF + 0.5, z = s.j - OFF + 0.5, y = floorY(x, z);
  const gb = new GeoBuilder();
  if (s.type === 'unggun') {
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28; gb.box(0.2, 0.15, 0.2, x + Math.cos(a) * 0.45, y + 0.07, z + Math.sin(a) * 0.45, 0x7a7770, a); }
    for (let k = 0; k < 3; k++) gb.box(0.1, 0.1, 0.7, x, y + 0.12, z, 0x5a3e28, k * 1.05, 0.25);
    const f = { kind: 'camp', x, z, y, r: 0.5, lit: s.lit || false, fuel: s.fuel ?? 2, build: s };
    world.fires.push(f); addFireFx(f); f.inter = addInteract({ kind: 'fire', x, z: z + 0.01, fire: f, name: 'Unggun Api' }); s.fire = f;
    s.box = addBox(x - 0.35, z - 0.35, x + 0.35, z + 0.35, 'fire');
  } else if (s.type === 'katil') {
    gb.box(0.95, 0.35, 1.9, x, y + 0.18, z + 0.45, 0x8a6a3a); gb.box(0.9, 0.12, 1.8, x, y + 0.42, z + 0.45, 0x9a8f77); gb.box(0.5, 0.1, 0.35, x, y + 0.5, z - 0.3, 0xd8d0c0);
    s.inter = addInteract({ kind: 'buildbed', x: x + 0.9, z, name: 'Katil' });
    s.box = addBox(x - 0.48, z - 0.5, x + 0.48, z + 1.4, 'bed');
  } else if (s.type === 'tong_air') {
    gb.shape(new THREE.CylinderGeometry(0.4, 0.36, 0.95, 8), x, y + 0.48, z, 0x7a5a32); gb.shape(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 8), x, y + 0.2, z, 0x4a4a4a); gb.shape(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 8), x, y + 0.8, z, 0x4a4a4a);
    s.barrel = { water: s.water || 0 }; s.inter = addInteract({ kind: 'barrel', x, z: z + 0.6, barrel: s.barrel, name: 'Tong Air' });
    s.box = addBox(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 'barrel');
  } else if (s.type === 'peti') {
    gb.box(0.9, 0.55, 0.6, x, y + 0.28, z, 0xa47a48); gb.box(0.95, 0.06, 0.65, x, y + 0.57, z, 0x7a5a32);
    const c = { kind: 'container', type: 'peti_kayu', x, z: z + 0.5, items: s.items || [], name: 'Peti Kayu', id: world.containers.length, chest: true };
    s.items = c.items; world.containers.push(c); s.inter = addInteract(c);
    s.box = addBox(x - 0.45, z - 0.3, x + 0.45, z + 0.3, 'chest');
  }
  const m = new THREE.Mesh(gb.build(), MAT.props); m.castShadow = true; m.receiveShadow = true; BUILD_GROUP().add(m); s.mesh = m;
  if (!restore) { world.builds.push(s); logMsg(`${B.name} siap.`, 'good'); }
}
function dismantleAt(p) {
  const pt = screenToGround(INPUT.mx, INPUT.my, floorY(p.x, p.z)); if (!pt || dist(pt.x, pt.z, p.x, p.z) > 4) return;
  const i = cellOf(pt.x), j = cellOf(pt.z);
  const cell = world.builds.find(s => s.on === 'cell' && s.i === i && s.j === j);
  if (cell) {
    startAction('Membuka', 2, () => {
      if (cell.mesh) BUILD_GROUP().remove(cell.mesh); if (cell.box) removeBox(cell.box); if (cell.inter) removeInteract(cell.inter);
      if (cell.fire) { removeFireFx(cell.fire); world.fires.splice(world.fires.indexOf(cell.fire), 1); }
      if (cell.items) for (const it of cell.items) groundAt(p.x, p.z, true).items.push(it);
      world.builds.splice(world.builds.indexOf(cell), 1);
      const B = BUILDS.find(b => b.id === cell.type); for (const [id, n] of B.cost) if (id !== 'paku') giveItem(p, id, Math.ceil(n / 2));
      logMsg('Dibuka. Sebahagian bahan diperoleh semula.', 'info');
    }, { noise: 10, sound: 'hammer' });
    return;
  }
  const fx = pt.x - Math.floor(pt.x), fz = pt.z - Math.floor(pt.z);
  const cands = [['V', i, j, fx], ['V', i + 1, j, 1 - fx], ['H', i, j, fz], ['H', i, j + 1, 1 - fz]].sort((a, b) => a[3] - b[3]);
  for (const [d, ii, jj] of cands) {
    const e = getEdge(d, ii, jj); if (!e || !e.build) continue;
    startAction('Membuka', 2.5, () => { if (e.destroyMesh) BUILD_GROUP().remove(e.destroyMesh); clearEdge(e); world.builds.splice(world.builds.indexOf(e.build), 1); giveItem(p, 'papan', 2); logMsg('Dibuka. Dapat 2 papan semula.', 'info'); }, { noise: 10, sound: 'hammer' });
    return;
  }
}
function trapMesh(t) {
  const g = new THREE.Group();
  const y = floorY(t.x, t.z);
  const l = new THREE.Mesh(fbox(1.2, 0.02, 0.02), fmat(0xc2a168)); l.position.y = 0.25; g.add(l);
  for (const o of [-0.25, 0.25]) { const c = new THREE.Mesh(fbox(0.1, 0.14, 0.1), fmat(0x9aa3ab)); c.position.set(o, 0.17, 0); g.add(c); }
  for (const o of [-0.6, 0.6]) { const s = new THREE.Mesh(fbox(0.04, 0.35, 0.04), fmat(0x7a5530)); s.position.set(o, 0.17, 0); g.add(s); }
  g.position.set(t.x, y, t.z); g.rotation.y = rr(0, 3); GFX.scene.add(g); return g;
}
