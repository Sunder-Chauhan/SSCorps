# SSCorps — Phase 5 Architecture Backlog (Carried-Forward Findings)

**Document ID:** SSC-ARC-005  
**Version:** 1.0  
**Date:** 2026-12-18  
**Status:** Accepted as binding by Human CEO `Sunder-Chauhan` on 2026-12-18 (decision D4 of `SSC-VAL-M3-001`)  
**Source:** [Final Independent Review](../validation/PHASE-2-4-FINAL-REVIEW-REPORT.md) (`SSC-VAL-P24-004`), findings `VER-P34F-003`–`009`; [M3 Fix Verification](../validation/M3-FIX-VERIFICATION-REPORT.md) (`SSC-VAL-P24-005`), findings `VER-P34M-003`–`008`; [M3 Blocker Re-Verification](../validation/M3-BLOCKER-REVERIFICATION.md) (`SSC-VAL-P24-006`), findings `VER-P34V-001`–`005`  
**Stance:** Maker proposal. Every item stays **open** until its correction is made, its tests exist and an independent verifier (fresh context) confirms it is closed. No item is waived by being listed here.

---

## 0. Status (2026-12-18, updated after `SSC-VAL-P5-001`)

Maker status only. Nothing here is closed until an independent verifier records it.

| Item | Document fix | Tests (maker, passing locally) | Independently verified |
|---|---|---|---|
| `B5-01` emergency-stop row | Done (`SSC-ARC-001` §17.3, 22 rows) | PDP and engine: `engine.test.ts` (B5-06 test covers global stop lift) | No |
| `B5-02` ledger name/status | Done (`SSC-ARC-001` §12.2, `SSC-ARC-004` §2) | (1) schema enum test, (3) grant test: done (`packages/db/src/security.test.ts`). (2) transition property test: done (`engine.test.ts`) | No |
| `B5-03` lease expiry during effects | Done (`SSC-ARC-003` `ClaimTask` mode, `SSC-ARC-004` §4.2, `SSC-ARC-001` §9.1/§19.2, identity runbook) | Done: expired lease keeps `EXECUTING_EFFECTS`/`RECONCILING` (`engine.test.ts`); crash + resume (`e2e.test.ts`) | No |
| `B5-04` employee vs spec lifecycle | Done (`SSC-ARC-001` §9.1) | Attempt records spec version: done (`engine.test.ts`); spec registry versioning: Phase 7 | No |
| `B5-05` `StepCompleted` / single catalogue | Done (`SSC-ARC-003` §2.1) | (2) contract: envelope schema lists it and types are generated (`pnpm contracts:check`). (1) docs event-name check: open | No |
| `B5-06` AI resume of human pause | Done | Contract tests in TS and Python (`allowedTransition` with `pausedByKind`); PDP end-to-end: done (`engine.test.ts`) | No |
| `B5-07` hybrid site boundary | Done (`SSC-ARC-001` §4.3, `RB-02` step 3a) | Run on the first hybrid site (`CANNOT_VERIFY` until one exists) | No |
| `B5-08` / `B5-17` pre-hold state | Done (`hold_task`) | Mapping tests done; overlapping-hold and dispatched-hold tests: done (`engine.test.ts`) | No |
| `B5-09` atomic dispatch re-check | Done (`SSC-ARC-001` §12.3; `exec.begin_dispatch()`) | Concurrency test: done (`engine.test.ts`) | No |
| `B5-10` human-only retry | Done | Contract test (FAILED→READY human only) done; retry refused after dispatch: done (`engine.test.ts`) | No |
| `B5-11` timeouts keep effect states | Done (`SSC-ARC-001` §11.3) | Lease-expiry injection: done (`engine.test.ts`); step-timeout injection: open | No |
| `B5-12` function hardening | Done (migration 0003) | Done: definer ownership, pinned `search_path`, no PUBLIC `EXECUTE`, result functions refused to other roles | No |
| `B5-13` per-table grants, trusted records | Done (`SSC-ARC-004` §3.4a) | Done after `VER-P6-004/005`: worker cannot write task state, assurance, ledger, audit, outbox or idempotency results (`security.test.ts`). Was wrongly marked done before migration 0008. | No |
| `B5-14` `NOT_COMMITTED` → `FAILED` | Done (`SSC-ARC-001` §11.2/§12.2) | Contract test (`RECONCILING→FAILED` human only) done; end-to-end: done (`engine.test.ts`) | No |
| `B5-15` `RB-13` restore step | Done | Restore drill (Phase 8) | No |
| `B5-16` `PLANNED` mapping | Done | Table-driven mapping test done (TS + Python parity) | No |
| `B5-18` human resolution needs step-up | Done (migration 0003) | Done: AI principal and stale step-up refused | No |

