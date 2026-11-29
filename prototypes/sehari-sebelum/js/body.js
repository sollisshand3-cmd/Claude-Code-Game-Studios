// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// The player's body: six parts with wounds (scratch, laceration, bite, fracture, burn), blood, five
// organs the virus climbs through, needs (hunger, thirst, fatigue, stamina, temperature, panic).
'use strict';

const PARTS = ['kepala', 'badan', 'lenganKiri', 'lenganKanan', 'kakiKiri', 'kakiKanan'];
const PART_NAMES = { kepala: 'Kepala', badan: 'Badan', lenganKiri: 'Lengan Kiri', lenganKanan: 'Lengan Kanan', kakiKiri: 'Kaki Kiri', kakiKanan: 'Kaki Kanan' };
const ORGANS = ['otak', 'jantung', 'paru', 'hati', 'perut'];
const ORGAN_NAMES = { otak: 'Otak', jantung: 'Jantung', paru: 'Paru-paru', hati: 'Hati', perut: 'Perut' };
// the virus climbs: blood -> liver -> lungs -> heart -> brain
const VIRUS_PATH = [['hati', 15, 45], ['paru', 35, 65], ['jantung', 55, 85], ['otak', 75, 100]];
const WOUND_NAMES = { calar: 'Calar', luka: 'Luka Dalam', gigitan: 'Gigitan', patah: 'Patah Tulang', terbakar: 'Melecur', kaca: 'Serpihan Kaca' };

function newBody() {
  const parts = {}; for (const p of PARTS) parts[p] = { hp: 100, wounds: [] };
  return {
    parts, organs: { otak: 100, jantung: 100, paru: 100, hati: 100, perut: 100 },
    blood: 100, virus: 0, infected: false, antibioticH: 0, painkillerH: 0, sickness: 0,
    hunger: 8, thirst: 10, fatigue: 10, stamina: 100, temp: 37, panic: 0, pain: 0, wet: 0, bloody: 0,
    sleeping: false, cause: null, dead: false, sickNotice: 0,
  };
}

// a hit from a creature on a part. kind: 'calar' | 'luka' | 'gigitan' | 'patah' | 'terbakar' | 'kaca'
function addWound(b, part, kind, opts = {}) {
  const P = b.parts[part];
  const w = { kind, bleed: 0, bandaged: false, dirty: false, clean: false, infected: false, heal: 0, splinted: false, virus: false };
  if (kind === 'calar') { w.bleed = 0.25; w.heal = 6; w.dirty = chance(0.25); }
  if (kind === 'luka') { w.bleed = 1; w.heal = tune.wound_heal_hours; w.dirty = chance(0.5); }
  if (kind === 'gigitan') { w.bleed = 1.4; w.heal = tune.wound_heal_hours * 1.4; w.dirty = true; }
  if (kind === 'patah') { w.bleed = 0; w.heal = tune.fracture_heal_hours; }
  if (kind === 'terbakar') { w.bleed = 0; w.heal = 16; w.dirty = chance(0.3); }
  if (kind === 'kaca') { w.bleed = 0.7; w.heal = 10; w.dirty = chance(0.4); }
  if (opts.virus) { w.virus = true; b.infected = true; b.virus = Math.max(b.virus, 1); }
  P.wounds.push(w);
  const dmg = { calar: 5, luka: 14, gigitan: 18, patah: 22, terbakar: 10, kaca: 8 }[kind] * (opts.mul || 1);
  P.hp = Math.max(0, P.hp - dmg);
  b.pain = Math.min(100, b.pain + dmg * 1.6);
  b.panic = Math.min(100, b.panic + dmg);
  if (w.bleed) b.bloody = Math.min(1, b.bloody + 0.3);
  return w;
}

function partHasFracture(b, p) { return b.parts[p].wounds.some(w => w.kind === 'patah'); }
function bodyBleeding(b) { let s = 0; for (const p of PARTS) for (const w of b.parts[p].wounds) if (w.bleed && !w.bandaged) s += w.bleed; return s; }
function bodyHealth(b) {
  let h = 0; for (const p of PARTS) h += b.parts[p].hp * (p === 'badan' ? 2 : p === 'kepala' ? 1.5 : 0.625);
  h = h / 6; // 0..100
  const org = Math.min(...ORGANS.map(o => b.organs[o]));
  return clamp(Math.min(h, b.blood * 1.1, org + 20), 0, 100);
}
function virusStage(b) {
  if (!b.infected) return 0;
  const v = b.virus; return v < 15 ? 1 : v < 35 ? 2 : v < 55 ? 3 : v < 75 ? 4 : 5;
}
const VIRUS_STAGE_TEXT = ['Tiada', 'Inkubasi (darah)', 'Merebak ke hati', 'Merebak ke paru-paru', 'Merebak ke jantung', 'Mencapai otak'];

