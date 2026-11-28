import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('Groq opt-in, adaptive budget, actual quota headers, cooldown and local delegation',()=>{expect(execFileSync(process.execPath,['scripts/groq-hybrid-test.cjs'],{encoding:'utf8',timeout:20000})).toContain('25/25 PASS');},25000);
