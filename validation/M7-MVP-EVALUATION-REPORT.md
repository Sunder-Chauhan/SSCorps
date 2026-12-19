# MVP Audit & Evaluation Report (M7)

**Document ID:** SSC-VAL-P8-001  
**Date:** 2026-12-19  
**Phase / milestone:** Phase 8 — Testing, Benchmarking & Independent Audit (`M7`), per [SSC-PLAN-001](../MASTER-EXECUTION-PLAN.md)  
**Subject:** branch `feat/phase-5-9-mvp`. First audited at `83f8ce7`; remediated in `f2fd4c0` (audit fixes), `2b407d2` (CLI) and `17abbc3` (pilot fix). The figures in §2 are for `17abbc3`.  
**Status:** AUDITED, REMEDIATED, RE-VERIFIED (§6.2). **Human CEO approved 2026-12-19** (SSC-VAL-P9-002 D2). The `CQO` and `CISO` confirmations are still open, and this approval does not clear them.

**Revision 2026-12-19.** Updated after the office audits (SSC-VAL-P8-002/003/004). The first version's figures were wrong for the audited commit: it said 104 tests and 189 files, against 101 and 188 at `83f8ce7` (VER-P8-CQO-008). Every figure below was re-run at `17abbc3`.

Sections 1–5 are the **maker's evidence**: tests the maker wrote and ran. Under `SSC-GOV-002` they are not independent verification. Section 6 records the independent audits.

## 1. Scope and environment

- Windows 10, Node 24.11.1, pnpm 10.28.2, uv 0.13.9, Docker 29.7.2.
- PostgreSQL 17.12 with pgvector, local container, migrations 0001–0010. Database role passwords are generated per install (VER-P8-CISO-001).
- **The model provider is the deterministic mock** (`runtime/src/sscorps_runtime/provider.py`). No real model was called. Quality, hallucination and cost numbers therefore measure the platform's controls (verifier, gateway, budget), **not a real model's behaviour**. Real-model evaluation is `CANNOT_VERIFY` until a provider is approved (`OQ-ARC-01`) and the Human CEO authorises spend.
- Every effect runs against the local sandbox connector; nothing reached an external system.

## 2. Results against the Phase 8 test plan

