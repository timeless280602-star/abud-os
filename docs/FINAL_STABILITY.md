# RC1 final stability checkpoint

Scope: reminder scheduler transactional memory updates, bounded stored-record validation, defensive snapshots. Save precedes in-memory state changes and notification. A failed write leaves the reminder eligible for later polling. A successfully committed fired flag precedes notification to avoid replay; a crash or notification failure after commit may lose notification (at-most-once attempt, not exactly-once delivery). Invalid stored reminder data is rejected without overwriting; back up and inspect manually. No avatar, UI redesign, new provider, auto top-up, or third-party repository integration in this patch.

## Windows acceptance checklist (not executed in Linux)
- Build through updater, check Vitest and fasttrack, launch portable executable, restart and verify notes/settings/reminders.
- Original Fish Drama 3 / prior voice ID; verify real microphone/dictation and emergency stop. Confirm no automatic billing or cloud fallback for local-only tasks.
- Groq Free chat with Ollama unavailable; local Ollama workflows, vision, memory, team and cancellation with installed models.
- Review actual Windows UI Automation, app launcher, network probes and phone pairing revocation.
- Test calendar with actual authorized account, incomplete data, and confirmation before creation.
- Test tasks checkpoint restart, retry cap, recurring task, emergency stop and no duplicate side effects.
- Review imported skills manually (static scan is not a guarantee); check private data, logs, backups, signed release, and dependency advisories.
- Measure idle and active memory/CPU, startup and sustained use on target PC. No performance claims until measured.

Outstanding: Windows real-device UAT, code signing, full dependency/security review; optional Agent Reach, SkillSpector and LocalSend work requires a separate scoped patch. Preserve current interface.
