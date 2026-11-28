import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('external voice helper materialization, diagnostics, cleanup and cancellation',()=>{
 const output=execFileSync(process.execPath,['scripts/local-voice-fix-test.cjs'],{encoding:'utf8',timeout:20000});
 expect(output).toContain('9/9 PASS');
},25000);
