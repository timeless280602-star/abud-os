# RC1 — Interactive Workspace (UAT UI update)

Baseline: RC1-UAT-ROUTING-01, uploaded Windows source verified against the preceding patch. Settings only; no changes to main-process routing, permission enforcement, home core, voice profile, provider billing or dependencies.

- Overview: four primary permissions (Tools, Computer Use, Web Intelligence, Screen), persisted status vs draft, Groq/Ollama configuration summary, manual RAM/GPU snapshot with meters. No fabricated resource readings or provider connectivity indicators.
- Categories: Overview, AI & Model, Tools & Izin, Suara & Audio, Skills & Runtime, Mobile, Personalisasi, Data Lokal. Existing settings and skill controls retained. Category changes retain draft state while Settings remains open; leaving Settings still discards unsaved edits.
- Explicit Save (existing IPC), in-flight save lock and disabled form; confirmation policy unchanged. No permission automatically enabled.
- Settings notifications are in-flow instead of overlapping fields. Two columns above 1100 CSS pixels; one column at narrower sizes. Manual resource snapshot is not realtime monitoring.
- Correct stale provider/Discord copy. No changes to runtime feature availability. Existing Office/runtime setup requirements remain.

## Windows UAT
1. Close old ABUD instance; apply patch with ABUD Updater. Open Settings, Overview. Confirm current Tools/Computer Use/Web/Screen match `/uat status`.
2. Toggle Computer Use and Web Intelligence. Before Save, verify draft notice and persisted OFF. Switch category and return, verify draft stays. Click Save, confirm status ON, then reopen Settings and run `/uat status` in chat.
3. Click Cek RAM & GPU. Confirm actual snapshot, no fake GPU reading when GPU list is empty. Resize at 1280×720 and 1920×1080; verify no overlapping controls and all categories reachable.
4. Verify voice profile/Voice ID, Groq key presence, local model fields, skill library, folder selection, audio, mobile pairing, and data controls remain accessible. Do not delete data simply for UAT.
5. Retest six natural commands from Hotfix 01. Desktop permissions and confirmation remain required; disable phone pairing during desktop tests.

Automated renderer state tests use a lightweight JSX/hooks stand-in and mock IPC, not a real browser/React mount. Full TypeScript project build, actual Electron layout, persistence and Windows packaging must be verified in Windows updater. No new dependencies.
