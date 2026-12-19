# M7 Independent CISO Security Review

**Document ID:** SSC-VAL-P8-003  
**Date:** 2026-12-19  
**Subject:** commit `83f8ce7` on `feat/phase-5-9-mvp`. The uncommitted Phase 9 CLI files were reviewed separately and are labelled **pre-commit**.  
**Reviewer:** fresh-context independent CISO auditor subagent (not the maker)  
**Frame:** SSC-SEC-000..010, SSC-ARC-001, the ADR register, [SSC-VAL-P6-003](M5-INDEPENDENT-REREVIEW-2.md) and [SSC-VAL-P8-001](M7-MVP-EVALUATION-REPORT.md)  
**Verdict (reviewer's words):** "CISO: conditional — fix listed items first" (VER-P8-CISO-001 and -002). "Once both are fixed and independently re-verified, the remaining items are tracked and are not a reason for a veto. This review approves nothing."

The review was read-only. The reviewer read the code and ran read-only queries against the live catalogue, comparing the live `.env` with the template by equality only and printing no secret values. It ran no tests or migrations and exploited nothing live. The report is condensed below; the findings are unchanged.

## 1. Controls confirmed

| Area | Result | Label |
|---|---|---|
| RLS coverage | All 21 tenant tables have RLS enabled and forced. Tables without RLS: global registries, `sec.binding_key` and `sec.session_binding` (reachable only by `sscorps_definer`), and `schema_migrations`. The 23 policies all use `sec.in_scope`, with USING equal to WITH CHECK. | CONFIRMED |
| Definer functions | All 10 are owned by `sscorps_definer`, which is not a superuser and has no BYPASSRLS. Each pins its `search_path`. PUBLIC EXECUTE is revoked and granted per role. | CONFIRMED |
| Workload binding | The HMAC, role, numeric `exp`, employee class and tenant-owned projects are all checked. The binding is keyed by `(pid, xid)`. An unbound role sees nothing. | CONFIRMED |
| Workload API (VER-P6R2-001) | Calls are scoped to the credential's projects. | CONFIRMED closed |
| Gateway (VER-P6R2-003) | Token signature, TTL, aud/iss, schema and purpose are checked. Stop, hold and lease are checked before replay. The idempotency key is claimed before the call and released on any exception. Budget reservation is atomic. The connector writes only to the sandbox. | CONFIRMED (code) |
| Effect dispatch | `begin_dispatch` re-checks every gate under lock. An unregistered effect type is treated as Tier 4. | CONFIRMED |
| Command Center auth | Human sessions use HMAC sessions compared with `timingSafeEqual`. The PDP denies by default, binds decisions to the office, and requires step-up within 5 minutes. No AI approval path exists, enforced in both the code and the database. | CONFIRMED |
| Append-only | Triggers block UPDATE and DELETE on audit, events, reviews, gates, verifications and checkpoints. | CONFIRMED |
| Child-process secrets (VER-P6R2-002) | The `childEnv` allow-list is in place and the Python side refuses trusted settings. The supervisor that uses them is pre-commit. | CONFIRMED (closes when the pre-commit CLI lands) |
| Supply chain | Versions are exact and lockfiles frozen. CI actions are pinned to SHAs with a read-only token. `pnpm audit`, `pip-audit` and secret scanning run. The licence gate is in place. | CONFIRMED |

## 2. Findings

| ID | Severity | Finding | Scenario | Label |
|---|---|---|---|---|
| VER-P8-CISO-001 | **High** | The trusted database roles use public, fixed passwords (`.env.example`, installed by `db:dev-roles`), including the superuser `sscorps_owner` and `sscorps_control`. Pre-commit `sscorps init` does not generate passwords. The live `.env` still matches the template for the database URLs. | A local process with loopback access but no access to `.env` connects with the published password. It writes a `human_approval` gate or lifts a stop, bypassing the PDP, step-up and office vetoes. As the owner it can also disable triggers and rewrite the audit trail. | CONFIRMED (not exploited) |
| VER-P8-CISO-002 | Medium | A hold's `project_id` is taken from the caller and never checked against the subject (`api.ts:114`, `engine.ts:421`, free text in the UI). | A hold on project P recorded with Q's id is invisible to the gateway's project-scoped checks, so the AI CEO's `plan`/`chat` calls for P continue under the hold. Placing a hold also does not end active attempts. | CONFIRMED (code); runtime effect SUSPECTED |
| VER-P8-CISO-003 | Medium | The audit log is append-only but has no hash chain and does not record the writing database role. Actor fields are supplied by the writer. Tenant-less rows are visible to every tenant. | A trusted role records an entry attributed to `human:ceo` and the forgery cannot be detected. | CONFIRMED |
| VER-P8-CISO-004 | Medium | The budget true-up charges the actual cost without re-checking the ceiling; the reservation is a flat 0.05. | With a real provider, large completions overspend. This is latent while the mock provider is in use, and must be fixed before any real provider is enabled. | CONFIRMED (latent) |
| VER-P8-CISO-005 | Low | The event hash chain uses no delimiters, omits tenant, project, stream, seq and time, is unkeyed, and is verified only in tests. | An owner-level actor moves or re-chains events without detection. | CONFIRMED |
| VER-P8-CISO-006 | Low | PERF-P8-001 is labelled "no security impact" even though it rewrites all 23 RLS policies. | An unsafe rewrite opens cross-tenant reads. | CONFIRMED (documentation) |
| VER-P8-CISO-007 | Low | The Postgres image is pinned by tag, not digest. | A re-pushed tag silently changes the database under test. | CONFIRMED |
| VER-P8-CISO-008 | Low | Defence in depth: (a) human sessions carry no `kind`/`aud`, and nothing enforces that the keys are distinct; (b) a misleading "may only narrow" comment in `db.py`; (c) the capability `aud` lists unused audiences; (d) no CSP or `frame-ancestors` on the Command Center dev server, so clickjacking is possible; (e) 8-hour workload credentials without a `jti`; (f) pre-commit: `init` mode `0o600` has no effect on Windows. | Key reuse or a later service trusting `aud` widens what a token allows. | CONFIRMED |

Carried forward, not new: the same OS user can read `.env`, including the session key (SSC-VAL-P8-001 §5, OQ-ARC-01/05); same-project claim events (accepted in M5); VER-P6-011.

## 3. What a safe PERF-P8-001 rewrite must preserve

1. Bound sessions take tenant and projects only from `sec.current_binding()`. An unbound runtime role sees nothing.
2. It fails closed. A NULL tenant gives false. An empty project array means no projects. A NULL project list means "all projects in the tenant", and only for unbound trusted roles.
3. Nullable `project_id` handling stays where it exists today (events, idempotency, outbox, audit), and so do the tenant-only policies and the separate audit insert and read policies.
4. USING and WITH CHECK stay identical, FORCE RLS stays on every table, and no extra permissive policy is added.
5. Helpers are evaluated once per statement as `(SELECT sec.tenant_id())`. This is sound only because the binding lasts one transaction. `bind_workload`'s own check must still see the new binding.
6. If `SET search_path` is removed to allow inlining, the bodies must be fully qualified. No application role gains CREATE on any schema, and no helper becomes SECURITY DEFINER.
7. Equivalence is proven: `security.test.ts` runs unchanged, plus a new test showing that both policy forms return identical row sets for every role and binding. That test must be independently verified.

## 4. Conditions

**Must fix before `M7` goes to the Human CEO:**
- **001:** `sscorps init` generates random per-install passwords for every database role, including the owner. `db:dev-roles` refuses the template defaults. Compose reads the owner password from `.env`. A test proves the generated values differ from the template.
- **002:** The server derives `hold.project_id` from the subject and rejects a mismatch. A placed hold ends active attempts on the affected tasks.

**Tracked, owners to be set by the Human CEO:**
- 003 and 005 by Phase 10 hardening.
- 004 before any real provider is enabled.
- 006 corrected in SSC-VAL-P8-001.
- 007 and 008 in the backlog.

## Maker response (not independently verified)

See [SSC-VAL-P8-001 §6](M7-MVP-EVALUATION-REPORT.md).
