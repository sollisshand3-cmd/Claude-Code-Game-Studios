// PROTOTYPE - NOT FOR PRODUCTION
// Question: Adakah keputusan presiden (dasar dan risikan) terasa mengubah pertempuran ragdoll, dan adakah pertempuran tu seronok ditonton dan dikawal?
// Date: 2026-12-03
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },

  // ---- Ragdoll physics (verlet) ----
  gravity: { value: 1500, min: 600, max: 3000, step: 50 },          // px/s²
  damping: { value: 0.992, min: 0.95, max: 1, step: 0.001 },        // velocity kept per step
  ragIterations: { value: 5, min: 1, max: 12, step: 1 },            // constraint passes per step
  groundFriction: { value: 0.55, min: 0, max: 1, step: 0.05 },      // horizontal speed kept on ground contact
  groundBounce: { value: 0.18, min: 0, max: 0.8, step: 0.02 },      // vertical speed kept on bounce
  maxCorpses: { value: 70, min: 10, max: 200, step: 5 },            // oldest bodies fade past this

  // ---- Soldiers ----
  soldierHp: { value: 100, min: 20, max: 300, step: 5 },
  walkSpeed: { value: 72, min: 20, max: 200, step: 2 },             // px/s while bounding to cover
  runSpeed: { value: 125, min: 40, max: 300, step: 5 },             // px/s retreating
  bulletSpeed: { value: 1500, min: 400, max: 3000, step: 50 },      // px/s
  rifleRange: { value: 950, min: 300, max: 2000, step: 25 },        // px
  rifleCooldown: { value: 2.1, min: 0.4, max: 6, step: 0.1 },       // s between shots
  rifleDamage: { value: 62, min: 10, max: 150, step: 2 },
  rifleSpread: { value: 0.055, min: 0, max: 0.3, step: 0.005 },     // rad, a recruit standing still
  mgBurst: { value: 7, min: 2, max: 20, step: 1 },                  // rounds per burst
  mgRate: { value: 0.09, min: 0.03, max: 0.3, step: 0.01 },         // s between rounds in a burst
  mgCooldown: { value: 2.2, min: 0.5, max: 6, step: 0.1 },          // s between bursts
  mgDamage: { value: 34, min: 5, max: 100, step: 1 },
  mgSpread: { value: 0.085, min: 0, max: 0.3, step: 0.005 },
  mgSetup: { value: 1.4, min: 0, max: 5, step: 0.1 },               // s to deploy the bipod after stopping
  mgRange: { value: 850, min: 300, max: 2000, step: 25 },
  mortarCooldown: { value: 5.5, min: 1, max: 15, step: 0.5 },       // s
  mortarRadius: { value: 92, min: 30, max: 250, step: 2 },          // px blast
  mortarMinRange: { value: 260, min: 50, max: 800, step: 10 },
  mortarRange: { value: 1300, min: 400, max: 2500, step: 25 },
  mortarError: { value: 120, min: 0, max: 400, step: 5 },           // px miss for a recruit
  grenadeCooldown: { value: 9, min: 2, max: 30, step: 0.5 },        // s
  grenadeRadius: { value: 78, min: 20, max: 200, step: 2 },
  grenadeFuse: { value: 2.0, min: 0.5, max: 5, step: 0.1 },         // s
  grenadeRange: { value: 250, min: 80, max: 500, step: 10 },        // px, furthest throw
  grenadeMinRange: { value: 90, min: 20, max: 300, step: 5 },

  // ---- Experience (Rekrut → Veteran → Elit) ----
  xpVeteran: { value: 3, min: 1, max: 20, step: 1 },                // xp for Veteran
  xpElite: { value: 7, min: 2, max: 40, step: 1 },                  // xp for Elit
  rankAccuracy: { value: 0.22, min: 0, max: 0.45, step: 0.01 },     // spread cut per rank
  rankNerve: { value: 0.35, min: 0, max: 1, step: 0.05 },           // suppression resisted per rank
  rankSpeed: { value: 0.08, min: 0, max: 0.4, step: 0.01 },         // move and reload speed per rank
  rankMorale: { value: 15, min: 0, max: 40, step: 1 },              // starting morale per rank
  rankHp: { value: 10, min: 0, max: 50, step: 1 },                  // extra hp per rank

  // ---- Intelligence (soldier AI) ----
  suppressNearMiss: { value: 12, min: 0, max: 60, step: 1 },        // suppression per bullet passing close
  suppressDecay: { value: 20, min: 1, max: 80, step: 1 },           // per s
  suppressPin: { value: 60, min: 10, max: 150, step: 5 },           // a recruit stops firing above this
  moraleFriendDied: { value: 6, min: 0, max: 40, step: 1 },         // lost when a nearby friend falls
  moraleRegen: { value: 1.8, min: 0, max: 10, step: 0.1 },          // per s in cover, not pinned
  routMorale: { value: 18, min: 0, max: 60, step: 1 },              // below this a soldier runs
  rallyMorale: { value: 45, min: 10, max: 90, step: 1 },            // a runner in cover rallies above this
  boundTime: { value: 3.2, min: 0.5, max: 10, step: 0.1 },          // s each half of a squad moves while the other covers
  boundReach: { value: 230, min: 60, max: 600, step: 10 },          // px furthest cover picked in one bound

  // ---- Battle ----
  battleMaxTime: { value: 150, min: 30, max: 600, step: 5 },        // s; past this the defender holds
  artyRadius: { value: 125, min: 40, max: 300, step: 5 },
  artyDelay: { value: 1.4, min: 0.2, max: 5, step: 0.1 },           // s from the click to the first impact
  artyShells: { value: 3, min: 1, max: 8, step: 1 },                // shells per strike
  artySpread: { value: 70, min: 0, max: 250, step: 5 },             // px
  enemyArtyInterval: { value: 30, min: 5, max: 120, step: 1 },      // s between rival strikes
  defenderBonus: { value: 1.3, min: 1, max: 2, step: 0.05 },        // forecast weight of a trench
  camPanSpeed: { value: 700, min: 100, max: 2000, step: 50 },       // px/s

  // ---- Reinforcements bought mid-battle (from the treasury) ----
  costReinfRifle: { value: 40, min: 0, max: 200, step: 5 },         // three riflemen
  costReinfMG: { value: 30, min: 0, max: 200, step: 5 },
  costReinfMortar: { value: 35, min: 0, max: 200, step: 5 },

  // ---- Campaign: the president's desk ----
  turnLimit: { value: 25, min: 5, max: 80, step: 1 },
  startMoney: { value: 100, min: 0, max: 500, step: 10 },
  baseIncome: { value: 30, min: 0, max: 200, step: 5 },             // per turn
  incomeEconomy: { value: 0.6, min: 0, max: 3, step: 0.05 },        // per point of Ekonomi
  incomeProvince: { value: 8, min: 0, max: 50, step: 1 },           // per province held
  startEconomy: { value: 50, min: 0, max: 100, step: 1 },
  startSupport: { value: 60, min: 1, max: 100, step: 1 },
  startReadiness: { value: 40, min: 0, max: 100, step: 1 },
  startIntel: { value: 30, min: 0, max: 100, step: 1 },
  costRifle: { value: 12, min: 0, max: 100, step: 1 },              // one rifleman recruited
  costMG: { value: 25, min: 0, max: 100, step: 1 },
  costMortar: { value: 30, min: 0, max: 100, step: 1 },
  garrisonKeep: { value: 2, min: 0, max: 10, step: 1 },             // left behind when a division attacks
  maxPerProvince: { value: 26, min: 6, max: 60, step: 1 },
  readinessPerStrike: { value: 25, min: 5, max: 100, step: 1 },     // Kesiagaan points per artillery strike
  intelPerSpy: { value: 35, min: 5, max: 100, step: 1 },            // Risikan points per extra spy
  intelWarn: { value: 30, min: 0, max: 100, step: 1 },              // Risikan needed to see attacks coming
  intelDecay: { value: 2, min: 0, max: 20, step: 1 },               // per turn
  warWeariness: { value: 1, min: 0, max: 10, step: 1 },             // Sokongan lost per turn
  supportWin: { value: 5, min: 0, max: 30, step: 1 },
  supportLoss: { value: 8, min: 0, max: 30, step: 1 },
  supportProvinceLost: { value: 10, min: 0, max: 40, step: 1 },
  moraleSupport: { value: 0.35, min: 0, max: 1, step: 0.05 },       // soldier morale per point of Sokongan

  // ---- Rivals ----
  varnFirstAttackTurn: { value: 3, min: 1, max: 20, step: 1 },      // Varn's first counter-attack
  olmJoinTurn: { value: 8, min: 2, max: 30, step: 1 },              // Olm enters the war
  varnGrowth: { value: 2, min: 0, max: 10, step: 1 },               // soldiers per turn
  olmGrowth: { value: 3, min: 0, max: 10, step: 1 },
  varnAttackRatio: { value: 1.1, min: 0.5, max: 3, step: 0.05 },    // strength needed to attack
  olmAttackRatio: { value: 1.4, min: 0.5, max: 3, step: 0.05 },
  varnAttackChance: { value: 0.75, min: 0, max: 1, step: 0.05 },
  olmAttackChance: { value: 0.45, min: 0, max: 1, step: 0.05 },
  enemyStrikesVarn: { value: 2, min: 0, max: 8, step: 1 },          // artillery strikes per battle
  enemyStrikesOlm: { value: 1, min: 0, max: 8, step: 1 },
  aiMinForce: { value: 4, min: 1, max: 20, step: 1 },               // a rival attacks with at least this many
  aiCancelRatio: { value: 0.85, min: 0.3, max: 2, step: 0.05 },     // a planned attack is called off below this
  reliefSize: { value: 4, min: 1, max: 12, step: 1 },               // soldiers pulled from a neighbour

  // ---- Policies (one signed a turn) ----
  polConscriptMen: { value: 5, min: 1, max: 15, step: 1 },          // Wajib Tentera: recruits at the capital
  polConscriptSupport: { value: 8, min: 0, max: 30, step: 1 },
  polWarTaxMoney: { value: 70, min: 0, max: 300, step: 5 },         // Cukai Perang
  polWarTaxSupport: { value: 6, min: 0, max: 30, step: 1 },
  polPropagandaSupport: { value: 12, min: 0, max: 40, step: 1 },    // Propaganda Radio
  polPropagandaCost: { value: 25, min: 0, max: 200, step: 5 },
  polSpyIntel: { value: 18, min: 0, max: 50, step: 1 },             // Rangkaian Perisik
  polSpyCost: { value: 25, min: 0, max: 200, step: 5 },
  polArmsReadiness: { value: 14, min: 0, max: 50, step: 1 },        // Kilang Senjata
  polArmsCost: { value: 20, min: 0, max: 200, step: 5 },
  polWorksEconomy: { value: 10, min: 0, max: 40, step: 1 },         // Kerja Raya
  polWorksCost: { value: 40, min: 0, max: 200, step: 5 },
  polTrainingXp: { value: 1, min: 0, max: 5, step: 1 },             // Latihan Tentera: xp to every soldier
  polTrainingCost: { value: 35, min: 0, max: 200, step: 5 },
  polRationMoney: { value: 30, min: 0, max: 200, step: 5 },         // Catuan Makanan
  polRationSupport: { value: 4, min: 0, max: 30, step: 1 },
  polSpeechSupport: { value: 6, min: 0, max: 30, step: 1 },         // Ucapan Presiden
  polCodebreakCost: { value: 15, min: 0, max: 200, step: 5 },       // Pecah Kod: one more spy this turn
};
