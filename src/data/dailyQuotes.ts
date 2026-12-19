import type {ReligionMode} from '../types/pixelbind';

export interface DailyQuoteItem {
  text: string;
  source: string;
}

export const DAILY_QUOTES_BY_FAITH: Record<ReligionMode, DailyQuoteItem[]> = {
  islam: [
    {text: 'Sesungguhnya bersama kesulitan ada kemudahan.', source: 'QS. Al-Insyirah: 6'},
    {text: 'Ingatlah, hanya dengan mengingat Allah hati menjadi tenteram.', source: 'QS. Ar-Ra\'d: 28'},
    {text: 'Allah tidak membebani seseorang melainkan sesuai dengan kesanggupannya.', source: 'QS. Al-Baqarah: 286'},
    {text: 'Dan bertawakallah kepada Allah. Cukuplah Allah sebagai Pelindung.', source: 'QS. Al-Ahzab: 3'},
    {text: 'Berdoalah kepada-Ku, niscaya akan Aku perkenankan bagimu.', source: 'QS. Ghafir: 60'},
    {text: 'Jika kamu bersyukur, pasti Kami akan menambah nikmat kepadamu.', source: 'QS. Ibrahim: 7'},
    {text: 'Sesungguhnya Allah beserta orang-orang yang sabar.', source: 'QS. Al-Baqarah: 153'},
    {text: 'Dan janganlah kamu berputus asa dari rahmat Allah.', source: 'QS. Az-Zumar: 53'},
    {text: 'Dan barang siapa bertakwa kepada Allah, niscaya Dia akan membukakan jalan keluar baginya.', source: 'QS. At-Talaq: 2'},
    {text: 'Dan Dia memberinya rezeki dari arah yang tiada disangka-sangkanya.', source: 'QS. At-Talaq: 3'},
    {text: 'Maka ingatlah kepada-Ku, niscaya Aku ingat pula kepadamu.', source: 'QS. Al-Baqarah: 152'},
    {text: 'Boleh jadi kamu membenci sesuatu, padahal ia amat baik bagimu.', source: 'QS. Al-Baqarah: 216'},
    {text: 'Sebaik-baik manusia adalah yang paling bermanfaat bagi manusia lainnya.', source: 'HR. Ahmad & Ath-Thabrani (Shahih/Hasan)'},
    {text: 'Amalan yang paling dicintai Allah adalah yang terus-menerus walaupun sedikit.', source: 'HR. Bukhari No. 6464 & Muslim No. 782'},
    {text: 'Sesungguhnya setiap amalan tergantung pada niatnya.', source: 'HR. Bukhari No. 1 & Muslim No. 1907'},
    {text: 'Sungguh menakjubkan urusan seorang mukmin; seluruh urusannya baik baginya.', source: 'HR. Muslim No. 2999'},
    {text: 'Jagalah Allah, niscaya Allah akan menjagamu.', source: 'HR. Tirmidzi No. 2516 (Hasan Shahih)'},
    {text: 'Berpegang teguhlah pada hal yang bermanfaat bagimu, mohonlah pertolongan kepada Allah, dan jangan lemah.', source: 'HR. Muslim No. 2664'},
    {text: 'Barang siapa menempuh jalan untuk mencari ilmu, Allah akan mudahkan baginya jalan ke surga.', source: 'HR. Muslim No. 2699'},
    {text: 'Orang kuat bukanlah yang menang gulat, melainkan yang mampu mengendalikan dirinya saat marah.', source: 'HR. Bukhari No. 6114 & Muslim No. 2609'},
    {text: 'Senyummu di hadapan saudaramu adalah sedekah bagimu.', source: 'HR. Tirmidzi No. 1956 (Shahih)'},
    {text: 'Tiga hal yang menghantarkan kebaikan: berkata benar, menjaga amanah, dan berbuat baik.', source: 'HR. Ahmad (prinsip akhlak mulia)'},
    {text: 'Permudahlah dan jangan mempersulit, berilah kabar gembira dan jangan membuat orang lari.', source: 'HR. Bukhari No. 69 & Muslim No. 1734'},
    {text: 'Tuhanku, lapangkanlah dadaku dan mudahkanlah urusanku.', source: 'QS. Thaha: 25-26'},
    {text: 'Ya Tuhanku, tambahkanlah kepadaku ilmu pengetahuan.', source: 'QS. Thaha: 114'},
    {text: 'Cukuplah Allah menjadi Penolong kami dan Allah adalah sebaik-baik Pelindung.', source: 'QS. Ali Imran: 173'},
    {text: 'Maka nikmat Tuhanmu yang manakah yang kamu dustakan?', source: 'QS. Ar-Rahman: 13'},
    {text: 'Barang siapa yang tidak bersyukur kepada manusia, ia tidak bersyukur kepada Allah.', source: 'HR. Tirmidzi No. 1954 (Shahih)'},
    {text: 'Sesungguhnya kelembutan tidak ada pada sesuatu melainkan akan menghiasinya.', source: 'HR. Muslim No. 2594'},
    {text: 'Sedekah tidak akan mengurangi harta sedikit pun.', source: 'HR. Muslim No. 2588'},
    {text: 'Hiduplah di dunia seakan-akan engkau orang asing atau seorang pengembara.', source: 'HR. Bukhari No. 6416'},
    {text: 'Dan apabila aku sakit, Dialah yang menyembuhkanku.', source: 'QS. Asy-Syu\'ara: 80'},
    {text: 'Tuhanmu tidak meninggalkan engkau dan tidak pula membencimu.', source: 'QS. Ad-Dhuha: 3'},
    {text: 'Dan sungguh, yang kemudian itu lebih baik bagimu daripada yang permulaan.', source: 'QS. Ad-Dhuha: 4'},
    {text: 'Doa adalah inti ibadah dan senjata seorang mukmin dalam ketenangan maupun ujian.', source: 'HR. Tirmidzi (tentang keutamaan doa)'},
  ],
  kristen: [
    {text: 'Janganlah hendaknya kamu kuatir tentang apa pun juga, tetapi nyatakanlah segala keinginanmu kepada Allah dalam doa.', source: 'Filipi 4:6'},
    {text: 'Segala perkara dapat kutanggung di dalam Dia yang memberi kekuatan kepadaku.', source: 'Filipi 4:13'},
    {text: 'TUHAN adalah gembalaku, takkan kekurangan aku.', source: 'Mazmur 23:1'},
    {text: 'Percayalah kepada TUHAN dengan segenap hatimu, dan janganlah bersandar kepada pengertianmu sendiri.', source: 'Amsal 3:5'},
    {text: 'Kasih itu sabar; kasih itu murah hati.', source: '1 Korintus 13:4'},
    {text: 'Firman-Mu itu pelita bagi kakiku dan terang bagi jalanku.', source: 'Mazmur 119:105'},
    {text: 'Kuatkan dan teguhkanlah hatimu; janganlah kecut dan tawar hati.', source: 'Yosua 1:9'},
    {text: 'Mengucap syukurlah dalam segala hal, sebab itulah yang dikehendaki Allah.', source: '1 Tesalonika 5:18'},
    {text: 'Apa pun juga yang kamu perbuat, perbuatlah dengan segenap hatimu seperti untuk Tuhan.', source: 'Kolose 3:23'},
    {text: 'Bersukacitalah dalam pengharapan, sabarlah dalam kesesakan, dan bertekunlah dalam doa.', source: 'Roma 12:12'},
  ],
  katolik: [
    {text: 'Damai sejahtera Kutinggalkan bagimu. Damai sejahtera-Ku Kuberikan kepadamu.', source: 'Yohanes 14:27'},
    {text: 'Marilah kepada-Ku, semua yang letih lesu dan berbeban berat, Aku akan memberi kelegaan kepadamu.', source: 'Matius 11:28'},
    {text: 'Berbahagialah orang yang membawa damai, karena mereka akan disebut anak-anak Allah.', source: 'Matius 5:9'},
    {text: 'TUHAN itu terangku dan keselamatanku, kepada siapakah aku harus takut?', source: 'Mazmur 27:1'},
    {text: 'Lakukanlah perkara-perkara kecil dengan kasih yang besar.', source: 'St. Teresa dari Kalkuta'},
    {text: 'Jangan biarkan apa pun mengusik hatimu; hanya Allah yang mencukupi.', source: 'St. Teresa dari Avila'},
    {text: 'Hati yang gembira adalah obat yang manjur.', source: 'Amsal 17:22'},
    {text: 'Semoga Tuhan memberkati engkau dan melindungi engkau.', source: 'Bilangan 6:24'},
    {text: 'Dalam keheningan, jiwa menemukan kembali kejernihan arahnya.', source: 'Refleksi Devosi Katolik'},
    {text: 'Kasihilah sesamamu manusia seperti dirimu sendiri.', source: 'Markus 12:31'},
  ],
  hindu: [
    {text: 'Lakukanlah kewajibanmu dengan tulus tanpa terikat pada hasil.', source: 'Bhagavad Gita 2.47'},
    {text: 'Ketenangan lahir dari penguasaan pikiran yang tenang dan penuh keseimbangan.', source: 'Bhagavad Gita 2.71'},
    {text: 'Pikiran adalah sahabat bagi orang yang menguasainya.', source: 'Bhagavad Gita 6.6'},
    {text: 'Kebenaran, kebajikan, dan kedamaian adalah fondasi kehidupan yang harmonis.', source: 'Sarasamuscaya'},
    {text: 'Semoga semua makhluk hidup berbahagia dan damai.', source: 'Lokah Samastah Sukhino Bhavantu'},
    {text: 'Jadikanlah dharma sebagai kompas dalam setiap langkah dan keputusan.', source: 'Manusmrti'},
    {text: 'Cahaya pengetahuan menyingkirkan keraguan di dalam hati.', source: 'Bhagavad Gita 4.39'},
    {text: 'Kesabaran dan ketulusan mengantarkan manusia pada kedamaian batin.', source: 'Upanishad'},
  ],
  buddha: [
    {text: 'Pikiran adalah pelopor dari segala sesuatu; pikiran adalah pemimpin dan pembentuknya.', source: 'Dhammapada 1'},
    {text: 'Kebencian tidak akan berakhir dengan kebencian; hanya cinta kasih yang mengakhirinya.', source: 'Dhammapada 5'},
    {text: 'Kesehatan adalah keuntungan terbesar, kepuasan adalah kekayaan terbesar.', source: 'Dhammapada 204'},
    {text: 'Taklukkan diri sendiri, maka itu jauh lebih mulia daripada menaklukkan seribu orang.', source: 'Dhammapada 103'},
    {text: 'Setetes demi setetes tempayan air menjadi penuh; demikian pula kebajikan kecil.', source: 'Dhammapada 122'},
    {text: 'Damai berasal dari dalam; jangan mencarinya di luar dirimu.', source: 'Prinsip Dhamma'},
    {text: 'Latihlah kewaspadaan dan kelembutan dalam setiap tarikan napas.', source: 'Satipatthana'},
    {text: 'Semua makhluk mendambakan kebahagiaan; rawatlah metta dalam keseharian.', source: 'Karaniya Metta Sutta'},
  ],
  konghucu: [
    {text: 'Jangan lakukan kepada orang lain apa yang tidak ingin kamu alami sendiri.', source: 'Lun Yu 15:24'},
    {text: 'Tidak masalah betapa lambat kamu berjalan, asalkan kamu tidak berhenti.', source: 'Lun Yu (prinsip ketekunan)'},
    {text: 'Orang budiman menuntut dari dirinya sendiri, selalu menjaga ketulusan.', source: 'Lun Yu 15:21'},
    {text: 'Belajar tanpa berpikir adalah sia-sia; berpikir tanpa belajar berbahaya.', source: 'Lun Yu 2:15'},
    {text: 'Tiga kali sehari aku memeriksa diri: kesetiaan, ketulusan, dan ketekunan belajar.', source: 'Lun Yu 1:4'},
    {text: 'Di mana ada niat yang lurus, di situ ada keharmonisan keluarga dan batin.', source: 'Da Xue'},
    {text: 'Hormati langit dan rawatlah lima kebajikan: Ren, Yi, Li, Zhi, Xin.', source: 'Ajaran Ru'},
    {text: 'Menghormati orang tua dan bersikap lembut adalah akar dari segala kebaikan.', source: 'Xiao Jing'},
  ],
  universal: [
    {text: 'Ketenangan bukan berarti berada di tempat tanpa suara, melainkan menjaga kejernihan hati.', source: 'Refleksi Mindfulness'},
    {text: 'Langkah kecil yang konsisten setiap hari jauh lebih kuat daripada kesempurnaan sesaat.', source: 'Prinsip Kebiasaan Sehat'},
    {text: 'Kamu tidak harus menyelesaikan semuanya hari ini; cukup lakukan langkah berikutnya dengan hadir.', source: 'Refleksi Harian'},
    {text: 'Syukur mengubah apa yang kita miliki menjadi terasa cukup.', source: 'Refleksi Syukur'},
    {text: 'Istirahat bukanlah kemunduran, melainkan bagian penting dari pertumbuhan jangka panjang.', source: 'Jurnal Kesadaran Diri'},
    {text: 'Fokuslah pada hal yang bisa kamu kendalikan hari ini.', source: 'Refleksi Stoik'},
    {text: 'Perlakukan dirimu dengan kelembutan yang sama seperti kamu memperlakukan sahabatmu.', source: 'Self-Compassion'},
    {text: 'Napas dalam adalah jangkar paling sederhana untuk kembali ke saat ini.', source: 'Latihan Napas Sadar'},
  ],
};

