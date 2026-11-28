# Original voice profile

On the first launch after the patch, existing Quick Start users with Fish enabled and a stored key/voice ID are offered an engine-only migration to Original. Accept to use `drama-3` with the existing reference ID. Decline to retain the free engine. Fresh Quick Start offers Original. The chosen profile persists; existing Groq consent and local routing are unchanged for engine-only migration. To switch manually: Settings > Voice / Original & Free, select the voice profile and save. Enabling Original or replacing the Fish key requires consent. The legacy `fishModel` field is retained for migration compatibility; actual TTS requests use the new profile.

Drama 3 consumes account credit and may incur charges. ABUD makes no credit purchase, top-up, or billing-setting requests. Disable auto-recharge in the Fish Audio account dashboard before activating Original; ABUD cannot verify or enforce account billing. On HTTP 402 the synthesis request fails, without retry or another engine. Future separate requests can still be attempted. Use Free explicitly to select `s2.1-pro-free`. Fish failure does not trigger Windows TTS or another paid model automatically. Groq remains Free tier opt-in.

Validated with mock HTTP transport and profile migration tests; live API, Windows GUI and account billing are not verified.
