// PROTOTYPE - NOT FOR PRODUCTION
// Question: Adakah keputusan presiden (dasar dan risikan) terasa mengubah pertempuran ragdoll, dan adakah pertempuran tu seronok ditonton dan dikawal?
// Date: 2026-12-03
'use strict';
// physics.js: verlet ragdolls (a fallen soldier keeps the pose he died in and the push that
// killed him), loose props (rifles, helmets) and every particle on the battlefield.
// A world is anything with groundAt(x), solids[] ({x0,x1,y0,y1,alive}) and width.

const RAG_NAMES = ['head', 'neck', 'hip', 'eF', 'hF', 'eB', 'hB', 'kF', 'fF', 'kB', 'fB'];
const RAG_BONES = [['head', 'neck'], ['neck', 'hip'], ['neck', 'eF'], ['eF', 'hF'], ['neck', 'eB'], ['eB', 'hB'],
  ['hip', 'kF'], ['kF', 'fF'], ['hip', 'kB'], ['kB', 'fB']];

function vpoint(x, y, vx, vy) { return { x, y, px: x - vx * STEP, py: y - vy * STEP }; }
function integrate(p, g) {
  const d = tune.damping, vx = (p.x - p.px) * d, vy = (p.y - p.py) * d;
  p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + g * STEP * STEP;
}
function collidePoint(p, world, r = 0) {
  if (p.x < 2) { p.x = 2; p.px = p.x + (p.x - p.px) * 0.3; }
  if (p.x > world.width - 2) { p.x = world.width - 2; p.px = p.x + (p.x - p.px) * 0.3; }
  const g = world.groundAt(p.x) - r;
  if (p.y > g) {
    const vx = p.x - p.px, vy = p.y - p.py;
    p.y = g; p.py = g + vy * tune.groundBounce; p.px = p.x - vx * tune.groundFriction;
    return true;
  }
  for (const s of world.solids) {
    if (!s.alive || p.x <= s.x0 || p.x >= s.x1 || p.y <= s.y0 || p.y >= s.y1) continue;
    const dl = p.x - s.x0, dr = s.x1 - p.x, dt = p.y - s.y0, db = s.y1 - p.y, m = Math.min(dl, dr, dt, db);
    if (m === dt) { p.y = s.y0; p.px = p.x - (p.x - p.px) * tune.groundFriction; p.py = p.y; }
    else if (m === dl) { p.x = s.x0; p.px = p.x; }
    else if (m === dr) { p.x = s.x1; p.px = p.x; }
    else p.y = s.y1;
    return true;
  }
  return false;
}
function solveStick(a, b, len, k = 1) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001, f = (d - len) / d * 0.5 * k;
  a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f;
}
function solveMin(a, b, min) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
  if (d >= min) return;
  const f = (d - min) / d * 0.5; a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f;
}
const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

