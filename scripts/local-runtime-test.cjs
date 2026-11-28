const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {LocalRuntime,ollamaPaths,probeOllama}=require('../electron/local-runtime.ts');
const signal=new AbortController().signal;
let n=0;const pass=name=>{console.log('PASS',name);n++;};
function fixture(states,opts={}){let launched=0,stopped=0,now=0;const d={probe:async()=>states.shift()??'closed',find:()=>opts.exe===false?undefined:'C:\\Ollama\\ollama.exe',launch:()=>{launched++;if(opts.fail)throw Error('spawn failed');},stop:()=>{stopped++;},wait:async()=>{if(opts.abort)opts.abort.abort();},now:()=>now};return {r:new LocalRuntime(d),counts:()=>[launched,stopped],advance:()=>now+=60001};}
(async()=>{
 assert.deepEqual(ollamaPaths({LOCALAPPDATA:'C:\\Users\\A\\AppData\\Local'},'win32'),['C:\\Users\\A\\AppData\\Local\\Programs\\Ollama\\ollama.exe']);assert.deepEqual(ollamaPaths({LOCALAPPDATA:'relative',ProgramFiles:'\\\\server\\share'},'win32'),[]);assert.deepEqual(ollamaPaths({},'linux'),[]);pass('known absolute Windows install paths only');
 assert.equal(await probeOllama(signal,async(url,init)=>{assert.equal(url,'http://127.0.0.1:11434/api/tags');assert.equal(init.redirect,'error');return Response.json({models:[]});}),'ready');pass('healthy server even without models');
 assert.equal(await probeOllama(signal,async()=>{throw Object.assign(Error('fetch'),{cause:{code:'ECONNREFUSED'}}); }),'closed');assert.equal(await probeOllama(signal,async()=>Response.json({nope:true})),'unknown');pass('only connection refused authorizes startup');
 let x=fixture(['ready']);assert.equal(await x.r.ensure(signal),true);assert.deepEqual(x.counts(),[0,0]);pass('existing server not touched');
 x=fixture(['unknown','unknown']);assert.equal(await x.r.ensure(signal),false);assert.deepEqual(x.counts(),[0,0]);pass('unknown port not touched');
 x=fixture(['closed','closed','ready']);assert.equal(await x.r.ensure(signal),true);assert.deepEqual(x.counts(),[1,0]);x.r.stop();assert.deepEqual(x.counts(),[1,1]);pass('start and wait, then stop owned process');
 x=fixture(['closed'],{exe:false});assert.equal(await x.r.ensure(signal),false);assert.deepEqual(x.counts(),[0,0]);pass('missing install does not launch or download');
 x=fixture(['closed']);assert.equal(await x.r.ensure(signal),false);assert.deepEqual(x.counts(),[1,1]);assert.equal(await x.r.ensure(signal),false);assert.deepEqual(x.counts(),[1,1]);x.advance();assert.equal(await x.r.ensure(signal),false);assert.deepEqual(x.counts(),[2,2]);pass('timeout and restart cooldown');
 const ctrl=new AbortController();x=fixture(['closed'],{abort:ctrl});await assert.rejects(x.r.ensure(ctrl.signal));assert.deepEqual(x.counts(),[1,1]);pass('abort cancels owned startup');
 x=fixture(['closed'],{fail:true});assert.equal(await x.r.ensure(signal),false);assert.deepEqual(x.counts(),[1,1]);pass('spawn failure safely returns to router');
 console.log(`${n}/${n} PASS`);
})().catch(e=>{console.error(e);process.exitCode=1;});
