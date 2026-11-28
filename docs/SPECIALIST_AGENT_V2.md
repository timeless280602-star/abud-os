# Specialist Agent System V2 (RC1 preview)

Independent native role guidance inspired by the concept of [Agency Agents](https://github.com/msitarzewski/agency-agents) (MIT). No upstream source or install scripts copied. No dependencies or additional API usage.

- Existing five roles retained: developer, analyst, secretary, computer, research. Developer is the pre-existing text profile, not the deferred REA integration.
- Eight new text-only roles: content, social, community, support, business, project, writing, reviewer. One inference round, zero tool actions, 2048–3072 token ceilings (existing router may lower these).
- Explicit desktop usage: `/agent content buat ide video` or `Bud, gunakan agent content: buat ide video`. Same aliases for all 13 profiles. 8000-character input limit. No automatic classification or multi-agent chaining. Pairing off, text input and local Ollama required. Existing permissions still apply to legacy read-only profiles. The original multi-agent `/team` remains unchanged.
- Existing Skills panel lists the registry automatically. No theme, core, voice or layout redesign. Skill Guardian still screens external imported Markdown separately. Built-in profiles are source-defined, not external imports. No new tool grants, cloud fallback, or auto-install. Output is advisory; not proof of external actions.
- Existing normal chat persistence applies to user input and responses; not encrypted by this patch. Avoid entering credentials. No cross-session recall in the specialist turn; ordinary later local chat can reuse stored history. Existing cloud history filtering remains intact.
- UAT: test each profile, try malformed/remote requests, verify no tool actions for new roles, confirm old profiles' existing read-only scopes, verify normal chat and Original Drama 3 unchanged. Full Windows build and real Ollama inference needed.
