import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('BM25 and local hybrid recall, valid bounded context and deletion',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/memory-ranking-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('9/9 PASS');
},25000);
