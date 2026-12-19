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
| `runtime/tests/test_runtime.py` | Verifier labels (full-quote rule), whole-artifact checks, TS/Python canonical JSON parity, token checks including contract-schema validation, memory redaction, mock provider. |
| `apps/control-plane/src/remediation.test.ts` | `VER-P6-002/006/008/014`: credential misuse (wrong role, self-minted key, other tenant, approval route), rework cycle with findings, fabricated claims labelled `SUSPECTED` with nothing dispatched. |
| `apps/control-plane/src/pdp.test.ts` | `VER-P6-011`: office gates. |
| `packages/db/src/security.test.ts` | Adds `VER-P6-001/003/004/005/007`: plan-bound intents, fail-closed tiers at dispatch, credential binding, revoked audit/outbox/idempotency writes, stale dispatch → `UNKNOWN`. |

## 4. Known limits

- One pg8000 connection per runtime process. The workers are single-threaded, and the gateway serializes access to its connection.
- The plan approval decision and every Tier 4 decision need a human with step-up in the last 5 minutes. The engine refuses an AI principal regardless of the role it claims.
- Load, cost and the pgvector benchmark (`OQ-ARC-06`) are Phase 8 work.

## 5. Remediation of the M5 independent review (SSC-VAL-P6-001)

Maker fixes for [SSC-VAL-P6-001](../validation/M5-INDEPENDENT-REVIEW.md). Status is the maker's claim until a fresh-context re-review confirms it. Database changes are in migration `0008_remediation_ver_p6.sql`.

| Finding | Fix | Test |
|---|---|---|
| `VER-P6-001` Blocker | Effect-type registry `org.effect_type` with tiers; unregistered types are Tier 4 (`sec.effect_tier`). The plan parser and `advanceVerified` take tiers from the registry, not from keywords. `record_side_effect_intent` refuses any effect not in the approved plan (type, target and payload). `begin_dispatch` re-checks the tier of the recorded effect. | `security.test.ts` (plan-bound intents, `bank.transfer` refused without Tier 4); `orchestrator.test.ts` |
| `VER-P6-002` High | Workers and verifiers receive only `SSCORPS_WORKLOAD_CREDENTIAL`, minted by the control plane for one employee and role (`issueWorkloadCredential`), bound to the tenant. No process but the control plane holds the workload key. | `remediation.test.ts` |
| `VER-P6-003` High | `sec.bind_workload` (SECURITY DEFINER, pgcrypto HMAC) verifies the credential per transaction and records tenant and actor. For worker and verifier roles, `sec.tenant_id()`/`actor_id()`/`actor_kind()` come from that binding; their own settings are ignored. | `security.test.ts` (unbound sees nothing; forged/expired/wrong-role/wrong-key refused; one transaction only) |
| `VER-P6-004` High | `INSERT` on `audit.audit_event` revoked from runtime and verifier. The control plane audits the verification verdict. | `security.test.ts`; `remediation.test.ts` (verdict audit row) |
| `VER-P6-005` Medium | Runtime `INSERT` on `exec.idempotency_key` and `exec.outbox` revoked. Gateway replays are bound to the token's task (`model:<task>`) and happen only after stop, hold and lease checks. | `security.test.ts` |
| `VER-P6-006` Medium | `work.task.rework_cycle`; checkpoints are keyed by (task, cycle, step). A rework claim carries the findings, and the worker passes them to the model. | `remediation.test.ts` |
| `VER-P6-007` Medium | `exec.mark_dispatch_unknown` (control plane only). Settlement marks dispatches with no result after 10 minutes as `UNKNOWN`, so the task moves to `RECONCILING`. | `security.test.ts` |
| `VER-P6-008` Medium | One claim per step, one evidence event per claim, and the quote must equal the recorded output. The verifier also checks every step is claimed once, no evidence is reused, and the artifact outputs equal the verified outputs. | `test_runtime.py`; `remediation.test.ts` (`--fabricate`) |
| `VER-P6-009` Medium | `releaseHold` goes through `transition()`, restricted to the hold-release mapping. | `engine.test.ts` |
| `VER-P6-010` Low | A superseded approval request is committed, then the refusal is reported. | covered by the e2e approval paths |
| `VER-P6-011` Low | Only the named office places, clears or releases its gate; the Human CEO places and releases `HUMAN_CEO` holds. This follows `AUTHORITY-MATRIX.md` line 38 ("independent hard veto"). Reversible assumption: if the Human CEO wants an override, it needs an ADR. | `pdp.test.ts`; `engine.test.ts` |
| `VER-P6-012` Low | Gateway: contract-schema validation of tokens, project stops and holds, active-attempt check for step and review calls, atomic budget reservation trued up after the call. | `test_runtime.py` |
| `VER-P6-013` Low | Claim-forcing uses role membership. `org.runtime_control` has `tenant_id`, RLS and a tenant-scoped key. | `security.test.ts` (forced `claim` + bound actor) |
| `VER-P6-014` Low | Added the negative tests in this table, a real `placeHold` lock-ordering test, and the fabricated-claim fault. | as listed |

Also changed: dependent tasks are released when their last dependency completes, in the same transaction (previously only on settlement).

Residual risks (open):

