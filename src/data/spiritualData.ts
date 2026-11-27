import type {ReligionMode} from '../types/pixelbind';

export interface FaithChecklistItem {
  id: string;
  label: string;
  category: string;
  uzurAlternative?: string;
}

export interface FaithConfig {
  id: ReligionMode;
  label: string;
  shortLabel: string;
  quote: string;
  quoteSource: string;
  dailyItems: FaithChecklistItem[];
  uzurItems?: FaithChecklistItem[];
  specialNote: string;
}

export const FAITH_CONFIGS: Record<ReligionMode, FaithConfig> = {
  islam: {
    id: 'islam',
    label: 'Islam',
    shortLabel: 'Islam',
    quote: 'Sesungguhnya bersama kesulitan ada kemudahan. Maka apabila engkau telah selesai dari suatu urusan, tetaplah bekerja keras.',
    quoteSource: 'QS. Al-Insyirah: 6-7',
    specialNote: 'Mendukung pelacakan Tilawah Al-Qur\'an serta Mode Uzur/Halangan otomatis tanpa memutus api streak.',
    dailyItems: [
      {id: 'subuh', label: 'Salat Subuh', category: 'Wajib'},
      {id: 'dzuhur', label: 'Salat Dzuhur', category: 'Wajib'},
      {id: 'ashar', label: 'Salat Ashar', category: 'Wajib'},
      {id: 'maghrib', label: 'Salat Maghrib', category: 'Wajib'},
      {id: 'isya', label: 'Salat Isya', category: 'Wajib'},
      {id: 'dhuha', label: 'Salat Dhuha / Sunnah', category: 'Sunnah'},
      {id: 'tahajud', label: 'Salat Tahajud / Witir', category: 'Sunnah'},
      {id: 'zikir', label: 'Zikir Pagi & Petang', category: 'Amalan'},
      {id: 'sedekah', label: 'Sedekah Harian', category: 'Amalan'},
    ],
    uzurItems: [
      {id: 'uzur_zikir_pagi', label: 'Zikir Pagi & Al-Ma\'tsurat', category: 'Pengganti Uzur'},
      {id: 'uzur_istighfar', label: 'Istighfar 100x & Shalawat', category: 'Pengganti Uzur'},
      {id: 'uzur_murottal', label: 'Mendengarkan Murottal Al-Qur\'an', category: 'Pengganti Uzur'},
      {id: 'uzur_sedekah', label: 'Sedekah & Kebaikan Harian', category: 'Amalan'},
    ],
  },
  kristen: {
    id: 'kristen',
    label: 'Kristen Protestan',
    shortLabel: 'Kristen',
    quote: 'Janganlah hendaknya kamu kuatir tentang apa pun juga, tetapi nyatakanlah dalam segala hal keinginanmu kepada Allah dalam doa.',
    quoteSource: 'Filipi 4:6',
    specialNote: 'Tersedia Prayer Wall interaktif untuk mencatat pokok doa dan menandai doa yang sudah dijawab.',
    dailyItems: [
      {id: 'saat_teduh', label: 'Saat Teduh (Quiet Time)', category: 'Harian'},
      {id: 'doa_pagi', label: 'Doa Pagi & Ucapan Syukur', category: 'Doa'},
      {id: 'doa_malam', label: 'Doa Malam & Refleksi', category: 'Doa'},
      {id: 'baca_alkitab', label: 'Baca Alkitab Harian', category: 'Firman'},
      {id: 'ibadah_minggu', label: 'Ibadah Minggu / Persekutuan', category: 'Komunitas'},
      {id: 'pelayanan', label: 'Pelayanan & Kasih Sesama', category: 'Aksi'},
    ],
  },
  katolik: {
    id: 'katolik',
    label: 'Katolik',
    shortLabel: 'Katolik',
    quote: 'Damai sejahtera Kutinggalkan bagimu. Damai sejahtera-Ku Kuberikan kepadamu.',
    quoteSource: 'Yohanes 14:27',
    specialNote: 'Mencakup Doa Angelus, Rosario, Bacaan Kitab Suci, serta pengingat hari Pantang & Puasa (Rabu/Jumat).',
    dailyItems: [
      {id: 'doa_pagi_k', label: 'Doa Pagi & Persembahan Harian', category: 'Doa'},
      {id: 'angelus', label: 'Doa Angelus (12.00 / 18.00)', category: 'Doa'},
      {id: 'rosario', label: 'Doa Rosario', category: 'Devosi'},
      {id: 'bacaan_suci', label: 'Bacaan Kitab Suci & Renungan', category: 'Firman'},
      {id: 'misa', label: 'Misa Mingguan / Ekaristi', category: 'Sakramental'},
      {id: 'doa_malam_k', label: 'Doa Malam & Pemeriksaan Batin', category: 'Doa'},
    ],
  },
  hindu: {
    id: 'hindu',
    label: 'Hindu',
    shortLabel: 'Hindu',
    quote: 'Lakukanlah kewajibanmu dengan tulus tanpa terikat pada hasil, karena ketenangan lahir dari pengabdian yang murni.',
    quoteSource: 'Bhagavad Gita 2.47',
    specialNote: 'Dilengkapi penanda otomatis hari suci Purnama, Tilem, dan Kajeng Kliwon serta pencatat Sloka Sastra Suci.',
    dailyItems: [
      {id: 'tri_sandhya_pagi', label: 'Puja Tri Sandhya Pagi', category: 'Tri Sandhya'},
      {id: 'tri_sandhya_siang', label: 'Puja Tri Sandhya Siang', category: 'Tri Sandhya'},
      {id: 'tri_sandhya_sore', label: 'Puja Tri Sandhya Sore', category: 'Tri Sandhya'},
      {id: 'persembahyangan', label: 'Persembahyangan & Banten', category: 'Yadnya'},
      {id: 'japa_mantra', label: 'Japa Mantra & Meditasi', category: 'Sadhana'},
      {id: 'sastra_suci', label: 'Swadhyaya (Bhagavad Gita / Sarasamuscaya)', category: 'Sastra'},
    ],
  },
  buddha: {
    id: 'buddha',
    label: 'Buddha',
    shortLabel: 'Buddha',
    quote: 'Pikiran adalah pelopor dari segala sesuatu; pikiran adalah pemimpin dan pembentuknya.',
    quoteSource: 'Dhammapada 1',
    specialNote: 'Dilengkapi Timer Meditasi Vipassana/Metta dengan suara gong lembut serta penanda hari suci Uposatha.',
    dailyItems: [
      {id: 'puja_pagi', label: 'Puja Bakti Pagi', category: 'Puja'},
      {id: 'meditasi_vipassana', label: 'Meditasi Vipassana / Metta', category: 'Bhavana'},
      {id: 'dana_sila', label: 'Praktik Dana & Pancasila Buddhis', category: 'Sila'},
      {id: 'dhammapada', label: 'Baca & Renungkan Dhammapada', category: 'Dhamma'},
      {id: 'puja_malam', label: 'Puja Bakti Malam', category: 'Puja'},
    ],
  },
  konghucu: {
    id: 'konghucu',
    label: 'Konghucu',
    shortLabel: 'Konghucu',
    quote: 'Jangan lakukan kepada orang lain apa yang tidak ingin kamu alami sendiri.',
    quoteSource: 'Lun Yu (Sabda Suci) 15:24',
    specialNote: 'Mencakup refleksi 5 Kebajikan (Ren, Yi, Li, Zhi, Xin), bacaan Si Shu, dan penanda Ce It & Cap Go.',
    dailyItems: [
      {id: 'sembahyang_pagi', label: 'Sembahyang Pagi (Dupa Syukur)', category: 'Liturgi'},
      {id: 'refleksi_kebajikan', label: 'Refleksi 5 Kebajikan (Ren, Yi, Li, Zhi, Xin)', category: 'Etika'},
      {id: 'baca_sishu', label: 'Membaca Kitab Si Shu', category: 'Pustaka'},
      {id: 'sembahyang_sore', label: 'Sembahyang Sore & Evaluasi Diri', category: 'Liturgi'},
    ],
  },
  universal: {
    id: 'universal',
    label: 'Universal / Mindfulness',
    shortLabel: 'Mindfulness',
    quote: 'Ketenangan bukan berarti berada di tempat tanpa suara, melainkan menjaga kejernihan hati di tengah kesibukan.',
    quoteSource: 'Mindfulness Practice',
    specialNote: 'Fokus pada kesadaran napas, jurnal syukur 3 hal harian, kebaikan kecil, dan target literasi.',
    dailyItems: [
      {id: 'napas_sadar', label: 'Meditasi Napas Sadar (10 Menit)', category: 'Mindfulness'},
      {id: 'gratitude_3', label: 'Gratitude Check (3 Hal Disyukuri)', category: 'Syukur'},
      {id: 'acts_kindness', label: '1 Acts of Kindness Hari Ini', category: 'Kebaikan'},
      {id: 'baca_buku', label: 'Membaca Buku Pengembangan Diri', category: 'Literasi'},
    ],
  },
};

