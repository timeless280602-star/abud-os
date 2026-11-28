import type { RouteConfig } from './provider-router';
const GiB=2**30;
export const permitsLocal=(p:RouteConfig)=>p.chatProvider==='jan'||p.chatProvider==='auto'||p.localFallback;
export function recommendedModel(freeBytes:number){
 if(!Number.isFinite(freeBytes)||freeBytes<4*GiB)return null;
 return freeBytes>=8*GiB?{name:'qwen3:4b',size:'sekitar 2,5 GB',minRAM:8*GiB}:{name:'qwen3:1.7b',size:'sekitar 1,4 GB',minRAM:4*GiB};
}
export function taskModel(names:string[],text:string,freeBytes:number){
 if(!Number.isFinite(freeBytes)||freeBytes<4*GiB)return '';
 const simple=text.length<=100&&!/\b(?:analisis|analisa|hitung|buat|bikin|susun|kode|coding|file|dokumen|excel|riset|bandingkan|jelaskan|buka|kerjakan|lanjut|review|plan|write|calculate|analy[sz]e|create|compare)\b/i.test(text);
 const order=freeBytes>=8*GiB&&!simple?['qwen3:4b','qwen3:1.7b']:['qwen3:1.7b',...(freeBytes>=8*GiB?['qwen3:4b']:[])];
 return order.find(n=>names.includes(n))??'';
}
export async function pullRecommended(model:string,signal:AbortSignal,transport:typeof fetch=fetch){
 if(model!=='qwen3:4b'&&model!=='qwen3:1.7b')throw Error('Model tidak diizinkan.');
 signal.throwIfAborted();
 const r=await transport('http://127.0.0.1:11434/api/pull',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,stream:false}),signal:AbortSignal.any([signal,AbortSignal.timeout(45*60*1000)])});
 if(!r.ok){await r.body?.cancel();throw Error(`Download model gagal (HTTP ${r.status}). Periksa koneksi dan ruang penyimpanan.`);}
 const result=await r.json();signal.throwIfAborted();
 if(result?.status!=='success')throw Error('Ollama belum mengonfirmasi download selesai. Periksa model sebelum mencoba lagi.');
}
