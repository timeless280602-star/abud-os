// RC23 (roadmap P1.2 step 2): free phrasing → one local command, offline, no model.
import { describe, it, expect } from 'vitest';
import { freeIntent, FREE_INTENT_IDS } from '../shared/free-intent';
import { contextCommand } from '../shared/context-mode';
import { ghostCommand } from '../electron/ghost';
import { networkCommand } from '../electron/network-intelligence';
import { applicationCommand } from '../electron/application-integration';
import { windowCommand } from '../electron/window-control';
import { replayCommand } from '../electron/command-replay';
import { blackBoxCommand } from '../electron/guardian';

// Four rounds were written; rounds 2-4 were first measured unseen (20/24+12/15, 13/16+8/12, 19/20+17/20) and then
// fixed, so all of them now guard against regressions.
const POSITIVE: [string, string][] = [
['internet gue lemot banget nih','net-internet'],['bud wifi kok lemot ya','net-internet'],['koneksi lagi jelek gak sih','net-internet'],['ping gw tinggi banget pas main','net-internet'],
['internetnya kenapa ya lambat bgt','net-internet'],['tolong cek internet dong','net-internet'],['jaringan lagi error ya?','net-internet'],['inet putus putus terus','net-internet'],
['router gue masih nyambung ga','net-local'],['coba cek modem','net-local'],['wifi rumah lagi bermasalah ga','net-local'],
['aplikasi apa aja yg ada di laptop gue','apps-list'],['app apa aja yang udah keinstall','apps-list'],['cek aplikasi yang terpasang dong','apps-list'],
['jendela apa aja yang lagi kebuka','window-list'],['apa aja yg lagi kebuka sekarang','window-list'],['window apa aja yg open','window-list'],
['website gue down ga','site-status'],['server gw masih idup?','site-status'],['webnya masih jalan kan','site-status'],
['sekarang lagi mode apa','mode-status'],['abud lagi pake mode apa sih','mode-status'],
['gue mau fokus kerja, jangan diganggu','mode-fokus'],['jangan ganggu gue dulu ya','mode-fokus'],['aku butuh konsentrasi','mode-fokus'],
['gue mau mabar dulu','mode-game'],['mau main valorant nih','mode-game'],['waktunya ngegame','mode-game'],
['gue mau masuk zoom','mode-rapat'],['mau call sama klien bentar','mode-rapat'],['aku mau presentasi sekarang','mode-rapat'],
['rapatnya udah kelar','mode-normal'],['udahan gamingnya','mode-normal'],['balikin kayak biasa','mode-normal'],
['mode hantu lagi nyala ga','ghost-status'],['abud lagi offline gak','ghost-status'],
['perintah tersimpan gue apa aja','replay-list'],['lihat perintah yang udah disimpen','replay-list'],
['abud tadi ngapain aja','black-box'],['tindakan apa aja yang udah kamu jalanin','black-box'],
['bud internet aman kan?','net-internet'],['kok lag parah ya mainnya','net-internet'],['koneksi wifi gue stabil ga buat streaming','net-internet'],['coba tes jaringan','net-internet'],
['sinyal wifi jelek banget','net-internet'],['modemnya normal ga ya','net-local'],['gateway rumah aman?','net-local'],
['program apa aja yang terinstal di pc','apps-list'],['daftar app di laptop gue','apps-list'],
['ada jendela apa aja yang kebuka','window-list'],['server vps gue down ga','site-status'],['website toko gue masih idup kan','site-status'],
['mode yang lagi aktif apa ya','mode-status'],['aku mau deep work 2 jam','mode-fokus'],['tolong jangan ganggu aku','mode-fokus'],
['gue mau push rank','mode-game'],['mau main ml dulu','mode-game'],['bentar lagi gue ada zoom','mode-rapat'],['gue lagi teams meeting','mode-rapat'],
['zoomnya udah beres','mode-normal'],['kelar mabar','mode-normal'],['abud lagi mode offline ga','ghost-status'],
['perintah rekaman gue mana aja','replay-list'],['tadi abud ngapain aja di pc','black-box'],
['bud cek koneksi gue dong','net-internet'],['internet mati ga sih','net-internet'],['wifinya lelet bgt','net-internet'],['jaringan lagi gangguan ya','net-internet'],
['router aman ga','net-local'],['app apa aja yang ada di mac gue','apps-list'],['lagi kebuka apa aja','window-list'],['server gue idup ga','site-status'],
['abud sekarang di mode apa','mode-status'],['gue mau konsentrasi nulis skripsi','mode-fokus'],['mau mabar sama temen','mode-game'],['gue ada call sekarang','mode-rapat'],
['meetingnya udah selesai','mode-normal'],['mode hantu aktif ga','ghost-status'],['perintah yang gue simpen apa aja','replay-list'],['riwayat tindakan abud dong','black-box'],
['koneksi gue kenapa ya kok lemot','net-internet'],['tolong cek wifi','net-internet'],['ping ke server game tinggi ga','net-internet'],['internetan lagi bermasalah nih','net-internet'],
['cek modem rumah dong','net-local'],['aplikasi yang terinstal di laptop apa aja','apps-list'],['jendela yang terbuka apa aja ya','window-list'],['website gue bisa diakses ga','site-status'],
['mode apa yang lagi nyala','mode-status'],['jangan ganggu, aku lagi fokus','mode-fokus'],['mau main genshin bentar','mode-game'],['aku mau gmeet sama dosen','mode-rapat'],
['presentasinya udah kelar','mode-normal'],['ghost mode lagi nyala ga','ghost-status'],['daftar perintah yang direkam','replay-list'],['log aksi abud hari ini dong','black-box'],
['internet lagi down ga','net-internet'],['saya mau rapat dulu','mode-rapat'],['gue mau ngegame sekarang','mode-game'],['udah selesai fokusnya','mode-normal']
];
const NEGATIVE: string[] = [
'cara mempercepat internet gimana','apa itu ping','paket internet murah apa','matikan internet abud','gue mau beli router baru','aplikasi edit video yang bagus apa',
'buka aplikasi spotify','tutup jendela chrome','jendela kamar gue rusak','cara bikin website','pantau situs tokoku.com','mode gelap dong','game apa yang bagus','rapat besok jam berapa',
'tips fokus belajar','kerjaan gue belum selesai','film hantu yang serem apa','jalankan perintah belanja','apa yang harus gue lakukan hari ini','halo apa kabar','hari ini cuacanya gimana',
'internet itu ditemukan siapa','jelaskan cara kerja router','gue lagi capek banget','buatkan ringkasan rapat','gue mau download game','server minecraft yang bagus apa','berapa harga vps',
'kirim email ke bos lalu cek internet','misalnya internet lemot harus ngapain',
'internet di indonesia mahal ga','router tp-link bagus ga','gue mau beli modem','aplikasi catatan yang bagus apa','windows 11 bagus ga','situs berita terpercaya apa',
'mode pesawat itu apa','gue suka main game horor','rapat kemarin bahas apa','gue fokus banget tadi','tolong catat rapat ini','ceritain film hantu',
'perintah apa aja yang bisa kamu lakuin','apa yang harus gue kerjain besok','ping pong itu olahraga apa',
'internet itu apa sih','gue lagi main sama anak','zoom itu aplikasi apa','fokus kamera hp gue blur','wifi di kafe ini gratis ga','server minecraft gue mau bikin',
'aplikasi buat belajar bahasa inggris apa','abud lu bisa ngapain aja','gue rapat sama tim tadi siang','mode malam di iphone gimana','perintah gue jelas ga sih','website buat jualan bagusnya apa',
'internet rumah pakai provider apa','router itu fungsinya apa','game ini bagus ga','gue habis rapat capek','tolong ingetin rapat jam 3','fokus gue gampang buyar',
'zoom in fotonya dong','server kantor gue jauh','tolong buka website tokopedia','aplikasi ini kok error','perintah lu ga jelas','gue main bola tadi sore','mode hantu itu buat apa',
'kirim pesan ke ibu','berapa kurs dolar hari ini','window shopping di mall seru','jendela rumah perlu dicat','abud pinter banget','status whatsapp gue','koneksi gue sama dia lagi renggang'
];
const SITE = /^(?:status|cek status|kondisi)\s+(?:situs|website|server|pemantauan situs)$/i;

