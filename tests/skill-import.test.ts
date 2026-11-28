import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('import local text-only skill, validate persistence and enforce invocation boundary',()=>{const out=execFileSync(process.execPath,['scripts/skill-import-test.cjs'],{encoding:'utf8',timeout:20000});expect(out).toContain('10/10 PASS');},25000);
