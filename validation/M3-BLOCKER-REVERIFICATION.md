# SSCorps — M3 Blocker Re-Verification (commit 75e44c5)
**Document ID:** SSC-VAL-P24-006  
**Version:** 1.0  
**Date:** 2026-12-18  
**Scope:** `75e44c5` vs its parent, in the context of branch `docs/m3-decision-package`  
**Verifier Stance:** Independent verifier in a fresh context (separate Claude Code subagent; did not author the reviewed material or the fix). AI verification only — not Human CEO approval.

Line references are to the files at `75e44c5`: ARC-001 = `TECHNICAL-ARCHITECTURE.md`, ARC-003 = `architecture/SERVICE-CONTRACTS.md`, ARC-004 = `architecture/DATA-ARCHITECTURE.md`.

## 1. Verdict

| Blocker | Verdict | Label | Evidence |
|---|---|---|---|
| `VER-P34M-001` (worker writes the effect outcome; no writer for reconcile or human results) | **CLOSED** | `CONFIRMED` | The sequence diagram now has the gateway write the result and the recovery worker do only a checkpoint with "no ledger write" (ARC-001:454–456). Step 3 makes the gateway the only writer of dispatch and `ReconcileSideEffect` results (ARC-001:432; ARC-003:104–105). Step 3a adds the human-only `ResolveSideEffect`: step-up auth, audited in the same transaction, never re-sends, and `NOT_FOUND` is never auto-resolved (ARC-001:433; ARC-003:74, 173). Grants: control has sole `EXECUTE` on the resolution function, gateway on the result function, runtime on neither (ARC-004:98–100). |
| `VER-P34M-002` (no release target for `FAILED`-after-dispatch / `PAUSED`) | **CLOSED** | `CONFIRMED` | `pre_hold_state` is stored (ARC-004:85). Release restores it. `PAUSED` and `FAILED` stay as they are, and overlapping holds keep the earliest state until the last hold is released (ARC-001:380–385). An explicit rule says no task with a `DISPATCHED`-or-later effect returns to `READY`/`RUNNING`/`IN_REVIEW` (ARC-001:386). The diagram arrows match the rule text (ARC-001:364–372), except for the issue in `VER-P34V-003`. |

**Overall:** at the document level, the two M3 architecture blockers are resolved. No path was found that lets an AI principal release a hold, record an effect outcome, retry a task, self-approve or automate Tier 4. Five residuals are **Low and not blocking** (§3). They belong in the Phase 5 backlog. M3 completion still needs recorded Human CEO approval.

## 2. Check Results

**A. Writers of effect outcomes — PASS (`CONFIRMED`).** Each outcome has exactly one writer:
- Dispatch results and `ReconcileSideEffect` results: the gateway, through `record_side_effect_result()`.
- Human resolution: the control plane, through `record_side_effect_resolution()`, only after the human-only `ResolveSideEffect` command.

Workers receive results read-only (ARC-001:432, 455). The diagram and the text agree. `NOT_COMMITTED` never re-sends; a new attempt needs a new intent on a newly approved digest (ARC-001:433). Residuals: `VER-P34V-001`, `-002`, `-005`.

**B. Hold release — PASS with Low residuals (`CONFIRMED`).**
- Every non-terminal state except `PLANNED` has a mapping.
- `RUNNING` → `READY` and `SUBMITTED`…`AWAITING_HUMAN` → `IN_REVIEW` are safe: effects are never dispatched before `EXECUTING_EFFECTS` (ARC-001:429), and `FAILED → READY` requires "never dispatched".
- `RetryTask` is human-only and `DENIED` otherwise (ARC-003:75), which matches ARC-001:373 and 389.
- Residuals: `VER-P34V-003` and `-004`.
- The `ResumeTask`/`ReassignTask` route out of `FAILED` (ARC-003:81) is still open. It is already tracked as `B5-06`/`B5-10` and was not made worse.

