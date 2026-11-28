const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {selectInstalled,modelNameMatches,modelSelectionError}=require('../electron/local-intelligence.ts');
const G=2**30;const models=[{name:'qwen3:latest',size:4*G,parameters:8},{name:'qwen3:4b',size:2.5*G,parameters:4}];
assert.ok(modelNameMatches('qwen3:latest','Qwen3'));assert.equal(selectInstalled(models,'qwen3','halo',12*G).name,'qwen3:latest');assert.equal(selectInstalled(models,'qwen3:missing','halo',12*G),undefined);
assert.match(modelSelectionError([],'',12*G),/Belum ada model/);assert.match(modelSelectionError(models,'missing',12*G),/tidak ditemukan/);assert.match(modelSelectionError(models,'qwen3:4b',3*G),/RAM bebas/);
console.log('6/6 PASS');
