import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('bounded public article reader and visible Chrome search',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/article-reader-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('12/12 PASS');
},25000);
