// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// Visual effects: particles (blood, chunks, debris, glass, smoke, sparks, gas, splashes, embers),
// blood decals, gibs, rain streaks, fires, tracers, puddles, and the per-frame light pool.
'use strict';

const FX = { parts: [], decals: [], gibs: [], fires: [], tracers: [], flashes: [], inst: {}, decalIdx: 0 };
const PTYPES = {
  blood: { col: 0x7a0a0a, max: 900, geo: 'tet', size: 0.06, grav: 14, emissive: 0 },
  chunk: { col: 0x4a0606, max: 200, geo: 'box', size: 0.09, grav: 16 },
  debris: { col: 0x9a7448, max: 300, geo: 'box', size: 0.07, grav: 14 },
  glass: { col: 0xbfe6ff, max: 300, geo: 'tet', size: 0.05, grav: 14, transparent: true },
  smoke: { col: 0x6a6a6a, max: 300, geo: 'ico', size: 0.35, grav: -1.2, transparent: true },
  spark: { col: 0xffd27a, max: 300, geo: 'box', size: 0.035, grav: 6, basic: true },
  ember: { col: 0xff7a20, max: 200, geo: 'box', size: 0.04, grav: -1.5, basic: true },
  gas: { col: 0x8ad03a, max: 400, geo: 'ico', size: 0.6, grav: -0.15, transparent: true, basic: true },
  splash: { col: 0xcfe0ee, max: 500, geo: 'ring', size: 0.12, grav: 0, transparent: true, basic: true },
  dust: { col: 0x9a8a6a, max: 200, geo: 'ico', size: 0.25, grav: -0.3, transparent: true },
};

function initFx(scene) {
  FX.scene = scene;
  const geos = { tet: new THREE.TetrahedronGeometry(1, 0), box: new THREE.BoxGeometry(1, 1, 1), ico: new THREE.IcosahedronGeometry(1, 0), ring: new THREE.RingGeometry(0.6, 1, 8).rotateX(-Math.PI / 2) };
  for (const [k, t] of Object.entries(PTYPES)) {
    const mat = t.basic ? new THREE.MeshBasicMaterial({ color: t.col, transparent: !!t.transparent, opacity: t.transparent ? 0.5 : 1, depthWrite: !t.transparent, blending: (k === 'spark' || k === 'ember') ? THREE.AdditiveBlending : THREE.NormalBlending })
      : new THREE.MeshStandardMaterial({ color: t.col, roughness: k === 'blood' ? 0.3 : 0.8, transparent: !!t.transparent, opacity: t.transparent ? (k === 'smoke' ? 0.35 : 0.55) : 1, depthWrite: !t.transparent, flatShading: true });
    const im = new THREE.InstancedMesh(geos[t.geo], mat, t.max); im.count = 0; im.frustumCulled = false; im.renderOrder = t.transparent ? 3 : 0;
    scene.add(im); FX.inst[k] = { im, list: [] };
  }
  // blood decal textures
  FX.decalTex = [0, 1, 2].map(v => canvasTex(128, (g, s) => {
    let st = 17 + v * 31; const r = () => { st = (st * 16807) % 2147483647; return st / 2147483647; };
    g.clearRect(0, 0, s, s); g.fillStyle = 'rgba(90,6,6,0.95)';
    g.beginPath(); for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2, rad = s * (0.2 + r() * 0.16); g.lineTo(s / 2 + Math.cos(a) * rad, s / 2 + Math.sin(a) * rad); } g.closePath(); g.fill();
    for (let k = 0; k < 18; k++) { const a = r() * 6.28, d = s * (0.25 + r() * 0.22); g.beginPath(); g.arc(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 1 + r() * 5, 0, 6.28); g.fill(); }
    g.fillStyle = 'rgba(40,0,0,0.5)'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.12, 0, 6.28); g.fill();
  }, false));
  FX.scorchTex = canvasTex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(10,8,6,0.9)'); gr.addColorStop(1, 'rgba(10,8,6,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }, false);
  FX.decalMats = FX.decalTex.map(t => new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  FX.scorchMat = new THREE.MeshLambertMaterial({ map: FX.scorchTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  FX.decalGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (let k = 0; k < 160; k++) { const m = new THREE.Mesh(FX.decalGeo, FX.decalMats[k % 3]); m.visible = false; m.renderOrder = 2; m.receiveShadow = true; scene.add(m); FX.decals.push({ m, grow: 0, size: 0 }); }
  // rain
  const COUNT = 7000; const pos = new Float32Array(COUNT * 6), end = new Float32Array(COUNT * 2);
  let st = 99; const r = () => { st = (st * 16807) % 2147483647; return st / 2147483647; };
  for (let k = 0; k < COUNT; k++) { const x = r() * 60, y = r() * 26, z = r() * 60; pos.set([x, y, z, x, y, z], k * 6); end[k * 2] = 0; end[k * 2 + 1] = 1; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rg.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  FX.rainMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uO: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(0.15, 0.05) }, uA: { value: 0 }, uCol: { value: new THREE.Color(0xaabbcc) } },
    vertexShader: `attribute float aEnd; uniform float uTime; uniform vec3 uO; uniform vec2 uWind;
      void main(){ vec3 p=position; float sp=18.0; float y=mod(p.y-uTime*sp,26.0);
        vec3 w=vec3(uO.x+mod(p.x-uO.x+uTime*uWind.x*sp,60.0)-30.0, uO.y+y-4.0, uO.z+mod(p.z-uO.z+uTime*uWind.y*sp,60.0)-30.0);
        w+=aEnd*vec3(-uWind.x,1.0,-uWind.y)*0.55; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0); }`,
    fragmentShader: 'uniform float uA; uniform vec3 uCol; void main(){ gl_FragColor=vec4(uCol,uA); }',
    transparent: true, depthWrite: false,
  });
  FX.rain = new THREE.LineSegments(rg, FX.rainMat); FX.rain.frustumCulled = false; FX.rain.renderOrder = 4; scene.add(FX.rain);
  FX.rainCount = COUNT;
  // tracer lines
  for (let k = 0; k < 8; k++) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0 })); l.frustumCulled = false; scene.add(l); FX.tracers.push({ l, t: 0 }); }
  // muzzle flash mesh
  FX.muzzle = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); scene.add(FX.muzzle);
}

