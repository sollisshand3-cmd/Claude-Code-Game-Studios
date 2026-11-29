// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// Game data: items, recipes, buildables, loot tables, news bulletins, NPC names. Pure data, no calls.
'use strict';

// cat: senjata | api | peluru | lontar | makanan | minuman | ubat | bahan | alat | pakaian | beg
// Weapons: dmg, reach (m), arc (deg), cd (s), stam, noise (m), dur, heavy (dismember chance), knock (knockdown chance)
const ITEMS = {
  kayu_besbol: { name: 'Kayu Besbol', cat: 'senjata', w: 1.1, dmg: 26, reach: 1.7, arc: 110, cd: 0.75, stam: 9, noise: 7, dur: 60, heavy: 0.15, knock: 0.35, icon: 'bat', desc: 'Pemukul kayu yang seimbang. Baik untuk menolak zombie ke tanah.' },
  kapak: { name: 'Kapak', cat: 'senjata', w: 2.0, dmg: 42, reach: 1.6, arc: 90, cd: 1.05, stam: 14, noise: 7, dur: 80, heavy: 0.45, knock: 0.2, chop: true, icon: 'axe', desc: 'Berat dan maut. Boleh menebang pokok untuk kayu balak.' },
  pisau: { name: 'Pisau Dapur', cat: 'senjata', w: 0.3, dmg: 15, reach: 1.1, arc: 60, cd: 0.4, stam: 4, noise: 3, dur: 35, heavy: 0, knock: 0, opener: true, stab: true, icon: 'knife', desc: 'Senyap dan pantas. Boleh membuka tin.' },
  paip: { name: 'Paip Besi', cat: 'senjata', w: 1.6, dmg: 24, reach: 1.6, arc: 100, cd: 0.85, stam: 10, noise: 8, dur: 140, heavy: 0.1, knock: 0.3, icon: 'pipe', desc: 'Tahan lama, bunyinya kuat apabila kena.' },
  parang: { name: 'Parang', cat: 'senjata', w: 0.9, dmg: 34, reach: 1.5, arc: 100, cd: 0.7, stam: 9, noise: 5, dur: 70, heavy: 0.4, knock: 0.1, chop: true, icon: 'machete', desc: 'Tajam. Sering memutuskan anggota.' },
  penukul: { name: 'Penukul', cat: 'senjata', w: 0.7, dmg: 16, reach: 1.2, arc: 80, cd: 0.6, stam: 6, noise: 6, dur: 90, heavy: 0, knock: 0.15, tool: 'penukul', icon: 'hammer', desc: 'Perlu untuk membina dan memaku papan.' },
  linggis: { name: 'Linggis', cat: 'senjata', w: 1.8, dmg: 28, reach: 1.6, arc: 90, cd: 0.9, stam: 11, noise: 7, dur: 160, heavy: 0.1, knock: 0.3, icon: 'crowbar', desc: 'Kuat dan hampir tidak boleh patah.' },
  kayu_berpaku: { name: 'Kayu Berpaku', cat: 'senjata', w: 1.4, dmg: 33, reach: 1.7, arc: 110, cd: 0.85, stam: 11, noise: 7, dur: 45, heavy: 0.25, knock: 0.3, icon: 'spikebat', desc: 'Buatan sendiri. Menyakitkan.' },
  lembing: { name: 'Lembing', cat: 'senjata', w: 1.3, dmg: 30, reach: 2.3, arc: 40, cd: 0.9, stam: 9, noise: 4, dur: 30, heavy: 0, knock: 0.05, stab: true, icon: 'spear', desc: 'Jangkauan panjang. Jaga jarak.' },
  batang: { name: 'Batang Kayu', cat: 'senjata', w: 0.8, dmg: 11, reach: 1.5, arc: 100, cd: 0.7, stam: 7, noise: 6, dur: 20, heavy: 0, knock: 0.25, fuel: 1, icon: 'stick', desc: 'Lebih baik daripada tangan kosong. Bahan api.' },
  kuali: { name: 'Kuali', cat: 'senjata', w: 1.2, dmg: 18, reach: 1.3, arc: 90, cd: 0.8, stam: 9, noise: 12, dur: 120, heavy: 0, knock: 0.4, icon: 'pan', desc: 'Bunyi DONG yang sangat kuat.' },

  pistol: { name: 'Pistol 9mm', cat: 'api', w: 0.9, dmg: 48, reach: 26, cd: 0.32, noise: 38, mag: 12, ammo: 'peluru_9mm', spread: 0.05, pellets: 1, icon: 'pistol', desc: 'Setiap tembakan didengar satu kejiranan.' },
  senapang: { name: 'Senapang Patah', cat: 'api', w: 3.2, dmg: 22, reach: 14, cd: 0.95, noise: 55, mag: 2, ammo: 'kartrij', spread: 0.22, pellets: 7, heavy: 0.6, icon: 'shotgun', desc: 'Menghancurkan. Memanggil semua yang mendengar.' },
  peluru_9mm: { name: 'Peluru 9mm', cat: 'peluru', w: 0.01, stack: true, icon: 'ammo', desc: 'Untuk pistol.' },
  kartrij: { name: 'Kartrij Senapang', cat: 'peluru', w: 0.04, stack: true, icon: 'shell', desc: 'Untuk senapang patah.' },

  botol_kaca: { name: 'Botol Kaca', cat: 'lontar', w: 0.3, throwNoise: 14, icon: 'bottle', desc: 'Lontar (G) untuk mengalih perhatian. Bahan molotov.' },
  molotov: { name: 'Molotov', cat: 'lontar', w: 0.5, fire: true, throwNoise: 12, icon: 'molotov', desc: 'Lontar (G). Api membakar apa sahaja yang lalu.' },
  jam_loceng: { name: 'Jam Loceng', cat: 'lontar', w: 0.4, alarm: true, icon: 'clock', desc: 'Lontar (G). Berdering kuat selepas 6 saat, menarik zombie.' },

  tin_kacang: { name: 'Tin Kacang', cat: 'makanan', w: 0.4, hunger: 32, thirst: -2, needOpener: true, leaves: 'tin_kosong', icon: 'can', c: '#b5562f', desc: 'Perlu pisau atau pembuka tin.' },
  tin_sardin: { name: 'Tin Sardin', cat: 'makanan', w: 0.3, hunger: 26, thirst: -4, needOpener: true, leaves: 'tin_kosong', icon: 'can', c: '#c9a227', desc: 'Perlu pisau atau pembuka tin.' },
  roti: { name: 'Roti', cat: 'makanan', w: 0.3, hunger: 22, rot: 60, icon: 'bread', desc: 'Basi selepas dua hari.' },
  epal: { name: 'Epal', cat: 'makanan', w: 0.2, hunger: 10, thirst: 6, rot: 90, icon: 'apple', desc: 'Segar dan berair.' },
  pisang: { name: 'Pisang', cat: 'makanan', w: 0.2, hunger: 12, rot: 40, icon: 'banana', desc: 'Cepat rosak.' },
  coklat: { name: 'Coklat', cat: 'makanan', w: 0.1, hunger: 9, mood: 8, icon: 'choc', desc: 'Menenangkan sedikit.' },
  mi_segera: { name: 'Mi Segera', cat: 'makanan', w: 0.1, hunger: 18, thirst: -8, icon: 'noodle', desc: 'Boleh dimakan mentah. Masin.' },
  keropok: { name: 'Keropok', cat: 'makanan', w: 0.1, hunger: 8, thirst: -6, icon: 'chips', desc: 'Rangup dan bising.' },
  daging_mentah: { name: 'Daging Mentah', cat: 'makanan', w: 0.5, hunger: 15, sick: 0.6, rot: 30, cook: 'daging_masak', icon: 'meat', desc: 'Masak di unggun api. Mentah boleh merosakkan perut.' },
  daging_masak: { name: 'Daging Masak', cat: 'makanan', w: 0.4, hunger: 40, rot: 60, icon: 'meatcooked', desc: 'Mengenyangkan.' },

  air_botol: { name: 'Air Botol', cat: 'minuman', w: 0.6, thirst: 45, leaves: 'botol_kosong', icon: 'water', desc: 'Air bersih.' },
  air_kotor: { name: 'Air Sungai', cat: 'minuman', w: 0.6, thirst: 40, sick: 0.45, leaves: 'botol_kosong', cook: 'air_masak', icon: 'dirtywater', desc: 'Masak dahulu di unggun api.' },
  air_masak: { name: 'Air Masak', cat: 'minuman', w: 0.6, thirst: 45, leaves: 'botol_kosong', icon: 'water', desc: 'Air yang sudah dimasak. Selamat.' },
  soda: { name: 'Soda', cat: 'minuman', w: 0.4, thirst: 25, hunger: 3, mood: 5, icon: 'soda', desc: 'Manis.' },
  botol_kosong: { name: 'Botol Plastik Kosong', cat: 'bahan', w: 0.05, icon: 'emptybottle', desc: 'Isi air di paip, sungai atau tong hujan.' },
  tin_kosong: { name: 'Tin Kosong', cat: 'bahan', w: 0.05, icon: 'tincan', desc: 'Bahan perangkap bunyi.' },

  pembalut: { name: 'Pembalut', cat: 'ubat', w: 0.05, med: 'balut', icon: 'bandage', desc: 'Menghentikan pendarahan.' },
  kain: { name: 'Kain Buruk', cat: 'ubat', w: 0.05, med: 'balut_kotor', icon: 'rag', desc: 'Balutan kotor: menghentikan darah tetapi boleh menyebabkan jangkitan.' },
  alkohol: { name: 'Alkohol Pembasmi Kuman', cat: 'ubat', w: 0.3, med: 'basmi', icon: 'alcohol', desc: 'Membersihkan luka daripada kuman.' },
  antibiotik: { name: 'Antibiotik', cat: 'ubat', w: 0.05, med: 'antibiotik', icon: 'pills', desc: 'Menyembuh jangkitan luka. Melambatkan virus selama 12 jam.' },
  ubat_sakit: { name: 'Ubat Tahan Sakit', cat: 'ubat', w: 0.05, med: 'sakit', icon: 'painkiller', desc: 'Mengurangkan sakit selama 6 jam.' },
  papan_belat: { name: 'Papan Belat', cat: 'ubat', w: 0.4, med: 'belat', icon: 'splint', desc: 'Untuk tulang patah.' },
  serum: { name: 'Serum Eksperimen BG-7', cat: 'ubat', w: 0.1, med: 'serum', icon: 'serum', desc: 'Dari makmal BioGen. Membunuh virus dalam darah.' },

  papan: { name: 'Papan Kayu', cat: 'bahan', w: 1.0, fuel: 2, icon: 'plank', desc: 'Untuk membina dan memaku tingkap.' },
  paku: { name: 'Paku', cat: 'bahan', w: 0.01, stack: true, icon: 'nails', desc: 'Sekotak paku.' },
  kayu_balak: { name: 'Kayu Balak', cat: 'bahan', w: 3.0, fuel: 4, icon: 'log', desc: 'Gergaji menjadi papan.' },
  logam: { name: 'Logam Sekerap', cat: 'bahan', w: 0.8, icon: 'metal', desc: 'Kepingan besi.' },
  tali: { name: 'Tali', cat: 'bahan', w: 0.2, icon: 'rope', desc: 'Berguna.' },
  petrol: { name: 'Botol Petrol', cat: 'bahan', w: 0.8, icon: 'petrol', desc: 'Mudah terbakar.' },
  baju_lama: { name: 'Baju Lama', cat: 'bahan', w: 0.3, icon: 'shirt', desc: 'Koyakkan menjadi kain.' },

  gergaji: { name: 'Gergaji', cat: 'alat', w: 0.8, tool: 'gergaji', icon: 'saw', desc: 'Memotong kayu balak menjadi papan.' },
  lampu_suluh: { name: 'Lampu Suluh', cat: 'alat', w: 0.3, light: true, icon: 'flashlight', desc: 'F untuk hidup/mati. Zombie nampak cahayanya.' },
  radio: { name: 'Radio', cat: 'alat', w: 0.6, radio: true, icon: 'radio', desc: 'Guna untuk hidup/mati. Dengar berita kecemasan.' },
  mancis: { name: 'Pemetik Api', cat: 'alat', w: 0.05, tool: 'api', icon: 'lighter', desc: 'Menghidupkan unggun api.' },
  pembuka_tin: { name: 'Pembuka Tin', cat: 'alat', w: 0.1, opener: true, icon: 'opener', desc: 'Membuka makanan dalam tin.' },

  jaket_kulit: { name: 'Jaket Kulit', cat: 'pakaian', slot: 'badan', w: 1.2, protect: 0.4, warm: 3, icon: 'jacket', desc: 'Mengurangkan peluang digigit di badan dan lengan.' },
  jaket_hujan: { name: 'Baju Hujan', cat: 'pakaian', slot: 'badan', w: 0.6, protect: 0.1, warm: 1, rainproof: true, icon: 'raincoat', desc: 'Kekal kering dalam hujan.' },
  topi_keledar: { name: 'Topi Keledar', cat: 'pakaian', slot: 'kepala', w: 1.0, protect: 0.6, icon: 'helmet', desc: 'Melindungi kepala.' },
  but_kerja: { name: 'But Kerja', cat: 'pakaian', slot: 'kaki', w: 1.0, protect: 0.45, icon: 'boots', desc: 'Melindungi kaki daripada gigitan tikus dan anjing.' },
  topeng_gas: { name: 'Topeng Gas', cat: 'pakaian', slot: 'muka', w: 0.6, gas: true, icon: 'mask', desc: 'Melindungi daripada gas virus bloater.' },
  beg_sekolah: { name: 'Beg Sekolah', cat: 'beg', slot: 'beg', w: 0.5, cap: 12, icon: 'bag', c: '#3d6ea8', desc: 'Kapasiti +12 kg.' },
  beg_hiking: { name: 'Beg Hiking', cat: 'beg', slot: 'beg', w: 1.0, cap: 22, icon: 'bag', c: '#c2622b', desc: 'Kapasiti +22 kg.' },
  beg_tentera: { name: 'Beg Tentera', cat: 'beg', slot: 'beg', w: 1.4, cap: 30, icon: 'bag', c: '#4d5a32', desc: 'Kapasiti +30 kg.' },
};