export interface MbtiProfile {
  code: string;
  title: string;
  strengths: string[];
  blindSpots: string[];
  stressRelief: string[];
}

export const MBTI_PROFILES: Record<string, MbtiProfile> = {
  INTJ: {
    code: 'INTJ',
    title: 'The Architect',
    strengths: ['Berpikir strategis jangka panjang', 'Mandiri dan analitis', 'Standar eksekusi tinggi'],
    blindSpots: ['Terlalu kritis terhadap diri sendiri', 'Cenderung mengabaikan sinyal lelah emosional'],
    stressRelief: ['Journaling terstruktur untuk mengurai pikiran', 'Waktu hening tanpa distraksi digital'],
  },
  INTP: {
    code: 'INTP',
    title: 'The Logician',
    strengths: ['Rasa ingin tahu mendalam', 'Pemecah masalah kreatif', 'Objektif dalam melihat pola'],
    blindSpots: ['Menunda hal rutin karena over-analysis', 'Lupa menjaga ritme tidur'],
    stressRelief: ['Brain dump di kanvas kosong', 'Jalan santai sambil mendengarkan audio tenang'],
  },
  ENTJ: {
    code: 'ENTJ',
    title: 'The Commander',
    strengths: ['Tegas dan berorientasi tujuan', 'Efisien menyusun prioritas', 'Pemimpin alami'],
    blindSpots: ['Sulit melambat saat energi rendah', 'Rentan burnout karena target beruntun'],
    stressRelief: ['Olahraga intens terukur', 'Menjadwalkan blok istirahat tanpa rasa bersalah'],
  },
  ENTP: {
    code: 'ENTP',
    title: 'The Debater',
    strengths: ['Kaya ide dan adaptif', 'Komunikatif dan cepat tanggap', 'Suka eksplorasi baru'],
    blindSpots: ['Bosan dengan rutinitas yang repetitif', 'Banyak proyek dimulai bersamaan'],
    stressRelief: ['Memilih 1 target utama hari ini', 'Mencoret bebas di scrapbook'],
  },
  INFJ: {
    code: 'INFJ',
    title: 'The Advocate',
    strengths: ['Empati tinggi dan visioner', 'Peka terhadap makna hidup', 'Konsisten pada nilai diri'],
    blindSpots: ['Menyerap beban emosi orang lain', 'Perfeksionisme diam-diam'],
    stressRelief: ['Menulis curhat rahasia + meditasi', 'Detoks sosial sejenak di malam hari'],
  },
  INFP: {
    code: 'INFP',
    title: 'The Mediator',
    strengths: ['Kreatif, autentik, dan hangat', 'Setia pada nilai inti', 'Reflektif dan penyayang'],
    blindSpots: ['Mudah kewalahan oleh ekspektasi eksternal', 'Overthinking saat lelah'],
    stressRelief: ['Afirmasi positif + kolase stiker estetis', 'Mendengarkan suara hujan/lo-fi'],
  },
  ENFJ: {
    code: 'ENFJ',
    title: 'The Protagonist',
    strengths: ['Inspiratif dan peduli sekitar', 'Koordinator yang hangat', 'Melihat potensi orang lain'],
    blindSpots: ['Mendahulukan orang lain hingga lupa diri sendiri', 'Sensitif terhadap konflik'],
    stressRelief: ['Everything shower + self-care tenang', 'Menulis 3 hal untuk diri sendiri'],
  },
  ENFP: {
    code: 'ENFP',
    title: 'The Campaigner',
    strengths: ['Antusias dan optimis', 'Kreativitas tinggi', 'Membangun koneksi dengan mudah'],
    blindSpots: ['Energi naik turun cepat', 'Sulit berkata tidak pada ajakan baru'],
    stressRelief: ['Brain dump suara (Voice-to-Journal)', 'Stretching ringan & tidur cukup'],
  },
  ISTJ: {
    code: 'ISTJ',
    title: 'The Logistician',
    strengths: ['Disiplin, andal, dan teratur', 'Konsisten menjaga kebiasaan', 'Teliti pada detail'],
    blindSpots: ['Kaku saat rencana mendadak berubah', 'Jarang mengekspresikan lelah'],
    stressRelief: ['Checklist harian yang realistis', 'Evaluasi mingguan yang rapi'],
  },
  ISFJ: {
    code: 'ISFJ',
    title: 'The Defender',
    strengths: ['Suportif dan penuh perhatian', 'Ingatan detail yang kuat', 'Setia pada komitmen'],
    blindSpots: ['Memendam keluhan demi menjaga harmoni', 'Mengabaikan kebutuhan pribadi'],
    stressRelief: ['Gratitude journal sebelum tidur', 'Minum hangat & batasi tugas non-prioritas'],
  },
  ESTJ: {
    code: 'ESTJ',
    title: 'The Executive',
    strengths: ['Terorganisir dan praktis', 'Eksekusi cepat dan jelas', 'Menjaga keteraturan'],
    blindSpots: ['Tidak sabar pada proses yang lambat', 'Terlalu fokus produktivitas'],
    stressRelief: ['Pisahkan jam kerja dan jam istirahat', 'Catat pencapaian kecil harian'],
  },
  ESFJ: {
    code: 'ESFJ',
    title: 'The Consul',
    strengths: ['Hangat, kooperatif, dan peduli', 'Menjaga ritme komunitas', 'Responsif membantu'],
    blindSpots: ['Khawatir berlebihan terhadap penilaian orang', 'Lelah secara sosial'],
    stressRelief: ['Self-care sore hari', 'Berbagi energi dengan Twin Flame/teman dekat'],
  },
  ISTP: {
    code: 'ISTP',
    title: 'The Virtuoso',
    strengths: ['Tenang di situasi mendesak', 'Praktis dan cekatan', 'Mandiri'],
    blindSpots: ['Cenderung menjauh saat stres menumpuk', 'Kurang sabar pada teori panjang'],
    stressRelief: ['Aktivitas fisik atau jalan 8.000+ langkah', 'Timer fokus singkat 25 menit'],
  },
  ISFP: {
    code: 'ISFP',
    title: 'The Adventurer',
    strengths: ['Estetis dan peka keindahan', 'Lembut dan fleksibel', 'Menghargai momen saat ini'],
    blindSpots: ['Menghindari konfrontasi hingga menumpuk', 'Sulit membuat jadwal kaku'],
    stressRelief: ['Dekorasi kanvas scrapbook & washi tape', 'Jalan sore menikmati langit'],
  },
  ESTP: {
    code: 'ESTP',
    title: 'The Entrepreneur',
    strengths: ['Berani bertindak dan energik', 'Cepat membaca peluang', 'Adaptif'],
    blindSpots: ['Impulsif saat bosan', 'Kurang sabar mencatat refleksi panjang'],
    stressRelief: ['Quick-capture poin singkat saja', 'Workout intens & tantangan 7 hari'],
  },
  ESFP: {
    code: 'ESFP',
    title: 'The Entertainer',
    strengths: ['Ceria dan membawa energi positif', 'Spontan dan hangat', 'Pandai menikmati hidup'],
    blindSpots: ['Menghindari hal administratif yang serius', 'Mudah terdistraksi'],
    stressRelief: ['Tabungan visual bertingkat', 'Afirmasi ceria & musik lembut'],
  },
};

