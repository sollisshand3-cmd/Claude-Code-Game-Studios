// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// The world: terrain, water, roads, town lots, houses with rooms and furniture, shops, the lab,
// trees and grass; the navigation grid with walls on cell edges, collision, line of sight and A*.
'use strict';

const N = 140, OFF = 70;            // nav grid: N x N cells of 1 m, world x = i - OFF
const WL = -0.7;                    // water level
const LABH = 3.2;                   // lab plateau height
const MAPH = 106;                   // the player may walk within +-MAPH
const WALL_H = 2.6;
const ROAD_HW = 3;
const ROADS_H = [{ z: -30, x0: -62, x1: 64 }, { z: 4, x0: -112, x1: 112 }, { z: 34, x0: -62, x1: 64 }];
const ROADS_V = [{ x: -40, z0: -30, z1: 34 }, { x: -8, z0: -55, z1: 34 }, { x: 26, z0: -30, z1: 112 }];
const LAB = { x0: -13, z0: -67, x1: 13, z1: -57 };

let world = null;
const eVi = (i, j) => i * N + j;          // edge on line x=i between cells (i-1,j) and (i,j)
const eHi = (i, j) => i * (N + 1) + j;    // edge on line z=j between cells (i,j-1) and (i,j)
const inGrid = (i, j) => i >= 0 && j >= 0 && i < N && j < N;
const cellOf = v => Math.floor(v) + OFF;

function rectDist(x, z, x0, z0, x1, z1) { const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1); return Math.hypot(dx, dz); }
function riverZ(x) { return 62 + 4 * Math.sin(x / 17) + 2 * Math.sin(x / 7.3); }
const BRIDGE = { x0: 22.4, x1: 29.6, z0: 55, z1: 76, y: 0.45 };
function onBridge(x, z) { return x > BRIDGE.x0 && x < BRIDGE.x1 && z > BRIDGE.z0 && z < BRIDGE.z1; }

function terrainH(x, z) {
  const n = world.noise;
  let h = (n.fbm(x * 0.016 + 3, z * 0.016 - 7, 4) - 0.42) * 18 + (n.n2(x * 0.09, z * 0.09) - 0.5) * 1.4;
  const r = Math.max(Math.abs(x), Math.abs(z));
  h += smooth(72, 112, r) * 16;
  const dHw = Math.abs(z - 4); if (dHw < 10) h = lerp(0.12, h, smooth(4.5, 10, dHw));
  if (z > 40) { const dS = Math.abs(x - 26); if (dS < 10) h = lerp(0.12, h, smooth(4.5, 10, dS)); }
  const dt = rectDist(x, z, -62, -48, 64, 46); h = lerp(0, h, smooth(0, 16, dt));
  const dl = rectDist(x, z, -16, -72, 16, -52); h = lerp(LABH, h, smooth(0, 9, dl));
  if (Math.abs(x + 8) < 6 && z < -43 && z > -57) { const t = smooth(-44, -53, z); h = lerp(LABH * t, h, smooth(3.2, 6, Math.abs(x + 8))); }
  const dr = Math.abs(z - riverZ(x)); h = Math.min(h, lerp(-2.4, h, smooth(3.5, 9, dr)));
  const dk = Math.hypot((x - 86) / 1.25, z + 14); h = Math.min(h, lerp(-2.8, h, smooth(9, 21, dk)));
  return h;
}
// fast lookups from a 1 m height grid
const HG_N = 221;
function groundY(x, z) {
  const g = world.hg; const fx = clamp(x + 110, 0, 219.999), fz = clamp(z + 110, 0, 219.999);
  const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  const a = g[iz * HG_N + ix], b = g[iz * HG_N + ix + 1], c = g[(iz + 1) * HG_N + ix], d = g[(iz + 1) * HG_N + ix + 1];
  let h = lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
  if (onBridge(x, z)) h = Math.max(h, BRIDGE.y);
  return h;
}
function isDeep(x, z) { return !onBridge(x, z) && groundY(x, z) < WL - 0.45; }
function isWater(x, z) { return !onBridge(x, z) && groundY(x, z) < WL + 0.05; }
function nearRoad(x, z, m) {
  for (const r of ROADS_H) if (x >= r.x0 - m && x <= r.x1 + m && Math.abs(z - r.z) < ROAD_HW + m) return true;
  for (const r of ROADS_V) if (z >= r.z0 - m && z <= r.z1 + m && Math.abs(x - r.x) < ROAD_HW + m) return true;
  return false;
}

// ---------------- edges (walls, doors, windows, fences) ----------------
function setEdge(d, i, j, o) {
  o.d = d; o.i = i; o.j = j;
  if (d === 'V') { if (i < 0 || i > N || j < 0 || j >= N) return null; world.eV[eVi(i, j)] = o; }
  else { if (i < 0 || i >= N || j < 0 || j > N) return null; world.eH[eHi(i, j)] = o; }
  return o;
}
function getEdge(d, i, j) {
  if (d === 'V') return (i < 0 || i > N || j < 0 || j >= N) ? null : world.eV[eVi(i, j)];
  return (i < 0 || i >= N || j < 0 || j > N) ? null : world.eH[eHi(i, j)];
}
function clearEdge(e) { if (e.d === 'V') world.eV[eVi(e.i, e.j)] = null; else world.eH[eHi(e.i, e.j)] = null; }
function edgeBetween(i, j, ni, nj) {
  if (ni === i + 1) return getEdge('V', i + 1, j);
  if (ni === i - 1) return getEdge('V', i, j);
  if (nj === j + 1) return getEdge('H', i, j + 1);
  if (nj === j - 1) return getEdge('H', i, j);
  return null;
}
function edgeCenter(e) { return e.d === 'V' ? { x: e.i - OFF, z: e.j - OFF + 0.5 } : { x: e.i - OFF + 0.5, z: e.j - OFF }; }
function blocksMove(e) {
  if (!e) return false;
  if (e.k === 'door' || e.k === 'bdoor') return !e.open || e.boards > 0;
  if (e.k === 'window') return e.glass || e.boards > 0;
  return true;
}
function blocksSight(e) {
  if (!e) return false;
  if (e.k === 'wall' || e.k === 'bwall') return true;
  if (e.k === 'door' || e.k === 'bdoor') return !e.open;
  if (e.k === 'window') return e.boards >= 2;
  return false;
}
const breakable = e => e && e.k !== 'wall';

// ---------------- static collision: boxes and circles in a 4 m hash ----------------
function hashKey(x, z) { return (Math.floor(x / 4) + 64) * 1000 + (Math.floor(z / 4) + 64); }
function addBox(x0, z0, x1, z1, tag) {
  const b = { x0, z0, x1, z1, tag };
  for (let x = Math.floor(x0 / 4); x <= Math.floor(x1 / 4); x++) for (let z = Math.floor(z0 / 4); z <= Math.floor(z1 / 4); z++) {
    const k = (x + 64) * 1000 + (z + 64); (world.shash[k] || (world.shash[k] = [])).push(b);
  }
  for (let i = cellOf(x0 + 0.05); i <= cellOf(x1 - 0.05); i++) for (let j = cellOf(z0 + 0.05); j <= cellOf(z1 - 0.05); j++) if (inGrid(i, j)) world.solid[i * N + j]++;
  return b;
}
function removeBox(b) {
  for (const k in world.shash) { const a = world.shash[k]; const ix = a.indexOf(b); if (ix >= 0) a.splice(ix, 1); }
  for (let i = cellOf(b.x0 + 0.05); i <= cellOf(b.x1 - 0.05); i++) for (let j = cellOf(b.z0 + 0.05); j <= cellOf(b.z1 - 0.05); j++) if (inGrid(i, j)) world.solid[i * N + j] = Math.max(0, world.solid[i * N + j] - 1);
}
function addCircle(x, z, r, tag) {
  const c = { cx: x, cz: z, r, tag }; const k = hashKey(x, z); (world.shash[k] || (world.shash[k] = [])).push(c);
  const i = cellOf(x), j = cellOf(z); if (inGrid(i, j)) world.solid[i * N + j]++;
  return c;
}

// circle mover vs edges / boxes / circles / deep water. e: {x, z, r}; flags: canWindow (unused)
function collide(e) {
  const r = e.r;
  const ci = cellOf(e.x), cj = cellOf(e.z);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = ci - 1; i <= ci + 2; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const ed = getEdge('V', i, j); if (!blocksMove(ed)) continue;
      const X = i - OFF, Z0 = j - OFF, cz = clamp(e.z, Z0, Z0 + 1), dx = e.x - X, dz = e.z - cz, d2 = dx * dx + dz * dz, rr2 = r + 0.09;
      if (d2 < rr2 * rr2) { const d = Math.sqrt(d2) || 0.0001; const push = rr2 - d; e.x += (d2 > 1e-8 ? dx / d : (e.x < X ? -1 : 1)) * push; e.z += (d2 > 1e-8 ? dz / d : 0) * push; e.hitEdge = ed; }
    }
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 2; j++) {
      const ed = getEdge('H', i, j); if (!blocksMove(ed)) continue;
      const Z = j - OFF, X0 = i - OFF, cx = clamp(e.x, X0, X0 + 1), dx = e.x - cx, dz = e.z - Z, d2 = dx * dx + dz * dz, rr2 = r + 0.09;
      if (d2 < rr2 * rr2) { const d = Math.sqrt(d2) || 0.0001; const push = rr2 - d; e.x += (d2 > 1e-8 ? dx / d : 0) * push; e.z += (d2 > 1e-8 ? dz / d : (e.z < Z ? -1 : 1)) * push; e.hitEdge = ed; }
    }
  }
  const k0x = Math.floor(e.x / 4), k0z = Math.floor(e.z / 4);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const list = world.shash[(k0x + a + 64) * 1000 + (k0z + b + 64)]; if (!list) continue;
    for (const s of list) {
      if (s.r !== undefined) {
        const dx = e.x - s.cx, dz = e.z - s.cz, d = Math.hypot(dx, dz), m = r + s.r;
        if (d < m && d > 1e-5) { e.x = s.cx + dx / d * m; e.z = s.cz + dz / d * m; }
      } else {
        const cx = clamp(e.x, s.x0, s.x1), cz = clamp(e.z, s.z0, s.z1), dx = e.x - cx, dz = e.z - cz, d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-8) { const d = Math.sqrt(d2); e.x = cx + dx / d * r; e.z = cz + dz / d * r; }
          else { // inside: push out the nearest side
            const l = e.x - s.x0, rt = s.x1 - e.x, t = e.z - s.z0, bt = s.z1 - e.z, m = Math.min(l, rt, t, bt);
            if (m === l) e.x = s.x0 - r; else if (m === rt) e.x = s.x1 + r; else if (m === t) e.z = s.z0 - r; else e.z = s.z1 + r;
          }
          e.hitBox = s;
        }
      }
    }
  }
  e.x = clamp(e.x, -MAPH, MAPH); e.z = clamp(e.z, -MAPH, MAPH);
}
function moveEntity(e, dx, dz) {
  const ox = e.x, oz = e.z;
  e.hitEdge = null; e.hitBox = null;
  e.x += dx; if (isDeep(e.x, e.z)) e.x = ox;
  e.z += dz; if (isDeep(e.x, e.z)) e.z = oz;
  collide(e);
  if (isDeep(e.x, e.z)) { e.x = ox; e.z = oz; }
}

