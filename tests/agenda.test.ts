import { describe, expect, it } from 'vitest';
import { agendaQuestion, parseAgenda, merge, nextQuestion, draftTimes, describeDraft } from '../shared/agenda';

const now = new Date(2026, 10, 29, 10, 0);
describe('agenda in conversation (field transcript 2026-11-29)', () => {
  it('a "nothing to do today, right?" question is an agenda check, not small talk', () => {
    expect(agendaQuestion('hari ini baik, hari ini kayaknya gak ada yang perlu saya lakuin sih, bener gak?')).toEqual({ day: 'today' });
    expect(agendaQuestion('agenda saya hari ini apa aja')).toEqual({ day: 'today' });
    expect(agendaQuestion('besok ada jadwal gak?')).toEqual({ day: 'tomorrow' });
    expect(agendaQuestion('hari ini cuacanya gimana')).toBeUndefined();
    expect(agendaQuestion('catat agenda hari ini jam 3 sore')).toBeUndefined();
  });
  it('keeps the draft so "kurang lebih 2 jam" answers the duration question ABUD asked', () => {
    const first = parseAgenda('Mungkin catat agenda untuk saya hari ini di jam 3 sore nanti saya perlu melakukan sebuah live streaming', now);
    expect(first.create).toBe(true);
    expect(first.startMin).toBe(15 * 60);
    expect(first.title).toBe('live streaming');
    let d = merge(undefined, first);
    expect(nextQuestion(d)).toMatch(/Berapa lama kira-kira live streaming/);
    const second = parseAgenda('kurang lebih 2 jam', now);
    expect(second.durationMin).toBe(120);
    d = merge(d, second);
    expect(nextQuestion(d)).toBeUndefined();
    const { start, end } = draftTimes(d, now);
    expect([start.getHours(), end.getHours()]).toEqual([15, 17]);
    expect(describeDraft(d, now)).toBe('Live streaming, hari ini jam 15.00–17.00');
  });
  it('"tolong masukkan ke agenda saya" confirms the pending draft', () => {
    const p = parseAgenda('Betul, kurang lebihnya seperti itu Gak ada waktu persiapan sebelum mulai Dan tolong masukkan ke agenda saya', now);
    expect(p.confirm).toBe(true);
  });
  it('reads a full one-shot event with date, range and description', () => {
    const p = parseAgenda('Tidak ada, kalau gitu buka aplikasi Google Calendar, tambahkan event streaming sore di tanggal 29 bulan 11 2026 di jam 15.00 sampai 17.00, keterangan live streaming sore.', now);
    expect(p.create).toBe(true);
    expect(p.title).toBe('streaming sore');
    expect(p.date).toEqual({ y: 2026, m: 11, d: 29 });
    expect(p.startMin).toBe(900);
    expect(p.durationMin).toBe(120);
    expect(p.note).toBe('live streaming sore');
  });
  it('understands evening and noon hours and other durations', () => {
    expect(parseAgenda('catat agenda rapat besok jam 7 malam', now).startMin).toBe(19 * 60);
    expect(parseAgenda('jadwalkan makan siang jam 1 siang', now).startMin).toBe(13 * 60);
    expect(parseAgenda('setengah jam aja', now).durationMin).toBe(30);
    expect(parseAgenda('90 menit', now).durationMin).toBe(90);
    expect(parseAgenda('catat agenda rapat besok jam 7 malam', now).date).toEqual({ y: 2026, m: 11, d: 30 });
  });
});
