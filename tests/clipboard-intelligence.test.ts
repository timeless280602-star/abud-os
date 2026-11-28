import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('explicit private clipboard commands, isolated local inference and verified session undo',()=>{
 const output=execFileSync(process.execPath,['scripts/clipboard-test.cjs'],{encoding:'utf8',timeout:20000});
 const lines=output.trim().split(/\r?\n/);
 const passed=lines.slice(0,-1).filter(line=>line.startsWith('PASS '));
 expect(passed.length).toBeGreaterThanOrEqual(26);
 expect(passed.length).toBe(lines.length-1);
 expect(new Set(passed).size).toBe(passed.length);
 expect(lines[lines.length-1]).toBe(`${passed.length}/${passed.length} PASS`);
},25000);