// line of sight over the grid (Amanatides-Woo); sight=true uses blocksSight, false uses blocksMove
function losClear(x0, z0, x1, z1, sight = true) {
  let i = cellOf(x0), j = cellOf(z0); const ti = cellOf(x1), tj = cellOf(z1);
  const dx = x1 - x0, dz = z1 - z0;
  const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
  const tdx = dx !== 0 ? Math.abs(1 / dx) : 1e9, tdz = dz !== 0 ? Math.abs(1 / dz) : 1e9;
  let tmx = dx !== 0 ? (dx > 0 ? (Math.floor(x0) + 1 - x0) : (x0 - Math.floor(x0))) * tdx : 1e9;
  let tmz = dz !== 0 ? (dz > 0 ? (Math.floor(z0) + 1 - z0) : (z0 - Math.floor(z0))) * tdz : 1e9;
  let guard = 0;
  while ((i !== ti || j !== tj) && guard++ < 300) {
    let ni = i, nj = j;
    if (tmx < tmz) { ni += si; tmx += tdx; } else { nj += sj; tmz += tdz; }
    if (tmx > 1 && tmz > 1 && (ni !== ti || nj !== tj) && guard > 1) { /* still inside segment */ }
    if (inGrid(i, j) || inGrid(ni, nj)) {
      const e = edgeBetween(i, j, ni, nj);
      if (sight ? blocksSight(e) : blocksMove(e)) return false;
    }
    i = ni; j = nj;
  }
  return true;
}

// ---------------- A* path on the grid ----------------
const AS = { g: new Float32Array(N * N), came: new Int32Array(N * N), stamp: new Uint32Array(N * N), closed: new Uint32Array(N * N), gen: 1 };
function edgeCost(e, mode) {
  if (!blocksMove(e)) return 0;
  if (mode === 'zombie') return e.k === 'wall' ? Infinity : 5 + e.hp / 18;
  if (mode === 'npc') return (e.k === 'door' || e.k === 'bdoor') && !e.boards ? 0.6 : Infinity;
  return Infinity;
}
function cellFree(i, j) { return inGrid(i, j) && world.solid[i * N + j] === 0 && !world.deep[i * N + j]; }
function findPath(sx, sz, tx, tz, mode, maxExp = 2600) {
  const si = cellOf(sx), sj = cellOf(sz); let ti = cellOf(tx), tj = cellOf(tz);
  if (!inGrid(si, sj) || !inGrid(ti, tj)) return null;
  const gen = ++AS.gen, g = AS.g, came = AS.came, stamp = AS.stamp, closed = AS.closed;
  const start = si * N + sj, goal = ti * N + tj;
  const h = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return (dx + dz) + (1.414 - 2) * Math.min(dx, dz); };
  const open = new Heap();
  stamp[start] = gen; g[start] = 0; came[start] = -1; open.push({ f: h(si, sj), n: start });
  let best = start, bestH = h(si, sj), exp = 0;
  while (open.size && exp < maxExp) {
    const cur = open.pop(); const c = cur.n;
    if (closed[c] === gen) continue; closed[c] = gen; exp++;
    if (c === goal) { best = c; break; }
    const ci = (c / N) | 0, cj = c % N;
    const hh = h(ci, cj); if (hh < bestH) { bestH = hh; best = c; }
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj; if (!inGrid(ni, nj)) continue;
      const n = ni * N + nj; if (closed[n] === gen) continue;
      if (!cellFree(ni, nj) && n !== goal) continue;
      let cost;
      if (di && dj) {
        const a = edgeBetween(ci, cj, ni, cj), b = edgeBetween(ni, cj, ni, nj), c2 = edgeBetween(ci, cj, ci, nj), d2 = edgeBetween(ci, nj, ni, nj);
        if (blocksMove(a) || blocksMove(b) || blocksMove(c2) || blocksMove(d2) || !cellFree(ni, cj) || !cellFree(ci, nj)) continue;
        cost = 1.414;
      } else {
        const ec = edgeCost(edgeBetween(ci, cj, ni, nj), mode); if (ec === Infinity) continue; cost = 1 + ec;
      }
      const ng = g[c] + cost;
      if (stamp[n] !== gen || ng < g[n]) { stamp[n] = gen; g[n] = ng; came[n] = c; open.push({ f: ng + h(ni, nj), n }); }
    }
  }
  const path = []; let c = best, guard = 0;
  while (c !== -1 && c !== start && guard++ < 4000) { path.push([((c / N) | 0) - OFF + 0.5, (c % N) - OFF + 0.5]); c = came[c]; }
  path.reverse();
  return path;
}

// ---------------- interactables and containers ----------------
function addInteract(o) { const k = hashKey(o.x, o.z); (world.ihash[k] || (world.ihash[k] = [])).push(o); world.interacts.push(o); return o; }
function removeInteract(o) { const a = world.ihash[hashKey(o.x, o.z)]; if (a) { const i = a.indexOf(o); if (i >= 0) a.splice(i, 1); } const i = world.interacts.indexOf(o); if (i >= 0) world.interacts.splice(i, 1); }
function nearbyInteracts(x, z, r) {
  const out = []; const kx = Math.floor(x / 4), kz = Math.floor(z / 4);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = world.ihash[(kx + a + 64) * 1000 + (kz + b + 64)]; if (l) for (const o of l) if (dist(x, z, o.x, o.z) < r) out.push(o); }
  return out;
}
function rollLoot(type) {
  const t = LOOT[type]; if (!t) return [];
  const mul = world.opts.loot;
  const n = Math.round(ri(t.rolls[0], t.rolls[1]) * mul);
  const out = [];
  for (let k = 0; k < n; k++) {
    const e = wpick(t.items); const id = e[0];
    const cnt = e[2] ? ri(e[2], e[3]) : 1;
    addItem(out, id, cnt);
  }
  return out;
}
function makeItem(id, n = 1) {
  const it = ITEMS[id]; const o = { id, n };
  if (it.dur) o.dur = it.dur;
  if (it.mag) o.ammo = Math.floor(it.mag * rr(0, 1));
  if (it.rot) o.age = 0;
  return o;
}
function addItem(list, id, n = 1) {
  const it = ITEMS[id];
  if (it.stack) { const e = list.find(x => x.id === id); if (e) { e.n += n; return; } list.push(makeItem(id, n)); return; }
  for (let i = 0; i < n; i++) list.push(makeItem(id, 1));
}
function addContainer(type, x, z, house, tag) {
  const c = { kind: 'container', type, x, z, items: rollLoot(type), house, name: CONTAINER_NAMES[type] || type, id: world.containers.length, tag };
  world.containers.push(c); addInteract(c); return c;
}

// ---------------- generation ----------------
function disposeWorld() {
  if (!world || !world.root) return;
  GFX.scene.remove(world.root);
  world.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.userData && o.material.userData.own) o.material.dispose(); });
}

function generateWorld(opts) {
  disposeWorld();
  seed = opts.seed >>> 0 || 1;
  world = {
    opts, noise: makeNoise(opts.seed), eV: new Array((N + 1) * N).fill(null), eH: new Array(N * (N + 1)).fill(null),
    solid: new Uint8Array(N * N), deep: new Uint8Array(N * N), cellHouse: new Int16Array(N * N), shash: {}, ihash: {}, interacts: [],
    houses: [], containers: [], lamps: [], trees: [], builds: [], ground: [], fires: [], traps: [], tvs: [], cars: [], lots: [],
    root: new THREE.Group(), hg: new Float32Array(HG_N * HG_N),
  };
  GFX.scene.add(world.root);
  for (let z = 0; z < HG_N; z++) for (let x = 0; x < HG_N; x++) world.hg[z * HG_N + x] = terrainH(x - 110, z - 110);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (isDeep(i - OFF + 0.5, j - OFF + 0.5)) world.deep[i * N + j] = 1;
  buildTerrain();
  buildWater();
  buildRoads();
  buildTown();
  buildLab();
  buildForest();
  buildGrass();
  return world;
}

function buildTerrain() {
  const S = 220, SEG = CHEAP ? 110 : 165;
  const geo = new THREE.PlaneGeometry(S, S, SEG, SEG); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, terrainH(x, z)); }
  const g = geo.toNonIndexed(); geo.dispose();
  const pos = g.attributes.position; const cols = new Float32Array(pos.count * 3);
  const n = world.noise; const c = new THREE.Color(), c2 = new THREE.Color();
  for (let f = 0; f < pos.count; f += 3) {
    const x = (pos.getX(f) + pos.getX(f + 1) + pos.getX(f + 2)) / 3, z = (pos.getZ(f) + pos.getZ(f + 1) + pos.getZ(f + 2)) / 3;
    const y = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)) / 3;
    const ys = [pos.getY(f), pos.getY(f + 1), pos.getY(f + 2)]; const slope = Math.max(...ys) - Math.min(...ys);
    const v = n.n2(x * 0.12, z * 0.12), v2 = n.fbm(x * 0.03 + 9, z * 0.03, 3);
    const labD = Math.hypot(x, z + 62);
    if (y < WL - 0.2) c.set(0x5d5238).lerp(c2.set(0x3a3424), clamp((WL - y) / 2, 0, 1));
    else if (y < WL + 0.35) c.set(0xc9b98a).lerp(c2.set(0xb3a272), v);
    else if (slope > 1.3) c.set(0x7d7a72).lerp(c2.set(0x5f5c56), v);
    else {
      c.set(0x5f7a34).lerp(c2.set(0x7a8f3c), v2);           // olive grass
      if (v > 0.68) c.lerp(c2.set(0xa89a52), 0.5);          // dry patch
      if (v < 0.22) c.lerp(c2.set(0x4a6a2c), 0.6);          // lush
      if (y > 7) c.lerp(c2.set(0x6d6d52), clamp((y - 7) / 8, 0, 0.6));
      if (labD < 34) c.lerp(c2.set(0x6b5e3a), smooth(34, 12, labD) * 0.8); // dead ground near the lab
      if (rectDist(x, z, -62, -48, 64, 46) < 0.5) c.lerp(c2.set(0x6d8a3c), 0.35); // mowed town grass
    }
    if (nearRoad(x, z, 1.2) && !nearRoad(x, z, -0.2)) c.lerp(c2.set(0x7a6a4c), 0.55); // road shoulder dirt
    const jit = (n.n2(x * 0.9, z * 0.9) - 0.5) * 0.06;
    for (let k = 0; k < 3; k++) { cols[(f + k) * 3] = c.r + jit; cols[(f + k) * 3 + 1] = c.g + jit; cols[(f + k) * 3 + 2] = c.b + jit; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, MAT.terrain); m.receiveShadow = true; m.name = 'terrain';
  world.root.add(m);
}

