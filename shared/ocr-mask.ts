/**
 * Vision masking (roadmap P2.1): text read from the screen is masked before it is stored or sent to
 * any model, so a password, OTP, card number, NIK, token or e-mail visible on screen does not leave
 * the device. Conservative on purpose: it masks what looks sensitive and says how much it masked.
 */
export type MaskKind = 'kartu' | 'nik' | 'rekening' | 'rahasia' | 'token' | 'email' | 'telepon';
export interface Masked { text: string; masked: number; kinds: MaskKind[] }

const luhn = (digits: string) => {
  let sum = 0, alt = false;
  for (let i = digits.length - 1; i >= 0; i--) { let d = digits.charCodeAt(i) - 48; if (alt) { d *= 2; if (d > 9) d -= 9; } sum += d; alt = !alt; }
  return sum % 10 === 0;
};
const SECRET_LABEL = /\b(password|passwd|kata\s*sandi|sandi|pin|otp|kode\s*(?:otp|verifikasi|keamanan|akses)|verification\s*code|security\s*code|cvv|cvc|api[\s_-]*key|secret|token|private\s*key|seed\s*phrase|recovery\s*phrase)\b(\s*[:=]\s*|\s+(?:adalah|is)\s+|\s+)(\S[^\n]{0,80})/gi;
const ACCOUNT_LABEL = /\b(no\.?\s*rek(?:ening)?|nomor\s*rekening|rekening|account\s*(?:no\.?|number)|iban)\b(\s*[:.]?\s*)([0-9][0-9 .-]{7,30}[0-9])/gi;

export function maskSensitive(input: string): Masked {
  let text = String(input ?? '');
  const kinds = new Set<MaskKind>(); let masked = 0;
  const hit = (k: MaskKind) => { kinds.add(k); masked++; };
  // Labelled values first: "Password: hunter2", "OTP 482913", "No. Rek 1234 5678 90".
  text = text.replace(SECRET_LABEL, (_m, label: string, sep: string) => { hit('rahasia'); return `${label}${sep}[disamarkan]`; });
  text = text.replace(ACCOUNT_LABEL, (_m, label: string, sep: string) => { hit('rekening'); return `${label}${sep}[nomor rekening disamarkan]`; });
  // Card numbers (13–19 digits, spaces or dashes allowed) that pass the Luhn check.
  text = text.replace(/\b\d(?:[ -]?\d){12,18}\b/g, (m) => {
    const d = m.replace(/\D/g, '');
    if (d.length >= 13 && d.length <= 19 && luhn(d)) { hit('kartu'); return `[kartu ••••${d.slice(-4)}]`; }
    if (d.length === 16) { hit('nik'); return '[NIK/nomor 16 digit disamarkan]'; }
    return m;
  });
  // Long opaque tokens: API keys, JWTs, hex secrets.
  text = text.replace(/\b(?:sk|pk|gsk|ghp|gho|xox[abp]|AKIA)[-_A-Za-z0-9]{12,}\b|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b|\b[a-f0-9]{32,}\b|\b(?=[A-Za-z0-9+/_-]{40,}\b)(?=[^\s]*\d)(?=[^\s]*[A-Z])(?=[^\s]*[a-z])[A-Za-z0-9+/_-]{40,}\b/g, () => { hit('token'); return '[token disamarkan]'; });
  // E-mail: keep the domain so "dari bank@x" stays useful, hide the person.
  text = text.replace(/\b[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g, (_m, domain: string) => { hit('email'); return `[email]@${domain}`; });
  // Indonesian and international phone numbers.
  text = text.replace(/(?:\+62|\b62|\b0)8\d(?:[ -]?\d){7,11}\b/g, (m) => { hit('telepon'); return `[telepon ••${m.replace(/\D/g, '').slice(-2)}]`; });
  return { text, masked, kinds: [...kinds] };
}
