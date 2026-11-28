import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('explicit local profiles narrow existing tools and budgets without granting permission',()=>{expect(execFileSync(process.execPath,['scripts/agent-profiles-test.cjs'],{encoding:'utf8',timeout:20000})).toContain('10/10 PASS');},25000);
