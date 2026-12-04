import { useEffect, useMemo, useState } from 'react';
import type { API } from '../shared/contracts';
import checklist from '../docs/final/DAFTAR_TES_AKHIR_BARA.md?raw';
import { forPlatform, nextStep, parseChecklist, progress, type StepStatus, type TestResults, type TestSection, type TestStep } from '../shared/final-test';

const os = /Mac/i.test(navigator.userAgent) ? 'darwin' : /Windows/i.test(navigator.userAgent) ? 'win32' : 'other';
const LABEL: Record<StepStatus, string> = { ok: 'Berhasil', fail: 'Gagal', skip: 'Lewati' };

/** RC35: Asisten Uji Akhir. The owner's final test list as steps with Berhasil / Gagal / Lewati and a one-click problem report. */
export function FinalTestPanel({ api, onNotice }: { api: API; onNotice: (s: string) => void }) {
  const sections = useMemo(() => forPlatform(parseChecklist(checklist), os), []);
  const [results, setResults] = useState<TestResults>({});
  const [open, setOpen] = useState<string>();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => { void api.call<TestResults>('finalTestGet').then(setResults).catch(() => undefined); }, [api]);
  const prog = progress(sections, results);
  const next = nextStep(sections, results);

  const answer = async (section: TestSection, step: TestStep, status: StepStatus | null) => {
    setBusy(true);
    try {
      const r = await api.call<TestResults>('finalTestSet', { id: step.id, result: status ? { status, note: status === 'fail' ? note.trim() : '', at: new Date().toISOString(), text: step.text, section: section.title } : null });
      setResults(r); setNote('');
      if (status === 'fail') onNotice('Dicatat sebagai gagal. Buat "Laporan Masalah" setelah selesai supaya log ikut tersimpan.');
    } catch (e) { onNotice(String((e as Error)?.message ?? e)); } finally { setBusy(false); }
  };
  const report = async () => {
    setBusy(true);
    try { const r = await api.call<{ path: string }>('problemReport'); onNotice('Laporan Masalah disimpan: ' + r.path + '. Kirim file ini ke Claude (tanpa API key di dalamnya).'); }
    catch (e) { onNotice(String((e as Error)?.message ?? e)); } finally { setBusy(false); }
  };
  const reset = async () => {
    if (!window.confirm('Hapus semua jawaban uji akhir dan mulai dari awal?')) return;
    setBusy(true); try { setResults(await api.call<TestResults>('finalTestReset')); } finally { setBusy(false); }
  };

  const stepCard = (section: TestSection, step: TestStep, current: boolean) => {
    const r = results[step.id];
    return (
      <li key={step.id} className={'final-step' + (current ? ' current' : '') + (r ? ' ' + r.status : '')}>
        <p>{step.platform !== 'all' && <span className="tag">{step.platform === 'mac' ? 'Mac' : 'Windows'}</span>}{step.text}</p>
        {r && <small>{LABEL[r.status]}{r.note ? ' · ' + r.note : ''}</small>}
        {current && <textarea placeholder="Kalau gagal: tulis singkat apa yang terjadi (opsional)" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />}
        <div className="data-actions">
          <button disabled={busy} onClick={() => void answer(section, step, 'ok')}>Berhasil</button>
          <button disabled={busy} onClick={() => void answer(section, step, 'fail')}>Gagal</button>
          <button disabled={busy} onClick={() => void answer(section, step, 'skip')}>Lewati</button>
          {r && <button disabled={busy} onClick={() => void answer(section, step, null)}>Ulangi</button>}
        </div>
      </li>
    );
  };

  return (
    <div className="safe-update final-test">
      <h3>Asisten Uji Akhir</h3>
      <p className="help">Daftar uji akhir untuk {os === 'darwin' ? 'Mac' : os === 'win32' ? 'Windows' : 'perangkat ini'}, satu langkah demi satu. Jawaban tersimpan di komputer ini. Kalau ada yang gagal, tekan "Buat Laporan Masalah": log dan info sistem dikumpulkan ke satu file tanpa API key, token, email, atau nomor HP.</p>
      <div className="final-progress" role="progressbar" aria-valuenow={prog.percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: prog.percent + '%' }} /></div>
      <p><strong>{prog.percent}%</strong> · Berhasil {prog.ok} · Gagal {prog.fail} · Dilewati {prog.skip} · Sisa {prog.left} dari {prog.total}</p>
      {next ? (
        <div className="final-next">
          <h4>{next.section.title}{next.step.group ? ' · ' + next.step.group : ''}</h4>
          <ul>{stepCard(next.section, next.step, true)}</ul>
        </div>
      ) : <p className="success">Semua langkah sudah dijawab. Terima kasih!</p>}
      <div className="data-actions">
        <button disabled={busy} onClick={() => void report()}>Buat Laporan Masalah</button>
        <button disabled={busy} onClick={() => setShowAll((v) => !v)}>{showAll ? 'Sembunyikan daftar' : 'Lihat semua langkah'}</button>
        <button disabled={busy} onClick={() => void reset()}>Mulai ulang</button>
      </div>
      {showAll && sections.map((s) => {
        const p = progress([s], results);
        return (
          <details key={s.id} open={open === s.id} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) setOpen(s.id); }}>
            <summary>{s.title} <small>({p.ok + p.fail + p.skip}/{p.total}{p.fail ? ', ' + p.fail + ' gagal' : ''})</small></summary>
            <ul>{s.steps.map((t) => stepCard(s, t, false))}</ul>
          </details>
        );
      })}
    </div>
  );
}
