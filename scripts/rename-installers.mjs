// Map electron-builder output names to the directive's required installer names.
import { readdirSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const dir = process.argv[2] ?? 'release';
const map = [
  [/^ABUD-OS-Setup-x64\.exe$/, 'ABUD-OS-Setup-x64.exe'],
  [/^ABUD-OS-Portable-x64\.exe$/, 'ABUD-OS-Portable-x64.exe'],
  [/^ABUD-OS-macOS-x64\.dmg$/, 'ABUD-OS-macOS-Intel-x64.dmg'],
  [/^ABUD-OS-macOS-arm64\.dmg$/, 'ABUD-OS-macOS-AppleSilicon-arm64.dmg'],
];
if (!existsSync(dir)) process.exit(0);
for (const f of readdirSync(dir)) for (const [re, name] of map) if (re.test(f) && f !== name) { renameSync(join(dir, f), join(dir, name)); console.log(f, '->', name); }
