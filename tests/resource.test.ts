import {test,expect} from 'vitest';
import {parseNvidia,resourceAdvice} from '../electron/resource';
test('parses NVIDIA memory and utilization in query order',()=>{
 expect(parseNvidia('NVIDIA GeForce RTX 3060 Ti, 8192, 2048, 33\r\n')).toEqual([{name:'NVIDIA GeForce RTX 3060 Ti',totalMiB:8192,usedMiB:2048,utilization:33}]);
});
test('invalid telemetry is omitted and unavailable utilization stays null',()=>{
 expect(parseNvidia('bad, 0, 0, 10\ninvalid, 1024, 2048, 1\nGPU, 8192, 4096, [N/A]')).toEqual([{name:'GPU',totalMiB:8192,usedMiB:4096,utilization:null}]);
});
test('resource advice handles missing GPU and low memory without claiming unavailable hardware',()=>{
 expect(resourceAdvice(2,[]).join(' ')).toContain('bukan berarti GPU tidak tersedia');
 expect(resourceAdvice(2,[{name:'GPU',totalMiB:8192,usedMiB:8000,utilization:null}]).join(' ')).toContain('VRAM bebas di bawah 2 GiB');
});
