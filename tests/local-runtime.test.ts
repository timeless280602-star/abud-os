import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('local Ollama startup, loopback probing, timeout, abort and cooldown',()=>{expect(execFileSync(process.execPath,['scripts/local-runtime-test.cjs'],{encoding:'utf8'})).toContain('10/10 PASS');},15000);
