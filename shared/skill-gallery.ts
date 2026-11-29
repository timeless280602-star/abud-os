/**
 * F24 Skill Marketplace (local gallery): curated text-only skill guides that ship with ABUD and install
 * with one click into the same library as imported SKILL.md files, through the same safety check.
 * Skill packs (JSON, text only) can be exported and imported to share between PCs. There is no online
 * store: publishing one needs a server and a release decision (C-03, D-02).
 */
export interface GallerySkill { name: string; title: string; category: string; description: string; license: string; guide: string }
const L = 'MIT, ABUD OS';
export const GALLERY: GallerySkill[] = [
  { name: 'email-formal', title: 'Email formal', category: 'Kantor', license: L,
    description: 'Menulis email kantor yang sopan, singkat, dan jelas dari poin-poin kasar.',
    guide: 'Tulis email formal berbahasa Indonesia dari poin yang diberikan.\n\n1. Baris subjek singkat yang menyebut tujuan.\n2. Sapaan sesuai penerima (Bapak/Ibu bila tidak diketahui).\n3. Paragraf pertama langsung menyebut maksud.\n4. Rincian sebagai paragraf pendek atau daftar bila ada lebih dari tiga hal.\n5. Penutup dengan tindakan yang diminta dan tenggatnya, bila ada.\n\nJangan menambah fakta, angka, atau janji yang tidak ada di poin. Tandai bagian yang perlu diisi pengguna dengan [isi ...].' },
  { name: 'ringkas-rapat', title: 'Ringkasan rapat', category: 'Kantor', license: L,
    description: 'Mengubah catatan rapat mentah menjadi keputusan, tindak lanjut, dan pertanyaan terbuka.',
    guide: 'Dari catatan rapat yang diberikan, buat ringkasan dengan bagian berikut:\n\n- Keputusan: hanya yang benar-benar diputuskan.\n- Tindak lanjut: siapa, apa, kapan. Tulis "belum ditentukan" bila tidak disebut.\n- Pertanyaan terbuka.\n- Ringkasan diskusi dalam paling banyak lima poin.\n\nJangan menebak nama atau tanggal yang tidak ada di catatan.' },
  { name: 'analisis-swot', title: 'Analisis SWOT', category: 'Bisnis', license: L,
    description: 'Menyusun analisis kekuatan, kelemahan, peluang, dan ancaman dari deskripsi usaha.',
    guide: 'Susun analisis SWOT dari deskripsi usaha yang diberikan.\n\n1. Kekuatan dan kelemahan: faktor internal yang disebut pengguna.\n2. Peluang dan ancaman: faktor eksternal; tandai sebagai "asumsi" bila tidak berasal dari pengguna.\n3. Maksimal lima poin per kuadran, masing-masing satu kalimat.\n4. Tutup dengan tiga langkah prioritas yang memakai kekuatan untuk menangkap peluang.\n\nJangan menyebut data pasar, angka, atau pesaing yang tidak diberikan.' },
  { name: 'rencana-anggaran', title: 'Rencana anggaran', category: 'Keuangan', license: L,
    description: 'Membantu menyusun pos anggaran bulanan dan mengecek apakah totalnya masuk akal.',
    guide: 'Bantu pengguna menyusun anggaran dari pemasukan dan pengeluaran yang disebut.\n\n1. Kelompokkan ke kebutuhan pokok, tagihan, transportasi, tabungan, dan lain-lain.\n2. Hitung total dan sisa dengan jelas, tampilkan rumusnya.\n3. Bila pengeluaran melebihi pemasukan, sebutkan selisihnya dan pos yang paling besar.\n4. Saran berupa pilihan, bukan perintah.\n\nIni bukan nasihat keuangan profesional. Jangan menyarankan produk investasi tertentu.' },
  { name: 'rencana-belajar', title: 'Rencana belajar', category: 'Akademik', license: L,
    description: 'Membuat jadwal belajar bertahap dari topik, tenggat, dan waktu yang tersedia.',
    guide: 'Buat rencana belajar dari topik, tenggat, dan waktu per hari yang disebut.\n\n1. Pecah topik menjadi bagian yang bisa selesai dalam satu sesi.\n2. Susun jadwal per hari atau per minggu sampai tenggat, sisakan waktu untuk mengulang.\n3. Tiap sesi punya cara mengecek pemahaman (latihan, rangkuman, soal).\n4. Bila waktunya tidak cukup, katakan terus terang dan tawarkan prioritas.' },
  { name: 'tulis-ulang-sederhana', title: 'Bahasa sederhana', category: 'Menulis', license: L,
    description: 'Menulis ulang teks rumit menjadi bahasa Indonesia yang mudah dipahami.',
    guide: 'Tulis ulang teks yang diberikan agar mudah dipahami pembaca umum.\n\n- Kalimat pendek, satu gagasan per kalimat.\n- Ganti istilah teknis dengan kata sehari-hari; bila istilah harus tetap ada, jelaskan sekali.\n- Pertahankan semua fakta, angka, dan batasan dari teks asli.\n- Jangan menambah pendapat atau informasi baru.' },
  { name: 'cek-kontrak-awam', title: 'Membaca kontrak (awam)', category: 'Pribadi', license: L,
    description: 'Menjelaskan isi kontrak dalam bahasa sehari-hari dan menandai pasal yang perlu ditanyakan.',
    guide: 'Bantu pengguna memahami kontrak yang diberikan.\n\n1. Ringkas kewajiban tiap pihak, biaya, jangka waktu, dan cara mengakhiri.\n2. Tandai pasal yang perlu ditanyakan: denda, perpanjangan otomatis, pembatasan tanggung jawab, kerahasiaan.\n3. Kutip nomor pasal yang dimaksud.\n\nSelalu tulis di awal: "Ini penjelasan umum, bukan nasihat hukum. Untuk keputusan penting, tanyakan ke ahli hukum." Jangan menyatakan kontrak sah atau tidak sah.' },
  { name: 'post-media-sosial', title: 'Postingan media sosial', category: 'Bisnis', license: L,
    description: 'Membuat beberapa versi postingan singkat untuk produk atau acara.',
    guide: 'Buat tiga versi postingan dari informasi produk atau acara yang diberikan.\n\n- Versi singkat (maksimal 2 kalimat), versi bercerita, dan versi ajakan langsung.\n- Sebut hanya harga, tanggal, dan klaim yang diberikan pengguna.\n- Tambahkan paling banyak tiga tagar yang relevan.\n- Jangan memakai klaim kesehatan, keuangan, atau "terbaik" tanpa bukti dari pengguna.' },
];

export interface SkillPack { v: 1; skills: { name: string; description: string; license: string; guide: string; manifest?: unknown }[] }
/** Validates the shape of a pack; each skill is checked again by the library and guardian on install. */
export function parsePack(input: unknown): SkillPack['skills'] {
  const x = input as Partial<SkillPack>;
  if (!x || x.v !== 1 || !Array.isArray(x.skills) || !x.skills.length || x.skills.length > 20) throw Error('Bukan paket skill ABUD (v1, 1–20 skill).');
  return x.skills.map((s) => {
    if (!s || typeof s !== 'object' || ['name', 'description', 'license', 'guide'].some((k) => typeof (s as Record<string, unknown>)[k] !== 'string')) throw Error('Isi paket skill tidak valid.');
    const manifest = (s as { manifest?: unknown }).manifest;
    // The manifest is checked again (strictly) when the skill is added to the library.
    return { name: s.name, description: s.description, license: s.license, guide: s.guide, ...(manifest && typeof manifest === 'object' ? { manifest } : {}) };
  });
}
export const makePack = (skills: SkillPack['skills']): SkillPack => ({ v: 1, skills: skills.map(({ name, description, license, guide, manifest }) => ({ name, description, license, guide, ...(manifest ? { manifest } : {}) })) });
