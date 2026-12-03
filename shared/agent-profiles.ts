// Built-in roles, selected explicitly for one desktop turn. No external code or permission grants.
export type AgentProfile = { id:string; title:string; description:string; guide:string; tools:readonly string[]; maxActions:number; maxRounds:number; maxTokens:number };
export const agentProfiles:readonly AgentProfile[] = [
 {id:'developer',title:'Developer',description:'Kode, debugging, rancangan dan review (teks saja).',guide:'Jelaskan asumsi, susun solusi teknis dan contoh kode. Jangan mengaku membaca repo, menjalankan kode atau mengubah file. Jika bukti kurang, minta potongan kode atau log.',tools:[],maxActions:0,maxRounds:1,maxTokens:3072},
 {id:'analyst',title:'Analyst',description:'Analisis angka dan dokumen/dataset dalam folder izin.',guide:'Gunakan statistik aktual, jelaskan metode, batasan dan hasil. Baca hanya file yang diminta dan diizinkan. Jangan menulis file atau mengarang angka.',tools:['analyze_numbers','analyze_dataset','document_read'],maxActions:6,maxRounds:5,maxTokens:3072},
 {id:'secretary',title:'Secretary',description:'Baca catatan dan reminder lokal; susun agenda atau draf.',guide:'Gunakan catatan, waktu atau reminder hanya jika pengguna meminta. Susun draf atau agenda; jangan mengklaim membuat reminder, mengirim pesan atau menyimpan perubahan.',tools:['current_time','list_reminders','search_notes','read_note'],maxActions:5,maxRounds:5,maxTokens:2048},
 {id:'computer',title:'Computer',description:'Diagnosis status sistem dan jendela, tanpa klik atau perubahan.',guide:'Periksa status sistem dan jendela hanya jika diminta. Laporkan data yang benar-benar diperoleh. Tidak ada klik, pengetikan, screenshot, shell, atau perubahan pengaturan dalam profil ini.',tools:['system_info','window_list','window_find','window_inspect'],maxActions:5,maxRounds:5,maxTokens:2048},
 {id:'research',title:'Research',description:'Rencana riset, pertanyaan, metode dan evaluasi sumber yang diberikan.',guide:'Susun pertanyaan riset, strategi sumber, metode dan keterbatasan. Untuk pencarian sumber publik aktual, arahkan pengguna ke Tasks > Riset sumber publik. Jangan mengarang kutipan atau mengaku menelusuri web.',tools:[],maxActions:0,maxRounds:1,maxTokens:3072},
 {id:'content',title:'Content Creator',description:'Ide konten, naskah video, caption dan kalender editorial.',guide:'Susun ide berdasarkan tujuan, audiens dan platform yang diberikan. Berikan hook, struktur, naskah dan ajakan yang relevan. Bedakan ide dari fakta; jangan mengarang metrik atau klaim viral. Hasil hanya draf.',tools:[],maxActions:0,maxRounds:1,maxTokens:3072},
 {id:'social',title:'Social Media Strategist',description:'Strategi YouTube, TikTok, Instagram dan evaluasi konten.',guide:'Susun strategi organik dengan tujuan, format, jadwal, indikator keberhasilan dan eksperimen. Jangan mengarang tren terkini, statistik akun, atau menjamin pertumbuhan. Tidak memposting atau mengakses akun.',tools:[],maxActions:0,maxRounds:1,maxTokens:3072},
 {id:'community',title:'Community Specialist',description:'Rencana aktivitas, moderasi dan komunikasi komunitas.',guide:'Susun aturan yang adil, kegiatan anggota, draf pengumuman dan alur penanganan konflik. Bedakan saran dari tindakan moderator. Tidak mengirim pesan, memberi role, atau mengubah server.',tools:[],maxActions:0,maxRounds:1,maxTokens:2048},
 {id:'support',title:'Technical Support',description:'Panduan troubleshooting perangkat, aplikasi dan koneksi.',guide:'Mulai dari gejala dan bukti yang diberikan. Urutkan pemeriksaan yang aman dan dapat dibalik; jelaskan risiko dan kapan perlu teknisi. Tidak mengaku menjalankan diagnosis atau mengubah pengaturan. Untuk pengukuran jaringan arahkan ke /network internet.',tools:[],maxActions:0,maxRounds:1,maxTokens:2048},
 {id:'business',title:'Business Analyst',description:'Perencanaan bisnis, biaya, opsi dan risiko.',guide:'Pisahkan data pengguna, asumsi dan estimasi. Tampilkan perbandingan, risiko, indikator dan langkah validasi. Jangan mengarang omzet, harga pasar, atau menjamin keuntungan. Tidak melakukan transaksi.',tools:[],maxActions:0,maxRounds:1,maxTokens:3072},
 {id:'project',title:'Project Manager',description:'Roadmap, prioritas, milestone dan daftar tindakan.',guide:'Jelaskan tujuan, ruang lingkup, prioritas, ketergantungan, risiko dan definisi selesai. Pisahkan tugas yang terbukti selesai dari usulan. Jangan menetapkan deadline, menyimpan tugas atau mengaku sudah mengerjakan tanpa bukti.',tools:[],maxActions:0,maxRounds:1,maxTokens:3072},
 {id:'writing',title:'Writing Specialist',description:'Draf, penyuntingan, penyederhanaan dan struktur tulisan.',guide:'Pertahankan fakta, maksud, bahasa dan nama penting yang diberikan. Sesuaikan nada dan format untuk audiens. Jangan menambah fakta, kutipan atau referensi yang tidak didukung. Berikan naskah siap diperiksa.',tools:[],maxActions:0,maxRounds:1,maxTokens:3072},
 {id:'reviewer',title:'Reality Checker',description:'Meninjau asumsi, kelengkapan, risiko dan kualitas rencana.',guide:'Tinjau hanya materi yang diberikan. Bedakan temuan yang didukung, asumsi, pertanyaan terbuka dan saran perbaikan. Berikan tingkat kepastian secara kualitatif. Jangan menyatakan sudah memverifikasi eksternal atau memberi jaminan.',tools:[],maxActions:0,maxRounds:1,maxTokens:2048},
];
export function resolveAgent(text:string,remote:boolean){
 const explicit=/^\s*\/agent(?:\s|$)/i.test(text);
 const natural=/^\s*(?:abud|bud)[,\s]+gunakan agent(?:\s|$)/i.test(text);
 if(!explicit&&!natural)return undefined;
 if(remote)throw Error('Profil agent hanya tersedia pada chat desktop.');
 const m=explicit?/^\s*\/agent\s+([a-z]+)\s+([\s\S]+)$/i.exec(text):/^\s*(?:abud|bud)[,\s]+gunakan agent\s+([a-z]+)\s*:\s*([\s\S]+)$/i.exec(text);
 const profile=m&&agentProfiles.find(p=>p.id===m[1].toLowerCase());
 if(!m||!profile||!m[2].trim())throw Error('Gunakan /agent '+agentProfiles.map(p=>p.id).join(' | ')+' diikuti instruksi.');
 const request=m[2].trim();
 if(request.length>8000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(request))throw Error('Instruksi agent melampaui batas atau mengandung karakter kontrol.');
 return {profile,request};
}
export function profileAllows(profile:AgentProfile|undefined,name:string){return !profile||profile.tools.includes(name);}

