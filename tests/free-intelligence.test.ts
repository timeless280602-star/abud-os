import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('zero API billing, hardware-aware routing, verified local model and loop protection',()=>{const out=execFileSync(process.execPath,['scripts/free-intelligence-test.cjs'],{encoding:'utf8',timeout:20000});expect(out).toContain('22/22 PASS');},25000);
