# CLAUDE.md — SSCorps Working Rules

SSCorps is a **public** repository that specifies a human-governed, AI-operated Company OS. Read this before acting; it is binding for every Claude Code session here.

## Authority (never bypass)
- The Human CEO (`Sunder-Chauhan`) holds final authority. AI work never self-approves, never converts a `Tier 4` action into an automated step, and never clears a `CISO` / `CLO` / `CQO` hold. See [AUTHORITY-MATRIX.md](company/AUTHORITY-MATRIX.md) (`SSC-GOV-002`).
- Pipeline for every deliverable: **Maker → Senior Reviewer → Independent Verifier (fresh context, not the maker) → Assurance Gate (`CISO`/`CLO`/`CQO`) → Human CEO (`Tier 4`)**.
- Evidence labels are exactly `CONFIRMED`, `SUSPECTED`, `CANNOT_VERIFY`. A maker's own check is never reported as independent verification. Never claim a phase or milestone is approved without recorded human approval.
- Governance documents (`company/`, `CONSTITUTION.md` §20) change only by proposed amendment + Human CEO ratification.

## Git & external actions
- Work on a feature branch off `main`; one commit per phase or logical stage; conventional-commit style messages.
- **Do not push, open PRs, merge, tag, deploy, publish packages, spend money, or contact anyone without explicit Human CEO approval in the current conversation.**
- Never commit secrets, `.env` files, live audit reports, findings, risk acceptances, exceptions, incidents, or live threat models. `.gitignore` blocks `AUDIT*`, `*-audit*`, `VULN-*`, `INC-*`, `RA-*`, `EXC-*`, `THREAT-MODEL-*`, `*-THREAT-MODEL.*`, `*-private*`, `security/{assessments,vulnerabilities,incidents,threat-models,exceptions}/`. Run `git check-ignore -v <file>` when naming new security files so public deliverables are not silently ignored.
- Private findings belong in the planned private repository, not here.

## Binding architecture decisions
- PostgreSQL + `pgvector` (single ACID substrate, `RLS` on UUID `tenant_id`/`project_id`; no prefix/delimiter scope keys).
- Native **BUILD** checkpoint, append-only event log and idempotency engine; JSON/Pydantic/Zod only, never `pickle`.
- `Mem0` = bounded, non-authoritative semantic memory behind `MemoryAdapter`; never task state, never writes L1–L5.
- OpenTelemetry (`REUSE`) with redaction; Langfuse MIT core optional sink only.
- MCP (`REUSE`) behind a hardened Tool Gateway; provider-independent adapters for models, tools, memory, retrieval, sandbox, telemetry, humanizer.
- Orchestration: LangGraph / Microsoft Agent Framework are `ADAPT` blueprints behind `OrchestrationAdapter`; CrewAI and AutoGPT are `REJECT`.
- Sellbird (`AGPL-3.0`) is an isolated local operator tool only, `CLO` + `Tier 4` gated.
- Changing any of these requires a new ADR in [architecture/ADR-REGISTER.md](architecture/ADR-REGISTER.md) and the approvals it names.

## Document map
- Roadmap & gates: [MASTER-EXECUTION-PLAN.md](MASTER-EXECUTION-PLAN.md) (`SSC-PLAN-001`). Navigation: [README.md](README.md).
- Governance: `company/` · Research: `research/` · Security framework: `security/` (`SSC-SEC-000`–`010`) · Runbooks: `security/runbooks/`.
- Knowledge architecture: [KNOWLEDGE-ARCHITECTURE.md](KNOWLEDGE-ARCHITECTURE.md) (`SSC-KNW-001`) + `knowledge/`.
- Technical architecture: [TECHNICAL-ARCHITECTURE.md](TECHNICAL-ARCHITECTURE.md) (`SSC-ARC-001`) + `architecture/`.
- Every document carries a unique `Document ID`; new IDs must not collide and every `SSC-*` reference must resolve.

## Working style (token-efficient)
- Inspect actual Git state first; never trust an earlier report as current.
- Use targeted `grep`/section reads instead of re-reading whole unchanged files; do not print full files back.
- Reuse and link existing documents; do not duplicate standards — extend them.
- Make documented, reversible assumptions instead of asking routine questions; escalate only authority or safety blockers.
- Keep reports short: decisions, blockers, evidence, commit SHAs.
- Legal content: cite official primary sources only, never invent law, and mark everything `DRAFT PENDING QUALIFIED HUMAN LEGAL COUNSEL REVIEW`.
- No runtime code or package installs until the roadmap phase that authorises them (Phase 5+).
