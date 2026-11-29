import { describe, expect, it } from 'vitest';
import { maskSensitive } from '../shared/ocr-mask';

describe('screen text masking', () => {
  it('masks labelled secrets and OTPs', () => {
    const r = maskSensitive('Email login\nPassword: hunter2!\nKode OTP 482913 berlaku 5 menit\nPIN: 1234');
    expect(r.text).not.toMatch(/hunter2|482913|1234/);
    expect(r.text).toContain('Password: [disamarkan]');
    expect(r.kinds).toContain('rahasia');
    expect(r.masked).toBe(3);
  });
  it('masks a Luhn-valid card number but keeps the last four digits', () => {
    const r = maskSensitive('Kartu 4111 1111 1111 1111 exp 12/29');
    expect(r.text).toContain('[kartu ••••1111]');
    expect(r.text).not.toContain('4111 1111');
  });
  it('masks a 16-digit NIK and bank accounts', () => {
    const r = maskSensitive('NIK 3201234567890123\nNo. Rek: 1234 5678 90');
    expect(r.text).not.toMatch(/3201234567890123|5678/);
    expect(r.kinds).toEqual(expect.arrayContaining(['nik', 'rekening']));
  });
  it('masks API keys, JWTs, e-mail and phone numbers', () => {
    const r = maskSensitive('key sk-abc123def456ghi789 jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U mail budi.santoso@gmail.com hp 0812-3456-7890');
    expect(r.text).not.toMatch(/sk-abc|eyJhbGci|budi\.santoso|3456/);
    expect(r.text).toContain('[email]@gmail.com');
    expect(r.text).toContain('[telepon ••90]');
  });
  it('leaves ordinary screen text alone', () => {
    const plain = 'Error: Cannot find module "react" at line 42\nTotal 2024 transaksi, 15% naik. Rapat jam 14:30.';
    expect(maskSensitive(plain)).toEqual({ text: plain, masked: 0, kinds: [] });
  });
});
