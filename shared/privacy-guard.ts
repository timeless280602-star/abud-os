// RC32 (VIS-08): screen privacy. Before ABUD takes a screenshot or reads screen text, it lists the open window
// titles; if a password manager, banking app, authenticator or private-browsing window is open, the screen is
// not read at all (masking a region would need exact window positions, which the OS does not give reliably).

const BUILT_IN: [RegExp, string][] = [
  [/\b(?:1password|bitwarden|keepass(?:xc)?|lastpass|dashlane|enpass|nordpass|proton\s*pass|keeper)\b/i, 'pengelola kata sandi'],
  [/\b(?:keychain\s+access|akses\s+rantai\s+kunci|credential\s+manager|pengelola\s+kredensial)\b/i, 'penyimpanan kata sandi sistem'],
  [/\b(?:authenticator|authy|otp\s+auth|google\s+authenticator)\b/i, 'aplikasi kode OTP'],
  [/\b(?:klikbca|m-?bca|mybca|livin|brimo|bni\s+mobile|octo\s*(?:mobile|clicks)|jenius|blu\s+by\s+bca|internet\s+banking|ibanking|e-?banking|paypal|wise\.com|seabank|jago\b)/i, 'perbankan'],
  [/\b(?:inprivate|incognito|private\s+browsing|jendela\s+penyamaran|navigasi\s+pribadi|jendela\s+pribadi)\b/i, 'jendela browser pribadi'],
];

/** Owner's extra words (comma separated), e.g. "gaji, rekam medis". */
export function parseExtra(raw: string): string[] {
  return String(raw ?? '').split(/[,\n]/).map((s) => s.trim().toLowerCase()).filter((s) => s.length >= 3 && s.length <= 40).slice(0, 30);
}

export type SensitiveHit = { title: string; why: string };
export function sensitiveWindows(titles: string[], extra: string[] = []): SensitiveHit[] {
  const hits: SensitiveHit[] = [];
  for (const t of titles.slice(0, 200)) {
    const title = String(t ?? '').slice(0, 200);
    if (!title || /^ABUD\b/i.test(title)) continue;
    const b = BUILT_IN.find(([re]) => re.test(title));
    if (b) { hits.push({ title, why: b[1] }); continue; }
    const low = title.toLowerCase(), w = extra.find((x) => low.includes(x));
    if (w) hits.push({ title, why: `kata "${w}" dari daftar privasi kamu` });
  }
  return hits.slice(0, 5);
}

export function privacyRefusal(hits: SensitiveHit[]): string {
  return `Layar tidak dibaca karena ada jendela yang dilindungi terbuka: ${hits.map((h) => `${h.title.slice(0, 60)} (${h.why})`).join('; ')}. Tutup atau minimalkan dulu, lalu minta lagi. Daftar ini bisa diatur di Pengaturan → Layar & Ketik.`;
}
