// Match only the permitted, currently visible Windows inventory returned by the helper.
// Exact app aliases outrank titles; equal best matches require a more specific request.
type VisibleWindow = {id:string; app:string; title:string};
const normalize=(s:string)=>s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
const aliases:Record<string,string[]>={
 notepad:['notepad'],textedit:['textedit','notepad'],safari:['safari'],finder:['finder'],calculator:['calculator','calculatorapp','calc','kalkulator'],chrome:['chrome','googlechrome'],msedge:['msedge','edge','microsoftedge'],explorer:['explorer','fileexplorer','windowsexplorer'],winword:['winword','word','microsoftword'],excel:['excel','microsoftexcel'],powerpnt:['powerpnt','powerpoint','microsoftpowerpoint','ppt'],code:['code','vscode','visualstudiocode']
};
export function rankWindows(items:readonly VisibleWindow[],query:string){
 const q=normalize(query.trim());if(!q||q.length>160)return [];
 const scored=items.map(w=>{
  const app=normalize(w.app),title=normalize(w.title);
  const names=Object.values(aliases).find(a=>a.includes(app))??[app];
  const score=names.includes(q)?400:title===q?350:q.length>=3&&names.some(n=>n.startsWith(q))?250:q.length>=3&&title.startsWith(q)?200:q.length>=3&&title.includes(q)?100:0;
  return {window:w,score};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
 return scored.filter(x=>x.score===scored[0]?.score).map(x=>x.window);
}
export function windowCommand(text:string):{kind:'list'}|{kind:'focus'|'find';query:string}|undefined{
 const t=text.trim();
 if(/^(?:\/window\s+list|(?:tampilkan\s+)?daftar\s+jendela(?:\s+aktif)?)\s*[.!?]?$/i.test(t))return {kind:'list'};
 const m=/^(?:\/window\s+(focus|find)|(fokuskan|cari)\s+jendela)\s+([^\r\n]{1,160})$/i.exec(t);
 if(!m)return undefined;
 const query=m[3].trim().replace(/[.!?]+$/,'').trim();if(!query)return undefined;
 return {kind:/^(focus|fokuskan)$/i.test(m[1]??m[2])?'focus':'find',query};
}
export function describeWindows(items:readonly VisibleWindow[]){
 return items.length?items.map(w=>`${w.app} — ${w.title.replace(/[\r\n\u0000-\u001f\u007f]/g,' ').slice(0,160)}`).join('\n'):'Tidak ada jendela aplikasi yang cocok dalam daftar izin ABUD.';
}
