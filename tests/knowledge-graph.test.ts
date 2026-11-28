import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('private bounded local note relationship discovery',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/knowledge-graph-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('11/11 PASS');
},25000);
