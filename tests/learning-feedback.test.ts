import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('explicit local feedback learning, confirmation, bounded undo and privacy',()=>{
 const output=execFileSync(process.execPath,['scripts/learning-feedback-test.cjs'],{encoding:'utf8',timeout:20000});
 expect(output).toContain('10/10 PASS');
},25000);
