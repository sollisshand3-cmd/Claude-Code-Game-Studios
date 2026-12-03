// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do the president's decisions (economy, policy, doctrine, intelligence) visibly change how intelligent soldiers fight in a god-view ragdoll battle?
// Date: 2026-12-03
'use strict';
// art.js: every figure drawn in code (soldiers seen from above, uniforms, helmets, buildings,
// the desk, paper, stamps and pins), the small immediate-mode UI, and the procedural noise the
// map and terrain use.

const PAL = {
  ink: '#2a231d', inkSoft: '#4a3f33', paper: '#e8dcbc', paperDark: '#cbb98f', paperEdge: '#b7a378',
  wood: '#4b301d', woodDark: '#2e1d11', woodLight: '#6b4529',
  sea: '#8b9c9a', seaDark: '#6f8280',
  red: '#a3261c', green: '#3f6b35', gold: '#d9b45a', brass: '#c9a04a',
  mud: '#5a4733', mudDark: '#3b2f22', mudLight: '#7a6447', olive: '#5d5c38',
  smoke: '#8e8a83', fire: '#ffb347', flash: '#fff2c8', skin: '#c79f80', boot: '#2f241a',
  grass: '#6d7343', grassDark: '#4f5631', field: '#8a8450',
};
const NATIONS = {
  aster: { name: 'Republic of Aster', short: 'Aster', main: '#5d7894', dark: '#3c4f64', light: '#8ea7be', helmet: '#46596c', map: '#6f9ccb' },
  varn: { name: 'Varn Union', short: 'Varn', main: '#9a4a31', dark: '#64301f', light: '#c27a5c', helmet: '#53392b', map: '#b06a50' },
  olm: { name: 'Olm Confederacy', short: 'Olm', main: '#b2873a', dark: '#77592a', light: '#d7b46c', helmet: '#675732', map: '#c9a35a' },
  selk: { name: 'Selk Dominion', short: 'Selk', main: '#5b7a4a', dark: '#3a5030', light: '#8fa878', helmet: '#3f5534', map: '#8ea676' },
};
// ---- Procedural noise (deterministic; terrain, map and paper grain, never gameplay luck) ----
function hash2(x, y, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s = 0, oct = 3) {
  let t = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { t += a * vnoise(x * f, y * f, s + i * 17); n += a; a *= 0.5; f *= 2; }
  return t / n;
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;

// ---- Immediate-mode UI: regions drawn this frame are clickable next step -------------------
const UI = {
  regions: [], next: [], tips: [],
  reset() { this.regions = []; this.next = []; this.tips = []; },
  begin() { this.next = []; this.tips = []; },
  end() { this.regions = this.next; this.drawTip(); },
  hover(x, y, w, h) { return mouse.x >= x && mouse.x < x + w && mouse.y >= y && mouse.y < y + h; },
  region(x, y, w, h, action, tip) { if (action) this.next.push({ x, y, w, h, action }); if (tip) this.tip(x, y, w, h, tip); },
  tip(x, y, w, h, lines) { if (this.hover(x, y, w, h)) this.tips.push(Array.isArray(lines) ? lines : [lines]); },
  hitRegion(px, py) {
    for (let i = this.regions.length - 1; i >= 0; i--) {
      const r = this.regions[i];
      if (px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h) return r;
    }
    return null;
  },
  click() { // call from update: runs the clicked region's action
    if (!mouse.clicked) return false;
    const r = this.hitRegion(mouse.x, mouse.y);
    if (r) { r.action(); mouse.clicked = false; sfx.click(); return true; }
    return false;
  },
  button(x, y, w, h, label, action, hot = false, enabled = true, tip = null, size = 16) {
    const hv = enabled && this.hover(x, y, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 3, y + 4, w, h);
    ctx.fillStyle = !enabled ? '#c2b699' : hot ? '#f4e7c3' : hv ? '#efe2bf' : PAL.paper;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = hot ? PAL.red : PAL.ink; ctx.lineWidth = hot ? 2.5 : 1.5; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    text(label, x + w / 2, y + h / 2 + 1, size, enabled ? PAL.ink : '#4a4135', 'center', FONT, 'bold');
    this.region(x, y, w, h, enabled ? action : null, tip);
    return hv;
  },
  drawTip() {
    if (!this.tips.length) return;
    const lines = this.tips[this.tips.length - 1];
    ctx.font = `15px ${FONT}`;
    const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 24, h = lines.length * 20 + 14;
    let x = mouse.x + 16, y = mouse.y + 18;
    if (x + w > W - 6) x = mouse.x - w - 12;
    if (y + h > H - 6) y = mouse.y - h - 10;
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(x + 3, y + 4, w, h);
    ctx.fillStyle = '#f6edd2'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    lines.forEach((l, i) => text(l, x + 12, y + 17 + i * 20, 15, i === 0 ? PAL.ink : PAL.inkSoft, 'left', FONT, i === 0 ? 'bold' : ''));
  },
};

// ---- Paper, wood, stamps, pins -----------------------------------------------------------
let _grain = null, _wood = null;
function paperGrain() {
  if (_grain) return _grain;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), img = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const n = fbm(x / 9, y / 9, 3, 3) * 0.7 + hash2(x, y, 9) * 0.3;
    const i = (y * 128 + x) * 4;
    img.data[i] = 90; img.data[i + 1] = 70; img.data[i + 2] = 40; img.data[i + 3] = Math.floor(n * 34);
  }
  g.putImageData(img, 0, 0);
  _grain = ctx.createPattern(c, 'repeat');
  return _grain;
}
function woodCanvas() {
  if (_wood) return _wood;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#553521'); grd.addColorStop(1, '#3a2415');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { // grain lines
    const y0 = (i / 260) * H + hash2(i, 1) * 3;
    g.strokeStyle = `rgba(${hash2(i, 2) > 0.5 ? '25,14,7' : '120,80,48'},${0.12 + hash2(i, 3) * 0.18})`;
    g.lineWidth = 0.8 + hash2(i, 4) * 1.4;
    g.beginPath();
    for (let x = 0; x <= W; x += 16) { const y = y0 + Math.sin(x / 140 + i) * 2 + (fbm(x / 200, i / 9, 5) - 0.5) * 10; x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  for (let p = 0; p < 4; p++) { // plank seams
    const y = 180 * p + 90 + hash2(p, 5) * 20;
    g.fillStyle = 'rgba(15,8,3,0.5)'; g.fillRect(0, y, W, 2);
    g.fillStyle = 'rgba(140,95,60,0.18)'; g.fillRect(0, y + 2, W, 1);
  }
  for (let k = 0; k < 7; k++) { // knots
    const x = hash2(k, 6) * W, y = hash2(k, 7) * H;
    g.strokeStyle = 'rgba(20,10,4,0.25)';
    for (let r = 3; r < 14; r += 3) { g.beginPath(); g.ellipse(x, y, r * 2.2, r, 0, 0, Math.PI * 2); g.stroke(); }
  }
  _wood = c; return c;
}
function drawWood() { ctx.drawImage(woodCanvas(), 0, 0); }
function drawPaper(x, y, w, h, s = 1, tint = PAL.paper) {
  ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fillRect(x + 6, y + 8, w, h);
  ctx.fillStyle = tint; ctx.fillRect(x, y, w, h);
  ctx.save(); ctx.translate(hash2(s, 1) * 128, hash2(s, 2) * 128);
  ctx.fillStyle = paperGrain(); ctx.fillRect(x - hash2(s, 1) * 128, y - hash2(s, 2) * 128, w, h); ctx.restore();
  const e = ctx.createLinearGradient(x, y, x, y + h);
  e.addColorStop(0, 'rgba(120,90,50,0.10)'); e.addColorStop(0.5, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(120,90,50,0.16)');
  ctx.fillStyle = e; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PAL.paperEdge; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
function stamp(t, x, y, rot, color, size = 20) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = 0.82;
  ctx.font = `bold ${size}px ${FONT}`;
  const w = ctx.measureText(t).width + size * 0.9, h = size * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.lineWidth = 1; ctx.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8);
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, 0, 1);
  ctx.restore();
}
function pin(x, y, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x + 4, y + 1, 5, 2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#9a9a9a'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y - 10); ctx.stroke();
  ctx.fillStyle = color; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x - 3.5, y - 12.5, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(x - 5, y - 14, 1.6, 0, Math.PI * 2); ctx.fill();
}
function starShape(x, y, r, color, stroke = PAL.ink) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke();
}
function bar(x, y, w, h, v, color, back = 'rgba(60,45,30,0.25)') {
  ctx.fillStyle = back; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color; ctx.fillRect(x, y, w * clamp(v, 0, 1), h);
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  for (let i = 1; i < 10; i++) { ctx.fillStyle = 'rgba(42,35,29,0.25)'; ctx.fillRect(x + w * i / 10, y, 1, h); }
}

