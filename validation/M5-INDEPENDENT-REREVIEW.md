# M5 Independent Re-review (Phase 6 remediation)

**Document ID:** SSC-VAL-P6-002  
**Date:** 2026-12-18  
**Reviewer:** Independent verifier (fresh context, not the maker), in an isolated worktree at commit `a50e4d7`  
**Subject:** commit `a50e4d7`, the maker's fixes for [SSC-VAL-P6-001](M5-INDEPENDENT-REVIEW.md)  
**Verdict (reviewer's words):** "M5 not ready." It is blocked by VER-P6R-001 and VER-P6R-002, both High. "Only the Human CEO approves M5."

The reviewer made no edits. Its database probes ran inside `BEGIN … ROLLBACK`. The report is recorded below, unchanged except for formatting. The maker's response is in §4; it is the maker's own claim and has not been verified.

## 1. Status of each SSC-VAL-P6-001 finding

| Finding | Status | Label | Evidence |
|---|---|---|---|
| P6-001 | Closed | CONFIRMED | Intents must match the plan: `0008:38-42`. Unregistered effect types fail closed to Tier 4 at dispatch: `0008:13-14,85-89`. Plan tiers come from the registry. The `bank.transfer` test passes. |
| P6-002 | Partially closed | CONFIRMED | The signing key is filtered out of child processes. Each child still inherits every database URL, including the superuser URL. See P6R-002. |
| P6-003 | Partially closed | CONFIRMED | Tenant and actor come from the binding. The project scope is still chosen by the process, and writes are not stamped with the bound actor. See P6R-001 and P6R-003. |
| P6-004 | Closed | CONFIRMED | `0008:181`. The control plane writes the VerificationVerdict audit row. |
| P6-005 | Closed in code, partly tested | CONFIRMED (grants) / SUSPECTED (replay) | The grants are revoked and tested. Replay is scoped `model:<task>` after the stop and lease checks. That replay ordering is not tested. |
| P6-006 | Closed | CONFIRMED | `rework_cycle`. Only the review rework path is tested, not verification fail → re-verify → complete. |
| P6-007 | Closed in code | CONFIRMED | `0008:191-210`. There is no end-to-end crash-injection test. |
| P6-008 | Closed, with a documented limit | CONFIRMED | `verifier.py:26-56`. Residual: see P6R-004. |
| P6-009 | Closed | CONFIRMED | `releaseHold` goes through `transition()`, with a test. |
| P6-010 | Closed in code | CONFIRMED (code) | No test asserts that the supersede is committed. |
| P6-011 | Partially closed | CONFIRMED | Only the named office decides, with tests. Whether the Human CEO may clear an office gate is not ratified and needs a Human CEO or ADR decision. |
| P6-012 | Partially closed | CONFIRMED | The `plan` and `chat` purposes skip the hold and attempt checks (P6R-004). Only the schema check is tested. |
| P6-013 | Closed | CONFIRMED | Role membership; `runtime_control` has tenant RLS. There is no cross-tenant stop isolation test. |
| P6-014 | Partially closed | CONFIRMED | Gaps are listed in P6R-008. |
| VER-P5-001 | Partially closed (unchanged) | CONFIRMED | B5-05(1), B5-11 step-timeout injection, B5-04 (Phase 7) and B5-07 are still open. The backlog marks these non-blocking. |

## 2. New findings

| ID | Severity | Label | Finding | Recommended fix |
|---|---|---|---|---|
| VER-P6R-001 | High | CONFIRMED (probe) | A bound session can still write in another employee's name. A verifier bound as `cqo-verifier-01` inserted a `verification_record` with `verifier_id='ai-ceo'`; `begin_dispatch` accepts any verifier other than the maker and reviewer. Worker `eng-maker-01` inserted a checkpoint into `mkt-maker-01`'s task (checkpoint poisoning), inserted memory as another employee and deleted other employees' memories. | Force `verifier_id`, `employee_id` and the checkpoint attempt owner to `sec.actor_id()` for bound sessions; negative tests. |
| VER-P6R-002 | High | CONFIRMED (code) | Each worker and verifier child inherits every database URL except the 3 keys, including the owner (superuser) and gateway URLs. The gateway role is GUC-trusted. `issueWorkloadCredential` mints any employee in any role without checking `org.employee`. | Allow-listed environment per role; validate employee, role and status at minting; test the child environment. |
| VER-P6R-003 | Medium | CONFIRMED (probe) | `app.project_ids` is still set by the process; an empty value gives the whole tenant. | Carry project IDs in the credential and the binding. |
| VER-P6R-004 | Medium | CONFIRMED (code) | For `plan` and `chat` the gateway checks neither holds nor an active attempt, and the token does not restrict purpose. `judge_claim` does not check the evidence event's purpose, attempt, employee or cycle. | Bind purpose in the token; require `purpose='step'` and the maker's attempt and cycle in the verifier. |
| VER-P6R-005 | Low | CONFIRMED | `0008:213` deletes `org.runtime_control`, silently lifting active emergency stops (fails open). | Refuse the migration if any row is stopped, or migrate the rows. |
| VER-P6R-006 | Low | CONFIRMED (probe) | `bind_workload` accepts a credential with no `exp`, binds a subject that is not an employee, and keys the binding on `(pid, now())`. | Require `exp`; check employee status and role; key on the transaction ID. |
| VER-P6R-007 | Low | SUSPECTED | Two concurrent gateway requests with the same key both call the provider; the second insert fails with 500 and leaks the budget reservation. | Claim the key before calling the provider. |
| VER-P6R-008 | Low | CONFIRMED | Missing tests: gateway stop/hold/attempt/budget checks; supersede committed; tenant isolation of stops; settlement to `RECONCILING`; verification-fail rework to completion; replay binding; a child holds only its own credential. | Add them. |

## 3. Gate results (reviewer's run)

`pnpm run check` exit 0. Vitest 12 files, 89/89 passed, none skipped. Pytest 10 passed.

## 4. Maker response

See [SSC-ARC-007](../architecture/PHASE-6-IMPLEMENTATION.md) §6. A further fresh-context re-review is required before M5 can be put to the Human CEO. The P6-011 question (may the Human CEO clear or release an office gate?) is listed for the Human CEO's decision.