// puddles appear on low ground and roads when it rains (rebuilt with the world)
function buildPuddles() {
  FX.puddles = [];
  const mat = new THREE.MeshStandardMaterial({ color: 0x1a2028, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  mat.userData.own = true;
  FX.puddleMat = mat;
  const g = new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2);
  for (let k = 0; k < 90; k++) {
    const onRoad = k < 50;
    let x, z;
    if (onRoad) { const r = pick(ROADS_H); x = rr(Math.max(r.x0, -60), Math.min(r.x1, 62)); z = r.z + rr(-2.5, 2.5); } else { x = rr(-60, 62); z = rr(-46, 46); }
    const ci = cellOf(x), cj = cellOf(z); if (inGrid(ci, cj) && world.cellHouse[ci * N + cj]) continue;
    const m = new THREE.Mesh(g, mat); m.position.set(x, groundY(x, z) + (onRoad ? 0.1 : 0.04), z); m.scale.set(rr(0.6, 2.2), 1, rr(0.5, 1.6)); m.rotation.y = rr(0, 3); m.renderOrder = 2;
    world.root.add(m); FX.puddles.push(m);
  }
}

function spawn(type, x, y, z, n, speed, o = {}) {
  const T = PTYPES[type], P = FX.inst[type];
  for (let k = 0; k < n; k++) {
    if (P.list.length >= T.max) P.list.shift();
    const a = rng() * Math.PI * 2, up = o.up ?? 0.6;
    const dirx = o.dir ? o.dir[0] : 0, dirz = o.dir ? o.dir[1] : 0;
    const sp = speed * (0.4 + rng() * 0.8);
    P.list.push({
      x: x + (o.jit ? rr(-o.jit, o.jit) : 0), y, z: z + (o.jit ? rr(-o.jit, o.jit) : 0),
      vx: Math.cos(a) * sp * (o.dir ? 0.45 : 1) + dirx * speed, vy: (up + rng() * 0.8) * speed * (o.flat ? 0.1 : 1), vz: Math.sin(a) * sp * (o.dir ? 0.45 : 1) + dirz * speed,
      life: (o.life || 1) * (0.6 + rng() * 0.8), max: 0, s: T.size * (o.size || 1) * (0.6 + rng() * 0.8), rx: rng() * 6, rz: rng() * 6, grow: o.grow || 0, stain: o.stain,
    });
    P.list[P.list.length - 1].max = P.list[P.list.length - 1].life;
  }
}
function bloodBurst(x, y, z, amount, dir) {
  spawn('blood', x, y, z, Math.round(10 * amount * (SETTINGS.quality === 'rendah' ? 0.5 : 1)), 3.2, { dir, up: 0.5, life: 1.2, stain: true });
  if (amount > 1) spawn('chunk', x, y, z, Math.round(3 * amount), 2.6, { dir, up: 0.6, life: 2 });
  if (rng() < 0.6 * amount) bloodDecal(x + (dir ? dir[0] * 0.8 : 0), z + (dir ? dir[1] * 0.8 : 0), rr(0.5, 1.0) * Math.min(2, 0.6 + amount * 0.4));
}
function bloodDecal(x, z, size, grow = 0, scorch = false) {
  const d = FX.decals[FX.decalIdx++ % FX.decals.length];
  d.m.material = scorch ? FX.scorchMat : FX.decalMats[Math.floor(rng() * 3)];
  const y = groundY(x, z); const ci = cellOf(x), cj = cellOf(z);
  const house = inGrid(ci, cj) ? world.cellHouse[ci * N + cj] : 0;
  d.m.position.set(x, (house ? world.houses[house - 1].base + 0.07 : y + 0.06) + rng() * 0.01, z);
  d.m.rotation.y = rng() * 6.28; d.size = size; d.grow = grow; d.m.scale.set(size, 1, size); d.m.visible = true;
  return d;
}
function addGib(obj, x, y, z, vx, vy, vz) {
  FX.scene.add(obj);
  FX.gibs.push({ o: obj, vx, vy, vz, wx: rr(-8, 8), wz: rr(-8, 8), t: 0, rest: false });
  if (FX.gibs.length > 40) { const g = FX.gibs.shift(); FX.scene.remove(g.o); }
}
function tracer(x0, y0, z0, x1, y1, z1) {
  const t = FX.tracers.find(t => t.t <= 0) || FX.tracers[0];
  const a = t.l.geometry.attributes.position; a.setXYZ(0, x0, y0, z0); a.setXYZ(1, x1, y1, z1); a.needsUpdate = true; t.t = 0.07; t.l.material.opacity = 0.9;
}
function muzzleFlash(x, y, z) { FX.muzzle.position.set(x, y, z); FX.muzzle.material.opacity = 1; FX.muzzle.scale.setScalar(rr(0.8, 1.4)); FX.flashes.push({ x, y, z, t: 0.07, col: 0xffc060, i: 40, d: 16 }); }

// fires: {x, z, r, t (seconds left), kind: 'camp'|'molotov'|'body', ent}
function addFireFx(f) {
  const g = new THREE.Group();
  for (let k = 0; k < (f.kind === 'molotov' ? 7 : 3); k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.9, 5), MAT.flame); c.position.set(f.kind === 'molotov' ? rr(-f.r * 0.7, f.r * 0.7) : rr(-0.15, 0.15), 0.4, f.kind === 'molotov' ? rr(-f.r * 0.7, f.r * 0.7) : rr(-0.15, 0.15)); g.add(c); }
  g.position.set(f.x, (f.y ?? groundY(f.x, f.z)) + 0.05, f.z); FX.scene.add(g); f.mesh = g;
}
function removeFireFx(f) { if (f.mesh) { FX.scene.remove(f.mesh); f.mesh.traverse(o => { if (o.geometry) o.geometry.dispose(); }); f.mesh = null; } }

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
function updateFx(dt, time, wx, focus) {
  for (const [k, P] of Object.entries(FX.inst)) {
    const T = PTYPES[k]; const L = P.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.life -= dt;
      if (p.life <= 0) { L.splice(i, 1); continue; }
      p.vy -= T.grav * dt;
      const drag = k === 'smoke' || k === 'gas' || k === 'dust' ? 1.5 : 0.3;
      p.vx *= 1 - drag * dt; p.vz *= 1 - drag * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (T.grav > 0) {
        const gy = groundY(p.x, p.z) + 0.03;
        if (p.y < gy) { p.y = gy; p.vy = 0; p.vx *= 0.3; p.vz *= 0.3; if (p.stain && rng() < 0.08) { bloodDecal(p.x, p.z, rr(0.12, 0.3)); p.stain = false; } }
      }
      if (p.grow) p.s += p.grow * dt;
    }
    const im = P.im; im.count = L.length;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; const f = p.life / p.max;
      const sc = k === 'smoke' || k === 'gas' || k === 'dust' ? p.s * (1.4 - f * 0.6) : k === 'splash' ? p.s * (1 + (1 - f) * 2.5) : p.s * Math.min(1, f * 3);
      _q.setFromEuler(_e.set(p.rx + time * 2, 0, p.rz)); _m4.compose(_v.set(p.x, p.y, p.z), k === 'splash' ? _q.identity() : _q, _s.set(sc, k === 'splash' ? 1 : sc, sc)); im.setMatrixAt(i, _m4);
    }
    im.instanceMatrix.needsUpdate = true;
  }
  for (const d of FX.decals) if (d.grow > 0 && d.m.visible) { d.size = Math.min(d.size + d.grow * dt, 2.6); d.grow *= 1 - dt * 0.15; d.m.scale.set(d.size, 1, d.size); }
  for (const g of FX.gibs) {
    if (g.rest) continue; g.t += dt;
    g.vy -= 14 * dt; g.o.position.x += g.vx * dt; g.o.position.y += g.vy * dt; g.o.position.z += g.vz * dt;
    g.o.rotation.x += g.wx * dt; g.o.rotation.z += g.wz * dt;
    if (g.t < 0.8 && rng() < 0.5) spawn('blood', g.o.position.x, g.o.position.y, g.o.position.z, 1, 0.6, { life: 0.8, stain: true });
    const gy = groundY(g.o.position.x, g.o.position.z) + 0.08;
    if (g.o.position.y < gy) { g.o.position.y = gy; g.vy *= -0.3; g.vx *= 0.5; g.vz *= 0.5; g.wx *= 0.5; g.wz *= 0.5; if (Math.abs(g.vy) < 0.6) { g.rest = true; bloodDecal(g.o.position.x, g.o.position.z, 0.5); } }
  }
  for (const t of FX.tracers) if (t.t > 0) { t.t -= dt; t.l.material.opacity = Math.max(0, t.t / 0.07) * 0.9; }
  FX.muzzle.material.opacity = Math.max(0, FX.muzzle.material.opacity - dt * 14);
  for (let i = FX.flashes.length - 1; i >= 0; i--) { FX.flashes[i].t -= dt; if (FX.flashes[i].t <= 0) FX.flashes.splice(i, 1); }
  // rain
  FX.rainMat.uniforms.uTime.value = time; FX.rainMat.uniforms.uO.value.copy(focus);
  FX.rainMat.uniforms.uWind.value.set(wx.windX * 0.6, wx.windZ * 0.6);
  FX.rainMat.uniforms.uA.value = wx.rain * 0.42 * (GFX.night ? 0.6 : 1);
  FX.rain.visible = wx.rain > 0.02;
  const q = SETTINGS.quality === 'rendah' ? 0.3 : SETTINGS.quality === 'sederhana' ? 0.6 : 1;
  FX.rain.geometry.setDrawRange(0, Math.floor(FX.rainCount * 2 * clamp(wx.rain, 0, 1) * q));
  if (wx.rain > 0.1) { const n = Math.floor(wx.rain * 12 * q * dt * 60); for (let k = 0; k < n; k++) { const x = focus.x + rr(-16, 16), z = focus.z + rr(-12, 12); const ci = cellOf(x), cj = cellOf(z); if (inGrid(ci, cj) && world.cellHouse[ci * N + cj]) continue; spawn('splash', x, groundY(x, z) + 0.06, z, 1, 0, { life: 0.25, up: 0 }); } }
  if (FX.puddleMat) FX.puddleMat.opacity = wx.wet * 0.85;
  // fires
  for (const f of world.fires) {
    if (!f.mesh) continue;
    f.mesh.children.forEach((c, k) => { const s = 0.7 + Math.sin(time * 13 + k * 2.1) * 0.25 + rng() * 0.15; c.scale.set(s * (f.lit === false ? 0 : 1), s * (f.kind === 'molotov' ? 1.3 : 1) * (f.lit === false ? 0 : 1), s); });
    if (f.lit !== false) { if (rng() < dt * 8) spawn('ember', f.x, (f.y ?? groundY(f.x, f.z)) + 0.6, f.z, 1, 1, { up: 1.2, life: 1.2, jit: f.r * 0.5 }); if (rng() < dt * 5) spawn('smoke', f.x, (f.y ?? groundY(f.x, f.z)) + 1.0, f.z, 1, 0.4, { up: 1, life: 2.5, jit: f.r * 0.4 }); }
  }
}