// modifiers the rest of the game reads
function bodyMods(b) {
  const legL = b.parts.kakiKiri, legR = b.parts.kakiKanan;
  const frac = partHasFracture(b, 'kakiKiri') || partHasFracture(b, 'kakiKanan');
  const splinted = ['kakiKiri', 'kakiKanan'].every(p => b.parts[p].wounds.filter(w => w.kind === 'patah').every(w => w.splinted));
  const legHp = Math.min(legL.hp, legR.hp);
  let speed = 1;
  if (frac) speed *= splinted ? 0.7 : 0.45;
  if (legHp < 50) speed *= 0.85;
  if (b.fatigue > 80) speed *= 0.8;
  const painK = b.painkillerH > 0 ? 0.4 : 1;
  speed *= 1 - clamp((b.pain * painK - 40) / 200, 0, 0.25);
  if (b.blood < 60) speed *= 0.85;
  const armHp = (b.parts.lenganKanan.hp * 2 + b.parts.lenganKiri.hp) / 3;
  const armFrac = partHasFracture(b, 'lenganKanan') || partHasFracture(b, 'lenganKiri');
  let attack = (0.55 + armHp / 220) * (armFrac ? 0.55 : 1) * (b.fatigue > 85 ? 0.8 : 1);
  const staminaMax = 40 + 60 * (b.organs.jantung / 100) * (0.5 + b.organs.paru / 200);
  const regen = (b.organs.paru / 100) * (b.hunger > 85 ? 0.5 : 1) * (b.fatigue > 85 ? 0.6 : 1);
  return {
    speed, canRun: !frac || splinted, limp: frac ? (splinted ? 0.5 : 1) : legHp < 50 ? 0.4 : 0, attack, staminaMax, regen,
    aimShake: clamp((b.panic / 100) * 0.08 + (armFrac ? 0.08 : 0) + (b.parts.kepala.hp < 50 ? 0.04 : 0), 0, 0.25),
    blur: clamp((100 - b.parts.kepala.hp) / 120 + (b.blood < 55 ? (55 - b.blood) / 60 : 0) + (b.fatigue > 90 ? 0.3 : 0), 0, 1),
  };
}

