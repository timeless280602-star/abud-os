# Personal Knowledge Graph (preview)

Inspired by Graphify v0.9.122 (https://github.com/Graphify-Labs/graphify/releases/tag/v0.9.122). Independent TypeScript implementation, no Graphify source or dependency.

- `/knowledge search OBS` or `Bud, cari catatan terkait OBS`; `/knowledge help`.
- Desktop text, phone pairing off. Explicit native confirmation before reading existing ABUD notes. Emergency stop and cancellation checked before/after dialog.
- Derived lexical graph in memory only: up to 200 newest notes, titles <=160 characters, body <=4000 characters; invalid, duplicate and recognizably sensitive notes skipped. Terms normalized and bounded. Five matches, two related notes per match, two or more shared terms per relationship. Ranking favors title matches. Shows titles and overlapping words, not whole bodies. Shared words are not semantic or factual evidence.
- No indexing files, conversations, preference vault, calendar or task history. No model, network, persistent index or cloud call. Existing notes remain in ordinary ABUD storage (not encrypted by this patch). Credential detection is heuristic, not exhaustive. Dialog may expose sensitive titles or terms to someone viewing the screen.
- Search is recomputed on request, so removing a note from the underlying store removes it from future search. No automatic memory retrieval or graph mutation. Not a full semantic graph or graph visualization.
- Run `node scripts/knowledge-graph-test.cjs`; full Windows build and native dialog UAT remain necessary.