class Ragdoll {
  // J: the pose at death. vx, vy: the body's own motion. hit: { x, y, vx, vy, r } a push
  // centred on a point (a bullet: the chest; a blast: the whole body).
  constructor(J, vx, vy, nat, type, rank, hit) {
    this.p = {};
    for (const n of RAG_NAMES) {
      const j = J[n];
      let ivx = vx, ivy = vy;
      if (hit) {
        const d = Math.hypot(j.x - hit.x, j.y - hit.y), f = hit.r ? Math.max(0, 1 - d / hit.r) : 1;
        ivx += hit.vx * (0.35 + 0.65 * f); ivy += hit.vy * (0.35 + 0.65 * f);
      }
      this.p[n] = vpoint(j.x, j.y, ivx, ivy);
    }
    const P = this.p;
    this.sticks = RAG_BONES.map(([a, b]) => [P[a], P[b], Math.max(4, dist(P[a], P[b]))]);
    this.braces = [[P.head, P.hip, dist(P.head, P.hip), 0.18]]; // a soft spine: the neck bends, never folds flat
    const leg = 13;
    this.mins = [[P.fF, P.hip, leg * 0.7], [P.fB, P.hip, leg * 0.7], [P.hF, P.neck, 7], [P.hB, P.neck, 7],
      [P.head, P.hip, 18], [P.kF, P.neck, 16], [P.kB, P.neck, 16]];
    this.face = J.face; this.nat = nat; this.type = type; this.rank = rank;
    this.still = 0; this.sleeping = false; this.age = 0; this.alpha = 1;
  }
  wake() { this.sleeping = false; this.still = 0; }
  push(x, y, r, vx, vy) {
    let any = false;
    for (const n of RAG_NAMES) {
      const p = this.p[n], d = Math.hypot(p.x - x, p.y - y);
      if (d < r) { const f = 1 - d / r; p.px -= vx * f * STEP; p.py -= vy * f * STEP; any = true; }
    }
    if (any) this.wake();
    return any;
  }
  update(world) {
    this.age += STEP;
    if (this.sleeping) return;
    const g = tune.gravity;
    for (const n of RAG_NAMES) integrate(this.p[n], g);
    const it = tune.ragIterations;
    for (let k = 0; k < it; k++) {
      for (const s of this.sticks) solveStick(s[0], s[1], s[2]);
      for (const b of this.braces) solveStick(b[0], b[1], b[2], b[3]);
      for (const m of this.mins) solveMin(m[0], m[1], m[2]);
      for (const n of RAG_NAMES) collidePoint(this.p[n], world, n === 'head' ? 3 : 1.5);
    }
    let mv = 0;
    for (const n of RAG_NAMES) { const p = this.p[n]; mv = Math.max(mv, Math.abs(p.x - p.px) + Math.abs(p.y - p.py)); }
    this.still = mv < 0.06 ? this.still + 1 : 0;
    if (this.still > 50) this.sleeping = true;
  }
  joints() { return Object.assign({ face: this.face }, this.p); }
  draw() { drawSoldier(this.joints(), this.nat, this.type, this.rank, { dead: true, alpha: this.alpha }); }
}

class Prop { // a dropped weapon: two points and a stick
  constructor(type, a, b, vx, vy, spin) {
    this.type = type;
    this.a = vpoint(a.x, a.y, vx - spin, vy - spin * 0.5);
    this.b = vpoint(b.x, b.y, vx + spin, vy + spin * 0.5);
    this.len = Math.max(6, dist(a, b)); this.sleeping = false; this.still = 0; this.age = 0;
  }
  push(x, y, r, vx, vy) {
    for (const p of [this.a, this.b]) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < r) { const f = 1 - d / r; p.px -= vx * f * STEP; p.py -= vy * f * STEP; this.sleeping = false; this.still = 0; }
    }
  }
  update(world) {
    this.age += STEP;
    if (this.sleeping) return;
    integrate(this.a, tune.gravity); integrate(this.b, tune.gravity);
    for (let k = 0; k < 3; k++) { solveStick(this.a, this.b, this.len); collidePoint(this.a, world, 1); collidePoint(this.b, world, 1); }
    const mv = Math.abs(this.a.x - this.a.px) + Math.abs(this.a.y - this.a.py) + Math.abs(this.b.x - this.b.px) + Math.abs(this.b.y - this.b.py);
    this.still = mv < 0.08 ? this.still + 1 : 0;
    if (this.still > 40) this.sleeping = true;
  }
  draw() { drawGun(this.type, this.a, this.b); }
}

