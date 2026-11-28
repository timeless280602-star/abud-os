// Route explicit references to the visible local result, not arbitrary screen contents.
export type WorkspaceIntent = 'read' | 'question';
export function workspaceIntent(raw:string,visible:boolean):WorkspaceIntent|undefined {
 const t=raw.toLowerCase().trim().replace(/^(?:(?:hey|halo|bud|abud|coba|tolong|nah|oke|jadi)[,.!?:\s]+){0,6}/,'').replace(/[.!?]+$/,'').trim();
 if(/\b(?:jangan|tidak usah|gak usah|nggak usah|batal|don't|do not|contoh|misalnya)\b/.test(t))return;
 // Do not intercept explicit Google commands, external apps, or compound mutations.
 if(/\b(?:google workspace|google drive|google docs|google sheets|google slides|layar desktop|chrome|kirim|hapus|ubah|buat|simpan|jalankan|klik|send|delete|create|execute)\b/.test(t))return;
 const panel=/\b(?:workspace|panel hasil|hasil perintah|hasil tool)\b/.test(t);
 if(panel&&/^(?:baca(?:kan|in)?|read|sebutkan|lihat|apa (?:isi|tulisan|yang tampil))\b/.test(t))return 'read';
 if(panel&&/\b(?:jelas\w*|ringkas\w*|rangkum\w*|analisis|apa|gimana|bagaimana|kenapa|mana|berapa|maksud)\b/.test(t))return 'question';
 if(visible&&(/^(?:yang|dari hasil|dari email|dari pesan|dari laporan|bagian|nomor|itu|tadi|kalau (?:yang|laporan|email)|apa (?:inti|maksud|artinya|yang penting)|mana yang|bisa (?:jelas|ringkas)|(?:jelas|ringkas|rangkum)\w* (?:itu|tadi|hasil|isinya)|baca(?:kan|in)? (?:yang|email yang|hasil|itu|tadi))/i.test(t)))return 'question';
}
export class WorkspaceObservation {
 private item?:{chatId:string;source:string;visible:string;at:number;scope:'local'|'public'};
 constructor(private now:()=>number=Date.now){}
 get(chatId:string){const i=this.item;if(i&&this.now()-i.at>600000)this.clear();return this.item?.chatId===chatId?{...this.item}:undefined;}
 remember(chatId:string,report:string,follow=false,scope:'local'|'public'='local'){const old=follow?this.get(chatId):undefined;this.item={chatId,source:old?.source??report.slice(0,16000),visible:report.slice(0,16000),at:this.now(),scope:old?.scope??scope};}
 clear(){this.item=undefined;}
}
