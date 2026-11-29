// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// Procedural sound through Web Audio: positional one-shots, rain/wind/insect beds, the dread drone,
// heartbeat, TV/radio babble. Uses the starter's audio context (startAudio) and mute.
'use strict';

const SND = { ready: false, beds: {}, listener: { x: 0, z: 0, rx: 1, rz: 0 } };
function initSound() {
  if (SND.ready || !audio) return;
  const ac = audio.ac;
  SND.ac = ac;
  SND.sfx = ac.createGain(); SND.sfx.gain.value = SETTINGS.sfx; SND.sfx.connect(audio.out);
  SND.music = ac.createGain(); SND.music.gain.value = SETTINGS.music; SND.music.connect(audio.out);
  SND.indoor = ac.createBiquadFilter(); SND.indoor.type = 'lowpass'; SND.indoor.frequency.value = 10000; SND.indoor.connect(SND.sfx);
  // noise buffers
  const len = ac.sampleRate * 2;
  const white = ac.createBuffer(1, len, ac.sampleRate), brown = ac.createBuffer(1, len, ac.sampleRate);
  const w = white.getChannelData(0), b = brown.getChannelData(0); let last = 0, st = 1234567;
  for (let i = 0; i < len; i++) { st = (st * 16807) % 2147483647; const r = st / 2147483647 * 2 - 1; w[i] = r; last = (last + 0.02 * r) / 1.02; b[i] = last * 3.5; }
  SND.white = white; SND.brown = brown;
  // impulse for reverb
  const ir = ac.createBuffer(2, ac.sampleRate * 1.6, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) { st = (st * 16807) % 2147483647; d[i] = (st / 2147483647 * 2 - 1) * Math.pow(1 - i / d.length, 3); } }
  SND.verb = ac.createConvolver(); SND.verb.buffer = ir; SND.verbGain = ac.createGain(); SND.verbGain.gain.value = 0.35; SND.verb.connect(SND.verbGain).connect(SND.sfx);
  // beds
  SND.beds.rain = bed(brown, 'bandpass', 1400, 0.5, SND.sfx);
  SND.beds.rain2 = bed(white, 'highpass', 5000, 0.7, SND.sfx);
  SND.beds.wind = bed(brown, 'lowpass', 400, 1, SND.sfx);
  SND.beds.static = bed(white, 'bandpass', 2400, 2, SND.sfx);
  // dread drone
  const dg = ac.createGain(); dg.gain.value = 0; dg.connect(SND.music);
  const flt = ac.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 300; flt.Q.value = 6; flt.connect(dg);
  for (const f of [41.2, 41.7, 61.7, 82.4]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = ac.createGain(); g.gain.value = 0.12; o.connect(g).connect(flt); o.start(); }
  const lfo = ac.createOscillator(); lfo.frequency.value = 0.07; const lg = ac.createGain(); lg.gain.value = 180; lfo.connect(lg).connect(flt.frequency); lfo.start();
  SND.drone = { g: dg, f: flt };
  // calm pad for safe moments / the day before
  const pg = ac.createGain(); pg.gain.value = 0; pg.connect(SND.music);
  const pf = ac.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 900; pf.connect(pg);
  for (const f of [196, 246.9, 293.7, 392]) { const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = rr(-8, 8); const g = ac.createGain(); g.gain.value = 0.05; o.connect(g).connect(pf); o.start(); }
  SND.pad = { g: pg };
  SND.ready = true;
  SND.nextBird = 0; SND.nextCricket = 0; SND.nextBeat = 0; SND.nextBabble = 0;
}
function bed(buf, type, freq, q, dest) {
  const ac = SND.ac; const s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(dest); s.start();
  return { g, f };
}
function setBed(b, v, t = 0.4) { if (!SND.ready) return; b.g.gain.setTargetAtTime(muted ? 0 : v, SND.ac.currentTime, t); }

// positional routing: volume by distance from the listener, pan by side
function route(x, z, vol, range) {
  const ac = SND.ac;
  const g = ac.createGain();
  let v = vol, pan = 0;
  if (x !== undefined) {
    const dx = x - SND.listener.x, dz = z - SND.listener.z, d = Math.hypot(dx, dz);
    v *= clamp(1 - d / range, 0, 1) ** 1.4;
    pan = clamp((dx * SND.listener.rx + dz * SND.listener.rz) / 12, -0.9, 0.9);
  }
  g.gain.value = v;
  const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
  if (p) { p.pan.value = pan; g.connect(p).connect(SND.indoor); } else g.connect(SND.indoor);
  return { g, v };
}
function env(g, t, a, d, peak) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function noiseHit(dest, t, dur, type, freq, q, peak, buf) {
  const ac = SND.ac; const s = ac.createBufferSource(); s.buffer = buf || SND.white;
  s.playbackRate.value = 0.8 + rng() * 0.4;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); env(g, t, 0.004, dur, peak); s.connect(f).connect(g).connect(dest); s.start(t, rng() * 1.5); s.stop(t + dur + 0.05);
  return f;
}
function oscHit(dest, t, dur, type, f0, f1, peak) {
  const ac = SND.ac; const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ac.createGain(); env(g, t, 0.005, dur, peak); o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  return o;
}

