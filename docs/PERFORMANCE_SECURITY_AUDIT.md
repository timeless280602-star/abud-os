# ABUD OS RC1 — Performance & Security Audit (pass 1)

Baseline: Proactive Personal Assistant Preview, on top of successful Windows Workflow Builder build. Apply only after Proactive build succeeds. No new runtime dependencies or profile/voice/provider settings changes.

## Implemented fixes

- Groq: use existing recognizable-credential heuristics at eligibility and again on the actual assembled wire messages (including tool arguments) before network transport. Rejected input falls back to existing local path. This is heuristic, not complete data-loss prevention; local history remains governed by existing retention, and other cloud providers such as opt-in speech are outside this change. No account-tier or external billing guarantee.
- SSE: reject complete lines longer than 1,000,000 decoded characters before JSON parsing, in addition to the existing unfinished-line limit. Reader cleanup remains in finally. This is a per-line guard, not a total stream size or absolute process memory bound.
- Task queue: select earliest due eligible task with a single scan and a single clock sample per tick; equal due times preserve insertion order. No change to persistence, scheduling, retry or undo semantics. Algorithmic improvement only; real-world CPU/RAM improvement not measured.

## Source review / remaining release gates

Electron main sets context isolation, sandbox, nodeIntegration=false, webSecurity=true; IPC checks sender/frame/renderer URL and schema; permission checks, screen capture consent and emergency latch are present. These are source observations, not a comprehensive penetration test. Review media permission checks, native capture behavior, OAuth, phone bridge, file/browser tools and shutdown races on Windows. Check actual CPU/RAM idle and under voice/AI usage, startup time and 30-minute soak; inspect memory growth and shutdown/restart behavior. No quantitative performance claim without Windows baseline and measurement.

Updater manifest hashes and rollback protect integrity/compatibility, not publisher authenticity; current portable EXE is unsigned. Sign EXE and update metadata before public distribution. Existing 2 skipped tests require separate review. Dependency vulnerability audit (live advisory access), native Windows UAT, actual Groq/Fish billing settings, and full project typecheck/Vitest/EXE build still required. Do not mark stable from source tests alone.

## Verification in development container

35 standalone test scripts exited 0 (421 individual PASS lines); 33 script-based Vitest wrapper files passed the lightweight harness. Routine wrapper additionally imports project modules; unavailable dependencies prevent running it with this harness; standalone routine script passed. Harness is not Vitest. Strict typecheck of changed TypeScript modules and their imports passed using available TS 5.8.3 (project pins a newer compiler). The new release-audit script checks routing, payload guard, SSE bounds and scheduler ordering; wrapper expects exactly 10/10. No real cloud request or native Windows interaction was used for these new tests.

After Proactive builds, use ABUD Updater on this ZIP; do not bypass failed tests. Perform the above UAT before stable designation. Original / Drama 3 / existing Voice ID / Groq Free and no automatic top-up are unchanged.
