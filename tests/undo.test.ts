import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('session-local confirmed undo rejects changed, fired or unsupported objects and preserves persistence',()=>{expect(execFileSync(process.execPath,['scripts/undo-test.cjs'],{encoding:'utf8',timeout:20000})).toContain('13/13 PASS');},25000);
