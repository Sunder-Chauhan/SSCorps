# SSCorps — Phase 6 Implementation Record (AI Company Runtime)

**Document ID:** SSC-ARC-007  
**Version:** 1.0  
**Date:** 2026-12-18  
**Status:** Maker draft — pending senior review, independent verification and assurance gate (Phase 6 / `M5`, not approved).  
**Implements:** [SSC-ARC-001](../TECHNICAL-ARCHITECTURE.md), [SSC-ARC-003](SERVICE-CONTRACTS.md), [SSC-ARC-004](DATA-ARCHITECTURE.md), [SSC-PLAN-001](../MASTER-EXECUTION-PLAN.md) Phase 6.

This record maps the Phase 6 deliverables to code and tests. It describes what the maker built and tested; it is not verification. All evidence labels below are the maker's own checks.

## 1. What runs

| Deliverable | Code | Notes |
|---|---|---|
| Task-state service (sole writer) | `apps/control-plane/src/engine.ts` | Every move goes through the shared state machine; each writes a hash-chained `TaskStateChanged` event, an outbox row and an audit row in one transaction. |
| Policy Decision Point | `apps/control-plane/src/pdp.ts` | Default deny; `SSC-GOV-002` rows used by the MVP. OPA/Cedar remains `OQ-ARC-02`. |
| AI CEO orchestrator | `apps/control-plane/src/orchestrator.ts` | Plans through the gateway; the plan is validated as untrusted output, assigned with three distinct people per task, stored with its digest and queued for human approval. Nothing runs before that approval. |
| Department leads and AI employees | `packages/db/migrations/0006_seed_org_registry.sql` | Baseline registry: executive, engineering, marketing, quality offices. |
| Control-plane API | `apps/control-plane/src/api.ts` | Humans: session + PDP. Workloads: separate HMAC credential. Tenant comes from configuration, never the request body. |
| AI employee worker | `runtime/src/sscorps_runtime/worker.py` | Claims, steps, per-step checkpoints with SHA-256, resume from the last intact checkpoint, side-effect intents, senior review. Never writes task state. |
| Model + Tool Gateway | `runtime/src/sscorps_runtime/gateway.py` | Token checks, emergency stop, budget, idempotent model calls, usage and `ModelCallCompleted` telemetry; dispatches effects only through `exec.begin_dispatch()`. |
| Independent Verification Engine | `runtime/src/sscorps_runtime/verifier.py` | Fresh context by DB role. Claims are labelled `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` against gateway telemetry only. |
| Persistent memory | `runtime/src/sscorps_runtime/memory.py` | Bounded (200 entries per employee), redacted, non-authoritative; nothing reads it to decide a gate. |
| Telemetry vs AI claims | migration `0004` | The database forces `source = 'claim'` and the actor id for every event a worker inserts. |

## 2. Substitutes for open decisions

These run only when `SSCORPS_ENV` is `development` or `test`.

| Open decision | Local substitute | Production status |
|---|---|---|
| `OQ-ARC-01` identity provider | HMAC human sessions; HMAC workload credentials | `CANNOT_VERIFY` until an IdP is chosen |
| `OQ-ARC-04` model providers | `MockProvider` (deterministic, offline, no spend) | No real model has been called |
| `OQ-ARC-05` vault | Keys from the local `.env` | Not production-safe |
| Effect connectors | Sandbox connector writing to a local file | No external system is contacted |

## 3. Tests

| Test | Covers |
|---|---|
| `apps/control-plane/src/e2e.test.ts` | Directive → plan → human plan approval → maker → crash → resume from checkpoint without repeating a step → senior review → independent verification → `CQO` and `CLO` clearances → step-up Tier 4 approval → gateway dispatch → settlement. Also checks that hash chains verify, claims and telemetry stay separate, and effects go only to the sandbox. |
| `apps/control-plane/src/engine.test.ts` | Backlog `B5-02` #2, `B5-03`, `B5-04`, `B5-06`, `B5-08`, `B5-09`, `B5-10`, `B5-11`, `B5-14`, `B5-17`. |
| `apps/control-plane/src/orchestrator.test.ts` | Plan validation (unknown department, forward dependency, invented office, size limits, forced Tier 4). |
| `runtime/tests/test_runtime.py` | Verifier labels, TS/Python canonical JSON parity, token checks, memory redaction, mock provider. |

## 4. Known limits

- One pg8000 connection per runtime process. The workers are single-threaded, and the gateway serializes access to its connection.
- The plan approval decision and every Tier 4 decision need a human with step-up in the last 5 minutes. The engine refuses an AI principal regardless of the role it claims.
- Load, cost and the pgvector benchmark (`OQ-ARC-06`) are Phase 8 work.
