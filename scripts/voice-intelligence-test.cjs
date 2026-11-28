const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {appendDictation}=require('../src/dictation.ts'),{localTranscription}=require('../electron/local-voice.ts');
(async()=>{let n=0;const pass=s=>{console.log('PASS '+s);n++};
assert.equal(appendDictation('', '  Halo  '),'Halo');pass('empty draft');
assert.equal(appendDictation('Catatan  ',' baru'),'Catatan baru');pass('append existing draft');
assert.equal(appendDictation('x'.repeat(12000),'more'),'x'.repeat(12000));assert.equal(appendDictation('abc',' '),'abc');pass('overflow and blank preserve draft');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'abud-dictation-test-'));try{
const helper=path.join(root,'local_stt.py');fs.writeFileSync(helper,`const fs=require('node:fs');const args=process.argv;const i=args.indexOf('--vocabulary-file');if(i<0||!args.includes('--cached-only')||args.includes('ABUD khusus')||fs.readFileSync(args[i+1],'utf8')!=='ABUD khusus')process.exit(4);console.log(JSON.stringify({text:require('node:path').dirname(args[i+1])}));`);
const result=await localTranscription(process.execPath,helper,Buffer.from('fixture'),'audio/wav','id',new AbortController().signal,true,' ABUD khusus ');assert.ok(path.basename(result).startsWith('abud-stt-'));assert.ok(!fs.existsSync(result));pass('bounded vocabulary passed via private temp file and cleaned');
fs.writeFileSync(helper,`if(process.argv.includes('--vocabulary-file'))process.exit(4);console.log(JSON.stringify({text:'ok'}));`);assert.equal(await localTranscription(process.execPath,helper,Buffer.from('fixture'),'audio/wav','id',new AbortController().signal,true),'ok');pass('legacy local transcription remains compatible');
}finally{fs.rmSync(root,{recursive:true,force:true})}
const main=fs.readFileSync('electron/main.ts','utf8'),app=fs.readFileSync('src/App.tsx','utf8'),py=fs.readFileSync('python/local_stt.py','utf8'),contracts=fs.readFileSync('shared/contracts.ts','utf8'),preload=fs.readFileSync('electron/preload.ts','utf8');
const branch=main.slice(main.indexOf('case "dictate":'),main.indexOf('case "transcribe":'));assert.match(branch,/localTranscription\([^\n]+s,true,p.sttVocabulary\)/);assert.doesNotMatch(branch,/groqFreeSpeech|store\.log|chat\(|tts\(/);pass('dictation is local-only and never sends chat');
assert.match(main,/remote&&method==="dictate"/);assert.match(main,/"transcribe", "dictate", "tts"/);assert.match(branch,/safety.assert\(safetyEpoch\)/);assert.match(branch,/s.throwIfAborted/);assert.match(branch,/if\(phone\?\.enabled\)/);pass('desktop-only and cancellation guard');
assert.match(contracts,/dictate: voiceInputSchema/);assert.match(preload,/"dictate"/);assert.match(contracts,/b.length >= 100 && b.length <= 12 \* 1024 \* 1024/);pass('shared strict bounded audio schema');
const ui=app.slice(app.indexOf('if(draftOnly){'),app.indexOf('setText(transcript);'));assert.match(ui,/appendDictation/);assert.match(ui,/return;/);assert.doesNotMatch(ui,/send\(/);assert.match(app,/draftOnly\?"dictate":"transcribe"/);pass('draft-only branch cannot auto-send');
assert.match(py,/options\['initial_prompt'\] = vocabulary/);assert.match(py,/hint.read\(501\)/);assert.match(py,/local_files_only='--cached-only'/);pass('local whisper vocabulary and cached model contract');
console.log(`${n}/${n} PASS`);
})().catch(e=>{console.error(e);process.exitCode=1});
