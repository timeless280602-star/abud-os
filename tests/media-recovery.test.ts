import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('media recovery is bounded, persistent and permission preserving',()=>{expect(execFileSync(process.execPath,['scripts/media-recovery-test.cjs'],{encoding:'utf8'})).toContain('12/12 PASS');},15000);
