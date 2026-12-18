# SSCorps

**Global AI-Powered Modular Company Operating System (`Company OS`)**

> **Human-Governed. AI-Operated. Independently Verified. Security-First.**

SSCorps is a reusable, model- and tool-independent organizational operating system designed to plan, build, secure, market, support, and govern software products, digital platforms, and professional client engagements with the rigor of an established enterprise agency.

Rather than treating AI as an ad-hoc prompt assistant, SSCorps encodes institutional knowledge, clear departmental ownership, maker-checker separation, independent cybersecurity authority, persistent checkpointed memory, and a centralized human command plane.

---

## Current Project Stage

- **Active Phase:** Phase 5 onward — code build-out (Phases 5–9). `M3` (Phases 2–4) approved by the Human CEO on 2026-12-18 ([M3 Decision Package](validation/M3-DECISION-PACKAGE.md)). `M4`–`M8` are built continuously and each is marked only *ready for Human CEO approval*; none is approved until the Human CEO records it.
- **Repository Status:** Phase 0 (`M1`), Phase 1 (`M2`, [PR #1](https://github.com/Sunder-Chauhan/SSCorps/pull/1)), Security Assurance Foundation ([PR #2](https://github.com/Sunder-Chauhan/SSCorps/pull/2)), Phase 2 ([PR #3](https://github.com/Sunder-Chauhan/SSCorps/pull/3)) and Phases 3–4 ([PR #4](https://github.com/Sunder-Chauhan/SSCorps/pull/4)) merged to `main`.
- **Dependencies:** pinned and licence-checked in the [Dependency & Licence Register (`SSC-ARC-006`)](architecture/DEPENDENCY-REGISTER.md). Nothing is published, deployed or connected to external services.

### Developer quick start (local only)

Requires Node 24+, pnpm 10, `uv` and Docker.

```bash
pnpm install && uv sync --project runtime
cp .env.example .env          # local development values only
pnpm db:setup                 # start PostgreSQL + pgvector, migrate, enable local role logins
pnpm run check                # every quality gate: docs, secrets, licences, types, lint, cycles, duplication, unused code, tests
```

---

## Repository Navigation

### Root Documents
- [Master Execution Plan](MASTER-EXECUTION-PLAN.md) — End-to-end roadmap (Phases 0–9), milestone gates (`M1`–`M8`), and execution rules.

### Phase 0 — Corporate Foundation & Governance (`company/`)
1. [Corporate Constitution & Governance Charter (`SSC-GOV-001` v1.1)](company/CONSTITUTION.md)
2. [Organizational Chart & Reporting Structure (`SSC-ORG-001`)](company/ORGANIZATION-CHART.md)
3. [Executive Role Charters (`SSC-ORG-002`)](company/EXECUTIVE-ROLES.md)
4. [Department Charters (`SSC-ORG-003`)](company/DEPARTMENT-CHARTER.md)
5. [Authority & Approval Matrix (`SSC-GOV-002`)](company/AUTHORITY-MATRIX.md)
6. [AI Employee Standard (`SSC-HR-001`)](company/AI-EMPLOYEE-STANDARD.md)
7. [Governance, Security, Memory & Compliance Policies (`SSC-GOV-003`)](company/GOVERNANCE-POLICIES.md)

### Phase 1 — Open-Source Intelligence & Audits (`research/`)
- [Phase 1 Research Index (`SSC-RES-000`)](research/README.md) — Canonical 12-point criteria (`REUSE / ADAPT / BUILD / REJECT`) and navigation to all 7 category audit files (`research/audits/`).
- [Open-Source Technology Research Report (`SSC-RES-001`)](research/OPEN-SOURCE-RESEARCH-REPORT.md) — Architectural comparison, primary-verified CVE/GHSA hardening findings, and `REUSE / ADAPT / BUILD / REJECT` verdicts.
- [License, Security & Risk Matrix (`SSC-RES-002`)](research/LICENSE-AND-RISK-MATRIX.md) — Source license, hosted SaaS terms, commercial integration boundaries, and `CLO`/`CISO` adoption conditions across all 32 audited repositories.

### Security Assurance Framework (`security/`)
- [Security Assurance Index (`SSC-SEC-000`)](security/README.md) — Reusable, provider-independent security governance, threat modeling, AppSec, identity/RLS, AI-agent security, privacy, infrastructure, incident response, backup/DR, release gates, checklists, templates, and risk-register schema.

### Phase 2 — Knowledge & Intelligence Architecture (`knowledge/`)
- [Knowledge & Intelligence Architecture (`SSC-KNW-001`)](KNOWLEDGE-ARCHITECTURE.md) — Five-layer institutional knowledge model, 26-field object schema, pre-retrieval RLS hybrid search, Humanizer fidelity pipeline, Anti-Hallucination cross-checker, SEO/GEO playbooks, jurisdiction-indexed legal registry, Mermaid diagrams, ADRs, and Phase 3 contracts.
- [Knowledge Standards & Templates (`SSC-KNW-000`)](knowledge/README.md) — Operational schema (`SSC-KNW-002`), source provenance (`SSC-KNW-003`), lifecycle & promotion SOPs (`SSC-KNW-004`), SEO/GEO standard (`SSC-KNW-005`), legal registry (`SSC-KNW-006`), and templates (`SSC-KNW-TPL-001`–`004`).

### Phase 3 — Technical Architecture (`architecture/`)
- [Technical Architecture (`SSC-ARC-001`)](TECHNICAL-ARCHITECTURE.md) — Two modular monoliths (TypeScript control plane, Python agent runtime) over PostgreSQL + `pgvector`, trust zones, AI CEO orchestration, model gateway, Tool Gateway, durable checkpoint/event/idempotency engine, authorization, verification/approval services, deployment and recovery.
- [ADR Register (`SSC-ARC-002`)](architecture/ADR-REGISTER.md) · [Service Contracts & Message Schemas (`SSC-ARC-003`)](architecture/SERVICE-CONTRACTS.md) · [Data, Persistence & Recovery (`SSC-ARC-004`)](architecture/DATA-ARCHITECTURE.md)

### Phase 4 — Operational Runbooks (`security/runbooks/`)
- [Company OS Runbook Index (`SSC-SEC-RB-000`)](security/runbooks/README.md) — 16 runbooks covering threat analysis, zero trust, identity, tenancy/`RLS`, secrets, model residency, Tool/MCP, prompt injection, CI gates, release/rollback, exceptions, incident response, DR, licensing/privacy, DPDP & international jurisdictions, outreach compliance.

### Validation Reports (`validation/`)
- [Phase 2 Closeout (`SSC-VAL-P2-001`)](validation/PHASE-2-CLOSEOUT-REPORT.md) · [Phases 2–4 Independent Verification (`SSC-VAL-P24-001`)](validation/PHASE-2-4-INDEPENDENT-VERIFICATION.md)  · [Remediation Record (`SSC-VAL-P24-002`)](validation/PHASE-2-4-REMEDIATION-RECORD.md)  · [M3 Decision Package (`SSC-VAL-M3-001`)](validation/M3-DECISION-PACKAGE.md) · [Phase 5 Backlog (`SSC-ARC-005`)](architecture/PHASE-5-BACKLOG.md)

### Phase 5 — Code Foundation
- [Dependency & Licence Register (`SSC-ARC-006`)](architecture/DEPENDENCY-REGISTER.md) · [IDE & AI Tool Adapters (`SSC-INT-001`)](integrations/ide/README.md) · [Skills (`SSC-SKL-001`)](skills/README.md) · [Templates (`SSC-TPL-001`)](templates/README.md) · [Evaluations (`SSC-EVL-001`)](evals/README.md)
- [Phase 6 Implementation Record (`SSC-ARC-007`)](architecture/PHASE-6-IMPLEMENTATION.md): AI CEO orchestrator, task engine, worker, gateway, verifier and memory (maker draft, `M5` not approved).
- [Phase 7 Command Center Record (`SSC-ARC-008`)](architecture/PHASE-7-COMMAND-CENTER.md): approvals, holds, SOC, audit, budget, AI CEO chat, emergency stop (maker draft, `M6` not approved).
- Code: `apps/control-plane`, `apps/command-center`, `packages/{contracts,db,adapters,cli}`, `runtime/` (Python worker/gateway/verifier), `deploy/compose.yaml`, `.github/workflows/ci.yml`.

### Working Rules for AI Sessions
- [CLAUDE.md](CLAUDE.md) — Permanent governance, Git restrictions, binding architecture decisions and token-efficient working style for Claude Code sessions. [AGENTS.md](AGENTS.md) and [GEMINI.md](GEMINI.md) point other tools to it.

---

## Planned Architecture Pillars

1. **Company Brain (`company/`, `knowledge/`, `governance/`):** Constitution, org hierarchy, department SOPs, domain playbooks, and verified institutional memory.
2. **Company Runtime (`orchestration/`, `employees/`, `memory/`, `verification/`):** Provider-independent multi-agent execution, durable checkpoints/recovery, idempotent task state, Humanizer engine, and independent verification gates.
3. **Command Center (`dashboard/`):** Human CEO/Admin control plane with live runtime telemetry, evidence vs. claim separation, approval queues, security veto alerts, token budgets, AI CEO chat, and emergency stop.
4. **Modular Integrations (`integrations/`, `skills/`):** Adapter-driven connections to external tools, design intelligence, code quality toolchains, outreach platforms, and AI coding environments.

---

## Core Non-Negotiables

- **Human Ultimate Authority:** AI executives coordinate execution; human leadership owns strategic, financial, legal, production, and kill-switch authority.
- **Independent CISO Veto:** Cybersecurity reports independently of Engineering/CTO and blocks unsafe releases regardless of schedule pressure.
- **Zero-Trust Boundaries:** Frontend is untrusted; private keys, service-role tokens, and sensitive data never cross into client bundles or public databases.
- **No Unverified Completion:** Every deliverable requires verifiable evidence and independent cross-checking; self-approval is prohibited.
- **Global Neutrality:** Culturally and religiously neutral operations adaptable to applicable regional laws and languages.
