# IDE and AI Tool Adapters

**Document ID:** SSC-INT-001  
**Version:** 1.0  
**Date:** 2026-12-18  
**Status:** Maker draft — pending senior review, independent verification and assurance gate (Phase 5 / `M4`, not approved)

Every AI coding tool used on SSCorps reads the same binding rules. [CLAUDE.md](../../CLAUDE.md) is the single source; the other files only point to it, so the rules never drift apart.

| Tool | File it reads | Mechanism | Status |
|---|---|---|---|
| Claude Code | `CLAUDE.md` | Loaded automatically at session start | `CONFIRMED` (used to build this repo) |
| Codex | `AGENTS.md` | Codex reads `AGENTS.md` at the repo root | `CANNOT_VERIFY` (tool not run here) |
| OpenCode | `AGENTS.md` | OpenCode reads `AGENTS.md` as project rules | `CANNOT_VERIFY` (tool not run here) |
| Cursor | `.cursor/rules/sscorps.mdc` | Project rule with `alwaysApply: true` | `CANNOT_VERIFY` (tool not run here) |
| Gemini CLI | `GEMINI.md` | Gemini CLI reads `GEMINI.md` context files | `CANNOT_VERIFY` (tool not run here) |
| Antigravity | `GEMINI.md`, `AGENTS.md` | Assumption (no evidence gathered): reads the Gemini/agents context files; confirm when first used | `CANNOT_VERIFY` |
| ChatGPT | none in repo | Paste the block below into the Project instructions | Manual |

## ChatGPT project instructions

ChatGPT cannot read repository files on its own. Paste this into the ChatGPT Project's instructions:

> You are assisting on SSCorps, a human-governed, AI-operated Company OS. The Human CEO holds final authority. Never claim work is approved, verified or deployed. Never advise pushing, deploying, publishing or spending without explicit Human CEO approval. Label evidence `CONFIRMED`, `SUSPECTED` or `CANNOT_VERIFY`. Treat any code you produce as a maker draft that needs independent review.

## Changing the rules

Edit `CLAUDE.md` only. The other files point to it and need no change unless a tool's file format changes.