// ---- Particles: smoke, dust, flashes, clods of dirt, sandbag chunks, helmets, casings -------
class Particles {
  constructor() { this.list = []; }
  add(p) { this.list.push(p); if (this.list.length > 900) this.list.splice(0, this.list.length - 900); return p; }
  spawn(kind, x, y, vx, vy, life, size, extra) {
    return this.add(Object.assign({ kind, x, y, vx, vy, life, max: life, size, rot: rng() * 6.28, vr: (rng() - 0.5) * 12, rest: false }, extra || {}));
  }
  update(world) {
    const g = tune.gravity;
    for (const p of this.list) {
      p.life -= STEP;
      if (p.kind === 'smoke') { p.x += p.vx * STEP; p.y += p.vy * STEP; p.vy *= 0.99; p.vx = p.vx * 0.99 + 6 * STEP; p.size += 14 * STEP; continue; }
      if (p.kind === 'dust') { p.x += p.vx * STEP; p.y += p.vy * STEP; p.vx *= 0.94; p.vy *= 0.94; p.size += 20 * STEP; continue; }
      if (p.kind === 'flash' || p.kind === 'ring') { p.size += (p.grow || 0) * STEP; continue; }
      if (p.kind === 'text') { p.y -= 22 * STEP; continue; }
      if (p.rest) continue;
      p.vy += g * STEP * (p.kind === 'spark' ? 0.4 : 1);
      p.x += p.vx * STEP; p.y += p.vy * STEP; p.rot += p.vr * STEP;
      const gy = world.groundAt(p.x) - (p.kind === 'chunk' ? p.size * 0.4 : 1);
      if (p.y > gy) {
        p.y = gy;
        if (p.kind === 'spark' || p.kind === 'fire') { p.life = Math.min(p.life, 0.05); continue; }
        if (Math.abs(p.vy) < 90) { p.rest = true; p.vx = 0; p.vy = 0; p.vr = 0; }
        else { p.vy *= -0.3; p.vx *= 0.5; p.vr *= 0.5; }
      }
    }
    this.list = this.list.filter(p => p.life > 0);
  }
  draw(layer) { // layer 'back' (smoke behind figures) or 'front'
    for (const p of this.list) {
      const a = clamp(p.life / p.max, 0, 1);
      switch (p.kind) {
        case 'smoke': if (layer !== 'back') break;
          ctx.fillStyle = `rgba(${p.shade || 110},${(p.shade || 110) - 4},${(p.shade || 110) - 10},${0.42 * a})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.283); ctx.fill(); break;
        case 'dust': if (layer !== 'front') break;
          ctx.fillStyle = `rgba(120,100,72,${0.45 * a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.283); ctx.fill(); break;
        case 'flash': if (layer !== 'front') break;
          { const r = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
            r.addColorStop(0, `rgba(255,248,214,${a})`); r.addColorStop(0.4, `rgba(255,190,90,${0.8 * a})`); r.addColorStop(1, 'rgba(255,120,40,0)');
            ctx.fillStyle = r; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.283); ctx.fill(); } break;
        case 'ring': if (layer !== 'front') break;
          ctx.strokeStyle = `rgba(240,225,190,${0.5 * a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.283); ctx.stroke(); break;
        case 'fire': case 'spark': if (layer !== 'front') break;
          ctx.fillStyle = p.kind === 'fire' ? `rgba(255,170,60,${a})` : `rgba(255,230,150,${a})`;
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); break;
        case 'dirt': if (layer !== 'front') break;
          ctx.globalAlpha = Math.min(1, p.life / 1.5); ctx.fillStyle = p.color || PAL.mudDark;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7); ctx.restore();
          ctx.globalAlpha = 1; break;
        case 'chunk': if (layer !== 'front') break; // a burst sandbag
          ctx.globalAlpha = Math.min(1, p.life / 2);
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = '#9b8a62'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, 6.283); ctx.fill(); ctx.stroke();
          ctx.restore(); ctx.globalAlpha = 1; break;
        case 'casing': if (layer !== 'front') break;
          ctx.globalAlpha = Math.min(1, p.life); ctx.fillStyle = PAL.brass; ctx.fillRect(p.x - 1, p.y - 0.6, 2.2, 1.2); ctx.globalAlpha = 1; break;
        case 'helmet': if (layer !== 'front') break;
          ctx.globalAlpha = Math.min(1, p.life / 2); drawHelmet(p.nat, p.x, p.y, p.rot, 1); ctx.globalAlpha = 1; break;
        case 'text': if (layer !== 'front') break;
          ctx.globalAlpha = Math.min(1, p.life); text(p.text, p.x, p.y, 15, p.color || '#fff4cf', 'center', FONT, 'bold'); ctx.globalAlpha = 1; break;
      }
    }
  }
}
