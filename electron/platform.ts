// Platform Adapter Layer v1: one table of what each OS can do, so features ask "is this capability here?"
// instead of "is this Windows?". Windows keeps its existing PowerShell/UI Automation code; macOS uses
// the JXA helper (macos.js), afplay and the system speech voice. "available" means the code path exists;
// it is not a claim that it was verified on real hardware.
import type { MacPermission } from './mac-permissions';
import { release } from 'node:os';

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
  windowControl: { available: true, adapter: 'macos.js agent-* (System Events, AXPress)', permission: 'accessibility', note: 'TextEdit, Calculator, Chrome, Edge, Safari, Finder, Word, Excel, PowerPoint, VS Code. Butuh Accessibility dan Automation.' },
  screenCapture: { available: true, adapter: 'Electron desktopCapturer', permission: 'screen', note: 'Butuh Screen Recording.' },
  visionAnalysis: { available: true, adapter: 'OCR Vision lokal + penjelasan teks tersamar lewat 9Router/Groq', permission: 'screen', note: 'Tanpa Ollama: hanya teks layar yang dibaca; gambar tidak dikirim. Penjelasan butuh Groq Free Chat atau 9Router.' },
  appIntegration: { available: true, adapter: 'application-integration.ts discoverMacApps (/usr/bin/open -a)', note: 'Discord, OBS, Spotify, Chrome, Edge, TextEdit, Calculator dari folder Applications.' },
  networkDiagnostics: { available: true, adapter: 'mac-network.ts (/sbin/route, /sbin/ping, DNS lookup)', note: 'Tanpa izin khusus.' },
  meetingSystemAudio: no('macOS 12 ke bawah tidak memberi audio sistem ke aplikasi. Pakai mikrofon, atau driver gratis BlackHole lalu pilih BlackHole sebagai mikrofon.'),
  alarmSound: { available: true, adapter: '/usr/bin/afplay', note: '' },
  localTts: { available: true, adapter: 'say', note: '' },
  gpuTelemetry: { available: true, adapter: 'ioreg IOAccelerator PerformanceStatistics', note: 'Aktivitas GPU dan memori bersama; Mac tidak punya VRAM terpisah di GPU Intel/Apple.' },
  screenOcr: { available: true, adapter: 'macos.js ocr (Vision)', permission: 'screen', note: 'Butuh Screen Recording. Vision OCR ada sejak macOS 10.15.' },
};

const other: Table = Object.fromEntries(Object.keys(windows).map((k) => [k, no('Belum didukung di OS ini.')])) as Table;
other.alarmSound = { available: true, adapter: 'paplay', note: 'Kalau paplay tidak ada, bunyi bip sistem.' };

/** macOS major version from the Darwin kernel release (Darwin 22 = macOS 13). */
export function macMajor(darwinRelease: string = release()): number {
  const d = Number(String(darwinRelease).split('.')[0]);
  return Number.isFinite(d) && d >= 20 ? d - 9 : d >= 4 ? 10 : 0;
}
/**
 * P2.3: system audio for the Meeting Observer on macOS 13+ comes from ScreenCaptureKit through
 * Electron's loopback audio. macOS 12 has no such API; the table says so instead of failing silently.
 * Not yet verified on a real Mac with a meeting: the code path exists, the test is on the final list.
 */
export function macSystemAudio(darwinRelease: string = release()): Support {
  return macMajor(darwinRelease) >= 13
    ? { available: true, adapter: 'ScreenCaptureKit (Electron loopback audio)', permission: 'screen', note: 'Butuh izin Screen Recording. Belum diuji di Mac sungguhan.' }
    : mac.meetingSystemAudio;
}
/** Chromium features that route macOS system audio into getDisplayMedia (unknown names are ignored). */
export const MAC_LOOPBACK_FEATURES = ['MacLoopbackAudioForScreenShare', 'MacSckSystemAudioLoopbackOverride'];
export function capabilities(platform: NodeJS.Platform = process.platform, darwinRelease?: string): Table {
  if (platform === 'darwin') return { ...mac, meetingSystemAudio: macSystemAudio(darwinRelease) };
  return platform === 'win32' ? windows : other;
}
export function supports(capability: Capability, platform: NodeJS.Platform = process.platform, darwinRelease?: string): boolean {
  return capabilities(platform, darwinRelease)[capability].available;
}
/** User-facing name of the OS, for messages like "memerlukan Windows atau macOS". */
export function platformsFor(capability: Capability): string {
  const names = [['win32', 'Windows'], ['darwin', 'macOS']].filter(([p]) => supports(capability, p as NodeJS.Platform)).map(([, n]) => n);
  return names.join(' atau ') || 'OS yang didukung';
}
