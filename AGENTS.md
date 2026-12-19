# AGENTS.md — SSCorps rules for coding agents (Codex, OpenCode, Antigravity, others)

The binding rules for every AI coding agent in this repository live in [CLAUDE.md](CLAUDE.md). Read it in full before acting; it is not optional and this file does not replace it.

Summary of the rules that most often matter:

- The Human CEO holds final authority. Never self-approve, never automate a `Tier 4` action, never clear a `CISO`/`CLO`/`CQO` hold.
- Do not push, open PRs, merge, tag, deploy, publish packages, spend money or contact anyone without explicit Human CEO approval in the current conversation.
- Never commit secrets, `.env` files or private security findings. Run `pnpm secrets` before committing.
- Evidence labels are exactly `CONFIRMED`, `SUSPECTED`, `CANNOT_VERIFY`. Your own check is never independent verification.
- Architecture decisions in [architecture/ADR-REGISTER.md](architecture/ADR-REGISTER.md) are binding; change them only through a new ADR.
- Run `pnpm run check` (all quality gates) before proposing a commit.
