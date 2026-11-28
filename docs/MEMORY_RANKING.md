# Advanced Memory & Learning — retrieval preview

This patch independently implements bounded BM25 lexical ranking and reciprocal rank fusion, inspired by the memory architecture in [OpenJarvis desktop-v1.0.5](https://github.com/open-jarvis/OpenJarvis/blob/desktop-v1.0.5/docs/architecture/memory.md). No third-party source or new dependency is bundled. It does not train the LLM or learn routing policies.

- Existing desktop-only automatic cross-session recall remains opt-in. Explicit recall remains available through the existing local tool policy.
- Lexical retrieval scans up to 3,000 messages, up to 100 messages per conversation and 100 recent conversations, with at most 12,000 characters per message. Results are bounded to six excerpts of at most 700 characters. The excerpt can include a match beyond the start of a message.
- Optional semantic retrieval uses the already-installed, verified local Ollama embedding model. It embeds a maximum of 24 candidate excerpts, then combines lexical and cosine rankings. Failure falls back to lexical recall. This is not a full vector index.
- Automatic recall inserts complete JSON entries within a 2,600-character budget and marks history as untrusted data. The existing Activity log records retrieval mode and candidate count, not new memory content. No new persistent copy of history is made; existing local storage remains unchanged.
- No paid API, no automatic embedding download, no extra database. Real local-model quality and latency need Windows UAT. No automatic profile extraction or model retraining.

Apply after Smart Routine & Notification and LocalVoice ASAR Fix. Build with the existing ABUD Updater. Use Settings to enable automatic cross-session recall if desired; leaving the embedding field empty uses BM25. Existing recall settings are retained.
