// Explicit, bounded local intent aliases. Never interpret model output or web content as commands.
export const UAT_BUILD='RC1-V3-GOOGLE-HUB';
export type DirectIntent={kind:'route';command:string;voiceAllowed:boolean}|{kind:'timer';seconds:number}|{kind:'timer-help'}|{kind:'status'}|{kind:'diagnose'};
const nums:Record<string,number>={satu:1,dua:2,tiga:3,empat:4,lima:5,enam:6,tujuh:7,delapan:8,sembilan:9,sepuluh:10,sebelas:11,'dua belas':12,'lima belas':15,'dua puluh':20,'tiga puluh':30,'enam puluh':60};
// A deictic phrase is not a public search query. Resolve it against the active
// session first; without context, let dialogue clarify rather than search "itu".
export function unresolvedReference(raw:string){return /^(?:(?:yang|topik|artikel|hasil|sumber|ringkasan|tutorial|itu|ini)\s+)?(?:itu|ini|tadi|barusan|sebelumnya|tersebut|pertama|kedua|ketiga|nomor [123])(?:\s+(?:dong|ya|deh))?$/i.test(raw.trim())||/^(?:tutorialnya|artikelnya|hasilnya|sumbernya|that|this|it|the previous one)$/i.test(raw.trim());}
export function directIntent(raw:string):DirectIntent|undefined{
 if(raw.length>1200||/[\r\n\x00-\x08\x0b-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/.test(raw))return;
 let t=raw.trim();if(t.startsWith('**')&&t.endsWith('**'))t=t.slice(2,-2).trim();
 if(/^\/uat status$/i.test(t))return {kind:'status'};
 if(/^\/uat diagnose$/i.test(t))return {kind:'diagnose'};
 // Normalize only recognized natural commands, not arbitrary chat, slash arguments, or URLs.
 t=t.replace(/^(?:(?:hey|hai|halo|oke|ok)\s+)?(?:a[ -]?bud|bud)[,.:!?\s]+/i,'').trim().replace(/[.!?]+$/,'').trim();
 if(!t.startsWith('/')&&!/https?:\/\//i.test(t))t=t.replace(/\s+/g,' ');
 const route=(command:string):DirectIntent=>({kind:'route',command,voiceAllowed:true});
 // A conversational preamble is allowed only for a fixed website target.
 const youtube=/^(?:(?:gw|gue|gua|aku|saya) (?:lagi |sedang )?(?:pengen|ingin|mau) (?:nonton|menonton|lihat) (?:youtube|you tube)[,; ]+)?(?:(?:tolong|coba) )?(?:buka|bukain|bukakan) (?:(?:youtube|you tube) )?(?:di|dari|lewat|melalui|pakai) (?:google )?(?:chrome|krom|crome)(?: (?:dong|ya|deh))?$/i;
 if(youtube.test(t)&&/\b(?:youtube|you tube)\b/i.test(t)||/^(?:tolong |coba )?(?:buka|bukain|bukakan) (?:youtube|you tube)(?: (?:dong|ya|deh))?$/i.test(t)||/^(?:tolong |coba )?(?:buka|bukain) (?:google )?(?:chrome|krom|crome) (?:ke|untuk nonton) (?:youtube|you tube)(?: (?:dong|ya|deh))?$/i.test(t))return route('/browser site youtube');
 const app=/^(?:tolong\s+|coba\s+)?(?:buka|bukakan|jalankan|bukain|buka in)\s+(?:aplikasi\s+)?(discord|obs(?: studio)?|spotify|(?:google )?chrome|(?:microsoft )?edge|notepad|calculator|kalkulator)$/i.exec(t);
 if(app)return route('/apps open '+app[1]);
 // Accept common Indonesian conversational/STT variants at command boundaries only.
 // Query payloads are never phonetic-corrected (e.g. FiveM is not 5 Mbps).
 const lead='(?:(?:tolong|coba|bantu(?: (?:gw|gue|gua|aku|saya))?|bisa(?: tolong)?)\\s+){0,2}';
 const chrome='(?:(?:google )?(?:chrome|krom|crome))';
 const search='(?:cari(?:kan|in)?|search(?:ing)?|mencari|nyari(?:in)?)';
 const sep='(?:\\s*[,;:]\\s*|\\s+)';
 const browserPrefix=`(?:buka(?:kan|in)? (?:aplikasi )?${chrome}${sep}(?:(?:dan|lalu|terus|kemudian)${sep})?${search}(?: (?:di|lewat) (?:google|${chrome}))?|${search} (?:di|lewat|melalui|pakai) ${chrome}|${search} di google)`;
 if(new RegExp(`^${lead}${browserPrefix}$`,'i').test(t))return route('/browser');
 const browser=new RegExp(`^${lead}${browserPrefix}\\s+(.+)$`,'i').exec(t);
 if(browser)return unresolvedReference(browser[1])?undefined:route('/browser search '+browser[1]);
 const research='(?:riset(?:kan|in)?|research|re-search|telusuri|menelusuri|lakukan riset|cari tahu|caritahu|cari tau)';
 const publicPlace='(?:internet|web|website|google|online)';
 const researchPrefix=`(?:${research}(?: (?:di|lewat|melalui|dari) ${publicPlace}| ${publicPlace})?(?: (?:tentang|mengenai|soal|untuk))?|${search} (?:informasi|referensi|artikel|tahu) (?:di|dari|lewat|melalui) ${publicPlace}(?: (?:tentang|mengenai|soal))?)`;
 if(new RegExp(`^${lead}${researchPrefix}$`,'i').test(t))return route('/browse');
 const conversational=t.replace(/^(?:gw|gue|gua|aku|saya) (?:lagi )?(?:mau|ingin|pengen) (?:tahu|tau)\s+(.+?)[,;]\s*(?:coba|tolong) (?:riset|research|cari) (?:di|lewat) (?:internet|web|google)(?: (?:dong|ya))?$/i,'riset di internet $1');
 // Explicit browser destination wins over generic web research. Query remains user-provided.
 const googleSuffix=new RegExp(`^${lead}${search} (.+?) (?:di|lewat|dari|pakai) (?:google|${chrome})(?: (?:dong|ya|deh))?$`,'i').exec(t);
 if(googleSuffix)return unresolvedReference(googleSuffix[1])?undefined:route('/browser search '+googleSuffix[1]);
 // STT sometimes renders riset as reset. Only interpret this as a read-only research request
 // with an explicit recommendation topic and conclusion clause, never a settings reset.
 const conclusion= /^(?:(?:tolong|coba) )?(?:(?:lu|lo|kamu) )?(?:reset|riset|research) (.+?)[,; ]+(?:terus|lalu|kemudian|dan) (?:(?:lu|lo|kamu) )?(?:kasih|berikan|buat(?:kan)?|jelaskan) (?:gue |gw |gua |aku |saya )?(?:kesimpulan(?:nya)?|rangkuman(?:nya)?)(?: (?:ke|buat|untuk) (?:gue|gw|gua|aku|saya))?$/i.exec(t);
 if(conclusion&&/\b(?:terbaik|rekomendasi|best|perbandingan|optimal)\b/i.test(conclusion[1])&&!/\b(?:jangan|batal|hapus|ubah|install|instal|password|token|rahasia|privat|file|folder|reset|buka|jalankan)\b/i.test(conclusion[1])&&!/https?:|[;`]/i.test(conclusion[1]))return route('/browse research '+conclusion[1]);
 const researchText=conversational.replace(/^(?:(?:tolong|coba) )?(?:lu|lo|kamu) (?=(?:riset|research|cari tahu|cari tau|telusuri)\b)/i,'').replace(/^(?:(?:tolong|coba) )?(?:carikan|cariin|cari) (.+?) (?:di|dari|lewat) (?:internet|web|google|online)(?: (?:dong|ya|deh))?$/i,'riset di internet $1');
 const browse=new RegExp(`^${lead}${researchPrefix}\\s+(.+)$`,'i').exec(researchText);
 if(browse)return unresolvedReference(browse[1])?undefined:route('/browse research '+browse[1]);
 const web=new RegExp(`^${lead}${search} (?:di|lewat|melalui) (?:web|internet|online)\\s+(.+)$`,'i').exec(t);
 if(web)return unresolvedReference(web[1])?undefined:route('/internet search '+web[1]);
 if(/^(?:tolong\s+|coba\s+)?(?:sekarang (?:gw|gue|gua|aku|saya) (?:lagi|sedang) buka aplikasi apa|(?:gw|gue|gua|aku|saya) (?:lagi|sedang) buka aplikasi apa(?: sekarang)?|aplikasi apa yang sedang aktif|aplikasi apa yang aktif|cek aplikasi aktif|(?:gw|gue|gua|aku|saya) (?:lagi|sedang) pakai aplikasi apa(?: sekarang)?|(?:sekarang )?(?:gw|gue|gua|aku|saya) (?:lagi|sedang) (?:ada|berada) di aplikasi apa)$/i.test(t))return route('/context foreground');
 const ram='(?:ram|r[ .-]a[ .-]m|memori ram)';
 const device='(?: (?:komputer|pc|p c|laptop)(?: (?:gw|gue|gua|aku|saya|ini))?| (?:gw|gue|gua|aku|saya|ini))?';
 const usage='(?:(?:penggunaan|pemakaian|sisa|kapasitas|kondisi|status|utilisasi) )?';
 const now='(?: (?:sekarang|saat ini|dong|ya))?';
 const ramTarget=`${usage}${ram}${device}`;
 if(new RegExp(`^${lead}(?:(?:cek|check|periksa|lihat|tunjukkan|tampilkan|kasih tahu) (?:berapa(?: persen)? )?${ramTarget}${now}|(?:berapa|berapa sih|berapa persen) ${ramTarget}${now}|${ramTarget} (?:berapa|berapa persen|terpakai berapa|tersisa berapa|berapa sekarang)${now})$`,'i').test(t))return route('/context resources');
 const timer=/^(?:(?:tolong\s+|coba\s+)?(?:ingetin|ingetinlah|ingatkan|ingetkan|ingati|ingatin)\s+(?:gw|gue|gua|aku|saya)\s+|(?:buat|pasang|set)\s+timer\s+)([\d]+|[a-z]+(?:\s+[a-z]+)?)\s+(detik|menit|jam)(?:\s+lagi)?$/i.exec(t);
 if(timer){const key=timer[1].toLowerCase(),amount=/^\d{1,7}$/.test(key)?Number(key):Object.hasOwn(nums,key)?nums[key]:NaN;const unit=timer[2].toLowerCase();const seconds=amount*(unit==='jam'?3600:unit==='menit'?60:1);return Number.isSafeInteger(seconds)&&seconds>=1&&seconds<=604800?{kind:'timer',seconds}:{kind:'timer-help'};}
 if(/^(?:ingetin|ingatkan|ingetkan) (?:gw|gue|gua|aku|saya)$/i.test(t))return {kind:'timer-help'};
 return undefined;
}

// Parse an explicitly spoken duration, independent of clause ordering. Ambiguous/multiple
// durations are not guessed; semantic selection is still needed for novel sentences.
export function spokenDuration(raw:string):number|undefined{
 const words=Object.keys(nums).sort((a,b)=>b.length-a.length).join('|');
 const matches=[...raw.matchAll(new RegExp(`\\b(\\d{1,7}|${words})\\s+(detik|menit|jam)\\b`,'gi'))];
 if(matches.length!==1||/\b(?:lebih|kurang|sekitar|setengah|seperempat|koma|atau|sampai|minus)\b/i.test(raw)||/\d[.,]\d/.test(raw))return;
 const prefix=raw.slice(0,matches[0].index).trimEnd();
 if(/(?:[-−]|\d[.,]|\b(?:nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|belas|puluh|ratus|ribu|juta|seratus|seribu))$/i.test(prefix))return;
 const [,n,u]=matches[0],amount=/^\d+$/.test(n)?Number(n):nums[n.toLowerCase()];
 const seconds=amount*(u.toLowerCase()==='jam'?3600:u.toLowerCase()==='menit'?60:1);
 return Number.isSafeInteger(seconds)&&seconds>=1&&seconds<=604800?seconds:undefined;
}
