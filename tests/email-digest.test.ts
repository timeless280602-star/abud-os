import { describe, expect, it } from 'vitest';
import { emailDigestCommand, formatDigest, rankEmails } from '../shared/email-digest';

describe('email digest', () => {
  it('understands natural inbox requests, including the long one from the field', () => {
    expect(emailDigestCommand('kamu bisa cek gak email terbaru saya 5 email terbaru dan cek yang paling penting itu apa aja yang butuh untuk saya cek')).toEqual({ count: 5, query: 'in:inbox' });
    expect(emailDigestCommand('ada email penting hari ini?')).toEqual({ count: 5, query: 'in:inbox is:important newer_than:1d' });
    expect(emailDigestCommand('bud, ringkasin 3 email yang belum dibaca')).toEqual({ count: 3, query: 'in:inbox is:unread' });
    expect(emailDigestCommand('cek inbox gue dong')?.count).toBe(5);
    expect(emailDigestCommand('cek 20 email terbaru')?.count).toBe(5);
  });
  it('leaves writing and general questions alone', () => {
    expect(emailDigestCommand('kirim email ke budi soal rapat')).toBeUndefined();
    expect(emailDigestCommand('bikinin draft email lamaran kerja')).toBeUndefined();
    expect(emailDigestCommand('apa itu email')).toBeUndefined();
    expect(emailDigestCommand('cek cuaca jakarta')).toBeUndefined();
  });
  it('ranks what needs attention and flags promotions', () => {
    const msg = (subject: string, from: string, labelIds: string[] = [], snippet = '') => ({ id: subject.slice(0, 4), headers: [{ name: 'Subject', value: subject }, { name: 'From', value: from }], snippet, labelIds });
    const ranked = rankEmails([
      msg('Flash sale 12.12 diskon 70%', 'Toko <promo@toko.id>', ['CATEGORY_PROMOTIONS']),
      msg('Tagihan kartu kredit jatuh tempo besok', 'Bank <tagihan@bank.co.id>', ['UNREAD']),
      msg('Undangan wawancara kerja', 'HR PT Maju <hr@maju.co.id>', ['IMPORTANT', 'UNREAD']),
      msg('Halo, apa kabar?', 'Andi <andi@gmail.com>'),
    ]);
    const out = formatDigest(ranked, 5);
    expect(out).toMatch(/^4 email terbaru \(yang ada baru 4\)/);
    const check = out.split('Yang sebaiknya kamu cek dulu:')[1].split('\n\n')[0];
    expect(check).toMatch(/wawancara/);
    expect(check).toMatch(/Tagihan/);
    expect(check).not.toMatch(/Flash sale|apa kabar/);
    expect(out).toMatch(/Bisa dilewati: Flash sale/);
    expect(check.indexOf('wawancara')).toBeLessThan(check.indexOf('Tagihan'));
  });
});
