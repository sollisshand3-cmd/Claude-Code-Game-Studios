// PROTOTYPE - NOT FOR PRODUCTION
// Question: Adakah keputusan presiden (dasar dan risikan) terasa mengubah pertempuran ragdoll, dan adakah pertempuran tu seronok ditonton dan dikawal?
// Date: 2026-12-03
'use strict';
// art.js: every figure drawn in code (soldiers, weapons, helmets, the desk, paper, stamps and
// pins), the small immediate-mode UI, and the procedural noise the map and terrain use.

const PAL = {
  ink: '#2a231d', inkSoft: '#4a3f33', paper: '#e8dcbc', paperDark: '#cbb98f', paperEdge: '#b7a378',
  wood: '#4b301d', woodDark: '#2e1d11', woodLight: '#6b4529',
  sea: '#8b9c9a', seaDark: '#6f8280',
  red: '#a3261c', green: '#3f6b35', gold: '#d9b45a', brass: '#c9a04a',
  mud: '#5a4733', mudDark: '#3b2f22', mudLight: '#7a6447', olive: '#5d5c38',
  smoke: '#8e8a83', fire: '#ffb347', flash: '#fff2c8', skin: '#c79f80', boot: '#2f241a',
  sky1: '#7f7a70', sky2: '#c4b89c',
};
const NATIONS = {
  aster: { name: 'Republik Aster', short: 'Aster', main: '#5d7894', dark: '#3c4f64', light: '#8ea7be', helmet: '#46596c', map: '#7f97ad' },
  varn: { name: 'Kesatuan Varn', short: 'Varn', main: '#9a4a31', dark: '#64301f', light: '#c27a5c', helmet: '#53392b', map: '#b06a50' },
  olm: { name: 'Konfederasi Olm', short: 'Olm', main: '#b2873a', dark: '#77592a', light: '#d7b46c', helmet: '#675732', map: '#c9a35a' },
};
const TYPE_NAMES = { rifle: 'Rifleman', mg: 'Machine Gunner', mortar: 'Mortar' };
const TYPE_MS = { rifle: 'Senapang', mg: 'Mesingan', mortar: 'Mortar' };
const RANK_NAMES = ['Rekrut', 'Veteran', 'Elit'];
const RANK_SHORT = ['Pbt.', 'Kpl.', 'Sjn.'];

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

