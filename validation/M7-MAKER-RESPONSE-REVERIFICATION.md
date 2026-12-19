# M7 Maker-Response Re-verification (VER-P8R-001..005)

**Document ID:** SSC-VAL-P8-005  
**Date:** 2026-12-19  
**Verifier stance:** Independent verifier, fresh context, not the maker. This is **AI verification only. It is not Human CEO approval** and it does not clear any `CISO` / `CLO` / `CQO` hold (`SSC-GOV-002`).  
**Subject:** commit `4114c55` (maker fixes for VER-P8R-001..005 and the rest of PILOT-001) and the factual claims in `7d586d2`: [SSC-VAL-P8-001](M7-MVP-EVALUATION-REPORT.md) §2, §4, §5 and the §6.1 maker-response table, and [SSC-VAL-P9-001](M8-PRODUCTION-READINESS-REPORT.md). Checked out at `7d586d2` in an isolated worktree.  
**Method:** code reading, the gate, and mutation tests. Each mutation was run against the whole test file (no `-t` filter) and then reverted with `git checkout -- <file>`. No mutation remains. Database use: only what the test harness does, plus read-only catalog and row queries. No password, `.env` or main-checkout change. `sscorps install` / `init` were not run.

## 1. Gate at `7d586d2`

| Command | Result | Label |
|---|---|---|
| `pnpm run check` (env from the main checkout's `.env`) | Exit 0. Secrets: 198 files. Vitest **112 passed + 2 skipped** (13 files, 1 skipped). pytest **13 passed** | CONFIRMED |
| `SSCORPS_BENCH=1 vitest run apps/control-plane/src/load.test.ts` | 2/2 pass. Model calls `{"200":1,"402":39}`, spent 0.000018, ceiling 0.07 | CONFIRMED |
| Evidence-binding bench `run()` | 21 classes (19 fabrication + 2 truthful) × 300. 5,700/5,700 fabrications not confirmed. Truthful confirmed rate 1.0 (600/600) | CONFIRMED |

## 2. Findings table

| Item | Verdict | Evidence | Label |
|---|---|---|---|
| VER-P8R-001: the load test could not tell an atomic guard from a racy one | **FIXED** | `load.test.ts:71-73` sets ceiling 0.07 and adds a `NOT VALID` CHECK. The CHECK is dropped at `:86` and again in `afterAll` (`:23`). **Mutation:** `gateway.py:132-137` was replaced with a racy `SELECT` then `UPDATE`. It failed 4 of 4 runs (1 run with a 50 ms sleep, 3 runs without), each time with `{"200":1,"402":38,"500":1}`, which matches the report exactly. After the failed runs, `pg_constraint` had 0 rows named `load_test_no_overreservation`. A lost-update mutation (`SET spent = <read value> + r`) was caught in 1 of 2 runs, by the spent-equals-metered assertion. See VER-P8R2-004 | CONFIRMED |
| VER-P8R-002: the M7 report was stale | **PARTIALLY FIXED** | §6.1 now records the re-verification and the maker's responses, and §7 is accurate. Some stale figures remain (VER-P8R2-003) | CONFIRMED |
| VER-P8R-003: a project hold should block new directives | **FIXED** (AI planning is blocked) | `remediation.test.ts:184` expects 423. **Mutation:** with `gateway.py:219` changed to `if held and False:`, the test failed (`expected 201 to be 423`). The other 8 tests passed. Side effect: see VER-P8R2-002 | CONFIRMED |
| VER-P8R-004: a published `SSCORPS_DB_OWNER_PASSWORD` survives `init` | **FIXED** (init path) | `env.ts:58` now treats `PUBLIC_DEV_PASSWORDS` values as unset. `cli.test.ts:75-78` covers it. **Mutation:** with that clause removed, the test failed (`expected 'local-dev-only' not to be 'local-dev-only'`). `install` does not refuse a stale field by itself. Instead it relies on `rotateFromPublicOwnerPassword` (`commands.ts:86`), which was reviewed but not executed | CONFIRMED (rotation CANNOT_VERIFY by execution) |
| VER-P8R-005 (b): the dev-roles opt-in also requires `CI === 'true'` | **FIXED** in code | `dev-roles.ts:18`. GitHub Actions sets `CI=true`, and `ci.yml:32` sets the opt-in. No test. The code comment overstates the effect (VER-P8R2-005) | CONFIRMED (reading) |
| VER-P8R-005 (d): `start` warns at ≥ 50 projects | **FIXED** (warning only) | `commands.ts:188`. Discovery is `LIMIT 50` (`:176`), so the warning fires at exactly 50 or more, as its text says. No test | CONFIRMED (reading) |
| VER-P8R-005 (a), (c) | Open, as disclosed | The report tracks both with CISO-008 | CONFIRMED |
| PILOT-001 (rest): a child's `error` event calls `stop()` | **PARTIALLY FIXED** | `commands.ts:199`. On Windows, `uv` and `pnpm` start through `shell: true` (`commands.ts:19`). When the command is missing, Node emits only `exit 1` and no `error`, so the handler never fires (VER-P8R2-001). As the maker disclosed, a child that exits early still does not stop the others | CONFIRMED |

## 3. New findings

| ID | Severity | Finding | Label |
|---|---|---|---|
| VER-P8R2-001 | Low | The PILOT-001 `error` handler does not cover the Windows pilot platform's normal failure. Every `uv` and `pnpm` child is spawned through a shell. A local probe of `spawn('<missing cmd>', [], { shell: true })` produced only `exit 1`. Without a shell, the same call produced `error ENOENT`. So if `uv` is missing, the control plane keeps running alone. The fix: treat a non-zero early `exit` like `error`. Separately, M8 §2 lists PILOT-001 as "Fixed in `17abbc3`", which contradicts M7 §6.1 | CONFIRMED |
| VER-P8R2-002 | Low | A directive refused under a project hold is half-created. `orchestrator.ts:104-111` commits the `work.directive` row, and `finops.budget.ceiling += budget`, **before** the plan call at `:113-115` gets its 423. Rows left by the test run: directive `Held project`, status `open`, 0 tasks. The project ceiling was raised although no plan exists. No AI work runs, but a held project still accepts a directive and a budget increase | CONFIRMED |
| VER-P8R2-003 | Low | Stale or unsupported report figures. (1) The M7 §2 "Cost guard under load" row still describes ceiling 0.12 with 2 × 200 and 38 × 402, and §5 says "38 of 40". The test at `4114c55` uses 0.07, and I observed 1 × 200 and 39 × 402. (2) The §2 Regression row says engine 13, remediation 7, pdp 3. At `17abbc3` there are 14, 8 and 4 `it(` cases, yet the report says every figure was re-run at `17abbc3`. (3) The `4114c55` gate (112 + 2) appears only in the commit message, not in the report. (4) §5 says the `1460a75` fixes were "not independently verified until §6 below", but §6.1 does not list `1460a75` or VER-P6R2-001..003 (SUSPECTED overclaim). (5) The earlier re-verification in §6.1 has no Document ID to resolve | CONFIRMED ((4) SUSPECTED) |
| VER-P8R2-004 | Low | The VER-P8R-001 regression test is opt-in (`SSCORPS_BENCH`). It is one of the 2 tests skipped in `pnpm run check`, and `ci.yml` does not set `SSCORPS_BENCH`, so the racy-guard class is not guarded in the gate or in CI. The lost-update variant was caught only nondeterministically (1 of 2 runs) | CONFIRMED |
| VER-P8R2-005 | Info | The comment at `dev-roles.ts:17` says "a developer machine cannot switch it on". Running `CI=true` locally does switch it on. The control is a guard against mistakes, not a boundary. It is still limited to loopback hosts (`:15`) | CONFIRMED |

## 4. Overclaim check

- Neither report claims approval. Both say "Not approved" and leave `M7` / `M8` to the Human CEO (`Tier 4`). §6.1 correctly labels the maker's responses "not re-verified". I found no wording that implies approval.
- The numbers I checked match: Vitest 112 + 2, pytest 13, 21 classes, 5,700/5,700, 600/600, and the mutation output string. Exceptions are listed in VER-P8R2-003.
- M8 §7 is labelled as the maker's view that M8 is "ready for the Human CEO". No independent review of M8 as a milestone exists. This document checks only its factual claims.

## 5. Overall recommendation

**No AI-verification blocker remains. Ready to go to the Human CEO for the `M7` decision once the offices act.** VER-P8R-001, the main reason for the earlier "not ready", is fixed and shown by mutation. Every residual finding is Low or Info, and none weakens a security or authority control. Correcting VER-P8R2-003 before the decision is recommended but does not block it.

Two prerequisites from M7 §7 are still open and are not AI-closable:
- the `CQO` and `CISO` confirmations, or their holds;
- the `CLO` MPL-2.0 decision.

This recommendation is not an approval.
