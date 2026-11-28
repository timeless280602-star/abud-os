import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('automatic model discovery, provider consent, persistent Groq cooldown and safe switching',()=>{const out=execFileSync(process.execPath,['scripts/smart-router-test.cjs'],{encoding:'utf8'});expect(out).toContain('15/15 PASS');},15000);