function sfx(name, x, z, vol = 1) {
  if (!SND.ready || muted) return;
  const ac = SND.ac, t = ac.currentTime;
  const R = (range) => route(x, z, vol, range);
  let r;
  switch (name) {
    case 'step': r = R(14); if (r.v < 0.01) return; noiseHit(r.g, t, 0.06, 'bandpass', 900 + rng() * 400, 1.2, 0.25); break;
    case 'stepWet': r = R(14); if (r.v < 0.01) return; noiseHit(r.g, t, 0.09, 'bandpass', 2400, 0.8, 0.25); break;
    case 'stepWood': r = R(14); if (r.v < 0.01) return; noiseHit(r.g, t, 0.05, 'lowpass', 600, 2, 0.35); oscHit(r.g, t, 0.05, 'sine', 160, 90, 0.15); break;
    case 'swing': r = R(16); noiseHit(r.g, t, 0.18, 'bandpass', 1200, 0.7, 0.3).frequency.exponentialRampToValueAtTime(400, t + 0.18); break;
    case 'hitFlesh': r = R(25); noiseHit(r.g, t, 0.12, 'lowpass', 700, 1, 0.9); oscHit(r.g, t, 0.12, 'sine', 120, 50, 0.7); noiseHit(r.g, t + 0.02, 0.15, 'bandpass', 1800, 2, 0.25); break;
    case 'hitMetal': r = R(30); oscHit(r.g, t, 0.4, 'triangle', 820, 780, 0.35); oscHit(r.g, t, 0.3, 'square', 1240, 1200, 0.08); noiseHit(r.g, t, 0.08, 'highpass', 3000, 1, 0.3); break;
    case 'hitWood': r = R(30); noiseHit(r.g, t, 0.12, 'lowpass', 500, 3, 0.8); oscHit(r.g, t, 0.15, 'sine', 140, 70, 0.6); break;
    case 'hammer': r = R(40); oscHit(r.g, t, 0.08, 'square', 1600, 1500, 0.12); noiseHit(r.g, t, 0.06, 'bandpass', 2500, 4, 0.5); oscHit(r.g, t, 0.1, 'sine', 200, 100, 0.4); break;
    case 'gun': { r = R(120); noiseHit(r.g, t, 0.25, 'lowpass', 3000, 0.5, 1.2); oscHit(r.g, t, 0.3, 'sine', 140, 40, 1.1); const v = ac.createGain(); v.gain.value = 0.7; r.g.connect(v); v.connect(SND.verb); noiseHit(v, t, 0.6, 'lowpass', 1200, 0.5, 0.6); GFX.shake = Math.max(GFX.shake, 0.25); break; }
    case 'shotgun': { r = R(140); noiseHit(r.g, t, 0.4, 'lowpass', 2200, 0.5, 1.5); oscHit(r.g, t, 0.45, 'sine', 100, 30, 1.4); const v = ac.createGain(); v.gain.value = 0.8; r.g.connect(v); v.connect(SND.verb); noiseHit(v, t, 0.9, 'lowpass', 900, 0.5, 0.8); GFX.shake = Math.max(GFX.shake, 0.45); break; }
    case 'empty': r = R(10); oscHit(r.g, t, 0.03, 'square', 2200, 2000, 0.15); break;
    case 'reload': r = R(12); oscHit(r.g, t, 0.04, 'square', 900, 800, 0.15); oscHit(r.g, t + 0.25, 0.05, 'square', 600, 500, 0.2); break;
    case 'glass': r = R(50); noiseHit(r.g, t, 0.35, 'highpass', 4000, 1, 0.8); for (let k = 0; k < 6; k++) oscHit(r.g, t + rng() * 0.3, 0.12, 'sine', 3000 + rng() * 3000, 2500, 0.15); break;
    case 'door': r = R(20); noiseHit(r.g, t, 0.25, 'bandpass', 500, 4, 0.35); oscHit(r.g, t, 0.3, 'sine', 220, 180, 0.1); break;
    case 'bash': r = R(40); noiseHit(r.g, t, 0.2, 'lowpass', 400, 2, 1.0); oscHit(r.g, t, 0.2, 'sine', 90, 50, 0.8); break;
    case 'break': r = R(50); noiseHit(r.g, t, 0.6, 'lowpass', 900, 1, 1.0); for (let k = 0; k < 4; k++) noiseHit(r.g, t + rng() * 0.3, 0.1, 'bandpass', 600 + rng() * 600, 3, 0.4); break;
    case 'groan': {
      r = R(26); if (r.v < 0.01) return;
      const o = ac.createOscillator(); o.type = 'sawtooth'; const f0 = 70 + rng() * 50; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (0.7 + rng() * 0.2), t + 1.2);
      const vib = ac.createOscillator(); vib.frequency.value = 5 + rng() * 4; const vg = ac.createGain(); vg.gain.value = 6; vib.connect(vg).connect(o.frequency);
      const f1 = ac.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 450 + rng() * 200; f1.Q.value = 4;
      const f2 = ac.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1100 + rng() * 300; f2.Q.value = 5;
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.3); g.gain.linearRampToValueAtTime(0.0001, t + 1.3);
      o.connect(f1).connect(g); o.connect(f2).connect(g); g.connect(r.g); o.start(t); vib.start(t); o.stop(t + 1.4); vib.stop(t + 1.4);
      break;
    }
    case 'shriek': { r = R(45); const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(380, t); o.frequency.linearRampToValueAtTime(620, t + 0.25); o.frequency.linearRampToValueAtTime(300, t + 0.9); const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 2; const g = ac.createGain(); env(g, t, 0.05, 0.9, 0.6); o.connect(f).connect(g).connect(r.g); o.start(t); o.stop(t + 1); noiseHit(r.g, t, 0.8, 'bandpass', 2500, 1, 0.3); break; }
    case 'bark': r = R(45); for (let k = 0; k < 2; k++) { oscHit(r.g, t + k * 0.22, 0.12, 'sawtooth', 520, 260, 0.4); noiseHit(r.g, t + k * 0.22, 0.1, 'bandpass', 900, 2, 0.4); } break;
    case 'growl': r = R(20); { const o = oscHit(r.g, t, 0.8, 'sawtooth', 90, 70, 0.3); } break;
    case 'squeak': r = R(12); oscHit(r.g, t, 0.06, 'sine', 3800, 4600, 0.15); oscHit(r.g, t + 0.08, 0.05, 'sine', 4200, 3600, 0.12); break;
    case 'cough': r = R(18); for (let k = 0; k < 3; k++) noiseHit(r.g, t + k * 0.18, 0.12, 'bandpass', 700, 1.5, 0.5); break;
    case 'scream': { r = R(60); const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(700, t); o.frequency.linearRampToValueAtTime(1100, t + 0.3); o.frequency.linearRampToValueAtTime(500, t + 1.2); const vib = ac.createOscillator(); vib.frequency.value = 8; const vg = ac.createGain(); vg.gain.value = 30; vib.connect(vg).connect(o.frequency); const g = ac.createGain(); env(g, t, 0.05, 1.2, 0.45); o.connect(g).connect(r.g); o.start(t); vib.start(t); o.stop(t + 1.3); vib.stop(t + 1.3); break; }
    case 'hurt': r = R(10); noiseHit(r.g, t, 0.18, 'bandpass', 500, 2, 0.6); oscHit(r.g, t, 0.2, 'sawtooth', 220, 130, 0.25); break;
    case 'explode': { r = R(90); noiseHit(r.g, t, 0.9, 'lowpass', 800, 0.5, 1.6, SND.brown); oscHit(r.g, t, 0.7, 'sine', 80, 25, 1.3); noiseHit(r.g, t + 0.05, 0.4, 'bandpass', 1500, 1, 0.6); GFX.shake = Math.max(GFX.shake, 0.8); break; }
    case 'thunder': { r = route(undefined, undefined, vol, 1); noiseHit(r.g, t, 3.5, 'lowpass', 220, 0.6, 1.2, SND.brown); noiseHit(r.g, t + 0.1, 1.2, 'lowpass', 900, 0.4, 0.5, SND.brown); break; }
    case 'fire': r = R(10); if (r.v < 0.01) return; for (let k = 0; k < 3; k++) noiseHit(r.g, t + rng() * 0.3, 0.03, 'highpass', 2500, 1, 0.12); break;
    case 'alarm': r = R(70); for (let k = 0; k < 4; k++) oscHit(r.g, t + k * 0.12, 0.08, 'square', 2600, 2600, 0.12); break;
    case 'carAlarm': r = R(90); for (let k = 0; k < 4; k++) oscHit(r.g, t + k * 0.25, 0.22, 'square', k % 2 ? 900 : 1300, k % 2 ? 900 : 1300, 0.15); break;
    case 'pickup': r = R(6); oscHit(r.g, t, 0.06, 'sine', 700, 1000, 0.12); break;
    case 'eat': r = R(6); for (let k = 0; k < 3; k++) noiseHit(r.g, t + k * 0.15, 0.06, 'bandpass', 1800, 2, 0.25); break;
    case 'drink': r = R(6); for (let k = 0; k < 3; k++) oscHit(r.g, t + k * 0.2, 0.12, 'sine', 300, 500, 0.15); break;
    case 'zip': r = R(6); noiseHit(r.g, t, 0.15, 'bandpass', 3000, 2, 0.2); break;
    case 'ui': r = route(undefined, undefined, vol, 1); oscHit(r.g, t, 0.05, 'sine', 900, 700, 0.08); break;
    case 'heart': r = route(undefined, undefined, vol, 1); oscHit(r.g, t, 0.12, 'sine', 70, 40, 0.6); oscHit(r.g, t + 0.18, 0.1, 'sine', 60, 35, 0.4); break;
    case 'bird': r = R(40); { const b = 2400 + rng() * 1800; for (let k = 0; k < 3 + Math.floor(rng() * 3); k++) oscHit(r.g, t + k * 0.11, 0.08, 'sine', b, b * (1.2 + rng() * 0.3), 0.1); } break;
    case 'cricket': r = R(30); for (let k = 0; k < 6; k++) oscHit(r.g, t + k * 0.05, 0.03, 'sine', 4600, 4500, 0.03); break;
    case 'heli': r = R(200); for (let k = 0; k < 16; k++) noiseHit(r.g, t + k * 0.09, 0.05, 'lowpass', 300, 1, 0.5, SND.brown); break;
    case 'babble': r = R(14); if (r.v < 0.01) return; for (let k = 0; k < 6; k++) { const f = noiseHit(r.g, t + k * 0.11, 0.09, 'bandpass', 500 + rng() * 900, 6, 0.25); } break;
    case 'siren': r = R(260); { const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(500, t); o.frequency.linearRampToValueAtTime(900, t + 1.5); o.frequency.linearRampToValueAtTime(500, t + 3); const g = ac.createGain(); env(g, t, 0.5, 2.6, 0.18); o.connect(g).connect(r.g); o.start(t); o.stop(t + 3.2); } break;
  }
}

