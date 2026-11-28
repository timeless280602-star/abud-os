import {validateSearch,runWebSearch} from './web-search';
import {sensitiveClipboard} from './clipboard-intelligence';
export type InternetRequest={kind:'help'|'invalid'}|{kind:'wiki'|'github'|'youtube'|'search';query:string};
export const internetHelp='/internet wiki <topik publik> — pengantar Wikipedia Indonesia, fallback Inggris jika kosong/gagal.\n/internet github <owner/repo> — metadata repo publik.\n/internet youtube <ID video atau URL watch/youtu.be tanpa parameter tambahan> — judul dan channel saja.\n/internet search <kata pencarian publik> — hasil web DuckDuckGo HTML/Lite.\nTidak membaca artikel web bebas, transkrip, akun atau cookie.';
export function internetCommand(raw:string):InternetRequest|undefined{
 const t=raw.trim();if(/^\/internet(?:\s+help)?$/i.test(t))return {kind:'help'};
 const m=/^\/internet\s+(wiki|github|youtube|search)\s+([^\r\n]+)$/i.exec(t);if(m)return {kind:m[1].toLowerCase() as 'wiki'|'github'|'youtube'|'search',query:m[2].trim()};
 const a=/^(?:bud|abud)[,\s]+cari pengantar(?: wikipedia)?(?: tentang)?\s+([^\r\n]+)$/i.exec(t);if(a)return {kind:'wiki',query:a[1].trim()};
 const search=/^(?:bud|abud)[,\s]+cari (?:di web|di internet)\s+([^\r\n]+)$/i.exec(t);if(search)return {kind:'search',query:search[1].trim()};
 return /^\/internet(?:\s|$)/i.test(t)?{kind:'invalid'}:undefined;
}
export type PublicRequest={kind:'wiki'|'github'|'youtube'|'search';query:string};
export function validateInternet(r:PublicRequest):PublicRequest{
 if(r.kind==='search')return {kind:r.kind,query:validateSearch(r.query)};
 const q=r.query.trim();if(!q||q.length>160||/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/.test(q)||sensitiveClipboard(q))throw Error('Input publik tidak valid atau diduga mengandung kredensial.');
 if(r.kind==='wiki'&&!/^[\p{L}\p{N}][\p{L}\p{N} .,'()&+_-]*$/u.test(q))throw Error('Topik Wikipedia harus berupa kata pencarian publik, bukan URL.');
 if(r.kind==='github'&&!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_-][A-Za-z0-9_.-]{0,99}$/.test(q))throw Error('Gunakan owner/repo publik.');
 if(r.kind==='youtube'){
  const m=/^(?:https:\/\/(?:www\.youtube\.com\/watch\?v=|youtu\.be\/))?([A-Za-z0-9_-]{11})$/.exec(q);if(!m)throw Error('Gunakan ID video atau URL YouTube tanpa parameter tambahan.');return {kind:r.kind,query:m[1]};
 }
 if(r.kind!=='wiki'&&r.kind!=='github')throw Error('Sumber tidak didukung.');return {kind:r.kind,query:q};
}
const clean=(x:unknown,max:number)=>typeof x==='string'?x.replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
const url=(base:string,params:Record<string,string>)=>{const u=new URL(base);u.search=new URLSearchParams(params).toString();return u;};
export type InternetPort={guard:()=>void;signal:AbortSignal;request?:typeof fetch};
async function json(u:URL,p:InternetPort):Promise<any>{
 p.guard();const signal=AbortSignal.any([p.signal,AbortSignal.timeout(10000)]);signal.throwIfAborted();const response=await (p.request??fetch)(u,{signal,redirect:'error',credentials:'omit',headers:{accept:'application/json','User-Agent':'ABUD-OS/1.0 (public information assistant)'}});p.guard();signal.throwIfAborted();if(!response.ok)throw Error('HTTP '+response.status);
 const reader=response.body?.getReader();if(!reader)throw Error('Respons kosong.');let bytes=0,s='';const d=new TextDecoder();try{while(true){p.guard();signal.throwIfAborted();const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>512*1024)throw Error('Respons terlalu besar.');s+=d.decode(value,{stream:true});}p.guard();signal.throwIfAborted();return JSON.parse(s+d.decode());}finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
}
export function internetConsent(r:PublicRequest){return r.kind==='search'?'DuckDuckGo HTML; bila tidak ada hasil terbaca, DuckDuckGo Lite. Tidak membuka link hasil.':r.kind==='wiki'?'Wikipedia Indonesia; bila gagal atau kosong, Wikipedia Inggris.':r.kind==='github'?'GitHub API publik.':'YouTube oEmbed (ID video publik).';}
export async function runInternet(raw:PublicRequest,p:InternetPort):Promise<string>{
 const r=validateInternet(raw);p.guard();p.signal.throwIfAborted();const lines:string[]=[];
 if(r.kind==='search'){lines.push(await runWebSearch(r.query,p));}
 else if(r.kind==='wiki'){
  for(const lang of ['id','en'] as const){p.guard();p.signal.throwIfAborted();try{
   const a=await json(url(`https://${lang}.wikipedia.org/w/api.php`,{action:'query',generator:'search',gsrsearch:r.query,gsrnamespace:'0',gsrlimit:'2',prop:'extracts',exintro:'1',explaintext:'1',exchars:'650',format:'json',formatversion:'2'}),p);
   const matches:string[]=[];if(a?.error||!Array.isArray(a?.query?.pages))throw Error('Tidak ada halaman.');const ids=new Set<number>();for(const page of a.query.pages.slice(0,2)){const title=clean(page?.title,140),extract=clean(page?.extract,650);if(!Number.isSafeInteger(page?.pageid)||page.pageid<=0||ids.has(page.pageid)||!title||extract.length<30)continue;ids.add(page.pageid);matches.push(`${title}\n${extract}\nhttps://${lang}.wikipedia.org/?curid=${page.pageid}`);}
   if(!matches.length)throw Error('Tidak ada pengantar.');lines.push(`Wikipedia ${lang.toUpperCase()}: ${matches.length} pengantar`,...matches);break;
  }catch{p.guard();p.signal.throwIfAborted();lines.push(`Wikipedia ${lang.toUpperCase()}: gagal atau tidak ada pengantar yang dapat digunakan.`);}}
  lines.push('Cuplikan pengantar, bukan pencarian web umum atau verifikasi fakta.');
 }else if(r.kind==='github'){
  const a=await json(new URL(`https://api.github.com/repos/${r.query}`),p);if(a?.private!==false||typeof a?.full_name!=='string'||a.full_name.toLowerCase()!==r.query.toLowerCase())throw Error('Metadata repo publik tidak cocok.');
  lines.push(`Repository: ${r.query}`,`Deskripsi: ${clean(a.description,400)||'Tidak tersedia'}`,`Lisensi yang dilaporkan: ${clean(a.license?.spdx_id,60)||'Tidak tersedia'}`,`Bahasa: ${clean(a.language,60)||'Tidak tersedia'}`,`Stars: ${Number.isSafeInteger(a.stargazers_count)&&a.stargazers_count>=0?a.stargazers_count:'Tidak tersedia'}`,`https://github.com/${r.query}`,'Metadata saja; lisensi, isi source dan keamanan belum diaudit.');
 }else{
  const video=`https://www.youtube.com/watch?v=${r.query}`;const a=await json(url('https://www.youtube.com/oembed',{url:video,format:'json'}),p);const title=clean(a?.title,200),author=clean(a?.author_name,140);if(a?.type!=='video'||!title||!author)throw Error('Metadata video tidak valid.');lines.push(`Judul: ${title}`,`Channel: ${author}`,video,'Metadata saja; tidak membaca, merangkum atau mengunduh video/transkrip.');
 }
 p.guard();p.signal.throwIfAborted();return [...lines,`Diambil: ${new Date().toISOString()}`,'Data sumber eksternal tidak tepercaya; tidak dijalankan dan tidak dikirim ke AI.'].join('\n\n');
}
