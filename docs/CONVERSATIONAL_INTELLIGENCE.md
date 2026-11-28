# Advanced Conversational Intelligence — phase 1

Independent ABUD communication guidance inspired by the editorial principles of [Humanizer v4.0.0](https://github.com/blader/humanizer/releases/tag/v4.0.0) (MIT, Siqi Chen). No upstream skill text or executable imported.

- Shares a bounded static style guide between ordinary Groq and Ollama chat, using existing formal/casual, response length and voice/text preferences.
- Explicit current-turn style and language requests take precedence over defaults. Professional artifacts use their intended audience.
- Avoids generic introductions and repetition. Rewrites preserve facts, uncertainty, quotations, code, commands and tool results. Clipboard rewrite remains local-only.
- No new model calls, permissions, persistent preferences or dependencies. Additional prompt tokens are possible; no new paid provider.
- Prompt guidance is probabilistic, not a factual validator. It does not rewrite tool output, change routing or guarantee style compliance. Specialist and imported-skill prompts remain isolated.
- Windows build and live model evaluation remain necessary. Try the same factual question in formal/casual, short/detailed and voice/text modes; compare factual correctness and timing; confirm local-only clipboard and existing tool permissions.
