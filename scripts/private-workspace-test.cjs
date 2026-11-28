const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {WorkspaceObservation,workspaceIntent}=require('../shared/workspace-context.ts');
const {answerWorkspace}=require('../electron/private-workspace.ts');
const {decodeLocalResult:decodePanel,decodeContextAnswer}=require('../shared/local-result.ts');
// Answers about the panel use the context envelope (panel stays visible); reads return the panel itself.
const decodeLocalResult=v=>decodePanel(v)??decodeContextAnswer(v)?.text;
(async()=>{
 let n=0;const check=async(label,fn)=>{await fn();console.log('PASS',label);n++};let now=10;const cache=new WorkspaceObservation(()=>now);const data='Email fixture: peak viewers 29; average 14.';
 const signal=new AbortController().signal;const base={chatId:'a',text:'Baca tulisan yang ada di workspace',intent:'read',visible:true,cache,signal,guard:()=>signal.throwIfAborted(),engine:async()=>assert.fail('No model needed')};
 await check('reported voice command and unseen variants',()=>{for(const q of ['Baca tulisan yang ada di workspace','Bud, bacakan isi workspace','Tolong lihat hasil perintah','Apa isi panel hasil?'])assert.equal(workspaceIntent(q,true),'read');assert.equal(workspaceIntent('Yang paling penting apa?',true),'question');assert.equal(workspaceIntent('Jelaskan workspace',true),'question')});
 await check('no interception of unrelated or mutation requests',()=>{for(const q of ['Buka Google Drive','Jangan baca workspace','Buat laporan dari workspace','Cek email gue','Cari berita terbaru'])assert.equal(workspaceIntent(q,true),undefined);assert.equal(workspaceIntent('Yang paling penting apa?',false),undefined)});
 await check('read exact visible data with no inference',async()=>{cache.remember('a',data);assert.equal(decodeLocalResult(await answerWorkspace(base)),data)});
 await check('different chat and hidden panel do not disclose',async()=>{for(const x of [{chatId:'b'},{visible:false}])assert.match(decodeLocalResult(await answerWorkspace({...base,...x})),/Tidak ada hasil/)});
 await check('follow-up receives actual observation through adapted agent tool',async()=>{let calls=0;const engine=async()=>({kind:'local',generate:async(messages,tools)=>{calls++;assert.equal(tools.length,1);assert.equal(tools[0].name,'workspace_observation');if(calls===1)return {content:'',tool_calls:[{id:'a1',name:'workspace_observation',arguments:'{}'}]};assert.match(messages.at(-1).content,/peak viewers 29/);return {content:'Peak viewers 29.'}}});assert.equal(decodeLocalResult(await answerWorkspace({...base,intent:'question',text:'Berapa peak viewers dari hasil tadi?',engine})),'Peak viewers 29.');assert.equal(calls,2)});
 await check('no tool observation means no ungrounded answer',async()=>{const engine=async()=>({kind:'local',generate:async()=>({content:'fabricated answer'})});assert.match(decodeLocalResult(await answerWorkspace({...base,intent:'question',engine})),/Tidak ada data workspace dikirim ke cloud/)});
 await check('unknown tool and malformed argument never receive data',async()=>{let count=0;const engine=async()=>({kind:'local',generate:async messages=>{if(++count===1)return {content:'',tool_calls:[{id:'bad',name:'send_email',arguments:'{}'}]};assert.doesNotMatch(messages.at(-1).content,/peak viewers 29/);return {content:'invented'}}});assert.match(decodeLocalResult(await answerWorkspace({...base,intent:'question',engine})),/model Ollama lokal/)});
 await check('original evidence retained across follow-up, then expiry',()=>{cache.remember('a','Summary',true);assert.equal(cache.get('a').source,data);assert.equal(cache.get('a').visible,'Summary');now+=600001;assert.equal(cache.get('a'),undefined)});
 await check('abort prevents both read and inference',async()=>{const ctrl=new AbortController();ctrl.abort();await assert.rejects(answerWorkspace({...base,signal:ctrl.signal,guard:()=>ctrl.signal.throwIfAborted()}))});
 await check('actual chat IPC preserves evidence and handles voice without cloud model',async()=>{
  const main=fs.readFileSync('electron/main.ts','utf8'),start=main.indexOf('    case "chat": {'),end=main.indexOf('\n    case "dictate":',start);assert.ok(start>=0&&end>start);
  const code=ts.transpileModule(`async function dispatch(input:any,remote=false){const safetyEpoch=0;switch("chat"){${main.slice(start,end)}}}`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const localCache=new WorkspaceObservation();let calls=0;
  const env={contextHub:new (require('../shared/intel/context-hub.ts').ContextHub)(),workspaceIntent,workspaceObservation:localCache,lastReport:new Map(),answerWorkspace,decodeLocalResult,active:null,phone:{enabled:false},safety:{assert(){}},store:{data:{preferences:{enableTools:true}}},stopWake(){},exclusive:fn=>fn(signal),chat:async()=>{calls++;return require('../shared/local-result.ts').localResult(data)},googleRoute:()=>({input:{operation:'gmailList'}}),publicSession:{routingContext:()=>false}};
  const dispatch=new Function('env',`with(env){${code};return dispatch;}`)(env);
  const first={chatId:'a',text:'cek email',inputMode:'voice',workspaceVisible:false};assert.equal(decodeLocalResult(await dispatch(first)),data);assert.equal(calls,1);
  const read={...first,text:'Baca tulisan yang ada di workspace',workspaceVisible:true};assert.equal(decodeLocalResult(await dispatch(read)),data);assert.equal(calls,1);
  assert.match(decodeLocalResult(await dispatch({...read,chatId:'b'})),/Tidak ada hasil/);assert.equal(calls,1);
  await assert.rejects(dispatch(read,true),/privat/);env.store.data.preferences.enableTools=false;await assert.rejects(dispatch(read),/Tools aktif/);
 });
 await check('renderer uses current ref and local-only speech for explicit private result',()=>{const ui=fs.readFileSync('src/App.tsx','utf8');assert.match(ui,/const workspaceVisible=visibleReport.current===id/);assert.match(ui,/privateIntent\?local\.slice\(0,1500\):localSpeech\(local\)/);assert.match(ui,/decodeContextAnswer\(answer\)/);assert.match(ui,/privateLocal\?"ttsLocal":"tts"/);assert.match(ui,/visibleReport.current="";setLocalReport\(""\)/)});
 await check('desktop build config retains Windows and adds both mac targets',()=>{const p=JSON.parse(fs.readFileSync('package.json','utf8'));assert.match(p.scripts['dist:win'],/--x64/);assert.match(p.scripts['dist:mac'],/--x64 --arm64/);assert.ok(p.build.files.includes('third-party/openjarvis/**/*'));assert.match(fs.readFileSync('.github/workflows/macos.yml','utf8'),/arch: \[x64, arm64\]/)});
 console.log(`${n}/${n} PASS`);
})().catch(e=>{console.error(e);process.exitCode=1});