## 1. Rules for This Backlog

- **Not a silent deferral.** All seven items are open defects against `SSC-ARC-001`–`004` and the runbooks. Each has an owner, a correction, tests and a deadline gate.
- **Deadline gates:**
  - **`E5`:** fixed in the documents **before Phase 5 starts** (the documents Phase 5 scaffolds from must be correct).
  - **`T5`:** the documents are fixed before Phase 5 starts, and the listed tests are written in Phase 5 and pass before `M4`.
  - Nothing is allowed to slip past `M4`.
- **Severity** is the reviewer's (all Low). **Class** says what kind of defect it is. Two items (`B5-01`, `B5-06`) touch human authority, so they are raised to `E5` whatever their severity.

## 2. Backlog Summary

| ID | Finding | Class | Severity | Gate | Owner (review authority) | Owning documents |
|---|---|---|---|---|---|---|
| `B5-01` | Emergency stop missing from the approval table | Governance mapping | Low | `E5` | `CISO` + `CQO`; Human CEO accepts | `SSC-ARC-001` §17.3 |
| `B5-02` | Side-effect ledger name and status inconsistent | Data-model consistency | Low | `T5` | `CDO` + `CTO` | `SSC-ARC-001` §12.2–12.3; `SSC-ARC-004` §2–3 |
| `B5-03` | Lease-expiry recovery during external actions | Reliability / recovery | Low | `T5` | `CTO` + `CDO` + `CQO` | `SSC-ARC-001` §9.2, §12.3; `SSC-ARC-003` §4.4; `SSC-ARC-004` §4.2; `RB-03`, `RB-13` |
| `B5-04` | AI employee lifecycle diagram ambiguity | Modelling | Low | `T5` | `CHRO` + `CISO` | `SSC-ARC-001` §9.1; `SSC-ARC-003` §3; `SSC-ARC-004` §2 |
| `B5-05` | Missing event type (`StepCompleted`) | Contract completeness | Low | `T5` | `CTO` | `SSC-ARC-003` §2.1; `SSC-ARC-001` §11.1 |
| `B5-06` | AI executive can resume a human-paused task | Governance / authority | Low | `E5` | `CISO`; Human CEO accepts | `SSC-ARC-003` §3; `SSC-ARC-001` §11.2 |
| `B5-07` | Missing hybrid-site trust boundary in diagram | Security-boundary documentation | Low | `T5` | `CISO` + `CTO` | `SSC-ARC-001` §4.3, §19; `RB-02` |

## 3. Items

### `B5-01` — Emergency stop missing from the approval table (`VER-P34F-003`)
- **Defect:** §17.3 says it maps every `SSC-GOV-002` §2 row, but has 21 rows against the matrix's 22. "Emergency company-wide stop / task kill" (`AUTHORITY-MATRIX.md` row 50) is missing. Its approvers appear only in prose (§11.2 rules, `SSC-ARC-003` §3).
- **Correction:** add the row:
  - **Activate a stop:** `human_ceo`, `human_admin` or the `CISO` office. Activation is a safety action and needs no prior approval.
  - **Lift a global stop:** `HumanApproval` by `human_ceo` only.
  - **Lift an employee, integration or project stop:** `HumanApproval` by `human_ceo` or an authorized `human_admin`.
  - Also add a document check that counts matrix rows against table rows.
