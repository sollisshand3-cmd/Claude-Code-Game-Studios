# Game Brief: War President (Presiden Perang)

## In your words
World war Simulator.
(Ragdoll dengan fisik realistik)
(Map besar)
(Pelbagai game mode)
(Presiden simulation)

Answers: awak pilih tetapi (Saya presiden dan ada sistem int atau awak pilih supaya mekanik tahap kebijakan negara indeks,(seperti awak faham sendiri lah describe game saya)

Build it: Ya tapi askar yang ada intelegens dan experience askar operasi.

After play: Bahasa English dan game tu seperti pandangan tuhan dan pandangan management presiden. -Pelbagai dan setiap orang ada personaliti masing masing. Besarkan lagi map dan bangunan bangunan, pengurusan ekonomi, kewangan.

After play (pasted, with its four IQ concepts): Kepintaran Pelbagai (Tactical, Technical & Logistics, Psych & Intel) · IQ Kolektif vs IQ Komander (formation in a General's aura, chaos when the commander is sniped, autonomous elite squads) · IQ Adaptif/Pembelajaran (survivors of ambush and artillery learn; veteran deaths hit Welfare and Opinion harder) · Kepatuhan vs Kreativiti (authoritarian policy = obedient and rigid; freedom and education = creative, may refuse a deadly order and take a smarter route).

After play (answers): God view: Kedua-duanya · IQ concepts: 1, 2, 3, 4

**Pitch:** You are the President of Aster in a 1940s-style world war. From the Office you balance the treasury, taxes, ministries, war bonds and decrees; from the god view of a 27-province continent you build cities, recruit, spy and attack; and in a top-down battle every soldier is a person, with an IQ type, a personality and a doctrine your policies gave them. *(inferred (strong))*

**Genre:** Turn-based grand strategy (president, economy, world map) + physics sandbox (top-down ragdoll battles) *(inferred (strong))*

**Controls:** Office: 1/2/3 sign a decree, click tax, ministries, borrow and repay, Tab to the world map, E ends the month. World: click a province, drag, arrows or WASD and the wheel move the god camera, S spy, Enter attack, 1-4 recruit, buttons to build and march troops. Battle: click = artillery (F auto), Q advance, W hold, X retreat, 1/2/3 reinforce, C focus the commander, drag/arrows/wheel camera, T speed, Space/P pause, M mute. Sandbox: 1-6 pick a unit, click to place, Tab side, D doctrine, Z undo, R reset, Enter fight. *(guessed)*

**Question:** Do the president's decisions (economy, policy, doctrine, intelligence) visibly change how intelligent soldiers fight in a god-view ragdoll battle? *(guessed)*

**Hooks:** Every soldier is a person: a name, an IQ type (Tactical, Technical, Psych & Intel, Commander), a trait (brave, hothead, maverick, marksman…) and a doctrine set by your laws. Snipe a General and his formation falls into disarray; an obedient army fights to the last, a creative one refuses a suicidal order and flanks instead; veterans learn from shells and ambushes, and losing them hurts the nation far more than losing recruits.

**Intent:**

## Look and references
- Look: two god views. The President's Office: a wooden desk with paper dossiers, ledgers, stamped decree cards, drawn portraits of the rival leaders. The World: a paper map of a continent seen from above, nations tinted (Aster blue, Varn rust red, Olm ochre, Selk green), fog of war hatched, roads dashed, cities and buildings drawn small and oblique, an inked soldier and a count on every army. The Battle: top-down, slightly oblique field of grass and mud, trees, hedges, houses, rivers with bridges, trenches, wire, sandbags; soldiers drawn in each nation's uniform and headgear (the General's peaked cap, the agent's beret), a gold dashed ring for a commander's aura. No blood: dust, dirt and bodies thrown as ragdolls. All text in English. Every figure drawn, no emoji, no plain circles. *(provisional)*
- References: People Playground (ragdoll physics), Hearts of Iron IV (national indices, policy, the map), Totally Accurate Battle Simulator (place and watch), Suzerain (feeling like a president making decisions). Style and ideas only, never a copy. *(guessed)*
- View: 2D · Camera: Office static; World and Battle a free god camera (pan and zoom). *(provisional)*

## First minute
The title, pick Presidential Campaign. A briefing: Varn has invaded. In the Office, sign one of three decree cards (indices, money and doctrine move). Tab to the world map: the god view of four nations. Dorsk is selected: send a spy (S) and its soldiers, IQ and commander appear, and the forecast turns from a range into a number. Enter: the battle opens top-down, your squads move in formation around their General, agents slip around the flank, technicians crew the guns. Click to drop artillery and enemy soldiers fly as ragdolls. Win: back on the map Dorsk turns blue, survivors gain XP and learn, and the after-action report names the fallen and the promoted. *(guessed)*

## Challenge
Month 3: Varn strikes back and you defend a trench. Money is tight: army pay, building upkeep, ministries and bond interest against taxes, industry and trade. High tax costs Opinion, debt above the limit shrinks the Economy, twice the limit is bankruptcy. Month 8: Olm joins; after month 10 Selk may stab a weak border. Veterans dying costs far more Opinion and Welfare than recruits; Opinion 0 is a coup. *(provisional)*

## Core loop
- In the Office: read the monthly report and ledger, set tax and ministries, borrow or repay, sign 1 decree (indices, money, doctrine).
- In the World: build in your provinces, recruit by IQ type, march troops, spy, pick a target from the forecast.
- Fight it top-down: artillery, reinforcements and orders; commanders, technicians and agents each do their job; doctrine decides who obeys.
- The result changes the map, the indices, the treasury and every survivor (XP, rank, IQ, lessons); end the month, rivals grow and strike, repeat.
- Leads: strategy leads the map, the months, the rivals, the economy and finance; the physics sandbox leads the battle (bodies, blasts), its input and camera. *(guessed)*

## Goal & fail state
- Win: hold the capitals of Varn and Olm; if the 30-month limit comes first, an armistice and a score. *(provisional)*
- Lose: Asterholm falls, Opinion reaches 0 (a coup), or debt passes twice the limit (bankruptcy). *(provisional)*

## Features
- [x] World map: a 27-province continent, 4 nations, god camera with pan and zoom, fog of war (was 10 provinces)
- [x] Cities and 10 buildings: Factory, Farmland, Barracks, Military Academy, University, Radio Station, Intelligence Bureau, Hospital, National Bank, Fortress Line; slots by city size, built over months
- [x] Economy and finance: treasury and monthly ledger, tax rate, 4 ministries, war bonds with interest, debt and bankruptcy, trade, population growth
- [x] National indices: Economy, Public Opinion, Welfare, Readiness, Intelligence, Education, moved by 1 decree a month (16 decrees)
- [x] Intelligence: fog, estimates, spies reveal exact armies, early warning of attacks, battle forecast
- [x] Top-down ragdoll battle: 3D verlet ragdolls, shells, flying bodies, helmets and guns, terrain (forest, hills, river, town)
- [x] Every soldier a person: name, IQ type, trait, IQ, rank, doctrine, kills, battles; a hover card for each
- [x] Multiple intelligence types: Tactical front line, Technical (guns, bridge repair, ammo saving), Psych & Intel agents (disguise, sabotage, demoralize)
- [x] Collective vs Commander IQ: formation in a General's aura, disarray when he falls, autonomous high-IQ soldiers need no commander
- [x] Adaptive IQ: survivors of shells and ambushes learn; ranks Recruit, Veteran, Elite; veteran deaths hurt Opinion and Welfare more
- [x] Obedience vs initiative: doctrine from policy; obedient troops hold to the last, creative ones refuse deadly orders and flank
- [x] 3 rival leaders with clear characters: Marshal Kroth (warmonger), Chancellor Ivra (builder), Premier Dask (opportunist)
- [x] Monthly report, after-action report, tooltips on every number
- [x] Battle Sandbox: place units of both sides, IQ types, elites, doctrine, undo and reset
- [x] English everywhere

## Your systems
- Presidential simulation (god view of management) · in the slice
- National policy indices · in the slice
- Intelligence system · in the slice *(guessed)*
- Ragdoll with realistic physics · in the slice
- Intelligent soldiers, each with a personality · in the slice
- Operational experience (adaptive IQ) · in the slice
- Multiple intelligence types · in the slice
- Collective IQ vs Commander IQ · in the slice
- Obedience vs initiative (doctrine) · in the slice
- Economy and finance · in the slice
- Buildings and cities · in the slice
- Big map · in the slice (27 provinces)
- Multiple game modes · thin stand-in *(guessed)*

## Keep
-

## Avoid
-

## Out of scope
- Research tree: grow it
- Written events with choices (strikes, scandals): add it as a feature
- Rising costs for a large empire: add it as a feature
- Nations with their own unit types: grow it
- Save and reload sandbox setups: change it after play
- Online play with other players: needs a server: not built yet

## Build order
1. Campaign (slice): Office, world map, economy and finance, buildings, intelligence, top-down battles with soldiers who are persons, win or lose in one sitting.
2. Battle Sandbox, on the same battle engine.
3. Reports and tooltips.

---
**Kill condition:** The battle feels like random noise with no control, even after two rounds of tuning. *(guessed)*

**Who it's for / what they feel:** A solo player who loves grand strategy and physics chaos; feeling powerful and responsible for every decision. *(guessed)*

**Games you love / don't:** People Playground, Hearts of Iron IV, Totally Accurate Battle Simulator, Suzerain. *(guessed)*
