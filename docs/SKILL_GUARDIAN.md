# Skill Guardian — RC1 preview

Concept reference: NVIDIA SkillSpector v2.13.7 (Apache-2.0). This is an independent lightweight TypeScript implementation, not a bundled or equivalent SkillSpector scanner. No upstream code copied, no Python/YARA/LLM required.

Only the existing local text-only SKILL.md importer is covered. The guardian checks parsed metadata and guide text, normalizes Unicode, and reports bounded fixed-category findings. Recognizable instruction override, secret access, permission bypass, risky shell patterns and hidden memory edits block import and explicit invocation. External URLs, script/tool references and hidden markup are review warnings. Import still requires explicit native confirmation, and the existing local-only, no-tool execution restrictions remain. No scan result is sent to an API. No automatic scan of other files, archive extraction, program execution or dependency install.

Stored skills are rechecked on explicit `/skill` invocation. A blocked legacy skill remains listed and removable; no automatic deletion. Existing safe skills require no migration. Warning-only findings in legacy skills do not create a new dialog at invocation. The import dialog shows findings, including the lack of detected patterns, not a safety certificate.

Limitations: lexical heuristics have false positives (including defensive examples) and false negatives (including paraphrases, other languages and encoding). Not a malware scanner, sandbox, supply-chain validator, full prompt-injection defense, or upstream SkillSpector integration. Does not cover built-in MCP tool installation, external scripts, ZIP files or other prompt inputs. Use trusted sources and review all instructions. Optional independent SkillSpector static scanning remains future work.

Windows UAT: import safe guide; import a guide containing a warning-only URL and inspect dialog; cancel import; reject a guide containing a blocked instruction; invoke safe imported guide; verify blocked pre-existing guide cannot run but can be removed. Verify no new cloud requests or tool calls from `/skill`.
