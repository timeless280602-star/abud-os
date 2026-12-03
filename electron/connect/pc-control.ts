/**
 * ABUD Connect remote PC control: a small, fixed set of actions a trusted device with the
 * `computer:control` permission may run. No free-form input ever reaches a command line:
 * every action maps to a constant program + argument list run without a shell.
 *
 * Protective actions (lock screen, ABUD emergency stop) and media/volume keys only. Anything that
 * can open, type, read the screen or touch files stays desktop-only.
 */
import { execFile } from 'node:child_process';
import { MAC_PLAY_PAUSE_JXA } from '../mac-extras';

export const PC_ACTIONS = ['lock', 'volume_up', 'volume_down', 'mute', 'play_pause', 'emergency_stop'] as const;
export type PcAction = (typeof PC_ACTIONS)[number];
export const PC_ACTION_LABEL: Record<PcAction, string> = {
  lock: 'Kunci layar', volume_up: 'Volume naik', volume_down: 'Volume turun', mute: 'Bisukan / bunyikan',
  play_pause: 'Putar / jeda media', emergency_stop: 'Emergency Stop ABUD',
};
export interface Command { file: string; args: string[] }

// Windows virtual-key media keys via WScript.Shell; constant script text, no interpolation.
const winKey = (code: number): Command => ({ file: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-Command', `(New-Object -ComObject WScript.Shell).SendKeys([char]${code})`] });
const mac = (script: string): Command => ({ file: '/usr/bin/osascript', args: ['-e', script] });

/** The command for an OS action, or undefined when that action is not available on this platform. */
export function pcCommand(action: Exclude<PcAction, 'emergency_stop'>, platform: NodeJS.Platform): Command | undefined {
  if (platform === 'win32') {
    return ({
      lock: { file: 'rundll32.exe', args: ['user32.dll,LockWorkStation'] },
      volume_up: winKey(175), volume_down: winKey(174), mute: winKey(173), play_pause: winKey(179),
    } as Record<string, Command>)[action];
  }
  if (platform === 'darwin') {
    return ({
      // Sleeps the display; macOS locks it when "require password" is on (the default).
      lock: { file: '/usr/bin/pmset', args: ['displaysleepnow'] },
      volume_up: mac('set volume output volume ((output volume of (get volume settings)) + 10)'),
      volume_down: mac('set volume output volume ((output volume of (get volume settings)) - 10)'),
      mute: mac('set volume output muted (not (output muted of (get volume settings)))'),
      // RC28: the hardware play/pause key event, so it reaches Music, Spotify or a browser tab.
      play_pause: { file: '/usr/bin/osascript', args: ['-l', 'JavaScript', '-e', MAC_PLAY_PAUSE_JXA] },
    } as Partial<Record<string, Command>>)[action];
  }
  if (platform === 'linux') return action === 'lock' ? { file: 'loginctl', args: ['lock-session'] } : undefined;
  return undefined;
}

export const availablePcActions = (platform: NodeJS.Platform): PcAction[] =>
  PC_ACTIONS.filter((a) => a === 'emergency_stop' || !!pcCommand(a, platform));

export type Runner = (c: Command) => Promise<void>;
export const runCommand: Runner = (c) => new Promise((resolve, reject) => {
  execFile(c.file, c.args, { timeout: 10_000, windowsHide: true, shell: false }, (e) => (e ? reject(Error('Perintah PC gagal: ' + (e.message.split('\n')[0] || 'tanpa keterangan'))) : resolve()));
});

/** At most one action per device per second, so a stuck button cannot flood the PC. */
export class PcControl {
  private last = new Map<string, number>();
  constructor(private platform: NodeJS.Platform = process.platform, private run: Runner = runCommand, private now: () => number = Date.now) {}
  available() { return availablePcActions(this.platform); }
  async perform(deviceId: string, action: PcAction): Promise<string> {
    if (action === 'emergency_stop') throw Error('Emergency Stop ditangani terpisah.');
    const cmd = pcCommand(action, this.platform);
    if (!cmd) throw Error(PC_ACTION_LABEL[action] + ' belum didukung di PC ini.');
    const t = this.now(), prev = this.last.get(deviceId) ?? 0;
    if (t - prev < 1000) throw Error('Terlalu cepat. Tunggu sebentar.');
    this.last.set(deviceId, t);
    await this.run(cmd);
    // The OS reports success for these commands but gives no readback, so the result says "sent".
    return PC_ACTION_LABEL[action] + ' dikirim ke PC.';
  }
}
