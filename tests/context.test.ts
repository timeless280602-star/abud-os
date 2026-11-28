import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('adaptive context preserves current instructions and bounds historical excerpts',()=>{expect(execFileSync(process.execPath,['scripts/context-test.cjs'],{encoding:'utf8'})).toContain('9/9 PASS');},15000);