function buildWater() {
  const geo = new THREE.PlaneGeometry(240, 240, 1, 1); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, MAT.water); m.position.y = WL; m.renderOrder = 1;
  world.root.add(m); GFX.waterMesh = m;
  // the bridge
  const b = new GeoBuilder();
  const L = BRIDGE.z1 - BRIDGE.z0, cz = (BRIDGE.z0 + BRIDGE.z1) / 2, cx = (BRIDGE.x0 + BRIDGE.x1) / 2;
  b.box(BRIDGE.x1 - BRIDGE.x0, 0.35, L, cx, BRIDGE.y - 0.18, cz, 0x6e6a64);
  for (const s of [-1, 1]) {
    b.box(0.2, 0.9, L, cx + s * 3.5, BRIDGE.y + 0.45, cz, 0x8a857c);
    for (let z = BRIDGE.z0 + 2; z < BRIDGE.z1; z += 4) b.box(0.5, 2.6, 0.5, cx + s * 3.3, BRIDGE.y - 1.3, z, 0x5a5650);
  }
  const mesh = new THREE.Mesh(b.build(), MAT.props); mesh.castShadow = true; mesh.receiveShadow = true; world.root.add(mesh);
  for (const s of [-1, 1]) { addBox(cx + s * 3.5 - 0.12, BRIDGE.z0, cx + s * 3.5 + 0.12, BRIDGE.z1, 'rail'); }
  // reeds and lily pads by the water
  const reeds = new GeoBuilder(); const rg = new THREE.ConeGeometry(0.05, 1.2, 3); const lily = new THREE.CylinderGeometry(0.35, 0.35, 0.03, 6);
  for (let k = 0; k < 900; k++) {
    const x = rr(-105, 105), z = rr(-105, 105); const y = groundY(x, z);
    if (y > WL - 0.25 && y < WL + 0.3 && !onBridge(x, z)) for (let q = 0; q < 4; q++) reeds.shape(rg, x + rr(-0.4, 0.4), y + 0.5, z + rr(-0.4, 0.4), chance(0.5) ? 0x6f8a3a : 0x8a8a44, 0, 1, rr(0.7, 1.4), 1, rr(-0.2, 0.2), rr(-0.2, 0.2));
    else if (y < WL - 0.6 && y > WL - 1.6 && chance(0.15)) reeds.shape(lily, x, WL + 0.02, z, 0x3f6a2a, 0, rr(0.6, 1.3), 1, rr(0.6, 1.3));
  }
  if (!reeds.empty) world.root.add(new THREE.Mesh(reeds.build(), MAT.props));
}

function roadStrip(b, x0, z0, x1, z1, w, y0, color, step = 2) {
  // a flat strip following the ground, built as small boxes along its length
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / step)), ang = Math.atan2(x1 - x0, z1 - z0);
  for (let k = 0; k < n; k++) {
    const t0 = k / n, t1 = (k + 1) / n, xa = lerp(x0, x1, t0), za = lerp(z0, z1, t0), xb = lerp(x0, x1, t1), zb = lerp(z0, z1, t1);
    const xm = (xa + xb) / 2, zm = (za + zb) / 2; const ya = groundY(xa, za), yb = groundY(xb, zb);
    const pitch = Math.atan2(yb - ya, L / n);
    b.box(w, 0.06, L / n + 0.05, xm, (ya + yb) / 2 + y0, zm, color, ang, -pitch);
  }
}
function buildRoads() {
  const road = new GeoBuilder(), lines = new GeoBuilder(), walk = new GeoBuilder();
  for (const r of ROADS_H) {
    roadStrip(road, r.x0, r.z, r.x1, r.z, ROAD_HW * 2, 0.03, 0xffffff, 3);
    for (let x = r.x0 + 2; x < r.x1 - 2; x += 4) lines.box(1.8, 0.02, 0.14, x, groundY(x, r.z) + 0.07, r.z, 0xffffff);
    if (r.x0 > -70) for (const s of [-1, 1]) roadStrip(walk, r.x0, r.z + s * (ROAD_HW + 0.6), r.x1, r.z + s * (ROAD_HW + 0.6), 1.2, 0.08, 0xffffff, 4);
  }
  for (const r of ROADS_V) {
    roadStrip(road, r.x, r.z0, r.x, r.z1, ROAD_HW * 2, 0.035, 0xffffff, 3);
    for (let z = r.z0 + 2; z < r.z1 - 2; z += 4) { if (ROADS_H.some(h => Math.abs(z - h.z) < 4)) continue; lines.box(0.14, 0.02, 1.8, r.x, groundY(r.x, z) + 0.08, z, 0xffffff); }
    if (r.z1 < 60) for (const s of [-1, 1]) roadStrip(walk, r.x + s * (ROAD_HW + 0.6), r.z0, r.x + s * (ROAD_HW + 0.6), r.z1, 1.2, 0.09, 0xffffff, 4);
  }
  const m1 = new THREE.Mesh(road.build(), MAT.road); m1.receiveShadow = true;
  const m2 = new THREE.Mesh(lines.build(), MAT.line);
  const m3 = new THREE.Mesh(walk.build(), MAT.walk); m3.receiveShadow = true;
  world.root.add(m1, m2, m3);
}

// ---- lamps ----
function addLamp(x, z, lab = false) {
  const y = groundY(x, z);
  const l = { x, z, y: y + 4.2, lab, flicker: chance(0.12), on: true, phase: rng() * 10 };
  world.lamps.push(l);
  addCircle(x, z, 0.15, 'lamp');
  return l;
}

// ---------------- town ----------------
const HOUSE_COLS = [0xd9c9a8, 0xa8c0c9, 0xc9a8a8, 0xb5c9a0, 0xe0d6c0, 0x9fb2c4, 0xd4b48c, 0xc4b7d4];
const ROOF_COLS = [0x8a3c2c, 0x4a4f57, 0x2f4a3a, 0x3a4a6a, 0x6a3a2a, 0x5a5a5a];
function buildTown() {
  const props = new GeoBuilder();
  world.propsB = props;
  // lots: [x0,x1] blocks between vertical roads, rows facing roads
  const xs = [[-60, -44], [-36, -12], [-4, 22], [30, 62]];
  const rows = [
    { z0: -46, z1: -34, front: 'S' }, // faces road z=-30 (south of it is the road)
    { z0: -26, z1: -13, front: 'N' }, { z0: -13, z1: 0, front: 'S' },
    { z0: 8, z1: 19, front: 'N' }, { z0: 19, z1: 30, front: 'S' },
    { z0: 38, z1: 46, front: 'N' },
  ];
  const lots = [];
  for (const r of rows) for (const [a, b] of xs) {
    const w = b - a, n = w >= 30 ? 2 : w >= 22 ? 2 : 1;
    for (let k = 0; k < n; k++) lots.push({ x0: Math.round(a + w * k / n), x1: Math.round(a + w * (k + 1) / n), z0: r.z0, z1: r.z1, front: r.front });
  }
  // special lots by position
  const find = (x, z) => lots.find(l => x >= l.x0 && x < l.x1 && z >= l.z0 && z < l.z1);
  const assign = (x, z, type) => { const l = find(x, z); if (l && !l.type) l.type = type; return l; };
  const playerLot = assign(0, 12, 'player');
  assign(40, 12, 'stesen');
  assign(-30, -8, 'kedai');
  assign(12, -20, 'farmasi');
  assign(-50, 12, 'perkakasan');
  assign(40, -20, 'polis');
  assign(-20, 25, 'taman');
  assign(52, 42, 'kosong');
  for (const l of lots) if (!l.type) l.type = chance(0.12) ? 'kosong' : 'rumah';
  world.lots = lots;
  for (const l of lots) buildLot(l, props);
  world.playerLot = playerLot;
  // lamps along roads
  for (const r of ROADS_H) { let s = 1; for (let x = Math.max(r.x0, -70) + 6; x < Math.min(r.x1, 72); x += 13) { addLamp(x, r.z + s * (ROAD_HW + 0.9)); s = -s; } }
  for (const r of ROADS_V) { let s = 1; for (let z = r.z0 + 7; z < Math.min(r.z1, 56); z += 13) { if (ROADS_H.some(h => Math.abs(z - h.z) < 5)) continue; addLamp(r.x + s * (ROAD_HW + 0.9), z); s = -s; } }
  // cars parked by the road
  for (const r of ROADS_H) for (let x = Math.max(r.x0, -60) + 5; x < Math.min(r.x1, 62); x += rr(9, 22)) if (chance(0.55)) addCar(props, x, r.z + (chance(0.5) ? 1.6 : -1.6), Math.PI / 2 + (chance(0.5) ? 0 : Math.PI) + rr(-0.08, 0.08));
  for (const r of ROADS_V) for (let z = r.z0 + 6; z < Math.min(r.z1, 50); z += rr(10, 24)) if (chance(0.5) && !ROADS_H.some(h => Math.abs(z - h.z) < 6)) addCar(props, r.x + (chance(0.5) ? 1.6 : -1.6), z, (chance(0.5) ? 0 : Math.PI) + rr(-0.08, 0.08));
  // a crashed army truck blocking the bridge, the "road closed" story
  addCar(props, 26, 52, 0.4, 0x4d5a32, true);
  // power poles and wires along the main road
  const wires = [];
  for (let x = -60; x <= 62; x += 18) { const z = 4 - (ROAD_HW + 2.2); const y = groundY(x, z); props.box(0.25, 7, 0.25, x, y + 3.5, z, 0x5a4632); props.box(1.8, 0.15, 0.15, x, y + 6.6, z, 0x5a4632); addCircle(x, z, 0.2, 'pole'); wires.push([x, y + 6.7, z]); }
  const wg = []; for (let k = 0; k < wires.length - 1; k++) for (const o of [-0.7, 0.7]) { const a = wires[k], b = wires[k + 1]; for (let s = 0; s < 8; s++) { const t0 = s / 8, t1 = (s + 1) / 8; const sag = t => -Math.sin(t * Math.PI) * 0.6; wg.push(lerp(a[0], b[0], t0) + 0, a[1] + sag(t0), a[2] + o, lerp(a[0], b[0], t1), a[1] + sag(t1), a[2] + o); } }
  const wgeo = new THREE.BufferGeometry(); wgeo.setAttribute('position', new THREE.Float32BufferAttribute(wg, 3));
  world.root.add(new THREE.LineSegments(wgeo, new THREE.LineBasicMaterial({ color: 0x1a1a1a })));
  // road signs
  roadSign(props, -8, -50, 'lab'); roadSign(props, 26, 48, 'stop');
  const pm = new THREE.Mesh(props.build(), MAT.props); pm.castShadow = true; pm.receiveShadow = true; world.root.add(pm);
  buildLampMeshes();
}

function roadSign(b, x, z, kind) {
  const y = groundY(x + 4, z); b.box(0.1, 2.2, 0.1, x + 4, y + 1.1, z, 0x8a8a8a);
  if (kind === 'lab') { b.box(1.4, 0.6, 0.05, x + 4, y + 2.1, z, 0xe8c83a); b.box(1.2, 0.08, 0.06, x + 4, y + 2.1, z, 0x1a1a1a); }
  else { b.box(1.0, 1.0, 0.05, x + 4, y + 2.1, z, 0xc23a26, Math.PI / 4 * 0); b.box(0.8, 0.15, 0.06, x + 4, y + 2.1, z, 0xffffff); }
  addCircle(x + 4, z, 0.1, 'sign');
}

