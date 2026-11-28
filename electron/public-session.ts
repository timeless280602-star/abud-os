import {articleUrl,type Article} from './article-reader';
import {validateSearch} from './web-search';
import type {BrowseEvidence,BrowseFinding} from './browser-research';
import {sensitiveClipboard} from './clipboard-intelligence';
import type {PublicDialogue} from './conversation-core';
export type PublicFollow={command:string}|{openUrl:string}|{report:string}|{explain:Article;query:string}|{readCached:Article};
export type SummaryScope='article'|'research'|'latest';
// Read-only summary intent: recognize concepts and references, not complete sentences.
export function summaryCue(raw:string){return /\b(?:(?:me)?ringkas(?:in|kan|an|nya|annya)?|(?:me)?rangkum(?:in|kan|an|nya|annya)?|jelas(?:in|kan)|jelasin(?:nya)?|simpul(?:in|kan)|kesimpulan(?:nya)?|inti(?:nya)?|summary|summari[sz]e|poin[ -]poin|poin penting)\b/i.test(raw);}
export function summarySafe(raw:string){return raw.length<=400&&!/[\r\n\x00-\x1f\x7f-\x9f]|https?:|[;`]/i.test(raw)&&!sensitiveClipboard(raw)&&!/\b(?:jangan|batal|tidak|nggak|gak|hapus|ubah|reset|instal|install|buka|bukain|jalankan|kirim|download|unduh|upload|file|folder|dokumen|layar|clipboard|rahasia|privat|password|token|email|contoh|misalnya|andaikan)\b/i.test(raw);}
function localSummary(raw:string):SummaryScope|undefined{
 if(!summaryCue(raw)||!summarySafe(raw))return;
 // Do not reuse an old result when asked to retrieve fresh information.
 if(/\b(?:cari|baca)\b/i.test(raw)&&!/\b(?:tadi|barusan|sebelumnya|sudah|udah|kita|yang)\b/i.test(raw))return;
 const t=raw.toLowerCase().replace(/[,.!?]/g,' ').trim();
 // Closed vocabulary of conversational modifiers and public-context references. Unknown topic words go to semantic routing, not an assumed old article.
 const allowed=/^(?:oke|ok|okay|baik|sip|nah|oh|iya|ya|jadi|bud|abud|but|bu|put|buat|coba|tolong|terus|lalu|kemudian|sekarang|lu|lo|kamu|gua|gue|gw|aku|saya|kita|bisa|boleh|mau|pengen|ingin|minta|kasih|berikan|bikin|bikinin|buatkan|(?:me)?ringkas(?:in|kan|an|nya|annya)?|(?:me)?rangkum(?:in|kan|an|nya|annya)?|jelas(?:in|kan)|jelasinnya|simpul(?:in|kan)|kesimpulan(?:nya)?|inti(?:nya)?|summary|summari[sz]e|poin|poin-poin|penting|utama|apa|saja|aja|dong|deh|nih|loh|lho|itu|ini|tersebut|tadi|terakhir|sebelumnya|hasil(?:nya)?|isi(?:nya)?|artikel(?:nya)?|riset(?:nya)?|pencarian(?:nya)?|bacaan(?:nya)?|sumber(?:nya)?|yang|dari|tentang|untuk|ke|secara|singkat|sedikit|lebih|singkatnya|padat|jelas|sederhana|sederhananya|bahasa|indonesia|cari|baca|bahas|workspace|buatkan|hasilkan|tampilkan|udah|sudah|barusan|di|dapat|ketemu|ditemukan|dan|dengan)$/;
 if(!t.split(/\s+/).every(w=>allowed.test(w)))return;
 if(/\b(?:riset(?:nya)?|pencarian(?:nya)?)\b/.test(t)&&!/\b(?:ringkasan|rangkuman|workspace)\b/.test(t))return 'research';
 if(/\b(?:artikel(?:nya)?|bacaan(?:nya)?)\b/.test(t)&&!/\b(?:workspace|tersebut)\b/.test(t))return 'article';
 if(/\b(?:inti(?:nya)?|ringkasan(?:nya)?|rangkuman(?:nya)?|workspace|kesimpulan(?:nya)?)\b/.test(t))return 'latest';
 return 'article';
}
export function explicitPublicReference(raw:string){return /\b(?:artikel(?:nya)?|article|sumber(?:nya)?|source|riset(?:nya)?|research|workspace|pencarian(?:nya)?|bacaan(?:nya)?)\b/i.test(raw);}
type Entry={focus?:'dialogue'|'public';at:number;query:string;urls:string[];articles?:Article[];report?:string;article?:Article;summary?:string};
function summaryText(findings:readonly BrowseFinding[],scope:'article'|'research'){
 const points=findings.slice(0,3).map(f=>f.claim.trim()).filter(Boolean);
 return points.length?'Inti ringkasan publik sebelumnya:\n'+points.map((p,i)=>`${i+1}. ${p}`).join('\n')+'\nCatatan: '+(scope==='article'?'Berdasarkan satu artikel.':'Berdasarkan cuplikan sumber riset.')+' Kutipan cocok, klaim belum diverifikasi independen.':'Ringkasan sebelumnya belum menghasilkan kesimpulan AI yang valid. Hanya cuplikan sumber yang tersedia.';
}
export class PublicSession {
 private entries=new Map<string,Entry>();
 constructor(private now=Date.now){}
 private fresh(id:string){
  const e=this.entries.get(id),age=e?this.now()-e.at:Infinity;
  if(!e||age<0||age>10*60*1000){this.entries.delete(id);return;}
  return e;
 }
 private prune(){for(const id of this.entries.keys())this.fresh(id);}
 remember(id:string,query:string,e?:BrowseEvidence,report?:string,findings?:readonly BrowseFinding[]){
  if(!id||sensitiveClipboard(query)||/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i.test(query))return;
  try{query=validateSearch(query);}catch{return;}
  let urls:string[];try{urls=(e?.sources??[]).slice(0,3).map(s=>articleUrl(s.url).href);}catch{return;}
  const articles=(e?.sources??[]).slice(0,3).flatMap((source,i)=>{const a=source.cachedArticle??source;return typeof a.text==='string'&&a.text.trim()&&typeof a.title==='string'?[{title:a.title,url:urls[i],text:a.text.slice(0,8000),truncated:a.truncated||a.text.length>8000}]:[];});
  this.prune();this.entries.delete(id);this.entries.set(id,{at:this.now(),query,urls,articles,report:report?.slice(0,16000),summary:findings?summaryText(findings,'research'):undefined});
  while(this.entries.size>16)this.entries.delete(this.entries.keys().next().value!);
 }
 rememberArticle(id:string,article:Article){
  if(!id)return;let url:string;try{url=articleUrl(article.url).href;}catch{return;}
  const old=this.fresh(id),e=old&&(old.urls.includes(url)||old.urls.length===0)?old:{at:this.now(),query:'isi artikel publik',urls:[url]};
  this.prune();this.entries.delete(id);this.entries.set(id,{...e,focus:'public',at:this.now(),article:{...article,url,text:article.text.slice(0,8000)},summary:undefined});while(this.entries.size>16)this.entries.delete(this.entries.keys().next().value!);
 }
 rememberSummary(id:string,findings:readonly BrowseFinding[]){const e=this.fresh(id);if(!e||!e.article)return;this.entries.set(id,{...e,focus:'public',at:this.now(),summary:summaryText(findings,'article')});}
 /** The article most recently read or researched in this chat (for follow-ups such as "bikin ppt dari artikel tadi"). */
 lastArticle(id:string):Article|undefined{const e=this.fresh(id);return e?.article??e?.articles?.[0];}
 hasContext(id:string){const e=this.fresh(id);return !!e&&!!(e.article||e.report);}
 routingContext(id:string,raw:string){const e=this.entries.get(id);return this.hasContext(id)&&(e?.focus!=='dialogue'||explicitPublicReference(raw));}
 markDialogue(id:string){const e=this.fresh(id);if(e)this.entries.set(id,{...e,focus:'dialogue'});}
 dialogueContext(id:string):PublicDialogue|undefined{
  const e=this.fresh(id);if(!e){this.clear(id);return;}
  if(!e.article&&!e.report)return;
  const result:PublicDialogue={topic:e.query.slice(0,300),article:e.article?{title:e.article.title.slice(0,180),url:e.article.url,excerpt:e.article.text.slice(0,1400)}:undefined,sources:e.articles?.slice(0,3).map(a=>({ordinal:e.urls.indexOf(a.url)+1,title:a.title.slice(0,150),url:a.url,excerpt:a.text.slice(0,420)})),summary:e.summary?.slice(0,950),report:e.article?undefined:e.report?.slice(0,950)};
  return sensitiveClipboard(JSON.stringify(result))?undefined:result;
 }
 exportContext(id:string):PublicDialogue|undefined{
  const e=this.fresh(id),ctx=this.dialogueContext(id);if(!e||!ctx)return;
  const out={...ctx,summary:e.summary,report:e.report};return sensitiveClipboard(JSON.stringify(out))?undefined:out;
 }
 explanation(id:string,scope:SummaryScope):PublicFollow{
  const e=this.fresh(id);if(!e){this.clear(id);return {report:'Belum ada artikel atau hasil riset terbaru dalam percakapan ini. Minta riset publik atau baca artikel terlebih dahulu.'};}
  if(scope==='latest'&&e.summary)return {report:e.summary};
  if(e.article&&scope!=='research')return {explain:{...e.article},query:e.query};
  if(e.report)return {report:'Hasil riset sebelumnya (bukan pencarian baru):\n\n'+e.report};
  return {report:'Belum ada artikel yang berhasil dibaca dari pencarian ini. Minta riset atau berikan URL artikel terlebih dahulu.'};
 }
 resolveOrdinal(id:string,ordinal:number,open:boolean):PublicFollow{
  const e=this.fresh(id);
  if(!e){this.clear(id);return {report:'Tidak ada daftar artikel riset terbaru dalam percakapan ini.'};}
  if(!Number.isInteger(ordinal)||ordinal<1||ordinal>3)return {report:'Nomor artikel tidak tersedia.'};
  const url=e.urls[ordinal-1];if(!url)return {report:'Hasil artikel tersebut belum tersedia.'};
  const cached=e.articles?.find(a=>a.url===url);
  return open?{openUrl:url}:cached?{readCached:cached}:{command:'/article read '+url};
 }
 clear(id?:string){if(id)this.entries.delete(id);else this.entries.clear();}
 follow(id:string,raw:string):PublicFollow|undefined{
  if(raw.length>400||/[\r\n\x00-\x1f\x7f-\x9f]/.test(raw))return;
  const t=raw.trim().toLowerCase().replace(/^(?:oke|ok|okay|baik|sip|hei|hey)(?:[,.!:]+\s*|\s+)/,'').replace(/^(?:bud|abud|but|bu|put|buat)[,.:\s]+/,'').replace(/[.!?]+$/,'').replace(/\s+/g,' ').trim();
  // Resolve ordinal references before generic search. No URL is inferred from the model or speech.
  const ordinal=/^(?:(?:sekarang|coba|tolong) ){0,2}(?:(?:lu|lo|kamu) )?(baca(?:in|kan)?|buka(?:in|kan)?) (?:artikel|hasil|link)(?: yang)? (pertama|kedua|ketiga|nomor [123]|[123])(?: tadi| sebelumnya| itu)?(?: di chrome)?(?: dong| ya| deh)?$/.exec(t);
  // Repair questions ("where is the article I requested?") are read-only, not a new search.
  const repair=summarySafe(raw)&&/\b(?:mana|tampilkan|lihat(?:kan)?|kasih|berikan)\b/i.test(t)&&/\bartikel(?:nya)?\b/i.test(t)&&!(/\b(?:cari|riset|google|chrome|baru)\b/i.test(t))&&t.replace(/[,.!?]/g,' ').split(/\s+/).filter(Boolean).every(w=>/^(?:mana|artikel(?:nya)?|kan|gue|gua|gw|aku|saya|lu|lo|kamu|minta|tadi|yang|pertama|kedua|ketiga|nomor|[123]|itu|ini|dong|ya|deh|coba|tolong|tampilkan|lihat(?:kan)?|kasih|berikan|isinya|isi|teks|baca|barusan|sebelumnya|kok|belum|ada|udah|sudah|hasil|di|workspace)$/.test(w));
  const scope=localSummary(raw);if(scope&&(explicitPublicReference(raw)||this.routingContext(id,raw)))return this.explanation(id,scope);
  const e=this.fresh(id);if(!e){this.clear(id);return ordinal||repair?{report:'Tidak ada daftar artikel riset terbaru dalam percakapan ini. Minta riset publik terlebih dahulu.'}:undefined;}
  if(ordinal){
   const n=ordinal[2]==='pertama'||/1$/.test(ordinal[2])?0:ordinal[2]==='kedua'||/2$/.test(ordinal[2])?1:2;
   const url=e.urls[n];if(!url)return {report:'Hasil artikel tersebut belum tersedia. Minta riset publik terlebih dahulu.'};
   const cached=e.articles?.find(a=>a.url===url);return ordinal[1].startsWith('buka')?{openUrl:url}:cached?{readCached:cached}:{command:'/article read '+url};
  }
  if(repair){const m=/\b(pertama|kedua|ketiga|nomor [123]|[123])\b/.exec(t);const url=m?e.urls[m[1]==='pertama'||/1$/.test(m[1])?0:m[1]==='kedua'||/2$/.test(m[1])?1:2]:e.article?.url??(e.urls.length===1?e.urls[0]:undefined);const a=e.articles?.find(v=>v.url===url)??(e.article?.url===url?e.article:undefined);return a?{readCached:a}:url?{command:'/article read '+url}:{report:'Artikel mana yang dimaksud? Sebutkan nomor artikel dari daftar riset.'};}
  if(e.focus!=='dialogue'&&/^(?:coba |tolong )?(?:cariin|carikan|cari) (?:itu|tadi|topik tadi|tutorialnya)(?: (?:di google|di chrome|di internet))?(?: dong)?$/.test(t))return {command:'/browser search '+e.query};

 }
}
export const publicSession=new PublicSession();