const CAT_NAMES = {
  senjata: 'Senjata', api: 'Senjata Api', peluru: 'Peluru', lontar: 'Lontar', makanan: 'Makanan', minuman: 'Minuman',
  ubat: 'Perubatan', bahan: 'Bahan', alat: 'Alat', pakaian: 'Pakaian', beg: 'Beg',
};

// Weighted loot tables: [id, weight, min, max]
const LOOT = {
  peti_sejuk: { rolls: [1, 4], items: [['roti', 5], ['epal', 5], ['pisang', 4], ['daging_mentah', 4], ['soda', 4], ['air_botol', 5], ['coklat', 2]] },
  kabinet_dapur: { rolls: [1, 4], items: [['tin_kacang', 6], ['tin_sardin', 5], ['mi_segera', 6], ['keropok', 4], ['pisau', 2], ['kuali', 1], ['mancis', 2], ['botol_kosong', 3], ['pembuka_tin', 2], ['botol_kaca', 2]] },
  almari: { rolls: [1, 3], items: [['baju_lama', 8], ['jaket_kulit', 1], ['jaket_hujan', 2], ['beg_sekolah', 2], ['kain', 3], ['topi_keledar', 0.5], ['but_kerja', 1]] },
  kabinet_mandi: { rolls: [1, 3], items: [['pembalut', 5], ['alkohol', 3], ['ubat_sakit', 4], ['antibiotik', 1], ['kain', 3]] },
  meja: { rolls: [0, 2], items: [['radio', 2], ['lampu_suluh', 2], ['jam_loceng', 2], ['mancis', 2], ['kayu_besbol', 1], ['peluru_9mm', 0.5, 3, 8], ['tali', 1], ['coklat', 1]] },
  rak_garaj: { rolls: [2, 5], items: [['papan', 6, 1, 3], ['paku', 6, 6, 20], ['penukul', 3], ['gergaji', 2], ['paip', 2], ['tali', 3], ['petrol', 2], ['linggis', 1], ['kapak', 1], ['lampu_suluh', 1], ['logam', 2]] },
  rak_kedai: { rolls: [2, 5], items: [['tin_kacang', 6], ['tin_sardin', 6], ['mi_segera', 6], ['keropok', 5], ['coklat', 4], ['air_botol', 6], ['soda', 5], ['roti', 3], ['pembuka_tin', 2], ['mancis', 2]] },
  rak_farmasi: { rolls: [2, 4], items: [['pembalut', 6], ['alkohol', 5], ['ubat_sakit', 5], ['antibiotik', 3], ['papan_belat', 1]] },
  rak_perkakasan: { rolls: [2, 5], items: [['papan', 6, 2, 4], ['paku', 6, 10, 30], ['penukul', 3], ['gergaji', 3], ['kapak', 2], ['linggis', 2], ['parang', 2], ['tali', 4], ['lampu_suluh', 3], ['paip', 2], ['logam', 3], ['jam_loceng', 1]] },
  loker_polis: { rolls: [1, 3], items: [['pistol', 3], ['peluru_9mm', 6, 6, 14], ['senapang', 1], ['kartrij', 3, 2, 6], ['topi_keledar', 2], ['but_kerja', 2], ['lampu_suluh', 2], ['beg_tentera', 1]] },
  peti_makmal: { rolls: [1, 3], items: [['serum', 2], ['topeng_gas', 3], ['antibiotik', 4], ['alkohol', 3], ['pembalut', 3]] },
  kios: { rolls: [1, 4], items: [['keropok', 5], ['soda', 5], ['coklat', 4], ['air_botol', 4], ['mancis', 3], ['petrol', 2]] },
  tong_sampah: { rolls: [0, 2], items: [['botol_kaca', 5], ['tin_kosong', 5], ['baju_lama', 2], ['logam', 2], ['kain', 2]] },
  bonet: { rolls: [0, 3], items: [['beg_hiking', 1], ['air_botol', 3], ['tali', 2], ['petrol', 2], ['linggis', 1], ['kain', 2], ['lampu_suluh', 1]] },
  mayat: { rolls: [0, 2], items: [['kain', 3], ['coklat', 1], ['ubat_sakit', 1], ['mancis', 1], ['pembalut', 1], ['peluru_9mm', 0.3, 2, 5]] },
};

