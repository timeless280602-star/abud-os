# ABUD Context Awareness — phase 1

Explicit one-shot desktop snapshots; no continuous monitoring or AI inference.

- `/context` or `/context snapshot`: foreground allowlisted application (no title), RAM, timestamp.
- `/context window`: includes bounded foreground window title, only with consent.
- `/context resources`: RAM and timestamp only; does not call Windows helper.
- `/context suggest`: deterministic suggestion based on foreground app and RAM, not automated execution.
- Natural Indonesian commands: `Bud, cek konteks sekarang`, `Bud, judul jendela aktif`, `Bud, cek kondisi komputer`, `Bud, saran berdasarkan konteks`.

Desktop Tools must be enabled; app context also requires Computer Use and screen permission on Windows. Phone pairing must be off. Every read requires a native confirmation. ABUD briefly hides for foreground lookup; the actual foreground at capture time can differ from the app that was active before opening ABUD. Unknown or non-main-window foreground returns unavailable rather than guessing. Title is shown only in a local native dialog. Raw context is not attached to chat, logs, cloud, TTS or model messages. The chat records a generic completion status, not data. No screenshot, UI contents, file access, keyboard monitoring or app-control actions are added. No additional provider charges for snapshot commands (existing optional voice input/output services may have their own costs).

Apply only after Clipboard Updater Final Fix succeeds. Full Windows build, native foreground behavior and end-to-end tests required on Windows; no claims of continuous real-time awareness.
