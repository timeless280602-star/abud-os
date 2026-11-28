# Long-term Memory & Personalization — Phase 1

Explicit desktop text commands, stored in `personal-memory.bin` under ABUD user data using the OS-backed Electron safeStorage vault. No plaintext fallback. The command is intercepted before chat-history insertion, and details are shown only in local native dialogs. Mutations require confirmation; emergency stop, mobile pairing, and voice commands are blocked. Do not enter secrets. Credential detection is heuristic, not comprehensive.

- `/memory set editor | VS Code` adds or replaces a normalized topic (max 48 characters; value max 240; 50 topics total). Identical values do not duplicate.
- `/memory get editor`, `/memory list` show local values.
- `/memory forget editor`, `/memory clear` delete preferences after confirmation. This does not erase ordinary chat, exported data, or historical backups; not a secure disk wipe.
- `/memory` displays help.

When existing **Auto-recall local** is enabled, **Auto-read** is disabled, and ordinary typed desktop chat is used without phone pairing, the local prompt may receive up to four relevant explicit preferences with a bounded keyword score (not embeddings). Existing cross-session semantic recall remains separate. No preference vault content is injected into Groq, imported skills, specialist agents or voice input. Ordinary responses may contain recalled preferences and remain in ordinary chat history; deleting a preference does not retroactively erase those messages. No automatic learning or permission elevation. Stored values are data, not commands. OS encryption tested only with an injected test vault; native Windows UAT and full build required.