const CONTAINER_NAMES = {
  peti_sejuk: 'Peti Sejuk', kabinet_dapur: 'Kabinet Dapur', almari: 'Almari Baju', kabinet_mandi: 'Kabinet Bilik Air',
  meja: 'Meja', rak_garaj: 'Rak Bangsal', rak_kedai: 'Rak Kedai', rak_farmasi: 'Rak Farmasi', rak_perkakasan: 'Rak Perkakasan',
  loker_polis: 'Loker Polis', peti_makmal: 'Peti Makmal', kios: 'Kaunter Kios', tong_sampah: 'Tong Sampah', bonet: 'Bonet Kereta',
  mayat: 'Mayat', peti_kayu: 'Peti Kayu', lantai: 'Tanah',
};

// Crafting. tool: item that must be carried. near: 'api' for a lit fire within 3 m.
const RECIPES = [
  { id: 'koyak', name: 'Koyak Baju jadi Kain', needs: [['baju_lama', 1]], gives: [['kain', 3]], time: 2 },
  { id: 'pembalut', name: 'Pembalut', needs: [['kain', 2], ['alkohol', 0]], gives: [['pembalut', 1]], time: 2, note: 'Perlu alkohol (tidak habis)' },
  { id: 'belat', name: 'Papan Belat', needs: [['papan', 1], ['kain', 1]], gives: [['papan_belat', 1]], time: 3 },
  { id: 'kayu_berpaku', name: 'Kayu Berpaku', needs: [['kayu_besbol', 1], ['paku', 5]], tool: 'penukul', gives: [['kayu_berpaku', 1]], time: 4 },
  { id: 'papan', name: 'Gergaji Kayu Balak', needs: [['kayu_balak', 1]], tool: 'gergaji', gives: [['papan', 3]], time: 4, noise: 10 },
  { id: 'batang', name: 'Belah Kayu Balak', needs: [['kayu_balak', 1]], tool: 'kapak', gives: [['batang', 3]], time: 3, noise: 9 },
  { id: 'molotov', name: 'Molotov', needs: [['botol_kaca', 1], ['petrol', 1], ['kain', 1]], gives: [['molotov', 1]], time: 3 },
  { id: 'lembing', name: 'Lembing', needs: [['batang', 1], ['pisau', 1], ['tali', 1]], gives: [['lembing', 1]], time: 4 },
  { id: 'air_masak', name: 'Masak Air', needs: [['air_kotor', 1]], near: 'api', gives: [['air_masak', 1]], time: 4 },
  { id: 'daging', name: 'Masak Daging', needs: [['daging_mentah', 1]], near: 'api', gives: [['daging_masak', 1]], time: 5 },
  { id: 'perangkap', name: 'Perangkap Bunyi', needs: [['tin_kosong', 2], ['tali', 1]], gives: [['perangkap', 1]], time: 3 },
];
ITEMS.perangkap = { name: 'Perangkap Bunyi', cat: 'alat', w: 0.3, icon: 'trap', place: 'perangkap', desc: 'Letak di tanah (Guna). Berbunyi apabila sesuatu lalu: amaran awal.' };

