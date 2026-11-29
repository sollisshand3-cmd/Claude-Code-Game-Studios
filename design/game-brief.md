# Game Brief: Sehari Sebelum

## In your words
Cipta game Zombie apocalypse (isometrik camera)

Diberi masa 1 hari sebelum terjadi apocalypse

Seperti zomboid tetapi lebih kompleks.
-Day & night cycle,weather
-Building
-Game menu
-Vibe, atmosfera, grafik yang berkualiti
-game mode
-resolution,shadow,texture, quality (grafik game low-high/30-60fps),(water mirror)
-Inventory(beg, info gambaran diri(tubuh badan,organ)
-Terrain yang semula jadi dan cantik.

(Tambah ikut idea awak, game apocalypse idea baharu)

1. Nyawa: tamat
2. Zombie: iya tetapi hari kedua, masih ada NPC yang hidup(lojikkan spread Zombie),(Zombie memori ikut tahap virus)
3. Senjata: iya(tambah banyak item)
4. Rasa: iya,survival dan seram.(Boleh patah,cedera (seluruh tubuh badan)
5. Rupa: low poly.(Kerana fokus visual effect,gore)
6. Kesukaran: (Semasa cipta dunia,beri peluang pemain buat options),(game mempunyai masa hari, hari pertama masih baik cuma scene(apocalypse terjadi kerana bermula dari lab,virus tersebar ke haiwan seperti tikus dan lain lain, virus dari tikus tersebar pada tikus lainain sehingga lah terjadi virus yang merebak,mula hari 2 cuma lojikkan spread virus dalam dunia)
7. Matlamat: sandbox,(base building, building house,crafting)
8. Idea: (a)+(b)+(c) — berita amaran, jangkitan organ, bau & bunyi

After play: Main dalam artifak awak
After play: Kawalan untuk telefon
After play: Perbaiki bug dan cipta khas godot tetapi kemas dan cantik. Map besar, lebih banyak jenis Zombie, ragdoll, interaksi pada kereta dan jendela.jenis terrain dan bangunan. Kawasan pekan,bandar dan peta dunia..
After play: 3. (Tersekat) · 4a (satu dunia besar bersambung)
After play: (Dan perkemas UI, quality of life, update sfx,music,ambient)

**Pitch:** Satu hari biasa di pekan kecil sebelum virus dari makmal merebak melalui tikus ke haiwan dan manusia — guna hari itu untuk mengumpul dan membina kubu, kemudian bertahan dengan satu nyawa dalam dunia yang makin dijangkiti.

**Genre:** survival-crafting + survival-horror (sandbox) *(inferred (strong))*

**Leads:** survival leads needs, crafting, building, inventory; horror leads threat, sound and the night's pace; stakes: one life.

**Controls:** WASD gerak · tetikus acu + klik kiri serang · klik kanan/Space tolak · E ambil/interaksi · Tab inventori & badan · B bina · C kraf · J peta · Shift lari · Q selinap · R isi peluru · F lampu suluh · G lontar · 1-5 slot pantas · roda zum · Z/X putar kamera · Esc jeda · M senyap · Telefon: joystick kiri gerak, Serang (auto-acu), Tolak, E, Lari, butang kecil untuk kekunci lain, cubit untuk zum *(guessed)*

**Question:** adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?

**Hooks:** satu hari amaran sebelum kiamat (berita TV/radio makin teruk, tikus mati di jalan, jiran batuk) · virus merebak secara logik dan kelihatan (makmal → tikus → haiwan → manusia → NPC berubah) · zombie ingat lebih lama ikut tahap virus · badan & organ yang boleh cedera, patah dan dijangkiti

**Intent:** no goal to reach (you said: sandbox) · staged failure: no — one life, the run ends (you said: tamat)

## Look and references
- Look: low-poly bersudut dengan kesan visual kaya — senja jingga-ungu, malam biru gelap dengan kolam cahaya lampu jalan kuning berkelip, kabus tanah, hujan dengan percikan dan lopak, air yang memantul (water mirror). Gore: percikan darah, kesan darah kekal di tanah, anggota zombie terputus. Palet: rumput hijau zaitun, asfalt kelabu, rumah pastel pudar, darah merah gelap, hijau toksik untuk virus. Signature detail: lampu makmal hijau di bukit utara, kelihatan dari mana-mana dalam pekan. Every figure drawn, no emoji, no plain circles: figura low-poly bersendi.
- References: Project Zomboid (kamera isometrik, inventori, pekan yang boleh dirompak, satu nyawa), Valheim (low-poly dengan cahaya volumetrik dan cuaca).
- View: 3D · Camera: isometrik ~45°, zoom, putar 90°, ikut pemain.

## First minute
Menu utama di atas pemandangan pekan yang bergerak perlahan → **Dunia Baharu**: pemain ubah tetapan (mod, kelajuan virus, jumlah NPC, cuaca). Hari 1 bermula 7:00 pagi di rumah sendiri, matahari pagi, burung berkicau. TV menyiarkan "kebocoran kecil di makmal BioGen". Di luar jiran menyapu laman; tikus mati bertompok hijau di tepi jalan. Pemain ambil papan dan kayu di bangsal (E), buka beg (Tab) dan lihat badan yang sihat, kemudian paku papan pertama pada tingkap (B). Radio berbunyi: "...penduduk dinasihatkan kekal di dalam rumah..." — jam mula berdetik.

## Challenge
Hari 1 tenang tetapi masa berjalan; lapar, dahaga dan letih turun perlahan; tikus dan anjing dijangkiti mula menggigit menjelang senja. Hari 2 pagi NPC pertama berubah dan virus merebak dari rumah ke rumah; zombie lambat memburu ikut bunyi dan bau; malam hari 2 runner muncul. Zombie tahap virus lebih tinggi ingat tempat terakhir mereka nampak pemain. Kecederaan bermakna: kaki patah = terhincut, lengan cedera = serangan lemah, gigitan menjangkiti organ dari semasa ke semasa. Mati = tamat, dengan skrin "Anda bertahan X hari" dan punca kematian.

## Core loop
- Rompak rumah dan kedai untuk makanan, ubat, bahan, senjata — setiap bunyi dan bau darah menarik zombie
- Bina dan perkukuh kubu (dinding, papan tingkap, pintu, pagar, unggun api, katil, tong air hujan); craft senjata dan balutan
- Bertahan malam dan cuaca buruk di dalam kubu: rawat luka, makan, tidur, dengar radio tentang penyebaran virus
- Esok dunia lebih teruk: lebih ramai dijangkiti, NPC hilang, zombie lebih bijak — ulang sehingga mati
- Skeleton: day-night ↔ weather ↔ bau/bunyi ↔ zombie AI ↔ virus spread ↔ NPC ↔ badan/organ ↔ inventori/crafting ↔ building

## Goal & fail state
- Sandbox: bertahan selama mungkin dan jadikan rumah sebuah kubu; satu sesi terasa lengkap apabila melepasi satu malam di kubu sendiri.
- Gagal: mati sekali — skrin penamat dengan hari bertahan, zombie dibunuh, punca kematian.

## Features
- [x] Pekan low-poly dijana: rumah boleh dimasuki, kedai, stesen minyak, makmal di bukit, sungai/tasik memantul, pokok, bukit, terrain semula jadi
- [x] Kitaran siang-malam dengan jam, dan cuaca (cerah, mendung, hujan, ribut petir, kabus)
- [x] Hari 1: berita TV/radio makin teruk, tikus dan haiwan dijangkiti, NPC hidup dengan rutin
- [x] Penyebaran virus logik: makmal → tikus → haiwan → manusia, NPC berubah, peta jangkitan
- [x] 4 enemy kinds, each attacking differently: walker (lambat, ikut bunyi), runner (laju, malam hari 2+), tikus/anjing dijangkiti (laju, gigitan kecil), bloater (meletup, sebar virus); memori ikut tahap virus
- [x] Bau & bunyi: tembakan, lari, darah, hujan, api mengubah jarak zombie mengesan
- [x] Pertempuran jarak dekat dan senjata api (kayu besbol, kapak, pisau, paip, parang, pistol, senapang patah) dan banyak item, dengan gore
- [x] Inventori: beg dengan had berat, ikon item dilukis, peralatan dipakai
- [x] Badan & organ: kepala, badan, lengan, kaki (cedera, berdarah, patah); organ (jantung, paru-paru, hati, perut, otak); jangkitan merebak, antibiotik melambatkan
- [x] Building: dinding, papan tingkap, pintu, pagar, unggun api, katil, tong air dengan ghost snap-grid; crafting dengan resipi yang menunjukkan bahan kurang
- [x] Menu utama, Dunia Baharu dengan tetapan dunia, mod (Survival / Sandbox / Mudah), jeda, simpan & muat
- [x] Kawalan sentuh telefon/tablet: joystick, butang serang auto-acu, butang kekunci lain, bina dengan ketik, cubit zum
- [x] Tetapan grafik: resolusi (skala render), bayang, tekstur, kualiti Low–Ultra, had 30/60 FPS, pantulan air

- [x] Godot: satu dunia besar bersambung (~1.5 km): Pekan Lembah, Bandar (apartmen, hospital, balai polis, pasar raya, sekolah, gudang), ladang, hutan, paya, makmal, lebuh raya; skrin peta dunia dengan penanda
- [x] Godot: jenis terrain (rumput, tanah, pasir, lumpur, batu, asfalt, ladang) dan jenis bangunan
- [x] Godot: pemain dan zombie tanpa tersekat (CharacterBody3D, navmesh, pembetulan automatik)
- [ ] Godot: 8 jenis zombie: walker, runner, crawler, brute, screamer, bloater, berperisai, haiwan dijangkiti
- [x] Godot: ragdoll fizik dan anggota terputus
- [ ] Godot: kereta (masuk, pandu, lampu, hon, minyak, bonet, penggera, langgar, rosak)
- [x] Godot: tingkap (buka/tutup, pecah, panjat, papan, langsir)
- [ ] Godot: UI kemas, kemudahan (menu klik kanan, pisah timbunan, simpan automatik, penanda peta), bunyi, muzik dan ambien ikut ketegangan

## Your systems
- day & night cycle · in the slice
- weather · in the slice
- building (base, rumah) · in the slice
- crafting · in the slice
- game menu · in the slice
- game mode · thin stand-in *(guessed)*
- graphics settings: resolution, shadow, texture, quality, 30–60fps, water mirror · in the slice
- inventory: beg · in the slice
- body & organ info, patah/cedera seluruh badan · in the slice
- natural terrain · in the slice
- world creation options · in the slice
- virus spread lab → tikus → haiwan → manusia · in the slice
- NPC yang masih hidup · thin stand-in *(guessed)*
- zombie memory ikut tahap virus · in the slice
- gore & visual effects · in the slice
- berita amaran (a) · in the slice
- jangkitan organ (b) · in the slice
- bau & bunyi (c) · in the slice
- peta dunia besar: pekan, bandar, kawasan lain · in the slice
- kereta · in the slice
- ragdoll · in the slice
- muzik & ambien · in the slice

## Keep
-

## Avoid
- Tiada respawn: mati = tamat
- Tiada zombie manusia pada hari 1 (hanya haiwan dijangkiti dan berita)
- Rupa dan aset Project Zomboid (nama, seni, UI)

## Out of scope
- Bermain bersama kawan: needs a server, not built yet
- Haiwan liar dengan sarang yang merayau sendiri: not tested yet, ask after play
- Dunia besar berbilang pekan dan kenderaan: grow it
- Pertanian dan penternakan: add it as a feature
- Inventori grid puzzle: change it after play

## Build order
Web prototype (prototypes/sehari-sebelum) dibina dahulu dan dimainkan. Versi Godot 4.7.2 (GDScript + C#) dibina dalam pusingan, setiap satu diuji oleh pemain:
1. Asas Godot: dunia besar semua kawasan, terrain, bangunan, pemain tanpa tersekat, kamera isometrik, siang-malam, cuaca, walker dan runner, ragdoll, tingkap, menu dan tetapan grafik
2. Kereta, enam jenis zombie lagi, penyebaran virus penuh dengan NPC, berita TV/radio
3. Inventori, badan & organ, kraf, binaan, simpan & muat
4. UI kemas, kemudahan, bunyi, muzik dan ambien, eksport PC dan Android (kawalan sentuh)

---
**Kill condition:** jika hari 1 terasa kosong dan membosankan walaupun selepas dua pusingan tuning

**Who it's for / what they feel:** peminat survival yang mahu rasa takut perlahan-lahan sambil melihat dunia mereka runtuh

**Games you love / don't:** Love Project Zomboid (kedalaman simulasi, satu nyawa)
