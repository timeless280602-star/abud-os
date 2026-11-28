import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('bounded paired file transfer with checksums, expiry and explicit save',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/local-connect-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('12/12 PASS');
},25000);
