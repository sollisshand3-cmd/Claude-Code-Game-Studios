// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do the president's decisions (economy, policy, doctrine, intelligence) visibly change how intelligent soldiers fight in a god-view ragdoll battle?
// Date: 2026-12-03
'use strict';
// physics.js: the god-view camera (x and y on the ground, z up, seen from above at an angle),
// verlet ragdolls in three dimensions, dropped props, and the particles of a battlefield.

// ---- Camera: ground y is foreshortened, height lifts things up the screen -------------------
const FLAT = 0.72;
const VIEW = { x: 0, y: 0, z: 1 };
function sx(x) { return (x - VIEW.x) * VIEW.z + W / 2; }
function sy(y, z = 0) { return ((y - VIEW.y) * FLAT - z) * VIEW.z + H / 2; }
function toWorld(px, py) { return [(px - W / 2) / VIEW.z + VIEW.x, (py - H / 2) / VIEW.z / FLAT + VIEW.y]; }

// ---- Ragdolls -------------------------------------------------------------------------------
// Joints: 0 head, 1 neck, 2 hip, 3 knee L, 4 foot L, 5 knee R, 6 foot R, 7 elbow L, 8 hand L,
// 9 elbow R, 10 hand R. Each joint is [x, y, z].
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [1, 7], [7, 8], [1, 9], [9, 10]];
const BRACES = [[0, 2], [1, 3], [1, 5]];
const MINS = [[3, 5, 4], [4, 6, 5], [8, 2, 6], [10, 2, 6], [0, 4, 12], [0, 6, 12]];
function vpoint(p, vx, vy, vz) { return { x: p[0], y: p[1], z: Math.max(0, p[2]), px: p[0] - vx * STEP, py: p[1] - vy * STEP, pz: Math.max(0, p[2]) - vz * STEP }; }
function integrate(p, fieldW, fieldH) {
  const d = tune.damping;
  const vx = (p.x - p.px) * d, vy = (p.y - p.py) * d, vz = (p.z - p.pz) * d;
  p.px = p.x; p.py = p.y; p.pz = p.z;
  p.x += vx; p.y += vy; p.z += vz - tune.gravity * STEP * STEP;
  if (p.z < 0) { // the ground: bounce up, drag along
    p.z = 0; p.pz = vz * tune.groundBounce;
    p.px = p.x - vx * tune.groundFriction; p.py = p.y - vy * tune.groundFriction;
  }
  if (fieldW) { p.x = clamp(p.x, 4, fieldW - 4); p.y = clamp(p.y, 4, fieldH - 4); }
}
function solveStick(a, b, len) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 0.001, k = (d - len) / d / 2;
  a.x += dx * k; a.y += dy * k; a.z += dz * k; b.x -= dx * k; b.y -= dy * k; b.z -= dz * k;
  if (a.z < 0) a.z = 0; if (b.z < 0) b.z = 0;
}
function solveMin(a, b, len) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 0.001;
  if (d >= len) return;
  const k = (d - len) / d / 2;
  a.x += dx * k; a.y += dy * k; a.z += dz * k; b.x -= dx * k; b.y -= dy * k; b.z -= dz * k;
}
/** A fallen soldier: starts from their living pose and the blow that killed them. */
class Ragdoll {
  constructor(J, v, look, field) {
    this.look = look; this.field = field;
    this.p = J.map((j, i) => vpoint(j, v[0] * (i === 0 ? 1.15 : 1), v[1] * (i === 0 ? 1.15 : 1), v[2] * (i <= 1 ? 1.2 : i === 2 ? 1 : 0.8)));
    this.len = BONES.map(([a, b]) => Math.hypot(J[a][0] - J[b][0], J[a][1] - J[b][1], J[a][2] - J[b][2]));
    this.brace = BRACES.map(([a, b]) => Math.hypot(J[a][0] - J[b][0], J[a][1] - J[b][1], J[a][2] - J[b][2]));
    this.still = 0; this.asleep = false; this.fading = false; this.alpha = 1;
  }
  push(x, y, f, lift) { // a later blast moves the body too
    this.asleep = false; this.still = 0;
    for (const p of this.p) {
      const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1;
      p.px -= dx / d * f * STEP; p.py -= dy / d * f * STEP; p.pz -= lift * STEP * (0.8 + hash2(p.x, p.y) * 0.4);
    }
  }
  update() {
    if (this.fading) this.alpha -= STEP / 2;
    if (this.asleep) return;
    const fw = this.field && this.field.width, fh = this.field && this.field.height;
    for (const p of this.p) integrate(p, fw, fh);
    for (let it = 0; it < tune.ragIterations; it++) {
      BONES.forEach(([a, b], i) => solveStick(this.p[a], this.p[b], this.len[i]));
      BRACES.forEach(([a, b], i) => solveStick(this.p[a], this.p[b], this.brace[i]));
      for (const [a, b, m] of MINS) solveMin(this.p[a], this.p[b], m);
    }
    let e = 0; for (const p of this.p) e += Math.abs(p.x - p.px) + Math.abs(p.y - p.py) + Math.abs(p.z - p.pz);
    if (e < 0.5) { if ((this.still += STEP) > 1) this.asleep = true; } else this.still = 0;
  }
  get x() { return this.p[2].x; }
  get y() { return this.p[2].y; }
  joints() { return this.p.map(p => [p.x, p.y, p.z]); }
  draw() {
    ctx.globalAlpha = Math.max(0, this.alpha);
    drawShadow(this.p[2].x, this.p[2].y, 9, Math.max(this.p[0].z, this.p[2].z));
    drawFigure(this.joints(), this.look, null);
    ctx.globalAlpha = 1;
  }
}
/** A dropped rifle or a helmet: two points, one stick. */
class Prop {
  constructor(a, b, v, kind, color, field) {
    this.kind = kind; this.color = color; this.field = field;
    const spin = (hash2(a[0], a[1], 3) - 0.5) * 120;
    this.a = vpoint(a, v[0] + spin, v[1] - spin, v[2]); this.b = vpoint(b, v[0] - spin, v[1] + spin, v[2] * 0.8);
    this.len = Math.max(2, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); this.life = 40; this.alpha = 1;
  }
  update() {
    this.life -= STEP; if (this.life < 2) this.alpha = this.life / 2;
    integrate(this.a, this.field.width, this.field.height); integrate(this.b, this.field.width, this.field.height);
    solveStick(this.a, this.b, this.len);
  }
  get y() { return (this.a.y + this.b.y) / 2; }
  draw() {
    ctx.globalAlpha = Math.max(0, this.alpha);
    const ax = sx(this.a.x), ay = sy(this.a.y, this.a.z), bx = sx(this.b.x), by = sy(this.b.y, this.b.z);
    if (this.kind === 'helmet') {
      const r = 4 * VIEW.z;
      ctx.fillStyle = this.color; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse((ax + bx) / 2, (ay + by) / 2, r * 1.3, r, Math.atan2(by - ay, bx - ax), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.lineCap = 'round';
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = 4 * VIEW.z; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = this.color; ctx.lineWidth = 2 * VIEW.z; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

// ---- Particles: smoke, dust, fire, dirt, flashes, labels ------------------------------------
class Particles {
  constructor() { this.list = []; }
  add(kind, x, y, z, vx, vy, vz, life, size, color) { if (this.list.length < 900) this.list.push({ kind, x, y, z, vx, vy, vz, life, max: life, size, color }); }
  label(x, y, s, color) { this.list.push({ kind: 'text', x, y, z: 40, vx: 0, vy: 0, vz: 22, life: 2.2, max: 2.2, size: 15, color, s }); }
  update(dt) {
    for (const p of this.list) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind === 'dirt' || p.kind === 'chunk' || p.kind === 'casing' || p.kind === 'spark') {
        p.vz -= tune.gravity * dt;
        if (p.z < 0) { p.z = 0; p.vz *= -0.25; p.vx *= 0.5; p.vy *= 0.5; if (p.kind === 'spark') p.life = 0; }
      } else if (p.kind === 'smoke' || p.kind === 'dust') { p.vx *= 0.985; p.vy *= 0.985; p.size += dt * (p.kind === 'smoke' ? 9 : 6); }
      else if (p.kind === 'leaflet') { p.vz = Math.max(-14, p.vz - 30 * dt); if (p.z < 0) { p.z = 0; p.vx = p.vy = p.vz = 0; } }
    }
    this.list = this.list.filter(p => p.life > 0);
  }
  draw(layer) { // layer 'ground' draws what lies under figures, 'air' what floats above them
    for (const p of this.list) {
      const ground = p.kind === 'ring' || p.kind === 'scorch' || (p.z <= 0.5 && (p.kind === 'chunk' || p.kind === 'casing' || p.kind === 'leaflet'));
      if ((layer === 'ground') !== ground) continue;
      const t = p.life / p.max, x = sx(p.x), y = sy(p.y, p.z), s = p.size * VIEW.z;
      switch (p.kind) {
        case 'smoke': ctx.fillStyle = `rgba(${p.color || '120,116,108'},${0.42 * t})`; ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill(); break;
        case 'dust': ctx.fillStyle = `rgba(120,98,70,${0.4 * t})`; ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill(); break;
        case 'flash': ctx.fillStyle = `rgba(255,236,180,${t})`; ctx.beginPath(); ctx.arc(x, y, s * (1.4 - t * 0.4), 0, Math.PI * 2); ctx.fill(); break;
        case 'fire': ctx.fillStyle = `rgba(255,${140 + 80 * t | 0},60,${t})`; ctx.beginPath(); ctx.arc(x, y, s * t + 1, 0, Math.PI * 2); ctx.fill(); break;
        case 'ring': ctx.strokeStyle = `rgba(255,230,190,${0.7 * t})`; ctx.lineWidth = 3 * VIEW.z;
          ctx.beginPath(); ctx.ellipse(x, y, s * (1.1 - t), s * (1.1 - t) * FLAT, 0, 0, Math.PI * 2); ctx.stroke(); break;
        case 'spark': ctx.fillStyle = `rgba(255,220,140,${t})`; ctx.fillRect(x - 1, y - 1, 2.5, 2.5); break;
        case 'dirt': case 'chunk': ctx.fillStyle = p.color || PAL.mudDark; ctx.fillRect(x - s / 2, y - s / 2, s, s); break;
        case 'casing': ctx.fillStyle = PAL.brass; ctx.fillRect(x, y, 2 * VIEW.z, 1.2 * VIEW.z); break;
        case 'leaflet': ctx.fillStyle = `rgba(240,232,210,${Math.min(1, t * 3)})`; ctx.save(); ctx.translate(x, y); ctx.rotate(p.x * 0.3 + p.life * 3);
          ctx.fillRect(-3 * VIEW.z, -2 * VIEW.z, 6 * VIEW.z, 4 * VIEW.z); ctx.restore(); break;
        case 'text': ctx.globalAlpha = Math.min(1, t * 2);
          text(p.s, x + 1, y + 1, p.size, 'rgba(0,0,0,0.7)', 'center', FONT, 'bold'); text(p.s, x, y, p.size, p.color || '#f6ecd0', 'center', FONT, 'bold');
          ctx.globalAlpha = 1; break;
      }
    }
  }
}
function drawShadow(x, y, r, z = 0) {
  const k = Math.max(0.4, 1 - z / 120);
  ctx.fillStyle = `rgba(20,14,8,${0.28 * k})`;
  ctx.beginPath(); ctx.ellipse(sx(x), sy(y), r * VIEW.z * (1 + z / 200), r * VIEW.z * FLAT * 0.8, 0, 0, Math.PI * 2); ctx.fill();
}