function addCar(b, x, z, rot, color, wreck = false) {
  const col = color || pick([0xb33a2e, 0x2e5ab3, 0xd9d9d9, 0x2b2b2b, 0x4a7a3a, 0xc9a227, 0x7a7a82]);
  const y = groundY(x, z);
  const c = Math.cos(rot), s = Math.sin(rot);
  const L = wreck ? 6 : 4.2, Wd = wreck ? 2.4 : 1.9;
  const P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  // body parts in car-local coordinates (length along local z)
  const part = (w, h, d, lx, ly, lz, col2) => { const [px, pz] = P(lx, lz); b.box(w, h, d, px, y + ly, pz, col2, rot); };
  part(Wd, 0.7, L, 0, 0.65, 0, col);
  if (wreck) { part(Wd, 1.6, 1.8, 0, 1.4, L / 2 - 1.0, col); part(Wd - 0.1, 1.4, L - 2.0, 0, 1.6, -0.9, 0x5a6a42); }
  else { part(Wd - 0.15, 0.6, L * 0.5, 0, 1.25, -0.2, col); part(Wd - 0.1, 0.45, L * 0.48, 0, 1.25, -0.2, 0x26323c); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(0.3, 0.6, 0.6, sx * (Wd / 2), 0.32, sz * (L / 2 - 0.8), 0x1a1a1a);
  part(Wd - 0.3, 0.12, 0.1, 0, 0.75, L / 2 + 0.01, 0xf2e6b0);
  // collision as an axis box around the rotated car
  const ex = Math.abs(c) * Wd / 2 + Math.abs(s) * L / 2, ez = Math.abs(s) * Wd / 2 + Math.abs(c) * L / 2;
  addBox(x - ex, z - ez, x + ex, z + ez, 'car');
  const car = { kind: 'container', type: 'bonet', x, z, items: rollLoot('bonet'), name: wreck ? 'Trak Tentera' : 'Bonet Kereta', id: world.containers.length, alarm: !wreck && chance(0.3), car: true };
  if (wreck) { car.items = []; addItem(car.items, 'senapang'); addItem(car.items, 'kartrij', 4); addItem(car.items, 'beg_tentera'); addItem(car.items, 'air_botol', 2); }
  world.containers.push(car); addInteract(car);
  world.cars.push(car);
}

// ---- lots ----
function buildLot(l, props) {
  const t = l.type;
  if (t === 'kosong') { for (let k = 0; k < 3; k++) world.treeSpots = (world.treeSpots || []).concat([[rr(l.x0 + 1, l.x1 - 1), rr(l.z0 + 1, l.z1 - 1), 'yard']]); return; }
  if (t === 'taman') { buildPark(l, props); return; }
  if (t === 'stesen') { buildStation(l, props); return; }
  const shop = t === 'kedai' || t === 'farmasi' || t === 'perkakasan' || t === 'polis';
  const lw = l.x1 - l.x0, ld = l.z1 - l.z0;
  let w, d;
  if (shop) { w = Math.min(lw - 2, 13); d = Math.min(ld - 3, 9); }
  else if (t === 'player') { w = Math.min(lw - 3, 9); d = 6; }
  else { w = ri(7, Math.min(lw - 3, 10)); d = ri(6, Math.min(ld - 4, 8)); }
  const setback = shop || t === 'player' ? 1 : 2;
  const hx0 = Math.round(l.x0 + (lw - w) / 2);
  const hz0 = l.front === 'N' ? l.z0 + setback : l.z1 - setback - d;
  const spec = { x0: hx0 + OFF, z0: hz0 + OFF, x1: hx0 + w + OFF, z1: hz0 + d + OFF, front: l.front, type: shop ? t : 'rumah', player: t === 'player' };
  const h = buildBuilding(spec);
  l.house = h;
  // yard: fence on sides/back for some homes, trees, trash bin, mailbox
  if (!shop) {
    if (chance(0.45) || t === 'player') yardFence(l, h);
    const backZ = l.front === 'N' ? l.z1 - 1.5 : l.z0 + 1.5;
    world.treeSpots = (world.treeSpots || []);
    if (chance(0.7) && t !== 'player') world.treeSpots.push([rr(l.x0 + 1.5, l.x1 - 1.5), backZ, 'yard']);
    const fz = l.front === 'N' ? l.z0 + 0.6 : l.z1 - 0.6;
    const tx = l.x0 + 1.2, ty = groundY(tx, fz);
    props.box(0.6, 0.9, 0.6, tx, ty + 0.45, fz, 0x3a5a3a); props.box(0.66, 0.08, 0.66, tx, ty + 0.92, fz, 0x2a4a2a);
    addBox(tx - 0.3, fz - 0.3, tx + 0.3, fz + 0.3, 'bin');
    const bin = addContainer('tong_sampah', tx, fz, h); bin.name = 'Tong Sampah';
    props.box(0.08, 1.1, 0.08, l.x1 - 1.4, ty + 0.55, fz, 0x5a4632); props.box(0.35, 0.3, 0.5, l.x1 - 1.4, ty + 1.2, fz, pick([0x2e5ab3, 0xb33a2e, 0x3a3a3a]));
  }
  if (t === 'player') { // the shed in the back yard
    const sz0 = l.front === 'N' ? l.z1 - 3 : l.z0;
    const sx0 = l.x1 - 5;
    const shed = buildBuilding({ x0: sx0 + OFF, z0: sz0 + OFF, x1: sx0 + 3 + OFF, z1: sz0 + 3 + OFF, front: l.front === 'N' ? 'N' : 'S', type: 'bangsal' });
    world.shed = shed;
  }
}

function yardFence(l, h) {
  const fence = new GeoBuilder();
  const i0 = l.x0 + OFF, i1 = l.x1 + OFF, j0 = l.z0 + OFF, j1 = l.z1 + OFF;
  const backJ = l.front === 'N' ? j1 : j0;
  const put = (d, i, j) => { if (getEdge(d, i, j)) return; const e = setEdge(d, i, j, { k: 'fence', hp: 60, maxHp: 60, deco: true }); if (!e) return; const c = edgeCenter(e); const y = groundY(c.x, c.z); if (d === 'V') { fence.box(0.08, 1.0, 1.0, c.x, y + 0.5, c.z, 0xe8e2d4); } else fence.box(1.0, 1.0, 0.08, c.x, y + 0.5, c.z, 0xe8e2d4); e.y = y; };
  for (let i = i0 + 1; i < i1 - 1; i++) put('H', i, backJ);
  const frontJ = l.front === 'N' ? j0 : j1;
  for (let j = Math.min(backJ, frontJ) + 2; j < Math.max(backJ, frontJ) - 2; j++) { put('V', i0 + 1, j); put('V', i1 - 1, j); }
  const m = new THREE.Mesh(fence.build(), MAT.props); m.castShadow = true; world.root.add(m);
  world.fenceMeshes = world.fenceMeshes || []; world.fenceMeshes.push(m);
}

function buildPark(l, props) {
  for (let k = 0; k < 6; k++) (world.treeSpots = world.treeSpots || []).push([rr(l.x0 + 1, l.x1 - 1), rr(l.z0 + 1, l.z1 - 1), 'park']);
  const cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2, y = groundY(cx, cz);
  for (const o of [-3, 3]) { props.box(1.8, 0.1, 0.5, cx + o, y + 0.5, cz + 2, 0x8a5a32); props.box(1.8, 0.5, 0.08, cx + o, y + 0.8, cz + 2.25, 0x8a5a32); props.box(0.1, 0.5, 0.4, cx + o - 0.8, y + 0.25, cz + 2, 0x3a3a3a); props.box(0.1, 0.5, 0.4, cx + o + 0.8, y + 0.25, cz + 2, 0x3a3a3a); addBox(cx + o - 0.9, cz + 1.75, cx + o + 0.9, cz + 2.3, 'bench'); }
  // swing frame
  props.box(0.12, 2.4, 0.12, cx - 1.6, y + 1.2, cz - 2, 0xb33a2e); props.box(0.12, 2.4, 0.12, cx + 1.6, y + 1.2, cz - 2, 0xb33a2e); props.box(3.4, 0.12, 0.12, cx, y + 2.4, cz - 2, 0xb33a2e);
  props.box(0.02, 1.6, 0.02, cx - 0.6, y + 1.6, cz - 2, 0x2b2b2b); props.box(0.5, 0.06, 0.25, cx - 0.6, y + 0.8, cz - 2, 0x2e5ab3);
  addCircle(cx - 1.6, cz - 2, 0.12, 'swing'); addCircle(cx + 1.6, cz - 2, 0.12, 'swing');
  addLamp(cx, cz + 4);
}

function buildStation(l, props) {
  const cx = (l.x0 + l.x1) / 2, fz = l.front === 'N' ? l.z0 + 4 : l.z1 - 4, y = groundY(cx, fz);
  props.box(11, 0.4, 7, cx, y + 4.4, fz, 0xe8e8e8); props.box(11.2, 0.5, 7.2, cx, y + 4.0, fz, 0xc23a26);
  for (const sx of [-4.5, 4.5]) for (const sz of [-2.5, 2.5]) { props.box(0.35, 4, 0.35, cx + sx, y + 2, fz + sz, 0xd8d8d8); addCircle(cx + sx, fz + sz, 0.25, 'pillar'); }
  for (const sx of [-2, 2]) {
    props.box(0.8, 1.6, 0.5, cx + sx, y + 0.8, fz, 0xd9d9d9); props.box(0.7, 0.5, 0.52, cx + sx, y + 1.3, fz, 0xc23a26); props.box(0.9, 0.2, 0.7, cx + sx, y + 0.1, fz, 0x7a7a7a);
    addBox(cx + sx - 0.45, fz - 0.3, cx + sx + 0.45, fz + 0.3, 'pump');
    addInteract({ kind: 'pump', x: cx + sx, z: fz + 0.6, name: 'Pam Minyak' });
  }
  addLamp(cx - 6, fz); addLamp(cx + 6, fz);
  const kz0 = l.front === 'N' ? l.z1 - 5 : l.z0 + 1;
  buildBuilding({ x0: Math.round(cx) - 3 + OFF, z0: kz0 + OFF, x1: Math.round(cx) + 3 + OFF, z1: kz0 + 4 + OFF, front: l.front, type: 'kios' });
}

// ---------------- buildings ----------------
function wallBox(b, e, y0, y1, color, base) {
  const c = edgeCenter(e), h = y1 - y0;
  if (e.d === 'V') b.box(0.16, h, 1.02, c.x, base + y0 + h / 2, c.z, color); else b.box(1.02, h, 0.16, c.x, base + y0 + h / 2, c.z, color);
}

function buildBuilding(spec) {
  const { x0, z0, x1, z1, front, type } = spec;
  const id = world.houses.length;
  const house = { id, type, x0, z0, x1, z1, front, rooms: [], wallMeshes: [], dyn: new THREE.Group(), lit: type !== 'makmal' && type !== 'bangsal' && chance(0.85), litWin: [], cut: 0, player: !!spec.player, npcs: [] };
  world.houses.push(house);
  const wx0 = x0 - OFF, wz0 = z0 - OFF, wx1 = x1 - OFF, wz1 = z1 - OFF;
  const base = groundY((wx0 + wx1) / 2, (wz0 + wz1) / 2);
  house.base = base;
  for (let i = x0; i < x1; i++) for (let j = z0; j < z1; j++) if (inGrid(i, j)) world.cellHouse[i * N + j] = id + 1;
  const shop = ['kedai', 'farmasi', 'perkakasan', 'polis', 'kios'].includes(type);
  const lab = type === 'makmal';
  const extCol = lab ? 0xd6dcd8 : type === 'polis' ? 0x3d5a80 : shop ? pick([0xe0d6c0, 0xd9c9a8, 0xc9c9c9]) : type === 'bangsal' ? 0x8a6a48 : pick(HOUSE_COLS);
  const inCol = lab ? 0xe8ece9 : 0xefe8d8;
  const walls = new GeoBuilder(), inner = new GeoBuilder(), furn = new GeoBuilder();
  const openings = []; // {d,i,j,kind}
  const W = x1 - x0, D = z1 - z0;
  const frontJ = front === 'N' ? z0 : z1, backJ = front === 'N' ? z1 : z0;
  // ---- layout ----
  let partV = null, partH = [], gaps = [], rooms = [];
  const R = (rx0, rz0, rx1, rz1, kind) => { const r = { x0: rx0, z0: rz0, x1: rx1, z1: rz1, kind }; rooms.push(r); return r; };
  if (type === 'rumah') {
    const px = x0 + Math.max(4, Math.floor(W * 0.55)); const pz = z0 + Math.floor(D / 2);
    partV = px; partH = [[x0, px, pz], [px, x1, pz]];
    const fr = front === 'N' ? [z0, pz] : [pz, z1], bk = front === 'N' ? [pz, z1] : [z0, pz];
    R(x0, fr[0], px, fr[1], 'tamu'); R(x0, bk[0], px, bk[1], 'dapur'); R(px, fr[0], x1, fr[1], 'tidur'); R(px, bk[0], x1, bk[1], x1 - px >= 4 && D >= 7 ? 'tidur2' : 'mandi');
    gaps.push(['H', x0 + 1, pz], ['V', px, front === 'N' ? pz - 1 : pz], ['H', px + 1, pz]);
    openings.push(['door', 'H', x0 + Math.floor((px - x0) / 2), frontJ], ['door', 'H', x0 + 2, backJ]);
    for (let i = x0 + 1; i < x1 - 1; i++) { if (i === x0 + Math.floor((px - x0) / 2) || i === px || i === px - 1) continue; if ((i - x0) % 2 === 1) openings.push(['window', 'H', i, frontJ]); }
    openings.push(['window', 'H', x1 - 2, backJ]);
    for (let j = z0 + 1; j < z1 - 1; j += 2) { openings.push(['window', 'V', x0, j]); openings.push(['window', 'V', x1, j]); }
  } else if (type === 'bangsal' || type === 'kios') {
    R(x0, z0, x1, z1, type);
    openings.push(['door', 'H', x0 + Math.floor(W / 2), frontJ]);
    if (type === 'kios') { for (let i = x0; i < x1; i++) if (i !== x0 + Math.floor(W / 2)) openings.push(['window', 'H', i, frontJ]); }
  } else if (lab) {
    const pz = front === 'N' ? z0 + 6 : z1 - 6; const px = x0 + Math.floor(W / 2);
    partH = [[x0, x1, pz]]; partV = null;
    R(x0, Math.min(pz, frontJ), x1, Math.max(pz, frontJ), 'lobi');
    R(x0, Math.min(pz, backJ), px, Math.max(pz, backJ), 'makmal'); R(px, Math.min(pz, backJ), x1, Math.max(pz, backJ), 'makmal2');
    house.labPart = [px, Math.min(pz, backJ), Math.max(pz, backJ)];
    gaps.push(['H', x0 + 3, pz], ['H', x1 - 4, pz]);
    openings.push(['door', 'H', x0 + Math.floor(W / 2), frontJ]);
    for (let i = x0 + 1; i < x1 - 1; i += 2) if (i !== x0 + Math.floor(W / 2)) openings.push(['window', 'H', i, frontJ]);
    for (let j = z0 + 1; j < z1 - 1; j += 2) { openings.push(['window', 'V', x0, j]); openings.push(['window', 'V', x1, j]); }
  } else { // shops and police
    const pz = front === 'N' ? z1 - 3 : z0 + 3;
    partH = [[x0, x1, pz]];
    R(x0, Math.min(pz, frontJ), x1, Math.max(pz, frontJ), 'jualan'); R(x0, Math.min(pz, backJ), x1, Math.max(pz, backJ), 'stor');
    gaps.push(['H', x1 - 2, pz]);
    const di = x0 + Math.floor(W / 2);
    openings.push(['door', 'H', di, frontJ], ['door', 'H', x0 + 1, backJ]);
    for (let i = x0; i < x1; i++) if (i !== di) openings.push(['window', 'H', i, frontJ]);
  }
  house.rooms = rooms;
  // ---- exterior walls ----
  const isOpen = (d, i, j) => openings.find(o => o[1] === d && o[2] === i && o[3] === j);
  const isGap = (d, i, j) => gaps.find(o => o[0] === d && o[1] === i && o[2] === j);
  const ext = [];
  for (let i = x0; i < x1; i++) { ext.push(['H', i, z0]); ext.push(['H', i, z1]); }
  for (let j = z0; j < z1; j++) { ext.push(['V', x0, j]); ext.push(['V', x1, j]); }
  const mkWall = (d, i, j, color, b, interior) => {
    const o = isOpen(d, i, j);
    if (o) { makeOpening(house, o[0], d, i, j, base, color, b, lab); return; }
    const e = setEdge(d, i, j, { k: 'wall', hp: 9999, maxHp: 9999, house: id }); if (!e) return;
    wallBox(b, e, 0, WALL_H, color, base);
    if (!interior && !lab && type !== 'bangsal') wallBox(b, e, 0, 0.22, 0x5a5048, base + 0.001); // skirting
  };
  for (const [d, i, j] of ext) mkWall(d, i, j, extCol, walls, false);
  if (partV !== null) for (let j = z0; j < z1; j++) { if (isGap('V', partV, j)) continue; mkWall('V', partV, j, inCol, inner, true); }
  for (const [a, b2, pz] of partH) for (let i = a; i < b2; i++) { if (isGap('H', i, pz)) continue; mkWall('H', i, pz, inCol, inner, true); }
  if (house.labPart) { const [px, za, zb] = house.labPart; for (let j = za; j < zb; j++) if (j !== za + 2) mkWall('V', px, j, inCol, inner, true); }
  // ---- floors ----
  const floorB = { wood: new GeoBuilder(), tile: new GeoBuilder(), lab: new GeoBuilder() };
  for (const r of rooms) {
    const kind = lab ? 'lab' : (r.kind === 'dapur' || r.kind === 'mandi' || r.kind === 'jualan' || r.kind === 'kios') ? 'tile' : 'wood';
    floorB[kind].box(r.x1 - r.x0, 0.06, r.z1 - r.z0, (r.x0 + r.x1) / 2 - OFF, base + 0.03, (r.z0 + r.z1) / 2 - OFF, 0xffffff);
  }
  for (const [k, fb] of Object.entries(floorB)) if (!fb.empty) { const m = new THREE.Mesh(fb.build(), k === 'wood' ? MAT.floorWood : k === 'tile' ? MAT.floorTile : MAT.floorLab); m.receiveShadow = true; world.root.add(m); }
  // ---- furniture ----
  const reserved = new Set();
  const reserve = (d, i, j) => { if (d === 'H') { reserved.add(i * N + j); reserved.add(i * N + j - 1); } else { reserved.add(i * N + j); reserved.add((i - 1) * N + j); } };
  for (const o of openings) if (o[0] === 'door') reserve(o[1], o[2], o[3]);
  for (const g of gaps) reserve(g[0], g[1], g[2]);
  for (const r of rooms) furnishRoom(house, r, furn, reserved, base, lab);
  // ---- meshes ----
  const wm = new THREE.Mesh(walls.build(), MAT.walls); wm.castShadow = true; wm.receiveShadow = true;
  const im = new THREE.Mesh(inner.build(), MAT.inner); im.castShadow = true; im.receiveShadow = true;
  house.dyn.add(wm, im);
  world.root.add(house.dyn);
  house.dyn.position.y = base; wm.position.y = -base; im.position.y = -base;
  for (const ch of house.openMeshes || []) { ch.position.y -= base; house.dyn.add(ch); }
  if (house.glassList && house.glassList.length) {
    const gi = new THREE.InstancedMesh(GLASS_GEO, lab ? MAT.glassLab : MAT.glassDark, house.glassList.length);
    gi.position.y = -base; house.glassIM = gi; house.dyn.add(gi);
    for (const o of house.glassList) { o.glassIM = gi; setGlassMatrix(o); }
  }
  if (!furn.empty) { const fm = new THREE.Mesh(furn.build(), MAT.furn); fm.castShadow = true; fm.receiveShadow = true; world.root.add(fm); }
  // roof
  house.roof = buildRoof(wx0, wz0, wx1, wz1, base + WALL_H, shop || lab ? 'flat' : 'gable', shop || lab ? 0x6a6a6a : pick(ROOF_COLS), type);
  world.root.add(house.roof);
  // shop sign / lab beacon
  if (shop && type !== 'kios') {
    const signCol = { kedai: 0x2e7ab3, farmasi: 0x3aa35a, perkakasan: 0xd98a2a, polis: 0x1f3a6a }[type];
    const sb = new GeoBuilder(); const fz = (front === 'N' ? wz0 - 0.15 : wz1 + 0.15);
    sb.box((wx1 - wx0) * 0.7, 0.8, 0.12, (wx0 + wx1) / 2, base + WALL_H + 0.1, fz, signCol);
    if (type === 'farmasi') { sb.box(0.6, 0.18, 0.14, (wx0 + wx1) / 2, base + WALL_H + 0.1, fz, 0xffffff); sb.box(0.18, 0.6, 0.14, (wx0 + wx1) / 2, base + WALL_H + 0.1, fz, 0xffffff); }
    else for (let k = -2; k <= 2; k++) sb.box(0.3, 0.35, 0.14, (wx0 + wx1) / 2 + k * 0.5, base + WALL_H + 0.1, fz, 0xf5f0e0);
    world.root.add(new THREE.Mesh(sb.build(), MAT.props));
  }
  if (type === 'polis') { house.lit = true; }
  return house;
}

function makeOpening(house, kind, d, i, j, base, color, b, lab) {
  const o = setEdge(d, i, j, kind === 'door'
    ? { k: 'door', hp: 160, maxHp: 160, open: false, boards: 0, house: house.id }
    : { k: 'window', hp: 12, maxHp: 12, glass: true, boards: 0, house: house.id });
  if (!o) return;
  const c = edgeCenter(o);
  house.openMeshes = house.openMeshes || [];
  const along = d === 'V' ? [0, 1] : [1, 0];
  if (kind === 'door') {
    wallBox(b, o, 2.15, WALL_H, color, base);
    const pivot = new THREE.Group();
    pivot.position.set(c.x - along[0] * 0.5, base, c.z - along[1] * 0.5);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(d === 'V' ? 0.07 : 0.96, 2.12, d === 'V' ? 0.96 : 0.07), MAT.door);
    panel.position.set(along[0] * 0.48, 1.06, along[1] * 0.48); panel.castShadow = true;
    pivot.add(panel); o.mesh = pivot; o.panel = panel;
    o.openSign = 1;
    house.openMeshes.push(pivot);
    if (house.type === 'makmal') { o.open = true; o.hp = 40; } // the lab door hangs open
  } else {
    wallBox(b, o, 0, 0.9, color, base); wallBox(b, o, 2.0, WALL_H, color, base);
    if (d === 'V') { b.box(0.2, 0.08, 1.0, c.x, base + 0.92, c.z, 0xf2f2f2); b.box(0.2, 0.08, 1.0, c.x, base + 1.98, c.z, 0xf2f2f2); }
    else { b.box(1.0, 0.08, 0.2, c.x, base + 0.92, c.z, 0xf2f2f2); b.box(1.0, 0.08, 0.2, c.x, base + 1.98, c.z, 0xf2f2f2); }
    o.houseRef = house; o.glassIdx = (house.glassList = house.glassList || []).length;
    house.glassList.push(o);
    house.litWin.push(o);
    if (lab && chance(0.4)) o.glass = false; // lab windows smashed from the inside
  }
}

