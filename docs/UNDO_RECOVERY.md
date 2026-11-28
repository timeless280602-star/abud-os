# Undo & Recovery Preview

Use `/undo`, `undo`, `batalkan tindakan terakhir`, or `urungkan tindakan terakhir` in desktop chat. Enable Tools. The explicit local command runs before model routing and requests confirmation in a native dialog. No inference call is required for undo itself (voice transcription/synthesis may still use configured providers).

Only the most recent supported action created by ABUD desktop chat in this process is offered: newly created note, timer/reminder, or queued local reminder/briefing routine. The target must be unchanged; alarms must not be due/fired, routines must not have started. Routine cancellation retains its record. A stale entry is discarded without undoing any older action. Failed writes preserve the original in-memory state. Cancellation preserves the history entry. Other mutations, user-created UI records, external files, window clicks, Google Calendar, and desktop application changes are not reversible by this preview. History is volatile, limited to ten entries, cleared on emergency stop, phone pairing, or restart. No new permissions or model tools.

Independent implementation inspired by the reversible-action pattern in Mark-LVII (`core/undo.py`); no source code copied. Original voice and AI provider preferences unchanged. Windows portable build and real voice/dialog interaction remain UAT requirements.
