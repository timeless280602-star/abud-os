const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {discoverLocal,pickModel,smartChoices,GroqCooldown}=require('../electron/smart-router.ts');
const {canSwitch}=require('../electron/provider-router.ts');
const p={chatProvider:'groq',localBackend:'jan',janPort:1337,janModel:'',ollamaModel:'',geminiModel:'gemini',localFallback:true,cloudFallback:false};
const keys={groq:true,gemini:true};const ready=[{provider:'jan',port:1337,model:'qwen3:4b'},{provider:'ollama',port:11434,model:'llama3:8b'}];let n=0;
const test=(name,fn)=>{fn();console.log('PASS',name);n++;};
(async()=>{
 test('configured local model',()=>assert.equal(pickModel(['llama3:8b','my-custom'],'my-custom'),'my-custom'));
 test('skip cloud, embedding and very large models',()=>assert.equal(pickModel(['qwen3:cloud','bge-m3','qwen3:235b','qwen3:4b'],''),'qwen3:4b'));
 test('unknown model not guessed',()=>assert.equal(pickModel(['random','nomic-embed-text'],''),''));
 test('Groq legacy local-first',()=>assert.deepEqual(smartChoices(p,keys,ready,false),['jan','ollama','groq']));
 test('Groq cooldown bypass',()=>assert.deepEqual(smartChoices(p,keys,ready,true),['jan','ollama']));
 test('Groq explicit fallback disabled',()=>assert.deepEqual(smartChoices({...p,localFallback:false},keys,ready,false),['groq']));
 test('local only and auto privacy',()=>{assert.deepEqual(smartChoices({...p,chatProvider:'jan',cloudFallback:true},keys,ready,false),['jan','ollama']);assert.deepEqual(smartChoices({...p,chatProvider:'auto'},keys,ready,false),['jan','ollama']);});
 test('cloud opt-in and Gemini explicit',()=>{assert.deepEqual(smartChoices({...p,chatProvider:'auto',cloudFallback:true},keys,ready,false),['jan','ollama','groq']);assert.deepEqual(smartChoices({...p,chatProvider:'gemini'},keys,ready,false),['gemini','jan','ollama']);});
 test('no ready local during cooldown',()=>assert.deepEqual(smartChoices(p,keys,[],true),[]));
 const signal=new AbortController().signal;
 const result=await discoverLocal(p,'secret',signal,async (url,init)=>{assert.match(url,/^http:\/\/127\.0\.0\.1:/);assert.equal(init.redirect,'error');if(url.endsWith('/v1/models')){assert.equal(init.headers.Authorization,'Bearer secret');return Response.json({data:[{id:'qwen3:4b'}]});}assert.equal(init.headers.Authorization,undefined);return Response.json({models:[{name:'llama3:8b'},{name:'qwen3:4b',remote_host:'example.com'}]});});assert.deepEqual(result,ready);console.log('PASS discovery fixed loopback and provider-specific auth');n++;
 const offline=await discoverLocal(p,'',signal,async()=>{throw Error('offline')});assert.deepEqual(offline,[]);console.log('PASS unavailable servers ignored');n++;
 const ctrl=new AbortController();ctrl.abort();await assert.rejects(discoverLocal(p,'',ctrl.signal,async()=>{throw Error('aborted')}));console.log('PASS discovery cancellation');n++;
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'abud-groq-'));try{let now=1000;const file=path.join(dir,'cool.json');const c=new GroqCooldown(file,()=>now);c.record(12000);const d=new GroqCooldown(file,()=>now);test('persistent cooldown after restart',()=>{assert.equal(d.remaining(),12000);assert.ok(d.cooling());});now=13000;test('cooldown expiration',()=>assert.equal(d.cooling(),false));}finally{fs.rmSync(dir,{recursive:true,force:true});}
 test('no switch after response or tool round',()=>{assert.ok(canSwitch({status:429},false,0,false));assert.ok(!canSwitch({status:429},true,0,false));assert.ok(!canSwitch({status:429},false,1,false));});
 console.log(`${n}/${n} PASS`);
})().catch(e=>{console.error(e);process.exitCode=1});
