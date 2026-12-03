const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {GroqHybrid,cloudEligible}=require('../electron/groq-hybrid.ts');
const {GroqCooldown}=require('../electron/smart-router.ts');
const {sse}=require('../electron/providers.ts');
const {TaskQueue}=require('../electron/task-queue.ts');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'abud-audit-'));let count=0;
const test=async(name,fn)=>{await fn();count++;console.log('PASS '+name);};
const signal=new AbortController().signal;
const stream=(...parts)=>new ReadableStream({start(c){for(const p of parts)c.enqueue(new TextEncoder().encode(p));c.close();}});
async function collect(body){const items=[];for await(const x of sse(body,signal))items.push(x);return items;}
(async()=>{
 const secret='gsk_'+'x'.repeat(32),wire=[{role:'user',content:'halo'}];let calls=0;const oldFetch=global.fetch;global.fetch=async()=>{calls++;throw Error('unexpected network');};
 const h=new GroqHybrid(new GroqCooldown(path.join(root,'cool.json')));
 try{
 await test('recognizable secrets excluded at cloud routing',()=>{for(const t of [secret,'https://a:secret@host.test','client_secret=example-secret','-----BEGIN PRIVATE KEY-----'])assert.equal(cloudEligible(true,false,false,t),false);assert.equal(cloudEligible(true,false,false,'halo'),true);});
 await test('direct cloud attempt blocks secret without transport',async()=>{assert.match((await h.attempt('fake',wire,secret,signal)).reason,/kredensial/);assert.equal(calls,0);});
 await test('assembled system and historical payload guarded',async()=>{for(const role of ['system','assistant','user'])assert.match((await h.attempt('fake',[{role,content:secret},...wire],'halo',signal)).reason,/kredensial/);assert.equal(calls,0);});
 await test('tool argument guard and null content',async()=>{const msg={role:'assistant',content:null,tool_calls:[{id:'a',type:'function',function:{name:'test',arguments:JSON.stringify({secret})}}]};assert.match((await h.attempt('fake',[msg,...wire],'halo',signal)).reason,/kredensial/);assert.equal(calls,0);});
 }finally{global.fetch=oldFetch;}
 await test('normal split SSE payload still parses',async()=>assert.deepEqual(await collect(stream('data: {"x":','1}\r\n','data: [DONE]\n')),[{x:1}]));
 await test('oversized complete SSE line rejected before parsing',async()=>{const body=stream('data: '+JSON.stringify({x:'a'.repeat(1_000_001)})+'\n');await assert.rejects(collect(body),/terlalu besar/);assert.equal(body.locked,false);});
 await test('oversized unfinished SSE line rejected',async()=>{const body=stream('data: '+'a'.repeat(1_000_001));await assert.rejects(collect(body),/terlalu besar/);assert.equal(body.locked,false);});
 await test('multiple bounded lines can exceed aggregate line limit',async()=>{const line='data: '+JSON.stringify({x:'a'.repeat(510000)})+'\n';assert.equal((await collect(stream(line+line+'data: [DONE]\n'))).length,2);});
 await test('cancel unblocks a stalled SSE read even when transport cancel stalls',async()=>{const ctl=new AbortController();let cancelled=0;const body=new ReadableStream({cancel(){cancelled++;return new Promise(()=>{});}});const pending=(async()=>{for await(const _ of sse(body,ctl.signal))assert.fail('unexpected frame');})();setImmediate(()=>ctl.abort());let timer;try{await assert.rejects(Promise.race([pending,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('stream cancellation stalled')),1000))]),{name:'AbortError'});assert.equal(cancelled,1);assert.equal(body.locked,false);}finally{clearTimeout(timer);}});
 await test('already aborted stream never emits buffered content',async()=>{const ctl=new AbortController();ctl.abort();const body=stream('data: {"x":1}\n','data: [DONE]\n');await assert.rejects(async()=>{for await(const _ of sse(body,ctl.signal))assert.fail('unexpected frame');},{name:'AbortError'});assert.equal(body.locked,false);});
 await test('queue preserves earliest due and equal-due insertion order',async()=>{let now=1000;const order=[];const q=new TaskQueue(path.join(root,'queue.json'),async t=>{order.push(t.title);return 'ok';},()=>{},()=>now);for(const [title,due] of [['late',3000],['first',2000],['second',2000]])q.add({title,due,kind:'reminder',repeatMinutes:0});await q.tick();assert.deepEqual(order,[]);now=3000;for(let i=0;i<4;i++)await q.tick();assert.deepEqual(order,['first','second','late']);});
 await test('queue tick samples time once when idle',async()=>{let calls=0;const q=new TaskQueue(path.join(root,'idle.json'),async()=>{throw Error('unexpected');},()=>{},()=>{calls++;return 1000;});await q.tick();assert.equal(calls,1);});
 // Execute actual dispatch cases with a deferred UI/runtime port to exercise the race,
 // rather than checking for a string or assuming a modal blocks all IPC calls.
 const main=fs.readFileSync('electron/main.ts','utf8');
 function mutationHarness(method,afterAwait){
  const start=main.indexOf(`    case "${method}":`),end=main.indexOf('\n    case "',start+5);
  assert.ok(start>=0&&end>start);
  const code=ts.transpileModule(`async function invoke(method:string,input:any){const safetyEpoch=safety.token();switch(method){${main.slice(start,end)}}}`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const state={active:null,locked:false,saved:0,cleared:0,settings:0};
  const env={syncMcpServer:async()=>{},get active(){return state.active},set active(v){state.active=v},safety:{token:()=>0,assert:()=>{if(state.locked)throw Error('locked')}},confirm:async()=>{afterAwait(state);return true},store:{data:{conversations:[{id:'a'}],activity:[1],notes:[{id:'a'}],preferences:{}},save(){state.saved++},settings(){state.settings++},snapshot(){return{}},clearKeys(){state.cleared++}},publicSession:{clear(){state.cleared++}},workspaceObservation:{clear(){}},lastReport:new Map(),lastTable:new Map(),contextHub:{clear(){},hide(){},list:()=>[],latest:()=>undefined,record(){}},pendingReadOffer:{clear(){}},remote:false,stopWake(){},hub:{close:async()=>{afterAwait(state)}},hotkeyError:'',settingsEffects(){},defaults:{},freePreferences:x=>x};
  const invoke=new Function('env',`with(env){${code};return invoke;}`)(env);
  const input=method==='saveSettings'?{preferences:{skillFolders:[]}}:'a';
  return {state,env,run:()=>invoke(method,input)};
 }
 await test('chat and history deletion recheck active work after confirmation',async()=>{for(const method of ['deleteChat','clearHistory']){const h=mutationHarness(method,s=>s.active={});await assert.rejects(h.run(),/Proses baru/);assert.equal(h.state.saved,0);assert.equal(h.state.cleared,0);assert.equal(h.env.store.data.conversations.length,1);}});
 await test('note deletion rechecks emergency epoch and active work after confirmation',async()=>{for(const mutate of [s=>s.locked=true,s=>s.active={}]){const h=mutationHarness('deleteNote',mutate);await assert.rejects(h.run());assert.equal(h.state.saved,0);assert.equal(h.env.store.data.notes.length,1);}});
 await test('settings commit rechecks new active work after asynchronous hub shutdown',async()=>{const h=mutationHarness('saveSettings',s=>s.active={});await assert.rejects(h.run(),/Proses baru/);assert.equal(h.state.settings,0);const ok=mutationHarness('saveSettings',()=>{});await ok.run();assert.equal(ok.state.settings,1);});
 await test('reset refuses commit when cancellation has not yet stopped active work',async()=>{const h=mutationHarness('resetSettings',s=>s.active={abort(){}});await assert.rejects(h.run(),/Proses belum/);assert.equal(h.state.cleared,0);});
 await test('confirmed idle deletion still saves normally',async()=>{for(const method of ['deleteChat','clearHistory','deleteNote']){const h=mutationHarness(method,()=>{});await h.run();assert.equal(h.state.saved,1);}});
 console.log(`${count}/17 PASS`);assert.equal(count,17);
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