| Area | Evidence | Result | Label |
|---|---|---|---|
| Functional | Full gate `pnpm run check` at `f2fd4c0`: Vitest 110 passed (2 opt-in load tests skipped), pytest 13, typecheck, lint, ruff, docs, contracts, secrets (197 files), cycles, duplication, knip. `17abbc3` adds 1 CLI database test (7 CLI tests pass) | Exit 0 | CONFIRMED (maker run) |
| End-to-end company flow | `e2e.test.ts` (7): plan → human approval → work → review → independent verification → `CQO` clearance → sandbox effect; Tier 4 publish needs `CLO` + step-up human | Pass | CONFIRMED (maker run) |
| Regression | The whole suite runs in the gate; each fix since `M4` added a test (`engine.test.ts` 14, `remediation.test.ts` 9, `pdp.test.ts` 4). Gate at `4114c55`/`7d586d2`: Vitest 112 passed + 2 skipped, pytest 13 | Pass | CONFIRMED (SSC-VAL-P8-005 §1) |
| Evidence-binding check (formerly "hallucination rate", VER-P8-CQO-001) | `test_hallucination_bench.py`: 21 classes × 300 claims (seed 20261218). It now covers a false claim sentence attached to a genuine quote, another step's sentence, whitespace and Unicode-form quotes, and quotes at and beyond the gateway's 20,000-character record. Each class must get its expected label (CQO-009) | 5,700/5,700 fabrications not confirmed; 600/600 truthful claims confirmed (2 classes) | CONFIRMED for the verifier's rules. **It measures rules written against these classes, so it is not a hallucination rate.** A real model's hallucination rate is CANNOT_VERIFY |
| Checkpoint recovery | `e2e.test.ts` "a crashed worker resumes from its checkpoint without repeating a step". The gateway now records a `ModelCallReplayed` event, so the test asserts **zero replays** and one checkpoint per step, owned by the right attempt (VER-P8-CQO-002). Mutation check: with the worker ignoring its checkpoint, the test fails on the replay assertion | Pass; mutation caught | CONFIRMED (maker run) |
| Permission boundary | `security.test.ts` (30): RLS isolation, bound workload sessions, forged/expired/wrong-role credentials, own-verdict/own-lease/own-memory writes, Tier 4 fail-closed, no audit/outbox writes by AI roles; `remediation.test.ts`: project-scoped workload API, child-process settings | Pass | CONFIRMED (maker run) |
| Security controls | Secret scan (197 files), contract drift check, capability-token purposes, gateway stop/hold/lease checks before replay, sandbox-only connectors | Pass | CONFIRMED (maker run); independent security audit §6 |
| Concurrency (claims) | `load.test.ts`: 90 concurrent claims over 60 tasks | 60 claimed exactly once, 30 empty; wall 1,073 ms; p50 751 ms; p95 1,070 ms | CONFIRMED (maker run) |
| Cost guard under load | `load.test.ts`: 40 concurrent model calls over **two gateway processes**, ceiling 0.07 plus a temporary `CHECK (spent <= ceiling)` (VER-P8-CQO-004, VER-P8R-001) | 1 × 200, 39 × 402. Asserts: some calls admitted and some refused; spent ≤ ceiling; usage rows = successes; spent = metered cost to 6 decimal places (0.000036). Claims: 90 over 60 tasks, 60 claimed once, p95 1,791 ms. Model calls p95 485 ms | CONFIRMED (SSC-VAL-P8-005; racy-guard mutation fails 4 of 4) |
| Budget precision and overrun | Migration 0010 (`spent` numeric(14,6)); `remediation.test.ts`: a sub-0.0001 call moves `spent` by exactly its cost; a call costing more than its reservation is charged in full, recorded as `BudgetOverrun`, and every later call is refused (VER-P8-CQO-003 / CISO-004) | Pass | CONFIRMED (maker run); preventive cap for a real provider CANNOT_VERIFY (§5) |
| Command Center walkthrough (VER-P8-CQO-006) | Pilot run of the installed stack in a browser (§2.1) | Pass | CONFIRMED (maker run, not independent) |
| Vector search under RLS (`OQ-ARC-06`) | `bench-pgvector.ts`: 20 tenants × 5,000 rows (100,000), 64 dimensions, k = 10, `sscorps_runtime` bound session | See §3 | CONFIRMED (maker run) |

### 2.1 Pilot walkthrough (maker evidence)

On 2026-12-19 the maker ran the Phase 9 install path (`sscorps install`, `sscorps onboard packages/cli/examples/project.example.json`, `sscorps start`) and used the Command Center at `127.0.0.1:5173` with local test sessions from `sscorps session`. **The approvals in this walkthrough were clicks by the AI maker in local test sessions, exercising the app. They are not governance decisions and record nothing about the Human CEO's or any office's view.**

- The directive "Write an internal onboarding guide for new engineers and announce it in a blog post" produced an AI plan of 3 tasks, bound to a plan digest. The plan was approved in the queue.
- Specify and Build each ran maker → senior reviewer → independent verifier (`overall = pass`, every claim CONFIRMED). Build waited for a `CQO` clearance, then its `repo.commit` effect was COMMITTED in the sandbox.
- Announce needed a `CLO` clearance and then a Tier 4 approval. Its `content.publish` effect was COMMITTED in the sandbox only.
- Refusals seen in the UI and the audit trail: the `human_ceo` session was refused on the CQO gate ("requires one of cqo"), and the CLO session was refused on the Tier 4 approval ("requires one of human_ceo").
- The UI showed the CQO-005 labels: the task and approval queues are marked MIXED, and the AI-written Title and Summary columns carry a CLAIM badge.
- Spend: 11 model calls by 5 AI employees, 0.001010 of a 7.0000 ceiling (mock prices).
- Pilot defects: PILOT-001 is partially fixed (§6.1; on Windows a missing shell-launched command is not caught, VER-P8R2-001). PILOT-002 and PILOT-003 are open (§5).

## 3. `OQ-ARC-06` — pgvector under row-level security

Production policy form (`sec.in_scope(...)`), 400 queries:

