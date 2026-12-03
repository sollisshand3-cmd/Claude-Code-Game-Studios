// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do the president's decisions (economy, policy, doctrine, intelligence) visibly change how intelligent soldiers fight in a god-view ragdoll battle?
// Date: 2026-12-03
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  mapSeed: 7, // the world map's shape; fixed so the continent is always the same
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },

  // ---- Ragdoll physics (verlet, x/y on the ground, z up) ----
  gravity: { value: 900, min: 300, max: 2000, step: 25 },           // units/s²
  damping: { value: 0.99, min: 0.95, max: 1, step: 0.001 },
  ragIterations: { value: 4, min: 1, max: 12, step: 1 },
  groundFriction: { value: 0.6, min: 0, max: 1, step: 0.05 },
  groundBounce: { value: 0.22, min: 0, max: 0.8, step: 0.02 },
  maxCorpses: { value: 60, min: 10, max: 200, step: 5 },
  blastLift: { value: 260, min: 50, max: 800, step: 10 },           // upward fling at the centre of a blast
  blastPush: { value: 240, min: 50, max: 800, step: 10 },           // outward fling at the centre of a blast

  // ---- Soldiers ----
  soldierHp: { value: 100, min: 20, max: 300, step: 5 },
  walkSpeed: { value: 46, min: 10, max: 150, step: 2 },             // units/s
  runSpeed: { value: 84, min: 20, max: 250, step: 2 },
  bulletSpeed: { value: 1100, min: 300, max: 3000, step: 50 },
  rifleRange: { value: 520, min: 150, max: 1200, step: 10 },
  rifleCooldown: { value: 2.2, min: 0.4, max: 6, step: 0.1 },
  rifleDamage: { value: 60, min: 10, max: 150, step: 2 },
  rifleSpread: { value: 0.06, min: 0, max: 0.3, step: 0.005 },      // rad, an IQ-100 recruit standing still
  meleeRange: { value: 20, min: 8, max: 60, step: 1 },
  gunCooldown: { value: 7, min: 2, max: 20, step: 0.5 },            // field gun, s between shells
  gunRange: { value: 1500, min: 400, max: 3000, step: 50 },
  gunError: { value: 150, min: 0, max: 400, step: 5 },              // miss distance for an IQ-100 crew
  shellRadius: { value: 90, min: 30, max: 250, step: 2 },
  ammoStart: { value: 600, min: 50, max: 3000, step: 25 },          // rounds per side
  ammoSaveTech: { value: 0.08, min: 0, max: 0.2, step: 0.01 },      // ammo saved per Technical soldier
  ammoSaveMin: { value: 0.55, min: 0.2, max: 1, step: 0.05 },       // floor of the saving

  // ---- Intelligence types (IQ) ----
  iqRecruitBase: { value: 88, min: 60, max: 120, step: 1 },         // a recruit's IQ before education
  iqPerEducation: { value: 0.22, min: 0, max: 1, step: 0.01 },      // IQ per point of Education
  iqSpread: { value: 14, min: 0, max: 40, step: 1 },
  iqPerXp: { value: 2, min: 0, max: 8, step: 1 },                   // IQ learned per xp
  iqAccuracy: { value: 0.006, min: 0, max: 0.02, step: 0.001 },     // spread cut per IQ point above 100 (Tactical)
  techFightPenalty: { value: 0.7, min: 0.3, max: 1, step: 0.05 },   // a Technical soldier's aim in a rifle duel
  autonomousIQ: { value: 118, min: 90, max: 160, step: 1 },         // at or above: needs no commander
  auraBase: { value: 130, min: 40, max: 400, step: 5 },             // commander aura radius at IQ 100
  auraPerIQ: { value: 2.2, min: 0, max: 8, step: 0.1 },
  auraAccuracy: { value: 0.3, min: 0, max: 0.6, step: 0.02 },       // spread cut inside the aura
  auraMorale: { value: 4, min: 0, max: 20, step: 0.5 },             // morale regained per s inside the aura
  leaderlessPenalty: { value: 0.35, min: 0, max: 0.8, step: 0.05 }, // aim and reaction lost by a dependent with no commander near
  commanderDownMorale: { value: 30, min: 0, max: 80, step: 1 },
  disarrayTime: { value: 9, min: 1, max: 30, step: 0.5 },           // s of chaos after the commander falls
  agentDetect: { value: 0.25, min: 0, max: 1, step: 0.01 },         // chance per s an enemy within 90 spots an agent
  agentDrain: { value: 5, min: 0, max: 30, step: 0.5 },             // enemy morale drained per s by an undetected agent
  sabotageTime: { value: 3, min: 0.5, max: 10, step: 0.5 },
  repairRate: { value: 0.12, min: 0.01, max: 1, step: 0.01 },       // bridge repaired per s per engineer
  learnArty: { value: 0.3, min: 0, max: 1, step: 0.05 },            // shell sense gained by surviving a shelling
  learnAmbush: { value: 0.4, min: 0, max: 1, step: 0.05 },
  initiativeDisobey: { value: 0.35, min: 0, max: 1, step: 0.05 },   // initiative above this may refuse a deadly order
  obedientHold: { value: -0.35, min: -1, max: 0, step: 0.05 },      // initiative below this never routs under orders

  // ---- Experience ----
  xpVeteran: { value: 3, min: 1, max: 20, step: 1 },
  xpElite: { value: 7, min: 2, max: 40, step: 1 },
  rankAccuracy: { value: 0.18, min: 0, max: 0.45, step: 0.01 },
  rankNerve: { value: 0.35, min: 0, max: 1, step: 0.05 },
  rankMorale: { value: 12, min: 0, max: 40, step: 1 },

  // ---- Soldier mind ----
  suppressNearMiss: { value: 14, min: 0, max: 60, step: 1 },
  suppressDecay: { value: 20, min: 1, max: 80, step: 1 },
  suppressPin: { value: 60, min: 10, max: 150, step: 5 },
  moraleFriendDied: { value: 5, min: 0, max: 40, step: 1 },
  moraleRegen: { value: 1.6, min: 0, max: 10, step: 0.1 },
  routMorale: { value: 18, min: 0, max: 60, step: 1 },
  rallyMorale: { value: 45, min: 10, max: 90, step: 1 },
  boundTime: { value: 3.2, min: 0.5, max: 10, step: 0.1 },
  boundReach: { value: 170, min: 40, max: 500, step: 10 },
  ambushShock: { value: 30, min: 0, max: 80, step: 1 },

  // ---- Battle ----
  battleMaxTime: { value: 160, min: 30, max: 600, step: 5 },
  holdToWin: { value: 8, min: 1, max: 30, step: 1 },                // s the attacker holds the flag with no defender near
  strikeDelay: { value: 1.6, min: 0.2, max: 5, step: 0.1 },
  strikeShells: { value: 3, min: 1, max: 8, step: 1 },
  strikeSpread: { value: 60, min: 0, max: 250, step: 5 },
  enemyStrikeInterval: { value: 32, min: 5, max: 120, step: 1 },
  camPanSpeed: { value: 700, min: 100, max: 2000, step: 50 },
  costReinfTac: { value: 40, min: 0, max: 200, step: 5 },           // three Tactical soldiers
  costReinfTech: { value: 35, min: 0, max: 200, step: 5 },          // two Technical soldiers
  costReinfPsy: { value: 30, min: 0, max: 200, step: 5 },           // one agent

  // ---- Campaign: time ----
  turnLimit: { value: 30, min: 5, max: 80, step: 1 },               // months
  buildTurns: { value: 2, min: 1, max: 6, step: 1 },

  // ---- Economy and finance ----
  startMoney: { value: 260, min: 0, max: 2000, step: 10 },
  taxPerPop: { value: 0.9, min: 0, max: 4, step: 0.05 },            // money per pop (thousands) at 100% rate, scaled by Economy
  taxOpinion: { value: 0.22, min: 0, max: 1, step: 0.01 },          // Opinion lost per turn per tax % above 15
  popGrowth: { value: 0.01, min: 0, max: 0.05, step: 0.002 },       // per turn, scaled by Welfare
  upkeepTac: { value: 1, min: 0, max: 10, step: 0.5 },              // per soldier per turn
  upkeepTech: { value: 1.5, min: 0, max: 10, step: 0.5 },
  upkeepPsy: { value: 2, min: 0, max: 10, step: 0.5 },
  upkeepCmd: { value: 4, min: 0, max: 20, step: 0.5 },
  upkeepRank: { value: 0.5, min: 0, max: 5, step: 0.25 },           // extra per rank
  ministryCost: { value: 12, min: 0, max: 60, step: 1 },            // per funding level per turn
  ministryGain: { value: 2, min: 0, max: 10, step: 0.5 },           // index points per level per turn
  ministryDecay: { value: 1.5, min: 0, max: 10, step: 0.5 },        // index points lost per turn when unfunded
  bondSize: { value: 150, min: 10, max: 1000, step: 10 },
  bondInterest: { value: 0.05, min: 0, max: 0.3, step: 0.01 },      // per turn
  debtLimit: { value: 900, min: 100, max: 5000, step: 50 },         // past this the economy shrinks
  tradeIncome: { value: 30, min: 0, max: 200, step: 5 },            // from Selk while at peace
  costTac: { value: 30, min: 0, max: 200, step: 1 },                // three Tactical soldiers
  costTech: { value: 40, min: 0, max: 200, step: 1 },               // two Technical soldiers
  costPsy: { value: 35, min: 0, max: 200, step: 1 },                // one agent
  costCmd: { value: 70, min: 0, max: 300, step: 1 },                // one commander (needs a Military Academy)
  garrisonKeep: { value: 2, min: 0, max: 10, step: 1 },
  maxPerProvince: { value: 30, min: 6, max: 80, step: 1 },

  // ---- National indices ----
  startEconomy: { value: 50, min: 0, max: 100, step: 1 },
  startOpinion: { value: 60, min: 1, max: 100, step: 1 },
  startWelfare: { value: 50, min: 0, max: 100, step: 1 },
  startReadiness: { value: 40, min: 0, max: 100, step: 1 },
  startIntel: { value: 30, min: 0, max: 100, step: 1 },
  startEducation: { value: 40, min: 0, max: 100, step: 1 },
  startDoctrine: { value: 0, min: -100, max: 100, step: 5 },        // −100 obedience … +100 initiative
  readinessPerStrike: { value: 25, min: 5, max: 100, step: 1 },
  intelPerSpy: { value: 35, min: 5, max: 100, step: 1 },
  intelWarn: { value: 30, min: 0, max: 100, step: 1 },
  warWeariness: { value: 1, min: 0, max: 10, step: 1 },
  opinionWin: { value: 5, min: 0, max: 30, step: 1 },
  opinionLoss: { value: 7, min: 0, max: 30, step: 1 },
  provinceLost: { value: 9, min: 0, max: 40, step: 1 },
  deathRecruit: { value: 0.25, min: 0, max: 5, step: 0.05 },        // Opinion and Welfare lost per recruit killed
  deathVeteran: { value: 1.2, min: 0, max: 8, step: 0.1 },          // … per Veteran killed
  deathElite: { value: 2.5, min: 0, max: 12, step: 0.1 },           // … per Elite or commander killed
  moraleOpinion: { value: 0.3, min: 0, max: 1, step: 0.05 },        // soldier morale per point of Opinion
  moraleWelfare: { value: 0.15, min: 0, max: 1, step: 0.05 },
  hospitalSave: { value: 0.3, min: 0, max: 1, step: 0.05 },         // share of the fallen a Hospital brings back

  // ---- Rivals ----
  varnFirstAttack: { value: 3, min: 1, max: 20, step: 1 },
  olmJoinTurn: { value: 8, min: 2, max: 30, step: 1 },
  selkWatchTurn: { value: 10, min: 2, max: 40, step: 1 },           // Selk may stab a weak Aster from here
  rivalGrowth: { value: 3, min: 0, max: 10, step: 1 },              // soldiers per turn, before personality
  attackRatio: { value: 1.15, min: 0.5, max: 3, step: 0.05 },
  aiMinForce: { value: 5, min: 1, max: 20, step: 1 },
  enemyStrikes: { value: 2, min: 0, max: 8, step: 1 },
  defenderBonus: { value: 1.3, min: 1, max: 2, step: 0.05 },
};