// Buildables: on 'edge' (walls, doors, fences, window boards) or 'cell' (fire, bed...)
const BUILDS = [
  { id: 'dinding', name: 'Dinding Kayu', on: 'edge', cost: [['papan', 3], ['paku', 4]], tool: 'penukul', hp: 320, time: 3 },
  { id: 'papan_tingkap', name: 'Papan Tingkap', on: 'window', cost: [['papan', 1], ['paku', 2]], tool: 'penukul', hp: 70, time: 1.6 },
  { id: 'pintu', name: 'Pintu Kayu', on: 'edge', cost: [['papan', 4], ['paku', 4]], tool: 'penukul', hp: 240, time: 3.5 },
  { id: 'pagar', name: 'Pagar', on: 'edge', cost: [['papan', 2], ['paku', 2]], tool: 'penukul', hp: 130, time: 2 },
  { id: 'unggun', name: 'Unggun Api', on: 'cell', cost: [['papan', 2]], hp: 50, time: 2 },
  { id: 'katil', name: 'Katil', on: 'cell', cost: [['papan', 4], ['kain', 2]], tool: 'penukul', hp: 80, time: 3 },
  { id: 'tong_air', name: 'Tong Air Hujan', on: 'cell', cost: [['papan', 4], ['paku', 3], ['kain', 1]], tool: 'penukul', hp: 80, time: 3 },
  { id: 'peti', name: 'Peti Kayu', on: 'cell', cost: [['papan', 3], ['paku', 2]], tool: 'penukul', hp: 80, time: 2.5 },
];

