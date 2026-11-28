import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('bundled skill recipes, permission-aware tool exposure and dispatch',()=>{const out=execFileSync(process.execPath,['scripts/skill-catalog-test.cjs'],{encoding:'utf8',timeout:20000});expect(out).toContain('11/11 PASS');},25000);