| Strategy | Recall@10 | Queries with < 10 rows | p50 ms | p95 ms |
|---|---|---|---|---|
| Exact (tenant b-tree, no ANN index) | 1.000 | 0 | 12,422 | 13,755 |
| HNSW `ef_search=40` | 0.192 | 400 | 7.9 | 10.1 |
| HNSW `ef_search=200` | 0.631 | 195 | 38.7 | 51.6 |
| HNSW `ef_search=40` + `iterative_scan=relaxed_order` | 0.678 | 0 | 34.3 | 63.2 |

Inline policy form (`tenant_id = sec.tenant_id() AND …`), 100 queries: exact search took **1,013 ms p50** (12× faster). HNSW figures were unchanged (best recall 0.671).

Findings:
- **PERF-P8-001 (High for scale; security-relevant, VER-P8-CISO-006).** All 23 RLS policies call `sec.in_scope()`. Its `SET search_path` stops Postgres inlining it, so the function runs once per row and the `(tenant_id, project_id)` index is never used. Writing the predicate inline gave the 12× gain measured above; the remaining ~1 s is per-row `sec.project_ids()` evaluation. Recommended fix: a migration that rewrites the policies in an index-friendly form, plus per-tenant partitioning or a tenant-leading index for memory. Any fix rewrites all 23 RLS policies, the core of tenant isolation, so an unsafe rewrite would open cross-tenant reads. It needs a `CISO` review against the invariants listed in SSC-VAL-P8-003 §4, the full `security.test.ts` suite, and an ADR note before it lands. It is not applied in this MVP.
- **PERF-P8-002.** A global HNSW index cannot serve tenant-scoped recall: RLS discards other tenants' candidates after the graph search, so recall stays at or below 0.68 even with iterative scan. Recommendation for `OQ-ARC-06`: use tenant-scoped exact search at MVP scale (5,000 rows per tenant), and per-tenant partitions with a partition-local HNSW index above that. The `CDO` decides; the decision is recorded in the ADR register.

## 4. Defects found and fixed during Phase 8

| ID | Found by | Defect | Fix |
|---|---|---|---|
| P8-FIX-001 | Load test | The gateway's listen backlog was the stdlib default of 5. On Windows, a burst of concurrent model calls was refused (`ECONNREFUSED`). | `request_queue_size = 128` (`79d3603`) |
| P8-FIX-002 | Benchmark | The benchmark's vector generator used an aggregate of outer-only columns, which Postgres evaluates at the outer level. | Benchmark-only fix (`79d3603`) |
| VER-P8-CISO-001 | CISO | Fixed database role passwords published in the repository. | Per-install generated passwords; published ones refused outside CI; existing owner rotated (`f2fd4c0`, `2b407d2`) |
| VER-P8-CISO-002 | CISO | A hold took its project from the caller and left work running. | Project derived from the subject, mismatch rejected, active attempts cancelled (`f2fd4c0`) |
| VER-P8-CQO-001 / 009 | CQO | The verifier ignored the claim sentence and extra artifact fields; the benchmark was aggregate-only. | Platform claim sentence and fields only; per-class benchmark (`f2fd4c0`) |
| VER-P8-CQO-002 | CQO | The recovery test could not tell resume from replay. | `ModelCallReplayed` events, zero-replay assertion (`f2fd4c0`) |
| VER-P8-CQO-003 / CISO-004 | CQO, CISO | Spend rounded to 4 decimals; true-up had no overrun control. | numeric(14,6); `BudgetOverrun` and refusal past the ceiling (`f2fd4c0`) |
| VER-P8-CQO-004 | CQO | Load assertions passed for a guard that refuses everything; one gateway only. | Two gateways; admitted and refused both asserted (`f2fd4c0`) |
| VER-P8-CQO-005 | CQO | AI-written titles and summaries were labelled telemetry. | `claim_fields` in the API, CLAIM badge in the UI (`f2fd4c0`) |
| VER-P8-CQO-010 | CQO (referred to CISO) | Any reader could trigger settlement. | PDP action `effect.settle` (`f2fd4c0`) |
| PILOT-001 | Pilot | `sscorps start` found no projects under RLS and left the control plane and gateway orphaned when it threw. | Tenant-wide system discovery, credentials issued first, cleanup on failure (`17abbc3`) |