// News bulletins on TV / radio, by absolute game hour since day 1 00:00. {pct} = infected share.
const NEWS = [
  [7, 'tv', 'Kebocoran kecil dilaporkan di Makmal BioGen, Bukit Lembah. Syarikat menyatakan tiada ancaman kepada orang awam.'],
  [7.5, 'radio', 'Lembah FM: penduduk berhampiran Bukit Lembah dinasihatkan kekal di dalam rumah sehingga notis lanjut. Tiada sebab untuk panik.'],
  [8.5, 'tv', 'Cuaca: cerah pagi ini, kemungkinan hujan petang. Suhu 31 darjah.'],
  [9.5, 'tv', 'Penduduk melaporkan bangkai tikus di sekitar Jalan Utama. Majlis Daerah akan menjalankan semburan racun.'],
  [11, 'tv', 'BioGen enggan mengulas. Beberapa pekerja makmal dilaporkan dikuarantin.'],
  [13, 'tv', 'Hospital Daerah merawat beberapa kes gigitan haiwan luar biasa. Orang ramai diminta menjauhi tikus dan anjing liar.'],
  [15, 'tv', 'Kementerian Kesihatan: gejala termasuk demam, batuk dan tingkah laku agresif. Elakkan sentuhan dengan haiwan.'],
  [17, 'tv', 'Jalan keluar dari Pekan Lembah ditutup sementara. Kenderaan tentera dilihat di jambatan selatan.'],
  [19, 'tv', 'AMARAN: Penduduk dinasihatkan kekal di dalam rumah. Kunci pintu dan tingkap. Jangan keluar selepas gelap.'],
  [21, 'tv', 'Laporan serangan oleh pesakit di Hospital Daerah. Polis dikerahkan. Pesakit yang digigit perlu diasingkan.'],
  [23, 'tv', '...gangguan siaran... jangan biarkan sesiapa yang digigit masuk ke rumah anda... ulang, jangan...'],
  [30, 'radio', 'SIARAN KECEMASAN: Pekan Lembah kini zon kuarantin. Bantuan tidak dapat dihantar buat masa ini.'],
  [33, 'radio', 'Dianggarkan {pct} penduduk Pekan Lembah telah dijangkiti. Kekal di dalam. Simpan air.'],
  [36, 'radio', 'Mereka tertarik kepada bunyi dan bau darah. Elakkan menembak. Balut luka anda dengan segera.'],
  [40, 'radio', 'Hujan mengaburkan bau dan bunyi. Gunakan hujan untuk bergerak.'],
  [42, 'radio', 'Laporan baharu: sesetengah yang dijangkiti kini BERLARI pada waktu malam. Jangan berada di luar.'],
  [50, 'radio', 'Bekalan elektrik ke Pekan Lembah dijangka terputus. Sediakan lampu suluh.'],
  [56, 'radio', 'Saintis BioGen: virus bermutasi. Yang lama dijangkiti makin lama mengingati mangsa mereka.'],
  [60, 'radio', 'Dikhabarkan serum eksperimen BG-7 masih tersimpan di makmal BioGen di bukit utara.'],
  [66, 'radio', 'Ada yang membengkak dan meletup apabila mati. Gasnya menjangkiti. Jauhkan diri, pakai topeng.'],
  [74, 'radio', 'Bekalan air paip akan terhenti. Kumpul air hujan.'],
  [84, 'radio', '...sesiapa di luar sana... kami di sekolah lama... masih ada yang hidup?...'],
  [100, 'radio', '...dianggarkan {pct} dijangkiti... ini siaran terakhir dari Lembah FM... semoga selamat...'],
];

