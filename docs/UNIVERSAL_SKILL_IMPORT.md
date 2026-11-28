# Universal Skill Importer — RC1 preview

After Quick Start After Self-Learning Fix successfully builds, open Settings > Skill & Model Lokal > Skill Library. Select a trusted local Markdown file, review the native dialog including the declared license and guide, and confirm. In desktop chat, type `/skill report-draft buat ringkasan rapat dari teks berikut: ...`. The skill is persisted locally and can be removed from the same panel. Ollama must be available for these turns. Voice and regular chat settings are unchanged.

Example `SKILL.md`:

```markdown
---
name: report-draft
description: Draft a structured report from supplied text
license: MIT
---
Use a short summary, sections for key findings, and a conclusion. Do not invent evidence.
```

This independently implemented preview is inspired by OpenJarvis's [skills architecture](https://github.com/open-jarvis/OpenJarvis/blob/desktop-v1.0.5/docs/architecture/skills.md). It supports a deliberately small frontmatter subset (`name`, `description`, optional `license`), up to 20 locally stored guides, with explicit desktop invocation. It does not implement arbitrary YAML, automatic repository downloads, scripts, dependencies, executable skills, or automatic skill selection. License declarations are not verified. Imported turns are text-only, use local inference with no tools, no prior chat or memory injected, and no Groq chat. If online voice playback is enabled, existing speech settings still apply to the reply. No additional API calls or paid dependencies are introduced by the importer itself. Registry is local plaintext; do not include secrets. Use trusted skills only, and review the generated answer as model output is not guaranteed correct.
