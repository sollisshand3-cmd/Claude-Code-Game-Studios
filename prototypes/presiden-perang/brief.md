# Game Brief: Presiden Perang

## In your words
World war Simulator.
(Ragdoll dengan fisik realistik)
(Map besar)
(Pelbagai game mode)
(Presiden simulation)

Answers: awak pilih tetapi (Saya presiden dan ada sistem int atau awak pilih supaya mekanik tahap kebijakan negara indeks,(seperti awak faham sendiri lah describe game saya)

Build it: Ya tapi askar yang ada intelegens dan experience askar operasi.

**Pitch:** Awak presiden sebuah negara dalam perang dunia gaya 1940-an: setiap dasar yang awak tandatangan di meja pejabat terus nampak di medan perang, di mana askar ragdoll yang pintar dan berpengalaman bertempur, terpelanting dan berundur. *(inferred (strong))*

**Genre:** Strategi bergilir (presiden di peta dunia) + sandbox fizik (pertempuran ragdoll) *(inferred (strong))*

**Controls:** Tetikus: klik wilayah, kad dasar dan butang. Pertempuran: klik = tembakan artileri, 1/2/3 = hantar bala bantuan, A/D atau seret = gerak kamera, Space = jeda. Sandbox: 1–4 pilih unit, klik letak, Enter mula, Z undo, R reset. *(guessed)*

**Question:** Adakah keputusan presiden (dasar dan risikan) terasa mengubah pertempuran ragdoll, dan adakah pertempuran tu seronok ditonton dan dikawal? *(guessed)*

**Hooks:** Meja presiden terus mengawal medan perang: dasar wajib tentera = lebih ramai askar, risikan tinggi = ramalan tepat, sokongan rakyat rendah = askar mudah lari; askar pintar berlindung dan mara berselang, dan askar yang terselamat naik pangkat dari operasi ke operasi.

**Intent:**

## Look and references
- Look: dua pemandangan. Bilik perang: peta kertas di atas meja kayu presiden, dengan pin, folder bercop *SULIT* dan label taip. Medan perang: diorama sisi 2D yang suram (lumpur, kawat berduri, karung pasir, asap kelabu, bukit jauh berlapis parallax). Warna: Republik Aster (pemain) biru-kelabu, Kesatuan Varn merah karat, Konfederasi Olm oker; tanah coklat lumpur dan zaitun; letupan dan nyala artileri sebagai aksen; bayang sejuk, cahaya letupan panas. Setiap jenis askar ada siluet sendiri (topi keledar, senjata, cara berdiri). Tiada darah: debu, serpihan dan tanah terpelanting. Ciri tersendiri: wilayah yang ditawan ditanda pin dan garisan pensel di peta meja. Every figure drawn, no emoji, no plain circles. *(provisional)*
- References: People Playground (ragdoll fizik pandangan sisi), Hearts of Iron IV (indeks negara dan dasar), Totally Accurate Battle Simulator (letak unit dan tonton), Suzerain (rasa presiden membuat keputusan). Gaya dan idea sahaja, bukan salinan. *(guessed)*
- View: 2D · Camera: peta meja statik; medan perang pandangan sisi dengan pan mendatar. *(provisional)*

## First minute
Skrin tajuk, pilih Kempen. Meja presiden dibuka: peta 10 wilayah dengan negara awak berwarna biru, wilayah musuh berkabus. Awak pilih satu daripada 3 kad dasar (contohnya Wajib Tentera) dan bar indeks bergerak. Awak hantar perisik ke wilayah Varn di sebelah: kabus terbuka, kekuatan musuh dan ramalan pertempuran muncul. Awak tekan Serang: pandangan beralih ke medan perang, askar awak mara berselang dari perlindungan ke perlindungan. Awak klik untuk tembakan artileri dan askar musuh terpelanting sebagai ragdoll. Menang: kembali ke peta, wilayah bertukar biru, Sokongan Rakyat naik, dan askar yang terselamat dapat XP. *(guessed)*

## Challenge
Giliran 3: Varn mula serang balik, dan pertempuran pertahanan pertama ialah mempertahankan parit. Kalah bermakna wilayah hilang dan Sokongan Rakyat turun. Sekitar giliran 8, Olm masuk perang dan tentera musuh semakin besar. Wang terhad perlu dibahagikan antara askar, artileri dan propaganda; Sokongan Rakyat 0 bermakna kudeta. Kehilangan divisyen veteran memang terasa. *(provisional)*

## Core loop
- Baca ringkasan giliran, tandatangan 1 dasar: indeks (Ekonomi, Sokongan Rakyat, Kesiagaan Tentera, Risikan) berubah.
- Guna risikan untuk dedahkan musuh, gerakkan divisyen.
- Serang atau bertahan dalam pertempuran ragdoll: artileri, bala bantuan dan semangat askar bergantung pada indeks dan pangkat.
- Keputusan ubah peta, indeks dan pengalaman divisyen; tamat giliran, musuh bergerak, ulang.
- Leads: strategi memimpin peta, giliran, rival dan wang; sandbox fizik memimpin pertempuran (badan, letupan), input dan kamera semasa bertempur. *(guessed)*

## Goal & fail state
- Menang: tawan ibu negara Varn dan Olm; jika had 25 giliran tamat dahulu, skor. *(provisional)*
- Kalah: ibu negara Aster jatuh, atau Sokongan Rakyat 0 (kudeta). *(provisional)*

## Features
- [x] Peta dunia 10 wilayah, 3 negara rekaan, bergilir (thin stand-in)
- [x] Indeks negara: Ekonomi, Sokongan Rakyat, Kesiagaan Tentera dan Risikan, diubah oleh 1 dasar setiap giliran
- [x] Risikan: kabus perang, perisik dedahkan kekuatan musuh, ramalan pertempuran
- [x] Pertempuran ragdoll sisi 2D: askar mara dan menembak, letupan, badan terpelanting, serpihan kekal sebentar
- [x] Askar pintar: berlindung, mara berselang, tunduk bila ditembak, berundur bila semangat jatuh, baling bom tangan
- [x] Pengalaman operasi: askar dan divisyen naik pangkat Rekrut, Veteran, Elit (lebih tepat, berani, cepat)
- [x] 3 jenis unit musuh, setiap satu menyerang berbeza: Rifleman, Machine Gunner dalam kubu, Mortar
- [x] Rival AI dengan watak jelas: Varn suka perang, Olm pembina
- [x] Ringkasan giliran dan tooltip pada setiap nombor
- [x] Mod Sandbox Pertempuran: letak unit dua pihak, tekan main, undo dan reset (thin stand-in)

## Your systems
- Presiden simulation · in the slice
- Indeks kebijakan negara · in the slice
- Sistem int (risikan) · in the slice *(guessed)*
- Ragdoll dengan fisik realistik · in the slice
- Askar yang ada intelegens · in the slice
- Experience askar operasi · in the slice
- Map besar · thin stand-in *(guessed)*
- Pelbagai game mode · thin stand-in *(guessed)*

## Keep
-

## Avoid
-

## Out of scope
- Pokok penyelidikan: grow it
- Peristiwa bertulis dengan pilihan (mogok, skandal): add it as a feature
- Kos meningkat untuk empayar yang besar: add it as a feature
- Bangsa dengan unit sendiri: grow it
- Simpan dan buka semula ciptaan sandbox: change it after play
- Main dalam talian dengan pemain lain: needs a server: not built yet

## Build order
1. Kempen (slice): peta, indeks dan dasar, risikan, pertempuran ragdoll dengan askar pintar dan berpengalaman, menang atau kalah dalam satu sesi.
2. Mod Sandbox, menggunakan enjin pertempuran yang sama.
3. Ringkasan giliran dan tooltip.

---
**Kill condition:** Pertempuran terasa macam bunyi bising rawak tanpa kawalan, walaupun selepas dua pusingan tuning. *(guessed)*

**Who it's for / what they feel:** Pemain solo yang suka strategi besar dan huru-hara fizik; rasa berkuasa dan bertanggungjawab atas setiap keputusan. *(guessed)*

**Games you love / don't:** People Playground, Hearts of Iron IV, Totally Accurate Battle Simulator, Suzerain. *(guessed)*