// hours: game hours passed this step. env: {wet, cold, warmth, indoors, sleeping, nearFire}
function tickBody(b, hours, env) {
  if (b.dead) return;
  const sl = b.sleeping;
  b.hunger = clamp(b.hunger + tune.hunger_rate * hours * (sl ? 0.5 : 1) * (b.organs.perut < 50 ? 1.4 : 1), 0, 100);
  b.thirst = clamp(b.thirst + tune.thirst_rate * hours * (sl ? 0.5 : 1) * (env.temp > 37.4 ? 1.3 : 1), 0, 100);
  b.fatigue = clamp(b.fatigue + (sl ? -tune.fatigue_rate * 3.2 * (env.bed ? 1.3 : 0.8) : tune.fatigue_rate) * hours, 0, 100);
  b.antibioticH = Math.max(0, b.antibioticH - hours); b.painkillerH = Math.max(0, b.painkillerH - hours);
  b.pain = Math.max(0, b.pain - hours * 8);
  b.panic = Math.max(0, b.panic - hours * (env.indoors ? 30 : 14));
  b.bloody = Math.max(0, b.bloody - hours * (env.rain ? 0.4 : 0.05));
  // wet and temperature
  b.wet = clamp(b.wet + (env.rain && !env.indoors && !env.rainproof ? hours * 3 : -hours * (env.nearFire ? 3 : 0.6)), 0, 1);
  const target = 37 - b.wet * 1.8 * (env.night ? 1.4 : 1) - (env.night && !env.indoors ? 0.5 : 0) + (env.nearFire ? 1.5 : 0) + (env.warm || 0) * 0.15 + (b.sickness > 30 ? 1.2 : 0) + (b.infected && b.virus > 20 ? 1.4 : 0);
  b.temp += (target - b.temp) * clamp(hours * 0.8, 0, 1);
  if (b.temp < 35.2) { b.organs.paru = Math.max(0, b.organs.paru - hours * 3); b.sickness = Math.min(100, b.sickness + hours * 4); }
  // sickness from bad food/water/cold
  if (b.sickness > 0) { b.sickness = Math.max(0, b.sickness - hours * 3); if (b.sickness > 40) { b.organs.perut = Math.max(0, b.organs.perut - hours * 2); b.thirst = Math.min(100, b.thirst + hours * 3); } }
  // wounds: bleeding, infection, healing
  let bleed = 0;
  for (const p of PARTS) {
    const P = b.parts[p];
    for (const w of P.wounds) {
      if (w.bleed > 0) { const rate = w.bleed * (w.bandaged ? 0.08 : 1); bleed += rate; if (w.bandaged) w.bleed = Math.max(0, w.bleed - hours * 0.12); }
      if (w.dirty && !w.clean && !w.infected && (w.kind !== 'patah')) { if (rng() < hours * 0.06) w.infected = true; }
      if (w.infected) { P.hp = Math.max(0, P.hp - hours * 2.2); b.temp = Math.min(40, b.temp + hours * 0.1); if (b.antibioticH > 0) { w.infected = false; w.dirty = false; } }
      const healRate = (w.bandaged || w.kind === 'calar' ? 1 : 0.4) * (w.kind === 'patah' ? (w.splinted ? 1 : 0.15) : 1) * (b.hunger < 70 && b.thirst < 70 ? 1 : 0.4) * (sl ? 1.6 : 1) * (w.infected ? 0 : 1);
      w.heal -= hours * healRate;
    }
    const before = P.wounds.length;
    P.wounds = P.wounds.filter(w => w.heal > 0);
    if (P.wounds.length < before) logMsg(`${PART_NAMES[p]}: luka sudah sembuh.`, 'good');
    if (!P.wounds.some(w => w.infected) && P.hp < 100) P.hp = Math.min(100, P.hp + hours * (P.wounds.length ? 0.8 : 2.5) * (b.hunger < 70 ? 1 : 0.3));
  }
  b.blood = clamp(b.blood - bleed * tune.bleed_rate * hours + (bleed < 0.05 && b.thirst < 80 ? hours * 1.2 : 0), 0, 100);
  // the virus
  if (b.infected) {
    const mul = (b.antibioticH > 0 ? tune.antibiotic_slow : 1) * world.opts.virusMul;
    b.virus = Math.min(100, b.virus + tune.virus_rate * hours * mul);
    for (const [o, from, to] of VIRUS_PATH) if (b.virus > from) b.organs[o] = Math.max(0, Math.min(b.organs[o], 100 - (b.virus - from) / (to - from) * 85));
    if (b.virus > 35) b.fatigue = Math.min(100, b.fatigue + hours * 1.5);
    if (b.virus >= 100) return die(b, 'virus');
  } else {
    for (const o of ORGANS) if (b.organs[o] < 100 && b.sickness < 20) b.organs[o] = Math.min(100, b.organs[o] + hours * 0.8);
  }
  // starvation and thirst
  if (b.hunger >= 100) { b.organs.perut = Math.max(0, b.organs.perut - hours * 6); b.parts.badan.hp = Math.max(0, b.parts.badan.hp - hours * 4); }
  if (b.thirst >= 100) { b.organs.otak = Math.max(0, b.organs.otak - hours * 5); b.organs.hati = Math.max(0, b.organs.hati - hours * 4); }
  // deaths
  if (b.blood <= 25) return die(b, 'blood');
  if (b.parts.kepala.hp <= 0) return die(b, 'head');
  if (b.parts.badan.hp <= 0) return die(b, b.hunger >= 100 ? 'hunger' : 'zombie');
  if (b.organs.otak <= 0 || b.organs.jantung <= 0) return die(b, b.thirst >= 100 ? 'thirst' : 'organ');
  if (b.temp < 32) return die(b, 'cold');
}

function die(b, cause) { if (b.dead) return; b.dead = true; b.cause = cause; }

// treatments. returns a message or null when it cannot be done
function treat(b, part, how, inv) {
  const P = b.parts[part];
  if (how === 'balut' || how === 'balut_kotor') {
    const w = P.wounds.find(w => w.bleed > 0 && !w.bandaged) || P.wounds.find(w => !w.bandaged && w.kind !== 'patah');
    if (!w) return null;
    w.bandaged = true; if (how === 'balut_kotor' && chance(0.5)) w.dirty = true;
    return `${PART_NAMES[part]} dibalut.`;
  }
  if (how === 'basmi') { const ws = P.wounds.filter(w => w.kind !== 'patah'); if (!ws.length) return null; ws.forEach(w => { w.clean = true; w.dirty = false; }); b.pain = Math.min(100, b.pain + 10); return `${PART_NAMES[part]} dibersihkan.`; }
  if (how === 'belat') { const w = P.wounds.find(w => w.kind === 'patah' && !w.splinted); if (!w) return null; w.splinted = true; return `${PART_NAMES[part]} dibelat.`; }
  if (how === 'buka') { const w = P.wounds.find(w => w.bandaged); if (!w) return null; w.bandaged = false; return 'Balutan dibuka.'; }
  return null;
}