const GLASS_GEO = new THREE.BoxGeometry(1, 1, 1);
const _gm = new THREE.Matrix4(), _gq = new THREE.Quaternion(), _gp = new THREE.Vector3(), _gs = new THREE.Vector3();
function setGlassMatrix(o) {
  const c = edgeCenter(o), base = o.houseRef.base;
  _gp.set(c.x, base + 1.45, c.z);
  if (o.glass) _gs.set(o.d === 'V' ? 0.04 : 0.96, 1.04, o.d === 'V' ? 0.96 : 0.04); else _gs.set(0, 0, 0);
  _gm.compose(_gp, _gq, _gs); o.glassIM.setMatrixAt(o.glassIdx, _gm); o.glassIM.instanceMatrix.needsUpdate = true;
}
function makeBoards(o) {
  const h = o.houseRef, c = edgeCenter(o), d = o.d, base = h ? h.base : groundY(c.x, c.z);
  o.boardMeshes = [];
  for (let k = 0; k < 4; k++) {
    const bm = new THREE.Mesh(new THREE.BoxGeometry(d === 'V' ? 0.06 : 1.15, 0.2, d === 'V' ? 1.15 : 0.06), MAT.board);
    bm.position.set(c.x + (d === 'V' ? (h && o.i === h.x0 ? -0.1 : 0.1) : 0), 1.05 + k * 0.27, c.z + (d === 'H' ? (h && o.j === h.z0 ? -0.1 : 0.1) : 0));
    if (d === 'V') bm.rotation.x = (k % 2 ? 0.12 : -0.1); else bm.rotation.z = (k % 2 ? 0.12 : -0.1);
    bm.castShadow = true; bm.visible = false;
    (h ? h.dyn : world.root).add(bm); if (!h) bm.position.y += base; o.boardMeshes.push(bm);
  }
}