function hashDateKey(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const DAILY_QUOTE_CACHE_KEY = 'bindexel_daily_quote_cache_v1';

export function getDailyQuote(
  mode: ReligionMode,
  localDateKey: string,
  offset = 0
): DailyQuoteItem {
  const pool = DAILY_QUOTES_BY_FAITH[mode] || DAILY_QUOTES_BY_FAITH.universal;
  if (pool.length === 0) {
    return {text: 'Semoga harimu dipenuhi ketenangan dan kejernihan.', source: 'Bindexel'};
  }
  const baseIdx = hashDateKey(`${mode}:${localDateKey}`) % pool.length;
  const idx = ((baseIdx + offset) % pool.length + pool.length) % pool.length;
  return pool[idx];
}

export function readCachedDailyQuote(mode: ReligionMode, localDateKey: string): DailyQuoteItem | null {
  try {
    const raw = localStorage.getItem(DAILY_QUOTE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {mode: string; date: string; quote: DailyQuoteItem};
    if (parsed.mode === mode && parsed.date === localDateKey && parsed.quote?.text) {
      return parsed.quote;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeCachedDailyQuote(
  mode: ReligionMode,
  localDateKey: string,
  quote: DailyQuoteItem
): void {
  try {
    localStorage.setItem(
      DAILY_QUOTE_CACHE_KEY,
      JSON.stringify({mode, date: localDateKey, quote})
    );
  } catch {
    // Ignore storage quota errors
  }
}
