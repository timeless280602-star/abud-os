/** "Apa saja yang bisa kamu lakukan?": a fixed, honest list of what ABUD can do, with example phrases. */
export function capabilitiesQuestion(raw: string): boolean {
  const t = String(raw ?? '').toLowerCase().replace(/[.!?]+$/, '').replace(/^(?:hey\s+|halo\s+|hai\s+)?(?:abud|bud)[,\s]+/, '').replace(/[,\s]+(?:abud|bud)$/, '').trim();
  return /^(?:(?:kamu|lo|lu|elo|elu|abud|anda)\s+)?(?:bisa|dapat|mampu)\s+(?:ngapain|apa(?:\s+(?:saja|aja))?)(?:\s+(?:aja|saja|sih|dong))?$/.test(t)
    || /^apa(?:\s+(?:saja|aja))?\s+yang\s+(?:bisa|dapat|mampu)\s+(?:kamu|lo|lu|elo|anda|abud)\s+(?:lakukan|kerjakan|bantu|lakuin|kerjain)(?:\s+(?:untuk|buat)\s+(?:aku|saya|gue|gw))?$/.test(t)
    || /^(?:fitur|kemampuan)\s+(?:kamu|lo|lu|abud)\s+apa(?:\s+(?:saja|aja))?$/.test(t)
    || /^what can you do(?: for me)?$/.test(t);
}

export function capabilitiesAnswer(voice: boolean): string {
  if (voice) return 'Gue bisa ngobrol dan bantu kerjaan: cek dan ringkas email, analisis file Excel, bikin PPT dari artikel, nulis artikel, notulen dari rekaman meeting, cari lowongan, cari dan buka file atau aplikasi, pengingat, cuaca, riset web, sampai kontrol perangkat rumah. Mau mulai dari yang mana?';
  return [
    'Ini yang bisa gue bantu. Cukup ketik atau ucapkan seperti contoh:',
    '',
    '- Ngobrol dan curhat: "capek banget hari ini", gue sesuaikan nada jawabannya.',
    '- Email: "cek 5 email terbaru, mana yang penting" (perlu Gmail tersambung).',
    '- Data: "analisis data penjualan.xlsx", lalu "bulan apa omzet paling jelek?".',
    '- Dokumen: "bikin ppt dari https://…", "jadiin ppt yang tadi", "simpan yang tadi jadi word".',
    '- Menulis: "tuliskan artikel soal hemat listrik", "bikinin caption ig promo kopi".',
    '- Meeting: "bikin notulen dari rekaman meeting tadi".',
    '- Kerja: "cariin lowongan data analyst di jakarta".',
    '- File dan aplikasi: "cari file laporan maret", "buka file …", "buka aplikasi zoom" (aplikasi apa pun butuh akses penuh).',
    '- Harian: pengingat, cuaca, kalkulator, riset web, ringkas artikel, kotak masuk, dan perangkat rumah.',
    '',
    'Gue tidak mengirim email, menghapus file, atau membayar apa pun tanpa konfirmasi kamu.',
  ].join('\n');
}
