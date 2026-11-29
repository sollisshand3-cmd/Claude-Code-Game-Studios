// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// Phone and tablet controls: a move stick, attack / shove / interact buttons with auto-aim, a column
// of small buttons for the keyboard's other keys, tap-to-place building and pinch zoom.
'use strict';

const TOUCH = { on: false, stick: { x: 0, y: 0, id: null, cx: 0, cy: 0 }, attack: false, run: false, pinch: null, built: false };
const isTouchDevice = () => (window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window || navigator.maxTouchPoints > 0;

function enableTouch() {
  if (TOUCH.on) return;
  TOUCH.on = true;
  document.body.classList.add('touch');
  if (!TOUCH.built) buildTouchUI();
  syncTouch();
}
function tapKey(code) { startAudio(); hit.add(code); }

function buildTouchUI() {
  TOUCH.built = true;
  const root = document.createElement('div'); root.id = 'touch';
  root.innerHTML = `
    <div id="t_stick"><div id="t_knob"></div></div>
    <div id="t_actions">
      <button id="t_e" class="tb big2"><b>E</b><span id="t_elabel">Interaksi</span></button>
      <button id="t_shove" class="tb mid">Tolak</button>
      <button id="t_attack" class="tb big">Serang</button>
      <button id="t_run" class="tb mid">Lari</button>
    </div>
    <div id="t_build"><button id="t_place" class="tb mid">Bina</button><button id="t_remove" class="tb mid">Buka</button></div>
    <div id="t_utils">
      <button class="tb sm" data-k="Tab">Beg</button><button class="tb sm" data-k="KeyB">Bina</button>
      <button class="tb sm" data-k="KeyC">Kraf</button><button class="tb sm" data-k="KeyJ">Peta</button>
      <button class="tb sm" data-k="KeyQ">Selinap</button><button class="tb sm" data-k="KeyF">Lampu</button>
      <button class="tb sm" data-k="KeyR">Isi</button><button class="tb sm" data-k="KeyG">Lontar</button>
      <button class="tb sm" data-k="KeyZ">Putar</button><button class="tb sm" id="t_zin">Zum +</button>
      <button class="tb sm" id="t_zout">Zum -</button><button class="tb sm" data-k="Escape">Jeda</button>
    </div>`;
  document.body.appendChild(root);
  // move stick: anywhere in the lower-left quarter starts it under the finger
  const st = TOUCH.stick, base = document.getElementById('t_stick'), knob = document.getElementById('t_knob');
  base.addEventListener('pointerdown', e => {
    startAudio(); st.id = e.pointerId; base.setPointerCapture(e.pointerId);
    const r = base.getBoundingClientRect(); st.cx = r.left + r.width / 2; st.cy = r.top + r.height / 2; moveStick(e);
  });
  const moveStick = e => {
    if (e.pointerId !== st.id) return;
    const R = 52; let dx = e.clientX - st.cx, dy = e.clientY - st.cy; const d = Math.hypot(dx, dy);
    if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    st.x = dx / R; st.y = dy / R; knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  base.addEventListener('pointermove', moveStick);
  const endStick = e => { if (e.pointerId !== st.id) return; st.id = null; st.x = st.y = 0; knob.style.transform = ''; };
  base.addEventListener('pointerup', endStick); base.addEventListener('pointercancel', endStick);
  // held buttons
  const hold = (id, on, off) => { const b = document.getElementById(id); b.addEventListener('pointerdown', e => { e.preventDefault(); startAudio(); b.setPointerCapture(e.pointerId); b.classList.add('down'); on(); }); const up = () => { b.classList.remove('down'); off && off(); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); };
  hold('t_attack', () => { TOUCH.attack = true; }, () => { TOUCH.attack = false; });
  hold('t_shove', () => tapKey('Space'));
  hold('t_e', () => tapKey('KeyE'));
  hold('t_run', () => { TOUCH.run = !TOUCH.run; document.getElementById('t_run').classList.toggle('on', TOUCH.run); });
  hold('t_place', () => { const p = G.player; if (G.buildMode && G.buildTarget) { if (G.buildTarget.ok) placeBuild(p, BUILDS[G.buildSel], G.buildTarget); else logMsg(G.buildTarget.why || 'Tidak boleh bina di sini.', 'warn'); } });
  hold('t_remove', () => { if (G.buildMode) dismantleAt(G.player); });
  hold('t_zin', () => { GFX.zoomTarget = clamp(GFX.zoomTarget - 4, 10, 50); });
  hold('t_zout', () => { GFX.zoomTarget = clamp(GFX.zoomTarget + 4, 10, 50); });
  for (const b of root.querySelectorAll('[data-k]')) hold(b.id || (b.id = 't_' + b.dataset.k), () => {
    tapKey(b.dataset.k);
    if (b.dataset.k === 'KeyB') setTimeoutGame(() => { if (G.buildMode) aimBuildAhead(); }, 2);
  });
  root.addEventListener('contextmenu', e => e.preventDefault());
}

// in build mode the ghost starts a step and a half in front of the player
function aimBuildAhead() {
  const p = G.player; const s = worldToScreen(new THREE.Vector3(p.x + Math.sin(p.rot) * 1.6, p.y, p.z + Math.cos(p.rot) * 1.6));
  INPUT.mx = s.x; INPUT.my = s.y;
}

// turn toward the nearest visible threat in reach before a touch attack
function touchAutoAim(p) {
  const w = p.equip.senjata; const gun = w && ITEMS[w.id].cat === 'api';
  const range = gun ? ITEMS[w.id].reach * 0.9 : (w ? ITEMS[w.id].reach : 1.2) + 2.2;
  let best = null, bd = range;
  for (const e of G.nearby(p.x, p.z, range)) {
    if (e === p || !e.alive || !hostile(e) || !e.fig.root.visible) continue;
    const d = dist(p.x, p.z, e.x, e.z); if (d < bd && losClear(p.x, p.z, e.x, e.z, true)) { bd = d; best = e; }
  }
  if (best) p.rot = Math.atan2(best.x - p.x, best.z - p.z);
}

// show only what fits the scene
function syncTouch() {
  if (!TOUCH.on) return;
  const r = document.getElementById('touch'); if (!r) return;
  const play = scene === 'play' && G && G.player && G.player.alive;
  r.style.display = play ? 'block' : 'none';
  document.getElementById('t_build').style.display = play && G.buildMode ? 'flex' : 'none';
  for (const id of ['t_stick', 't_actions']) document.getElementById(id).style.display = play && UI.panelOpen ? 'none' : '';
  const lab = document.getElementById('t_elabel'), eb = document.getElementById('t_e');
  const it = play && G.player.interact && !G.action && !UI.panelOpen ? G.player.interact.label : '';
  lab.textContent = it || 'Interaksi'; eb.classList.toggle('dim', !it);
}

// pinch to zoom on the 3D view
function touchPinch(e, kind) {
  const P = TOUCH.pinch || (TOUCH.pinch = { pts: new Map(), d0: 0, z0: 0 });
  if (kind === 'down') P.pts.set(e.pointerId, [e.clientX, e.clientY]);
  else if (kind === 'move' && P.pts.has(e.pointerId)) P.pts.set(e.pointerId, [e.clientX, e.clientY]);
  else if (kind === 'up') P.pts.delete(e.pointerId);
  if (P.pts.size === 2) {
    const [a, b] = [...P.pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (kind === 'down') { P.d0 = d; P.z0 = GFX.zoomTarget; }
    else if (P.d0 > 0) GFX.zoomTarget = clamp(P.z0 * P.d0 / Math.max(20, d), 10, 50);
    return true;
  }
  return false;
}
