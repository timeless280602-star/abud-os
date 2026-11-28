import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('persistent queue, recovery, cancellation, recurrence and validation',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/task-queue-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('12/12 PASS');
},25000);
