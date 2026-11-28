/**
 * Natural, structured presentation of Google Workspace results.
 *
 * Converts raw API payloads into (a) the text shown in the workspace panel and
 * (b) structured `ContextItem`s registered in the Context Hub, so follow-ups use
 * the *real* message/event/file ids. Raw JSON is only shown in diagnostic mode.
 */
import { decodeGoogleText, type WorkspaceInput } from '../google-workspace';
import type { ContextItem, ContextKind } from '../../shared/intel/context-hub';

export interface Formatted { kind: ContextKind; source: string; text: string; items: ContextItem[] }

const clean = (s: unknown, max: number) => decodeGoogleText(String(s ?? ''))
  .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f‪-‮⁦-⁩]/g, ' ')
  .replace(/[ \t]+/g, ' ').trim().slice(0, max);
const header = (headers: { name?: string; value?: string }[] | undefined, name: string) =>
  clean(headers?.find((h) => String(h.name).toLowerCase() === name)?.value, 300);
const senderName = (from: string) => (/^"?([^"<]{1,80})"?\s*</.exec(from)?.[1] ?? from).trim();

function when(v: { dateTime?: string; date?: string } | undefined): string {
  const raw = v?.dateTime ?? v?.date;
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return clean(raw, 40);
  return v?.dateTime
    ? d.toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
    : d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }) + ' (seharian)';
}

