import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadResults, isStepResult, buildProblemReport, reportFileName, type ReportInput, type StepResult, type TestResults } from "../shared/final-test";

/** RC35: results of the in-app final test, kept beside the other ABUD data (owner-only file). */
export class FinalTestStore {
  constructor(private readonly file: string) {}
  get(): TestResults { try { return existsSync(this.file) ? loadResults(readFileSync(this.file, "utf8")) : {}; } catch { return {}; } }
  set(id: string, r: StepResult | null): TestResults {
    if (!/^[0-9a-z]{1,12}$/.test(id)) throw Error("Langkah tidak dikenal");
    const all = this.get();
    if (r === null) delete all[id];
    else { if (!isStepResult(r)) throw Error("Hasil tidak valid"); all[id] = { ...r, note: r.note.slice(0, 1000), text: r.text.slice(0, 600), section: r.section.slice(0, 120) }; }
    writeFileSync(this.file, JSON.stringify(all), { mode: 0o600 });
    return all;
  }
  reset(): TestResults { writeFileSync(this.file, "{}", { mode: 0o600 }); return {}; }
}

/** Reads the last lines of the Black Box without trusting their shape. */
export function blackBoxTail(file: string, n = 40): string[] {
  try {
    return readFileSync(file, "utf8").trim().split(/\r?\n/).slice(-n).map((l) => {
      try { const e = JSON.parse(l) as Record<string, unknown>; return `${String(e.at ?? "")} ${String(e.tool ?? "")} L${String(e.level ?? "")} ${String(e.outcome ?? "")} via ${String(e.via ?? "")}`; }
      catch { return "(baris rusak)"; }
    });
  } catch { return []; }
}

export function writeProblemReport(dir: string, input: ReportInput, secrets: (string | undefined)[], now = new Date()): { path: string; text: string } {
  const text = buildProblemReport(input, secrets, now);
  const path = join(dir, reportFileName(now));
  writeFileSync(path, text, { mode: 0o600 });
  return { path, text };
}
