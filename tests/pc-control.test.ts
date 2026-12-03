import { MAC_PLAY_PAUSE_JXA } from '../electron/mac-extras';
import { describe, expect, it } from 'vitest';
import { PcControl, availablePcActions, pcCommand, PC_ACTIONS, type Command } from '../electron/connect/pc-control';
import { methodPermission } from '../electron/connect/signed-http';

describe('remote PC control (fixed actions only)', () => {
  it('needs its own permission, separate from tasks', () => {
    expect(methodPermission('pcControl')).toBe('computer:control');
  });
  it('maps every action to a constant program run without a shell', () => {
    for (const p of ['win32', 'darwin', 'linux'] as const) {
      for (const a of PC_ACTIONS) {
        if (a === 'emergency_stop') continue;
        const c = pcCommand(a, p);
        if (!c) continue;
        expect(c.file).not.toMatch(/^(cmd|sh|bash)(\.exe)?$/);
        // The macOS play/pause key is a constant JXA program (no user input); every other command has no script syntax.
        if (c.args[1] === 'JavaScript') expect(c.args).toEqual(['-l', 'JavaScript', '-e', MAC_PLAY_PAUSE_JXA]);
        else expect(c.args.join(' ')).not.toMatch(/\$\{|`|;|&&|\|/);
      }
    }
    expect(pcCommand('lock', 'win32')).toEqual({ file: 'rundll32.exe', args: ['user32.dll,LockWorkStation'] });
  });
  it('reports only what the platform supports', () => {
    expect(availablePcActions('win32')).toEqual([...PC_ACTIONS]);
    expect(availablePcActions('darwin')).toEqual([...PC_ACTIONS]);
    expect(pcCommand('play_pause', 'darwin')?.args.slice(0, 2)).toEqual(['-l', 'JavaScript']);
    expect(availablePcActions('linux')).toEqual(['lock', 'emergency_stop']);
  });
  it('runs the command, rate-limits per device, and refuses unsupported actions', async () => {
    const ran: Command[] = [];
    let t = 10_000;
    const pc = new PcControl('win32', async (c) => { ran.push(c); }, () => t);
    expect(await pc.perform('d1', 'volume_up')).toMatch(/dikirim/);
    await expect(pc.perform('d1', 'mute')).rejects.toThrow(/Terlalu cepat/);
    expect(await pc.perform('d2', 'mute')).toMatch(/dikirim/);
    t += 1500;
    await pc.perform('d1', 'lock');
    expect(ran.map((c) => c.file)).toEqual(['powershell.exe', 'powershell.exe', 'rundll32.exe']);
    await expect(new PcControl('linux', async () => {}).perform('d1', 'play_pause')).rejects.toThrow(/belum didukung/);
    await expect(pc.perform('d3', 'emergency_stop')).rejects.toThrow(/terpisah/);
  });
  it('a failing OS command surfaces as an error, never as success', async () => {
    const pc = new PcControl('linux', async () => { throw Error('Perintah PC gagal: no session'); });
    await expect(pc.perform('d1', 'lock')).rejects.toThrow(/gagal/);
  });
});
