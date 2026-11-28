# Windows candidate UAT

Before build, close ABUD and preserve the previous working EXE. Apply the patch only against the verified source baseline. No OAuth or user data migration is included.

1. `npm run build`, `npm test -- --dir tests`, `npm run test:workspace-context`.
2. `npm run dist:portable -- --config.directories.output=release/.abud-openjarvis-phase1`.
3. Close the old ABUD and start the new EXE in that directory. Keep the previous EXE.
4. In chat or voice: `Bud, coba cek 5 email terbaru gue.` Confirm Gmail result is actual, then `Baca tulisan yang ada di workspace.` Confirm the same report is displayed and (if auto-read enabled) spoken via local OS voice without re-fetching Gmail.
5. `Yang paling penting apa?` This requires installed, local function-calling Ollama model. If unavailable, verify the explicit no-cloud explanation instead of false success. To use the model, enable/setup the local runtime in ABUD; do not transmit the private report to Groq or Fish.
6. Close result panel and read workspace again; must not read the closed result. Switch chat; no prior private report should be accessible. Emergency stop and mobile pairing must block the adapter. Check public research follow-up still works.
7. Test existing normal voice with Original/Drama 3; private report uses system TTS for privacy. Verify no auto top-up.
8. Do not share OAuth JSON, token, API key, Gmail message content or user data in build logs. Report pass/fail and sanitized error only.

## macOS
Use the desktop source in a private repository (not the unrelated Python backend repo). `.github/workflows/macos.yml` builds unsigned/ad-hoc development candidates on macOS runner for x64 and arm64, while `windows.yml` builds Windows installers. Inspect artifacts before distributing. A Mac is required to validate native permissions and functionality; signing with Developer ID and Apple notarization are separate release steps. The current macOS configuration does not provide Windows UI automation parity, and Intel runtime support of the chosen model must be verified separately.
