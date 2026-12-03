// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do the president's decisions (economy, policy, doctrine, intelligence) visibly change how intelligent soldiers fight in a god-view ragdoll battle?
// Date: 2026-12-03
'use strict';
// people.js: every soldier is a person. A name, a personality trait, one of three kinds of
// intelligence (Tactical, Technical, Psychological), an IQ that grows with experience, an
// initiative that comes from the nation's doctrine, and lessons learned from what they survived.

const IQ_TYPES = {
  tac: { name: 'Tactical', short: 'TAC', role: 'Front line', color: '#b8432f', desc: ['Reads enemy movement, knows when', 'to push or fall back, strong up close.'] },
  tech: { name: 'Technical', short: 'TEC', role: 'Gunner / engineer', color: '#c9902c', desc: ['Slow in a firefight, but crews the', 'field guns, mends bridges, saves ammo.'] },
  psy: { name: 'Psych & Intel', short: 'PSY', role: 'Agent', color: '#6c4f8c', desc: ['Disguised behind enemy lines:', 'sabotage and broken morale, no shots.'] },
  cmd: { name: 'Commander', short: 'CMD', role: 'Leader', color: '#d9b45a', desc: ['Holds dependent soldiers in formation', 'inside the aura. If sniped: chaos.'] },
};

// A trait is a personality: it moves morale, nerve, aim, speed and how far a soldier bends orders.
const TRAITS = {
  brave: { name: 'Brave', line: 'goes first, fears little', morale: 15, nerve: 0.3, ini: 0 },
  cautious: { name: 'Cautious', line: 'hugs cover, falls back early', morale: 0, nerve: 0.1, cover: 1, rout: 10, ini: 0.05 },
  hothead: { name: 'Hothead', line: 'charges, forgets cover', morale: 8, nerve: 0.2, charge: 1, acc: -0.1, ini: 0.15 },
  calm: { name: 'Calm', line: 'steady aim under fire', nerve: 0.45, acc: 0.12, ini: 0 },
  nervous: { name: 'Nervous', line: 'pinned easily, shaky hands', morale: -10, nerve: -0.3, acc: -0.08, ini: -0.05 },
  loyal: { name: 'Loyal', line: 'follows orders to the letter', morale: 5, ini: -0.45 },
  maverick: { name: 'Maverick', line: 'trusts own judgement over orders', ini: 0.45 },
  cheerful: { name: 'Cheerful', line: 'lifts the spirits of those near', morale: 5, cheer: 1, ini: 0 },
  grim: { name: 'Grim', line: 'unmoved when comrades fall', grim: 1, ini: 0 },
  marksman: { name: 'Marksman', line: 'hunts officers and gunners', acc: 0.18, sniper: 1, ini: 0.05 },
};
const TRAIT_KEYS = Object.keys(TRAITS);

const FIRST = {
  aster: ['Arthur', 'Ben', 'Callum', 'Daniel', 'Edgar', 'Felix', 'George', 'Harry', 'Isaac', 'Jack', 'Leo', 'Miles', 'Noah', 'Oscar', 'Percy', 'Rory', 'Sam', 'Theo', 'Walter', 'Wes', 'Alfie', 'Bert', 'Cyril', 'Ned'],
  varn: ['Anton', 'Boris', 'Dmitri', 'Emil', 'Fedor', 'Gregor', 'Ivo', 'Jarek', 'Karel', 'Lev', 'Milo', 'Oleg', 'Pavel', 'Radek', 'Stas', 'Viktor', 'Yuri', 'Zoltan'],
  olm: ['Aksel', 'Bjorn', 'Einar', 'Finn', 'Gunnar', 'Halvar', 'Ivar', 'Jorn', 'Knut', 'Leif', 'Magnus', 'Nils', 'Odd', 'Rune', 'Sten', 'Tor', 'Ulf', 'Vidar'],
  selk: ['Aldo', 'Bruno', 'Carlo', 'Dario', 'Enzo', 'Fabio', 'Gino', 'Luca', 'Marco', 'Nico', 'Paolo', 'Renzo', 'Silvio', 'Tullio', 'Vito'],
};
const LAST = {
  aster: ['Ashby', 'Barrow', 'Cole', 'Dunmore', 'Ellis', 'Fenwick', 'Grant', 'Hale', 'Irving', 'Kemp', 'Lowell', 'Marsh', 'Nash', 'Orwin', 'Pryce', 'Quill', 'Reeve', 'Shaw', 'Thorne', 'Vance', 'Wick', 'Yates', 'Booth', 'Carver', 'Drake', 'Frost', 'Hollis', 'Lark'],
  varn: ['Antonov', 'Brask', 'Dragun', 'Fenko', 'Gorin', 'Hrad', 'Kovar', 'Lazko', 'Morek', 'Novak', 'Orlov', 'Petrak', 'Rusko', 'Sokol', 'Tarvo', 'Volkov', 'Zelen', 'Krol'],
  olm: ['Aasen', 'Berg', 'Dahl', 'Eide', 'Fjell', 'Haug', 'Holm', 'Lund', 'Moen', 'Nyberg', 'Rud', 'Sand', 'Strand', 'Vik', 'Wold', 'Ask'],
  selk: ['Amato', 'Bassi', 'Conte', 'Ferri', 'Galli', 'Lombi', 'Marino', 'Neri', 'Orsini', 'Rossi', 'Serra', 'Vitale'],
};
const RANK_NAMES = ['Recruit', 'Veteran', 'Elite'];
const RANK_SHORT = ['Pvt.', 'Cpl.', 'Sgt.'];
let _pid = 1;

