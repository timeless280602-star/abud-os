import { describe, it, expect } from 'vitest';
import { assessReadiness, shouldPrompt, readinessDialog, recommendedVision, isVisionModel, installedVision, pullModel, type ReadinessInput } from '../electron/readiness';
import { selectInstalled } from '../electron/local-intelligence';
import { executableExists, parseWingetProgress, wingetStatusLine } from '../electron/local-runtime';
import { SetupTracker, formatBytes } from '../electron/setup-progress';
import { defaults, type SetupProgress } from '../shared/contracts';

const G = 2 ** 30;
const model = (name: string, gb: number, parameters: number | null = null) => ({ name, size: gb * G, parameters });
const base = (o: Partial<ReadinessInput> = {}): ReadinessInput => ({
  runtime: 'ready', wingetAvailable: true, models: [], prefs: { ollamaModel: '', ollamaVisionModel: '' },
  needChat: true, needVision: true, freeBytes: 16 * G, totalBytes: 32 * G, ...o,
});

describe('dependency readiness', () => {
  it('fresh PC without Ollama: offers Ollama + chat + vision, in that order of need', () => {
    const r = assessReadiness(base({ runtime: 'missing' }));
    expect(r.missing.map((x) => x.id)).toEqual(['ollama', 'chat', 'vision']);
    expect(r.installable.map((x) => x.id)).toEqual(['ollama', 'chat', 'vision']);
    expect(r.installable.find((x) => x.id === 'vision')?.install?.model).toBe('qwen2.5vl:7b');
    expect(r.installable.find((x) => x.id === 'chat')?.install?.model).toBe('qwen3:4b');
  });

  it('without winget, models cannot be queued before a runtime exists', () => {
    const r = assessReadiness(base({ runtime: 'missing', wingetAvailable: false }));
    expect(r.missing.length).toBe(3);
    expect(r.installable).toEqual([]);
    expect(r.items[0].detail).toMatch(/ollama\.com/);
  });

  it('port conflict is reported, never "installed over"', () => {
    const r = assessReadiness(base({ runtime: 'blocked' }));
    expect(r.items[0].ok).toBe(false);
    expect(r.items[0].install).toBeUndefined();
    expect(r.installable).toEqual([]);
  });

  it('everything present: nothing missing, no prompt', () => {
    const r = assessReadiness(base({ models: [model('qwen3:4b', 2.5, 4), model('qwen2.5vl:7b', 6, 7)], prefs: { ollamaModel: '', ollamaVisionModel: 'qwen2.5vl:7b' } }));
    expect(r.missing).toEqual([]);
    expect(r.adoptVision).toBeUndefined();
    expect(shouldPrompt('', r)).toBe(false);
  });

  it('installed but unselected vision model is adopted instead of downloading another', () => {
    const r = assessReadiness(base({ models: [model('qwen3:4b', 2.5, 4), model('llama3.2-vision:latest', 7.9, 11)] }));
    expect(r.missing).toEqual([]);
    expect(r.adoptVision).toBe('llama3.2-vision:latest');
  });

  it('a missing manual chat model switches to automatic only through the dialog', () => {
    const r = assessReadiness(base({ needVision: false, models: [model('qwen3:1.7b', 1.4, 1.7)], prefs: { ollamaModel: 'gone:7b', ollamaVisionModel: '' } }));
    expect(r.adoptAutoChat).toBe(true);
    expect(shouldPrompt('', r)).toBe(true);
    expect(readinessDialog(r).buttons[2]).toBe('Terapkan');
  });

  it('Groq-only users with screen analysis off are not asked for anything', () => {
    const r = assessReadiness(base({ runtime: 'missing', needChat: false, needVision: false }));
    expect(r.items).toEqual([]);
    expect(shouldPrompt('', r)).toBe(false);
  });

  it('asks again on every launch while something is missing; only "Jangan tanya lagi" silences it', () => {
    const r = assessReadiness(base({ runtime: 'missing' }));
    expect(shouldPrompt('', r)).toBe(true);
    // A version recorded by the previous build (bara's profile has 1.0.0-rc.1) no longer hides it.
    expect(shouldPrompt('1.0.0-rc.1', r)).toBe(true);
    expect(shouldPrompt('never', r)).toBe(false);
  });

  it('dialog lists every component with download size and asks before installing', () => {
    const d = readinessDialog(assessReadiness(base({ runtime: 'missing' })));
    expect(d.buttons).toEqual(['Nanti', 'Jangan tanya lagi', 'Instal']);
    expect(d.detail).toMatch(/Ollama/);
    expect(d.detail).toMatch(/qwen2\.5vl:7b/);
    expect(d.detail).toMatch(/sekitar 6 GB/);
    expect(d.detail).toMatch(/tanpa persetujuan/);
  });

  it('vision recommendation follows total RAM', () => {
    expect(recommendedVision(32 * G)?.name).toBe('qwen2.5vl:7b');
    expect(recommendedVision(12 * G)?.name).toBe('qwen2.5vl:3b');
    expect(recommendedVision(6 * G)?.name).toBe('moondream');
    expect(recommendedVision(2 * G)).toBeNull();
  });

  it('vision detection excludes text-only gemma3 sizes', () => {
    for (const n of ['qwen2.5vl:7b', 'llava:13b', 'moondream:latest', 'gemma3:4b', 'minicpm-v:8b']) expect(isVisionModel(n)).toBe(true);
    for (const n of ['qwen3:4b', 'gemma3:1b', 'llama3.1:8b']) expect(isVisionModel(n)).toBe(false);
    expect(installedVision([model('qwen3:4b', 2.5, 4)], '')).toBeUndefined();
  });

  it('a downloaded vision model is never auto-picked as the chat model', () => {
    expect(selectInstalled([model('qwen2.5vl:7b', 6, 7)], '', 'halo', 16 * G)).toBeUndefined();
    expect(selectInstalled([model('qwen2.5vl:7b', 6, 7), model('qwen3:4b', 2.5, 4)], '', 'halo', 16 * G)?.name).toBe('qwen3:4b');
  });

  it('winget App Execution Alias counts as present even when stat fails', () => {
    const alias = { existsSync: () => false, lstatSync: () => ({}) };
    const absent = { existsSync: () => false, lstatSync: () => { throw Object.assign(Error('nope'), { code: 'ENOENT' }); } };
    expect(executableExists('C:\\Users\\u\\AppData\\Local\\Microsoft\\WindowsApps\\winget.exe', alias)).toBe(true);
    expect(executableExists('C:\\x\\winget.exe', absent)).toBe(false);
    expect(executableExists(undefined, alias)).toBe(false);
  });

  const ndjson = (lines: object[], chunk = 37) => {
    const text = lines.map((l) => JSON.stringify(l)).join('\n') + '\n';
    // Split across arbitrary chunk boundaries to exercise line buffering.
    return new Response(new ReadableStream({ start(c) { for (let i = 0; i < text.length; i += chunk) c.enqueue(new TextEncoder().encode(text.slice(i, i + chunk))); c.close(); } }));
  };

  it('pullModel streams real byte progress summed over layers and requires success', async () => {
    const signal = new AbortController().signal;
    let body = '';
    const seen: { completed: number; total: number }[] = [];
    await pullModel('qwen2.5vl:7b', signal, (p) => { if (p.total) seen.push({ completed: p.completed, total: p.total }); }, async (_u: unknown, init?: RequestInit) => {
      body = String(init?.body);
      return ndjson([
        { status: 'pulling manifest' },
        { status: 'pulling a', digest: 'sha256:a', total: 1000, completed: 100 },
        { status: 'pulling a', digest: 'sha256:a', total: 1000, completed: 1000 },
        { status: 'pulling b', digest: 'sha256:b', total: 3000, completed: 1500 },
        { status: 'pulling b', digest: 'sha256:b', total: 3000, completed: 3000 },
        { status: 'verifying sha256 digest' }, { status: 'writing manifest' }, { status: 'success' },
      ]);
    });
    expect(JSON.parse(body)).toEqual({ model: 'qwen2.5vl:7b', stream: true });
    expect(seen[0]).toEqual({ completed: 100, total: 1000 });
    expect(seen.find((s) => s.total === 4000 && s.completed === 2500)).toBeTruthy();
    expect(seen.at(-1)).toEqual({ completed: 4000, total: 4000 });
    for (let i = 1; i < seen.length; i++) expect(seen[i].completed).toBeGreaterThanOrEqual(seen[i - 1].completed);
  });

  it('pullModel rejects disallowed models, errors, HTTP failures, missing success and stalls', async () => {
    const signal = new AbortController().signal;
    await expect(pullModel('evil/model', signal, () => {}, async () => { throw Error('must not call'); })).rejects.toThrow(/tidak diizinkan/);
    await expect(pullModel('moondream', signal, () => {}, async () => ndjson([{ status: 'pulling manifest' }, { error: 'disk full' }]))).rejects.toThrow(/disk full/);
    await expect(pullModel('moondream', signal, () => {}, async () => new Response('x', { status: 500 }))).rejects.toThrow(/HTTP 500/);
    await expect(pullModel('moondream', signal, () => {}, async () => ndjson([{ status: 'pulling manifest' }]))).rejects.toThrow(/belum mengonfirmasi/);
    const stalled = async (_u: unknown, init?: RequestInit) => new Response(new ReadableStream({ start(c) { init?.signal?.addEventListener('abort', () => c.error(Error('aborted'))); } }));
    await expect(pullModel('moondream', signal, () => {}, stalled, 50)).rejects.toThrow(/macet/);
    const user = new AbortController();
    const pending = pullModel('moondream', user.signal, () => {}, stalled, 10_000);
    user.abort();
    await expect(pending).rejects.toThrow();
  });

  it('SetupTracker reports step states, real bytes only, and cancellation', () => {
    let now = 0;
    const events: SetupProgress[] = [];
    const t = new SetupTracker([{ id: 'ollama', label: 'Instal Ollama' }, { id: 'vision', label: 'Download vision' }, { id: 'verify', label: 'Cek ulang' }], (p) => events.push(p), () => now, 0);
    expect(events[0].steps.map((s) => s.status)).toEqual(['pending', 'pending', 'pending']);
    t.start('ollama'); t.done('ollama', 'ok');
    t.start('vision');
    t.bytes('vision', 50, 0); // unknown total is ignored, never a fake percentage
    expect(t.snapshot().steps[1].total).toBeUndefined();
    t.bytes('vision', 2 * 2 ** 30, 6 * 2 ** 30, '2 GB / 6 GB');
    expect(t.snapshot().steps[1]).toMatchObject({ status: 'running', completed: 2 * 2 ** 30, total: 6 * 2 ** 30 });
    t.finish('Setup dibatalkan.', true);
    const last = events.at(-1)!;
    expect(last.active).toBe(false);
    expect(last.cancelled).toBe(true);
    expect(last.steps.map((s) => s.status)).toEqual(['done', 'skipped', 'skipped']);
    expect(formatBytes(1.5 * 2 ** 30)).toBe('1.50 GB');
  });

  it('readiness opt-out is not a preference (older strict-schema builds must still open the profile)', () => {
    expect(Object.keys(defaults)).not.toContain('setupPromptVersion');
  });

  it('winget output yields real download bytes and readable status lines', () => {
    expect(parseWingetProgress('  ██████▒▒▒▒  45.0 MB / 1.09 GB\r  ███████▒▒▒  120 MB / 1.09 GB')).toEqual({ completed: 120 * 2 ** 20, total: 1.09 * 2 ** 30 });
    expect(parseWingetProgress('Found Ollama [Ollama.Ollama] Version 0.40.19')).toBeUndefined();
    expect(wingetStatusLine('Found Ollama [Ollama.Ollama]\r\n  ███▒▒ 10 MB / 1 GB\r\nStarting package install...\r\n')).toBe('Starting package install...');
  });
});