- **Tests:**
  - (1) Docs CI check: the row count in §17.3 equals the row count in `SSC-GOV-002` §2 and every activity name matches.
  - (2) PDP unit tests: an AI principal cannot lift a stop; `human_admin` cannot lift a global stop.
  - (3) Integration test: a global stop moves `READY`/`RUNNING` tasks to `PAUSED` within one lease interval.

### `B5-02` — Side-effect ledger naming and status inconsistency (`VER-P34F-004`)
- **Defect:** the ledger appears under two names:
  - `exec.side_effects`, with status `COMPENSATED`, in `SSC-ARC-001` §12.
  - `exec.side_effect`, with status `CANCELLED_BEFORE_COMMIT`, in `SSC-ARC-004` and in the grant rules.
  Neither status set is complete, and the grant exclusion names a different table from the one the ledger is described under.
- **Correction:**
  - Use one name: `exec.side_effect` (the singular-table convention of `SSC-ARC-004`).
  - Use one status set everywhere, with its allowed transitions written down: `INTENT_RECORDED`, `DISPATCHED`, `COMMITTED`, `FAILED`, `UNKNOWN`, `CANCELLED_BEFORE_COMMIT`, `COMPENSATED`.
  - `COMPENSATED` is set only by a separately approved compensation task.
- **Tests:**
  - (1) Schema test: the ledger table name and status enum match the documents.
  - (2) Property test of the status transitions: there is no path back to `INTENT_RECORDED`, and nothing reaches `COMMITTED` without passing `DISPATCHED`.
  - (3) Grant test: `sscorps_runtime` cannot `INSERT`/`UPDATE` the ledger table directly.

### `B5-03` — Lease-expiry recovery during external actions (`VER-P34F-005`)
- **Defect:** some wording still sends tasks back to `READY` when a lease expires or an identity is revoked (`SSC-ARC-004` §4.2 step 1, `RB-03`, `SSC-ARC-001` §9.2). Meanwhile `ClaimTask` only claims `READY` tasks. So a task partway through its external actions has no way to resume where it was, and the documents contradict the rule that such a task resumes in `EXECUTING_EFFECTS`.
- **Correction:**
  - Add the clause "unless the task is in `EXECUTING_EFFECTS` or `RECONCILING`, in which case it keeps that state" to every lease-expiry and revocation passage.
  - Add `ClaimTask{…, mode: work | effects}`. `effects` mode claims only `EXECUTING_EFFECTS` tasks. It is served only to workers whose role allows effect execution, and dispatch always passes the gateway re-check.
  - `RECONCILING` tasks are never auto-claimed.
- **Tests:**
  - (1) Fault-injection test: kill a worker after `DISPATCHED` and before the result. Recovery reconciles the effect, never re-sends it, and the task stays in `EXECUTING_EFFECTS`.
  - (2) Kill the worker after `INTENT_RECORDED`. The new attempt dispatches only after the gateway re-check.
  - (3) Revoke a workload identity mid-effects. The task keeps its state, and no claim succeeds with the revoked identity.
  - (4) A `RECONCILING` task is never claimed.

### `B5-04` — AI employee lifecycle diagram ambiguity (`VER-P34F-006`)
- **Defect:** `ACTIVE → PENDING_APPROVAL` "(old version stays active)" contradicts itself. Following that arrow, the employee is no longer `ACTIVE`, and `PENDING_APPROVAL → DRAFT` would demote a live employee.
- **Correction:** split it into two state machines.
  - **Employee:** `PROVISIONING → ACTIVE ⇄ SUSPENDED → RETIRED`.
  - **Spec version:** `DRAFT → PENDING_APPROVAL → APPROVED | REJECTED`, then `APPROVED → SUPERSEDED`.
  - An employee always runs exactly one `APPROVED` spec version. Approving a new version switches over atomically at the next lease boundary.
- **Tests:**
  - (1) State-machine tests for both machines.
  - (2) Rejecting a new spec leaves the employee `ACTIVE` on the old version.
  - (3) Tokens minted after switch-over carry only the new spec's tools; tokens from before switch-over expire, or are revoked if permissions shrank.

