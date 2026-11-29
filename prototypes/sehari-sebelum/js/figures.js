// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// Low-poly jointed figures: player, people, walker, runner, bloater, rat, dog. Procedural animation.
'use strict';

const FMAT = {};
function fmat(hex, emissive = 0, ei = 0) {
  const k = hex + '_' + emissive + '_' + ei;
  if (!FMAT[k]) FMAT[k] = new THREE.MeshStandardMaterial({ color: hex, flatShading: true, roughness: 0.82, emissive, emissiveIntensity: ei });
  return FMAT[k];
}
const FGEO = {};
function fbox(w, h, d) { const k = w + ',' + h + ',' + d; return FGEO[k] || (FGEO[k] = new THREE.BoxGeometry(w, h, d)); }
function part(parent, w, h, d, x, y, z, hex, opts = {}) {
  const m = new THREE.Mesh(opts.geo || fbox(w, h, d), opts.mat || fmat(hex));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = false;
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  parent.add(m); return m;
}
function pivot(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

const SKINS = [0xe0b08a, 0xc68c5e, 0x9a6640, 0x7a4c2c, 0xf0c8a0];
const SHIRTS = [0x3a5a8a, 0xb33a2e, 0x4a7a4a, 0xd9c9a8, 0x5a4a6a, 0xe8e8e8, 0x2b2b2b, 0xc98a2a, 0x8a3a6a, 0x2e7a8a];
const PANTS = [0x2a3a5a, 0x3a3a3a, 0x5a4a3a, 0x6a6a5a, 0x1f2a3a];
const HAIRS = [0x1a1410, 0x3a2a1a, 0x5a3a1a, 0x9a9a9a, 0x2a1a10, 0xc9a26a];

// opts: {kind, skin, shirt, pants, hair, female, scarf}
function makeHuman(o) {
  const kind = o.kind || 'npc';
  const zomb = kind === 'walker' || kind === 'runner' || kind === 'bloater';
  const fig = { kind, root: new THREE.Group(), parts: {}, phase: 0, missing: {}, eyes: [] };
  const skin = zomb ? (kind === 'bloater' ? 0x8a9a6a : 0x8a9a80) : o.skin;
  const thin = kind === 'runner' ? 0.82 : 1, fat = kind === 'bloater' ? 1.7 : 1;
  const P = fig.parts;
  P.hips = pivot(fig.root, 0, 0.92, 0);
  part(P.hips, 0.42 * thin * (fat > 1 ? 1.4 : 1), 0.2, 0.24 * (fat > 1 ? 1.4 : 1), 0, 0, 0, o.pants);
  P.torso = pivot(P.hips, 0, 0.08, 0);
  const tw = 0.46 * thin * fat, td = 0.26 * (fat > 1 ? 1.5 : 1), th = 0.58;
  P.chest = part(P.torso, tw, th, td, 0, th / 2, 0, o.shirt);
  if (zomb) { // torn clothes, blood stains, exposed skin
    part(P.torso, tw * 0.5, 0.22, 0.02, tw * 0.18, 0.18, td / 2 + 0.005, 0x5a1010);
    part(P.torso, tw * 0.35, 0.18, 0.02, -tw * 0.2, 0.42, td / 2 + 0.006, skin);
    part(P.torso, 0.02, 0.3, td * 0.6, tw / 2 + 0.005, 0.3, 0, 0x4a0a0a);
  }
  if (kind === 'bloater') { // swollen pustules
    const pg = new THREE.IcosahedronGeometry(0.09, 0);
    for (let k = 0; k < 9; k++) { const a = k * 2.4; part(P.torso, 0, 0, 0, Math.cos(a) * tw * 0.5, 0.1 + (k % 3) * 0.18, Math.sin(a) * td * 0.55, 0, { geo: pg, mat: fmat(0x9acd32, 0x55ff22, 0.9) }); }
  }
  if (kind === 'player') { part(P.torso, tw + 0.02, 0.1, td + 0.02, 0, th - 0.05, 0, 0x2a2a2a); P.collar = P.torso.children[P.torso.children.length - 1]; }
  if (o.scarf) part(P.torso, tw * 0.8, 0.08, td + 0.04, 0, th - 0.06, 0, o.scarf);
  P.neck = pivot(P.torso, 0, th, 0);
  P.head = pivot(P.neck, 0, 0.04, 0);
  const hs = kind === 'bloater' ? 0.26 : 0.28;
  part(P.head, hs, hs * 1.05, hs, 0, hs / 2, 0, skin);
  if (!zomb || kind === 'walker') part(P.head, hs + 0.02, 0.1, hs + 0.02, 0, hs - 0.02, -0.01, o.hair);
  if (o.female && !zomb) part(P.head, hs * 0.9, hs * 0.8, 0.08, 0, hs * 0.5, -hs / 2 - 0.02, o.hair);
  if (zomb) {
    const lvl = o.level || 1;
    const em = kind === 'runner' ? 0xff3010 : 0xc8ff40;
    for (const s of [-1, 1]) fig.eyes.push(part(P.head, 0.06, 0.035, 0.02, s * 0.065, hs * 0.58, hs / 2 + 0.005, 0, { mat: fmat(0x111111, em, 0.3 + lvl * 0.35) }));
    part(P.head, 0.12, 0.05, 0.02, 0, hs * 0.25, hs / 2 + 0.006, kind === 'runner' ? 0x5a0a0a : 0x3a1a1a); // mouth
    part(P.head, 0.02, 0.12, 0.08, hs / 2 + 0.005, hs * 0.5, 0.02, 0x4a7a3a); // veins
  } else {
    for (const s of [-1, 1]) part(P.head, 0.04, 0.04, 0.02, s * 0.065, hs * 0.58, hs / 2 + 0.005, 0x1a1a1a);
  }
  const armW = 0.13 * thin, armL = 0.62;
  for (const s of [-1, 1]) {
    const sh = pivot(P.torso, s * (tw / 2 + armW / 2), th - 0.06, 0);
    const up = part(sh, armW, armL * 0.5, armW, 0, -armL * 0.25, 0, zomb && kind === 'runner' ? skin : o.shirt);
    const el = pivot(sh, 0, -armL * 0.5, 0);
    part(el, armW * 0.92, armL * 0.45, armW * 0.92, 0, -armL * 0.22, 0, zomb ? skin : (o.sleeves ? o.shirt : skin));
    const hand = pivot(el, 0, -armL * 0.47, 0);
    part(hand, armW * 0.95, 0.1, armW * 0.95, 0, -0.03, 0, skin);
    if (s < 0) { P.armL = sh; P.elbowL = el; P.handL = hand; } else { P.armR = sh; P.elbowR = el; P.handR = hand; }
  }
  const legW = 0.17 * thin * (fat > 1 ? 1.3 : 1), legL = 0.88;
  for (const s of [-1, 1]) {
    const hp = pivot(P.hips, s * 0.11 * thin * (fat > 1 ? 1.3 : 1), -0.05, 0);
    part(hp, legW, legL * 0.5, legW, 0, -legL * 0.25, 0, o.pants);
    const kn = pivot(hp, 0, -legL * 0.5, 0);
    part(kn, legW * 0.9, legL * 0.45, legW * 0.9, 0, -legL * 0.22, 0, o.pants);
    part(kn, legW * 0.95, 0.09, legW * 1.5, 0, -legL * 0.46, 0.04, zomb ? 0x2a2420 : 0x2a2a2a);
    if (s < 0) { P.legL = hp; P.kneeL = kn; } else { P.legR = hp; P.kneeR = kn; }
  }
  fig.root.scale.setScalar(o.scale || 1);
  return fig;
}

function makeRat(infected) {
  const fig = { kind: 'rat', root: new THREE.Group(), parts: {}, phase: 0, missing: {}, eyes: [] };
  const body = pivot(fig.root, 0, 0.1, 0); fig.parts.body = body;
  const col = infected ? 0x5a5a4a : 0x6a5a4a;
  part(body, 0.16, 0.13, 0.32, 0, 0, 0, col);
  if (infected) { part(body, 0.1, 0.02, 0.12, 0.02, 0.07, 0.03, 0x7acd32, { mat: fmat(0x7acd32, 0x44ff22, 0.6) }); part(body, 0.06, 0.02, 0.08, -0.04, 0.066, -0.08, 0x7acd32, { mat: fmat(0x7acd32, 0x44ff22, 0.6) }); }
  const head = pivot(body, 0, 0.02, 0.17); fig.parts.head = head;
  part(head, 0, 0, 0, 0, 0, 0.06, col, { geo: new THREE.ConeGeometry(0.07, 0.16, 5), rot: [Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) part(head, 0.05, 0.05, 0.01, s * 0.05, 0.06, -0.01, 0xc89a9a);
  for (const s of [-1, 1]) fig.eyes.push(part(head, 0.02, 0.02, 0.02, s * 0.035, 0.03, 0.05, 0, { mat: fmat(0x111111, infected ? 0xff2010 : 0, infected ? 1.2 : 0) }));
  const tail = pivot(body, 0, 0, -0.16); fig.parts.tail = tail;
  part(tail, 0.025, 0.025, 0.3, 0, 0, -0.15, 0xc89a9a);
  fig.parts.legs = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = pivot(body, sx * 0.07, -0.05, sz * 0.1); part(l, 0.03, 0.06, 0.03, 0, -0.03, 0, 0xc89a9a); fig.parts.legs.push(l); }
  return fig;
}

function makeDog(infected, coat) {
  const fig = { kind: 'dog', root: new THREE.Group(), parts: {}, phase: 0, missing: {}, eyes: [] };
  const c = coat || 0x8a6a3a;
  const body = pivot(fig.root, 0, 0.5, 0); fig.parts.body = body;
  part(body, 0.3, 0.3, 0.75, 0, 0, 0, c);
  part(body, 0.31, 0.12, 0.3, 0, 0.12, 0.15, infected ? 0x5a2a2a : c);
  if (infected) { part(body, 0.02, 0.2, 0.3, 0.16, 0, 0, 0x5a1010); part(body, 0.1, 0.05, 0.14, -0.05, 0.16, -0.12, 0x7acd32, { mat: fmat(0x7acd32, 0x44ff22, 0.5) }); }
  const head = pivot(body, 0, 0.18, 0.42); fig.parts.head = head;
  part(head, 0.24, 0.22, 0.24, 0, 0.05, 0.05, c);
  part(head, 0.14, 0.12, 0.18, 0, 0.0, 0.22, c);
  part(head, 0.06, 0.05, 0.03, 0, 0.03, 0.31, 0x111111);
  for (const s of [-1, 1]) part(head, 0.07, 0.12, 0.04, s * 0.08, 0.2, 0.0, 0x5a3a1a, { rot: [0, 0, s * 0.3] });
  for (const s of [-1, 1]) fig.eyes.push(part(head, 0.035, 0.03, 0.02, s * 0.06, 0.09, 0.175, 0, { mat: fmat(0x111111, infected ? 0xff2010 : 0, infected ? 1.4 : 0) }));
  if (infected) part(head, 0.12, 0.03, 0.02, 0, -0.04, 0.31, 0xe8e8d0); // teeth
  const tail = pivot(body, 0, 0.1, -0.37); fig.parts.tail = tail;
  part(tail, 0.06, 0.06, 0.32, 0, 0.05, -0.14, c, { rot: [-0.5, 0, 0] });
  fig.parts.legs = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = pivot(body, sx * 0.1, -0.12, sz * 0.27); part(l, 0.08, 0.4, 0.08, 0, -0.2, 0, c); part(l, 0.09, 0.05, 0.12, 0, -0.39, 0.02, 0x3a2a1a); fig.parts.legs.push(l); }
  return fig;
}

// ---------- weapons held in hand ----------
function makeWeaponMesh(id) {
  const g = new THREE.Group(); if (!id) return g;
  const it = ITEMS[id]; const ic = it.icon;
  const W = (w, h, d, x, y, z, col, rot) => part(g, w, h, d, x, y, z, col, rot ? { rot } : {});
  switch (ic) {
    case 'bat': W(0.05, 0.75, 0.05, 0, -0.35, 0, 0xc8a26a); W(0.08, 0.35, 0.08, 0, -0.6, 0, 0xc8a26a); break;
    case 'spikebat': W(0.06, 0.75, 0.06, 0, -0.35, 0, 0xa88452); for (let k = 0; k < 5; k++) W(0.14, 0.015, 0.015, 0, -0.45 - k * 0.07, 0, 0xcfd4d8, [0, k, 0]); break;
    case 'axe': W(0.04, 0.7, 0.04, 0, -0.33, 0, 0x8a5a32); W(0.03, 0.14, 0.22, 0, -0.62, 0.09, 0x9aa3ab); break;
    case 'knife': W(0.03, 0.1, 0.03, 0, -0.05, 0, 0x3a2a20); W(0.01, 0.18, 0.04, 0, -0.18, 0.01, 0xd6dbe0); break;
    case 'pipe': W(0.045, 0.8, 0.045, 0, -0.38, 0, 0x7b8790); break;
    case 'machete': W(0.03, 0.12, 0.04, 0, -0.06, 0, 0x2b2b2b); W(0.01, 0.5, 0.08, 0, -0.38, 0.02, 0xc4cbd1); break;
    case 'hammer': W(0.035, 0.35, 0.035, 0, -0.17, 0, 0x9a6b3c); W(0.06, 0.06, 0.18, 0, -0.34, 0.03, 0x5d6670); break;
    case 'crowbar': W(0.035, 0.75, 0.035, 0, -0.36, 0, 0xb53a2c); W(0.035, 0.035, 0.1, 0, -0.73, 0.05, 0xb53a2c); break;
    case 'spear': W(0.035, 1.4, 0.035, 0, -0.3, 0, 0x7a5530); W(0.015, 0.18, 0.05, 0, -1.05, 0, 0xd6dbe0); break;
    case 'stick': W(0.05, 0.7, 0.05, 0, -0.33, 0, 0x7a5530); break;
    case 'pan': W(0.03, 0.3, 0.03, 0, -0.15, 0, 0x2b2b2b); W(0.25, 0.03, 0.25, 0, -0.38, 0.1, 0x3c3f44); break;
    case 'pistol': W(0.04, 0.1, 0.04, 0, -0.06, 0, 0x2d3136); W(0.04, 0.05, 0.2, 0, -0.1, 0.08, 0x2d3136); break;
    case 'shotgun': W(0.05, 0.08, 0.75, 0, -0.08, 0.25, 0x4a4f55); W(0.06, 0.12, 0.3, 0, -0.1, -0.15, 0x3b2a1e); break;
    default: W(0.08, 0.08, 0.08, 0, -0.05, 0, 0x8a7356);
  }
  return g;
}

// ---------- animation ----------
// state: {speed (m/s), mode: 'walk'|'run'|'sneak'|'idle'|'attack'|'dead'|'down'|'aim'|'bash'|'feed'|'sweep', atk (0..1), limp, hurt}
function animateFigure(f, dt, st) {
  const P = f.parts;
  const sp = st.speed || 0;
  f.phase += dt * (f.kind === 'rat' ? sp * 14 : f.kind === 'dog' ? sp * 3.2 : sp * 3.6 + (sp > 0 ? 1.2 : 0));
  const ph = f.phase, s = Math.sin(ph), c = Math.cos(ph);
  if (f.kind === 'rat') {
    P.body.position.y = 0.1 + Math.abs(s) * 0.02 * Math.min(1, sp);
    P.legs.forEach((l, k) => { l.rotation.x = Math.sin(ph + k * 1.6) * 0.8 * Math.min(1, sp); });
    P.tail.rotation.y = Math.sin(ph * 0.5) * 0.4; P.head.rotation.y = Math.sin(ph * 0.3) * 0.2;
    if (st.mode === 'dead') { f.root.rotation.z = Math.PI / 2; f.root.position.y = 0.08; }
    return;
  }
  if (f.kind === 'dog') {
    const amp = Math.min(1, sp / 2) * (sp > 3 ? 0.9 : 0.6);
    P.legs[0].rotation.x = s * amp; P.legs[3].rotation.x = s * amp; P.legs[1].rotation.x = -s * amp; P.legs[2].rotation.x = -s * amp;
    P.body.position.y = 0.5 + Math.abs(c) * 0.05 * amp;
    P.body.rotation.x = sp > 3 ? Math.sin(ph) * 0.08 : 0;
    P.tail.rotation.y = Math.sin(ph * (st.infected ? 0.3 : 2.5)) * (st.infected ? 0.2 : 0.6);
    P.head.rotation.x = st.mode === 'attack' ? -0.3 + Math.sin(st.atk * Math.PI) * 0.5 : st.infected ? 0.25 : 0;
    if (st.mode === 'dead') { f.root.rotation.z = Math.PI / 2; f.root.position.y = 0.15; }
    return;
  }
  const z = f.kind === 'walker' || f.kind === 'runner' || f.kind === 'bloater';
  let amp = Math.min(1, sp / 2.5) * (sp > 3.2 ? 1.0 : 0.65);
  if (st.mode === 'sneak') amp *= 0.6;
  const limp = st.limp || 0;
  // legs
  P.legL.rotation.x = s * amp * (1 - limp * 0.6); P.legR.rotation.x = -s * amp;
  P.kneeL.rotation.x = Math.max(0, -c) * amp * 0.9; P.kneeR.rotation.x = Math.max(0, c) * amp * 0.9;
  P.hips.position.y = 0.92 + Math.abs(c) * 0.04 * amp - (st.mode === 'sneak' ? 0.18 : 0) - limp * Math.max(0, s) * 0.06;
  P.hips.rotation.z = limp * Math.max(0, s) * 0.12;
  // torso lean
  let lean = 0;
  if (f.kind === 'walker') lean = 0.35 + Math.sin(ph * 0.5) * 0.05;
  else if (f.kind === 'runner') lean = 0.45 + (sp > 2 ? 0.15 : 0);
  else if (f.kind === 'bloater') lean = 0.1;
  else if (st.mode === 'run') lean = 0.18; else if (st.mode === 'sneak') lean = 0.35;
  P.torso.rotation.x = lean;
  P.torso.rotation.y = (f.kind === 'walker' ? Math.sin(ph * 0.5) * 0.12 : 0);
  P.head.rotation.z = f.kind === 'walker' ? Math.sin(ph * 0.33) * 0.25 : 0;
  P.head.rotation.x = z ? -lean * 0.6 : 0;
  // arms
  if (z) {
    const reach = f.kind === 'runner' ? 0.6 : f.kind === 'bloater' ? 0.5 : 1.25;
    let ra = -reach - lean + Math.sin(ph * 0.7) * 0.12, la = -reach - lean + Math.sin(ph * 0.7 + 1) * 0.12;
    if (f.kind === 'runner') { ra = -s * 1.1 * amp - 0.4; la = s * 1.1 * amp - 0.4; }
    if (st.mode === 'attack' || st.mode === 'bash') { const a = Math.sin(clamp(st.atk, 0, 1) * Math.PI); ra = -1.6 - lean + a * -0.4; la = -1.6 - lean + a * -0.4; P.torso.rotation.x = lean + a * 0.3; }
    if (st.mode === 'feed') { ra = -0.6; la = -0.6; P.torso.rotation.x = 1.0; P.hips.position.y = 0.5; P.legL.rotation.x = -1.4; P.legR.rotation.x = -1.4; P.kneeL.rotation.x = 2.2; P.kneeR.rotation.x = 2.2; }
    P.armR.rotation.x = ra; P.armL.rotation.x = la; P.armR.rotation.z = 0.1; P.armL.rotation.z = -0.1;
    P.elbowR.rotation.x = -0.2; P.elbowL.rotation.x = -0.25;
  } else {
    P.armL.rotation.x = -s * amp * 0.9; P.armR.rotation.x = s * amp * 0.9;
    P.armL.rotation.z = -0.06; P.armR.rotation.z = 0.06;
    P.elbowL.rotation.x = -0.25 - amp * 0.3; P.elbowR.rotation.x = -0.25 - amp * 0.3;
    if (st.mode === 'sweep') { P.armR.rotation.x = -0.6 + Math.sin(ph * 2) * 0.5; P.armL.rotation.x = -0.6 + Math.sin(ph * 2) * 0.5; P.torso.rotation.x = 0.3; }
    if (st.mode === 'panic') { P.armR.rotation.x = -2.6 + s * 0.3; P.armL.rotation.x = -2.6 - s * 0.3; }
    if (st.mode === 'cower') { P.armR.rotation.x = -2.0; P.armL.rotation.x = -2.0; P.torso.rotation.x = 0.7; P.hips.position.y = 0.55; P.kneeL.rotation.x = 1.8; P.kneeR.rotation.x = 1.8; P.legL.rotation.x = -1.2; P.legR.rotation.x = -1.2; }
    if (st.mode === 'aim') { P.armR.rotation.x = -1.5; P.armL.rotation.x = -1.4; P.armL.rotation.y = 0.5; P.elbowR.rotation.x = 0; P.elbowL.rotation.x = -0.3; }
    if (st.mode === 'attack') { // overhead-to-low swing
      const a = clamp(st.atk, 0, 1);
      const sw = a < 0.35 ? lerp(-0.3, -2.6, a / 0.35) : lerp(-2.6, -0.1, (a - 0.35) / 0.65);
      P.armR.rotation.x = sw; P.armR.rotation.z = 0.3; P.elbowR.rotation.x = -0.4; P.torso.rotation.y = a < 0.35 ? -0.3 * a / 0.35 : lerp(-0.3, 0.5, (a - 0.35) / 0.65);
      P.armL.rotation.x = sw * 0.5;
    }
    if (st.mode === 'shove') { const a = Math.sin(clamp(st.atk, 0, 1) * Math.PI); P.armR.rotation.x = -1.5 * a - 0.2; P.armL.rotation.x = -1.5 * a - 0.2; P.elbowR.rotation.x = -0.6 * (1 - a); P.elbowL.rotation.x = -0.6 * (1 - a); }
    if (st.mode === 'work') { P.armR.rotation.x = -1.2 + Math.sin(ph * 4 + st.t * 14) * 0.6; P.torso.rotation.x = 0.35; }
    if (st.carryLight) { P.armL.rotation.x = -1.1; P.elbowL.rotation.x = -0.2; }
  }
  if (st.hurt > 0) { P.torso.rotation.x -= st.hurt * 0.4; P.head.rotation.x -= st.hurt * 0.5; }
  if (st.mode === 'dead' || st.mode === 'down') {
    const t = clamp(st.deadT || 1, 0, 1);
    f.root.rotation.x = -Math.PI / 2 * (st.mode === 'down' ? Math.min(t, 1) : Math.min(1, t * 1.6)) * (st.fallBack ? -1 : 1);
    f.root.position.y = 0.12 * t;
    P.armR.rotation.x = -0.4; P.armL.rotation.x = -2.8; P.legL.rotation.x = 0.1; P.legR.rotation.x = -0.2; P.kneeL.rotation.x = 0.4; P.kneeR.rotation.x = 0.1;
    P.torso.rotation.x = 0; P.hips.position.y = 0.92; P.hips.rotation.z = 0;
  } else { f.root.rotation.x = 0; }
}

// remove a limb as a flying gib
function detachPart(f, name) {
  const P = f.parts; const map = { head: P.head, armL: P.elbowL, armR: P.elbowR };
  const p = map[name]; if (!p || f.missing[name]) return null;
  f.missing[name] = true;
  p.updateWorldMatrix(true, true);
  const gib = new THREE.Group();
  const m = new THREE.Matrix4().copy(p.matrixWorld);
  gib.applyMatrix4(m);
  for (const ch of [...p.children]) gib.add(ch);
  return gib;
}
