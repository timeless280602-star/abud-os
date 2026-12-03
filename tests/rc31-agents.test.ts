import { describe, expect, it } from 'vitest';
import { plannedSteps, missingSteps, goalNudge } from '../electron/task-engine';
import { suggestProfile, autoRoleGuide } from '../shared/agent-profiles';
import { contextCommand, enterMode, exitMode, PROFILES } from '../shared/context-mode';

describe('RC31 goal verification (AGT-06)', () => {
  const req = 'buka spotify lalu catat belanja susu terus ingetin aku jam 5';
  it('plans the steps it can recognise', () => {
    expect(plannedSteps(req).map((s) => s.tools[0])).toEqual(['open_installed_app', 'create_note', 'set_timer']);
    expect(plannedSteps('buka spotify')).toEqual([]);
  });
  it('finds a skipped step and nudges once', () => {
    const missing = missingSteps(req, [{ tool: 'open_installed_app', ok: true, outcome: 'unverified' }, { tool: 'create_note', ok: true, outcome: 'success' }]);
    expect(missing.map((m) => m.text)).toEqual(['ingetin aku jam 5']);
    expect(goalNudge(missing)).toMatch(/belum dikerjakan: "ingetin aku jam 5"/);
  });
  it('counts a failed attempt as attempted and stops after a refusal', () => {
    expect(missingSteps(req, [{ tool: 'open_installed_app', ok: false, outcome: 'failed', error: 'tidak ditemukan' }, { tool: 'create_note', ok: true, outcome: 'success' }, { tool: 'set_reminder', ok: true, outcome: 'success' }])).toEqual([]);
    expect(missingSteps(req, [{ tool: 'open_installed_app', ok: false, outcome: 'failed', error: 'Guardian: ditolak pemilik.' }])).toEqual([]);
  });
  it('two steps of the same family need two calls', () => {
    const two = 'catat ide A lalu catat ide B';
    expect(missingSteps(two, [{ tool: 'create_note', ok: true, outcome: 'success' }])).toHaveLength(1);
  });
});

describe('RC31 automatic specialist (AGT-03)', () => {
  it('picks one clear text-only role', () => {
    expect(suggestProfile('kenapa function javascript gue error undefined?')?.id).toBe('developer');
    expect(suggestProfile('bikinin ide konten tiktok buat warung kopi')?.id).toBe('content');
    expect(suggestProfile('hitung break even point usaha ini')?.id).toBe('business');
    expect(autoRoleGuide(suggestProfile('roadmap proyek aplikasi kasir 3 bulan')!)).toMatch(/Project Manager/);
  });
  it('stays out when unclear, short, a slash command, or ambiguous', () => {
    expect(suggestProfile('halo apa kabar hari ini')).toBeUndefined();
    expect(suggestProfile('/agent developer x')).toBeUndefined();
    expect(suggestProfile('kode')).toBeUndefined();
    expect(suggestProfile('ide konten tiktok tentang debug kode python')).toBeUndefined();
  });
});

describe('RC31 assistant modes (CAI-23)', () => {
  const prefs = { responseLength: 'balanced', ghostMode: false, guardianLevel: 2 } as any;
  it('parses the new modes', () => {
    expect(contextCommand('mode cepat')).toEqual({ kind: 'enter', mode: 'cepat' });
    expect(contextCommand('aktifkan mode mendalam')).toEqual({ kind: 'enter', mode: 'dalam' });
    expect(contextCommand('mode offline')).toEqual({ kind: 'enter', mode: 'lokal' });
    expect(contextCommand('mode otonom')).toEqual({ kind: 'enter', mode: 'otonom' });
    expect(contextCommand('keluar dari mode lokal')).toEqual({ kind: 'exit' });
  });
  it('applies and restores settings', () => {
    const r = enterMode(prefs, undefined, 'lokal');
    expect(r.prefs.ghostMode).toBe(true);
    expect(exitMode(r.prefs, r.state).prefs.ghostMode).toBe(false);
    const o = enterMode(prefs, undefined, 'otonom');
    expect(o.prefs.guardianLevel).toBe(3);
    expect(PROFILES.otonom.summary).toMatch(/level 4\) tetap selalu minta izin/);
    const d = enterMode(prefs, r.state, 'dalam');
    expect(d.prefs.ghostMode).toBe(false);
    expect(d.prefs.responseLength).toBe('detailed');
  });
});

describe('RC31 Gemini stays behind the zero-billing policy (CAI-11)', () => {
  it('a Gemini provider setting migrates to auto; Gemini models are reached through 9Router instead', async () => {
    const { freePreferences, paidProvider } = await import('../electron/free-policy');
    expect(paidProvider('gemini')).toBe(true);
    expect((freePreferences as any)({ chatProvider: 'gemini' }).chatProvider).toBe('auto');
  });
});
