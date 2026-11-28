// Standalone tests; only TypeScript compiler is needed, not Electron.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
const {contextWithRecall,relevantHistory,describeNumbers}=require('../electron/intelligence.ts');
const {retryDelay,ProviderError,request}=require('../electron/providers.ts');
const {LocalScheduler}=require('../electron/scheduler.ts');
const {encodeWav}=require('../src/voice.ts');
let passed=0; const test=(name,fn)=>{fn();console.log('PASS',name);passed++;};
(async()=>{
 test('statistics actual',()=>assert.deepEqual(describeNumbers([1,2,3]),{count:3,sum:6,mean:2,min:1,max:3}));
 test('statistics rejects invalid',()=>assert.throws(()=>describeNumbers([Infinity])));
 const m=(content)=>({content,id:content,role:'user',at:'2026-11-28T00:00:00Z'});
 test('context bounded incl newest',()=>{const r=contextWithRecall([m('a'.repeat(6000)),m('latest')],'latest',50);assert.equal(r.at(-1).content,'latest');assert.ok(r.reduce((a,b)=>a+b.content.length,0)<=50);});
 test('recall matches and limits',()=>assert.equal(relevantHistory([{title:'ABUD',messages:[m('database SQLite'),m('random')]}],'SQLite')[0].text,'database SQLite'));
 test('retry seconds and date',()=>{assert.equal(retryDelay('3'),3000);assert.equal(retryDelay('Thu, 01 Jan 1970 00:00:04 GMT',1000),3000);assert.equal(retryDelay(null),60000);});
 test('429 error includes retry',()=>assert.match(new ProviderError(429,'Groq',3000).message,/3 detik/));
 await assert.rejects(request('https://example.test',{},new AbortController().signal,'Groq',async()=>new Response('',{status:429,headers:{'Retry-After':'12'}})),e=>e.status===429&&e.retryAfterMs===12000);console.log('PASS mocked 429 transport');passed++;
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'abud-scheduler-test-'));try{let now=1000;const fired=[];const file=path.join(dir,'reminders.json');let s=new LocalScheduler(file,i=>fired.push(i.title),()=>now);s.add('alarm',2000);s.tick();assert.equal(fired.length,0);s=new LocalScheduler(file,i=>fired.push(i.title),()=>now);now=2000;s.tick();s.tick();assert.deepEqual(fired,['alarm']);s=new LocalScheduler(file,i=>fired.push(i.title),()=>now);s.tick();assert.equal(fired.length,1);console.log('PASS persisted scheduler fires once');passed++;test('rejects past alarms',()=>assert.throws(()=>s.add('past',1999)));test('cancel reminder',()=>{const r=s.add('future',3000);s.cancel(r.id);assert.ok(!s.list().some(x=>x.id===r.id));});}finally{fs.rmSync(dir,{recursive:true,force:true});}
 test('meeting WAV encoding',()=>{const wav=encodeWav(new Float32Array(48000).fill(.1),48000);assert.equal(wav.length,32044);assert.equal(Buffer.from(wav.subarray(0,4)).toString(),'RIFF');});
 console.log(`${passed}/${passed} PASS`);
})().catch(e=>{console.error(e);process.exitCode=1;});
