// Explicit native tasks. Raw private text never needs to leave the device for these routes.
export type LocalRoutine={kind:'screenshot'}|{kind:'reminder';title:string;due:number}|{kind:'reminder-list'}|{kind:'reminder-help';message:string};
const blocked=/\b(?:jangan|gausah|gak usah|nggak usah|tidak usah|tidak perlu|gak perlu|nggak perlu|tak perlu|do not|no need to|don't|never|misalnya|contoh|andaikan|seandainya|bagaimana cara|how to)\b/i;
const reminderCue=/\b(?:ingetin|ingatkan|ingetkan|ingatin|reminder|pengingat|alarm|remind(?: me)?)\b/i;
const cancelCue=/\b(?:cancel|batalkan|hapus|ubah|ganti|reschedule|bukan)\b/i;
const digit:Record<string,number>={satu:1,dua:2,tiga:3,empat:4,lima:5,enam:6,tujuh:7,delapan:8,sembilan:9,sepuluh:10,sebelas:11,'dua belas':12};
const words=Object.keys(digit).sort((a,b)=>b.length-a.length).join('|');
const time=new RegExp(`\\b(?:jam|pukul)\\s+(\\d{1,2}|${words})(?:[:.](\\d{2}))?(?:\\s*(pagi|siang|sore|malam|am|pm))?\\b|\\b(\\d{1,2})(?:[:.](\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?)\\b`,'gi');
export function localRoutine(raw:string,now=new Date()):LocalRoutine|undefined{
 if(raw.length>500||/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff;`]/.test(raw)||blocked.test(raw))return;
 const t=raw.trim().replace(/[.!?]+$/,'').trim();
 if(/^(?:(?:oke|ok|nah|sip|bud|abud|abut|tolong|coba|please|bisa|bantu(?: gue| gw| aku| saya)?)[,\s]+){0,5}(?:ambil(?:in|kan)?|capture|take(?: a)?|buat(?:kan)?|screenshot|screenshoot)(?:\s+(?:screenshot|screenshoot|tangkapan layar|screen shot|layar(?: (?:pc|komputer|gue|gw|saya|ini))?))?(?:\s+(?:coba|dong|ya|please|sekarang))*$/i.test(t)&&/\b(?:screenshot|screenshoot|screen shot|tangkapan layar|capture layar)\b/i.test(t))return {kind:'screenshot'};
 if(!reminderCue.test(t))return;
 if(/\b(?:apa itu|apa arti|kenapa|mengapa|fungsi|cara|what is|why)\b/i.test(t))return;
 if(/\b(?:list|daftar|lihat|tampilkan|cek|check)\b/i.test(t)&&!cancelCue.test(t)&&!(/\b(?:buat|set|ingetin|ingatkan|remind me)\b/i.test(t)))return {kind:'reminder-list'};
 // Do not guess which existing reminder to delete; use explicit UI selection instead.
 if(cancelCue.test(t))return {kind:'reminder-help',message:'Gue belum membatalkan atau mengubah pengingat apa pun. Pilih pengingat yang tepat di daftar Reminders agar jadwal lain tidak ikut terhapus.'};
 if(!/\b(?:ingetin|ingatkan|ingetkan|ingatin|remind me|set|buat(?:kan)?|pasang|bikin|tolong|bisa)\b/i.test(t))return;
 const m=[...t.matchAll(time)];
 if(!m.length){if(/\b(?:detik|menit|jam)\b/i.test(t)&&/\b(?:lagi|timer)\b/i.test(t))return;return {kind:'reminder-help',message:'Jam berapa gue harus ingetin? Sebutkan jam dan pagi atau malam, misalnya jam 8 malam.'};}
 if(m.length!==1||/\b(?:atau|antara|sekitar|next week|minggu depan|lusa|bulan|tahun|senin|selasa|rabu|kamis|jumat|sabtu|minggu|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tanggal)\b/i.test(t)||/\b\d{1,2}[/-]\d{1,2}\b/.test(t))return {kind:'reminder-help',message:'Sebutkan satu tanggal dan jam yang jelas. Gue belum menyimpan pengingat.'};
 const match=m[0],n=match[1]??match[4],minute=Number(match[2]??match[5]??0),period=(match[3]??match[6]??'').toLowerCase().replace(/\./g,'');let hour=/^\d+$/.test(n)?Number(n):digit[n.toLowerCase()];
 if(!Number.isInteger(hour)||hour>23||minute>59||period&&(hour<1||hour>12))return {kind:'reminder-help',message:'Jam itu tidak valid. Gue belum menyimpan pengingat.'};
 if(!period&&hour>=1&&hour<=12)return {kind:'reminder-help',message:`Jam ${hour} pagi atau malam? Gue belum menyimpan pengingat.`};
 if(period){const midnight=hour===12&&period==='malam';hour=hour%12;if(!midnight&&['pm','siang','sore','malam'].includes(period))hour+=12;}
 const due=new Date(now);if(/\b(?:besok|tomorrow)\b/i.test(t))due.setDate(due.getDate()+1);due.setHours(hour,minute,0,0);
 if(due.getTime()<=now.getTime())return {kind:'reminder-help',message:'Jam itu sudah lewat. Maksudnya besok? Gue belum menyimpan pengingat.'};
 const title=/\b(?:meeting|rapat|pertemuan)\b/i.test(t)?'Meeting': 'Pengingat ABUD';
 return {kind:'reminder',title,due:due.getTime()};
}
