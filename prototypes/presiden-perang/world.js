// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do the president's decisions (economy, policy, doctrine, intelligence) visibly change how intelligent soldiers fight in a god-view ragdoll battle?
// Date: 2026-12-03
'use strict';
// world.js: the continent seen from above. A fixed map (CONFIG.mapSeed) of 27 provinces in four
// nations, drawn as an inked paper map: coasts, borders, roads, forests and hills, fog where the
// president's spies have not been. Cities and buildings are drawn live on top (campaign.js).

const WORLD_W = 2400, WORLD_H = 1500, CELL = 4;
const PROVINCE_NAMES = {
  aster: ['Asterholm', 'Rhen Valley', 'Port Sel', 'Marrow', 'Ellingford', 'Greywater', 'Hollin', 'Westmark', 'Caldon', 'Brightwater'],
  varn: ['Varnheim', 'Dorsk', 'Kalvo', 'Brenna', 'Teshov', 'Orlak', 'Mirgorod', 'Zelva', 'Grodna', 'Pskor'],
  olm: ['Olmara', 'Brava', 'Fjordhal', 'Tessin', 'Ostvik', 'Lundmark', 'Skarn', 'Haldor', 'Vik', 'Elsby'],
  selk: ['Selkara', 'Vellano', 'Corvo', 'Sabbia', 'Lucca Bay', 'Torre', 'Porto Vel', 'Amaro', 'Siena Nova'],
};
const QUOTA = { aster: 7, varn: 7, olm: 7, selk: 6 };
const TERRAIN_NAMES = { plains: 'Plains', forest: 'Forest', hills: 'Hills', river: 'River', town: 'Town' };
function mulberry(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

class World {
  constructor(seed) {
    const R = mulberry(seed * 7919 + 13), gw = WORLD_W / CELL, gh = WORLD_H / CELL;
    this.gw = gw; this.gh = gh; this.seed = seed;
    // the continent: a warped ellipse, kept to its largest piece so every province is reachable
    const land = new Uint8Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const wx = x * CELL, wy = y * CELL, u = (wx - 1200) / 1090, v = (wy - 760) / 620;
      const n = fbm(wx / 330, wy / 330, seed, 4), b = fbm(wx / 120, wy / 120, seed + 3, 2);
      land[y * gw + x] = u * u + v * v + (n - 0.5) * 1.15 + (b - 0.5) * 0.25 < 0.93 ? 1 : 0;
    }
    const comp = new Int32Array(gw * gh).fill(-1); let best = -1, bestN = 0, cid = 0;
    for (let i = 0; i < gw * gh; i++) {
      if (!land[i] || comp[i] >= 0) continue;
      const q = [i]; comp[i] = cid; let n = 0;
      while (q.length) { const j = q.pop(); n++; const x = j % gw, y = (j / gw) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue; const k = Y * gw + X; if (land[k] && comp[k] < 0) { comp[k] = cid; q.push(k); } } }
      if (n > bestN) { bestN = n; best = cid; } cid++;
    }
    for (let i = 0; i < gw * gh; i++) if (land[i] && comp[i] !== best) land[i] = 0;
    this.land = land;
    // 27 province seeds spread evenly by farthest-point sampling
    const cand = []; for (let i = 0; i < gw * gh; i += 5) if (land[i]) cand.push(i);
    const seeds = [];
    let first = cand.reduce((a, i) => (i % gw) < (a % gw) ? i : a, cand[0]);
    seeds.push(first);
    const dist = new Float32Array(cand.length).fill(1e9);
    while (seeds.length < 27) {
      const s = seeds[seeds.length - 1], sx0 = s % gw, sy0 = (s / gw) | 0;
      let bi = 0, bd = -1;
      for (let c = 0; c < cand.length; c++) {
        const i = cand[c], d = Math.hypot(i % gw - sx0, ((i / gw) | 0) - sy0);
        if (d < dist[c]) dist[c] = d;
        if (dist[c] > bd) { bd = dist[c]; bi = c; }
      }
      seeds.push(cand[bi]);
    }
    // nudge seeds inward a little so coastal provinces are not slivers
    const S = seeds.map(i => ({ x: (i % gw) * CELL, y: ((i / gw) | 0) * CELL }));
    for (const s of S) { s.x = lerp(s.x, 1200, 0.08); s.y = lerp(s.y, 760, 0.08); }
    // every land cell goes to its nearest seed, measured through a wobble so borders meander
    const id = new Int16Array(gw * gh).fill(-1);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x; if (!land[i]) continue;
      const wx = x * CELL + (vnoise(x / 22, y / 22, seed + 5) - 0.5) * 110, wy = y * CELL + (vnoise(x / 22, y / 22, seed + 6) - 0.5) * 110;
      let b = 0, bd = 1e12; for (let k = 0; k < S.length; k++) { const d = (S[k].x - wx) ** 2 + (S[k].y - wy) ** 2; if (d < bd) { bd = d; b = k; } }
      id[i] = b;
    }
    this.id = id;
    const P = S.map((s, i) => ({ id: i, seed: s, cells: 0, sx: 0, sy: 0, adj: new Set(), coast: false, minX: 1e9, minY: 1e9, maxX: 0, maxY: 0 }));
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x, k = id[i]; if (k < 0) continue;
      const p = P[k]; p.cells++; p.sx += x; p.sy += y;
      p.minX = Math.min(p.minX, x); p.maxX = Math.max(p.maxX, x); p.minY = Math.min(p.minY, y); p.maxY = Math.max(p.maxY, y);
      for (const [dx, dy] of [[1, 0], [0, 1]]) { const X = x + dx, Y = y + dy; if (X >= gw || Y >= gh) continue; const j = id[Y * gw + X]; if (j >= 0 && j !== k) { p.adj.add(j); P[j].adj.add(k); } else if (j < 0) p.coast = true; }
    }
    for (const p of P) { // the label point: the centroid, pulled onto the province if it fell outside
      p.cx = p.sx / p.cells * CELL; p.cy = p.sy / p.cells * CELL;
      if (this.at(p.cx, p.cy) !== p.id) { p.cx = p.seed.x; p.cy = p.seed.y; }
    }
    // four nations: capitals at the compass points, then each grows a province at a time
    const pickMax = f => P.filter(p => !p.owner).reduce((a, p) => f(p) > f(a) ? p : a);
    const caps = {};
    for (const [nat, f] of [['aster', p => -p.cx], ['varn', p => p.cx * 0.8 - p.cy], ['olm', p => p.cx + p.cy * 0.8], ['selk', p => p.cy - Math.abs(p.cx - 1150) * 0.9]]) {
      const c = pickMax(f); c.owner = nat; c.city = 'capital'; caps[nat] = c; c.order = 0;
    }
    const count = { aster: 1, varn: 1, olm: 1, selk: 1 };
    let grew = true;
    while (grew) {
      grew = false;
      for (const nat of ['aster', 'varn', 'olm', 'selk']) {
        if (count[nat] >= QUOTA[nat]) continue;
        let best = null, bd = 1e12;
        for (const p of P) if (p.owner === nat) for (const j of p.adj) { const q = P[j]; if (q.owner) continue; const d = Math.hypot(q.cx - caps[nat].cx, q.cy - caps[nat].cy); if (d < bd) { bd = d; best = q; } }
        if (best) { best.owner = nat; best.order = count[nat]++; grew = true; }
      }
    }
    for (const p of P) if (!p.owner) { const n = [...p.adj].map(j => P[j]).find(q => q.owner); p.owner = n ? n.owner : 'selk'; p.order = count[p.owner]++; }
    // names, towns, terrain, people
    for (const p of P) {
      const list = PROVINCE_NAMES[p.owner]; p.name = list[p.order] || `${list[0]} ${p.order}`;
      if (!p.city) p.city = p.order === 1 || p.order === 3 ? 'city' : p.order === 2 || p.order === 5 ? 'town' : null;
      const tr = ['plains', 'forest', 'hills', 'river', 'forest', 'plains', 'hills'];
      p.terrain = p.city === 'capital' || p.city === 'city' ? 'town' : tr[Math.floor(hash2(p.id, seed, 77) * tr.length)];
      p.pop = p.city === 'capital' ? 140 : p.city === 'city' ? 80 : p.city === 'town' ? 45 : 25 + Math.round(hash2(p.id, seed, 9) * 12);
      p.home = p.owner;
    }
    // the first war happens between Rhen Valley and Dorsk: make sure those two names touch
    const ast = P.filter(p => p.owner === 'aster' && p.city !== 'capital');
    const front = ast.reduce((a, p) => [...p.adj].filter(j => P[j].owner === 'varn').length > [...a.adj].filter(j => P[j].owner === 'varn').length ? p : a, ast[0]);
    const swapName = (p, name) => { const q = P.find(o => o.name === name); if (q && q !== p) { const t = q.name; q.name = p.name; p.name = t; } };
    swapName(front, 'Rhen Valley');
    const vn = [...front.adj].map(j => P[j]).filter(q => q.owner === 'varn' && q.city !== 'capital');
    if (vn.length) { swapName(vn[0], 'Dorsk'); if (vn[0].terrain === 'town' || vn[0].terrain === 'river') vn[0].terrain = 'plains'; }
    this.prov = P;
    this.masks = [];
  }
  toJSON() { return { provinces: this.prov.length }; } // keeps a state dump small
  /** The province at a world point, or −1 for the sea. */
  at(x, y) {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    if (cx < 0 || cy < 0 || cx >= this.gw || cy >= this.gh) return -1;
    return this.id[cy * this.gw + cx];
  }
  /**
   * Draws the paper map at half size. vis(p) is 'exact' | 'estimate' | 'fog' for each province.
   * Called when owners or what the spies see change, never every frame.
   */
  render(vis) {
    const sc = 2, cw = WORLD_W / sc, ch = WORLD_H / sc;
    if (!this.canvas) { this.canvas = document.createElement('canvas'); this.canvas.width = cw; this.canvas.height = ch; }
    const g = this.canvas.getContext('2d'), img = g.createImageData(cw, ch), d = img.data, gw = this.gw, P = this.prov;
    const tint = P.map(p => { const c = NATIONS[p.owner].map; return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; });
    const fog = P.map(p => vis(p) === 'fog');
    const idAt = (px, py) => { const cx = (px * sc / CELL) | 0, cy = (py * sc / CELL) | 0; return cx < gw && cy < this.gh ? this.id[cy * gw + cx] : -1; };
    for (let py = 0; py < ch; py++) for (let px = 0; px < cw; px++) {
      const i = (py * cw + px) * 4, k = idAt(px, py), n = hash2(px, py, 3) * 0.06 + vnoise(px / 40, py / 40, 4) * 0.08;
      if (k < 0) { // sea, lighter in the shallows
        const r = idAt(px + 3, py) >= 0 || idAt(px - 3, py) >= 0 || idAt(px, py + 3) >= 0 || idAt(px, py - 3) >= 0;
        const wave = (Math.sin(px * 0.25 + Math.sin(py * 0.07) * 3) > 0.96) ? -18 : 0;
        d[i] = (r ? 150 : 128) * (0.94 + n) + wave; d[i + 1] = (r ? 168 : 146) * (0.94 + n) + wave; d[i + 2] = (r ? 162 : 146) * (0.94 + n) + wave; d[i + 3] = 255; continue;
      }
      const t = tint[k], f = fog[k] ? 0.24 : 0.58;
      let r = lerp(228, t[0], f), gg = lerp(216, t[1], f), b = lerp(186, t[2], f);
      r *= 0.92 + n; gg *= 0.92 + n; b *= 0.92 + n;
      if (fog[k] && ((px + py) % 7 === 0)) { r *= 0.8; gg *= 0.8; b *= 0.8; }
      const kr = idAt(px + 1, py), kd = idAt(px, py + 1);
      if (kr !== k || kd !== k) {
        const other = kr !== k ? kr : kd;
        if (other < 0) { r = 42; gg = 35; b = 29; }
        else if (P[other].owner !== P[k].owner) { r = 50; gg = 40; b = 32; }
        else if ((px + py) % 3) { r *= 0.62; gg *= 0.62; b *= 0.62; }
      }
      d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // roads between neighbouring provinces of one nation
    g.strokeStyle = 'rgba(110,80,50,0.55)'; g.lineWidth = 2; g.setLineDash([6, 4]);
    for (const p of P) for (const j of p.adj) { const q = P[j]; if (j < p.id || q.owner !== p.owner) continue;
      const mx = (p.cx + q.cx) / 2 + (hash2(p.id, j) - 0.5) * 60, my = (p.cy + q.cy) / 2 + (hash2(j, p.id) - 0.5) * 60;
      g.beginPath(); g.moveTo(p.cx / sc, p.cy / sc); g.quadraticCurveTo(mx / sc, my / sc, q.cx / sc, q.cy / sc); g.stroke(); }
    g.setLineDash([]);
    // terrain marks, inked lightly
    for (const p of P) {
      const R = mulberry(p.id * 31 + 7), w = (p.maxX - p.minX) * CELL, h = (p.maxY - p.minY) * CELL;
      for (let n = 0; n < 26; n++) {
        const x = p.minX * CELL + R() * w, y = p.minY * CELL + R() * h;
        if (this.at(x, y) !== p.id || Math.hypot(x - p.cx, y - p.cy) < 70) continue;
        const X = x / sc, Y = y / sc;
        g.strokeStyle = 'rgba(60,50,35,0.55)'; g.fillStyle = 'rgba(70,90,50,0.35)'; g.lineWidth = 1;
        if (p.terrain === 'forest' && n < 22) { g.beginPath(); g.arc(X, Y - 3, 3.5, 0, 6.3); g.fill(); g.stroke(); g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y + 3); g.stroke(); }
        else if (p.terrain === 'hills' && n < 12) { g.beginPath(); g.arc(X, Y, 7, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.beginPath(); g.arc(X + 6, Y + 2, 5, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
        else if (p.terrain === 'plains' && n < 8) { g.beginPath(); g.moveTo(X - 6, Y); g.lineTo(X + 6, Y); g.moveTo(X - 4, Y + 3); g.lineTo(X + 4, Y + 3); g.stroke(); }
      }
      if (p.terrain === 'river') {
        g.strokeStyle = 'rgba(80,110,130,0.8)'; g.lineWidth = 2.5; g.beginPath();
        for (let k = 0; k <= 12; k++) { const x = (p.minX * CELL + k / 12 * w) / sc, y = (p.cy + Math.sin(k * 0.9 + p.id) * 30 + 40) / sc; k ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
    }
  }
  /** A gold-edged mask of one province, cached, for the selection highlight. */
  mask(k) {
    if (this.masks[k]) return this.masks[k];
    const p = this.prov[k], sc = 2, x0 = p.minX * CELL / sc, y0 = p.minY * CELL / sc;
    const w = Math.ceil((p.maxX - p.minX + 1) * CELL / sc) + 2, h = Math.ceil((p.maxY - p.minY + 1) * CELL / sc) + 2;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k2 = this.at((x0 + x) * sc, (y0 + y) * sc); if (k2 !== k) continue;
      const edge = this.at((x0 + x + 2) * sc, (y0 + y) * sc) !== k || this.at((x0 + x - 2) * sc, (y0 + y) * sc) !== k || this.at((x0 + x) * sc, (y0 + y + 2) * sc) !== k || this.at((x0 + x) * sc, (y0 + y - 2) * sc) !== k;
      const i = (y * w + x) * 4; if (edge) { d[i] = 217; d[i + 1] = 180; d[i + 2] = 90; d[i + 3] = 255; } else { d[i] = 255; d[i + 1] = 240; d[i + 2] = 190; d[i + 3] = 60; }
    }
    g.putImageData(img, 0, 0);
    this.masks[k] = { c, x: x0 * sc, y: y0 * sc, w: w * sc, h: h * sc };
    return this.masks[k];
  }
}
