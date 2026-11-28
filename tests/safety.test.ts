import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('emergency latch, recovery, local memory budget and OAuth cancellation',()=>{const output=execFileSync(process.execPath,['scripts/safety-test.cjs'],{encoding:'utf8',timeout:20000});expect(output).toContain('13/13 PASS');},25000);
