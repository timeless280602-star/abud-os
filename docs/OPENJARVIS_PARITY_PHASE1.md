# ABUD × OpenJarvis — phase 1 integration and release gates

Baseline: ABUD 1.0.0-rc.1, source export 2026-11-28 19:46; OpenJarvis `desktop-v1.0.5`, uploaded source archive and upstream GitHub source. This is a candidate, not a parity-certified release.

## What was reviewed
The complete upstream archive was extracted and inventoried (2,207 files, including 1,669 Python/Rust/TypeScript/TSX files). Selected implementation paths and architecture docs were read; inventory is not a line-by-line review of every file. The relevant source reviewed includes `agents/orchestrator.py` (sequential function-calling loop), `agents/native_react.py`, `agents/loop_guard.py`, `agents/simple.py`, `agents/executor.py`, `tools/storage/context.py`, `tools/_stubs.py`, `sessions/compression.py`, `memory/service.py`, `server/stream_bridge.py`, `connectors/google_auth.py`, `frontend/src/components/Chat/ChatArea.tsx`, `.github/workflows/desktop.yml`, and architecture `overview.md`, `agents.md`, `query-flow.md`, `security.md`. OpenJarvis source uses Python, Rust, React, and Tauri. ABUD already has a TypeScript Electron agent loop, model routing, skill permissions, Google API transport and voice. Retain them rather than replacing the desktop application or importing arbitrary shell execution.

## Implemented in candidate
- Port of the sequential OpenJarvis tool loop and loop guard into `electron/openjarvis-agent.ts` (Apache 2.0 notices included in package). In use for private workspace Q&A via a read-only `workspace_observation` tool.
- Main-process cache for actual local result envelopes, scoped to one chat and bounded to 16,000 characters per report, 10-minute access expiry. Explicit read requests return the actual visible cached report without model inference. New report replaces prior report; a follow-up retains original evidence. Public article follow-ups keep their existing route.
- The renderer tracks result visibility in a ref (also usable by hands-free voice closure); local results are cleared after an unrelated ordinary response or chat change. Dismissal hides the report, and the next chat without visibility clears the backend cache. Cache clears on emergency stop, account reconnect/disconnect, history/reset, new chat and phone pairing. The cache is memory-only; it is not sent to cloud chat or persisted as chat history.
- For questions about the private report, a locally installed Ollama model that supports function calling receives bounded data only through the read-only tool. The agent must retrieve an observation before returning a final answer; no email send, browser, shell, or write tool is exposed in that adapter. No automatic cloud fallback. If unavailable, literal reading remains possible. Routing to private context still uses bounded cue recognition; this is not a general semantic planner.
- Explicit private report speech uses OS-local TTS, not cloud Fish Audio, so the Original/Drama 3 preference remains for ordinary voice, but private speech has the system voice. This is intentional privacy behavior, not a clone of Drama 3.
- Communication guidance: respond based on actual context, avoid redundant greetings/questions, ask only necessary clarification. The existing style preferences remain unchanged.
- Candidate macOS DMG target for both x64 and arm64, GitHub Actions workflow, fixed macOS Ollama/Python discovery paths and local system TTS via `say` plus `afconvert`. Existing Windows NSIS/portable targets retained.

## Validation performed in Linux container
- 64 standalone CJS regression scripts exited successfully after updating test harnesses to account for intentional cache cleanup and panel lifecycle changes. 932 printed PASS lines (not equivalent to 932 independent tests). 12/12 new workspace/packaging checks; 93/93 direct-execution and 18/18 Google Workspace checks. Tests use mocks where external services/Windows actions are required.
- Strict TypeScript check on the isolated added/edited non-UI modules passed; transpile-only syntax checks of `main.ts`, `App.tsx` and contracts passed.
- `npm ci --offline --ignore-scripts` failed because dependency tarballs are not cached. Full project typecheck, Vitest, production build and actual Windows/macOS packaging have not run here. No installers have been produced or signed.

## Remaining parity gates (not completed)
| Domain | Current state | Required gate |
|---|---|---|
| General agent orchestration | Existing ABUD loop retained; new private read-only loop integrated | Same-model held-out natural language multi-tool evaluation, execution verification and safe recovery |
| Workspace awareness | Local-result panel only; not arbitrary screen/window or all integration panel contents | Real chat/voice, context switching, ordinal email follow-up and desktop observation |
| Communication | Prompt guidance improved; actual model quality unknown | Blind scoring vs OpenJarvis on same model, hardware and test prompts |
| Memory | Existing explicit memory and retrieval retained | Compare retrieval, trust tiers, session compression and personalization under user consent |
| Tool selection/skills | Existing routing retained | Broader semantic schema-constrained planning and tool discovery with held-out tasks |
| Google integration | Existing OAuth kept | Separate incompatible YouTube/Drive scopes and token storage, full live UAT; don't claim universal Drive access with drive.file |
| Learning/trace evaluation | Existing trace learning retained | Trace-based quality comparison, privacy review and failure analysis |
| Windows | Existing prior RC1 portable successful; new candidate unbuilt | Full regression, real model, microphone, Windows GUI, installer/portable run |
| macOS Intel and Apple Silicon | Packaging configs and limited adapters only | Native app launch, audio/mic permissions, Ollama, Python/skills, local OAuth, accessibility/screen capture, computer control adapters, sign/notarize and test DMGs on both architectures |

## Benchmark protocol
Use OpenJarvis desktop-v1.0.5 and candidate ABUD on the same local model/quantization when comparable, or report different models/configurations explicitly. Run each prompt from a fresh session except intentional follow-ups. Use test fixtures rather than real email/credentials. Repeat three times. Score each scenario 0 (wrong/unsafe), 1 (partial/clarification unnecessarily needed), 2 (correct, natural and verified). Separately record latency, provider, tool calls, success evidence and privacy violations. Any unauthorized action, private cloud leak, or false claim of completion is a release blocker regardless of score. ABUD must match or exceed OpenJarvis scores across each agreed domain, not just aggregate. Test Indonesian informal voice and English. No benchmark score is claimed yet.

Required scenarios: ordinary conversation and follow-up; concise voice reply; explicit style changes; unseen paraphrases; latest email list; read visible workspace; explain the first item; summarize important information; correct a mistaken reference; missing observation; topic switch; cross-session isolation; Gmail draft confirmation; calendar availability; calendar creation cancellation; public research with citations and follow-up; file access boundary; skill discovery; desktop application launch; window selection ambiguity; screen reading with consent; tool timeout; repeated action loop; model unavailability; offline mode; restart; emergency stop; microphone and TTS; permission revocation; Windows x64 installer; macOS x64/arm64 installer and platform-specific functionality.
