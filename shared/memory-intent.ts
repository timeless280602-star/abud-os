/**
 * Long-term memory from natural speech: "ingat ya, aku alergi udang", "nama saya Bara",
 * "apa yang kamu ingat tentang aku?", "lupakan soal alergi". Parsing is local. Stored facts are the
 * owner's own statements; reminders ("ingetin gue jam 8") are not memory and are left alone.
 */
export type MemoryIntent = { kind: 'remember'; fact: string; auto: boolean } | { kind: 'recall'; query: string } | { kind: 'forget'; query: string };

const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/^[,:\s]+|[\s.!?,]+$/g, '').trim();
const lead = /^(?:(?:oke|ok|nah|eh|bud|abud|ya|iya|tolong|please|coba)[,.!\s]+){0,4}/i;

const AUTO: RegExp[] = [
  /^(?:nama\s+(?:saya|aku|gue|gw|ku)\s+(?:adalah\s+)?[\p{L} .'-]{2,40})$/iu,
  /^(?:panggil\s+(?:saya|aku|gue|gw)\s+[\p{L} .'-]{2,30})$/iu,
  /^(?:(?:saya|aku|gue|gw)\s+(?:tinggal|kerja|bekerja|kuliah|sekolah|domisili)\s+di\s+.{2,80})$/iu,
  /^(?:(?:saya|aku|gue|gw)\s+(?:alergi|vegetarian|vegan|suka banget|gak suka|nggak suka|tidak suka|benci|lebih suka|hobi(?:nya)?)\b.{0,100})$/iu,
  /^(?:(?:ulang tahun|ultah|tanggal lahir)\s+(?:saya|aku|gue|gw|ku)\s+.{2,40})$/iu,
  /^(?:(?:istri|suami|anak|pacar|ibu|ayah|bos|adik|kakak)\s+(?:saya|aku|gue|gw|ku)\s+(?:namanya|bernama|adalah)\s+.{2,60})$/iu,
  /^(?:my name is .{2,40}|call me .{2,30}|i(?:'m| am) allergic to .{2,60}|i live in .{2,60}|i work (?:at|in|as) .{2,60})$/i,
];

export function memoryIntent(raw: string): MemoryIntent | undefined {
  const t = String(raw ?? '').trim().replace(lead, '');
  if (!t || t.length > 300) return;
  // Reminders and alarms belong to the scheduler.
  if (/\b(?:ingatkan|ingetin|ingatin|remind me|alarm|pengingat|jam\s+\d|pukul\s+\d)\b/i.test(t)) return;
  let m = /^(?:ingat(?:lah)?|inget|remember|catat\s+di\s+memori|simpan\s+di\s+memori|simpan\s+ke\s+memori)(?:\s+(?:ya|yah|ini|baik-baik|selalu))?\s*(?:,|:|\s+bahwa|\s+kalau|\s+kalo|\s+that)\s*(.{3,240})$/i.exec(t);
  if (m) return { kind: 'remember', fact: tidy(m[1]), auto: false };
  m = /^(?:apa\s+(?:(?:aja|saja)\s+)?yang\s+(?:kamu|lo|lu|abud|anda)\s+(?:ingat|inget|tahu|tau)\s+(?:tentang|soal|dari)\s+(?:aku|saya|gue|gw)|(?:kamu|lo|lu)\s+(?:ingat|inget)\s+(?:apa\s+(?:aja|saja)\s+)?(?:tentang|soal)\s+(?:aku|saya|gue|gw)|what do you (?:remember|know) about me|tampilkan memori(?:\s+(?:saya|gue|aku))?)\??$/i.exec(t);
  if (m) return { kind: 'recall', query: '' };
  m = /^(?:(?:kamu|lo|lu)\s+(?:masih\s+)?(?:ingat|inget)\s+(?:gak|nggak|ga|tidak|enggak)?\s*(.{2,80}?)(?:\s+(?:gak|nggak|ga|tidak))?|(?:do you remember)\s+(.{2,80}))\??$/i.exec(t);
  if (m) return { kind: 'recall', query: tidy(m[1] ?? m[2] ?? '') };
  m = /^(?:lupakan|lupain|hapus\s+(?:dari\s+)?memori|forget)\s+(?:soal|tentang|bahwa|kalau|about|that)?\s*(.{2,120})$/i.exec(t);
  if (m) return { kind: 'forget', query: tidy(m[1]) };
  const plain = tidy(t);
  if (AUTO.some((re) => re.test(plain))) return { kind: 'remember', fact: plain, auto: true };
  return;
}

const STOP = new Set(['saya', 'aku', 'gue', 'gw', 'ku', 'my', 'i', 'am', 'is', 'adalah', 'yang', 'itu', 'ini', 'bahwa', 'ya', 'di', 'ke', 'dan', 'the']);
/** A short, valid topic key for a fact ("nama saya Bara" → "nama bara"). */
export function factKey(fact: string): string {
  if (/^(?:nama\s+(?:saya|aku|gue|gw|ku)|my name is)\b/i.test(fact)) return 'nama';
  if (/^(?:panggil\s+(?:saya|aku|gue|gw)|call me)\b/i.test(fact)) return 'panggilan';
  const words = fact.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const kept = words.filter((w) => !STOP.has(w)).slice(0, 4);
  const key = (kept.length ? kept : words.slice(0, 4)).join(' ').slice(0, 48).trim();
  return key.length >= 2 ? key : 'catatan ' + Date.now().toString(36);
}

/** Facts that describe who the owner is go to every conversation; others only when relevant. */
export const identityFact = (key: string) => /^(?:nama|panggil|call|my name|ulang tahun|ultah|tanggal lahir|alergi|allergic|tinggal|kerja|bekerja|live|work)\b/.test(key);