export const LOVE_LANGUAGE_OPTIONS = [
  'Words of Affirmation',
  'Quality Time',
  'Receiving Gifts',
  'Acts of Service',
  'Physical Touch',
];

export function getSpecialCalendarMarkers(dateStr: string): {
  balinese: string[];
  lunar: string[];
  pantangPuasa: boolean;
} {
  const date = new Date(dateStr + 'T12:00:00');
  if (Number.isNaN(date.getTime())) {
    return {balinese: [], lunar: [], pantangPuasa: false};
  }
  const dayOfWeek = date.getDay(); // 0=Sun, 5=Fri
  const epochDays = Math.floor(date.getTime() / 86400000);
  // Approximate synodic lunar cycle (29.53 days) anchored to known New Moon 2026-11-09
  const refNewMoon = Math.floor(new Date('2026-11-09T12:00:00').getTime() / 86400000);
  const lunarDayRaw = ((epochDays - refNewMoon) % 29.53 + 29.53) % 29.53;
  const lunarDay = Math.floor(lunarDayRaw) + 1;

  const balinese: string[] = [];
  const lunar: string[] = [];

  if (lunarDay === 15) {
    balinese.push('Purnama');
    lunar.push('Cap Go (15 Lunar)');
  }
  if (lunarDay === 1 || lunarDay === 29 || lunarDay === 30) {
    balinese.push('Tilem');
    if (lunarDay === 1) lunar.push('Ce It (1 Lunar)');
  }
  // Kajeng Kliwon occurs every 15 days in Pawukon cycle (epoch mod 15)
  if (Math.abs(epochDays - 20760) % 15 === 0) {
    balinese.push('Kajeng Kliwon');
  }

  // Catholic Friday abstinence reminder
  const pantangPuasa = dayOfWeek === 5;

  return {balinese, lunar, pantangPuasa};
}