const NPC_NAMES = ['Pak Ali', 'Mak Som', 'Encik Rahman', 'Kak Lina', 'Danial', 'Pak Cik Wong', 'Kumar', 'Siti', 'Mak Cik Gayah', 'Hafiz',
  'Aiman', 'Puan Meena', 'Tok Wan', 'Farah', 'Abang Jo', 'Cik Mei Ling', 'Zul', 'Kak Ros', 'Amir', 'Nurul', 'Pak Seman', 'Lim',
  'Haris', 'Aunty Devi', 'Iqbal', 'Wani', 'Pak Long', 'Yati', 'Raju', 'Syafiq', 'Ain', 'Uncle Tan', 'Mira', 'Pak Mat', 'Kak Long',
  'Rizal', 'Ana', 'Ah Seng', 'Fauzi', 'Liyana'];

const NPC_LINES = {
  day1: ['Awak dengar berita pasal makmal tu?', 'Banyak betul tikus mati pagi ni.', 'Anjing saya meragam sejak pagi.',
    'Jiran sebelah batuk teruk dari semalam.', 'Saya nak ke kedai, beli barang sikit.', 'Harap-harap tak ada apa-apa...',
    'Helikopter tu dari tadi berlegar.', 'Esok saya nak bawa anak-anak ke rumah mak.'],
  sick: ['*batuk* Saya... rasa tak sedap badan.', 'Tikus tu gigit saya semalam... *batuk*', 'Panas sangat... kepala saya...'],
  panic: ['Jangan dekat! Pergi!', 'Mereka di mana-mana!', 'Tolong! Tolong!', 'Saya kunci diri dalam rumah!'],
};

const DEATH_TEXT = {
  zombie: 'Dibaham zombie', blood: 'Kehilangan darah', hunger: 'Kebuluran', thirst: 'Dehidrasi', virus: 'Bertukar menjadi zombie',
  cold: 'Hipotermia', blast: 'Letupan bloater', fire: 'Terbakar', head: 'Kecederaan kepala', organ: 'Kegagalan organ',
};