export function formatGoogle(input: WorkspaceInput, value: unknown, diagnostic = false): Formatted {
  const v = (value ?? {}) as Record<string, any>;
  const op = input.operation;
  const raw = () => (diagnostic ? '\n\n[diagnostik]\n' + JSON.stringify(value, null, 2).slice(0, 6000) : '');
  switch (op) {
    case 'gmailList': {
      const msgs: any[] = Array.isArray(v.messages) ? v.messages.slice(0, 10) : [];
      if (!msgs.length) return { kind: 'email-list', source: 'gmail.list', text: 'Tidak ada email yang cocok dengan pencarian ini.' + raw(), items: [] };
      const items: ContextItem[] = msgs.map((m, i) => {
        const from = header(m.headers, 'from');
        const labels: string[] = Array.isArray(m.labelIds) ? m.labelIds : [];
        return {
          ordinal: i + 1, ref: clean(m.id, 256), title: header(m.headers, 'subject') || '(tanpa subjek)',
          subtitle: from ? senderName(from) : 'Pengirim tidak tersedia', snippet: clean(m.snippet, 400),
          meta: { from, date: header(m.headers, 'date'), important: labels.includes('IMPORTANT'), unread: labels.includes('UNREAD') },
        };
      });
      const rows = items.map((it) => `${it.ordinal}. ${it.title}\n   Dari: ${it.subtitle}${it.meta?.date ? ' · ' + shortDate(String(it.meta.date)) : ''}${it.snippet ? '\n   ' + it.snippet : ''}`);
      const filter = /\bnewer_than:1d\b/.test(input.query ?? '') ? '\nFilter: 24 jam terakhir.' : '';
      return { kind: 'email-list', source: 'gmail.list', items, text: `${items.length} email terbaru${input.query && input.query !== 'in:inbox' ? ' (' + input.query.replace('in:inbox', '').trim() + ')' : ''}:\n\n${rows.join('\n\n')}${v.more ? '\n\nMasih ada email lain.' : ''}${filter}\n\nKatakan "bacakan yang pertama", "yang penting mana?", atau "ringkas semuanya".` + raw() };
    }
    case 'gmailRead': {
      const headers = Array.isArray(v.headers) ? v.headers : [];
      const subject = header(headers, 'subject') || '(tanpa subjek)';
      const from = header(headers, 'from');
      const body = clean(v.text, 24000).replace(/ {2,}/g, ' ');
      const note = clean(v.note, 200);
      return { kind: 'email', source: 'gmail.read', items: [{ ordinal: 1, ref: clean(v.id, 256), title: subject, subtitle: from ? senderName(from) : undefined, snippet: body.slice(0, 1200), meta: { from, date: header(headers, 'date'), partial: /snippet/i.test(note) } }],
        text: `${subject}\nDari: ${from || '-'}${header(headers, 'date') ? '\nTanggal: ' + header(headers, 'date') : ''}\n\n${body || '(isi kosong)'}${note ? '\n\nCatatan: ' + note : ''}` + raw() };
    }
    case 'calendarList': {
      const list: any[] = Array.isArray(v.items) ? v.items.slice(0, 30) : [];
      const label = input.query === 'today' ? 'hari ini' : input.query === 'tomorrow' ? 'besok' : 'mendatang';
      if (!list.length) return { kind: 'calendar', source: 'calendar.list', items: [], text: `Tidak ada agenda ${label}.` + raw() };
      const items = list.map((e, i) => ({ ordinal: i + 1, ref: clean(e.id, 256), title: clean(e.summary, 200) || '(tanpa judul)', subtitle: when(e.start), url: typeof e.htmlLink === 'string' ? e.htmlLink : undefined, meta: { end: when(e.end) } }));
      return { kind: 'calendar', source: 'calendar.list', items, text: `Agenda ${label} (${items.length}):\n\n` + items.map((e) => `${e.ordinal}. ${e.subtitle} — ${e.title}`).join('\n') + raw() };
    }
    case 'driveList': {
      const files: any[] = Array.isArray(v.files) ? v.files.slice(0, 30) : [];
      const items = files.map((f, i) => ({ ordinal: i + 1, ref: clean(f.id, 256), title: clean(f.name, 200), subtitle: mimeLabel(String(f.mimeType ?? '')), url: typeof f.webViewLink === 'string' ? f.webViewLink : undefined, meta: { modified: clean(f.modifiedTime, 40) } }));
      return { kind: 'drive', source: 'drive.list', items, text: (items.length ? `File Drive yang dibuat/dibuka lewat ABUD (${items.length}):\n\n` + items.map((f) => `${f.ordinal}. ${f.title} · ${f.subtitle}`).join('\n') : 'Belum ada file Drive yang dapat diakses ABUD.') + '\n\nCatatan: izin drive.file hanya mencakup file yang dibuat atau dibuka lewat ABUD, bukan seluruh Drive.' + raw() };
    }
    case 'tasksList': {
      const list: any[] = Array.isArray(v.items) ? v.items.slice(0, 30) : [];
      const items = list.map((t, i) => ({ ordinal: i + 1, ref: clean(t.id, 256), title: clean(t.title, 200) || '(tanpa judul)', snippet: clean(t.notes, 300) || undefined, subtitle: t.due ? 'Tenggat ' + when({ date: String(t.due).slice(0, 10) }) : undefined }));
      return { kind: 'tasks', source: 'tasks.list', items, text: (items.length ? `Tugas (${items.length}):\n\n` + items.map((t) => `${t.ordinal}. ${t.title}${t.subtitle ? ' · ' + t.subtitle : ''}`).join('\n') : 'Tidak ada tugas aktif.') + raw() };
    }
    case 'contactsList': {
      const list: any[] = Array.isArray(v.connections) ? v.connections.slice(0, 30) : [];
      const items = list.map((c, i) => ({ ordinal: i + 1, title: clean(c.names?.[0]?.displayName, 120) || '(tanpa nama)', subtitle: clean(c.emailAddresses?.[0]?.value, 200) || undefined, meta: { phone: clean(c.phoneNumbers?.[0]?.value, 40) } }));
      return { kind: 'contacts', source: 'contacts.list', items, text: (items.length ? `Kontak (${items.length}):\n\n` + items.map((c) => `${c.ordinal}. ${c.title}${c.subtitle ? ' · ' + c.subtitle : ''}${c.meta.phone ? ' · ' + c.meta.phone : ''}`).join('\n') : 'Tidak ada kontak.') + raw() };
    }
    case 'youtubeList': {
      const list: any[] = Array.isArray(v.items) ? v.items.slice(0, 10) : [];
      const items = list.map((c, i) => ({ ordinal: i + 1, ref: clean(c.id, 128), title: clean(c.snippet?.title, 200), snippet: clean(c.snippet?.description, 400), meta: { subscribers: Number(c.statistics?.subscriberCount ?? 0), views: Number(c.statistics?.viewCount ?? 0), videos: Number(c.statistics?.videoCount ?? 0) } }));
      return { kind: 'youtube', source: 'youtube.channels', items, text: (items.length ? items.map((c) => `${c.title}\nSubscriber: ${fmt(c.meta.subscribers)} · Views: ${fmt(c.meta.views)} · Video: ${fmt(c.meta.videos)}${c.snippet ? '\n' + c.snippet : ''}`).join('\n\n') : 'Tidak ada channel YouTube pada akun ini.') + raw() };
    }
    case 'docsCreate': return created('document', 'docs.create', 'Google Docs dibuat', clean(v.title ?? input.title, 200), v.documentId ? `https://docs.google.com/document/d/${encodeURIComponent(v.documentId)}/edit` : undefined, v.contentWritten === false ? 'Isi belum ditulis.' : undefined, raw());
    case 'sheetsCreate': return created('document', 'sheets.create', 'Google Sheets dibuat', clean(input.title, 200), typeof v.spreadsheetUrl === 'string' ? v.spreadsheetUrl : undefined, undefined, raw());
    case 'slidesCreate': return created('document', 'slides.create', 'Google Slides dibuat', clean(input.title, 200), v.presentationId ? `https://docs.google.com/presentation/d/${encodeURIComponent(v.presentationId)}/edit` : undefined, undefined, raw());
    case 'meetCreate': return created('report', 'meet.create', 'Ruang Google Meet dibuat', clean(v.meetingCode ?? v.name, 120), typeof v.meetingUri === 'string' ? v.meetingUri : undefined, undefined, raw());
    case 'tasksCreate': return created('tasks', 'tasks.create', 'Tugas ditambahkan ke Google Tasks', clean(v.title ?? input.title, 200), undefined, undefined, raw());
    case 'gmailDraft': return created('email', 'gmail.draft', 'Draft email tersimpan di Gmail (belum dikirim)', clean(input.title, 200), undefined, 'Kepada: ' + clean(input.to, 254), raw());
    case 'gmailSend': return created('email', 'gmail.send', 'Email terkirim', clean(input.title, 200), undefined, 'Kepada: ' + clean(input.to, 254), raw());
    default: return { kind: 'report', source: 'google.' + op, items: [], text: 'Operasi selesai.' + raw() };
  }
}

function created(kind: ContextKind, source: string, headline: string, title: string, url?: string, extra?: string, raw = ''): Formatted {
  return { kind, source, items: [{ ordinal: 1, title, url }], text: `${headline}: ${title || '(tanpa judul)'}${extra ? '\n' + extra : ''}${url ? '\n' + url : ''}` + raw };
}
const fmt = (n: number) => (Number.isFinite(n) ? n.toLocaleString('id-ID') : '-');
function shortDate(s: string) { const d = new Date(s); return Number.isNaN(d.getTime()) ? s.slice(0, 25) : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }); }
function mimeLabel(m: string) {
  if (m.includes('document')) return 'Docs'; if (m.includes('spreadsheet')) return 'Sheets'; if (m.includes('presentation')) return 'Slides';
  if (m.includes('folder')) return 'Folder'; if (m.includes('pdf')) return 'PDF'; if (m.startsWith('image/')) return 'Gambar'; return 'File';
}
