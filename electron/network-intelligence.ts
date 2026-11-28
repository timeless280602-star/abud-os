// Bounded diagnostics only. No arbitrary targets, settings changes or cloud AI.
export type NetworkRequest={kind:'help'|'invalid'|'local'|'internet'};
export const networkHelp='/network local — 5 ping ke gateway IPv4 tunggal yang terdeteksi.\n/network internet — gateway, 5 ping ke 1.1.1.1 dan resolusi IPv4 example.com.\nBud, cek kenapa ping gw tinggi.\nHanya diagnosis sesaat, tanpa perubahan pengaturan.';
export function networkCommand(raw:string):NetworkRequest|undefined{
 const t=raw.trim().replace(/^(?:hey\s+)?(?:abud|bud)[,\s]+/i,'').replace(/[.!?]+$/,'').trim();
 if(/^\/network(?:\s+help)?$/i.test(t))return {kind:'help'};
 if(/^(?:\/network\s+local|cek (?:gateway|koneksi lokal))$/i.test(t))return {kind:'local'};
 if(/^(?:\/network\s+internet|cek (?:koneksi internet|kenapa ping (?:gw|gue|saya) tinggi|apakah koneksi (?:gw|gue|saya) stabil buat streaming|koneksi buat gaming))$/i.test(t))return {kind:'internet'};
 return /^\/network(?:\s|$)/i.test(t)?{kind:'invalid'}:undefined;
}
export type Samples=(number|null)[];
export type NetworkPort={guard:()=>void;probe:(mode:'network-gateway'|'network-public'|'network-dns')=>Promise<unknown>};
function samples(raw:unknown):Samples|null{
 if(raw===null)return null;
 if(!Array.isArray(raw)||raw.length!==5||!raw.every(x=>x===null||(typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1000)))throw Error('Data probe tidak valid.');
 return raw as Samples;
}
export function metrics(raw:Samples){
 const good=raw.filter((x):x is number=>x!==null);let sum=0,pairs=0;
 for(let i=1;i<raw.length;i++){const a=raw[i-1],b=raw[i];if(a!==null&&b!==null){sum+=Math.abs(a-b);pairs++;}}
 return {received:good.length,loss:(raw.length-good.length)*100/raw.length,avg:good.length?good.reduce((a,b)=>a+b,0)/good.length:null,jitter:pairs?sum/pairs:null};
}
function describe(label:string,s:Samples|null){
 if(!s)return `${label}: tidak tersedia / target tidak unik.`;
 const m=metrics(s),fmt=(x:number|null)=>x===null?'n/a':`${x.toFixed(1)} ms`;
 return `${label}: ${m.received}/5 balasan, ${m.loss}% tanpa balasan ICMP; RTT rata-rata ${fmt(m.avg)}; variasi RTT berurutan ${fmt(m.jitter)}.`;
}
export async function runNetwork(mode:'local'|'internet',port:NetworkPort){
 const read=async(m:Parameters<NetworkPort['probe']>[0])=>{port.guard();const r=await port.probe(m);port.guard();return r;};
 const local=samples(await read('network-gateway'));
 const lines=[describe('Gateway IPv4',local)];
 let pub:Samples|null=null,dns:unknown=null;
 if(mode==='internet'){
  pub=samples(await read('network-public'));dns=await read('network-dns');if(dns!==true&&dns!==false&&dns!==null)throw Error('Data DNS tidak valid.');
  lines.push(describe('Internet (1.1.1.1)',pub),`DNS (example.com): ${dns===true?'resolusi IPv4 berhasil (cache mungkin digunakan)':dns===false?'gagal atau timeout':'tidak tersedia'}.`);
 }
 if(local&&metrics(local).loss>0)lines.push('Ada balasan gateway yang hilang; periksa Wi-Fi/kabel atau pembatasan ICMP router.');
 if(local&&metrics(local).loss===0&&pub&&metrics(pub).loss>0)lines.push('Gateway merespons semua probe tetapi target internet tidak; periksa jalur WAN/ISP atau pembatasan ICMP target.');
 if(dns===false)lines.push('Resolusi DNS tidak berhasil; ulangi atau periksa konfigurasi secara manual.');
 lines.push('Sampel kecil sesaat, bukan speed test, tes server game, atau pengukuran bandwidth streaming. ICMP dapat diblokir/dibatasi; hasil tidak membuktikan penyebab. Tidak ada pengaturan yang diubah.');
 return lines.join('\n\n');
}