function buildRoof(x0, z0, x1, z1, y, kind, color, type) {
  const g = new THREE.Group();
  const b = new GeoBuilder();
  const o = 0.4;
  if (kind === 'flat') {
    b.box(x1 - x0 + 0.3, 0.25, z1 - z0 + 0.3, (x0 + x1) / 2, y + 0.12, (z0 + z1) / 2, color);
    b.box(x1 - x0 + 0.3, 0.5, 0.2, (x0 + x1) / 2, y + 0.45, z0 - 0.05, 0x8a8a8a); b.box(x1 - x0 + 0.3, 0.5, 0.2, (x0 + x1) / 2, y + 0.45, z1 + 0.05, 0x8a8a8a);
    b.box(0.2, 0.5, z1 - z0 + 0.3, x0 - 0.05, y + 0.45, (z0 + z1) / 2, 0x8a8a8a); b.box(0.2, 0.5, z1 - z0 + 0.3, x1 + 0.05, y + 0.45, (z0 + z1) / 2, 0x8a8a8a);
    if (type !== 'kios') { b.box(1.2, 0.8, 1.0, x0 + 2, y + 0.6, z0 + 2, 0x9a9a9a); b.box(0.9, 0.5, 0.9, x1 - 2, y + 0.45, z1 - 2.5, 0x7a7a7a); }
    const m = new THREE.Mesh(b.build(), MAT.props); m.castShadow = true; m.receiveShadow = true; g.add(m);
    return g;
  }
  const alongX = (x1 - x0) >= (z1 - z0);
  const pos = [], col = [];
  const c = new THREE.Color(color), cd = c.clone().multiplyScalar(0.8);
  const push = (pts, cc) => { for (const p of pts) { pos.push(p[0], p[1], p[2]); col.push(cc.r, cc.g, cc.b); } };
  const rise = Math.min(1.8, ((alongX ? z1 - z0 : x1 - x0) / 2) * 0.55);
  if (alongX) {
    const zm = (z0 + z1) / 2, A = [x0 - o, y, z0 - o], B = [x1 + o, y, z0 - o], C = [x1 + o, y + rise, zm], D = [x0 - o, y + rise, zm], E = [x0 - o, y, z1 + o], F = [x1 + o, y, z1 + o];
    push([A, D, C, A, C, B], c); push([E, F, C, E, C, D], cd);
    push([[x0, y, z0], [x0, y, z1], [x0, y + rise - 0.05, zm]], c.clone().lerp(new THREE.Color(0xe0d6c0), 0.5)); push([[x1, y, z1], [x1, y, z0], [x1, y + rise - 0.05, zm]], c.clone().lerp(new THREE.Color(0xe0d6c0), 0.5));
  } else {
    const xm = (x0 + x1) / 2, A = [x0 - o, y, z0 - o], B = [x0 - o, y, z1 + o], C = [xm, y + rise, z1 + o], D = [xm, y + rise, z0 - o], E = [x1 + o, y, z0 - o], F = [x1 + o, y, z1 + o];
    push([A, B, C, A, C, D], c); push([E, D, C, E, C, F], cd);
    push([[x0, y, z0], [xm, y + rise - 0.05, z0], [x1, y, z0]], c.clone().lerp(new THREE.Color(0xe0d6c0), 0.5)); push([[x1, y, z1], [xm, y + rise - 0.05, z1], [x0, y, z1]], c.clone().lerp(new THREE.Color(0xe0d6c0), 0.5));
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const uv = []; for (let k = 0; k < pos.length; k += 3) uv.push(pos[k] * 0.5, pos[k + 2] * 0.5 + pos[k + 1] * 0.5); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, MAT.roof); m.castShadow = true; m.receiveShadow = true; m.material.side = THREE.DoubleSide; g.add(m);
  // chimney
  if (chance(0.5)) { const cb = new GeoBuilder(); cb.box(0.6, 1.6, 0.6, x1 - 1.5, y + rise * 0.6 + 0.4, alongX ? z0 + 1.6 : (z0 + z1) / 2 + 1, 0x8a5a4a); const cm = new THREE.Mesh(cb.build(), MAT.props); cm.castShadow = true; g.add(cm); }
  return g;
}

// furniture specs: [id, size along wall, container type | interact kind, builder]
const FURN = {
  tamu: [['sofa', 2], ['tv', 1, 'tv'], ['rak', 1, 'meja'], ['lampu', 1], ['pasu', 1]],
  dapur: [['peti_sejuk', 1, 'peti_sejuk'], ['kabinet', 1, 'kabinet_dapur'], ['sinki', 1, 'sinki'], ['dapur_masak', 1], ['kabinet', 1, 'kabinet_dapur'], ['meja_makan', 1]],
  tidur: [['katil', 2, 'katil'], ['almari', 1, 'almari'], ['meja_kecil', 1, 'meja']],
  tidur2: [['katil', 2, 'katil'], ['almari', 1, 'almari']],
  mandi: [['tandas', 1], ['kabinet_mandi', 1, 'kabinet_mandi'], ['sinki', 1, 'sinki'], ['tab', 2]],
  jualan: [], stor: [], bangsal: [['rak_garaj', 1, 'rak_garaj'], ['rak_garaj', 1, 'rak_garaj'], ['meja_kerja', 1]],
  kios: [['kaunter', 1, 'kios'], ['rak_kedai', 1, 'kios']],
  lobi: [['kaunter', 1, 'meja'], ['sofa', 2], ['pasu', 1]], makmal: [['tangki', 1], ['peti_makmal', 1, 'peti_makmal'], ['meja_makmal', 1, 'meja'], ['tangki', 1], ['peti_makmal', 1, 'peti_makmal']],
  makmal2: [['tangki', 1], ['meja_makmal', 1, 'peti_makmal'], ['sangkar', 1], ['sangkar', 1], ['peti_makmal', 1, 'peti_makmal']],
};

function furnishRoom(house, r, b, reserved, base, lab) {
  const type = house.type;
  let list = FURN[r.kind] || [];
  if (r.kind === 'jualan') { shopShelves(house, r, b, reserved, base); return; }
  if (r.kind === 'stor') { const ct = type === 'polis' ? 'loker_polis' : type === 'farmasi' ? 'rak_farmasi' : type === 'perkakasan' ? 'rak_perkakasan' : 'rak_kedai'; list = [[type === 'polis' ? 'loker' : 'rak_kedai', 1, ct], [type === 'polis' ? 'loker' : 'rak_kedai', 1, ct], [type === 'polis' ? 'loker' : 'rak_kedai', 1, ct]]; }
  // candidate cells along walls: [i, j, facing angle]
  const cand = [];
  for (let i = r.x0; i < r.x1; i++) for (let j = r.z0; j < r.z1; j++) {
    if (reserved.has(i * N + j)) continue;
    const walls = [];
    if (j === r.z0) walls.push(0); if (j === r.z1 - 1) walls.push(Math.PI);
    if (i === r.x0) walls.push(Math.PI / 2); if (i === r.x1 - 1) walls.push(-Math.PI / 2);
    if (walls.length) cand.push([i, j, walls[0]]);
  }
  for (let k = cand.length - 1; k > 0; k--) { const m = Math.floor(rng() * (k + 1)); [cand[k], cand[m]] = [cand[m], cand[k]]; }
  const used = new Set();
  for (const f of list) {
    for (const c of cand) {
      const [i, j, face] = c; if (used.has(i * N + j)) continue;
      let cells = [[i, j]];
      if (f[1] === 2) { // second cell along the wall
        const along = Math.abs(Math.sin(face)) > 0.5 ? [0, 1] : [1, 0];
        const i2 = i + along[0], j2 = j + along[1];
        if (i2 >= r.x1 || j2 >= r.z1 || used.has(i2 * N + j2) || reserved.has(i2 * N + j2)) continue;
        cells.push([i2, j2]);
      }
      for (const [a, bb] of cells) used.add(a * N + bb);
      placeFurniture(house, f, cells, face, b, base);
      break;
    }
  }
  // NPC home spots and player spawn
  r.center = [(r.x0 + r.x1) / 2 - OFF, (r.z0 + r.z1) / 2 - OFF];
}

function shopShelves(house, r, b, reserved, base) {
  const type = house.type;
  const ct = type === 'polis' ? 'meja' : type === 'farmasi' ? 'rak_farmasi' : type === 'perkakasan' ? 'rak_perkakasan' : 'rak_kedai';
  const midJ = Math.floor((r.z0 + r.z1) / 2);
  for (let i = r.x0 + 2; i < r.x1 - 2; i += 1) {
    if (i === r.x0 + Math.floor((r.x1 - r.x0) / 2) || reserved.has(i * N + midJ)) continue;
    if (type === 'polis') { if ((i - r.x0) % 3 === 0) placeFurniture(house, ['meja_pejabat', 1, 'meja'], [[i, midJ]], 0, b, base); continue; }
    if ((i - r.x0) % 4 === 3) continue;
    placeFurniture(house, ['rak_kedai', 1, ct], [[i, midJ]], 0, b, base, (i - r.x0) % 2 === 0);
  }
  placeFurniture(house, ['kaunter', 1, type === 'polis' ? 'loker_polis' : 'kios'], [[r.x0, r.z0 + Math.floor((r.z1 - r.z0) / 2)]], Math.PI / 2, b, base);
  r.center = [(r.x0 + r.x1) / 2 - OFF, (r.z0 + r.z1) / 2 - OFF];
}