- The workload key is a local stub (`OQ-ARC-05` vault); the binding key sits in `sec.binding_key` (readable only by `sscorps_definer`). Production needs a vault and rotation.
- The verifier proves only that the model produced the quoted output. Whether that output is true is checked by the senior review and the office gates, not by the verifier.
- Superuser connections bypass binding and RLS. Production must never run application roles as superuser.

## 6. Remediation of the M5 re-review (SSC-VAL-P6-002)

Maker fixes for [SSC-VAL-P6-002](../validation/M5-INDEPENDENT-REREVIEW.md), in migration `0009_remediation_ver_p6r.sql` plus code. Status is the maker's claim until a fresh-context re-review confirms it.

| Finding | Fix | Test |
|---|---|---|
| `VER-P6R-001` High | A definer trigger `sec.guard_bound_write` on `verification_record`, `checkpoint` and `runtime_memory`. For bound sessions: a verifier records only its own verdict, on its assigned task, in `IN_VERIFICATION`, on the current digest; a checkpoint is written only under the writer's own active lease; memory is written and deleted only by its owner. `begin_dispatch` requires the pass of the task's assigned verifier. | `security.test.ts` (bound sessions …) |
| `VER-P6R-002` High | One allow-list of environment variables per process kind (`childEnv` in `@sscorps/adapters`), used by the test harness. (Correction, per SSC-VAL-P6-003: at `614201e` no CLI supervisor used it yet, and `cli.test.ts` did not test it; see §7.) Workers and verifiers get only their own database URL, URLs and their credential; never a key or the owner URL. The control plane and `sec.bind_workload` check the subject is an active employee whose role class fits the credential role. | `remediation.test.ts` (child settings); `security.test.ts` |
| `VER-P6R-003` Medium | The credential carries `project_ids`; the binding stores them; `sec.project_ids()` returns them for bound sessions and ignores the process's setting. Every project must belong to the credential's tenant. | `security.test.ts` |
| `VER-P6R-004` Medium | Capability tokens carry `purposes` (contract change); claims get `step` or `review`, the AI CEO gets `plan` or `chat`. `plan` and `chat` calls check project holds. Telemetry events record purpose, employee and idempotency key; the verifier accepts only the maker's `step` call for that step in the current rework cycle. | `test_runtime.py`; hallucination benchmark; `remediation.test.ts` |
| `VER-P6R-005` Low | Migration 0008 refuses to run while any emergency stop is active. | — (migration guard) |
| `VER-P6R-006` Low | `bind_workload` requires a numeric `exp`, an active employee in a matching role class, and non-empty tenant-owned projects; the binding is keyed on the transaction ID. | `security.test.ts` |
| `VER-P6R-007` Low | The gateway claims the idempotency key (placeholder row) before calling the provider; a concurrent duplicate gets 409; failures release the key and the budget reservation. | `remediation.test.ts` (one provider call per key) |
| `VER-P6R-008` Low | Added: gateway purpose/hold/stop-before-replay/lease tests; supersede committed; tenant isolation of stops; stale dispatch → `RECONCILING`; verification-fail rework to a passing verification; child settings. | as listed |

Open for the Human CEO: the `P6-011` question (may the Human CEO clear or release an office gate?). The MVP follows `AUTHORITY-MATRIX.md` ("independent hard veto") until an ADR says otherwise.

Residual risks added by this round:

- One binding key per database (`sec.binding_key`). Several workspaces on one database share it. Per-tenant keys come with the vault decision (`OQ-ARC-05`).
- On one developer machine, every process runs as the same OS user and can read `.env`. The allow-list keeps settings out of child environments, but it is not OS-level isolation. Production needs separate service accounts and a secret store.

## 7. Remediation of the M5 re-review 2 (SSC-VAL-P6-003)

The reviewer found M5 "ready for Human CEO approval" with three new findings. The maker fixed all three. These are maker claims; no one has verified them independently yet.

| Finding | Fix | Test |
|---|---|---|
| `VER-P6R2-001` Medium | `workload()` returns the credential's `project_ids`. Claim, submit, review and verification-complete run under those projects (`scopeOf(..., projectIds)`), so RLS hides every other project of the tenant. | `remediation.test.ts`: a project-A credential never gets the project-B task, and submitting to it returns 404; the same employee, credentialed for B, claims it. |
| `VER-P6R2-002` Low | The runtime refuses to start a worker or verifier whose environment holds a trusted-only setting: the owner, control, gateway or audit database URL, or the workload, token or session key. This applies to `sscorps-worker`, `sscorps-verifier` and the test driver. The supervisor that starts each process through `childEnv` ships with the Phase 9 CLI (`sscorps start`). | `test_runtime.py` (refusal); the end-to-end suites still pass through the guard. |
| `VER-P6R2-003` Low | Any failure between claiming the key and recording the result (a provider error of any type, or a database error while settling) releases both the key and the budget reservation. A connection failure returns 503; anything else returns 502 `PROVIDER_FAILED`. A `pending` claim older than 5 minutes, left by a crashed gateway, is taken over. | `remediation.test.ts`: a non-connection provider error returns 502, `spent` is unchanged, and the retry with the same key succeeds. |

Residual risk: if the gateway crashes between reserving the budget and settling, the 0.05 reservation stays in `spent`. This errs in the safe direction (it overstates spending) and is reconciled from `finops.usage_record` in production.
