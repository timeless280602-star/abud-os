# Attribution
Mastra — Copyright (c) 2025 Kepler Software, Inc.; Apache License 2.0 (see LICENSE.md, copied unchanged).
Upstream: mastra-ai/mastra at tag `@mastra/core@1.86.0` (zip provided by the project owner).

Only Apache-2.0 parts were studied or adapted. Nothing under any `ee/` directory (Mastra Enterprise
License) was copied, adapted, or depended on. Mastra is NOT an npm dependency of ABUD: `@mastra/core`
brings an AI SDK model layer, a Hono server, telemetry and a storage adapter that ABUD already has its
own equivalents for, so the concepts were ported into small TypeScript modules instead.

Adapted (each file carries an attribution header):
- `electron/memory/working-memory.ts` — `<working_memory>` tag parsing (indexOf, no regex) from
  `packages/core/src/memory/working-memory-utils.ts`; default template, template-duplicate guard and
  update instruction from `packages/memory/src/index.ts`. Modified: Indonesian template/instruction,
  tag-in-text updates instead of a tool call, streaming tag filter, deterministic fact extraction,
  credential filter, file persistence with optional OS encryption.
- `electron/memory/recall.ts` — semantic recall `topK` + `messageRange` + scope from
  `docs/memory/semantic-recall.mdx` / `packages/memory`. Modified: BM25 with Indonesian clitic stemming
  as the always-on ranker, optional embedder fused by reciprocal rank fusion, no vector store.
- `electron/memory/thread-history.ts` — `lastMessages` + TokenLimiter idea. Modified: char-based token
  estimate, whole pairs, skips local/tool turns instead of stopping.
- `electron/workflows/engine.ts` — `createStep`/`createWorkflow`/`.then()`/`.commit()`, `run.start`,
  `run.resume({ step, resumeData })`, `suspend()`/`suspendData`, persisted snapshots from
  `packages/core/src/workflows` and `docs/workflows/suspend-and-resume.mdx`. Modified: sequential only,
  zod validation, one JSON file per run, tags + TTL, `bail()`.