function placeFurniture(house, f, cells, face, b, base, noContainer) {
  const [kind, , use] = f;
  let cx = 0, cz = 0; for (const [i, j] of cells) { cx += i - OFF + 0.5; cz += j - OFF + 0.5; } cx /= cells.length; cz /= cells.length;
  const y = base + 0.06;
  const ang = face; // rotation so the piece's back sits against the wall
  const two = cells.length === 2, alongX = two && cells[1][0] !== cells[0][0];
  const L = two ? 1.9 : 0.9;
  const bw = alongX ? L : 0.9, bd = alongX ? 0.9 : L;
  const P = (lx, lz) => [cx + lx * Math.cos(ang) + lz * Math.sin(ang), cz - lx * Math.sin(ang) + lz * Math.cos(ang)];
  const part = (w, h, d, lx, ly, lz, col) => { const [px, pz] = P(lx, lz); b.box(w, h, d, px, y + ly, pz, col, ang); };
  // local frame: x along the wall, z out from the wall (back at -0.4)
  const Lw = two ? 1.9 : 0.9;
  switch (kind) {
    case 'sofa': part(Lw, 0.45, 0.8, 0, 0.22, 0, 0x6a4a5a); part(Lw, 0.5, 0.2, 0, 0.6, -0.32, 0x5a3a4a); part(0.18, 0.3, 0.8, -Lw / 2 + 0.09, 0.55, 0, 0x5a3a4a); part(0.18, 0.3, 0.8, Lw / 2 - 0.09, 0.55, 0, 0x5a3a4a); break;
    case 'tv': part(0.9, 0.5, 0.45, 0, 0.25, -0.15, 0x4a3a2a); part(0.8, 0.5, 0.06, 0, 0.8, -0.2, 0x111111); part(0.7, 0.4, 0.02, 0, 0.8, -0.16, 0x1d2a33); break;
    case 'rak': part(0.85, 1.7, 0.35, 0, 0.85, -0.25, 0x7a5a3a); for (let k = 0; k < 4; k++) part(0.75, 0.25, 0.3, 0, 0.3 + k * 0.4, -0.22, pick([0xa83a2a, 0x2a5a8a, 0xc9a227, 0x3a7a4a])); break;
    case 'lampu': part(0.3, 0.05, 0.3, 0, 0.03, 0, 0x2b2b2b); part(0.05, 1.4, 0.05, 0, 0.7, 0, 0x2b2b2b); part(0.4, 0.3, 0.4, 0, 1.45, 0, 0xe8d8b0); break;
    case 'pasu': part(0.4, 0.4, 0.4, 0, 0.2, 0, 0x9a5a3a); part(0.5, 0.6, 0.5, 0, 0.7, 0, 0x3f7a34); break;
    case 'peti_sejuk': part(0.8, 1.8, 0.7, 0, 0.9, -0.1, 0xe8ecef); part(0.05, 0.5, 0.05, 0.3, 1.2, 0.26, 0x9aa3ab); break;
    case 'kabinet': case 'kaunter': part(0.9, 0.9, 0.65, 0, 0.45, -0.12, kind === 'kaunter' ? 0x8a6a48 : 0xc9b48a); part(0.95, 0.05, 0.7, 0, 0.92, -0.12, 0x5a5a5a); break;
    case 'sinki': part(0.9, 0.9, 0.65, 0, 0.45, -0.12, 0xd8d8d8); part(0.5, 0.06, 0.4, 0, 0.92, -0.1, 0x9aa3ab); part(0.05, 0.3, 0.05, 0, 1.05, -0.35, 0xb0b8c0); break;
    case 'dapur_masak': part(0.9, 0.9, 0.65, 0, 0.45, -0.12, 0x3a3a3a); for (const a of [-0.2, 0.2]) part(0.25, 0.03, 0.25, a, 0.92, -0.05, 0x111111); break;
    case 'meja_makan': case 'meja_kerja': case 'meja_pejabat': case 'meja_makmal': part(0.9, 0.06, 0.7, 0, 0.75, 0, kind === 'meja_makmal' ? 0xd8dcdc : 0x8a5a32); for (const a of [-0.38, 0.38]) for (const c of [-0.28, 0.28]) part(0.06, 0.75, 0.06, a, 0.37, c, 0x5a3a22); if (kind === 'meja_pejabat' || kind === 'meja_makmal') part(0.4, 0.3, 0.05, 0, 0.95, -0.2, 0x222222); break;
    case 'katil': part(Lw, 0.4, 0.9, 0, 0.2, 0, 0x6a4a32); part(Lw - 0.1, 0.18, 0.85, 0, 0.48, 0, 0xe8e2d4); part(Lw * 0.55, 0.06, 0.88, Lw * 0.2, 0.6, 0, pick([0x3a5a8a, 0x8a3a4a, 0x4a7a5a])); part(0.35, 0.12, 0.6, -Lw / 2 + 0.25, 0.62, 0, 0xffffff); part(0.08, 0.9, 0.9, -Lw / 2 + 0.04, 0.45, 0, 0x5a3a22); break;
    case 'almari': part(0.9, 1.9, 0.6, 0, 0.95, -0.15, 0x7a5236); part(0.02, 1.7, 0.02, 0, 0.95, 0.16, 0x3a2a1a); break;
    case 'meja_kecil': part(0.7, 0.6, 0.5, 0, 0.3, -0.2, 0x8a5a32); part(0.25, 0.25, 0.25, 0.15, 0.73, -0.2, 0xe8d8b0); break;
    case 'tandas': part(0.4, 0.4, 0.55, 0, 0.2, 0, 0xf2f2f2); part(0.45, 0.45, 0.2, 0, 0.6, -0.3, 0xf2f2f2); break;
    case 'kabinet_mandi': part(0.6, 0.7, 0.3, 0, 1.4, -0.3, 0xf2f2f2); part(0.5, 0.5, 0.02, 0, 1.4, -0.14, 0x9fc4d4); break;
    case 'tab': part(Lw, 0.55, 0.8, 0, 0.27, 0, 0xf2f2f2); part(Lw - 0.2, 0.05, 0.6, 0, 0.52, 0, 0x9fc4d4); break;
    case 'rak_garaj': part(0.9, 1.8, 0.45, 0, 0.9, -0.2, 0x6a6a6a); for (let k = 0; k < 3; k++) part(0.7, 0.25, 0.35, rr(-0.1, 0.1), 0.3 + k * 0.55, -0.2, pick([0x8a6a48, 0xa83a2a, 0x7a7a7a, 0xc9a227])); break;
    case 'rak_kedai': part(0.95, 1.5, 0.8, 0, 0.75, 0, 0xd8d8d8); for (let k = 0; k < 3; k++) for (const s of [-0.25, 0.25]) part(0.8, 0.28, 0.25, 0, 0.35 + k * 0.45, s, pick([0xc23a26, 0x2e7ab3, 0xe8c83a, 0x3aa35a, 0xf5f5f5])); break;
    case 'loker': part(0.9, 1.9, 0.55, 0, 0.95, -0.15, 0x5a6a7a); part(0.02, 1.7, 0.02, 0, 0.95, 0.13, 0x2a2a2a); break;
    case 'tangki': part(0.8, 0.2, 0.8, 0, 0.1, 0, 0x5a5a5a); part(0.7, 1.6, 0.7, 0, 1.0, 0, 0x2a6a3a); part(0.8, 0.2, 0.8, 0, 1.9, 0, 0x5a5a5a); break;
    case 'sangkar': part(0.8, 0.6, 0.6, 0, 0.75, -0.1, 0xb0b8c0); part(0.7, 0.05, 0.5, 0, 0.45, -0.1, 0x5a5a5a); break;
    case 'peti_makmal': part(0.85, 1.0, 0.6, 0, 0.5, -0.15, 0xf2f2f2); part(0.6, 0.15, 0.02, 0, 0.8, 0.16, 0xc23a26); break;
    default: part(0.8, 0.8, 0.8, 0, 0.4, 0, 0x8a7356);
  }
  if (kind === 'tangki') { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.5, 8), MAT.glassLab); t.position.set(cx, y + 1.0, cz); world.root.add(t); }
  if (kind !== 'lampu' && kind !== 'pasu' && kind !== 'kabinet_mandi') addBox(cx - bw / 2 + 0.03, cz - bd / 2 + 0.03, cx + bw / 2 - 0.03, cz + bd / 2 - 0.03, kind);
  // use spot: in front of the piece
  const [ux, uz] = P(0, 0.75);
  if (use && !noContainer) {
    if (use === 'tv') { const tv = addInteract({ kind: 'tv', x: ux, z: uz, sx: cx, sz: cz, house: house.id, on: house.player, name: 'Televisyen' }); world.tvs.push(tv); }
    else if (use === 'katil') addInteract({ kind: 'bed', x: ux, z: uz, house: house.id, name: 'Katil' });
    else if (use === 'sinki') addInteract({ kind: 'sink', x: ux, z: uz, house: house.id, name: 'Sinki' });
    else { const c = addContainer(use, ux, uz, house.id); c.fx = cx; c.fz = cz; }
  } else if (use && noContainer) { const c = addContainer(use, ux, uz, house.id); c.fx = cx; c.fz = cz; }
  if (kind === 'dapur_masak') addInteract({ kind: 'stove', x: ux, z: uz, house: house.id, name: 'Dapur Masak' });
}

// ---------------- the lab on the north hill ----------------
function buildLab() {
  const h = buildBuilding({ x0: LAB.x0 + OFF, z0: LAB.z0 + OFF, x1: LAB.x1 + OFF, z1: LAB.z1 + OFF, front: 'S', type: 'makmal' });
  world.lab = h;
  const b = new GeoBuilder();
  const y = LABH;
  // chain-link fence with a gate on the road
  const fx0 = -16, fx1 = 16, fz0 = -70, fz1 = -53;
  const fence = (d, i, j) => { if (getEdge(d, i, j)) return; const e = setEdge(d, i, j, { k: 'fence', hp: 90, maxHp: 90, deco: true }); if (!e) return; const c = edgeCenter(e); b.box(d === 'V' ? 0.05 : 1.0, 2.0, d === 'V' ? 1.0 : 0.05, c.x, y + 1.0, c.z, 0x9aa3ab); };
  for (let x = fx0; x < fx1; x++) { if (Math.abs(x + 8) <= 2) continue; fence('H', x + OFF, fz1 + OFF); fence('H', x + OFF, fz0 + OFF); }
  for (let z = fz0; z < fz1; z++) { fence('V', fx0 + OFF, z + OFF); fence('V', fx1 + OFF, z + OFF); }
  for (let x = fx0; x <= fx1; x += 2) { b.box(0.1, 2.2, 0.1, x, y + 1.1, fz1, 0x6a6a6a); b.box(0.1, 2.2, 0.1, x, y + 1.1, fz0, 0x6a6a6a); }
  // warning signs, a crashed van, the antenna tower with a green beacon
  for (const sx of [-11, -5]) { b.box(0.8, 0.8, 0.05, sx, y + 1.4, fz1 - 0.1, 0xe8c83a, 0, 0, Math.PI / 4); }
  b.box(0.4, 9, 0.4, 9, y + WALL_H + 4.5, -63, 0x7a7a7a); b.box(1.6, 0.2, 0.2, 9, y + WALL_H + 7, -63, 0x7a7a7a); b.box(1.2, 0.2, 0.2, 9, y + WALL_H + 5, -63, 0x7a7a7a);
  const m = new THREE.Mesh(b.build(), MAT.props); m.castShadow = true; world.root.add(m);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), MAT.glassLab); beacon.position.set(9, y + WALL_H + 9.2, -63); world.root.add(beacon);
  const glowTex = MAT.lightPoolTex;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x40ff70, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  glow.scale.set(9, 9, 1); glow.position.copy(beacon.position); world.root.add(glow);
  world.labBeacon = { mesh: beacon, glow, x: 9, y: y + WALL_H + 9.2, z: -63 };
  addLamp(-12, -54, true); addLamp(-4, -54, true); addLamp(12, -68, true);
  // a dead scientist by the door, the first infected rats come from the drains here
  const corpse = addContainer('peti_makmal', -1, -55.2, h.id); corpse.name = 'Mayat Saintis'; corpse.items = []; addItem(corpse.items, 'topeng_gas'); addItem(corpse.items, 'antibiotik'); corpse.corpse = 'scientist';
  world.labDrain = [{ x: -10, z: -55 }, { x: 6, z: -56 }, { x: -3, z: -68.5 }];
  world.labCorpse = corpse;
}