### `B5-05` — Missing event type (`VER-P34F-007`)
- **Defect:** `StepCompleted` is used (`SSC-ARC-001` §8 and §11.1) but is not in the `SSC-ARC-003` §2.1 message table. The §11.1 list also omits `ConsentRecorded` and `ExecutionResumed`.
- **Correction:**
  - Add `StepCompleted{attempt_id, step_seq, checkpoint_id, output_refs[]}` to §2.1.
  - Make §2.1 the single event catalogue; §11.1 links to it instead of listing events.
- **Tests:**
  - (1) Docs CI check: every event name used in `SSC-ARC-001`/`003`/`004` and the runbooks exists in §2.1.
  - (2) Contract test, once JSON Schemas exist (Phase 5): every message type has a schema and generated Zod/Pydantic types.

### `B5-06` — AI executive can resume a human-paused task (`VER-P34F-008`)
- **Defect:** `ResumeTask` through the "owning executive approval queue" lets an AI executive undo a human's pause. That is a weaker form of the matrix's task-kill control and goes against the human-authority rules.
- **Correction:**
  - Record `paused_by {kind, id}` on every pause.
  - A pause placed by a human or by an emergency stop can be lifted only by a human: the pausing human's role level or above, or `human_ceo`.
  - A pause placed by an AI executive for its own scope can be lifted by that executive or a human.
  - The PDP enforces this, and `SSC-ARC-003` §3 is updated.
- **Tests:**
  - (1) PDP tests: an AI principal resuming a human pause gets `DENIED`.
  - (2) An end-to-end test with a human pause, an AI resume attempt and an audit record.
  - (3) A regression test that an emergency stop is never lifted through `ResumeTask`.

### `B5-07` — Missing hybrid-site trust boundary (`VER-P34F-009`)
- **Defect:** the §4.3 boundary diagram does not show the hybrid operator site as its own trust boundary, and has no worker→control-plane edge even though the egress rule allows that path.
- **Correction:**
  - Add a `Hybrid site` subgraph with site-local `worker`/`gateway` (and optional `verifier`), each with its own identity, connecting outbound-only over mTLS. Add the worker→control-plane edge.
  - Add a hybrid variant of `RB-02` step 3: from the site, only outbound connections to the control plane, PostgreSQL proxy, OTel and object storage work; inbound to the site is refused.
- **Tests:**
  - (1) `RB-02` hybrid egress and ingress probe, documented and run on the first hybrid site.
  - (2) Revoking a site certificate stops all claims from that site.
  - (3) A residency test: a tenant pinned to the site gets no out-of-region model call.

## 4. Items Added by `SSC-VAL-P24-005` (Fix Verification of `66466d3`)

The two Medium M3 blockers `VER-P34M-001`/`002` are tracked in the [M3 Decision Package](../validation/M3-DECISION-PACKAGE.md) and are not deferred here. The remaining six items are carried forward:

