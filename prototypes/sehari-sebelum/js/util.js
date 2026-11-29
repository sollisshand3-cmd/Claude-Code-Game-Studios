// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// Small helpers: math, seeded noise, a binary heap, random picks through rng().
'use strict';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrapA = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const rr = (a, b) => a + (b - a) * rng();          // random range, through the seeded rng
const ri = (a, b) => Math.floor(rr(a, b + 1));      // random int inclusive
const chance = p => rng() < p;
const pick = arr => arr[Math.floor(rng() * arr.length) % arr.length];
function wpick(list) { // list of [value, weight, ...]
  let tot = 0; for (const e of list) tot += e[1];
  let r = rng() * tot;
  for (const e of list) { r -= e[1]; if (r <= 0) return e; }
  return list[list.length - 1];
}

// Seeded value noise (deterministic per world seed, independent of rng() call order)
function makeNoise(seedNum) {
  const p = new Uint8Array(512);
  let s = (seedNum * 2654435761) >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const base = []; for (let i = 0; i < 256; i++) base.push(i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [base[i], base[j]] = [base[j], base[i]]; }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  const vals = new Float32Array(256); for (let i = 0; i < 256; i++) vals[i] = r();
  const v = (x, y) => vals[p[(p[x & 255] + y) & 511]];
  function n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    const a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), w);
  }
  function fbm(x, y, oct = 4) {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { sum += amp * n2(x * f, y * f); norm += amp; amp *= 0.5; f *= 2.03; }
    return sum / norm;
  }
  return { n2, fbm, rand: r };
}

class Heap { // min-heap on .f
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(n) { const a = this.a; a.push(n); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < a.length && a[l].f < a[m].f) m = l; if (r < a.length && a[r].f < a[m].f) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top;
  }
}

function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
function fmtHour(h) { const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60); return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); }
