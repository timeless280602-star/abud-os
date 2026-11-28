import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('one-time profile consent, old key reuse and official local runtime setup',()=>{
 expect(execFileSync(process.execPath,['scripts/quick-start-test.cjs'],{encoding:'utf8',timeout:20000})).toContain('11/11 PASS');
},25000);
