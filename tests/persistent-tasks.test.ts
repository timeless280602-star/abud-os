import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('persistent priority, bounded read-only retry and interrupted task safety',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/persistent-tasks-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('11/11 PASS');
},25000);