describe('free phrasing → local command', () => {
  it.each(POSITIVE)('%s → %s', (text, id) => {
    expect(freeIntent(text)?.id).toBe(id);
  });
  it.each(NEGATIVE)('stays chat: %s', (text) => {
    expect(freeIntent(text)).toBeUndefined();
  });
  it('every intent has positive cases, and every canonical command is understood by its real parser', () => {
    for (const id of FREE_INTENT_IDS) expect(POSITIVE.some(([, x]) => x === id)).toBe(true);
    const commands = new Map(POSITIVE.map(([t]) => { const r = freeIntent(t)!; return [r.id, r.command]; }));
    const parsed = (c: string) => !!(contextCommand(c) || ghostCommand(c) || networkCommand(c) || applicationCommand(c) || windowCommand(c) || replayCommand(c) || blackBoxCommand(c) || SITE.test(c));
    for (const [id, c] of commands) expect(parsed(c), `${id}: ${c}`).toBe(true);
    expect(contextCommand(commands.get('mode-normal')!)).toEqual({ kind: 'exit' });
    expect(ghostCommand(commands.get('ghost-status')!)).toBe('status');
  });
  it('never routes slash commands, links, long text, several lines or chains', () => {
    for (const t of ['/network', 'cek internet https://x.com', 'internet lemot '.repeat(12), 'internet lemot\ncek', 'internet lemot lalu kirim email ke bos'])
      expect(freeIntent(t)).toBeUndefined();
  });
  it('main applies it only when no local parser already took the sentence', async () => {
    const { readFileSync } = await import('node:fs');
    const m = readFileSync('electron/main.ts', 'utf8');
    const line = m.split('\n').find((l) => l.includes('const fi=freeIntent(text)'))!;
    for (const p of ['modeCommand', 'ghostCommand', 'networkCommand', 'applicationCommand', 'windowCommand', 'replayCommand', 'blackBoxCommand', 'siteRequest', 'visualCommand']) expect(line).toContain(`!${p}(text)`);
    expect(line).toMatch(/^\s*if\(!remote\)/);
    expect(m.indexOf('const fi=freeIntent(text)')).toBeGreaterThan(m.indexOf('if(projectCmd){'));
  });
});
