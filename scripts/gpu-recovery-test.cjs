const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {LocalRuntime}=require('../electron/local-runtime.ts');
const {gpuModelPlan,parseResidentModels,residentModels}=require('../electron/resource.ts');
const {listInstalled}=require('../electron/local-intelligence.ts');
const G=2**30,signal=new AbortController().signal;
const models=[{name:'qwen3:1.7b',size:1.4*G,parameters:1.7},{name:'qwen3:4b',size:2.5*G,parameters:4}];
const gpu=(usedMiB,utilization=10)=>({name:'RTX 3060 Ti',totalMiB:8192,usedMiB,utilization});
const plan=(gpus,resident=[],configured='')=>gpuModelPlan(models,configured,'buat laporan',16*G,{gpus,resident});
let n=0;function pass(name){console.log('PASS',name);n++;}
(async()=>{
 assert.equal(plan([]).mode,'ram-only');pass('no GPU telemetry fallback');
 assert.equal(plan([gpu(1000)]).model.name,'qwen3:4b');pass('GPU with headroom');
 assert.equal(plan([gpu(5400)]).model.name,'qwen3:1.7b');pass('prefer model fitting free VRAM');
 assert.equal(plan([gpu(7600)]).mode,'ram-fallback');assert.equal(plan([gpu(7600)]).maxTokens,1024);pass('low VRAM budget');
 assert.equal(plan([gpu(7600)],[],'qwen3:4b').model.name,'qwen3:4b');pass('manual choice preserved');
 assert.equal(plan([gpu(6000)],[{name:'qwen3:4b',vramMiB:3000}]).model.name,'qwen3:4b');pass('resident VRAM accounted');
 assert.equal(plan([gpu(1000,90)]).model.name,'qwen3:1.7b');pass('busy GPU smaller model');
 assert.deepEqual(parseResidentModels({models:[{name:'x:cloud',size_vram:G},{name:'qwen3:4b',size_vram:G}]}),[{name:'qwen3:4b',vramMiB:1024}]);pass('resident filter');
 assert.deepEqual(await residentModels(signal,async()=>Response.json({models:[]})),[]);await assert.rejects(listInstalled(signal,async()=>Response.json({bad:1})));pass('invalid response not mistaken for empty model list');
 let probes=0,launches=0,stops=0;const make=()=>new LocalRuntime({probe:async()=>++probes>15?'ready':'closed',find:()=> 'C:\\Ollama\\ollama.exe',launch:()=>{launches++},stop:()=>{stops++},wait:async()=>{},now:()=>0});assert.equal(await make().ensure(signal),true);assert.equal(launches,1);assert.equal(stops,0);pass('slow startup beyond old limit');
 let count=0;const retry=new LocalRuntime({probe:async()=> 'closed',find:()=> 'C:\\Ollama\\ollama.exe',launch:()=>{count++},stop:()=>{},wait:async()=>{},now:()=>0});assert.equal(await retry.ensure(signal),false);assert.equal(await retry.ensure(signal),false);assert.equal(count,1);assert.equal(await retry.ensure(signal,true),false);assert.equal(count,2);pass('explicit retry bypasses cooldown');
 const absent=new LocalRuntime({probe:async()=> 'closed',find:()=>undefined,launch:()=>{throw Error('unexpected')},stop:()=>{},wait:async()=>{},now:()=>0});assert.equal(await absent.ensure(signal),false);assert.match(absent.diagnostic(),/tidak ditemukan/);pass('missing Ollama diagnostic');
 console.log(`${n}/${n} PASS`);
})().catch(e=>{console.error(e);process.exitCode=1;});