// ---- Soldiers seen from above: a pose in 3D joints, projected by the camera ------------------
// Local frame: f forward along the facing, s to the right, z up. A soldier stands 30 units tall.
function pose3(x, y, face, o = {}) {
  const st = o.stance || 'stand', ph = o.phase || 0, hold = o.hold || 'aim';
  const L = {};
  let hipZ = 15, neckF = 1, neckZ = 25, headF = 1.5, headZ = 29.5, hipF = 0;
  if (st === 'run') { neckF = 4; neckZ = 24; headF = 5.5; headZ = 28; }
  if (st === 'crouch') { hipF = -2; hipZ = 9; neckF = 2; neckZ = 19; headF = 3; headZ = 23; }
  if (st === 'prone') { hipF = -6; hipZ = 3; neckF = 6; neckZ = 4.5; headF = 10.5; headZ = 6; }
  L.hip = [hipF, 0, hipZ]; L.neck = [neckF, 0, neckZ]; L.head = [headF, 0, headZ];
  if (st === 'prone') {
    L.kL = [-13, -3, 2]; L.fL = [-20, -4, 1]; L.kR = [-13, 3, 2]; L.fR = [-20, 4, 1];
  } else if (st === 'crouch') {
    L.kL = [6, -3, 8]; L.fL = [5, -3, 0]; L.kR = [-1, 3, 1]; L.fR = [-7, 3, 0.5];
  } else {
    const stride = st === 'run' ? 9 : st === 'walk' ? 6 : 0, lift = st === 'run' ? 5 : 3;
    const s = Math.sin(ph), c = Math.cos(ph);
    L.fL = stride ? [stride * s, -3, Math.max(0, lift * c)] : [1.5, -3, 0];
    L.fR = stride ? [-stride * s, 3, Math.max(0, -lift * c)] : [-1.5, 3, 0];
    L.kL = [(L.fL[0] + hipF) / 2 + 2, -3, (L.fL[2] + hipZ) / 2 + 0.5];
    L.kR = [(L.fR[0] + hipF) / 2 + 2, 3, (L.fR[2] + hipZ) / 2 + 0.5];
  }
  const n = L.neck, chest = n[2] - 3.5;
  let gun = null;
  if (st === 'prone' && (hold === 'aim' || hold === 'carry')) {
    L.hR = [n[0] + 5, 2, 4]; L.eR = [n[0] + 1, 5, 3]; L.hL = [n[0] + 11, -1.5, 4.5]; L.eL = [n[0] + 7, -4, 2.5];
    gun = [[n[0] + 1, 2, 4.5], [n[0] + 21, -0.5, 5]];
  } else if (hold === 'aim') {
    const p = o.pitch || 0;
    L.hR = [n[0] + 5, 2, chest]; L.eR = [n[0] + 1, 5.5, chest - 2.5]; L.hL = [n[0] + 12, -0.5, chest + p * 4]; L.eL = [n[0] + 7, -3.5, chest - 3];
    gun = [[n[0] - 1, 2.5, chest + 0.5 - p * 2], [n[0] + 19, -0.5, chest + p * 10]];
  } else if (hold === 'carry') {
    L.hR = [3, 3, hipZ + 5]; L.eR = [-1, 5, hipZ + 7]; L.hL = [7, -2, chest + 1]; L.eL = [4, -5, chest - 3];
    gun = [[-1, 4, hipZ + 2], [11, -3, chest + 5]];
  } else if (hold === 'low') {
    L.hR = [3, 3, hipZ + 1]; L.eR = [0, 5, hipZ + 5]; L.hL = [8, -1, hipZ + 2]; L.eL = [4, -4, hipZ + 5];
    gun = [[-2, 3, hipZ + 3], [17, 0, hipZ - 3]];
  } else if (hold === 'binoc') {
    L.hR = [headF + 3.5, 1.5, headZ - 0.5]; L.eR = [n[0] + 3, 6, chest]; L.hL = [headF + 3.5, -1.5, headZ - 0.5]; L.eL = [n[0] + 3, -6, chest];
  } else if (hold === 'wrench') {
    const w = Math.sin(ph * 2) * 2;
    L.hR = [9, 2, 7 + w]; L.eR = [5, 5, chest - 5]; L.hL = [8, -2, 8]; L.eL = [5, -5, chest - 5];
  } else if (hold === 'throw') {
    L.hR = [-6, 4, headZ + 6]; L.eR = [-2, 6, headZ]; L.hL = [8, -3, chest]; L.eL = [4, -5, chest - 3];
  } else if (hold === 'point') {
    L.hR = [16, 3, chest + 4]; L.eR = [8, 4, chest + 2]; L.hL = [1, -4, hipZ + 3]; L.eL = [0, -5.5, chest - 4];
  } else { // none: arms swing at the sides
    const sw = st === 'walk' || st === 'run' ? Math.sin(ph) * 4 : 0;
    L.hR = [-sw, 5, hipZ + 1]; L.eR = [-sw / 2, 5.5, chest - 4]; L.hL = [sw, -5, hipZ + 1]; L.eL = [sw / 2, -5.5, chest - 4];
  }
  const ca = Math.cos(face), sa = Math.sin(face);
  const W3 = q => [x + q[0] * ca - q[1] * sa, y + q[0] * sa + q[1] * ca, q[2]];
  const J = [L.head, L.neck, L.hip, L.kL, L.fL, L.kR, L.fR, L.eL, L.hL, L.eR, L.hR].map(W3);
  return { J, gun: gun ? gun.map(W3) : null, face };
}

