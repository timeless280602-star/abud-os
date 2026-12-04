// RC28 Mac parity, part 2: GPU activity from ioreg, a play/pause media key, and Upscayl/Buzz paths
// from their .app bundles. Pure parsers and path rules live here so they are testable on any OS.
import { existsSync } from 'node:fs';
// macOS paths are always POSIX, also when this code (or its tests) runs on Windows.
import { posix } from 'node:path';
const join = posix.join;

/** GPU activity as macOS reports it. Integrated GPUs share system memory, so there is no VRAM total. */
export type MacGpuActivity = { name: string; utilization: number | null; inUseMiB: number | null };

const MiB = 2 ** 20;
const num = (block: string, key: string): number | null => {
  const m = block.match(new RegExp('"' + key.replace(/[.*+?^${}()|[\]\\%]/g, '\\$&') + '"\\s*=\\s*(\\d+)'));
  return m ? Number(m[1]) : null;
};
const NAMES: Record<string, string> = {
  IntelAccelerator: 'Intel Graphics', AGXAccelerator: 'Apple GPU', AMDRadeonX4000_AMDBaffinGraphicsAccelerator: 'AMD Radeon',
};
function gpuName(entry: string): string {
  const model = entry.match(/"model"\s*=\s*<?"([^"]{1,80})"/);
  if (model) return model[1];
  const cls = entry.match(/"IOClass"\s*=\s*"([A-Za-z0-9_]{1,80})"/)?.[1] ?? '';
  return NAMES[cls] || (/^AMD/.test(cls) ? 'AMD Radeon' : /^Intel/.test(cls) ? 'Intel Graphics' : /^AGX/.test(cls) ? 'Apple GPU' : /NVDA|GeForce/.test(cls) ? 'NVIDIA GPU' : 'GPU');
}

/**
 * Parses `ioreg -r -d 1 -w 0 -c IOAccelerator`. Each accelerator has a PerformanceStatistics dictionary;
 * Intel reports "Device Utilization %" or "GPU Activity(%)", Apple Silicon and AMD report "Device Utilization %".
 */
export function parseIoregGpu(text: string): MacGpuActivity[] {
  const entries = String(text).split(/\n(?=\+-o )/).filter((e) => /PerformanceStatistics/.test(e));
  return entries.slice(0, 8).map((entry) => {
    const stats = entry.match(/"PerformanceStatistics"\s*=\s*\{([^}]*)\}/)?.[1] ?? '';
    const util = num(stats, 'Device Utilization %') ?? num(stats, 'GPU Activity(%)') ?? num(stats, 'GPU Core Utilization');
    const inUse = num(stats, 'In use system memory') ?? num(stats, 'vramUsedBytes');
    return {
      name: gpuName(entry),
      utilization: util !== null && util >= 0 && util <= 100 ? util : null,
      inUseMiB: inUse !== null ? Math.round(inUse / MiB) : null,
    };
  });
}

/** Line shown in the Resource Monitor and the resource tool for one Mac GPU. */
export function macGpuLine(g: MacGpuActivity): string {
  const parts = [g.name, 'GPU ' + (g.utilization === null ? 'N/A' : g.utilization + '%')];
  if (g.inUseMiB !== null) parts.push(g.inUseMiB + ' MiB memori bersama dipakai');
  return parts.join(' · ');
}

/**
 * Play/pause media key on macOS: posts the system-defined NX_KEYTYPE_PLAY (16) key down + up, the same
 * event the keyboard's ▶︎❚❚ key sends, so it controls whatever app owns media (Music, Spotify, a browser).
 * Constant script, run through osascript without a shell. macOS may ask for Accessibility the first time.
 */
export const MAC_PLAY_PAUSE_JXA = [
  "ObjC.import('AppKit');ObjC.import('CoreGraphics');",
  'function k(d){var e=$.NSEvent.otherEventWithTypeLocationModifierFlagsTimestampWindowNumberContextSubtypeData1Data2(',
  '14,$.NSMakePoint(0,0),d?0xa00:0xb00,0,0,$(),8,(16<<16)|((d?0xa:0xb)<<8),-1);$.CGEventPost(0,e.CGEvent);}',
  'k(true);k(false);',
].join('');

/** Executables inside the .app bundles people install on a Mac, so picking "Upscayl.app" is enough. */
export function resolveMacTool(kind: 'upscayl' | 'upscaylModels' | 'buzz', picked: string, exists: (p: string) => boolean = existsSync): string {
  const path = String(picked || '').replace(/\/+$/, '');
  if (!/\.app$/i.test(path)) return picked;
  const candidates = kind === 'upscayl'
    ? [join(path, 'Contents/Resources/bin/upscayl-bin'), join(path, 'Contents/Resources/app.asar.unpacked/resources/bin/upscayl-bin')]
    : kind === 'upscaylModels'
      ? [join(path, 'Contents/Resources/models'), join(path, 'Contents/Resources/app.asar.unpacked/resources/models')]
      : [join(path, 'Contents/MacOS/Buzz'), join(path, 'Contents/MacOS/buzz')];
  return candidates.find((c) => exists(c)) ?? picked;
}

/** Finds Upscayl and Buzz in /Applications when the settings are still empty. */
export function discoverMacTools(exists: (p: string) => boolean = existsSync, apps: string[] = ['/Applications', join(process.env.HOME || '', 'Applications')]) {
  const find = (bundle: string, kind: 'upscayl' | 'upscaylModels' | 'buzz') => {
    for (const dir of apps) {
      const app = join(dir, bundle);
      if (!exists(app)) continue;
      const r = resolveMacTool(kind, app, exists);
      if (r !== app) return r;
    }
    return '';
  };
  return { upscayl: find('Upscayl.app', 'upscayl'), upscaylModels: find('Upscayl.app', 'upscaylModels'), buzz: find('Buzz.app', 'buzz') };
}