// the six real point lights go to the nearest bright sources
function assignLights(focus, flashOn) {
  const cands = [];
  const night = GFX.darkness;
  for (const l of world.lamps) if (l.lit && night > 0.3) cands.push([l.x, l.y - 0.3, l.z, l.lab ? 0x40ff70 : 0xffc977, 14 * night * (l.flickerK ?? 1), 13]);
  for (const f of world.fires) if (f.lit !== false) cands.push([f.x, (f.y ?? groundY(f.x, f.z)) + 1, f.z, 0xff8a30, (f.kind === 'molotov' ? 40 : 26) * (0.85 + rng() * 0.3), f.kind === 'molotov' ? 14 : 10]);
  for (const f of FX.flashes) cands.push([f.x, f.y, f.z, f.col, f.i, f.d]);
  if (world.labBeacon) cands.push([world.labBeacon.x, world.labBeacon.y - 2, world.labBeacon.z, 0x40ff70, 30 * (0.5 + 0.5 * Math.sin(GFX.windUniform.value * 3)), 22]);
  for (const c of cands) c.push((c[0] - focus.x) ** 2 + (c[2] - focus.z) ** 2);
  cands.sort((a, b) => a[6] - b[6]);
  GFX.pool.forEach((p, k) => {
    const c = cands[k];
    if (c && c[6] < 50 * 50) { p.position.set(c[0], c[1], c[2]); p.color.set(c[3]); p.intensity = c[4]; p.distance = c[5]; }
    else p.intensity = 0;
  });
}
