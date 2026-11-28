import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('scoped public social search and approved browser route',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/social-intelligence-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('11/11 PASS');
},25000);