export const HATE_LANGUAGE_OPTIONS = [
  'Komentar Pedas & Kritikan Tajam',
  'Diabaikan / Tidak Didengar',
  'Janji yang Diingkari',
  'Keterlambatan & Ketidakpastian',
  'Kontrol Berlebihan / Micromanage',
  'Nada Kasar & Sikap Defensif',
];

export interface TemperamentProfile {
  id: 'Koleris' | 'Sanguinis' | 'Melankolis' | 'Plegmatis';
  title: string;
  element: string;
  traits: string[];
  blindSpot: string;
  balanceTip: string;
}

export const TEMPERAMENT_PROFILES: TemperamentProfile[] = [
  {
    id: 'Koleris',
    title: 'Koleris (Penggerak & Pemimpin)',
    element: 'Api',
    traits: ['Tegas, cepat mengambil keputusan', 'Berorientasi hasil dan target', 'Berani menghadapi tantangan'],
    blindSpot: 'Rentan tidak sabar pada ritme orang lain dan memaksakan diri saat lelah.',
    balanceTip: 'Jadwalkan jeda napas sadar 5 menit di sela target besar.',
  },
  {
    id: 'Sanguinis',
    title: 'Sanguinis (Ekspresif & Hangat)',
    element: 'Udara',
    traits: ['Antusias, ramah, dan optimis', 'Cepat membangun keakraban', 'Kaya ide spontan'],
    blindSpot: 'Mudah terdistraksi dan menunda tugas administratif yang detail.',
    balanceTip: 'Gunakan blok waktu 25 menit dan checklist maksimal 3 prioritas harian.',
  },
  {
    id: 'Melankolis',
    title: 'Melankolis (Analitis & Mendalam)',
    element: 'Tanah',
    traits: ['Teliti, terstruktur, dan perfeksionis', 'Peka terhadap kualitas dan makna', 'Perencana yang matang'],
    blindSpot: 'Cenderung overthinking dan terlalu keras mengevaluasi kesalahan kecil.',
    balanceTip: 'Terapkan standar "cukup baik untuk melangkah" dan catat 3 syukur setiap malam.',
  },
  {
    id: 'Plegmatis',
    title: 'Plegmatis (Tenang & Harmonis)',
    element: 'Air',
    traits: ['Sabar, stabil, dan pendengar baik', 'Menjaga kedamaian lingkungan', 'Konsisten dalam rutinitas'],
    blindSpot: 'Menghindari konflik penting dan sulit berkata tidak.',
    balanceTip: 'Latih menetapkan batas sehat dengan kalimat singkat yang jelas.',
  },
];

