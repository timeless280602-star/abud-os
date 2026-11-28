# RC1-UAT-VOICE-03

Baseline: Hotfix 02, Windows build successful (74 suites, 155 passed, 2 skipped). UAT: Discord launch request accepted; foreground Chrome and RAM snapshot returned; 5-second timer matches user's actual request. Chrome search, direct RAM query and public research routing still failed or fell through. Exact failed transcripts were not provided; these are additional bounded aliases, not a proven microphone fix.

- Chrome: conversational Indonesian/English search verbs, Chrome/Krom/Crome, connector punctuation, optional explicit Google target.
- RAM: conversational usage questions, device aliases and spelled R A M. No model or foreground capture needed.
- Public research: explicit research/telusuri and public information search phrases route to the existing bounded research handler before AI providers. Missing topic returns help. Query content is not corrected: FiveM and 5 Mbps remain distinct. Existing query validation, permission gates and public-source restrictions remain. Research without Ollama returns retrieved evidence and source count, not an invented AI synthesis. Search providers may throttle or refuse access.
- No change to timer, app launch, context snapshot, voice profile, STT settings, UI layout, safety or sensitive confirmations. No new dependency.
- Existing transcript indicator `Ucapan dikenali` is the diagnostic for real failures; use Indonesia STT language if appropriate. Test exact recognized text in chat if necessary. If research output is only generic model answer, it is not verified research.

Validation: 18 dispatch cases (mock native/network ports); 61 standalone scripts, 713 PASS lines. Windows microphone, live websites, full project typecheck and packaging require UAT.
