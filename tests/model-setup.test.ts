import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('model setup uses bounded recommendation, explicit local routing and verified pull',()=>{expect(execFileSync(process.execPath,['scripts/model-setup-test.cjs'],{encoding:'utf8'})).toContain('13/13 PASS');},15000);
