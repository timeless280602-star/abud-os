import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('public research, exact quote checks, persisted stages, failure and cancellation',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/research-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('10/10 PASS');
},25000);