/** Rank from xp: 0 Recruit, 1 Veteran, 2 Elite. */
function rankOf(xp) { return xp >= tune.xpElite ? 2 : xp >= tune.xpVeteran ? 1 : 0; }
/** A soldier's current IQ: born IQ plus what experience taught. */
function iqOf(r) { return Math.round(r.iq0 + r.xp * tune.iqPerXp); }
/** True when this soldier needs no commander to fight well. */
function isAutonomous(r) { return r.type === 'cmd' || iqOf(r) >= tune.autonomousIQ; }
/** −1 … +1: how far a soldier follows orders (−) or their own judgement (+). */
function initiativeOf(r) { return clamp(r.ini, -1, 1); }
function doctrineWord(v) { return v <= tune.obedientHold ? 'Obedient' : v >= tune.initiativeDisobey ? 'Creative' : 'Balanced'; }
function recLabel(r) { return r.type === 'cmd' ? `Gen. ${r.last}` : `${RANK_SHORT[rankOf(r.xp)]} ${r.last}`; }
function recFull(r) { return r.type === 'cmd' ? `General ${r.first} ${r.last}` : `${RANK_SHORT[rankOf(r.xp)]} ${r.first} ${r.last}`; }

/**
 * Makes one person. opt: { iqBase, doctrine (−100…100), xp, trait }.
 * IQ type decides the job; IQ decides how well; trait and doctrine decide how they bend orders.
 */
function makePerson(nat, type, opt = {}) {
  const f = FIRST[nat] || FIRST.aster, l = LAST[nat] || LAST.aster;
  const trait = opt.trait || TRAIT_KEYS[Math.floor(rng() * TRAIT_KEYS.length)];
  const base = (opt.iqBase != null ? opt.iqBase : tune.iqRecruitBase) + (type === 'cmd' ? 22 : type === 'psy' ? 8 : 0);
  const iq0 = Math.round(clamp(base + (rng() + rng() + rng() - 1.5) * tune.iqSpread, 65, 165));
  const doctrine = (opt.doctrine || 0) / 100;
  return {
    id: _pid++, nat, type, trait,
    first: f[Math.floor(rng() * f.length)], last: l[Math.floor(rng() * l.length)],
    iq0, xp: opt.xp || 0, kills: 0, battles: 0,
    ini: clamp(doctrine * 0.8 + TRAITS[trait].ini + (rng() - 0.5) * 0.3, -1, 1),
    learn: { arty: 0, ambush: 0 },
    disobeyed: 0,
  };
}
/** A batch of recruits of one type. */
function recruitBatch(nat, type, n, opt) { return Array.from({ length: n }, () => makePerson(nat, type, opt)); }
/** Rough fighting worth of a roster, for forecasts and rival plans. */
function powerOf(roster) {
  let p = 0, cmd = roster.some(r => r.type === 'cmd');
  for (const r of roster) {
    const q = 0.6 + (iqOf(r) - 80) / 100 + rankOf(r.xp) * 0.25;
    const k = r.type === 'tac' ? 1 : r.type === 'tech' ? 0.9 : r.type === 'psy' ? 0.6 : 1.4;
    p += Math.max(0.3, q) * k * (cmd || isAutonomous(r) ? 1 : 0.8);
  }
  return p;
}
function countTypes(roster) {
  const c = { tac: 0, tech: 0, psy: 0, cmd: 0, r: [0, 0, 0] };
  for (const r of roster) { c[r.type]++; c.r[rankOf(r.xp)]++; }
  return c;
}
function avgIQ(roster) { return roster.length ? Math.round(roster.reduce((a, r) => a + iqOf(r), 0) / roster.length) : 0; }