const UNIFORM = {
  tac: n => ({ body: n.main, limb: n.main, dark: n.dark }),
  tech: n => ({ body: '#6f6550', limb: n.main, dark: '#4c4434' }),
  psy: n => ({ body: '#4a4540', limb: '#3e3a35', dark: '#2c2925' }),
  cmd: n => ({ body: n.dark, limb: n.dark, dark: '#1f1a15' }),
};
function limb(a, b, w, c) {
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = w + 2.2 * VIEW.z; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
}
function chain(pts, w, c) {
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = w + 2.2 * VIEW.z; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
  ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
}
/** Draws a person from world joints. look: { nat, type, rank, alpha, ghost, hurt }; gun: two world points or null. */
function drawFigure(J, look, gun) {
  const z = VIEW.z, n = NATIONS[look.nat] || NATIONS.aster, u = UNIFORM[look.type || 'tac'](n);
  const P = J.map(j => [sx(j[0]), sy(j[1], j[2])]);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const legW = 3.6 * z, armW = 2.9 * z, bodyW = 7 * z;
  // legs and boots
  chain([P[2], P[3], P[4]], legW, u.limb); chain([P[2], P[5], P[6]], legW, u.limb);
  ctx.fillStyle = PAL.boot; for (const f of [P[4], P[6]]) { ctx.beginPath(); ctx.arc(f[0], f[1], 1.9 * z, 0, Math.PI * 2); ctx.fill(); }
  // pack on the back (Technical: a tool chest, Tactical: a roll, agents carry nothing)
  const bx = P[1][0] + (P[2][0] - P[1][0]) * 0.4, by = P[1][1] + (P[2][1] - P[1][1]) * 0.4;
  const back = [J[1][0] - J[0][0], J[1][1] - J[0][1]], bl = Math.hypot(back[0], back[1]) || 1;
  const ox = -Math.cos(look.face || 0) * 3 * z, oy = -Math.sin(look.face || 0) * 3 * z * FLAT;
  if (look.type === 'tech') { ctx.fillStyle = '#8a6a3a'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.fillRect(bx + ox - 3.5 * z, by + oy - 3 * z, 7 * z, 6 * z); ctx.strokeRect(bx + ox - 3.5 * z, by + oy - 3 * z, 7 * z, 6 * z); }
  else if (look.type === 'tac') { ctx.fillStyle = '#6b5a3a'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(bx + ox, by + oy, 3.2 * z, 2.4 * z, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  // torso: a coat for agents and commanders, tunic and webbing for the rest
  limb(P[2], P[1], bodyW, u.body);
  if (look.type === 'psy') limb(P[2], [P[2][0] + (P[2][0] - P[1][0]) * 0.35, P[2][1] + (P[2][1] - P[1][1]) * 0.35], bodyW * 0.95, u.body);
  if (look.type === 'cmd') { ctx.strokeStyle = PAL.gold; ctx.lineWidth = 1.6 * z; ctx.beginPath(); ctx.moveTo(P[1][0] - 2 * z, P[1][1]); ctx.lineTo(P[2][0] + 2 * z, P[2][1]); ctx.stroke(); }
  else if (look.type === 'tac') { ctx.strokeStyle = '#3a2e20'; ctx.lineWidth = 1.2 * z; ctx.beginPath(); ctx.moveTo((P[1][0] + P[2][0]) / 2 - 3 * z, (P[1][1] + P[2][1]) / 2); ctx.lineTo((P[1][0] + P[2][0]) / 2 + 3 * z, (P[1][1] + P[2][1]) / 2); ctx.stroke(); }
  // arms and the rifle
  chain([P[1], P[7], P[8]], armW, u.limb);
  if (gun) {
    const a = [sx(gun[0][0]), sy(gun[0][1], gun[0][2])], b = [sx(gun[1][0]), sy(gun[1][1], gun[1][2])];
    const m = [a[0] + (b[0] - a[0]) * 0.35, a[1] + (b[1] - a[1]) * 0.35];
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3.6 * z; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 2.2 * z; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(m[0], m[1]); ctx.stroke();
    ctx.strokeStyle = '#3b3b3b'; ctx.lineWidth = 1.6 * z; ctx.beginPath(); ctx.moveTo(m[0], m[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  chain([P[1], P[9], P[10]], armW, u.limb);
  ctx.fillStyle = PAL.skin; for (const h of [P[8], P[10]]) { ctx.beginPath(); ctx.arc(h[0], h[1], 1.4 * z, 0, Math.PI * 2); ctx.fill(); }
  if (look.type === 'tech' && look.hold === 'wrench') limb(P[10], [P[10][0] + 4 * z, P[10][1] - 1 * z], 1.5 * z, '#9a9a9a');
  if (look.type === 'cmd' && look.hold === 'binoc') { ctx.fillStyle = '#222'; ctx.fillRect((P[8][0] + P[10][0]) / 2 - 2.5 * z, (P[8][1] + P[10][1]) / 2 - 1.5 * z, 5 * z, 3 * z); }
  // head and headgear
  const hx = P[0][0], hy = P[0][1], r = 3.7 * z;
  ctx.fillStyle = PAL.skin; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  drawHeadgear(hx, hy - r * 0.35, r, look, n);
  // rank, above the head
  if (look.rank && look.mark !== false) {
    const ty = hy - r * 2.6;
    if (look.rank === 2) starShape(hx, ty, 3.4 * z, PAL.gold);
    else { ctx.strokeStyle = PAL.gold; ctx.lineWidth = 1.6 * z; ctx.beginPath(); ctx.moveTo(hx - 3 * z, ty - 1.5 * z); ctx.lineTo(hx, ty + 1.5 * z); ctx.lineTo(hx + 3 * z, ty - 1.5 * z); ctx.stroke(); }
  }
}
function drawHeadgear(x, y, r, look, n) {
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2;
  if (look.type === 'cmd') { // peaked cap with a gold band
    ctx.fillStyle = n.dark; ctx.beginPath(); ctx.ellipse(x, y - r * 0.2, r * 1.25, r * 0.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PAL.gold; ctx.fillRect(x - r * 1.1, y + r * 0.1, r * 2.2, r * 0.35);
    ctx.fillStyle = '#1d1a16'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.6, r * 0.9, r * 0.3, 0, 0, Math.PI); ctx.fill();
    return;
  }
  if (look.type === 'psy') { // a soft beret, tilted
    ctx.fillStyle = '#2f2b28'; ctx.beginPath(); ctx.ellipse(x + r * 0.25, y - r * 0.1, r * 1.15, r * 0.7, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    return;
  }
  ctx.fillStyle = n.helmet;
  if (look.nat === 'aster') { ctx.beginPath(); ctx.ellipse(x, y + r * 0.1, r * 1.6, r * 1.05, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y - r * 0.15, r * 0.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  else if (look.nat === 'varn') { ctx.beginPath(); ctx.ellipse(x, y, r * 1.2, r * 1.0, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - r * 0.8); ctx.lineTo(x, y - r * 2); ctx.stroke(); }
  else if (look.nat === 'olm') { ctx.beginPath(); ctx.rect(x - r * 0.95, y - r * 1.1, r * 1.9, r * 1.5); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#1d1a16'; ctx.fillRect(x - r * 1.1, y + r * 0.35, r * 2.2, r * 0.35); }
  else { ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r * 1.0, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - r * 0.9, y - r * 0.2); ctx.lineTo(x + r * 0.9, y - r * 0.2); ctx.stroke(); }
}
/** One whole soldier at a ground point, for menus and the map. */
function drawPerson(x, y, face, look, o) {
  const p = pose3(x, y, face, o);
  drawShadow(x, y, 8);
  drawFigure(p.J, Object.assign({ face, hold: o.hold }, look), p.gun);
}
/** Sets the camera so world (0,0,0) lands on screen (cx, cy) at this zoom, runs fn, restores. */
function withView(cx, cy, zoom, fn) {
  const old = { x: VIEW.x, y: VIEW.y, z: VIEW.z };
  VIEW.z = zoom; VIEW.x = (W / 2 - cx) / zoom; VIEW.y = (H / 2 - cy) / (FLAT * zoom);
  try { fn(); } finally { Object.assign(VIEW, old); }
}

// ---- Buildings on the world map: drawn small and oblique, ink outlined ----------------------
const BUILDINGS = {
  factory: { name: 'Factory', cost: 120, upkeep: 4, line: '+18 income, +1 Readiness a month' },
  farm: { name: 'Farmland', cost: 60, upkeep: 1, line: '+6 income, +1 Welfare, people grow faster' },
  barracks: { name: 'Barracks', cost: 90, upkeep: 5, line: 'Recruits here cost 25% less; +1 free recruit a month' },
  academy: { name: 'Military Academy', cost: 150, upkeep: 8, line: 'Allows commanders; recruits +4 IQ nationwide' },
  university: { name: 'University', cost: 140, upkeep: 8, line: '+2 Education a month; doctrine drifts to initiative' },
  radio: { name: 'Radio Station', cost: 100, upkeep: 5, line: '+1 Opinion a month; doctrine drifts to obedience' },
  intel: { name: 'Intelligence Bureau', cost: 110, upkeep: 6, line: '+1 spy a month, +2 Intelligence a month' },
  hospital: { name: 'Hospital', cost: 100, upkeep: 6, line: '+2 Welfare a month; brings back some of the fallen' },
  bank: { name: 'National Bank', cost: 160, upkeep: 3, line: '+8% income, halves bond interest' },
  fort: { name: 'Fortress Line', cost: 80, upkeep: 2, line: 'Battles here: deeper trenches, a bunker, wire' },
};
const BUILDING_KEYS = Object.keys(BUILDINGS);
function box(x, y, w, d, h, wall, roof) { // an oblique block: front wall, side wall, roof
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1;
  ctx.fillStyle = wall; ctx.fillRect(x - w / 2, y - h, w, h); ctx.strokeRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(x - w / 2, y - h); ctx.lineTo(x - w / 2 + d * 0.5, y - h - d * 0.6); ctx.lineTo(x + w / 2 + d * 0.5, y - h - d * 0.6); ctx.lineTo(x + w / 2, y - h); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.moveTo(x + w / 2, y - h); ctx.lineTo(x + w / 2 + d * 0.5, y - h - d * 0.6); ctx.lineTo(x + w / 2 + d * 0.5, y - d * 0.6); ctx.lineTo(x + w / 2, y); ctx.closePath(); ctx.fill(); ctx.stroke();
}
/** A building icon standing on (x, y), s is the scale (1 ≈ 24 px wide). t animates smoke and signals. */
function drawBuilding(kind, x, y, s, t = 0, tint) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(30,20,10,0.25)'; ctx.beginPath(); ctx.ellipse(2, 1, 15, 4, 0, 0, Math.PI * 2); ctx.fill();
  const wall = '#d8c8a0', roof = '#8a4f3a', grey = '#9a958a';
  switch (kind) {
    case 'factory':
      box(0, 0, 24, 10, 10, '#a89c86', '#6d665c');
      ctx.fillStyle = '#6d665c'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-12 + i * 8, -10); ctx.lineTo(-12 + i * 8 + 8, -17); ctx.lineTo(-12 + i * 8 + 8, -10); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#7a5040'; ctx.fillRect(7, -26, 4, 16); ctx.strokeRect(7, -26, 4, 16);
      for (let i = 0; i < 3; i++) { const k = (t * 0.6 + i / 3) % 1; ctx.fillStyle = `rgba(110,106,100,${0.5 * (1 - k)})`; ctx.beginPath(); ctx.arc(9 + k * 8, -28 - k * 14, 2.5 + k * 4, 0, Math.PI * 2); ctx.fill(); }
      break;
    case 'farm':
      ctx.fillStyle = '#b8a35a'; ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(-4, -8); ctx.lineTo(16, -8); ctx.lineTo(6, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#8a7a3a'; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-16 + i * 5, 0 - i * 0); ctx.lineTo(-4 + i * 5, -8); ctx.stroke(); }
      box(-8, -2, 9, 6, 7, '#9a3a2a', '#5a2a20');
      break;
    case 'barracks':
      box(0, 0, 26, 9, 7, '#8c8a6a', '#5d5c38');
      ctx.strokeStyle = PAL.ink; ctx.beginPath(); ctx.moveTo(11, -7); ctx.lineTo(11, -26); ctx.stroke();
      ctx.fillStyle = tint || PAL.red; ctx.beginPath(); ctx.moveTo(11, -26); ctx.lineTo(19 + Math.sin(t * 4) * 1.5, -23); ctx.lineTo(11, -20); ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    case 'academy':
      box(0, 0, 24, 8, 11, wall, '#7a6a55');
      ctx.fillStyle = '#7a6a55'; ctx.beginPath(); ctx.moveTo(-13, -11); ctx.lineTo(0, -19); ctx.lineTo(13, -11); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#efe6cc'; for (let i = 0; i < 4; i++) { ctx.fillRect(-10 + i * 6, -10, 2.4, 10); ctx.strokeRect(-10 + i * 6, -10, 2.4, 10); }
      break;
    case 'university':
      box(0, 0, 24, 8, 10, wall, '#7a6a55');
      ctx.fillStyle = '#6d8a8a'; ctx.beginPath(); ctx.arc(0, -10, 8, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(0, -23); ctx.stroke();
      break;
    case 'radio':
      box(-6, 0, 10, 6, 6, wall, roof);
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(9, -30); ctx.lineTo(14, 0); ctx.moveTo(5.5, -10); ctx.lineTo(12.5, -10); ctx.moveTo(7, -20); ctx.lineTo(11, -20); ctx.stroke();
      for (let i = 0; i < 2; i++) { const k = (t + i / 2) % 1; ctx.strokeStyle = `rgba(42,35,29,${1 - k})`; ctx.beginPath(); ctx.arc(9, -30, 4 + k * 10, -2.4, -0.7); ctx.stroke(); }
      break;
    case 'intel':
      box(0, 0, 18, 8, 13, '#8f8a80', '#55504a');
      ctx.fillStyle = '#2a2622'; for (let i = 0; i < 3; i++) ctx.fillRect(-7 + i * 5, -10, 3, 3);
      ctx.strokeStyle = PAL.ink; ctx.beginPath(); ctx.moveTo(4, -18); ctx.lineTo(4, -27); ctx.moveTo(1, -25); ctx.lineTo(7, -25); ctx.stroke();
      ctx.fillStyle = PAL.paper; ctx.beginPath(); ctx.ellipse(-4, -5, 4, 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(-4, -5, 1.2, 0, Math.PI * 2); ctx.fill();
      break;
    case 'hospital':
      box(0, 0, 22, 8, 10, '#ece4d0', '#9a958a');
      ctx.fillStyle = PAL.red; ctx.fillRect(-2, -8, 4, 7); ctx.fillRect(-5, -6, 10, 3);
      break;
    case 'bank':
      box(0, 0, 22, 8, 10, '#d4cbb5', '#6d665c');
      ctx.fillStyle = '#6d665c'; ctx.beginPath(); ctx.moveTo(-12, -10); ctx.lineTo(0, -16); ctx.lineTo(12, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = PAL.gold; ctx.beginPath(); ctx.arc(0, -5, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      break;
    case 'fort':
      ctx.fillStyle = grey; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-10, -8); ctx.lineTo(10, -8); ctx.lineTo(14, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#222'; ctx.fillRect(-6, -6, 12, 2.5);
      ctx.fillStyle = '#c9b88a'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(-14 + i * 4, 1, 2.6, 1.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      break;
    case 'capital':
      box(-9, 0, 9, 6, 9, wall, roof); box(10, 0, 9, 6, 8, wall, roof);
      box(0, 2, 14, 8, 14, '#e6dcc0', '#7a6a55');
      ctx.fillStyle = '#7a8a8a'; ctx.beginPath(); ctx.arc(0, -12, 7, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -19); ctx.lineTo(0, -32); ctx.stroke();
      ctx.fillStyle = tint || PAL.red; ctx.beginPath(); ctx.moveTo(0, -32); ctx.lineTo(9 + Math.sin(t * 4), -29); ctx.lineTo(0, -26); ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    case 'city':
      box(-9, 0, 9, 6, 11, wall, roof); box(2, 2, 10, 6, 15, '#cdbf9c', '#6d5a48'); box(12, 0, 7, 5, 8, wall, roof);
      break;
    case 'town':
      box(-6, 0, 8, 5, 7, wall, roof); box(5, 1, 8, 5, 6, '#cdbf9c', roof);
      break;
  }
  ctx.restore();
}

// ---- Scenes drawn here ----------------------------------------------------------------------
function drawFiguresScene(t) {
  clear('#8d8676');
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#7f7a70'); g.addColorStop(1, '#a9a089'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  text('THE PEOPLE: four nations, four kinds of soldier, three ranks', W / 2, 26, 22, PAL.ink, 'center', SERIF, 'bold');
  const nats = ['aster', 'varn', 'olm', 'selk'];
  const cols = [
    { type: 'tac', o: { stance: 'stand', hold: 'aim' }, label: 'Tactical' },
    { type: 'tac', o: { stance: 'run', hold: 'carry', phase: 1.2 }, label: 'Tactical, running' },
    { type: 'tech', o: { stance: 'crouch', hold: 'wrench', phase: 0.6 }, label: 'Technical' },
    { type: 'psy', o: { stance: 'walk', hold: 'none', phase: 2 }, label: 'Psych & Intel' },
    { type: 'cmd', o: { stance: 'stand', hold: 'binoc' }, label: 'Commander' },
    { type: 'tac', o: { stance: 'prone', hold: 'aim' }, label: 'Tactical, prone' },
  ];
  cols.forEach((c, i) => text(c.label, 170 + i * 175, 52, 14, PAL.ink, 'center', FONT, 'bold'));
  nats.forEach((nat, r) => {
    const y = 128 + r * 100;
    text(NATIONS[nat].short, 40, y - 14, 15, PAL.ink, 'left', SERIF, 'bold');
    ctx.fillStyle = 'rgba(80,70,50,0.25)'; ctx.fillRect(90, y + 8, W - 120, 3);
    cols.forEach((c, i) => withView(170 + i * 175, y, 2, () => drawPerson(0, 0, -0.35, { nat, type: c.type, rank: (r + i) % 3 }, c.o)));
  });
  text('Buildings', 40, 560, 15, PAL.ink, 'left', SERIF, 'bold');
  ['capital', 'city', 'town', ...BUILDING_KEYS].forEach((k, i) => {
    const x = 70 + (i % 13) * 92, y = 625;
    drawBuilding(k, x, y, 1.5, t, NATIONS.aster.main);
    text(k === 'capital' ? 'Capital' : k === 'city' ? 'City' : k === 'town' ? 'Town' : BUILDINGS[k].name.split(' ').pop(), x, y + 22, 12, PAL.ink);
  });
  text('Gold chevron = Veteran · gold star = Elite · peaked cap = Commander · beret = agent', W / 2, 690, 14, PAL.inkSoft);
}
function drawTitleScreen(sel, t) {
  drawWood();
  drawPaper(250, 34, 780, 372, 11);
  text('REPUBLIC OF ASTER · OFFICE OF THE PRESIDENT · 1941', 640, 66, 15, PAL.inkSoft);
  ctx.fillStyle = PAL.ink; ctx.fillRect(290, 84, 700, 2);
  text('WAR PRESIDENT', 640, 132, 58, PAL.ink, 'center', SERIF, 'bold');
  stamp('TOP SECRET', 945, 104, -0.2, 'rgba(163,38,28,0.85)', 16);
  text('Balance the books. Sign the decrees. Lead soldiers who think.', 640, 180, 17, PAL.inkSoft);
  // a god-view vignette: a commander's aura and a squad in formation, a field gun behind
  ctx.save(); ctx.beginPath(); ctx.rect(290, 204, 700, 182); ctx.clip();
  ctx.fillStyle = '#6d7343'; ctx.fillRect(290, 204, 700, 182);
  for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(${hash2(i, 1) > 0.5 ? '90,80,50' : '120,128,80'},0.35)`; ctx.beginPath(); ctx.ellipse(290 + hash2(i, 2) * 700, 204 + hash2(i, 3) * 182, 10 + hash2(i, 4) * 30, 5 + hash2(i, 5) * 12, 0, 0, Math.PI * 2); ctx.fill(); }
  withView(560, 300, 1.15, () => {
    ctx.strokeStyle = 'rgba(217,180,90,0.9)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(sx(0), sy(0), 120 * VIEW.z, 120 * VIEW.z * FLAT, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    const sq = [[-50, -60], [-30, -25], [-55, 10], [-28, 45], [-48, 75], [30, -50], [40, 30]];
    const items = [{ x: 0, y: 0, f: () => drawPerson(0, 0, 0.1, { nat: 'aster', type: 'cmd', rank: 2 }, { hold: 'binoc' }) }];
    sq.forEach(([x, y], i) => items.push({ x, y, f: () => drawPerson(x + 20, y, 0.05, { nat: 'aster', type: i > 4 ? 'tech' : 'tac', rank: i % 3 }, i > 4 ? { stance: 'crouch', hold: 'wrench', phase: t * 3 + i } : { stance: 'walk', hold: 'carry', phase: t * 6 + i }) }));
    items.sort((a, b) => a.y - b.y).forEach(it => it.f());
    for (const [x, y] of [[190, -40], [210, 20], [200, 70]]) drawPerson(x, y, Math.PI, { nat: 'varn', type: 'tac', rank: 0 }, { stance: 'crouch', hold: 'aim' });
  });
  ctx.restore();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5; ctx.strokeRect(290.5, 204.5, 700, 182);
}
