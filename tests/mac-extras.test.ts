import { describe, expect, it } from 'vitest';
import { parseIoregGpu, macGpuLine, resolveMacTool, discoverMacTools, MAC_PLAY_PAUSE_JXA } from '../electron/mac-extras';

const INTEL = `+-o IntelAccelerator  <class IntelAccelerator, id 0x100000361, registered, matched, active, busy 0 (2 ms), retain 2>
    {
      "IOClass" = "IntelAccelerator"
      "PerformanceStatistics" = {"Device Utilization %"=23,"In use system memory"=268435456,"GPU Activity(%)"=23,"Alloc system memory"=1073741824}
    }`;
const APPLE = `+-o AGXAcceleratorG13X  <class AGXAcceleratorG13X>
    {
      "model" = "Apple M1"
      "IOClass" = "AGXAcceleratorG13X"
      "PerformanceStatistics" = {"In use system memory"=536870912,"Device Utilization %"=7,"Renderer Utilization %"=5}
    }
+-o AMDRadeonX4000_AMDBaffinGraphicsAccelerator  <class x>
    {
      "IOClass" = "AMDRadeonX4000_AMDBaffinGraphicsAccelerator"
      "PerformanceStatistics" = {"GPU Core Utilization"=1000,"vramUsedBytes"=104857600}
    }`;

describe('RC28 Mac GPU activity (PRF-01)', () => {
  it('reads Intel HD utilization and shared memory', () => {
    expect(parseIoregGpu(INTEL)).toEqual([{ name: 'Intel Graphics', utilization: 23, inUseMiB: 256 }]);
  });
  it('reads Apple Silicon by model name and drops out-of-range values', () => {
    const r = parseIoregGpu(APPLE);
    expect(r[0]).toEqual({ name: 'Apple M1', utilization: 7, inUseMiB: 512 });
    expect(r[1]).toEqual({ name: 'AMD Radeon', utilization: null, inUseMiB: 100 });
    expect(macGpuLine(r[1])).toBe('AMD Radeon · GPU N/A · 100 MiB memori bersama dipakai');
  });
  it('returns nothing for empty or unrelated output', () => {
    expect(parseIoregGpu('')).toEqual([]);
    expect(parseIoregGpu('+-o Foo\n  {"x"=1}')).toEqual([]);
  });
});

describe('RC28 Mac play/pause (CMP-07)', () => {
  it('posts the NX_KEYTYPE_PLAY key down and up with a constant script', () => {
    expect(MAC_PLAY_PAUSE_JXA).toContain('(16<<16)');
    expect(MAC_PLAY_PAUSE_JXA).toContain('k(true);k(false);');
  });
});

describe('RC28 Upscayl/Buzz from .app bundles (SKL-04)', () => {
  const have = (paths: string[]) => (p: string) => paths.includes(p);
  it('resolves executables inside the bundle', () => {
    const ex = have(['/Applications/Upscayl.app/Contents/Resources/bin/upscayl-bin', '/Applications/Upscayl.app/Contents/Resources/models', '/Applications/Buzz.app/Contents/MacOS/Buzz']);
    expect(resolveMacTool('upscayl', '/Applications/Upscayl.app/', ex)).toBe('/Applications/Upscayl.app/Contents/Resources/bin/upscayl-bin');
    expect(resolveMacTool('upscaylModels', '/Applications/Upscayl.app', ex)).toBe('/Applications/Upscayl.app/Contents/Resources/models');
    expect(resolveMacTool('buzz', '/Applications/Buzz.app', ex)).toBe('/Applications/Buzz.app/Contents/MacOS/Buzz');
  });
  it('leaves plain executables and unknown bundles alone', () => {
    expect(resolveMacTool('buzz', '/usr/local/bin/buzz', () => false)).toBe('/usr/local/bin/buzz');
    expect(resolveMacTool('buzz', '/x/Buzz.app', () => false)).toBe('/x/Buzz.app');
  });
  it('discovers installed apps in /Applications', () => {
    const ex = have(['/Applications/Buzz.app', '/Applications/Buzz.app/Contents/MacOS/Buzz']);
    expect(discoverMacTools(ex, ['/Applications'])).toEqual({ upscayl: '', upscaylModels: '', buzz: '/Applications/Buzz.app/Contents/MacOS/Buzz' });
  });
});
