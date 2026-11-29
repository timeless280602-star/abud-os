# ABUD — Platform Adapter Architecture (usulan, belum diimplementasikan)

Tujuan: satu ABUD Core bersama, adapter tipis per OS dengan interface yang sama. Tidak ada rewrite; kode Windows existing dibungkus apa adanya.

## Lapisan
```mermaid
flowchart TB
  subgraph Core["ABUD Core (shared, OS-agnostik)"]
    AI[AI Engine · CORTEX]
    ORC[Agent Orchestrator · Task Engine]
    MEM[Memory Engine · Workspace]
    VOI[Voice Engine]
    VIS[Vision Engine]
    RES[Research Engine]
    SKL[Skills Engine]
    SEC[Security Engine · Guardian]
    AUT[Automation Engine]
    COM[Communication Engine · Nexus]
  end
  PAL[[PlatformAdapter interface]]
  Core --> PAL
  PAL --> WIN[WindowsAdapter]
  PAL --> MAC[MacAdapter]
  PAL --> LIN[LinuxAdapter]
  WIN --> W1[windows.ps1 UIA/SendInput] & W2[local-tts.ps1 SAPI] & W3[nvidia-smi] & W4[Chromium loopback audio] & W5[Start Menu .lnk]
  MAC --> M1[AXUIElement via helper Swift/JXA] & M2[CGEvent] & M3[ScreenCaptureKit] & M4[afplay / say] & M5[NSWorkspace / /Applications] & M6[systemPreferences TCC status]
  LIN --> L1[AT-SPI] & L2[xdotool/portal] & L3[paplay]
```

## Interface (TypeScript, ringkas)
```ts
export interface PlatformAdapter {
  readonly os: 'win32' | 'darwin' | 'linux';
  readonly arch: 'x64' | 'arm64';
  capabilities(): Promise<CapabilityReport>;          // apa yang tersedia + alasan bila tidak
  permissions: {
    status(kind: PermissionKind): Promise<'granted' | 'denied' | 'not-determined' | 'unsupported'>;
    openSettings(kind: PermissionKind): Promise<void>; // tidak memaksa, tidak melewati TCC
  };
  screen: { capture(display?: string): Promise<Uint8Array>; displays(): Promise<DisplayInfo[]> };
  windows: { active(): Promise<WindowInfo | null>; list(): Promise<WindowInfo[]>; focus(id: string): Promise<Verified> };
  ui: { inspect(id: string): Promise<UiNode[]>; invoke(id: string, control: string): Promise<Verified> };
  input: { type(windowId: string, text: string): Promise<Verified>; key(combo: string): Promise<Verified> };
  apps: { list(): Promise<AppEntry[]>; open(entry: AppEntry): Promise<Verified>; quit?(entry: AppEntry): Promise<Verified> };
  audio: { systemCapture?(): Promise<MediaStreamConstraints | null>; play(wav: Uint8Array): Promise<void> };
  speech: { local(text: string, signal: AbortSignal): Promise<Uint8Array | void> };
  telemetry: { snapshot(): Promise<Telemetry> };       // field tidak tersedia = null, bukan angka palsu
  power: { lock(): Promise<void>; volume(delta: number): Promise<void>; mute(): Promise<void> };
}
type PermissionKind = 'microphone' | 'camera' | 'screen' | 'accessibility' | 'automation' | 'notifications' | 'systemAudio';
type Verified = { ok: boolean; evidence: string };   // aksi selalu kembali dengan bukti, bukan sekadar "dikirim"
```

## Pemetaan kode existing → adapter
| Kemampuan | Windows (existing) | macOS (baru) | Linux |
|---|---|---|---|
| screen.capture | `desktopCapturer` (`main.ts:354`) | sama + cek `getMediaAccessStatus('screen')` | sama |
| windows.active | `windows.ps1 context-foreground` | `NSWorkspace.frontmostApplication` + AX window title (helper) | `xdotool getactivewindow` |
| windows.list/focus | `windows.ps1 agent-list/agent-focus` | AX `kAXWindowsAttribute`, `AXRaise` | wmctrl |
| ui.inspect/invoke | UIA `agent-inspect/agent-click` | AX tree, `AXPress` | AT-SPI |
| input.type | `SendInput` + cek fokus | `CGEventKeyboardSetUnicodeString` + cek frontmost | xdotool type |
| apps | `.lnk` Start Menu | `.app` (sudah ada di `app-catalog.ts`) + `open -a` | `.desktop` |
| audio.systemCapture | Chromium `audio:"loopback"` | ScreenCaptureKit audio (macOS 13+) / Core Audio process taps (macOS 14.2+) — butuh helper native | PipeWire monitor |
| audio.play (alarm) | PowerShell SoundPlayer | `/usr/bin/afplay` | `paplay` |
| speech.local | SAPI `local-tts.ps1` | `say` (sudah ada) | Piper |
| telemetry | `os` + nvidia-smi | `os` + `vm_stat`/`memory_pressure`, `pmset -g batt`; GPU Apple = `unavailable` tanpa sudo | `/proc`, nvidia-smi |
| power | rundll32, SendKeys | `pmset`, `osascript` (sudah ada di `pc-control.ts`) | loginctl |
| permissions | n/a (sebagian besar tidak perlu) | `systemPreferences.getMediaAccessStatus`, `isTrustedAccessibilityClient(false)`, deep link `x-apple.systempreferences:` | portal |

## Helper native macOS
AX dan ScreenCaptureKit audio tidak terjangkau dari Node murni. Opsi:
1. **Helper Swift kecil** (CLI, stdin/stdout JSON seperti `windows.ps1`), dibangun per arsitektur di CI macOS, ikut ditandatangani bersama app. Paling stabil dan setara pola Windows.
2. JXA/AppleScript via `osascript` untuk sebagian (System Events UI scripting) — lebih lambat, butuh izin Automation per aplikasi.
Rekomendasi: Swift helper untuk AX/CGEvent/ScreenCaptureKit; `osascript` hanya untuk aksi aplikasi Apple yang memang scriptable.

## Aturan
- Core tidak boleh memanggil `process.platform` langsung; hanya `capabilities()`.
- Fitur yang tidak tersedia menampilkan alasan + langkah (izin/OS), bukan error generik.
- Setiap aksi mengembalikan `Verified` untuk mencegah klaim "berhasil" tanpa bukti.