// ---- Soldiers: a pose in joints, drawn as limbs with an ink outline -------------------------
// Local frame: facing right, x forward, y down, ground at 0. pose() returns world joints.
function ik2(ax, ay, bx, by, l1, l2, bend) {
  const dx = bx - ax, dy = by - ay; let d = Math.hypot(dx, dy);
  if (d >= l1 + l2 - 0.01) { const k = l1 / (l1 + l2); return [ax + dx * k, ay + dy * k]; }
  d = Math.max(d, 0.01);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const mx = ax + dx * a / d, my = ay + dy * a / d;
  return [mx - dy / d * h * bend, my + dx / d * h * bend];
}
const GUN_LEN = { rifle: 34, mg: 31, mortar: 0 };
function pose(x, y, dir, o) {
  const st = o.stance || 'stand', ph = o.phase || 0;
  let hip, neck, head, fF, fB, kF = null, kB = null;
  if (st === 'prone') {
    hip = [-9, -4]; neck = [9, -6]; head = [16, -9]; kF = [-21, -4]; fF = [-32, -2]; kB = [-20, -2]; fB = [-31, -1];
  } else if (st === 'crouch') {
    const low = o.duck ? 5 : 0;
    hip = [-3, -15]; neck = [2, -33 + low]; head = [4 + low * 0.4, -40 + low * 1.3]; fF = [9, 0]; fB = [-13, -1]; kB = [-1, -1];
  } else {
    let stride = 0, lift = 0, lean = 0;
    if (st === 'walk') { stride = 7; lift = 3; lean = 2; }
    if (st === 'run') { stride = 11; lift = 5; lean = 6; }
    const s = Math.sin(ph), c = Math.cos(ph), b = stride ? Math.abs(s) * 1.2 : 0;
    hip = [0, -26 + b];
    fF = stride ? [stride * s, -Math.max(0, lift * c)] : [5, 0];
    fB = stride ? [-stride * s, -Math.max(0, -lift * c)] : [-5, 0];
    neck = [1 + lean, -44 + b]; head = [2 + lean * 1.15, -51 + b];
  }
  if (!kF) kF = ik2(hip[0], hip[1], fF[0], fF[1], 13, 13, -1);
  if (!kB) kB = ik2(hip[0], hip[1], fB[0], fB[1], 13, 13, -1);
  const sh = [neck[0], neck[1] + 3];
  let hF, hB, gA = null, gB = null, tube = null, grenade = null;
  const hold = o.hold || 'aim', len = GUN_LEN[o.type || 'rifle'];
  if (hold === 'aim' && len) {
    const a = o.aim || 0, d = [Math.cos(a), Math.sin(a)], R = [sh[0] - 2, sh[1] + 1];
    hB = [R[0] + d[0] * 5, R[1] + d[1] * 5 + 1.5]; hF = [R[0] + d[0] * 16, R[1] + d[1] * 16 + 1];
    gA = [R[0] - d[0] * 4, R[1] - d[1] * 4]; gB = [R[0] + d[0] * (len - 4), R[1] + d[1] * (len - 4)];
  } else if (hold === 'mg') {
    const a = o.aim || 0, d = [Math.cos(a), Math.sin(a)], R = [neck[0] + 4, neck[1] - 1];
    hB = [R[0] + d[0] * 2, R[1] + d[1] * 2 + 1]; hF = [R[0] + d[0] * 7, R[1] + d[1] * 7 + 2];
    gA = [R[0] - d[0] * 2, R[1] - d[1] * 2]; gB = [R[0] + d[0] * 30, R[1] + d[1] * 30];
  } else if (hold === 'mortar') {
    const base = [20, 0], top = [32, -21];
    tube = { base, top };
    const drop = o.fire ? Math.max(0, 1 - o.fire) : 0;
    hF = [top[0] - 2, top[1] - 3 - drop * 4]; hB = [24, -12];
  } else if (hold === 'throw') {
    const t = o.throwT || 0;
    hF = t < 0.45 ? [-10, -56 + (st === 'crouch' ? 10 : 0)] : [17, -46 + (st === 'crouch' ? 10 : 0)];
    if (t < 0.55) grenade = hF;
    if (len) { const a = 0.7, d = [Math.cos(a), Math.sin(a)], R = [sh[0] - 1, sh[1] + 9]; hB = [R[0] + d[0] * 4, R[1] + d[1] * 4]; gA = [R[0] - d[0] * 8, R[1] - d[1] * 8]; gB = [R[0] + d[0] * (len - 8), R[1] + d[1] * (len - 8)]; }
    else hB = [sh[0] - 4, sh[1] + 18];
  } else if (len && (hold === 'carry' || hold === 'low')) {
    const a = hold === 'carry' ? -0.95 : 0.55, d = [Math.cos(a), Math.sin(a)], R = [sh[0] + 1, sh[1] + 11];
    hB = [R[0] + d[0] * 3, R[1] + d[1] * 3]; hF = [R[0] + d[0] * 13, R[1] + d[1] * 13];
    gA = [R[0] - d[0] * 7, R[1] - d[1] * 7]; gB = [R[0] + d[0] * (len - 7), R[1] + d[1] * (len - 7)];
  } else { // empty hands swing: mortar crews on the move
    const s = Math.sin(ph) * (st === 'stand' ? 1 : 7);
    hF = [sh[0] + 3 + s, sh[1] + 19]; hB = [sh[0] - 3 - s, sh[1] + 19];
    if (st === 'prone') { hF = [neck[0] + 8, neck[1] + 3]; hB = [neck[0] + 6, neck[1] + 4]; }
  }
  const eF = ik2(sh[0], sh[1], hF[0], hF[1], 10, 10, 1), eB = ik2(sh[0], sh[1], hB[0], hB[1], 10, 10, 1);
  const Wp = p => p && { x: x + p[0] * dir, y: y + p[1] };
  return {
    head: Wp(head), neck: Wp(neck), hip: Wp(hip), kF: Wp(kF), fF: Wp(fF), kB: Wp(kB), fB: Wp(fB),
    eF: Wp(eF), hF: Wp(hF), eB: Wp(eB), hB: Wp(hB), gA: Wp(gA), gB: Wp(gB),
    tube: tube && { base: Wp(tube.base), top: Wp(tube.top) }, grenade: Wp(grenade),
    face: dir, stance: st, mgDeployed: hold === 'mg',
  };
}
function strokePath(pts, w, col) {
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = w + 2.4; ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
}
function drawHelmet(nat, hx, hy, ang, face) {
  const N = NATIONS[nat];
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang); ctx.scale(face, 1);
  ctx.fillStyle = N.helmet; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (nat === 'aster') { // round dome, wide flat brim
    ctx.arc(0, -1.5, 6, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-9, -1); ctx.lineTo(9, -1); ctx.lineWidth = 2.6; ctx.strokeStyle = PAL.ink; ctx.stroke();
    ctx.lineWidth = 1.4; ctx.strokeStyle = N.helmet; ctx.stroke();
  } else if (nat === 'varn') { // tall angular shell, flared neck guard, short crest
    ctx.moveTo(-7, 2); ctx.lineTo(-6.5, -3); ctx.lineTo(-4, -8); ctx.lineTo(3, -8.5); ctx.lineTo(6, -4); ctx.lineTo(6.5, -1);
    ctx.lineTo(2.5, -1.5); ctx.lineTo(-3, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1, -8.5); ctx.lineTo(-0.5, -12.5); ctx.lineTo(1.5, -8.5); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else { // olm: soft flat-topped cap, long visor, goggle band
    ctx.moveTo(-5.5, -1); ctx.lineTo(-5, -8.5); ctx.lineTo(4.5, -8); ctx.lineTo(5, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(10, -0.5); ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = '#9fb3a8'; ctx.fillRect(0.5, -6.5, 4.5, 2.4); ctx.lineWidth = 0.8; ctx.strokeRect(0.5, -6.5, 4.5, 2.4);
  }
  ctx.restore();
}
function drawGun(type, a, b) {
  if (!a || !b) return;
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  if (type === 'mg') {
    const m = { x: a.x + ux * L * 0.62, y: a.y + uy * L * 0.62 };
    strokePath([a, m], 4.6, '#2c2b28');
    strokePath([m, b], 2.2, '#3a3934');
    ctx.fillStyle = '#6d6a60'; for (let i = 1; i < 5; i++) ctx.fillRect(a.x + ux * (L * 0.3 + i * 3) - 0.8, a.y + uy * (L * 0.3 + i * 3) - 0.8, 1.6, 1.6);
    ctx.fillStyle = PAL.brass; for (let i = 0; i < 4; i++) ctx.fillRect(a.x + ux * 8 - uy * (3 + i * 2.4) - 1, a.y + uy * 8 + ux * (3 + i * 2.4), 2, 1.6);
  } else {
    const m = { x: a.x + ux * L * 0.55, y: a.y + uy * L * 0.55 };
    strokePath([a, m], 3.2, '#5c3c22');
    strokePath([m, b], 1.8, '#2d2d2b');
  }
}
// J: joints from pose() or a ragdoll. opt: { dead, alpha, scale }
function drawSoldier(J, nat, type, rank, opt = {}) {
  const N = NATIONS[nat], face = J.face || 1;
  ctx.save();
  if (opt.alpha !== undefined) ctx.globalAlpha = opt.alpha;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const sh = { x: J.neck.x + (J.hip.x - J.neck.x) * 0.12, y: J.neck.y + (J.hip.y - J.neck.y) * 0.12 };
  if (J.tube) { // deployed mortar on its baseplate
    ctx.fillStyle = '#3d3b33'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(J.tube.base.x, J.tube.base.y - 1, 8, 2.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    strokePath([J.tube.base, J.tube.top], 5, '#45443a');
    const mid = { x: (J.tube.base.x + J.tube.top.x) / 2, y: (J.tube.base.y + J.tube.top.y) / 2 };
    strokePath([mid, { x: mid.x + 8 * face, y: J.tube.base.y }], 1.4, '#3a3934');
  }
  strokePath([sh, J.eB, J.hB], 4.2, N.dark);                     // back arm
  strokePath([J.hip, J.kB, J.fB], 5.2, N.dark);                  // back leg
  strokePath([J.fB, { x: J.fB.x + 4 * face, y: J.fB.y }], 4, PAL.boot);
  // the pack on the back says the role from far away
  const tx = J.neck.x - J.hip.x, ty = J.neck.y - J.hip.y, tl = Math.hypot(tx, ty) || 1;
  const bx = (ty / tl) * face, by = (-tx / tl) * face; // toward the back
  const px = J.hip.x + tx * 0.6 + bx * 6, py = J.hip.y + ty * 0.6 + by * 6, ang = Math.atan2(ty, tx) + Math.PI / 2;
  ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2;
  if (type === 'mg') { ctx.fillStyle = '#4a4636'; ctx.fillRect(-6, -8, 12, 15); ctx.strokeRect(-6, -8, 12, 15); ctx.fillStyle = PAL.brass; ctx.fillRect(-4, -6, 8, 2); }
  else if (type === 'mortar') {
    ctx.fillStyle = '#4c4a3e'; ctx.beginPath(); ctx.ellipse(0, 2, 5, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (!J.tube && !opt.dead) { ctx.fillStyle = '#3d3c35'; ctx.fillRect(-2.5, -16, 5, 24); ctx.strokeRect(-2.5, -16, 5, 24); }
  } else { ctx.fillStyle = '#5a5236'; ctx.fillRect(-4, -5, 8, 10); ctx.strokeRect(-4, -5, 8, 10); }
  ctx.restore();
  strokePath([J.neck, J.hip], 9.5, N.main);                      // torso
  ctx.strokeStyle = 'rgba(30,22,15,0.55)'; ctx.lineWidth = 1.6;  // webbing and belt
  ctx.beginPath(); ctx.moveTo(J.neck.x - bx * 3, J.neck.y - by * 3); ctx.lineTo(J.hip.x + bx * 3, J.hip.y + by * 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(J.hip.x + tx / tl * 2 - bx * 5, J.hip.y + ty / tl * 2 - by * 5); ctx.lineTo(J.hip.x + tx / tl * 2 + bx * 5, J.hip.y + ty / tl * 2 + by * 5); ctx.lineWidth = 2.4; ctx.stroke();
  strokePath([J.hip, J.kF, J.fF], 5.4, N.main);                  // front leg
  strokePath([J.fF, { x: J.fF.x + 4 * face, y: J.fF.y }], 4, PAL.boot);
  // head and helmet
  ctx.fillStyle = PAL.skin; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(J.head.x, J.head.y, 4.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const hang = Math.atan2(J.head.y - J.neck.y, J.head.x - J.neck.x) + Math.PI / 2;
  drawHelmet(nat, J.head.x, J.head.y, hang, face);
  if (!opt.dead) drawGun(type, J.gA, J.gB);
  if (J.grenade) { ctx.fillStyle = '#3b3a30'; ctx.beginPath(); ctx.ellipse(J.grenade.x, J.grenade.y, 2.6, 3.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  strokePath([sh, J.eF, J.hF], 4.4, N.main);                     // front arm
  if (rank > 0 && J.eF) { // chevrons on the sleeve; Elit adds a star on the chest
    const mx = (sh.x + J.eF.x) / 2, my = (sh.y + J.eF.y) / 2;
    ctx.strokeStyle = '#ecd383'; ctx.lineWidth = 1.3;
    for (let i = 0; i < rank; i++) { ctx.beginPath(); ctx.moveTo(mx - 2.5, my - 1 + i * 2.6); ctx.lineTo(mx, my + 1 + i * 2.6); ctx.lineTo(mx + 2.5, my - 1 + i * 2.6); ctx.stroke(); }
    if (rank >= 2) starShape(J.neck.x + (J.hip.x - J.neck.x) * 0.3 - bx * 3, J.neck.y + (J.hip.y - J.neck.y) * 0.3 - by * 3, 3, PAL.gold);
  }
  ctx.restore();
}

// ---- The figures scene: every unit kind, each nation, its name under it -------------------
function drawFiguresScene(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, PAL.sky1); g.addColorStop(1, PAL.sky2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  text('UNIT — setiap jenis dengan siluet sendiri', W / 2, 36, 26, PAL.ink, 'center', SERIF, 'bold');
  const types = ['rifle', 'mg', 'mortar'], nats = ['aster', 'varn', 'olm'];
  nats.forEach((nat, r) => {
    const gy = 210 + r * 190;
    ctx.fillStyle = PAL.mud; ctx.fillRect(40, gy, W - 80, 14); ctx.fillStyle = PAL.mudDark; ctx.fillRect(40, gy + 14, W - 80, 4);
    text(NATIONS[nat].name, 60, gy - 120, 20, PAL.ink, 'left', SERIF, 'bold');
    types.forEach((type, c) => {
      const x = 260 + c * 380, rank = (r + c) % 3;
      const o = type === 'rifle' ? { stance: 'stand', hold: 'aim', aim: -0.05, type }
        : type === 'mg' ? { stance: 'prone', hold: 'mg', aim: 0, type } : { stance: 'crouch', hold: 'mortar', type };
      ctx.save(); ctx.translate(x, gy); ctx.scale(1.8, 1.8);
      drawSoldier(pose(0, 0, 1, o), nat, type, rank);
      ctx.restore();
      text(`${TYPE_NAMES[type]} (${TYPE_MS[type]}) · ${RANK_NAMES[rank]}`, x, gy + 40, 16, PAL.ink);
    });
  });
}

// ---- Title screen ---------------------------------------------------------------------------
function drawTitleScreen(mode, t) {
  drawWood();
  drawPaper(W / 2 - 360, 40, 720, 360, 11);
  text('REPUBLIK ASTER · PEJABAT PRESIDEN · 1941', W / 2, 74, 16, PAL.inkSoft);
  ctx.fillStyle = PAL.ink; ctx.fillRect(W / 2 - 320, 92, 640, 1.5);
  text('PRESIDEN PERANG', W / 2, 150, 62, PAL.ink, 'center', SERIF, 'bold');
  text('Tandatangan dasar. Hantar perisik. Pimpin askar anda.', W / 2, 200, 18, PAL.inkSoft);
  stamp('SULIT', W / 2 + 250, 118, -0.22, PAL.red, 22);
  // a strip of the front: soldiers bounding forward under a smoke sky
  const sx = W / 2 - 320, sy = 230, sw = 640, sh = 150;
  ctx.save(); ctx.beginPath(); ctx.rect(sx, sy, sw, sh); ctx.clip();
  const g = ctx.createLinearGradient(0, sy, 0, sy + sh); g.addColorStop(0, '#8f877a'); g.addColorStop(1, '#c2b496');
  ctx.fillStyle = g; ctx.fillRect(sx, sy, sw, sh);
  ctx.fillStyle = 'rgba(70,64,58,0.5)';
  for (let i = 0; i < 5; i++) { const px = sx + 80 + i * 130, py = sy + 60; ctx.beginPath(); ctx.ellipse(px, py, 50, 30, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = PAL.mud; ctx.beginPath(); ctx.moveTo(sx, sy + sh);
  for (let x = 0; x <= sw; x += 10) ctx.lineTo(sx + x, sy + 118 + Math.sin(x / 50) * 4);
  ctx.lineTo(sx + sw, sy + sh); ctx.fill();
  for (let i = 0; i < 6; i++) {
    const x = sx + 70 + i * 72, ph = t * 7 + i * 1.7, st = i % 2 ? 'run' : 'crouch';
    ctx.save(); ctx.translate(x, sy + 120 + Math.sin(i) * 2); ctx.scale(1.2, 1.2);
    drawSoldier(pose(0, 0, 1, { stance: st, phase: ph, hold: st === 'run' ? 'carry' : 'aim', aim: -0.08, type: 'rifle' }), 'aster', 'rifle', i % 3);
    ctx.restore();
  }
  for (let i = 0; i < 3; i++) {
    const x = sx + 520 + i * 40;
    ctx.save(); ctx.translate(x, sy + 118); ctx.scale(1.2, 1.2);
    drawSoldier(pose(0, 0, -1, { stance: 'crouch', hold: 'aim', aim: -0.05, type: i === 1 ? 'mg' : 'rifle' }), 'varn', i === 1 ? 'mg' : 'rifle', 1);
    ctx.restore();
  }
  ctx.restore();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5; ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);
}
