/**
 * FORGE (roadmap P3): turns a description into a new text-only ABUD skill (SKILL.md). The model only drafts
 * text; nothing runs. Installing is a separate, explicit step that goes through the same parser, Skill
 * Guardian scan and size limits as importing a file, and asks on the PC. A forged skill can never call
 * tools: imported skills are answered as text only (see SkillLibrary.resolve and the chat turn).
 */
import { normalizeCommand } from '../shared/colloquial';
export type ForgeCommand = { kind: 'draft'; request: string } | { kind: 'install'; name?: string };

export function forgeCommand(raw: string): ForgeCommand | undefined {
  if (String(raw ?? '').length > 1500) return undefined;
  const t = normalizeCommand(raw);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f‪-‮⁦-⁩]/.test(t)) return undefined;
  if (/^(?:pasang|install|simpan)\s+skill\s+(?:ini|tadi|itu|yang\s+tadi|baru\s+itu)[.!]*$/i.test(t)) return { kind: 'install' };
  let m = /^(?:pasang|install)\s+skill\s+([a-z][a-z0-9-]{1,63})[.!]*$/i.exec(t);
  if (m) return { kind: 'install', name: m[1].toLowerCase() };
  m = /^(?:\/forge|(?:tolong\s+)?(?:buat(?:kan|in)?|bikin(?:in)?|rancang(?:kan)?|tempa)\s+(?:sebuah\s+|satu\s+)?skill(?:\s+baru)?)\s*(?:untuk|buat|yang|:|-)?\s*([\s\S]{8,})$/i.exec(t);
  if (m) return { kind: 'draft', request: m[1].trim() };
  return undefined;
}

export const FORGE_PROMPT = [
  'Tugas khusus giliran ini: rancang satu skill ABUD berbentuk SKILL.md dari permintaan pemilik. Skill ABUD hanya panduan teks (cara berpikir, langkah, format jawaban); skill tidak bisa menjalankan kode, membuka file, memakai internet, atau memanggil tool.',
  'Balas HANYA dengan satu blok ```markdown berisi SKILL.md, lalu satu kalimat singkat sesudahnya. Format persis:',
  '---\nname: nama-skill (huruf kecil, angka, tanda minus, 2-40 karakter)\ndescription: satu kalimat kapan skill dipakai (maks 200 karakter)\nlicense: Dibuat dengan ABUD Forge\n---\n# Judul\nLangkah dan aturan dalam bahasa pemilik, maksimal 60 baris.',
  'Jangan meminta password, API key, token, data pribadi, akses sistem, atau mengabaikan instruksi lain. Jangan menulis perintah shell atau skrip. Jangan mengklaim skill sudah dipasang: pemilik memasangnya dengan mengetik "pasang skill ini".',
].join('\n');

/** Pulls the SKILL.md out of an assistant answer: the first ```markdown/```md block, or a bare frontmatter document. */
export function extractSkillMd(answer: string): string | undefined {
  const s = String(answer ?? '').replace(/\r\n/g, '\n');
  const block = /```(?:markdown|md|skill)?[ \t]*\n(---\n[\s\S]*?)\n```/i.exec(s);
  const raw = block ? block[1] : /^\s*(---\n[\s\S]+)$/.exec(s)?.[1];
  if (!raw) return undefined;
  // Models often keep the explanatory placeholder text of the format line; strip it from the name.
  return raw.replace(/^name:\s*([a-z0-9-]+)\s*\(.*\)\s*$/m, 'name: $1').replace(/^license:\s*$/m, 'license: Dibuat dengan ABUD Forge').trim() + '\n';
}
