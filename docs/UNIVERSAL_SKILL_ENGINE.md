# ABUD RC1 — Universal Skill Engine (bundled preview)

Prerequisite: Free Local Intelligence & Branding Fix successfully applied and built. Close ABUD, choose the ZIP in ABUD Updater, and run Update + Build EXE. No package dependencies changed. The pre-3D interface and official logo are unchanged.

## What is included
- Eight built-in workflow guides: Office/documents, dataset analysis, browser research, local files, memory, Computer Use, reminders, and notes.
- Ask ABUD `skill apa yang tersedia?` / `what skills are available?` to invoke the `skill_catalog` tool. Its entries describe whether a workflow's permissions are enabled, not whether its runtime is installed, tested, or functional. A model that doesn't support tool calling may not use the catalog successfully.
- Up to three relevant workflow guides are selected by bounded Indonesian/English keyword matching and added to the existing prompt. Unmatched requests use ordinary conversation. All otherwise permitted tools remain available for follow-up steps in the same turn. No extra model call or third-party code loading.
- Tool visibility and execution share a permission policy. Office/dataset tools require document and file permissions; file-based Upscayl/Buzz tools require file permission; desktop-only restrictions, screen/typing permissions, and the no-billing API guard are retained. Browser/files/memory skill execution checks its own group permission. Meetily Pro is not exposed to the model. Folder allowlist, confirmation, emergency latch and original MCP runtime remain in force.
- No new paid services, new dependencies, or 3D features. Existing Office/Whisper/MCP installation prerequisites remain.

## Scope and design references
Inspired by OpenJarvis's skill catalog and tool adapter design (Apache 2.0; https://github.com/open-jarvis/OpenJarvis/tree/desktop-v1.0.5/src/openjarvis/skills). The ABUD code and bundled recipes are independently written; no Mark-LVII code copied. This preview does not import external SKILL.md files, install packages automatically, claim full Agent Skills standard compatibility, or execute third-party scripts. External skill import requires provenance, license, permission and content validation before integration.

## Verification
11 new standalone scenarios and 158 prior standalone cases passed. Tests use mocks/static checks where applicable. No full Windows Electron build, live Ollama tool calling, actual MCP runtime or real PC interaction was tested here. Run the updater and review its Vitest/FastTrack results before using. If a test fails, keep the updater rollback and send the log; do not bypass checks.