export interface IntelligenceProfile {
  id: string;
  label: string;
  summary: string;
}

export const INTELLIGENCE_PROFILES: IntelligenceProfile[] = [
  {id: 'Linguistik', label: 'Kecerdasan Linguistik (Verbal)', summary: 'Kuat dalam merangkai kata, menulis jurnal reflektif, dan menyampaikan gagasan.'},
  {id: 'Logis-Matematis', label: 'Kecerdasan Logis-Matematis', summary: 'Peka terhadap pola data, analisis sebab-akibat, dan perencanaan finansial.'},
  {id: 'Visual-Spasial', label: 'Kecerdasan Visual-Spasial', summary: 'Berpikir lewat komposisi warna, tata letak estetis, dan visualisasi mimpi.'},
  {id: 'Musikal-Ritmis', label: 'Kecerdasan Musikal-Ritmis', summary: 'Sensitif terhadap harmoni nada, ritme kerja, dan suasana audio lo-fi.'},
  {id: 'Kinestetik', label: 'Kecerdasan Kinestetik-Tubuh', summary: 'Belajar paling efektif lewat praktik langsung, gerakan fisik, dan olahraga.'},
  {id: 'Interpersonal', label: 'Kecerdasan Interpersonal', summary: 'Unggul dalam membaca empati sosial, kolaborasi, dan komunikasi antarpribadi.'},
  {id: 'Intrapersonal', label: 'Kecerdasan Intrapersonal', summary: 'Memiliki kesadaran diri tajam, refleksi batin kuat, dan kemandirian emosional.'},
  {id: 'Naturalis', label: 'Kecerdasan Naturalis', summary: 'Selaras dengan ritme alam, ketenangan lingkungan hijau, dan keseimbangan biologis.'},
];