// ---------------- trees, rocks, bushes, grass ----------------
function treeGeo(kind) {
  const b = new GeoBuilder();
  if (kind === 'pine') {
    b.shape(new THREE.CylinderGeometry(0.12, 0.2, 1.6, 5), 0, 0.8, 0, 0x5a3e28);
    const cone = new THREE.ConeGeometry(1, 1, 6);
    b.shape(cone, 0, 2.0, 0, 0x2f5a34, 0, 1.6, 1.8, 1.6); b.shape(cone, 0, 3.0, 0, 0x36663a, 0.4, 1.25, 1.6, 1.25); b.shape(cone, 0, 3.9, 0, 0x3d703e, 0.8, 0.85, 1.3, 0.85);
  } else if (kind === 'oak') {
    b.shape(new THREE.CylinderGeometry(0.15, 0.25, 2.0, 5), 0, 1.0, 0, 0x5a3e28);
    const ico = new THREE.IcosahedronGeometry(1, 0);
    b.shape(ico, 0, 2.7, 0, 0x4f7a34, 0, 1.6, 1.3, 1.6); b.shape(ico, 0.7, 3.2, 0.3, 0x5c8a3a, 1, 1.1, 1.0, 1.1); b.shape(ico, -0.6, 3.1, -0.4, 0x456e2e, 2, 1.0, 0.9, 1.0);
  } else if (kind === 'palm') { // a coconut tree for the yards
    for (let k = 0; k < 5; k++) b.shape(new THREE.CylinderGeometry(0.13, 0.16, 0.9, 5), Math.sin(k * 0.35) * 0.3 * k * 0.4, 0.45 + k * 0.88, 0, 0x7a6248, 0, 1, 1, 1, 0, -0.06 * k);
    const leaf = new THREE.BoxGeometry(2.2, 0.05, 0.45);
    for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; b.shape(leaf, Math.cos(a) * 1.0 + 0.6, 4.4, Math.sin(a) * 1.0, 0x4f8a3a, -a, 1, 1, 1, 0, -0.45); }
  } else if (kind === 'dead') {
    b.shape(new THREE.CylinderGeometry(0.1, 0.22, 3.2, 5), 0, 1.6, 0, 0x4a3e34);
    b.shape(new THREE.CylinderGeometry(0.04, 0.08, 1.4, 4), 0.4, 2.4, 0, 0x4a3e34, 0, 1, 1, 1, 0, -0.8);
    b.shape(new THREE.CylinderGeometry(0.04, 0.08, 1.2, 4), -0.35, 2.0, 0.1, 0x4a3e34, 0, 1, 1, 1, 0, 0.9);
  } else if (kind === 'bush') {
    const ico = new THREE.IcosahedronGeometry(0.6, 0); b.shape(ico, 0, 0.4, 0, 0x4a7a30, 0, 1.2, 0.8, 1.1); b.shape(ico, 0.4, 0.35, 0.2, 0x55883a, 1, 0.8, 0.7, 0.8);
  } else if (kind === 'rock') {
    b.shape(new THREE.DodecahedronGeometry(0.7, 0), 0, 0.3, 0, 0x8a8780, 0, 1.2, 0.7, 1);
  }
  return b.build();
}
function buildForest() {
  const spots = { pine: [], oak: [], palm: [], dead: [], bush: [], rock: [] };
  const n = world.noise;
  for (let x = -106; x < 106; x += 3.1) for (let z = -106; z < 106; z += 3.1) {
    const px = x + rr(-1.4, 1.4), pz = z + rr(-1.4, 1.4);
    const y = groundY(px, pz);
    if (y < WL + 0.5 || nearRoad(px, pz, 2.5) || onBridge(px, pz)) continue;
    const town = rectDist(px, pz, -62, -48, 64, 46);
    if (town < 4) continue;
    if (rectDist(px, pz, -17, -71, 17, -52) < 2) continue;
    const dens = n.fbm(px * 0.03 + 50, pz * 0.03 - 20, 3);
    const labD = Math.hypot(px, pz + 62);
    if (dens > 0.5 || (town > 30 && dens > 0.38)) {
      const kind = labD < 32 ? (chance(0.7) ? 'dead' : 'pine') : (y > 4 ? (chance(0.75) ? 'pine' : 'oak') : (chance(0.45) ? 'pine' : 'oak'));
      spots[kind].push([px, y, pz, rr(0.75, 1.35), rr(0, 6.28)]);
    } else if (chance(0.06)) spots.bush.push([px, y, pz, rr(0.7, 1.4), rr(0, 6.28)]);
    else if (chance(0.025)) spots.rock.push([px, y, pz, rr(0.6, 1.8), rr(0, 6.28)]);
  }
  for (const [x, z, where] of world.treeSpots || []) { const ci = cellOf(x), cj = cellOf(z); if (inGrid(ci, cj) && (world.cellHouse[ci * N + cj] || world.solid[ci * N + cj])) continue; const y = groundY(x, z); const k = where === 'park' ? 'oak' : chance(0.5) ? 'palm' : 'oak'; spots[k].push([x, y, z, rr(0.8, 1.15), rr(0, 6.28)]); }
  world.treeInst = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  for (const kind of Object.keys(spots)) {
    const list = spots[kind]; if (!list.length) continue;
    const mat = kind === 'rock' ? MAT.rock : MAT.tree;
    const im = new THREE.InstancedMesh(treeGeo(kind), mat, list.length);
    list.forEach((s, k) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s[4]); m4.compose(new THREE.Vector3(s[0], s[1] - 0.05, s[2]), q, new THREE.Vector3(s[3], s[3] * rr(0.9, 1.15), s[3])); im.setMatrixAt(k, m4);
      const v = rr(0.82, 1.12); col.setRGB(v, v * rr(0.95, 1.05), v); im.setColorAt(k, col);
      if (kind !== 'bush') {
        const tr = { kind, x: s[0], z: s[2], y: s[1], s: s[3], im, idx: k, logs: kind === 'rock' ? 0 : 2 };
        tr.col = addCircle(s[0], s[2], kind === 'rock' ? 0.55 * s[3] : 0.28 * s[3], 'tree');
        world.trees.push(tr);
        if (kind !== 'rock') addInteract({ kind: 'tree', x: s[0], z: s[2], tree: tr, name: 'Pokok' });
      }
    });
    im.castShadow = kind !== 'rock' ? true : false; im.receiveShadow = true;
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    world.root.add(im); world.treeInst.push(im);
  }
}

function buildGrass() {
  const tuft = new GeoBuilder();
  const blade = new THREE.PlaneGeometry(0.12, 0.5, 1, 2); blade.translate(0, 0.25, 0);
  for (let k = 0; k < 5; k++) tuft.shape(blade, rr(-0.12, 0.12), 0, rr(-0.12, 0.12), k % 2 ? 0x6a8a3a : 0x7f9a44, rr(0, 3.14), 1, rr(0.7, 1.3), 1, rr(-0.25, 0.25), rr(-0.25, 0.25));
  const geo = tuft.build();
  const MAX = 26000;
  const im = new THREE.InstancedMesh(geo, MAT.grass, MAX);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  let n = 0; let tries = 0;
  while (n < MAX && tries < MAX * 4) {
    tries++;
    const x = rr(-95, 95), z = rr(-95, 95); const y = groundY(x, z);
    if (y < WL + 0.25 || nearRoad(x, z, 1.0)) continue;
    const ci = cellOf(x), cj = cellOf(z);
    if (inGrid(ci, cj) && (world.cellHouse[ci * N + cj] || world.solid[ci * N + cj])) continue;
    const town = rectDist(x, z, -62, -48, 64, 46);
    if (town < 1 && chance(0.55)) continue;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr(0, 6.28));
    const s = rr(0.7, 1.4);
    m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * rr(0.8, 1.3), s)); im.setMatrixAt(n, m4);
    const labD = Math.hypot(x, z + 62);
    col.setRGB(1, 1, 1); if (labD < 34) col.setRGB(1.25, 1.0, 0.55); else if (chance(0.15)) col.setRGB(1.2, 1.15, 0.7);
    if (chance(0.02)) col.setRGB(2.2, 0.8, 0.6); // a few red flowers
    im.setColorAt(n, col);
    n++;
  }
  im.count = n; im.userData.max = n;
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.receiveShadow = true; im.frustumCulled = false;
  world.root.add(im); GFX.grassMesh = im;
  applyGrassSetting();
}
function applyGrassSetting() {
  const im = GFX.grassMesh; if (!im) return;
  const f = { rendah: 0, sederhana: 0.35, tinggi: 0.7, ultra: 1 }[SETTINGS.grass] ?? 0.7;
  im.count = Math.floor((im.userData.max || 0) * (CHEAP ? 0.15 : f)); im.visible = im.count > 0;
}

// lamp bulbs and light pools (rebuilt on generation; on/off updated per frame)
function buildLampMeshes() {
  const b = new GeoBuilder();
  for (const l of world.lamps) {
    const y = groundY(l.x, l.z);
    b.box(0.14, 4.3, 0.14, l.x, y + 2.15, l.z, 0x3a3f44);
    b.box(0.9, 0.1, 0.12, l.x, y + 4.25, l.z, 0x3a3f44);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.3), MAT.lampBulbOn); bulb.position.set(l.x, y + 4.12, l.z); world.root.add(bulb); l.bulb = bulb;
    const pm = l.lab ? MAT.poolLab : l.flicker ? MAT.pool.clone() : MAT.pool;
    if (l.flicker) pm.userData.own = true;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), pm); pool.rotation.x = -Math.PI / 2; pool.position.set(l.x, y + 0.12, l.z); pool.renderOrder = 2; world.root.add(pool); l.pool = pool;
  }
  const m = new THREE.Mesh(b.build(), MAT.props); m.castShadow = true; world.root.add(m);
}
