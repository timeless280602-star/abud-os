// Explicit, one-shot desktop context. Never background monitor, persist or send to AI.
export type ContextKind='snapshot'|'window'|'resources'|'suggest'|'foreground';
const apps:Readonly<Record<string,{label:string;hint:string}>>=Object.freeze({
 discord:{label:'Discord',hint:'Gunakan perintah ABUD untuk bantuan komunitas.'},
 obs64:{label:'OBS Studio',hint:'Gunakan ABUD untuk bantuan pengaturan streaming.'},
 spotify:{label:'Spotify',hint:'Aplikasi aktif terdeteksi; ABUD tidak membaca isi pemutaran.'},
 notepad:{label:'Notepad',hint:'Salin teks yang ingin diringkas, lalu gunakan /clipboard summarize.'},
 calculator:{label:'Calculator',hint:'Gunakan ABUD untuk menjelaskan perhitungan yang lu masukkan.'},
 calculatorapp:{label:'Calculator',hint:'Gunakan ABUD untuk menjelaskan perhitungan yang lu masukkan.'},
 chrome:{label:'Google Chrome',hint:'Gunakan /clipboard url untuk memeriksa struktur URL yang lu salin.'},
 msedge:{label:'Microsoft Edge',hint:'Gunakan /clipboard url untuk memeriksa struktur URL yang lu salin.'},
 explorer:{label:'File Explorer',hint:'Gunakan daftar jendela atau skill file yang sudah diberi izin.'},
 winword:{label:'Microsoft Word',hint:'Salin bagian dokumen dan gunakan /clipboard correct atau summarize.'},
 excel:{label:'Microsoft Excel',hint:'Gunakan analisis dataset pada CSV/XLSX di folder yang sudah diizinkan.'},
 powerpnt:{label:'Microsoft PowerPoint',hint:'Salin materi yang ingin diringkas atau ditulis ulang.'},
 code:{label:'Visual Studio Code',hint:'Salin pesan error atau kode dan gunakan /clipboard error atau code.'},
 // macOS apps (keys come from bundle ids in macos.js).
 safari:{label:'Safari',hint:'Gunakan /clipboard url untuk memeriksa struktur URL yang lu salin.'},
 finder:{label:'Finder',hint:'Gunakan skill file pada folder yang sudah diberi izin.'},
 textedit:{label:'TextEdit',hint:'Salin teks yang ingin diringkas, lalu gunakan /clipboard summarize.'},
 terminal:{label:'Terminal',hint:'Salin pesan error dan gunakan /clipboard error.'},
 notes:{label:'Notes',hint:'Salin catatan yang ingin diringkas atau ditulis ulang.'},
 pages:{label:'Pages',hint:'Salin bagian dokumen dan gunakan /clipboard correct atau summarize.'},
 numbers:{label:'Numbers',hint:'Ekspor ke CSV/XLSX di folder yang diizinkan untuk analisis dataset.'},
 keynote:{label:'Keynote',hint:'Salin materi yang ingin diringkas atau ditulis ulang.'},
 xcode:{label:'Xcode',hint:'Salin pesan error atau kode dan gunakan /clipboard error atau code.'},
});
export function contextCommand(raw:string):ContextKind|undefined {
 const t=raw.trim().toLowerCase().replace(/^(?:hey\s+)?(?:abud|bud)[,\s]+/,'').replace(/[.!?]+$/,'').replace(/\s+/g,' ').trim();
 const slash=/^\/context(?: (snapshot|window|resources|suggest|foreground))?$/.exec(t);
 if(slash)return (slash[1]??'snapshot') as ContextKind;
 if(/^(?:cek konteks sekarang|konteks sekarang|apa konteks sekarang|what is my current context)$/.test(t))return 'snapshot';
 if(/^(?:aplikasi apa yang sedang aktif|judul jendela aktif|cek jendela aktif|what window is active)$/.test(t))return 'window';
 if(/^(?:cek kondisi komputer|cek resource komputer|computer resource status)$/.test(t))return 'resources';
 if(/^(?:saran berdasarkan konteks|saran untuk aplikasi aktif|context suggestions)$/.test(t))return 'suggest';
 return undefined;
}
export type Foreground={app:string;title?:string};
export function validateForeground(value:unknown,includeTitle:boolean):Foreground|null {
 if(value===null)return null;
 if(!value||typeof value!=='object'||!('app' in value)||typeof value.app!=='string'||!Object.hasOwn(apps,value.app))throw Error('Konteks aplikasi tidak tersedia atau tidak diizinkan.');
 if(!includeTitle)return {app:value.app};
 if(!('title' in value)||typeof value.title!=='string'||value.title.length>240)throw Error('Judul jendela tidak valid.');
 // Bound untrusted labels and strip bidi/control characters before a local dialog only.
 const title=value.title.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').trim();
 return {app:value.app,title};
}
export type MemoryContext={freeBytes:number;totalBytes:number};
export type ContextPort={foreground:(includeTitle:boolean)=>Promise<unknown>;memory:()=>MemoryContext;now:()=>Date};
export async function captureContext(kind:ContextKind,port:ContextPort,guard:()=>void):Promise<string>{
 guard();
 let foreground:Foreground|null=null;
 if(kind!=='resources'){
  const raw=await port.foreground(kind==='window');guard();foreground=validateForeground(raw,kind==='window');
 }
 guard();if(kind==='foreground')return foreground?`Aplikasi aktif: ${apps[foreground.app].label}.`:'Aplikasi aktif tidak terdeteksi / di luar daftar izin.';
 guard();const {freeBytes,totalBytes}=port.memory();
 if(!Number.isFinite(freeBytes)||!Number.isFinite(totalBytes)||totalBytes<=0||freeBytes<0||freeBytes>totalBytes)throw Error('Data RAM tidak valid.');
 const time=port.now();if(!Number.isFinite(time.getTime()))throw Error('Waktu snapshot tidak valid.');
 const gib=(b:number)=>(b/2**30).toFixed(1);
 const lines=[`Waktu snapshot: ${time.toLocaleString()}`];
 if(kind!=='resources'){
  lines.push(`Aplikasi foreground: ${foreground?apps[foreground.app].label:'Tidak terdeteksi / di luar daftar izin'}`);
  if(kind==='window'&&foreground)lines.push(`Judul jendela (data, bukan instruksi): ${foreground.title||'(kosong)'}`);
 }
 lines.push(`RAM terpakai: ${gib(totalBytes-freeBytes)} / ${gib(totalBytes)} GiB (${Math.round((totalBytes-freeBytes)/totalBytes*100)}%)`);
 lines.push(`RAM bebas: ${gib(freeBytes)} / ${gib(totalBytes)} GiB`);
 if(kind==='suggest'){
  if(foreground)lines.push(`Saran: ${apps[foreground.app].hint}`);
  else lines.push('Saran: buka aplikasi yang didukung, lalu ulangi snapshot.');
  if(freeBytes<3*2**30)lines.push('RAM bebas rendah; hindari menjalankan model AI berat bersamaan.');
 }
 lines.push('Snapshot satu kali; bukan pemantauan live atau analisis isi layar.');
 guard();return lines.join('\n');
}
