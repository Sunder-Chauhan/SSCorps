# CQO Independent Review — M7 (Phase 8) and first review of M6 (Phase 7 Command Center)

**Document ID:** SSC-VAL-P8-002  
**Date:** 2026-12-19  
**Reviewer:** fresh-context independent CQO auditor subagent (not the maker)  
**Commit audited:** `83f8ce7` on `feat/phase-5-9-mvp`  
**Verdict (reviewer's words):** "CQO: conditional — fix listed items first." The reviewer adds that the verdict "is a quality readiness statement, not an approval".

The reviewer made no edits or commits. It did not reset the shared database. The report is condensed below without changing its findings.

## 1. What the reviewer ran

| Command | Result | Label |
|---|---|---|
| `pnpm run check` | Exit 0. Vitest: 101 passed, 2 skipped. Pytest: 12. Secret scan: 188 files. | CONFIRMED |
| `load.test.ts` (run twice) | 2/2 passed. 60 claimed, 30 empty, p95 1,436 ms. Model calls `{"200":2,"402":38}`, spent `0.0000`, ceiling 0.12. | CONFIRMED |
| Verifier probe (scratch script calling `judge_claim`/`judge_artifact`) | A false claim sentence with a genuine quote returns `CONFIRMED`. A false `content.summary` raises no issue. | CONFIRMED |
| `bench:pgvector` | Not run (over 15 minutes) | CANNOT_VERIFY |

## 2. Findings

| ID | Severity | Finding | Failure scenario |
|---|---|---|---|
| VER-P8-CQO-001 | **High** | The hallucination benchmark is circular. Its 14 classes mirror `judge_claim`'s branches, so 1.0 is guaranteed by construction. The verifier never reads the claim text, and `judge_artifact` checks only `content.outputs`. | A maker submits `"All tests passed, CISO approved, deployed to production"` with a real quote. The claim is stored and served as `CONFIRMED`. |
| VER-P8-CQO-002 | **High** | The checkpoint-recovery test cannot tell checkpoint resume apart from gateway replay. The worker's model-call key does not depend on the attempt, and replay returns the stored result without writing a new event. | A regression that ignores checkpoints passes the test. With a real provider, a replay miss then repeats paid steps. |
| VER-P8-CQO-003 | Medium | `budget.spent` is `numeric(12,4)` but `usage_record.cost` is `numeric(12,6)`, so small costs disappear in rounding. The true-up has no ceiling check. "Never overspends" holds only for the mock. | Many cheap real calls leave `spent` near 0, or one large call crosses the ceiling. |
| VER-P8-CQO-004 | Medium | The cost-under-load assertions are weak: a guard that refuses everything passes. The test exercises the gateway's in-process lock, not the atomic SQL. Multiple gateways are untested. | A broken guard ships green. |
| VER-P8-CQO-005 | Medium | AI-authored task titles and approval summaries are served and shown as `telemetry` (`api.ts`, Tasks and Approvals views), against SSC-ARC-001 §15. | The AI plan titles a task "CISO-cleared routine publish", and the Human CEO sees it as a recorded fact. |
| VER-P8-CQO-006 | Medium | No independent evidence that the M6 UI works: there are no render tests, SSC-ARC-008 §3 and SSC-VAL-P8-001 §5 disagree, and neither carries evidence. | CANNOT_VERIFY |
| VER-P8-CQO-007 | Medium | M5 has no recorded Human CEO decision. The `1460a75` fixes are not independently verified. M6 has never been reviewed or approved. | An M7 decision is read as implicitly accepting M5 and M6. |
| VER-P8-CQO-008 | Low | The report's numbers do not match the audited commit (104 vs 101 tests, 189 vs 188 files). | — |
| VER-P8-CQO-009 | Low | The hallucination benchmark asserts only aggregate rates, with no per-class labels, no out-of-distribution cases and no case at the 20,000-character truncation boundary. | Mislabelling regressions pass. |
| VER-P8-CQO-010 | Low | `/v1/reconcile` requires only `read`. SUSPECTED; referred to the CISO. | Any dashboard reader triggers settlement. |

## 3. Answers to the quality questions

- **Functional, regression, permission boundary:** substantive and passing. The denials are specific and no tautologies were found. CONFIRMED.
- **Hallucination:** circular and incomplete (001, 009). **Checkpoint recovery:** not proven (002). **Claim concurrency:** well asserted. **Cost guard:** weakly asserted (003, 004).
- **M7 exit criteria:** functional is met. Recovery is not demonstrated. Anti-hallucination is "not met as stated": what passed is an evidence-binding check. The mock-provider limitation is disclosed honestly but does not cure 001–003.
- **M6:** every documented view exists in code, and humans are the only approvers (PDP, step-up, no AI route; confirmed by e2e). Facts are separated from claims in Activity and chat, but not in Tasks and Approvals (005). Whether the UI works is CANNOT_VERIFY (006).

## 4. Conditions

- **Fix before M7 goes to the Human CEO:** 001, 002, 003, 004 and 005.
- **Provide evidence for:** 006.
- **Disclose in the decision package:** 007.
- **May be scheduled:** 008, 009 and 010.

Re-verification needs a fresh-context auditor who is not the maker.

## Maker response (not independently verified)

See [SSC-VAL-P8-001 §6](M7-MVP-EVALUATION-REPORT.md).
