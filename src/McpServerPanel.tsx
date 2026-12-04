import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';

type Status = { enabled: boolean; running: boolean; error: string; url: string; calls: number; config: { claudeCode: string; json: string; claudeDesktop: string } | null };

/** RC31 (SKL-08): turn ABUD's local MCP server on/off and copy the client config. */
export function McpServerPanel({ api, onNotice }: { api: API; onNotice: (s: string) => void }) {
  const [s, setS] = useState<Status>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { void api.call<Status>('mcpStatus').then(setS).catch(() => undefined); }, [api]);
  const run = async (f: () => Promise<Status>) => { setBusy(true); try { setS(await f()); } catch (e) { onNotice(String((e as Error)?.message ?? e)); } finally { setBusy(false); } };
  const copy = (t: string) => void navigator.clipboard.writeText(t).then(() => onNotice('Disalin. Token ini rahasia: jangan dibagikan.'));
  return (
    <div className="safe-update mcp-server">
      <h3>ABUD untuk aplikasi AI lain (MCP)</h3>
      <p className="help">Aplikasi AI di komputer ini (Claude Desktop, Claude Code, Cursor, VS Code) bisa bertanya ke ABUD, mencari dan membuat catatan, dan mengatur pengingat. Hanya dari komputer ini, wajib token. Aksi berisiko tetap minta persetujuanmu di ABUD.</p>
      <label className="checkbox"><input type="checkbox" disabled={busy} checked={!!s?.enabled} onChange={(e) => void run(() => api.call<Status>('mcpSet', e.target.checked))} /> Nyalakan server MCP ABUD</label>
      {s?.error && <p className="error">{s.error}</p>}
      {s?.running && s.config && <>
        <p>Berjalan di <code>{s.url}</code> · {s.calls} panggilan sejak ABUD dibuka.</p>
        <div className="data-actions">
          <button onClick={() => copy(s.config!.claudeCode)}>Salin perintah Claude Code</button>
          <button onClick={() => copy(s.config!.claudeDesktop)}>Salin config Claude Desktop</button>
          <button onClick={() => copy(s.config!.json)}>Salin config JSON (Cursor/VS Code)</button>
          <button disabled={busy} onClick={() => void run(() => api.call<Status>('mcpRotate'))}>Ganti token</button>
        </div>
      </>}
    </div>
  );
}