export const CHRONOTYPE_OPTIONS = [
  'Morning Lark (Puncak fokus pagi hari)',
  'Midday Bear (Stabil mengikuti jam matahari)',
  'Night Owl (Kreatif & fokus di malam hari)',
  'Flexible Dolphin (Ritme ringan & dinamis)',
];

export const STRESS_RESPONSE_OPTIONS = [
  'Fight (Langsung memecahkan masalah cepat)',
  'Flight (Menghindar & menyibukkan diri)',
  'Freeze (Diam, overthinking & butuh ruang hening)',
  'Fawn (Mengutamakan ketenangan orang lain dulu)',
];

export const ENNEAGRAM_OPTIONS = [
  'Tipe 1 — The Reformer (Idealis & Berprinsip)',
  'Tipe 2 — The Helper (Penyayang & Suportif)',
  'Tipe 3 — The Achiever (Ambisius & Adaptif)',
  'Tipe 4 — The Individualist (Autentik & Mendalam)',
  'Tipe 5 — The Investigator (Analitis & Mandiri)',
  'Tipe 6 — The Loyalist (Waspada & Setia)',
  'Tipe 7 — The Enthusiast (Spontan & Optimis)',
  'Tipe 8 — The Challenger (Tegas & Pelindung)',
  'Tipe 9 — The Peacemaker (Tenang & Penerima)',
];