**C. Regressions — PASS.**
- The new commands use existing error codes (`DENIED`, `NOT_FOUND`; ARC-003:148, 173).
- The new function/role grants are consistent across ARC-001 §12.3 and ARC-004 §3.
- `ReleaseHold` stays human-only (ARC-003:73; ARC-001:548).
- The changed Mermaid diagrams use valid `stateDiagram-v2`/`sequenceDiagram` syntax on inspection (they were not rendered).
- The `B5-08`/`B5-10` annotations correctly stay "open until verified and tested".
- Link / Document-ID / `SSC-*` check (throwaway node script): 77 files, 68 IDs, 0 broken links, 0 duplicate IDs, 0 unresolved references. The `SSC-SOP-ENG-001` schema example is a placeholder and was excluded. `SSC-VAL-P24-006` does not collide with any existing ID.

## 3. New Findings

| ID | Severity | M3 blocker | Location | Issue | Fix |
|---|---|---|---|---|---|
| `VER-P34V-001` | Low | No | ARC-001:359–360, 433; ARC-004:80; ARC-003:105 | `NOT_COMMITTED` and `NOT_FOUND` have no ledger status (the enum lacks both), and no task transition follows a `NOT_COMMITTED` resolution. `RECONCILING` goes only to `EXECUTING_EFFECTS` or `COMPLETED` ("all effects settled"), so a task could complete with an effect that never happened. Also, no writer is named for the task's move to `RECONCILING`: the gateway has read-only task state. | Map `NOT_COMMITTED` → `FAILED` (with resolver + evidence). Add `RECONCILING → FAILED: human resolved NOT_COMMITTED`. `NOT_FOUND` leaves the status `UNKNOWN`. Name the control plane as the writer of task state. Fold into `B5-02`. |
| `VER-P34V-002` | Low | No | `security/runbooks/INCIDENT-AND-RECOVERY-RUNBOOKS.md`:68 | Restore step 5 tells DevOps/DBA to "mark `COMMITTED`" without naming the path. This reads as a direct ledger write outside the gateway and `ResolveSideEffect`. | Route it through `ReconcileSideEffect` (gateway) or `ResolveSideEffect` (human); never direct DML. |
| `VER-P34V-003` | Low | No | ARC-001:364, 380–387 | `PLANNED` has no release mapping. The `READY` arrow label ("pre-hold state before SUBMITTED") would cover `PLANNED`, which would skip plan approval. "Restores exactly" and "PDP refuses any release whose target differs from `pre_hold_state`" (ARC-001:387) contradict the `RUNNING→READY` and `SUBMITTED…→IN_REVIEW` mappings; it fails closed, but it is wrong. | Add `PLANNED → PLANNED`. Relabel ARC-001:364 "pre-hold READY/RUNNING". Reword ARC-001:387 as "differs from the mapped target of `pre_hold_state`". |
| `VER-P34V-004` | Low | No | ARC-004:85 | `pre_hold_state` is a single attribute on `hold` "per affected task". A project, employee or integration hold that covers many tasks needs one row per task, and the "earliest hold" rule needs per-task ordering. (`SUSPECTED` design gap.) | Add `hold_task(hold_id, task_id, pre_hold_state, placed_at)`. Fold into `B5-08`. |
| `VER-P34V-005` | Low | No | ARC-004:98; ARC-003:72, 81 | `sscorps_control` also runs AI-principal commands (`PlaceHold`, the executive queues). So the human-only rule for `record_side_effect_resolution()` rests only on the PDP. (`SUSPECTED`.) | The function itself should check that `app.actor_role` is a human principal with a fresh step-up, and refuse otherwise. Fold into `B5-12`. |

## 4. CANNOT_VERIFY
- Rendering of the changed Mermaid diagrams (inspected, not rendered).
- Runtime enforcement of every rule: no DDL, PDP or tests exist before Phase 5–6.
- Human CEO approval of M3: none is recorded in the reviewed material.
