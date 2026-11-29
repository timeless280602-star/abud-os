import { describe, expect, it } from 'vitest';
import { multiStep, planGuidance, recoveryHint, withRecovery, stepReport } from '../electron/task-engine';

describe('task engine', () => {
  it.each([
    ['bukain spotify lalu putar lagu lofi', true],
    ['catat beli susu, terus ingetin jam 7', true],
    ['open notes then remind me at 7', true],
    ['buka spotify', false],
    ['jelasin apa itu inflasi lalu kenapa naik', false],
    ['halo', false],
  ])('multi-step %s', (t, want) => expect(multiStep(t)).toBe(want));
  it('plan guidance only for multi-step requests', () => {
    expect(planGuidance('buka spotify')).toBe('');
    expect(planGuidance('buka spotify lalu catat playlist')).toMatch(/laporan singkat/);
  });
  it('recovery hints point to a concrete alternative', () => {
    expect(recoveryHint('open_installed_app', 'Aplikasi "Spotify" tidak ditemukan di folder Applications.')).toMatch(/open_url/);
    expect(recoveryHint('open_file', 'File "x" tidak ditemukan')).toMatch(/kata kunci/);
    expect(recoveryHint('open_chrome', 'Google Chrome tidak ditemukan di lokasi instalasi standar')).toMatch(/open_url/);
    expect(recoveryHint('type_text', 'Guardian: ditolak pemilik.')).toMatch(/Jangan coba cara lain/);
    expect(recoveryHint('open_installed_app', 'Untuk membuka X, akses penuh harus aktif dulu')).toMatch(/izinkan akses penuh/);
    expect(recoveryHint('create_note', 'sesuatu yang aneh')).toBeUndefined();
  });
  it('attaches the hint only to failures', () => {
    expect(withRecovery('open_file', { ok: true, outcome: 'success' })).toEqual({ ok: true, outcome: 'success' });
    expect(withRecovery('open_file', { ok: false, outcome: 'failed', error: 'File "x" tidak ditemukan' }).recovery).toMatch(/kata kunci/);
  });
  it('reports steps when several ran or one failed', () => {
    expect(stepReport([])).toBe('');
    expect(stepReport([{ tool: 'create_note', ok: true, outcome: 'success' }])).toBe('');
    const r = stepReport([{ tool: 'open_installed_app', ok: false, outcome: 'failed', error: 'tidak ditemukan' }, { tool: 'open_url', ok: true, outcome: 'unverified' }, { tool: 'create_note', ok: true, outcome: 'unverified', simulated: true }]);
    expect(r).toMatch(/✗ open_installed_app: tidak ditemukan/);
    expect(r).toMatch(/• open_url \(dikirim, belum terverifikasi\)/);
    expect(r).toMatch(/◇ create_note/);
    expect(stepReport([{ tool: 'x', ok: false, outcome: 'failed', error: 'gagal' }])).toMatch(/✗ x: gagal/);
  });
  it('points a failed vision request to on-device OCR', () => {
    expect(recoveryHint('inspect_screen', 'Atur model vision Ollama lokal dahulu')).toMatch(/read_screen_text/);
  });
});
