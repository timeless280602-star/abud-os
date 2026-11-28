import { sensitiveClipboard } from './clipboard-intelligence';

// Derived, read-only lexical graph. No file index, model, or network transport.
export type KnowledgeNote={id:string;title:string;body:string;at:string};
export type KnowledgeCommand={kind:'help'|'invalid'}|{kind:'search';query:string};
export const knowledgeHelp='/knowledge search topik\nBud, cari catatan terkait topik\nPencarian lokal pada maksimal 200 catatan terbaru. Hubungan adalah kesamaan kata, bukan fakta atau kesimpulan AI.';
const stop=new Set('yang dan atau untuk dengan dari pada dalam ini itu gw gue lu lo saya aku kamu the and for of to is are a an di ke sebagai akan sudah tidak ada juga bisa catatan terkait note notes'.split(' '));
const unsafe=(s:string)=>/[\p{Cc}\p{Cf}]/u.test(s.replace(/[\r\n\t]/g,''))||sensitiveClipboard(s);
function words(s:string){return new Set((s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]{2,32}/gu)??[]).filter(w=>!stop.has(w)&&!/^[0-9]+$/.test(w)).slice(0,240));}
export function knowledgeCommand(raw:string):KnowledgeCommand|undefined{
 const t=raw.trim().replace(/^(?:abud|bud)[,\s]+/i,'');
 const m=/^\/knowledge(?:\s|$)/i.exec(t);
 if(m){const rest=t.slice(10).trim();if(!rest||/^help$/i.test(rest))return {kind:'help'};const q=/^search\s+(.+)$/i.exec(rest);return q?{kind:'search',query:q[1].trim()}:{kind:'invalid'};}
 const q=/^cari catatan terkait\s+(.+)$/i.exec(t);return q?{kind:'search',query:q[1].trim()}:undefined;
}
export function validateKnowledgeQuery(query:string){if(!query.trim()||query.length>120||unsafe(query)||!words(query).size)throw Error('Topik pencarian kosong, terlalu panjang, atau diduga sensitif.');return query.trim();}
export type KnowledgeResult={scanned:number;indexed:number;skipped:number;limited:boolean;matches:{title:string;matched:string[];related:{title:string;shared:string[]}[]}[]};
export function searchKnowledge(notes:readonly KnowledgeNote[],query:string):KnowledgeResult{
 const q=words(validateKnowledgeQuery(query));const nodes:{title:string;terms:Set<string>;titleTerms:Set<string>;id:string}[]=[];const seen=new Set<string>();
 const slice=notes.slice(0,200);
 for(const n of slice){
  if(!n||typeof n.id!=='string'||!n.id||seen.has(n.id)||typeof n.title!=='string'||typeof n.body!=='string'||!n.title.trim()||n.title.length>160||n.body.length>4000||unsafe(n.title)||unsafe(n.body))continue;
  seen.add(n.id);const titleTerms=words(n.title);const terms=new Set([...titleTerms,...words(n.body)]);if(!terms.size)continue;
  nodes.push({id:n.id,title:n.title.replace(/\s+/g,' ').trim(),titleTerms,terms});
 }
 const common=(a:Set<string>,b:Set<string>)=>[...a].filter(w=>b.has(w));
 const ranked=nodes.map((n,i)=>({n,i,matched:common(q,n.terms),score:common(q,n.terms).length+2*common(q,n.titleTerms).length})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,5);
 const matches=ranked.map(({n,matched})=>({title:n.title,matched:matched.slice(0,8),related:nodes.map((other,i)=>({other,i,shared:common(n.terms,other.terms)})).filter(x=>x.other.id!==n.id&&x.shared.length>=2).sort((a,b)=>b.shared.length-a.shared.length||a.i-b.i).slice(0,2).map(x=>({title:x.other.title,shared:x.shared.slice(0,6)}))}));
 return {scanned:slice.length,indexed:nodes.length,skipped:slice.length-nodes.length,limited:notes.length>200,matches};
}
export function knowledgeReport(r:KnowledgeResult){const header=`Catatan diperiksa: ${r.scanned}; layak diindeks: ${r.indexed}; dilewati: ${r.skipped}.${r.limited?' Hanya 200 catatan terbaru.':''}\nHubungan berdasarkan kesamaan kata, bukan bukti hubungan faktual.`;return header+'\n\n'+(r.matches.length?r.matches.map((m,i)=>`${i+1}. ${m.title}\nKata cocok: ${m.matched.join(', ')}\n${m.related.length?m.related.map(x=>`  Terkait: ${x.title} (${x.shared.join(', ')})`).join('\n'):'  Tidak ada hubungan dengan minimal dua kata bersama.'}`).join('\n\n'):'Tidak ada catatan yang cocok dalam cakupan pencarian.');}
