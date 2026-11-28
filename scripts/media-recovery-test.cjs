const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {MediaRecovery}=require('../electron/media-recovery.ts'),{ProviderError}=require('../electron/providers.ts');
(async()=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'abud-media-'));let now=1000,n=0,calls=0,localCalls=0;const make=()=>new MediaRecovery(s=>path.join(d,s+'.json'),()=>now);let r=make();const s=new AbortController().signal;const cloud=async()=>{calls++;return 'cloud';};const local=async()=>{localCalls++;return 'local';};const limited=async()=>{calls++;throw new ProviderError(429,'test',10000);};const pass=x=>{console.log('PASS',x);n++;};try{
assert.equal(await r.run('groq-stt',s,cloud,local),'cloud');assert.equal(localCalls,0);pass('cloud success no fallback');
assert.equal(await r.run('groq-stt',s,limited,local),'local');pass('429 uses authorized local');
let count=calls;r=make();assert.equal(await r.run('groq-stt',s,cloud,local),'local');assert.equal(calls,count);pass('restart preserves cooldown');
assert.equal(await r.run('fish-tts',s,cloud,local),'cloud');pass('independent endpoint cooldown');
await assert.rejects(r.run('groq-stt',s,cloud,undefined),/cooldown/);pass('no fallback without permission');
now+=11000;assert.equal(await r.run('groq-stt',s,cloud,local),'cloud');pass('expiry restores cloud');
assert.equal(await r.run('fish-tts',s,undefined,local),'local');pass('local without cloud credentials');
await assert.rejects(r.run('fish-tts',s,undefined,undefined),/belum ada/);pass('no provider reports error');
count=localCalls;await assert.rejects(r.run('groq-stt',s,async()=>{throw Error('Tidak ada ucapan yang terdeteksi');},local),/Tidak ada ucapan/);assert.equal(localCalls,count);pass('no retry on silence');
await assert.rejects(r.run('groq-vision',s,limited,undefined),/HTTP 429/);count=calls;await assert.rejects(r.run('groq-vision',s,cloud,undefined),/cooldown/);assert.equal(calls,count);pass('vision cooldown without new cloud requests');
const ctrl=new AbortController();count=localCalls;await assert.rejects(r.run('fish-tts',ctrl.signal,async()=>{ctrl.abort();throw new ProviderError(429,'test');},local));assert.equal(localCalls,count);pass('abort prevents fallback');
await assert.rejects(r.run('fish-tts',s,async()=>{throw new ProviderError(503,'test');},async()=>{throw Error('missing model');}),/Alternatif lokal gagal: missing model/);pass('failure is not reported as success');
console.log(`${n}/${n} PASS`);
}finally{fs.rmSync(d,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1});
