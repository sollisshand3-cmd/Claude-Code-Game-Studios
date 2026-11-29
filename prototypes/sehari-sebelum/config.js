// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },

  // ---- Masa (time) ----
  hour_seconds: { value: 30, min: 5, max: 120, step: 1 },        // real seconds per game hour (12 min per day)
  sleep_speed: { value: 24, min: 4, max: 60, step: 1 },          // time multiplier while asleep
  start_hour: { value: 7, min: 0, max: 23, step: 1 },            // hour on day 1 the game opens

  // ---- Pemain (player) ----
  walk_speed: { value: 2.7, min: 1, max: 6, step: 0.1 },         // m/s
  run_speed: { value: 5.0, min: 2, max: 9, step: 0.1 },          // m/s
  sneak_speed: { value: 1.3, min: 0.5, max: 3, step: 0.1 },      // m/s
  stamina_run: { value: 11, min: 1, max: 40, step: 1 },          // stamina per second while running
  stamina_regen: { value: 9, min: 1, max: 40, step: 1 },         // stamina per second at rest
  shove_cost: { value: 12, min: 0, max: 40, step: 1 },           // stamina per shove / swing base
  bag_base: { value: 8, min: 2, max: 30, step: 1 },              // kg the player carries without a bag

  // ---- Keperluan badan (needs, per game hour) ----
  hunger_rate: { value: 4.2, min: 0, max: 20, step: 0.1 },
  thirst_rate: { value: 6.0, min: 0, max: 20, step: 0.1 },
  fatigue_rate: { value: 4.4, min: 0, max: 20, step: 0.1 },
  bleed_rate: { value: 9, min: 1, max: 40, step: 1 },            // blood % per game hour per open laceration
  virus_rate: { value: 2.3, min: 0.2, max: 10, step: 0.1 },      // virus load per game hour once bitten (100 = turned)
  antibiotic_slow: { value: 0.35, min: 0, max: 1, step: 0.05 },  // virus speed multiplier while antibiotics work
  wound_heal_hours: { value: 20, min: 2, max: 96, step: 1 },     // game hours for a bandaged laceration to heal
  fracture_heal_hours: { value: 60, min: 6, max: 200, step: 1 }, // game hours for a splinted fracture to heal

  // ---- Zombie & haiwan ----
  walker_speed: { value: 1.05, min: 0.3, max: 3, step: 0.05 },   // m/s
  runner_speed: { value: 4.4, min: 2, max: 8, step: 0.1 },
  bloater_speed: { value: 0.7, min: 0.2, max: 2, step: 0.05 },
  rat_speed: { value: 2.4, min: 0.5, max: 6, step: 0.1 },
  dog_speed: { value: 5.0, min: 2, max: 9, step: 0.1 },
  npc_walk: { value: 1.4, min: 0.5, max: 3, step: 0.1 },
  npc_flee: { value: 3.6, min: 1, max: 7, step: 0.1 },
  walker_hp: { value: 70, min: 10, max: 300, step: 5 },
  runner_hp: { value: 55, min: 10, max: 300, step: 5 },
  bloater_hp: { value: 120, min: 10, max: 400, step: 5 },
  dog_hp: { value: 35, min: 5, max: 200, step: 5 },
  rat_hp: { value: 8, min: 1, max: 50, step: 1 },
  npc_hp: { value: 60, min: 10, max: 200, step: 5 },
  zombie_damage: { value: 1, min: 0.2, max: 3, step: 0.05 },     // multiplier on every zombie hit
  zombie_attack_time: { value: 0.6, min: 0.2, max: 2, step: 0.05 }, // windup seconds before a zombie hit lands
  sight_day: { value: 14, min: 4, max: 40, step: 1 },            // m
  sight_night: { value: 6, min: 2, max: 30, step: 1 },           // m
  sight_flashlight: { value: 17, min: 4, max: 40, step: 1 },     // m: a lit flashlight shows you at night
  fov_deg: { value: 150, min: 40, max: 360, step: 5 },
  memory_per_level: { value: 5, min: 1, max: 30, step: 1 },      // seconds a zombie remembers you per virus level
  grudge_level: { value: 4, min: 1, max: 6, step: 1 },           // virus level from which zombies remember your base
  max_level_hours: { value: 30, min: 4, max: 120, step: 1 },     // game hours since turning to climb one virus level
  max_zombies: { value: 140, min: 20, max: 400, step: 10 },
  horde_hours: { value: 7, min: 2, max: 48, step: 1 },           // from day 3, a group arrives every N game hours

  // ---- Penyebaran virus (spread) ----
  incubation_min: { value: 4, min: 1, max: 48, step: 1 },        // game hours from bite to turning (people)
  incubation_max: { value: 10, min: 1, max: 72, step: 1 },
  animal_incubation: { value: 2, min: 0.5, max: 12, step: 0.5 }, // game hours for rats and dogs
  rat_life_hours: { value: 10, min: 2, max: 48, step: 1 },       // infected rats die after this
  runner_from_hour: { value: 42, min: 24, max: 120, step: 1 },   // game hours since start (day 2 night) runners appear
  runner_chance: { value: 0.25, min: 0, max: 1, step: 0.05 },
  bloater_from_hour: { value: 60, min: 24, max: 200, step: 1 },
  bloater_chance: { value: 0.12, min: 0, max: 1, step: 0.02 },

  // ---- Bunyi & bau (sound & smell), metres ----
  noise_walk: { value: 3, min: 0, max: 20, step: 0.5 },
  noise_run: { value: 9, min: 0, max: 30, step: 0.5 },
  noise_sneak: { value: 1, min: 0, max: 10, step: 0.5 },
  noise_melee: { value: 7, min: 0, max: 30, step: 0.5 },
  noise_build: { value: 17, min: 0, max: 50, step: 1 },
  noise_glass: { value: 15, min: 0, max: 50, step: 1 },
  noise_door_bash: { value: 12, min: 0, max: 50, step: 1 },
  rain_noise_mul: { value: 0.6, min: 0, max: 1, step: 0.05 },    // rain dampens every sound
  scent_base: { value: 3, min: 0, max: 20, step: 0.5 },
  scent_blood: { value: 7, min: 0, max: 30, step: 0.5 },         // extra metres when bleeding or bloody
  rain_scent_mul: { value: 0.45, min: 0, max: 1, step: 0.05 },

  // ---- Kamera ----
  cam_zoom: { value: 17, min: 10, max: 50, step: 1 },            // metres of view height
  cam_follow: { value: 6, min: 1, max: 20, step: 0.5 },
};
