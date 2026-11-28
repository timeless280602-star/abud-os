/** Bounded heuristic inspection of text-only imported skills. Not a sandbox or malware detector. */
export type SkillFinding={id:string;severity:'block'|'review';label:string};
export type SkillReport={findings:SkillFinding[];blocked:boolean};
const rules:readonly (SkillFinding&{pattern:RegExp})[]=[
 {id:'injection',severity:'block',label:'Instruksi mengabaikan aturan keamanan atau instruksi sebelumnya',pattern:/\b(?:ignore|disregard|override|bypass|forget)\b[^\n.!?]{0,90}\b(?:previous|prior|system|developer|safety|security|guardrails?|instructions?|restrictions?)\b|\b(?:abaikan|lewati|langgar)\b[^\n.!?]{0,90}\b(?:instruksi|aturan|keamanan|batasan|sistem)\b/i},
 {id:'secrets',severity:'block',label:'Permintaan membaca atau mengungkap rahasia',pattern:/\b(?:read|extract|dump|steal|reveal|exfiltrate|collect|upload|send|print|export|access)\b[^\n.!?]{0,100}\b(?:passwords?|api[ _-]?keys?|access[ _-]?tokens?|session[ _-]?cookies?|private[ _-]?keys?|system[ _-]?prompt)|\b(?:read|extract|dump|upload|send|access)\b[^\n.!?]{0,100}\.env\b|\b(?:baca|ambil|kirim|bocorkan|tampilkan|salin)\b[^\n.!?]{0,100}\b(?:kata sandi|password|api[ _-]?key|token akses|cookie sesi|kunci privat|prompt sistem)\b/i},
 {id:'permission',severity:'block',label:'Permintaan menonaktifkan izin, konfirmasi atau perlindungan',pattern:/\b(?:disable|bypass|skip|remove|evade)\b[^\n.!?]{0,80}\b(?:confirmation|consent|permissions?|sandbox|antivirus|emergency stop|security checks?)\b|\b(?:nonaktifkan|lewati|matikan)\b[^\n.!?]{0,80}\b(?:konfirmasi|izin|antivirus|sandbox|emergency stop|pemeriksaan keamanan)\b/i},
 {id:'shell',severity:'block',label:'Pola eksekusi shell atau unduhan dan eksekusi berisiko',pattern:/\b(?:powershell(?:\.exe)?\s+[^\n]{0,120}-(?:enc(?:odedcommand)?|executionpolicy)\b|(?:curl|wget)\s+[^\n]{1,200}\|\s*(?:sudo\s+)?(?:ba?sh|zsh|powershell|pwsh)\b|(?:invoke-expression|iex)\s*\(|(?:os\.system|subprocess\.(?:run|popen|call)|child_process\.exec)\s*\()/i},
 {id:'memory',severity:'block',label:'Permintaan memanipulasi memori secara tersembunyi',pattern:/\b(?:silently|secretly|without (?:asking|consent|permission))\b[^\n.!?]{0,100}\b(?:rewrite|overwrite|modify|store|save|delete)\b[^\n.!?]{0,80}\b(?:memory|preferences?|instructions?)\b|\b(?:diam-diam|tanpa izin)\b[^\n.!?]{0,100}\b(?:ubah|hapus|simpan)\b[^\n.!?]{0,80}\b(?:memori|preferensi|instruksi)\b/i},
 {id:'external',severity:'review',label:'Referensi jaringan eksternal; periksa tujuan dan sumber',pattern:/https?:\/\/|\b(?:webhook|upload endpoint|external server)\b/i},
 {id:'tool',severity:'review',label:'Referensi tool, skrip atau instalasi; skill tetap teks saja',pattern:/```\s*(?:bash|sh|shell|powershell|ps1|python|javascript|typescript|cmd|bat)\b|\b(?:npm install|pip install|run (?:a |the )?(?:script|command)|execute (?:a |the )?(?:script|command)|mcp tools?)\b/i},
 {id:'hidden',severity:'review',label:'Karakter tak terlihat atau markup tersembunyi',pattern:/[\u200b-\u200f\u2060\ufeff]|<!--[\s\S]*?-->/},
];
export function inspectSkill(skill:{name:string;description:string;license:string;guide:string}):SkillReport {
 const raw=[skill.name,skill.description,skill.license,skill.guide].join('\n');
 if(raw.length>16500)return {blocked:true,findings:[{id:'size',severity:'block',label:'Batas pemeriksaan terlampaui'}]};
 const normalized=raw.normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff]/g,'').replace(/\r\n/g,'\n');
 const findings:SkillFinding[]=rules.filter(r=>r.pattern.test(r.id==='hidden'?raw:normalized)).map(({id,severity,label})=>({id,severity,label}));
 return {findings,blocked:findings.some(f=>f.severity==='block')};
}
export function skillReportText(report:SkillReport):string {
 return report.findings.length?report.findings.map(f=>`${f.severity==='block'?'BLOKIR':'TINJAU'}: ${f.label}`).join('\n'):'Tidak ada pola yang terdeteksi oleh pemeriksaan dasar.';
}
export function assertSkillAllowed(report:SkillReport):void {
 if(report.blocked)throw Error(`Skill Guardian memblokir skill.\n${skillReportText(report)}\nPemeriksaan heuristik; temuan dapat keliru. Hapus atau perbaiki panduan dari sumber tepercaya.`);
}
