import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('explicit encrypted local preference memory, bounded recall, replacement and deletion',()=>{
 const output=execFileSync(process.execPath,['scripts/personal-memory-test.cjs'],{encoding:'utf8',timeout:20000});
 expect(output).toContain('10/10 PASS');
},25000);
