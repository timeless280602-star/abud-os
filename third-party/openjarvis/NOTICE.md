# Attribution
OpenJarvis — Copyright 2025 The OpenJarvis Authors; Apache License 2.0.
Upstream tag: desktop-v1.0.5. https://github.com/open-jarvis/OpenJarvis/tree/desktop-v1.0.5
Adapted in `electron/openjarvis-agent.ts` from the sequential loop of `src/openjarvis/agents/orchestrator.py` and repeated-call / alternating-call guard of `src/openjarvis/agents/loop_guard.py`. Modified: Python to TypeScript, read-only adapter, tighter budgets, sequential execution only, explicit private observation cache and cancellation. Not the original full engine. The upstream repository tree had no NOTICE file at the inspected tag.

## Additional adaptations (ABUD OS final build, 2026-11-28)
Each adapted file carries an Apache-2.0 attribution header naming its upstream source.
- `electron/core/orchestrator.ts` — action ledger and tool loop informed by `src/openjarvis/agents/orchestrator.py`; reuses the ABUD port of `agents/loop_guard.py`. Modified: verification states, schema validation, permission gate, private-tool/cloud refusal, claim reconciliation.
- `electron/core/orchestrator.ts` `compress()` — adapted from `src/openjarvis/sessions/compression.py` (keeps tool-call/result pairs intact).
- `electron/core/model-router.ts` — complexity scoring adapted from `src/openjarvis/learning/routing/complexity.py` and the heuristic router in `learning/routing/router.py`. Modified: Groq free tier + Ollama only, private context never routed to cloud, pinned models never swapped silently.
- `shared/intel/injection.ts` — patterns adapted from `src/openjarvis/security/injection_scanner.py`. Modified: Indonesian patterns, credential-exfiltration and delimiter-break patterns, neutralising wrapper.
