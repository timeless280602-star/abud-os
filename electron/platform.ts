// Platform Adapter Layer v1: one table of what each OS can do, so features ask "is this capability here?"
// instead of "is this Windows?". Windows keeps its existing PowerShell/UI Automation code; macOS uses
// the JXA helper (macos.js), afplay and the system speech voice. "available" means the code path exists;
// it is not a claim that it was verified on real hardware.
import type { MacPermission } from './mac-permissions';

export type Capability =
  | 'activeWindow' | 'typing' | 'windowControl' | 'screenCapture' | 'visionAnalysis' | 'appIntegration'
  | 'networkDiagnostics' | 'meetingSystemAudio' | 'alarmSound' | 'localTts' | 'gpuTelemetry' | 'screenOcr';
export type Support = { available: boolean; adapter: string; permission?: MacPermission; note: string };
type Table = Record<Capability, Support>;

const no = (note: string): Support => ({ available: false, adapter: '-', note });

const windows: Table = {
  activeWindow: { available: true, adapter: 'windows.ps1 context-foreground (Win32)', note: '' },
  typing: { available: true, adapter: 'windows.ps1 type (UI Automation + SendInput)', note: 'Chrome dan Notepad.' },
  windowControl: { available: true, adapter: 'windows.ps1 agent-* (UI Automation)', note: '' },
  screenCapture: { available: true, adapter: 'Electron desktopCapturer', note: '' },
  visionAnalysis: { available: true, adapter: 'desktopCapturer + Ollama vision', note: 'Butuh Ollama lokal.' },
  appIntegration: { available: true, adapter: 'Start menu / registry discovery', note: '' },
  networkDiagnostics: { available: true, adapter: 'windows.ps1 network-*', note: '' },
  meetingSystemAudio: { available: true, adapter: 'Electron loopback audio', note: '' },
  alarmSound: { available: true, adapter: 'PowerShell SoundPlayer', note: '' },
  localTts: { available: true, adapter: 'local-tts.ps1 (SAPI)', note: '' },
  gpuTelemetry: { available: true, adapter: 'nvidia-smi', note: 'Hanya GPU NVIDIA.' },
  screenOcr: { available: true, adapter: 'windows.ps1 ocr (Windows.Media.Ocr)', note: 'Butuh bahasa Windows yang punya OCR (English biasanya sudah ada).' },
};

const mac: Table = {
  activeWindow: { available: true, adapter: 'macos.js context-foreground (NSWorkspace)', permission: 'accessibility', note: 'Nama aplikasi tanpa izin; judul jendela butuh Accessibility.' },
  typing: { available: true, adapter: 'macos.js type (System Events)', permission: 'accessibility', note: 'Chrome dan TextEdit. Butuh Accessibility dan Automation.' },
  windowControl: no('Inspeksi/klik kontrol jendela belum ada adapter macOS.'),
  screenCapture: { available: true, adapter: 'Electron desktopCapturer', permission: 'screen', note: 'Butuh Screen Recording.' },
  visionAnalysis: no('Analisis layar memakai Ollama vision lokal, yang belum diaktifkan untuk macOS.'),
  appIntegration: no('Integrasi aplikasi belum ada adapter macOS.'),
  networkDiagnostics: no('Diagnosis jaringan belum ada adapter macOS.'),
  meetingSystemAudio: no('macOS tidak memberi audio sistem ke Electron tanpa driver tambahan.'),
  alarmSound: { available: true, adapter: '/usr/bin/afplay', note: '' },
  localTts: { available: true, adapter: 'say', note: '' },
  gpuTelemetry: no('Telemetri GPU belum tersedia di macOS.'),
  screenOcr: { available: true, adapter: 'macos.js ocr (Vision)', permission: 'screen', note: 'Butuh Screen Recording. Vision OCR ada sejak macOS 10.15.' },
};

const other: Table = Object.fromEntries(Object.keys(windows).map((k) => [k, no('Belum didukung di OS ini.')])) as Table;
other.alarmSound = { available: true, adapter: 'paplay', note: 'Kalau paplay tidak ada, bunyi bip sistem.' };

export function capabilities(platform: NodeJS.Platform = process.platform): Table {
  return platform === 'win32' ? windows : platform === 'darwin' ? mac : other;
}
export function supports(capability: Capability, platform: NodeJS.Platform = process.platform): boolean {
  return capabilities(platform)[capability].available;
}
/** User-facing name of the OS, for messages like "memerlukan Windows atau macOS". */
export function platformsFor(capability: Capability): string {
  const names = [['win32', 'Windows'], ['darwin', 'macOS']].filter(([p]) => supports(capability, p as NodeJS.Platform)).map(([, n]) => n);
  return names.join(' atau ') || 'OS yang didukung';
}
