import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('local window identity, explicit commands, confirmation boundary and Windows helper packaging',()=>{expect(execFileSync(process.execPath,['scripts/window-control-test.cjs'],{encoding:'utf8',timeout:20000})).toContain('15/15 PASS');},25000);