export const LIFE_PATH_INSIGHTS: Record<number, {title: string; meaning: string}> = {
  1: {title: 'Sang Pelopor Mandiri', meaning: 'Membawa dorongan inovasi, keberanian memulai langkah baru, dan kepemimpinan pribadi.'},
  2: {title: 'Penjaga Harmoni & Empati', meaning: 'Peka pada keseimbangan relasi, diplomasi lembut, dan keutuhan kerja sama.'},
  3: {title: 'Ekspresi & Kreativitas', meaning: 'Memancarkan komunikasi hangat, imajinasi visual, dan semangat optimis.'},
  4: {title: 'Arsitek Keteraturan', meaning: 'Membangun fondasi hidup lewat disiplin, ketekunan jangka panjang, dan keandalan.'},
  5: {title: 'Penjelajah Kebebasan', meaning: 'Dinamis, mudah beradaptasi pada perubahan, dan terus belajar dari pengalaman baru.'},
  6: {title: 'Pengayom & Tanggung Jawab', meaning: 'Menjunjung kepedulian keluarga, rasa aman, dan pengabdian yang tulus.'},
  7: {title: 'Pemikir & Pencari Makna', meaning: 'Memiliki intuisi analitis mendalam dan kebutuhan ruang hening untuk refleksi.'},
  8: {title: 'Eksekutor & Kemakmuran', meaning: 'Terarah pada pencapaian nyata, pengelolaan sumber daya, dan ketahanan mental.'},
  9: {title: 'Humanis & Kebijaksanaan', meaning: 'Berjiwa luas, inklusif, dan terdorong memberi dampak positif bagi sekitar.'},
  11: {title: 'Master Intuisi & Inspirasi', meaning: 'Kepekaan batin tinggi yang memadukan visi ideal dengan ketenangan spiritual.'},
  22: {title: 'Master Pembangun Visi', meaning: 'Mampu mengubah gagasan besar menjadi sistem nyata yang berdampak luas.'},
  33: {title: 'Master Pengasuh & Pengajar', meaning: 'Menggabungkan kebijaksanaan empatik dan keteladanan penuh ketulusan.'},
};

export const FINANCE_INCOME_CATEGORIES = [
  'Gaji & Honor',
  'Usaha & Freelance',
  'Bonus & Hadiah',
  'Investasi & Dividen',
  'Pengembalian Dana',
  'Lainnya',
];

export const FINANCE_EXPENSE_CATEGORIES = [
  'Makan & Minum',
  'Transportasi',
  'Tagihan & Utilitas',
  'Belanja Harian',
  'Kesehatan & Perawatan',
  'Pendidikan & Buku',
  'Hiburan & Hobi',
  'Sedekah & Sosial',
  'Cicilan & Lainnya',
];

export const FINANCE_WALLETS = ['Tunai', 'Rekening Bank', 'E-Wallet', 'Tabungan'];

export interface CombinedPersonalitySynthesis {
  headline: string;
  narrative: string;
  strengthHighlights: string[];
  relationalNotes: string[];
  growthCompass: string[];
}

