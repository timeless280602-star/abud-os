// Local result envelope used for non-modal reports. Never treated as an action or LLM input.
const PREFIX = "ABUD_LOCAL_RESULT_V1\n";
export function localResult(text:string):string { return PREFIX+text.slice(0,16000); }
export function decodeLocalResult(text:string):string|undefined { return text.startsWith(PREFIX)?text.slice(PREFIX.length):undefined; }

// Bounded locally measured summaries and cached public findings are eligible for Windows TTS.
// Never speak full retrieved web pages or local report text over a cloud provider.
export function localSpeech(report:string):string|undefined {
 // Deterministic calculator output: speak the title and the result lines only (no private data involved).
 if(/^[^\n]{1,80} · dihitung lokal dengan rumus tetap\n/.test(report)){const lines=report.split('\n');const at=lines.indexOf('Hasil:');const res=at<0?[]:lines.slice(at+1).filter(l=>l.startsWith('• ')).map(l=>l.slice(2));if(res.length)return (lines[0].split(' · ')[0]+'. '+res.join('. ')+'.').slice(0,600);}
 if(report.startsWith('Inti ringkasan publik sebelumnya:\n')){
  const body=report.split('\n');const points=body.slice(1,-1);if(points.length>=1&&points.length<=3&&points.every((p,i)=>p.startsWith(`${i+1}. `)&&p.length<=454)&&body.at(-1)?.startsWith('Catatan: '))return 'Intinya, '+points.map(p=>p.slice(3)).join(' ').slice(0,1350)+' '+body.at(-1)!.slice(0,160);
 }
 const app=/^Aplikasi aktif: ([^\r\n]{1,70})\.$/.exec(report);
 if(app)return `Aplikasi aktif sekarang ${app[1]}.`;
 const used=/^RAM terpakai: ([\d.]+) \/ ([\d.]+) GiB \((\d+)%\)$/m.exec(report),free=/^RAM bebas: ([\d.]+) \/ ([\d.]+) GiB$/m.exec(report);
 if(report.startsWith('Waktu snapshot:')&&used&&free&&!report.includes('Aplikasi foreground:'))return `RAM tersisa ${free[1]} gigabita, penggunaan ${used[3]} persen.`;
}

// Answer about the current workspace content. The panel stays visible; the answer is
// shown beside it and never persisted to chat history (it may contain private data).
const CONTEXT_PREFIX = "ABUD_CONTEXT_ANSWER_V1\n";
export function contextAnswer(text:string,spoken?:string):string { return CONTEXT_PREFIX+JSON.stringify({text:text.slice(0,8000),spoken:(spoken??text).slice(0,1200)}); }
export function decodeContextAnswer(value:string):{text:string;spoken:string}|undefined {
 if(!value.startsWith(CONTEXT_PREFIX))return;
 try{const v=JSON.parse(value.slice(CONTEXT_PREFIX.length));return typeof v?.text==="string"&&typeof v?.spoken==="string"?{text:v.text,spoken:v.spoken}:undefined;}catch{return;}
}
