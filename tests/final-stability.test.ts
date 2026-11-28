import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('reminder persistence is commit-first and fails closed on malformed data',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/final-stability-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('9/9 PASS');
},25000);
