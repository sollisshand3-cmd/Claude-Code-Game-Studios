// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// The interface in HTML over the 3D view: HUD, inventory, body and organs, crafting, map, build bar,
// main menu, world creation, settings, controls, pause and the end screen.
'use strict';

const UI = { panelOpen: false, tab: 'inv', loot: null, sel: null, hudT: 0, mapT: 0, logs: [], bubbles: [], createOpts: null, menuFocus: 0 };
const $ = id => document.getElementById(id);
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

// small SVG icons, drawn as paths
const SVG = {
  lapar: '<path d="M6 4h12l-1 6a5 5 0 0 1-10 0z M9 14v6 M15 14v6" />',
  dahaga: '<path d="M12 3 C8 9 6 12 6 15 a6 6 0 0 0 12 0 c0-3-2-6-6-12z" />',
  letih: '<path d="M15 4a8 8 0 1 0 5 13a7 7 0 0 1-5-13z" />',
  stamina: '<path d="M4 13h4l2-6 4 12 2-6h4" />',
  suhu: '<path d="M10 4a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z M12 9v7" />',
  panik: '<path d="M12 3l9 16H3z M12 9v5 M12 16v1" />',
  darah: '<path d="M12 3 C8 9 6 12 6 15 a6 6 0 0 0 12 0 c0-3-2-6-6-12z M9 15h6" />',
  nyawa: '<path d="M12 20 C4 14 3 10 3 8a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 2-1 6-9 12z" />',
  virus: '<path d="M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10z M12 2v4 M12 18v4 M2 12h4 M18 12h4 M5 5l3 3 M16 16l3 3 M5 19l3-3 M16 8l3-3" />',
  bunyi: '<path d="M4 10h3l5-4v12l-5-4H4z M15 9a4 4 0 0 1 0 6 M18 6a8 8 0 0 1 0 12" />',
  bau: '<path d="M6 18c0-4 4-4 4-8s-2-4-2-6 M12 18c0-4 4-4 4-8s-2-4-2-6 M18 18c0-3 2-4 2-6" />',
  tick: '<path d="M5 12l4 4 10-10" />',
};
const svg = (k, c = 'currentColor') => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SVG[k]}</svg>`;

function initUI() {
  const ui = $('ui');
  ui.innerHTML = `
  <div id="hud">
    <div id="topleft"><div id="clock" class="panel"></div><div id="objectives" class="panel"></div></div>
    <div id="topright"><canvas id="minimap" width="200" height="200"></canvas><div id="infect" class="panel small"></div></div>
    <div id="needs" class="panel"></div>
    <div id="bodymini" class="panel"><canvas id="bodycv" width="90" height="150"></canvas><div id="meters"></div></div>
    <div id="hotbar"></div>
    <div id="prompt"></div>
    <div id="actionbar"><div class="fill"></div><span></span></div>
    <div id="news"><b></b><span></span></div>
    <div id="log"></div>
    <div id="buildbar" class="panel"></div>
    <div id="sleepov"><div>Tidur...</div><small>Masa berlalu dengan pantas. Sebarang bunyi akan mengejutkan anda.</small></div>
    <div id="hint" class="panel"></div>
    <div id="fps"></div>
    <div id="hover"></div>
  </div>
  <div id="bubbles"></div>
  <div id="panel" class="window">
    <div class="tabs"><button data-tab="inv">Inventori</button><button data-tab="body">Badan</button><button data-tab="craft">Kraf</button><button data-tab="map">Peta</button><span class="spacer"></span><button class="x" id="closepanel">Tutup (Tab)</button></div>
    <div id="tabbody"></div>
  </div>
  <div id="menu" class="screen"></div>
  <div id="create" class="screen"></div>
  <div id="settings" class="screen"></div>
  <div id="controls" class="screen"></div>
  <div id="pause" class="screen"></div>
  <div id="over" class="screen"></div>
  <div id="figlabels"></div>`;
  for (const b of document.querySelectorAll('#panel .tabs button[data-tab]')) b.onclick = () => { UI.tab = b.dataset.tab; renderPanel(); sfx('ui'); };
  $('closepanel').onclick = () => togglePanel(false);
  ui.addEventListener('pointerover', e => { INPUT.overUI = !!e.target.closest('.window, .screen, button, #hotbar, #buildbar'); });
  ui.addEventListener('pointerout', () => { INPUT.overUI = false; });
  buildMenus();
}

function logMsg(text, type = 'info') {
  if (!$('log')) return;
  const last = UI.logs[UI.logs.length - 1];
  if (last && last.text === text && G && G.clock - last.t < 2) return;
  const el = h('div', 'msg ' + type, text); $('log').appendChild(el);
  UI.logs.push({ text, el, t: G ? G.clock : 0 });
  while (UI.logs.length > 7) UI.logs.shift().el.remove();
}

// ---------------- HUD ----------------
function bar(k, label, v, col, inv = false) {
  const pct = clamp(v, 0, 100);
  const warn = inv ? pct > 70 : pct < 30;
  return `<div class="need ${warn ? 'warn' : ''}" title="${label}">${svg(k, warn ? '#ff6a5a' : '#d9d2c0')}<div class="bar"><i style="width:${pct}%;background:${col}"></i></div></div>`;
}
function updateHUD(dt) {
  UI.hudT -= dt; if (UI.hudT > 0) return; UI.hudT = 0.1;
  const p = G.player, b = p.body;
  const day = Math.floor(G.time / 24) + 1, hr = G.time % 24;
  const wxName = WX_KINDS[G.wx.kind].name;
  const phase = G.time < 30 && G.opts.prep ? '<span class="tag calm">HARI SEBELUM</span>' : '<span class="tag bad">WABAK</span>';
  $('clock').innerHTML = `<div class="big">Hari ${day} <span>${fmtHour(hr)}</span></div><div>${wxName} · ${G.power ? 'Elektrik ada' : 'Tiada elektrik'}${G.water ? '' : ' · Tiada air'}</div>${phase}`;
  // objectives during the day before
  const ob = G.objectives;
  if (ob && G.time < 32 && !G.menu && G.opts.prep) {
    $('objectives').style.display = 'block';
    $('objectives').innerHTML = `<div class="ttl">Bersedia sebelum malam</div>` + ob.list.map(o => `<div class="obj ${o.done ? 'done' : ''}">${o.done ? svg('tick', '#7fdc7a') : '<i class="box"></i>'}<span>${o.text}${o.prog && !o.done ? ' · ' + o.prog() : ''}</span></div>`).join('');
    if (UI.objT === undefined || UI.objT <= 0) { ob.check(); UI.objT = 1; } else UI.objT -= 0.1;
  } else $('objectives').style.display = 'none';
  const hp = bodyHealth(b);
  $('needs').innerHTML = bar('nyawa', 'Kesihatan', hp, '#c23a2e') + bar('darah', 'Darah', b.blood, '#8a1010') + bar('lapar', 'Lapar', 100 - b.hunger, '#d9a03a') + bar('dahaga', 'Dahaga', 100 - b.thirst, '#3a8ad9') + bar('letih', 'Tenaga', 100 - b.fatigue, '#9a7ad9') + bar('stamina', 'Stamina', b.stamina, '#5ac85a') + bar('suhu', 'Suhu badan ' + b.temp.toFixed(1) + ' C', clamp((b.temp - 33) / 7 * 100, 0, 100), b.temp > 38 ? '#e86a2a' : b.temp < 35.5 ? '#6ab4e8' : '#c8c8a0') + bar('panik', 'Panik', b.panic, '#d94a8a', true);
  // body mini and meters
  drawBody($('bodycv'), b, false);
  const noise = clamp((G.lastPlayerNoise || 0) / 20 * 100, 0, 100); G.lastPlayerNoise = Math.max(0, (G.lastPlayerNoise || 0) - 3);
  const scent = clamp(playerScent() / 14 * 100, 0, 100);
  const vs = virusStage(b);
  $('meters').innerHTML = `<div class="meter" title="Bunyi anda">${svg('bunyi')}<div class="bar"><i style="width:${noise}%;background:#e8c83a"></i></div></div><div class="meter" title="Bau anda">${svg('bau')}<div class="bar"><i style="width:${scent}%;background:#9acd32"></i></div></div>${vs ? `<div class="virus">${svg('virus', '#7aff5a')}<span>${VIRUS_STAGE_TEXT[vs]}</span></div>` : ''}`;
  // hotbar
  const w = p.equip.senjata;
  let hb = `<div class="slot weapon">${w ? `<img src="${itemIcon(w.id)}"><span class="nm">${ITEMS[w.id].name}</span>${ITEMS[w.id].cat === 'api' ? `<span class="ct">${w.ammo}/${ITEMS[w.id].mag} · ${countItem(p, ITEMS[w.id].ammo)}</span>` : `<i class="dur" style="width:${w.dur / ITEMS[w.id].dur * 100}%"></i>`}` : '<span class="nm">Tangan kosong</span>'}</div>`;
  for (let k = 0; k < 5; k++) { const e = p.quick[k]; const ok = e && (p.inv.includes(e) || Object.values(p.equip).includes(e)); hb += `<div class="slot q" data-k="${k}"><b>${k + 1}</b>${ok ? `<img src="${itemIcon(e.id)}">${e.n > 1 ? `<span class="ct">${e.n}</span>` : ''}` : ''}</div>`; }
  hb += `<div class="slot info"><span>${p.mode === 'sneak' ? 'MENYELINAP' : ''}</span><span>${p.flash ? 'Lampu: HIDUP' : ''}</span><span>${p.radioOn ? 'Radio: HIDUP' : ''}</span><span>Beban ${invWeight(p).toFixed(1)}/${invCap(p)} kg</span></div>`;
  $('hotbar').innerHTML = hb;
  // prompt and action
  const pr = $('prompt');
  if (p.interact && !G.action && !UI.panelOpen && !G.sleep && p.alive) { pr.style.display = 'block'; pr.innerHTML = `<kbd>E</kbd> ${p.interact.label}`; } else pr.style.display = 'none';
  const ab = $('actionbar');
  if (G.action) { ab.style.display = 'block'; ab.querySelector('.fill').style.width = (G.action.t / G.action.dur * 100) + '%'; ab.querySelector('span').textContent = G.action.label; } else ab.style.display = 'none';
  // news
  const nw = $('news');
  if (G.news) { nw.style.display = 'block'; nw.querySelector('b').textContent = G.news.src === 'tv' ? 'TV · BERITA NASIONAL' : 'RADIO · LEMBAH FM'; nw.querySelector('span').textContent = G.news.text; } else nw.style.display = 'none';
  // logs fade
  for (const l of UI.logs) { const age = G.clock - l.t; l.el.style.opacity = clamp(1.6 - age / 7, 0, 1); }
  // build bar
  const bb = $('buildbar');
  if (G.buildMode) {
    bb.style.display = 'block';
    const B = BUILDS[G.buildSel]; const miss = buildCost(p, B);
    bb.innerHTML = `<div class="ttl">MOD BINA <small>(B untuk keluar · klik kiri bina · klik kanan buka)</small></div><div class="row">` + BUILDS.map((x, k) => `<button class="bsel ${k === G.buildSel ? 'on' : ''}" data-k="${k}"><b>${k + 1}</b> ${x.name}</button>`).join('') + `</div><div class="cost">${B.cost.map(([id, n]) => `<span class="${countItem(p, id) >= n ? 'ok' : 'no'}">${ITEMS[id].name} ${countItem(p, id)}/${n}</span>`).join('')}${B.tool ? `<span class="${hasTool(p, B.tool) ? 'ok' : 'no'}">alat: ${ITEMS[B.tool].name}</span>` : ''}${G.buildTarget && !G.buildTarget.ok && G.buildTarget.why ? `<span class="no">${G.buildTarget.why}</span>` : ''}</div>`;
    for (const btn of bb.querySelectorAll('.bsel')) btn.onclick = () => { G.buildSel = +btn.dataset.k; };
  } else bb.style.display = 'none';
  $('sleepov').style.display = G.sleep ? 'flex' : 'none';
  // first-minute hints
  const hint = $('hint'); const ht = firstMinuteHint(p);
  if (ht && !UI.panelOpen) { hint.style.display = 'block'; hint.innerHTML = ht; } else hint.style.display = 'none';
  // infection estimate
  $('infect').innerHTML = G.time >= 24 ? `Dijangkiti (anggaran): <b>${infectedShare()}%</b>` : 'Pekan Lembah · tenang';
  $('fps').style.display = SETTINGS.showFps ? 'block' : 'none';
  if (UI.panelOpen) { UI.panelT = (UI.panelT || 0) - 0.1; if (UI.panelT <= 0) { UI.panelT = 0.5;
    if (UI.tab === 'inv') { const sig = p.inv.map(e => e.id + e.n + (e.ammo || '')).join() + '|' + Object.values(p.equip).map(e => e ? e.id : '').join() + '|' + (UI.loot ? UI.loot.items.length : -1); if (sig !== UI.invSig) { UI.invSig = sig; renderPanel(); } }
    else if (UI.tab !== 'map') renderPanel(); } }
}
function firstMinuteHint(p) {
  if (!G.opts.prep || G.time > 12 || G.menu) return null;
  if (!G.hintMoved) { if (Math.hypot(p.vx || 0, p.vz || 0) > 0.5) G.hintMoved = G.clock; return '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> bergerak · tetikus untuk menghadap · <kbd>Shift</kbd> lari'; }
  if (G.clock - G.hintMoved < 6 && !hasTool(p, 'penukul')) return 'TV menyiarkan berita. Dengar dahulu, kemudian pergi ke <b>bangsal di belakang rumah</b>.';
  if (!hasTool(p, 'penukul')) return 'Bangsal di belakang rumah: buka rak dengan <kbd>E</kbd> dan ambil penukul, papan dan paku.';
  if (!UI.openedInv) return '<kbd>Tab</kbd> buka beg dan lihat keadaan badan anda.';
  const home = world.playerLot.house;
  if (!home.litWin.some(e => e.boards > 0)) return '<kbd>B</kbd> mod bina · pilih <b>2 Papan Tingkap</b> · klik pada tingkap rumah untuk memaku papan.';
  return null;
}

// ---------------- body drawing ----------------
// low-poly front view: polygons per part, organs inside, wounds marked
const BODY_POLY = {
  kepala: [[0.42, 0.02], [0.58, 0.02], [0.63, 0.08], [0.6, 0.15], [0.52, 0.18], [0.48, 0.18], [0.4, 0.15], [0.37, 0.08]],
  badan: [[0.34, 0.2], [0.66, 0.2], [0.68, 0.36], [0.64, 0.52], [0.36, 0.52], [0.32, 0.36]],
  lenganKiri: [[0.66, 0.2], [0.74, 0.22], [0.8, 0.4], [0.82, 0.56], [0.76, 0.57], [0.72, 0.42], [0.68, 0.32]],
  lenganKanan: [[0.34, 0.2], [0.26, 0.22], [0.2, 0.4], [0.18, 0.56], [0.24, 0.57], [0.28, 0.42], [0.32, 0.32]],
  kakiKiri: [[0.51, 0.52], [0.64, 0.52], [0.63, 0.75], [0.62, 0.97], [0.53, 0.97], [0.52, 0.75]],
  kakiKanan: [[0.36, 0.52], [0.49, 0.52], [0.48, 0.75], [0.47, 0.97], [0.38, 0.97], [0.37, 0.75]],
};
const ORGAN_POLY = {
  otak: [[0.45, 0.05], [0.55, 0.05], [0.58, 0.09], [0.55, 0.12], [0.45, 0.12], [0.42, 0.09]],
  paru: [[0.38, 0.24], [0.48, 0.23], [0.48, 0.36], [0.4, 0.37], [0.37, 0.31], [0.52, 0.23], [0.62, 0.24], [0.63, 0.31], [0.6, 0.37], [0.52, 0.36]],
  jantung: [[0.5, 0.28], [0.56, 0.27], [0.57, 0.32], [0.52, 0.36], [0.48, 0.31]],
  hati: [[0.38, 0.38], [0.5, 0.37], [0.5, 0.43], [0.4, 0.44]],
  perut: [[0.52, 0.38], [0.6, 0.38], [0.6, 0.45], [0.53, 0.47], [0.52, 0.43]],
};
function hpColor(v) { return v > 75 ? '#5a9a4a' : v > 50 ? '#b5a23a' : v > 25 ? '#c26a2a' : '#a8241c'; }
function drawBody(cv, b, organs) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  const poly = (pts, fill, stroke = '#141414', lw = 1.5, start = 0, end = pts.length) => { g.beginPath(); for (let k = start; k < end; k++) { const [x, y] = pts[k]; k === start ? g.moveTo(x * W, y * H) : g.lineTo(x * W, y * H); } g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); };
  for (const p of PARTS) {
    const P = b.parts[p];
    poly(BODY_POLY[p], hpColor(P.hp));
    const c = BODY_POLY[p].reduce((s, q) => [s[0] + q[0], s[1] + q[1]], [0, 0]).map(v => v / BODY_POLY[p].length);
    let k = 0;
    for (const w of P.wounds) {
      const x = c[0] * W + (k % 2 ? 4 : -4), y = c[1] * H + k * 6 - 6; k++;
      if (w.kind === 'patah') { g.strokeStyle = w.splinted ? '#e8d8b0' : '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 5, y - 4); g.lineTo(x, y); g.lineTo(x - 3, y + 2); g.lineTo(x + 5, y + 5); g.stroke(); }
      else if (w.bandaged) { g.fillStyle = '#efe8da'; g.fillRect(x - 6, y - 2, 12, 4); }
      else { g.fillStyle = w.kind === 'gigitan' ? '#ff2a1a' : w.kind === 'terbakar' ? '#ff9a3a' : '#e04040'; g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x, y - 3); g.lineTo(x + 4, y); g.lineTo(x, y + 3); g.closePath(); g.fill(); }
      if (w.infected) { g.strokeStyle = '#e8e83a'; g.lineWidth = 1; g.strokeRect(x - 7, y - 5, 14, 10); }
    }
  }
  if (b.infected && b.virus > 0) { // virus veins climbing from the wound
    g.strokeStyle = `rgba(110,255,80,${0.35 + b.virus / 200})`; g.lineWidth = 1.2;
    const n = Math.floor(b.virus / 6);
    for (let k = 0; k < n; k++) { const t = k / 16; g.beginPath(); g.moveTo(W * (0.38 + (k % 5) * 0.06), H * (0.5 - t * 0.5)); g.lineTo(W * (0.4 + ((k * 7) % 5) * 0.05), H * (0.46 - t * 0.5)); g.stroke(); }
  }
  if (organs) {
    for (const o of ORGANS) {
      const pts = ORGAN_POLY[o]; const v = b.organs[o];
      const col = v > 75 ? '#d77' : v > 50 ? '#d9a050' : v > 25 ? '#a6c040' : '#4ac03a';
      if (o === 'paru') { poly(pts, col, '#200', 1, 0, 5); poly(pts, col, '#200', 1, 5, 10); } else poly(pts, col, '#200', 1);
    }
  }
}

// ---------------- the panel ----------------
function togglePanel(open, tab) {
  UI.panelOpen = open ?? !UI.panelOpen;
  if (tab) UI.tab = tab;
  if (!UI.panelOpen) UI.loot = null;
  if (UI.panelOpen) UI.openedInv = true;
  $('panel').style.display = UI.panelOpen ? 'flex' : 'none';
  if (UI.panelOpen) renderPanel();
  sfx('zip', G.player.x, G.player.z, 0.4);
}
function openLoot(c) { UI.loot = c; UI.tab = 'inv'; UI.panelOpen = false; togglePanel(true); }
function itemCell(e, where, k) {
  const it = ITEMS[e.id];
  const extra = it.cat === 'api' ? `<span class="ct">${e.ammo}</span>` : e.n > 1 ? `<span class="ct">${e.n}</span>` : '';
  const dur = it.dur && e.dur !== undefined ? `<i class="dur" style="width:${e.dur / it.dur * 100}%"></i>` : '';
  const stale = it.rot && e.age > it.rot ? ' stale' : '';
  return `<div class="item${UI.sel === e ? ' sel' : ''}${stale}" data-w="${where}" data-k="${k}" title="${it.name}"><img src="${itemIcon(e.id)}">${extra}${dur}<span class="nm">${it.name}</span></div>`;
}
function renderPanel() {
  if (!UI.panelOpen) return;
  for (const b of document.querySelectorAll('#panel .tabs button[data-tab]')) b.classList.toggle('on', b.dataset.tab === UI.tab);
  const body = $('tabbody'); const p = G.player;
  if (UI.tab === 'inv') {
    if (UI.loot && dist(UI.loot.x, UI.loot.z, p.x, p.z) > 2.6) UI.loot = null;
    const slots = [['senjata', 'Senjata'], ['beg', 'Beg'], ['badan', 'Badan'], ['kepala', 'Kepala'], ['kaki', 'Kaki'], ['muka', 'Muka']];
    const groups = {}; p.inv.forEach((e, k) => { const c = ITEMS[e.id].cat; (groups[c] || (groups[c] = [])).push([e, k]); });
    let html = `<div class="cols"><div class="col eq"><div class="ttl">Dipakai</div>` + slots.map(([s, n]) => { const e = p.equip[s]; return `<div class="eqslot" data-slot="${s}"><span>${n}</span>${e ? `<img src="${itemIcon(e.id)}"><b>${ITEMS[e.id].name}</b>` : '<i>-</i>'}</div>`; }).join('');
    const w = invWeight(p), cap = invCap(p);
    html += `<div class="wbar"><span>Beban ${w.toFixed(1)} / ${cap} kg</span><div class="bar"><i style="width:${clamp(w / cap * 100, 0, 100)}%;background:${w > cap ? '#c23a2e' : '#8aa04a'}"></i></div>${w > cap ? '<small class="bad">Terlalu berat: anda bergerak perlahan.</small>' : ''}</div></div>`;
    html += `<div class="col grid"><div class="ttl">Beg (${p.inv.length})</div><div class="items">` + Object.keys(CAT_NAMES).filter(c => groups[c]).map(c => `<div class="cat">${CAT_NAMES[c]}</div>` + groups[c].map(([e, k]) => itemCell(e, 'inv', k)).join('')).join('') + `</div></div>`;
    if (UI.loot) html += `<div class="col grid loot"><div class="ttl">${UI.loot.name} <button id="takeall">Ambil Semua</button></div><div class="items">${UI.loot.items.length ? UI.loot.items.map((e, k) => itemCell(e, 'loot', k)).join('') : '<div class="empty">Kosong.</div>'}</div><small>Klik barang untuk mengambil. Masa tidak berhenti semasa menggeledah.</small></div>`;
    const e = UI.sel;
    html += `<div class="col detail">`;
    if (e && (p.inv.includes(e) || (UI.loot && UI.loot.items.includes(e)))) {
      const it = ITEMS[e.id];
      const facts = [];
      if (it.dmg) facts.push(`Kerosakan ${it.dmg}${it.pellets > 1 ? ' x' + it.pellets : ''}`); if (it.reach) facts.push(`Jangkauan ${it.reach} m`); if (it.noise) facts.push(`Bunyi ${it.noise} m`);
      if (it.hunger) facts.push(`Kenyang +${it.hunger}`); if (it.thirst > 0) facts.push(`Dahaga -${it.thirst}`); if (it.cap) facts.push(`Kapasiti +${it.cap} kg`); if (it.protect) facts.push(`Perlindungan ${Math.round(it.protect * 100)}%`);
      facts.push(`Berat ${it.w} kg`);
      if (it.rot && e.age !== undefined) facts.push(e.age > it.rot ? 'BASI' : `Segar ${Math.max(0, Math.round(it.rot - e.age))} jam lagi`);
      html += `<img class="bigicon" src="${itemIcon(e.id)}"><div class="ttl">${it.name}</div><p>${it.desc || ''}</p><div class="facts">${facts.join(' · ')}</div>`;
      if (p.inv.includes(e)) {
        const use = it.cat === 'makanan' ? 'Makan' : it.cat === 'minuman' ? 'Minum' : it.cat === 'ubat' ? 'Rawat' : (it.cat === 'pakaian' || it.cat === 'beg') ? 'Pakai' : (it.cat === 'senjata' || it.cat === 'api') ? 'Pegang' : it.light ? (p.flash ? 'Matikan' : 'Hidupkan') : it.radio ? (p.radioOn ? 'Matikan Radio' : 'Hidupkan Radio') : it.cat === 'lontar' ? 'Lontar' : it.place ? 'Pasang' : null;
        html += `<div class="acts">${use ? `<button id="a_use">${use}</button>` : ''}<button id="a_drop">Buang</button>${UI.loot ? `<button id="a_store">Simpan ke ${UI.loot.name}</button>` : ''}</div><div class="acts small">Slot pantas: ${[1, 2, 3, 4, 5].map(k => `<button class="qs" data-k="${k - 1}">${k}</button>`).join('')}</div>`;
      } else html += `<div class="acts"><button id="a_take">Ambil</button></div>`;
    } else html += `<div class="ttl">Pilih barang</div><p>Klik barang untuk melihat butiran. Klik kanan untuk guna terus.</p>`;
    html += `</div></div>`;
    body.innerHTML = html;
    for (const el of body.querySelectorAll('.item')) {
      el.onclick = () => {
        const k = +el.dataset.k;
        if (el.dataset.w === 'loot') { const e = UI.loot.items[k]; UI.loot.items.splice(k, 1); p.inv.push(e); sfx('pickup', p.x, p.z, 1); if (UI.loot.ground) refreshGroundMesh(UI.loot); UI.sel = e; G.objectives && G.objectives.check(); }
        else UI.sel = p.inv[k];
        renderPanel();
      };
      el.oncontextmenu = ev => { ev.preventDefault(); if (el.dataset.w === 'inv') { useItem(p, p.inv[+el.dataset.k]); setTimeout(renderPanel, 0); } };
    }
    for (const el of body.querySelectorAll('.eqslot')) el.onclick = () => { unequip(p, el.dataset.slot); renderPanel(); };
    const bt = (id, fn) => { const x = body.querySelector('#' + id); if (x) x.onclick = () => { fn(); renderPanel(); }; };
    bt('a_use', () => useItem(p, UI.sel)); bt('a_drop', () => { dropItem(p, UI.sel); UI.sel = null; });
    bt('a_store', () => { const i = p.inv.indexOf(UI.sel); if (i >= 0) { p.inv.splice(i, 1); UI.loot.items.push(UI.sel); if (UI.loot.ground) refreshGroundMesh(UI.loot); } UI.sel = null; });
    bt('a_take', () => { const i = UI.loot.items.indexOf(UI.sel); if (i >= 0) { UI.loot.items.splice(i, 1); p.inv.push(UI.sel); } });
    bt('takeall', () => { while (UI.loot.items.length) p.inv.push(UI.loot.items.shift()); if (UI.loot.ground) refreshGroundMesh(UI.loot); sfx('pickup', p.x, p.z, 1); G.objectives && G.objectives.check(); });
    for (const q of body.querySelectorAll('.qs')) q.onclick = () => { p.quick[+q.dataset.k] = UI.sel; logMsg(`${ITEMS[UI.sel.id].name} di slot ${+q.dataset.k + 1}.`, 'info'); };
  }
  if (UI.tab === 'body') {
    const b = p.body;
    let html = `<div class="cols"><div class="col"><canvas id="bigbody" width="240" height="400"></canvas><div class="legend"><span><i style="background:#5a9a4a"></i>Sihat</span><span><i style="background:#c26a2a"></i>Cedera</span><span><i style="background:#ff2a1a"></i>Luka terbuka</span><span><i style="background:#efe8da"></i>Dibalut</span><span><i style="background:#4ac03a"></i>Organ dijangkiti</span></div></div><div class="col parts">`;
    for (const part of PARTS) {
      const P = b.parts[part];
      html += `<div class="part"><div class="pn"><b>${PART_NAMES[part]}</b><span style="color:${hpColor(P.hp)}">${Math.round(P.hp)}%</span></div>`;
      if (!P.wounds.length) html += '<small>Tiada kecederaan.</small>';
      for (const w of P.wounds) html += `<div class="wound">${WOUND_NAMES[w.kind]}${w.bleed > 0 && !w.bandaged ? ' · <b class="bad">berdarah</b>' : ''}${w.bandaged ? ' · dibalut' : ''}${w.splinted ? ' · dibelat' : ''}${w.infected ? ' · <b class="bad">dijangkiti kuman</b>' : w.clean ? ' · bersih' : w.dirty ? ' · kotor' : ''}</div>`;
      const acts = [];
      if (P.wounds.some(w => !w.bandaged && w.kind !== 'patah')) { if (countItem(p, 'pembalut')) acts.push(['pembalut', 'Balut']); else if (countItem(p, 'kain')) acts.push(['kain', 'Balut (kain)']); }
      if (P.wounds.some(w => w.kind !== 'patah' && !w.clean) && countItem(p, 'alkohol')) acts.push(['alkohol', 'Basmi Kuman']);
      if (P.wounds.some(w => w.kind === 'patah' && !w.splinted) && countItem(p, 'papan_belat')) acts.push(['papan_belat', 'Belat']);
      html += acts.map(([id, n]) => `<button class="treat" data-part="${part}" data-id="${id}">${n}</button>`).join('') + '</div>';
    }
    html += `</div><div class="col organs"><div class="ttl">Organ</div>` + ORGANS.map(o => `<div class="org"><span>${ORGAN_NAMES[o]}</span><div class="bar"><i style="width:${b.organs[o]}%;background:${hpColor(b.organs[o])}"></i></div></div>`).join('');
    const vs = virusStage(b);
    html += `<div class="ttl">Tanda vital</div><div class="vit">Darah: <b>${Math.round(b.blood)}%</b></div><div class="vit">Suhu: <b>${b.temp.toFixed(1)} C</b>${b.temp > 38 ? ' (demam)' : b.temp < 35.5 ? ' (sejuk)' : ''}</div><div class="vit">Sakit: <b>${Math.round(b.pain)}</b>${b.painkillerH > 0 ? ' (ubat aktif)' : ''}</div><div class="vit">Basah: <b>${Math.round(b.wet * 100)}%</b></div><div class="vit">Virus: <b class="${vs ? 'bad' : ''}">${VIRUS_STAGE_TEXT[vs]}</b>${b.antibioticH > 0 ? ' · antibiotik aktif' : ''}</div>`;
    if (vs) html += `<p class="bad">Virus memanjat: darah, hati, paru-paru, jantung, otak. Antibiotik melambatkannya. Hanya serum BG-7 dari makmal boleh membunuhnya.</p>`;
    html += `</div></div>`;
    body.innerHTML = html;
    drawBody($('bigbody'), b, true);
    for (const t of body.querySelectorAll('.treat')) t.onclick = () => { const e = p.inv.find(x => x.id === t.dataset.id); if (e) applyMedical(p, e, t.dataset.part); };
  }
  if (UI.tab === 'craft') {
    let html = '<div class="recipes">';
    for (const r of RECIPES) {
      const miss = craftStatus(p, r);
      html += `<div class="recipe ${miss.length ? 'no' : 'ok'}"><img src="${itemIcon(r.gives[0][0])}"><div><b>${r.name}</b>${r.gives[0][1] > 1 ? ` x${r.gives[0][1]}` : ''}<small>${r.needs.map(([id, n]) => `${ITEMS[id].name}${n > 1 ? ' x' + n : n === 0 ? ' (tidak habis)' : ''}`).join(', ')}${r.tool ? ' · alat: ' + (ITEMS[r.tool] ? ITEMS[r.tool].name : r.tool) : ''}${r.near ? ' · dekat api' : ''}</small>${miss.length ? `<small class="bad">Kurang: ${miss.join(', ')}</small>` : ''}</div><button data-id="${r.id}" ${miss.length ? 'disabled' : ''}>Buat</button></div>`;
    }
    html += '</div><p class="sub">Binaan (dinding, pintu, pagar, unggun api, katil, tong air, peti): tekan <kbd>B</kbd>.</p>';
    body.innerHTML = html;
    for (const b of body.querySelectorAll('.recipe button')) b.onclick = () => { craft(p, RECIPES.find(r => r.id === b.dataset.id)); renderPanel(); };
  }
  if (UI.tab === 'map') {
    body.innerHTML = `<div class="mapwrap"><canvas id="bigmap" width="640" height="640"></canvas><div class="legend col"><div class="ttl">Peta Pekan Lembah</div><span><i style="background:#f2f2f2"></i>Anda</span><span><i style="background:#e03a2a"></i>Zombie dilihat</span><span><i style="background:#e8a03a"></i>Haiwan dijangkiti</span><span><i style="background:#7ab4ff"></i>Penduduk hidup</span><span><i style="background:#ffd27a"></i>Rumah berlampu</span><span><i style="background:#40ff70"></i>Makmal BioGen</span><p>Merah pada peta: kawasan di mana zombie dilihat baru-baru ini. Radio menganggarkan <b>${infectedShare()}%</b> penduduk telah dijangkiti.</p><p>Kedai: <b>Kedai Runcit</b> (biru), <b>Farmasi</b> (hijau), <b>Perkakasan</b> (jingga), <b>Balai Polis</b> (biru gelap), <b>Stesen Minyak</b>.</p></div></div>`;
    drawMap($('bigmap'), true);
  }
}

// ---------------- maps ----------------
function drawMap(cv, big) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, p = G.player;
  const range = big ? 110 : 34;
  const cx = big ? 0 : p.x, cz = big ? 0 : p.z;
  const sx = x => (x - cx) / range * W / 2 + W / 2, sz = z => (z - cz) / range * H / 2 + H / 2;
  const s = W / 2 / range;
  g.fillStyle = '#2f3a24'; g.fillRect(0, 0, W, H);
  // water from the height grid
  const step = big ? 2 : 1;
  g.fillStyle = '#23465a';
  for (let x = cx - range; x < cx + range; x += step) for (let z = cz - range; z < cz + range; z += step) if (isWater(x, z)) g.fillRect(sx(x), sz(z), step * s + 1, step * s + 1);
  g.fillStyle = '#4a4c50';
  for (const r of ROADS_H) g.fillRect(sx(r.x0), sz(r.z - ROAD_HW), (r.x1 - r.x0) * s, ROAD_HW * 2 * s);
  for (const r of ROADS_V) g.fillRect(sx(r.x - ROAD_HW), sz(r.z0), ROAD_HW * 2 * s, (r.z1 - r.z0) * s);
  // infection heat: zombies seen recently
  for (const [, v] of G.seen) if (G.clock - v.t < 60 && v.z) { g.fillStyle = `rgba(200,30,20,${0.18 * (1 - (G.clock - v.t) / 60)})`; g.beginPath(); g.arc(sx(v.x), sz(v.zz), 6 * s, 0, 6.28); g.fill(); }
  for (const hs of world.houses) {
    const col = { kedai: '#2e7ab3', farmasi: '#3aa35a', perkakasan: '#d98a2a', polis: '#1f3a6a', makmal: '#2a8a4a', kios: '#c23a26' }[hs.type] || (hs.player ? '#c9a26a' : '#8a7a6a');
    g.fillStyle = col; g.fillRect(sx(hs.x0 - OFF), sz(hs.z0 - OFF), (hs.x1 - hs.x0) * s, (hs.z1 - hs.z0) * s);
    if (hs.isLit) { g.fillStyle = 'rgba(255,210,122,0.8)'; g.fillRect(sx(hs.x0 - OFF) + 2, sz(hs.z0 - OFF) + 2, Math.max(2, (hs.x1 - hs.x0) * s - 4), Math.max(2, (hs.z1 - hs.z0) * s - 4)); }
  }
  if (world.labBeacon) { g.fillStyle = '#40ff70'; g.fillRect(sx(world.labBeacon.x) - 3, sz(world.labBeacon.z) - 3, 6, 6); }
  for (const b of world.builds) if (b.on === 'edge') { g.fillStyle = '#d8b070'; const c = edgeCenter(b); g.fillRect(sx(c.x) - 1.5, sz(c.z) - 1.5, 3, 3); }
  // known creatures
  for (const [id, v] of G.seen) {
    if (G.clock - v.t > (big ? 40 : 6)) continue;
    g.fillStyle = v.z ? '#e03a2a' : v.a ? '#e8a03a' : '#7ab4ff';
    const r = big ? 2.5 : 3; g.fillRect(sx(v.x) - r, sz(v.zz) - r, r * 2, r * 2);
  }
  for (const pg of G.pings) { g.strokeStyle = `rgba(255,220,90,${pg.t / 6})`; g.lineWidth = 2; g.beginPath(); g.arc(sx(pg.x), sz(pg.z), (7 - pg.t) * 4, 0, 6.28); g.stroke(); }
  // player arrow
  g.save(); g.translate(sx(p.x), sz(p.z)); g.rotate(-p.rot + Math.PI);
  g.fillStyle = '#f2f2f2'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2); g.lineTo(-5, 5); g.closePath(); g.fill(); g.stroke(); g.restore();
  if (!big) { g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 3; g.strokeRect(0, 0, W, H); g.fillStyle = '#d9d2c0'; g.font = '14px sans-serif'; g.textAlign = 'center'; const a = GFX.camAngle; g.fillText('U', W / 2 - Math.sin(-a + Math.PI) * 0, 16); }
}

// ---------------- speech bubbles, hover info, hearing ----------------
function updateOverlay(dt) {
  const bb = $('bubbles');
  const want = G.ents.filter(e => e.say && e.alive && e.fig.root.visible).slice(0, 6);
  while (UI.bubbles.length < want.length) { const el = h('div', 'bubble'); bb.appendChild(el); UI.bubbles.push(el); }
  UI.bubbles.forEach((el, k) => {
    const e = want[k]; if (!e) { el.style.display = 'none'; return; }
    const s = worldToScreen(new THREE.Vector3(e.x, e.y + 2.3, e.z)); el.style.display = 'block'; el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; el.innerHTML = `<b>${e.name}</b>${e.say.text}`;
  });
  // hover over a creature
  const hv = $('hover');
  const gp = screenToGround(INPUT.mx, INPUT.my, G.player.y + 0.8);
  let best = null, bd = 0.9;
  if (gp) for (const e of G.nearby(gp.x, gp.z, 2)) { if (!e.fig.root.visible || e === G.player) continue; const d = dist(gp.x, gp.z, e.x, e.z); if (d < bd) { bd = d; best = e; } }
  if (best && !UI.panelOpen) {
    const s = worldToScreen(new THREE.Vector3(best.x, best.y + 2.1, best.z));
    const kn = { walker: 'Zombie', runner: 'Zombie Pelari', bloater: 'Bloater', rat: best.infected ? 'Tikus Dijangkiti' : 'Tikus', dog: best.hostile ? 'Anjing Dijangkiti' : 'Anjing', npc: best.name }[best.kind];
    const extra = isZombie(best) ? `${best.name ? ' · dulu ' + best.name : ''} · Tahap virus ${best.level}${best.ai === 'chase' ? ' · MEMBURU' : best.ai === 'investigate' ? ' · menyiasat' : ''}` : best.kind === 'npc' && best.infected ? ' · batuk-batuk...' : '';
    hv.style.display = 'block'; hv.style.left = s.x + 'px'; hv.style.top = s.y + 'px'; hv.textContent = (best.alive ? '' : 'Mayat: ') + kn + extra;
  } else hv.style.display = 'none';
  // the 2D overlay: unseen things you can hear
  const g = ctx; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
  if (G.menu || !G.player.alive) return;
  const k = canvas.width / innerWidth;
  const ps = worldToScreen(new THREE.Vector3(G.player.x, G.player.y + 1, G.player.z));
  for (const e of G.nearby(G.player.x, G.player.z, 16)) {
    if (!e.alive || !hostile(e) || e.fig.root.visible) continue;
    const d = dist(e.x, e.z, G.player.x, G.player.z); if (d > 15) continue;
    const s = worldToScreen(new THREE.Vector3(e.x, e.y + 1, e.z));
    const a = Math.atan2(s.y - ps.y, s.x - ps.x);
    const r = 70, al = clamp(1 - d / 15, 0.15, 0.9) * (e.ai === 'chase' ? 1 : 0.6);
    g.save(); g.translate(ps.x * k, ps.y * k); g.rotate(a); g.fillStyle = `rgba(220,40,30,${al})`;
    g.beginPath(); g.moveTo(r * k, -9 * k); g.lineTo((r + 14) * k, 0); g.lineTo(r * k, 9 * k); g.lineTo((r + 4) * k, 0); g.closePath(); g.fill(); g.restore();
  }
  // build ghost label
}

// ---------------- screens ----------------
const OPT_SETS = {
  virusMul: [['Perlahan', 0.6], ['Biasa', 1], ['Pantas', 1.6]],
  npcs: [['Rendah', 16], ['Biasa', 28], ['Tinggi', 42]],
  loot: [['Jarang', 0.6], ['Biasa', 1], ['Banyak', 1.6]],
  weather: [['Tenang', 'tenang'], ['Biasa', 'biasa'], ['Ekstrem', 'ekstrem']],
  hourSec: [['8 min', 20], ['12 min', 30], ['20 min', 50], ['30 min', 75]],
  powerDay: [['Hari 2', 2], ['Hari 3', 3], ['Hari 5', 5], ['Tidak', 999]],
  waterDay: [['Hari 3', 3], ['Hari 4', 4], ['Hari 6', 6], ['Tidak', 999]],
  memoryMul: [['Pendek', 0.5], ['Ikut tahap virus', 1], ['Panjang', 2]],
  zombieMul: [['Sedikit', 0.5], ['Biasa', 1], ['Ramai', 1.8]],
  needsMul: [['Perlahan', 0.6], ['Biasa', 1], ['Pantas', 1.4]],
};
const OPT_LABEL = { virusMul: 'Kelajuan virus', npcs: 'Populasi penduduk', loot: 'Jumpaan barang', weather: 'Cuaca', hourSec: 'Panjang sehari', powerDay: 'Elektrik terputus', waterDay: 'Air terputus', memoryMul: 'Memori zombie', zombieMul: 'Kumpulan zombie luar', needsMul: 'Lapar & dahaga' };
const SET_OPTS = {
  quality: ['Kualiti', [['Rendah', 'rendah'], ['Sederhana', 'sederhana'], ['Tinggi', 'tinggi'], ['Ultra', 'ultra']]],
  res: ['Resolusi', [['Auto', 'auto'], ['1280x720', '1280x720'], ['1600x900', '1600x900'], ['1920x1080', '1920x1080'], ['2560x1440', '2560x1440']]],
  scale: ['Skala render', [['50%', 0.5], ['75%', 0.75], ['100%', 1], ['125%', 1.25], ['150%', 1.5]]],
  shadows: ['Bayang', [['Mati', 'mati'], ['Rendah', 'rendah'], ['Tinggi', 'tinggi'], ['Ultra', 'ultra']]],
  textures: ['Tekstur', [['Rendah', 'rendah'], ['Tinggi', 'tinggi']]],
  water: ['Pantulan air (cermin)', [['Mati', false], ['Hidup', true]]],
  fps: ['Had FPS', [['30', 30], ['60', 60], ['Tanpa had', 0]]],
  post: ['Kesan pasca (vignet, butiran, warna)', [['Mati', false], ['Hidup', true]]],
  grass: ['Rumput', [['Rendah', 'rendah'], ['Sederhana', 'sederhana'], ['Tinggi', 'tinggi'], ['Ultra', 'ultra']]],
  showFps: ['Papar FPS', [['Tidak', false], ['Ya', true]]],
  music: ['Muzik & suasana', [['0', 0], ['30%', 0.3], ['60%', 0.6], ['100%', 1]]],
  sfx: ['Kesan bunyi', [['0', 0], ['40%', 0.4], ['80%', 0.8], ['100%', 1]]],
};
function choiceRow(key, label, list, cur, on) {
  return `<div class="opt"><span>${label}</span><div class="choices">${list.map(([n, v], k) => `<button class="${v === cur ? 'on' : ''}" data-key="${key}" data-k="${k}">${n}</button>`).join('')}</div></div>`;
}
function buildMenus() {
  renderMenu(); renderControls();
}
function renderMenu() {
  const has = !!readSave();
  $('menu').innerHTML = `<div class="titlebox"><div class="kicker">PEKAN LEMBAH · 24 JAM SEBELUM</div><h1>SEHARI SEBELUM</h1><div class="sub">Satu hari biasa. Kemudian makmal itu bocor.</div>
    <div class="btns">${has ? '<button id="m_cont">Teruskan</button>' : ''}<button id="m_new" class="primary">Dunia Baharu</button><button id="m_set">Tetapan Grafik</button><button id="m_ctl">Kawalan</button></div>
    <div class="foot">Tekan <kbd>Enter</kbd> untuk dunia baharu</div></div>`;
  if (has) $('m_cont').onclick = () => continueGame();
  $('m_new').onclick = () => { scene = 'create'; renderCreate(); syncScreens(); sfx('ui'); };
  $('m_set').onclick = () => { UI.settingsBack = scene; scene = 'settings'; renderSettings(); syncScreens(); };
  $('m_ctl').onclick = () => { UI.controlsBack = scene; scene = 'controls'; syncScreens(); };
}
function renderCreate() {
  if (!UI.createOpts) UI.createOpts = Object.assign({}, DEFAULT_OPTS, { seed: Math.floor(1000 + rng() * 8999) });
  const o = UI.createOpts;
  let html = `<div class="window wide"><h2>Cipta Dunia</h2><div class="modes">` + Object.entries(MODES).map(([k, m]) => `<button class="mode ${o.mode === k ? 'on' : ''}" data-mode="${k}"><b>${m.name}</b><small>${m.desc}</small></button>`).join('') + `</div>`;
  html += `<div class="opt"><span>Benih dunia</span><div class="choices"><input id="seedin" type="number" value="${o.seed}"><button id="reroll">Rawak</button></div></div>`;
  for (const k of Object.keys(OPT_SETS)) html += choiceRow(k, OPT_LABEL[k], OPT_SETS[k], o[k]);
  html += `<div class="opt"><span>Hari persediaan</span><div class="choices"><button data-prep="1" class="${o.prep ? 'on' : ''}">Ya (bermula hari 1, 07:00)</button><button data-prep="0" class="${!o.prep ? 'on' : ''}">Tidak (terus ke wabak)</button></div></div>`;
  html += `<div class="btns row"><button id="c_back">Kembali (Esc)</button><button id="c_go" class="primary">Mula (Enter)</button></div></div>`;
  $('create').innerHTML = html;
  for (const b of $('create').querySelectorAll('.mode')) b.onclick = () => { o.mode = b.dataset.mode; const m = MODES[o.mode]; o.virusMul = m.virusMul; o.loot = m.loot; o.needsMul = m.needsMul; o.prep = m.prep; renderCreate(); sfx('ui'); };
  for (const b of $('create').querySelectorAll('.choices button[data-key]')) b.onclick = () => { o[b.dataset.key] = OPT_SETS[b.dataset.key][+b.dataset.k][1]; if (o.mode !== 'sandbox') o.mode = 'sandbox'; renderCreate(); sfx('ui'); };
  for (const b of $('create').querySelectorAll('[data-prep]')) b.onclick = () => { o.prep = b.dataset.prep === '1'; renderCreate(); };
  $('seedin').onchange = e => { o.seed = Math.max(1, Math.floor(+e.target.value) || 1); };
  $('reroll').onclick = () => { o.seed = Math.floor(1000 + rng() * 8999); renderCreate(); };
  $('c_back').onclick = () => { scene = 'title'; syncScreens(); };
  $('c_go').onclick = () => startGame();
}
function renderSettings() {
  let html = `<div class="window wide"><h2>Tetapan Grafik & Bunyi</h2>`;
  for (const [k, [label, list]] of Object.entries(SET_OPTS)) html += choiceRow(k, label, list, SETTINGS[k]);
  html += `<p class="sub">Anti-alias mengikut kualiti dan berubah selepas muat semula halaman. Pantulan air memaparkan rumah, pokok dan langit pada sungai dan tasik.</p><div class="btns row"><button id="s_back" class="primary">Kembali (Esc)</button></div></div>`;
  $('settings').innerHTML = html;
  for (const b of $('settings').querySelectorAll('.choices button')) b.onclick = () => {
    const k = b.dataset.key, v = SET_OPTS[k][1][+b.dataset.k][1];
    SETTINGS[k] = v;
    if (k === 'quality') Object.assign(SETTINGS, QUALITY_PRESETS[v]);
    applySettings(); renderSettings(); sfx('ui');
  };
  $('s_back').onclick = () => { scene = UI.settingsBack || 'title'; syncScreens(); };
}
function renderControls() {
  const rows = [['W A S D', 'Bergerak (ikut arah kamera)'], ['Tetikus', 'Menghadap / mengacu'], ['Klik kiri', 'Serang / tembak'], ['Klik kanan / Space', 'Tolak (jatuhkan zombie, kemudian hentak kepalanya)'], ['Shift', 'Lari'], ['Q', 'Menyelinap (senyap)'], ['E', 'Ambil / buka / interaksi'], ['Tab', 'Beg, badan, kraf, peta'], ['B', 'Mod bina (1-8 pilih)'], ['C', 'Kraf'], ['J', 'Peta'], ['R', 'Isi peluru'], ['F', 'Lampu suluh'], ['G', 'Lontar botol / molotov / jam loceng'], ['1 - 5', 'Slot pantas'], ['Z / X', 'Putar kamera'], ['Roda tetikus', 'Zum'], ['M', 'Senyap bunyi'], ['Esc / P', 'Jeda']];
  $('controls').innerHTML = `<div class="window"><h2>Kawalan</h2><div class="ctl">${rows.map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`).join('')}</div><h2 style="margin-top:16px">Telefon & Tablet</h2><div class="ctl"><div><kbd>Joystick kiri</kbd><span>Bergerak (tolak penuh untuk laju)</span></div><div><kbd>Serang</kbd><span>Tahan untuk menyerang; mengacu sendiri ke ancaman terdekat</span></div><div><kbd>Tolak</kbd><span>Jatuhkan zombie, kemudian Serang untuk hentak kepala</span></div><div><kbd>E</kbd><span>Interaksi; label menunjukkan tindakan</span></div><div><kbd>Lari</kbd><span>Hidup/mati lari</span></div><div><kbd>Butang kecil</kbd><span>Beg, Bina, Kraf, Peta, Selinap, Lampu, Isi, Lontar, Putar, Zum, Jeda</span></div><div><kbd>Mod bina</kbd><span>Ketik tanah/tingkap, kemudian Bina atau Buka</span></div><div><kbd>Dua jari</kbd><span>Cubit untuk zum</span></div></div><div class="btns row"><button id="k_back" class="primary">Kembali (Esc)</button></div></div>`;
  $('k_back').onclick = () => { scene = UI.controlsBack || 'title'; syncScreens(); };
}
function renderPause() {
  $('pause').innerHTML = `<div class="window"><h2>Jeda</h2><div class="btns col"><button id="p_res" class="primary">Sambung (Esc)</button><button id="p_save">Simpan Permainan</button><button id="p_set">Tetapan Grafik</button><button id="p_ctl">Kawalan</button><button id="p_menu">Menu Utama</button></div><p class="sub">Satu nyawa. Simpanan dipadam apabila anda mati.</p></div>`;
  $('p_res').onclick = () => { scene = 'play'; syncScreens(); };
  $('p_save').onclick = () => { $('p_save').textContent = saveGame() ? 'Disimpan.' : 'Gagal menyimpan.'; };
  $('p_set').onclick = () => { UI.settingsBack = 'pause'; scene = 'settings'; renderSettings(); syncScreens(); };
  $('p_ctl').onclick = () => { UI.controlsBack = 'pause'; scene = 'controls'; syncScreens(); };
  $('p_menu').onclick = () => { saveGame(); toMenu(); };
}
function renderOver() {
  $('over').innerHTML = `<div class="titlebox over"><div class="kicker">KISAH ANDA BERAKHIR DI SINI</div><h1>${G.deathCause || 'Mati'}</h1><div class="stats"><div><b>${daysSurvived()}</b><span>hari bertahan</span></div><div><b>${G.stats.kills}</b><span>zombie dibunuh</span></div><div><b>${infectedShare()}%</b><span>pekan dijangkiti</span></div></div><div class="sub">Dunia Lembah terus runtuh tanpa anda.</div><div class="btns row"><button id="o_new" class="primary">Dunia Baharu (R)</button><button id="o_menu">Menu Utama (Enter)</button></div></div>`;
  $('o_new').onclick = () => restartGame();
  $('o_menu').onclick = () => toMenu();
}
function syncScreens() {
  for (const id of ['menu', 'create', 'settings', 'controls', 'pause', 'over']) $(id).style.display = 'none';
  const map = { title: 'menu', create: 'create', settings: 'settings', controls: 'controls', pause: 'pause', over: 'over' };
  if (map[scene]) $(map[scene]).style.display = 'flex';
  if (scene === 'pause') renderPause();
  if (scene === 'over') renderOver();
  if (scene === 'title') renderMenu();
  $('hud').style.display = scene === 'play' || scene === 'pause' ? 'block' : 'none';
  $('bubbles').style.display = scene === 'play' ? 'block' : 'none';
  if (scene !== 'play' && UI.panelOpen) { UI.panelOpen = false; $('panel').style.display = 'none'; }
  $('figlabels').style.display = scene === 'figures' ? 'block' : 'none';
}
