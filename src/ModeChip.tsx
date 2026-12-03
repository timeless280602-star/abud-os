import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';

type Mode = { mode: 'rapat' | 'fokus' | 'game' | 'cepat' | 'dalam' | 'lokal' | 'otonom' | null; label?: string; summary?: string };

/** CONTEXT SWITCH: shows the active situation mode in the header; clicking it goes back to normal. */
export function ModeChip({ api }: { api: API }) {
  const [m, setM] = useState<Mode>({ mode: null });
  useEffect(() => {
    const load = () => void api.call<Mode>('contextMode').then(setM).catch(() => undefined);
    load();
    return api.subscribe((e) => { if (e.type === 'changed') load(); });
  }, [api]);
  if (!m.mode) return null;
  return (
    <button type="button" className="diagnostics-control mode-chip" title={`${m.summary}. Klik untuk kembali ke mode normal.`} onClick={() => void api.call<Mode>('contextMode', { mode: null }).then(setM).catch(() => undefined)}>
      MODE {m.label?.toUpperCase()} ✕
    </button>
  );
}