## 5. Known limits and residual risks (maker's view)

- **Mock provider only.** Model quality, real hallucination rate, real latency and real cost are CANNOT_VERIFY.
- **No real personal data (VER-P8-CLO-008).** The MVP may process no real personal data until a privacy data schema, redaction of personal data in telemetry and memory, and qualified legal counsel review exist. DRAFT PENDING QUALIFIED HUMAN LEGAL COUNSEL REVIEW.
- **The budget overrun control is detective.** A call that costs more than its reservation is charged in full and recorded, and further calls are refused, but the money is already spent. Before any real provider is enabled, its adapter must cap max tokens so that cost ≤ reservation (VER-P8-CISO-004, still a precondition). Reservations are still a flat 0.05, so the guard refuses calls that would have fitted (39 of 40 under load). The load test is opt-in (`SSCORPS_BENCH=1`) and is not run by the gate or CI (VER-P8R2-004)..
- **Evidence binding is not truth.** The verifier proves a claim quotes the model output the gateway recorded, in the platform's own sentence. It does not prove the output is correct. Content correctness stays with the senior reviewer and the office gates.
- **One `sec.binding_key` per database.** Per-tenant keys come with the vault decision (`OQ-ARC-05`).
- **Process isolation is environment-level only.** On a developer machine every process runs as the same OS user and can read `.env`. Production needs separate service accounts and a secret store.
- **Open security items (tracked, not fixed):** VER-P8-CISO-003 (no hash-chained audit log; PILOT-003: denied audit rows name `control-plane`, not the human principal), CISO-005 (weak event hash chain), CISO-007 (image pinned by tag), CISO-008 (defence in depth, including the Command Center's missing CSP and `frame-ancestors`).
- **PILOT-002 (open).** On Windows, hard-killing the `sscorps start` supervisor leaves its children running. Ctrl+C stops everything; a killed supervisor does not. A job-object or PID-file cleanup is needed before an unattended pilot.
- **Licences.** The MPL-2.0 build-time and dev-time exceptions (VER-P8-CLO-001) were accepted by `CLO` on 2026-12-19. The Human CEO made that decision acting as `CLO` (SSC-VAL-P9-002 D5). The licence gate now reports PASS. The outbound licence is still open.
- **Governance.** `VER-P6-011` (may the Human CEO clear or release an office gate?) was ruled by the Human CEO on 2026-12-19: the CEO may clear an office gate. That ruling is not in force until `CISO`, `CLO` and `CQO` give assurance (SSC-VAL-P9-002 D4, proposed `ADR-ARC-015`). The pilot ran the current rule: the Human CEO cannot.
- **Prior milestones (VER-P8-CQO-007).** `M5` has an independent "ready" verdict (SSC-VAL-P6-003) but no recorded Human CEO decision. Its round-3 fixes in `1460a75` were not independently verified until §6 below. `M6` (Command Center) has never had its own review or approval. An `M7` decision does not approve `M4`, `M5` or `M6`. *Update 2026-12-19:* the Human CEO approved `M4`, `M5` and `M6` (SSC-VAL-P9-002 D1).

## 6. Independent audit (CQO, CISO, CLO)

Fresh-context auditors who are not the maker audited `83f8ce7`. Each office keeps its independent veto (`SSC-GOV-002`).

| Office | Report | Verdict at `83f8ce7` |
|---|---|---|
| `CQO` (quality and evaluation) | [SSC-VAL-P8-002](M7-CQO-REVIEW.md) | Conditional, no veto: must fix CQO-001..005, evidence for 006, disclose 007 |
| `CISO` (security) | [SSC-VAL-P8-003](M7-CISO-REVIEW.md) | Conditional, no veto: must fix CISO-001, 002 |
| `CLO` (licences and legal) | [SSC-VAL-P8-004](M7-CLO-REVIEW.md) | Conditional, no veto: CLO office to decide MPL-2.0; CLO-008 limit in §5; Phase 9 publish blockers |

### 6.1 Independent re-verification of the remediation

A fresh-context verifier (not the maker) checked `f2fd4c0`, `2b407d2` and `17abbc3` on 2026-12-19. It ran mutation tests and did not change the database or any password. Its gate at `17abbc3` exited 0: Vitest 111 passed + 2 skipped, pytest 13, and the opt-in load tests passed 2 of 2.

| Finding | Verifier verdict | Label |
|---|---|---|
| CISO-001 | Fixed. Live probe: all 5 published passwords refused. The rotation path was reviewed but not executed. | CONFIRMED (rotation CANNOT_VERIFY by execution) |
| CISO-002 | Fixed | CONFIRMED |
| CQO-001, CQO-009 | Fixed; both mutations caught | CONFIRMED |
| CQO-002 | Fixed; the checkpoint-ignoring mutation was caught | CONFIRMED |
| CQO-003 / CISO-004 | Partly fixed: precision is fixed; overspend is recorded but not prevented | CONFIRMED |
| CQO-004 | Partly fixed: a racy check-then-act guard still passed (VER-P8R-001) | CONFIRMED |
| CQO-005 | Fixed in the API; UI render untested (CQO-006) | CONFIRMED / CANNOT_VERIFY |
| CQO-010 | Fixed | CONFIRMED |
| PILOT-001 | Discovery fixed; cleanup after a child fails asynchronously is still open | CONFIRMED / SUSPECTED |

New findings, and the maker's response in the working tree after `17abbc3` (maker evidence, **not re-verified**):

| ID | Finding | Maker response |
|---|---|---|
| VER-P8R-001 (Medium) | With 2 × 0.05 ≤ 0.12, the load test could not tell an atomic guard from a racy one. | Ceiling 0.07 fits one reservation, not two. A temporary `CHECK (spent <= ceiling)` turns any over-reservation, even a transient one, into a failed request. The verifier's racy-guard mutation now fails: `{"200":1,"402":38,"500":1}`. |
| VER-P8R-002 (Medium) | This report was stale. | This revision (§2–§6). |
| VER-P8R-003 (Low) | The project-hold 423 for `plan`/`chat` had no test. | `remediation.test.ts` "VER-P8R-003": a project hold refuses directive planning with 423. |
| VER-P8R-004 (Low) | A published `SSCORPS_DB_OWNER_PASSWORD` survived `init`. | A published value counts as unset; the test covers it. |
| VER-P8R-005 (Low, SUSPECTED) | (a) unbounded replay events; (b) the opt-in works anywhere; (c) a plaintext `ALTER ROLE` in server logs; (d) projects past 50 dropped silently. | (b) the opt-in now also needs `CI=true`; (d) `start` warns. (a) and (c) are open, tracked with CISO-008. |
| PILOT-001 (rest) | Asynchronous child failures did not stop the others. | A child's `error` event now stops every child. A child that exits early is still open, with PILOT-002. |

The overspend side of CQO-003 / CISO-004 stays open as a precondition before any real provider is enabled (§5).

### 6.2 Fresh-context check of the maker responses

[SSC-VAL-P8-005](M7-MAKER-RESPONSE-REVERIFICATION.md) (2026-12-19) found VER-P8R-001, -003 and -004 fixed by mutation. It found no AI-verification blocker, and recommended M7 go to the Human CEO once the offices act. New Low findings VER-P8R2-001..005 are open. The stale figures VER-P8R2-003 flagged are corrected above, except one item: the `1460a75` fixes are not separately listed in §6.1 (SUSPECTED overclaim, kept open).

## 7. Decision requested

The verifier recommended "not ready" for three reasons: VER-P8R-001, this stale report, and office confirmations still outstanding. The maker has answered the first two in the working tree, but **those answers are not independently verified**. Before the Human CEO decides `M7`:

1. A fresh-context check of the maker responses above.
2. The `CQO` and `CISO` offices confirm their conditions are closed, or keep their holds.
3. ~~The `CLO` office records the MPL-2.0 decision (VER-P8-CLO-001).~~ Done on 2026-12-19 by the Human CEO acting as `CLO` (SSC-VAL-P9-002 D5).

`M7` is a `Tier 4` decision for the Human CEO. Nothing here approves it.