// per frame: listener, beds, drone, ambient life. ctx: {x,z,angle,indoors,rain,wind,danger,night,day,panic,radio,tvNear}
function updateSound(dt, c) {
  if (!SND.ready) return;
  SND.sfx.gain.value = SETTINGS.sfx; SND.music.gain.value = SETTINGS.music;
  SND.listener.x = c.x; SND.listener.z = c.z; SND.listener.rx = Math.cos(c.angle); SND.listener.rz = -Math.sin(c.angle);
  SND.indoor.frequency.setTargetAtTime(c.indoors ? 1400 : 10000, SND.ac.currentTime, 0.2);
  setBed(SND.beds.rain, c.rain * (c.indoors ? 0.25 : 0.55)); setBed(SND.beds.rain2, c.rain * (c.indoors ? 0.02 : 0.12));
  setBed(SND.beds.wind, 0.05 + c.wind * 0.35);
  setBed(SND.beds.static, c.radio ? 0.03 : 0, 0.1);
  SND.drone.g.gain.setTargetAtTime(muted ? 0 : clamp(0.05 + c.danger * 0.5 + (c.night ? 0.12 : 0), 0, 0.7) * (c.dayBefore ? 0.2 : 1), SND.ac.currentTime, 1.5);
  SND.drone.f.frequency.setTargetAtTime(200 + c.danger * 900, SND.ac.currentTime, 1.0);
  SND.pad.g.gain.setTargetAtTime(muted ? 0 : (c.safe ? 0.5 : c.dayBefore ? 0.35 : 0) * (1 - c.danger), SND.ac.currentTime, 2.0);
  const now = c.time;
  if (!c.night && c.dayBefore && c.rain < 0.3 && now > SND.nextBird) { SND.nextBird = now + rr(1.5, 5); sfx('bird', c.x + rr(-25, 25), c.z + rr(-25, 25), 0.8); }
  if (c.night && !c.indoors && c.rain < 0.3 && now > SND.nextCricket) { SND.nextCricket = now + rr(0.6, 2); sfx('cricket', c.x + rr(-15, 15), c.z + rr(-15, 15), 0.6); }
  if (c.panic > 55 && now > SND.nextBeat) { SND.nextBeat = now + lerp(0.9, 0.42, (c.panic - 55) / 45); sfx('heart', undefined, undefined, 0.5 + c.panic / 200); }
  if (c.talkSrc && now > SND.nextBabble) { SND.nextBabble = now + rr(0.8, 1.6); sfx('babble', c.talkSrc.x, c.talkSrc.z, 0.6); }
}
