# MVP Audit & Evaluation Report (M7)

**Document ID:** SSC-VAL-P8-001  
**Date:** 2026-12-19  
**Phase / milestone:** Phase 8 — Testing, Benchmarking & Independent Audit (`M7`), per [SSC-PLAN-001](../MASTER-EXECUTION-PLAN.md)  
**Subject:** branch `feat/phase-5-9-mvp`. Benchmark code is at `79d3603`; the runtime under test is at `1460a75` plus the gateway backlog fix in `79d3603`.  
**Status:** READY FOR INDEPENDENT AUDIT. **Not approved.** `M7` approval is `Tier 4` and belongs to the Human CEO, after the `CQO`, `CISO` and `CLO` audits (§6).

Sections 1–5 are the **maker's evidence**: tests the maker wrote and ran. Under `SSC-GOV-002` they are not independent verification. Section 6 records the independent audits.

## 1. Scope and environment

- Windows 10, Node 24.11.1, pnpm 10.28.2, uv 0.13.9, Docker 29.7.2.
- PostgreSQL 17.12 with pgvector, local container, migrations 0001–0009.
- **The model provider is the deterministic mock** (`runtime/src/sscorps_runtime/provider.py`). No real model was called. Quality, hallucination and cost numbers therefore measure the platform's controls (verifier, gateway, budget), **not a real model's behaviour**. Real-model evaluation is `CANNOT_VERIFY` until a provider is approved (`OQ-ARC-01`) and the Human CEO authorises spend.
- Every effect runs against the local sandbox connector; nothing reached an external system.

## 2. Results against the Phase 8 test plan

| Area | Evidence | Result | Label |
|---|---|---|---|
| Functional | Full gate `pnpm run check`: Vitest 104 passed (2 opt-in load tests skipped), pytest 12, typecheck, lint, ruff, docs, contracts, secrets, cycles, duplication, knip | Exit 0 | CONFIRMED (maker run) |
| End-to-end company flow | `e2e.test.ts` (7): plan → human approval → work → review → independent verification → `CQO` clearance → sandbox effect; Tier 4 publish needs `CLO` + step-up human | Pass | CONFIRMED (maker run) |
| Regression | The whole suite runs in the gate; each fix since `M4` added a test (`engine.test.ts` 13, `remediation.test.ts` 7, `pdp.test.ts` 3) | Pass | CONFIRMED (maker run) |
| Hallucination rate | `test_hallucination_bench.py`: 14 fabrication classes × 300 claims plus 300 truthful claims (seed 20261218) | 4,200/4,200 fabrications not confirmed (detection rate 1.0); 300/300 truthful claims confirmed (1.0) | CONFIRMED for the verifier's rules; real-model hallucination rate CANNOT_VERIFY |
| Checkpoint recovery | `e2e.test.ts` "a crashed worker resumes from its checkpoint without repeating a step"; `remediation.test.ts` (rework cycles keep separate checkpoints) | Pass | CONFIRMED (maker run) |
| Permission boundary | `security.test.ts` (30): RLS isolation, bound workload sessions, forged/expired/wrong-role credentials, own-verdict/own-lease/own-memory writes, Tier 4 fail-closed, no audit/outbox writes by AI roles; `remediation.test.ts`: project-scoped workload API, child-process settings | Pass | CONFIRMED (maker run) |
| Security controls | Secret scan (189 files), contract drift check, capability-token purposes, gateway stop/hold/lease checks before replay, sandbox-only connectors | Pass | CONFIRMED (maker run); independent security audit §6 |
| Concurrency (claims) | `load.test.ts`: 90 concurrent claims over 60 tasks | 60 claimed exactly once, 30 empty; wall 1,073 ms; p50 751 ms; p95 1,070 ms | CONFIRMED (maker run) |
| Cost guard under load | `load.test.ts`: 40 concurrent model calls, ceiling 0.12 | 2 × 200, 38 × 402; spent ≤ ceiling; usage rows = successes; spent = metered cost; p50 510 ms; p95 868 ms | CONFIRMED (maker run) |
| Vector search under RLS (`OQ-ARC-06`) | `bench-pgvector.ts`: 20 tenants × 5,000 rows (100,000), 64 dimensions, k = 10, `sscorps_runtime` bound session | See §3 | CONFIRMED (maker run) |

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
- **PERF-P8-001 (High for scale, no security impact).** All 23 RLS policies call `sec.in_scope()`. Its `SET search_path` stops Postgres inlining it, so the function runs once per row and the `(tenant_id, project_id)` index is never used. Writing the predicate inline gave the 12× gain measured above; the remaining ~1 s is per-row `sec.project_ids()` evaluation. Recommended fix: a migration that rewrites the policies in an index-friendly form, plus per-tenant partitioning or a tenant-leading index for memory. This changes security policy text, so it needs `CISO` review and an ADR note before it lands. It is not applied in this MVP.
- **PERF-P8-002.** A global HNSW index cannot serve tenant-scoped recall: RLS discards other tenants' candidates after the graph search, so recall stays at or below 0.68 even with iterative scan. Recommendation for `OQ-ARC-06`: use tenant-scoped exact search at MVP scale (5,000 rows per tenant), and per-tenant partitions with a partition-local HNSW index above that. The `CDO` decides; the decision is recorded in the ADR register.

## 4. Defects found and fixed during Phase 8

| ID | Found by | Defect | Fix |
|---|---|---|---|
| P8-FIX-001 | Load test | The gateway's listen backlog was the stdlib default of 5. On Windows, a burst of concurrent model calls was refused (`ECONNREFUSED`). | `request_queue_size = 128` (`79d3603`) |
| P8-FIX-002 | Benchmark | The benchmark's vector generator used an aggregate of outer-only columns, which Postgres evaluates at the outer level. | Benchmark-only fix (`79d3603`) |

## 5. Known limits and residual risks (maker's view)

- **Mock provider only.** Model quality, real hallucination rate, real latency and real cost are CANNOT_VERIFY.
- **Budget reservations are a flat 0.05.** The guard is safe (it never overspends) but under concurrency it refuses calls that would have fitted: 38 of 40 were refused while only two reservations were in flight. Recommendation: size the reservation from the model's maximum output tokens.
- **One `sec.binding_key` per database.** Per-tenant keys come with the vault decision (`OQ-ARC-05`).
- **Process isolation is environment-level only.** On a developer machine every process runs as the same OS user and can read `.env`. Production needs separate service accounts and a secret store.
- **Licences.** 3 MPL-2.0 build-time exceptions are pending `CLO` review.
- **Governance.** `VER-P6-011` (may the Human CEO clear or release an office gate?) is open for a Human CEO / ADR decision.
- **Not done yet.** The Phase 7 Command Center has had a maker's browser check only; its independent review is part of §6.

## 6. Independent audit (CQO, CISO, CLO)

To be completed by fresh-context auditors who are not the maker. Each office keeps its independent veto (`SSC-GOV-002`).

| Office | Report | Verdict |
|---|---|---|
| `CQO` (quality and evaluation) | pending | pending |
| `CISO` (security) | pending | pending |
| `CLO` (licences and legal) | pending | pending |

## 7. Decision requested

None yet. When §6 is complete, this report goes to the Human CEO for the `M7` decision, together with the open items in §5.
