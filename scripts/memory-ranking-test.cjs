const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {relevantHistory}=require('../electron/intelligence.ts');const {semanticRecall,recallPayload}=require('../electron/semantic-memory.ts');
const m=(content,at='2026-11-28T00:00:00Z')=>({id:content,at,role:'user',content});const c=(messages)=>[{id:'p',title:'Proyek',updated:'2026-11-28',messages}];const sig=new AbortController().signal;let n=0;async function test(name,fn){await fn();console.log('PASS',name);n++;}
(async()=>{
 await test('BM25 rare terms matter more than frequent terms',()=>{const a=c([m('database sqlite'),...Array.from({length:10},(_,i)=>m('database umum '+i))]);assert.equal(relevantHistory(a,'database sqlite')[0].text,'database sqlite');});
 await test('late keyword appears in excerpt',()=>{const a=c([m('umum '.repeat(400)+'kode unik ZXCVBN')]);assert.match(relevantHistory(a,'ZXCVBN')[0].text,/ZXCVBN/);});
 await test('Unicode and case-insensitive words',()=>assert.equal(relevantHistory(c([m('معلومات Projekt')]),'معلومات PROJEKT').length,1));
 await test('empty and unrelated history do not invent matches',()=>{assert.deepEqual(relevantHistory(c([m('mobil')]),'sqlite'),[]);assert.deepEqual(relevantHistory([],'sqlite'),[]);});
 await test('deletion reflected without stale index',()=>{const a=c([m('sqlite')]);assert.equal(relevantHistory(a,'sqlite').length,1);a[0].messages=[];assert.deepEqual(relevantHistory(a,'sqlite'),[]);});
 await test('hybrid ranking keeps lexical matches even if embedding disagrees',async()=>{const a=c([m('sqlite'),m('basis data')]);const r=await semanticRecall(a,'sqlite','bge-m3',sig,async()=>new Response(JSON.stringify({embeddings:[[1,0],[0,1],[1,0]]})));assert.equal(r.mode,'hybrid');assert.equal(r.items.length,2);assert.ok(r.items.some(x=>x.text==='sqlite'));});
 await test('mismatched dimensions fall back',async()=>{const r=await semanticRecall(c([m('sqlite')]),'sqlite','bge-m3',sig,async()=>new Response('{"embeddings":[[1,0],[1]]}'));assert.equal(r.mode,'keyword');});
 await test('bounded payload always parses',()=>{const a=Array.from({length:6},(_,i)=>({title:'x',at:'today',role:'user',text:'"'.repeat(700),score:i}));const p=recallPayload(a);assert.ok(p.length<=2600);assert.ok(JSON.parse(p).length>0);});
 await test('max six and no mutation',()=>{const a=c(Array.from({length:20},(_,i)=>m('sqlite '+i)));const before=JSON.stringify(a);assert.equal(relevantHistory(a,'sqlite').length,6);assert.equal(JSON.stringify(a),before);});
 console.log(`${n}/9 PASS`);
})().catch(e=>{console.error(e);process.exitCode=1;});
