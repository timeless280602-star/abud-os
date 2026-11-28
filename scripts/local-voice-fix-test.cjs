const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {localTranscription}=require('../electron/local-voice.ts');
(async()=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),'abud-voice-fixture-'));let n=0;const pass=s=>{console.log('PASS',s);n++;};try{
const archive=path.join(root,'app.asar');fs.mkdirSync(archive);const script=path.join(archive,'local_stt.py');
// Node stands in for an external interpreter; it must receive a real copied script.
const set=s=>fs.writeFileSync(script,s);const signal=new AbortController().signal;
const call=(python=process.execPath, mime='audio/wav',s=signal)=>localTranscription(python,script,Buffer.from('fixture'),mime,'id',s,true);
set(`const fs=require('node:fs'),p=require('node:path');if(__filename.includes('app.asar')||!process.argv.includes('--cached-only')||process.argv[3]!=='id'||fs.readFileSync(process.argv[2],'utf8')!=='fixture')process.exit(2);console.log(JSON.stringify({text:__dirname}));`);
const copied=await call();assert.ok(path.basename(copied).startsWith('abud-stt-'));assert.ok(!fs.existsSync(copied));pass('external script and audio materialized then removed');
for(const [code,pattern] of [['dependency',/dependency native/],['model',/cache/],['audio',/didekode/]]){set(`console.log(JSON.stringify({error:${JSON.stringify(code)}}))`);await assert.rejects(call(),pattern);pass(code+' diagnostics');}
set('console.log("not json")');await assert.rejects(call(),/tidak valid/);pass('invalid response');
set('console.log(JSON.stringify({text:"  "}))');await assert.rejects(call(),/Tidak ada ucapan/);pass('silence');
await assert.rejects(call(path.join(root,'missing.exe')),/Python lokal tidak ditemukan/);pass('missing Python');
await assert.rejects(call(process.execPath,'audio/other'),/Format audio/);pass('invalid mime');
const ctrl=new AbortController();ctrl.abort();await assert.rejects(call(process.execPath,'audio/wav',ctrl.signal));pass('abort');
console.log(`${n}/${n} PASS`);
}finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1});
