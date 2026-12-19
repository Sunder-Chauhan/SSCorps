# M5 Independent Re-review 2 (Phase 6 remediation, round 3)

**Document ID:** SSC-VAL-P6-003  
**Date:** 2026-12-18  
**Reviewer:** Independent verifier (fresh context, not the maker), in an isolated worktree at commit `614201e`  
**Subject:** commit `614201e`, the maker's fixes for [SSC-VAL-P6-002](M5-INDEPENDENT-REREVIEW.md)  
**Verdict (reviewer's words):** "M5 ready for Human CEO approval." The reviewer adds that this is "a readiness statement, not an approval", and that only the Human CEO approves M5.

The reviewer made no edits or commits. Its database use was read-only catalog queries; it did not reset or re-migrate the database. The report is condensed below without changing its findings. The maker's response is in §5; that response is the maker's own claim, and no one has verified it independently.

## 1. Gate results (run by the reviewer at `614201e`)

| Step | Result |
|---|---|
| `pnpm run check` | Exit 0. Docs: 0 broken links, 0 duplicate IDs. Secrets: passed. Contracts: up to date. Typecheck, lint and ruff: passed. No cycles, no clones, knip clean. |
| Licences | CONDITIONAL: 3 MPL-2.0 exceptions `PENDING_CLO` (lightningcss ×2, postcss-values-parser) |
| Vitest | 12 files, 100/100 passed |
| pytest | 10 passed |
| Migration integrity | `schema_migrations` sha256 for 0001–0009 match the files at `614201e` (CONFIRMED) |

## 2. Status of the SSC-VAL-P6-002 findings

| Finding | Status | Label | Reviewer's evidence (summary) |
|---|---|---|---|
| VER-P6R-001 High | CLOSED | CONFIRMED | `guard_bound_write` trigger (`0009:57-89`); `begin_dispatch` requires the assigned verifier (`0009:114-118`). Catalog check: bound roles can write only their own tables, the definer role has no BYPASSRLS, and FORCE RLS is on everywhere. The reviewer "found no way to write as another employee". |
| VER-P6R-002 High | PARTIALLY CLOSED | CONFIRMED | `childEnv` closes the harness path, and minting checks the employee. But §6 claimed a CLI supervisor used it, and at `614201e` none did. See VER-P6R2-002. |
| VER-P6R-003 Medium | PARTIALLY CLOSED | CONFIRMED | The database layer is closed; the control-plane API ignores the credential's projects. See VER-P6R2-001. |
| VER-P6R-004 Medium | CLOSED | CONFIRMED | Tokens carry purposes. The gateway checks purpose, stops and holds. The verifier accepts only the maker's step call for that step and cycle. |
| VER-P6R-005 Low | CLOSED | CONFIRMED | `0008:213-218`. Observation: editing an applied migration is acceptable only because 0008 never left the branch. |
| VER-P6R-006 Low | CLOSED | CONFIRMED | `0009:26-46`: numeric `exp`, a real employee in the right role, tenant-owned projects, a transaction-keyed binding. |
| VER-P6R-007 Low | PARTIALLY CLOSED | CONFIRMED | The key is claimed before the provider call, but released only on `ConnectionError`. See VER-P6R2-003. |
| VER-P6R-008 Low | CLOSED | CONFIRMED | All listed tests exist and pass. |

Still open from SSC-VAL-P6-001:
- VER-P6-011: whether the Human CEO may clear or release an office gate. This is a governance decision for the Human CEO or an ADR.
- VER-P5-001: backlog items, non-blocking.

## 3. New findings

| ID | Severity | Finding | Failure scenario |
|---|---|---|---|
| VER-P6R2-001 | Medium | The control plane ignores the workload credential's `project_ids`. Claim, submit, review and verification-complete run tenant-wide (`api.ts:48-60`, `engine.ts:131-133`). | A credential for project A claims a READY task in project B of the same tenant, receives a project-B capability token, spends B's budget and submits B's artifact. |
| VER-P6R2-002 | Low | §6 overstated the VER-P6R-002 fix: no CLI supervisor used `childEnv`, and `cli.test.ts` did not test it. | A worker started by hand from a shell that loaded `.env` inherits the owner URL and both signing keys. |
| VER-P6R2-003 | Low | The gateway leaves a stuck `pending` key and leaks the budget reservation on any failure other than `ConnectionError` (`gateway.py:105-171`). | The provider raises `TimeoutError`: every retry of that step gets 409 indefinitely, and 0.05 stays in `spent`. |

The reviewer also recorded two observations that are not findings. First, bound workers can read other employees' memory and checkpoints within their own project, because RLS applies per project. Second, they can append `claim`-source events to other tasks' streams in their project; those events are attributed to the bound actor and the verifier never accepts them as evidence.

## 4. Verdict

The reviewer's verdict is "M5 ready for Human CEO approval", on these grounds:
- Both High findings are resolved at the security boundary that matters.
- The gate is green.
- There is no new High finding.

The reviewer listed these conditions for the Human CEO to weigh:
- VER-P6R2-001 to 003.
- VER-P6-011.
- The 3 MPL-2.0 licence exceptions.

The assurance offices (`CISO` / `CLO` / `CQO`) have not reviewed this report. Approval is `Tier 4` and belongs to the Human CEO.

## 5. Maker response (not independently verified)

The maker fixed all three new findings rather than leaving them as conditions. Details and tests are in [SSC-ARC-007 §7](../architecture/PHASE-6-IMPLEMENTATION.md).