export function synthesizePersonalityProfile(input: {
  displayName: string;
  age: number | null;
  birthDate: string;
  zodiac: string;
  shio: string;
  wetonLabel: string;
  neptu: number;
  lifePathNumber: number | null;
  mbtiType: string;
  temperament?: string;
  intelligenceType?: string;
  enneagramType?: string;
  chronotype?: string;
  stressResponse?: string;
  loveLanguage: string[];
  hateLanguage: string[];
  coreValues: string[];
}): CombinedPersonalitySynthesis {
  const mbti = MBTI_PROFILES[input.mbtiType] || MBTI_PROFILES.INFP;
  const temp = TEMPERAMENT_PROFILES.find((t) => t.id === input.temperament) || null;
  const intel = INTELLIGENCE_PROFILES.find((i) => i.id === input.intelligenceType) || null;
  const lifeInfo = input.lifePathNumber ? LIFE_PATH_INSIGHTS[input.lifePathNumber] : null;
  const name = input.displayName || 'Kamu';
  const ageText = input.age !== null ? `${input.age} tahun` : 'usia belum diisi';

  const headline = [
    `${mbti.code} (${mbti.title})`,
    temp ? temp.id : null,
    input.zodiac !== '-' ? input.zodiac : null,
    input.shio !== '-' ? `Shio ${input.shio}` : null,
    input.lifePathNumber ? `Life Path ${input.lifePathNumber}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const parts: string[] = [
    `${name} (${ageText}${input.birthDate ? `, lahir ${input.birthDate}` : ''}) memadukan karakter kognitif ${mbti.code} yang ${mbti.strengths[0].toLowerCase()}${temp ? ` dengan energi ${temp.title} berelemen ${temp.element}` : ''}.`,
  ];

  if (input.zodiac !== '-' || input.shio !== '-' || input.wetonLabel !== '-') {
    parts.push(
      `Dari sisi ritme kelahiran, kombinasi ${input.zodiac !== '-' ? `Zodiak ${input.zodiac}` : 'zodiak'}, ${input.shio !== '-' ? `Shio ${input.shio}` : 'shio'}, serta ${input.wetonLabel !== '-' ? `Weton ${input.wetonLabel} (Neptu ${input.neptu})` : 'weton Jawa'} memberi warna keseimbangan antara intuisi dan langkah praktis.`
    );
  }

  if (lifeInfo && input.lifePathNumber) {
    parts.push(`Angka Life Path ${input.lifePathNumber} (${lifeInfo.title}) menegaskan arah hidup: ${lifeInfo.meaning}`);
  }

  if (intel || input.enneagramType) {
    parts.push(
      `Gaya berpikirnya ditopang oleh ${intel ? `${intel.label} (${intel.summary})` : 'kesadaran reflektif'}${input.enneagramType ? ` dan motivasi inti ${input.enneagramType}` : ''}.`
    );
  }

  const strengthHighlights = [
    ...mbti.strengths.slice(0, 2),
    ...(temp ? temp.traits.slice(0, 2) : []),
    ...(input.coreValues.length > 0 ? [`Menjunjung nilai inti: ${input.coreValues.join(', ')}`] : []),
  ];

  const relationalNotes: string[] = [];
  if (input.loveLanguage.length > 0) {
    relationalNotes.push(`Merasa paling dihargai melalui: ${input.loveLanguage.join(', ')}.`);
  } else {
    relationalNotes.push('Pilih Love Language agar peta kebutuhan afeksi lebih akurat.');
  }
  if (input.hateLanguage.length > 0) {
    relationalNotes.push(`Batas kepekaan (Hate Language): mudah terkuras oleh ${input.hateLanguage.join(', ')}.`);
  } else {
    relationalNotes.push('Tambahkan Hate Language untuk memetakan pemicu kelelahan relasional.');
  }
  if (input.stressResponse) {
    relationalNotes.push(`Pola respons stres alami: ${input.stressResponse}.`);
  }

  const growthCompass: string[] = [
    mbti.blindSpots[0],
    ...(temp ? [temp.balanceTip] : []),
    ...(input.chronotype ? [`Selaraskan jadwal fokus utama dengan ritme ${input.chronotype}.`] : []),
    mbti.stressRelief[0],
  ];

  return {
    headline,
    narrative: parts.join(' '),
    strengthHighlights,
    relationalNotes,
    growthCompass,
  };
}