| ID | Finding | Severity | Gate | Owner | Correction | Tests |
|---|---|---|---|---|---|---|
| `B5-08` | `VER-P34M-003`: no field records the pre-hold state. *Document fix made with the M3 blocker fixes (`hold.pre_hold_state`); still open until independently verified and tested* | Low | `E5` | `CDO` + `CISO` | Add `hold.pre_hold_state`; release may only restore that state | Release always restores the recorded state; a release from `EXECUTING_EFFECTS` never yields `READY` |
| `B5-09` | `VER-P34M-004`: dispatch re-check is incomplete and not atomic | Low | `T5` | `CISO` + `CTO` | Re-check review, verification, clearance, approval and every active hold. Refuse external-effect calls without an intent id. Do the re-check and the `DISPATCHED` mark in one transaction (`FOR SHARE` on the task; hold placement takes `FOR UPDATE`) | Concurrency test: a hold placed during dispatch blocks it or is ordered after it; a call with no intent id is refused |
| `B5-10` | `VER-P34M-005`: no human-only retry command. *`RetryTask` (human-only) added with the M3 blocker fixes; the `ResumeTask`/`ReassignTask` restriction is still open* | Low | `E5` | `CISO`; Human CEO accepts | Add a human-only `RetryTask`, refused if any effect left `INTENT_RECORDED`/`CANCELLED_BEFORE_COMMIT`. Restrict `ResumeTask`/`ReassignTask` from `FAILED` to humans | PDP tests: AI principal `DENIED`; a retry after any dispatch is refused |
| `B5-11` | `VER-P34M-006`: timeouts send tasks to `READY` | Low | `T5` | `CTO` | Add an exception for `EXECUTING_EFFECTS`/`RECONCILING`; escalate instead | Timeout injection keeps the state and raises an escalation |
| `B5-12` | `VER-P34M-007`: privileged function hardening unspecified | **Medium** | Phase 6 DDL gate | `CISO` + `CDO` | Specify `REVOKE EXECUTE … FROM PUBLIC`, a pinned `search_path`, a dedicated non-login owner and caller/context checks | Negative tests as `sscorps_runtime`: `EXECUTE` on result functions fails; `search_path` hijack fails |
| `B5-13` | `VER-P34M-008`: worker `exec` grants too broad; trusted-record schemas unstated | Low | `T5` | `CDO` + `CISO` | Per-table runtime grants. The gateway trusts only `work.tasks` and `assurance` records the worker cannot write. State the `verification_record`/`gate_record`/`hold` schemas | Grant tests: the worker cannot write `assurance`, `work.tasks.state`, `exec.idempotency_keys` or `exec.outbox` directly |


### 4.1 Items Added by `SSC-VAL-P24-006` (Re-Verification of `75e44c5`)

| ID | Finding | Severity | Gate | Owner | Correction | Tests |
|---|---|---|---|---|---|---|
| `B5-14` | `VER-P34V-001`: `NOT_COMMITTED` / `NOT_FOUND` have no ledger status and no task transition after resolution; the writer of the move to `RECONCILING` is unnamed | Low | `T5` (with `B5-02`) | `CDO` + `CTO` | Map `NOT_COMMITTED` → effect `FAILED` (with resolver and evidence) and add `RECONCILING → FAILED`. `NOT_FOUND` stays `UNKNOWN`. The control plane is the sole task-state writer | A resolution to `NOT_COMMITTED` never yields `COMPLETED`; state-writer grant test |
| `B5-15` | `VER-P34V-002`: `RB-13` restore step 5 says "mark `COMMITTED`" with no defined path | Low | `E5` | `COO` + `CISO` | Route through `ReconcileSideEffect` (gateway) or `ResolveSideEffect` (human); never direct DB writes | Restore drill: no direct ledger write appears in the audit log |
| `B5-16` | `VER-P34V-003`: `PLANNED` has no release mapping; "restores exactly" contradicts the `RUNNING`/`SUBMITTED` mappings | Low | `E5` | `CTO` + `CQO` | Add `PLANNED → PLANNED`; relabel the diagram arrow "pre-hold READY/RUNNING"; reword to "refuses a release whose target differs from the mapped target" | Table-driven test: every pre-hold state maps to exactly one release target |
| `B5-17` | `VER-P34V-004`: a single `pre_hold_state` column cannot serve holds covering many tasks | Low | `T5` (with `B5-08`) | `CDO` | Add `hold_task(hold_id, task_id, pre_hold_state, placed_at)` | Overlapping project and task holds: the earliest per-task state wins; release waits for the last hold |
| `B5-18` | `VER-P34V-005`: the human-only resolution rests only on the PDP, because `sscorps_control` also serves AI principals | Low | Phase 6 DDL gate (with `B5-12`) | `CISO` + `CDO` | The function checks that the caller is a human principal with fresh step-up auth (session context) | Negative test: an AI-principal session calling the function is refused |

## 5. Exit Criteria

The backlog is closed when all eighteen items are corrected in the owning documents, their tests exist (`E5` items' document checks before Phase 5 starts; `T5` items' tests before `M4`), and an independent verifier records each as closed.