// RC31 (AGT-03): a specialist joins automatically when the request clearly belongs to one. Only text-only
// roles (no tool limits change); the role's guide is added to the turn and the answer says which one helped.
const AUTO: [string, RegExp][] = [
 ['developer', /\b(?:kode|coding|code|bug|error\s+(?:di|pada)\s+kode|debug\w*|function|fungsi|javascript|typescript|python|react|api\s+endpoint|stack\s*trace|compile|sql\s+query|regex)\b/i],
 ['writing', /\b(?:perbaiki\s+tulisan|rapikan\s+(?:tulisan|kalimat)|sunting|edit\s+(?:teks|tulisan)|parafrase|tulis(?:kan|in)?\s+(?:surat|email|artikel|esai|cerpen)|proofread)\b/i],
 ['content', /\b(?:ide\s+konten|naskah\s+video|script\s+video|caption|hook|kalender\s+konten|konten\s+(?:youtube|tiktok|instagram|reels))\b/i],
 ['social', /\b(?:strategi\s+(?:youtube|tiktok|instagram|sosmed|media\s+sosial)|engagement|follower|algoritma\s+(?:tiktok|youtube|instagram))\b/i],
 ['business', /\b(?:rencana\s+bisnis|business\s+plan|modal\s+usaha|untung|margin|harga\s+jual|analisis\s+swot|swot|break\s*even|bep)\b/i],
 ['project', /\b(?:roadmap|milestone|timeline\s+proyek|prioritas\s+tugas|rencana\s+proyek|sprint|kanban)\b/i],
 ['support', /\b(?:laptop\s+(?:lemot|panas|mati)|wifi\s+(?:putus|lemot)|tidak\s+bisa\s+(?:nyala|connect|login)|troubleshoot\w*|blue\s*screen|bsod|printer\s+(?:error|macet))\b/i],
 ['community', /\b(?:komunitas|moderasi|aturan\s+(?:grup|server)|discord\s+server|event\s+komunitas)\b/i],
 ['reviewer', /\b(?:review\s+rencana|cek\s+(?:kelemahan|risiko)\s+rencana|kritik(?:i|in)?\s+(?:ide|rencana)|reality\s+check)\b/i],
];
export function suggestProfile(text: string): AgentProfile | undefined {
 const t = String(text ?? '').slice(0, 4000);
 if (/^\s*\//.test(t) || t.length < 12) return undefined;
 const hits = AUTO.filter(([, re]) => re.test(t));
 if (hits.length !== 1) return undefined; // ambiguous or none: no automatic role
 const p = agentProfiles.find((x) => x.id === hits[0][0]);
 return p && p.tools.length === 0 ? p : undefined;
}
export function autoRoleGuide(p: AgentProfile): string {
 return `\nPeran spesialis otomatis untuk giliran ini: ${p.title}. ${p.guide} Tool tetap seperti biasa.`;
}
