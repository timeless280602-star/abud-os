import { describe, it, expect } from 'vitest';
import { jobCommand, jobQueries, jobReport, JOB_SITES } from '../electron/job-search';

describe('job search', () => {
  it('extracts role, location and filters from casual Indonesian', () => {
    expect(jobCommand('bud cariin lowongan data analyst di jakarta dong, yang remote juga boleh')).toEqual({ role: 'data analyst', location: 'jakarta', extras: ['remote'] });
    expect(jobCommand('ada loker admin gudang di bekasi gak')).toEqual({ role: 'admin gudang', location: 'bekasi', extras: [] });
    expect(jobCommand('gw mau cari kerja sebagai barista di bandung terus kirimin ke hp')).toMatchObject({ role: 'barista', location: 'bandung' });
    expect(jobCommand('info magang ui ux designer')).toEqual({ role: 'ui ux designer', extras: ['magang'] });
    expect(jobCommand('cari kerjaan fresh graduate di surabaya')).toMatchObject({ location: 'surabaya', extras: ['fresh graduate'] });
  });

  it('asks for the role when missing and ignores non-requests', () => {
    expect(jobCommand('cariin lowongan')).toEqual({ role: '', extras: [], location: undefined });
    for (const t of ['apa itu lowongan kerja', 'jangan cari lowongan dulu', 'cari file kerja di folder dokumen', 'lowongan https://glints.com/x'])
      expect(jobCommand(t)).toBeUndefined();
  });

  it('builds one general query plus site-scoped queries', () => {
    const q = jobQueries({ role: 'data analyst', location: 'jakarta', extras: ['remote'] });
    expect(q[0]).toEqual({ query: 'lowongan data analyst remote jakarta' });
    expect(q.slice(1).map((x) => x.scope)).toEqual([...JOB_SITES]);
    expect(q[1].query).toBe('lowongan data analyst remote jakarta site:glints.com');
  });

  it('groups results by site, removes duplicates and closed postings, and stays honest', () => {
    const r = jobReport({ role: 'barista', location: 'bandung', extras: [] }, [
      { title: 'Lowongan Barista Bandung - Jobstreet', url: 'https://id.jobstreet.com/id/barista-jobs/in-Bandung', snippet: 'Temukan 120 pekerjaan barista' },
      { title: 'Lowongan Barista Bandung - Jobstreet', url: 'https://id.jobstreet.com/id/barista-jobs/in-Bandung?ref=x', snippet: '' },
      { title: 'Barista (Closed) - Kopi X', url: 'https://glints.com/id/opportunities/jobs/1', snippet: '' },
      { title: 'Barista - Kopi Y', url: 'https://glints.com/id/opportunities/jobs/2', snippet: '' },
    ], ['id.linkedin.com']);
    expect(r.links.map((x) => x.url)).toEqual(['https://id.jobstreet.com/id/barista-jobs/in-Bandung', 'https://glints.com/id/opportunities/jobs/2']);
    expect(r.text).toMatch(/sekitar 120 lowongan/);
    expect(r.text).toMatch(/belum dibuka satu per satu/);
    expect(r.text).toMatch(/tidak melamar otomatis/);
    expect(jobReport({ role: 'x', extras: [] }, [], ['umum']).text).toMatch(/Belum ketemu/);
  });
});
