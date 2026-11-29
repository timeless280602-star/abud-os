import { describe, expect, it } from 'vitest';
import { macStatus, requestMac, MAC_ORDER, type MacPermissionPorts } from '../electron/mac-permissions';

const ports = (over: Partial<MacPermissionPorts> = {}, state: Record<string, string> = {}) => {
  const opened: string[] = [];
  const p: MacPermissionPorts = {
    mediaStatus: (k) => state[k] ?? 'not-determined',
    askMicrophone: async () => { state.microphone = 'granted'; return true; },
    trustedAccessibility: () => false,
    touchScreen: async () => {},
    automationProbe: async () => true,
    notify: () => true,
    openUrl: async (u) => { opened.push(u); },
    ...over,
  };
  return { p, opened };
};

describe('macOS one-time permission setup', () => {
  it('asks for the microphone with the native prompt and reports what macOS says', async () => {
    const { p, opened } = ports();
    expect(await requestMac('microphone', p)).toBe('granted');
    expect(opened).toEqual([]);
    expect(macStatus(p).find((r) => r.id === 'microphone')?.state).toBe('granted');
  });
  it('opens System Settings when the microphone was refused before, since macOS will not ask again', async () => {
    const { p, opened } = ports({}, { microphone: 'denied' });
    expect(await requestMac('microphone', p)).toBe('denied');
    expect(opened[0]).toMatch(/Privacy_Microphone/);
  });
  it('opens the Screen Recording pane, and asks macOS to prompt for Accessibility', async () => {
    let prompted = false;
    const { p, opened } = ports({ trustedAccessibility: (ask) => { if (ask) prompted = true; return false; } });
    expect(await requestMac('screen', p)).toBe('not-determined');
    expect(opened[0]).toMatch(/Privacy_ScreenCapture/);
    expect(await requestMac('accessibility', p)).toBe('denied');
    expect(prompted).toBe(true);
  });
  it('covers every permission once, microphone first', () => {
    expect(MAC_ORDER[0]).toBe('microphone');
    expect(new Set(MAC_ORDER).size).toBe(5);
    expect(macStatus(ports().p).map((r) => r.id).sort()).toEqual([...MAC_ORDER].sort());
  });
});
