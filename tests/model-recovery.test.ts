import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('Ollama alias matching and actionable model diagnostics',()=>expect(execFileSync(process.execPath,['scripts/model-recovery-test.cjs'],{encoding:'utf8',timeout:20000})).toContain('6/6 PASS'),25000);
