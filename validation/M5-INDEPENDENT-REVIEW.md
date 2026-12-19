# M4 Re-verification and M5 Independent Review (Phases 5–6)

**Document ID:** SSC-VAL-P6-001  
**Date:** 2026-12-18  
**Reviewer:** Independent verifier (fresh context, not the maker), in an isolated worktree at commit `46b8091`  
**Subject:** commits `d638622` (M4 review fixes) and `46b8091` (Phase 6 runtime)  
**Verdict (reviewer's words):** "M4: ready to go to the Human CEO for an approval decision, with residuals." "M5: not ready." The reviewer adds: "I approve nothing. Only the Human CEO approves."

The reviewer's report is recorded below, unchanged except for formatting. The maker's remediation status follows in §4; it is the maker's own claim and has not been verified.

## 1. VER-P5 re-verification

| ID | Status | Evidence |
|---|---|---|
| 001 | **Partially closed** | Document fixes are present: `TECHNICAL-ARCHITECTURE.md:226` (`StepCompleted`), `:379` (`RECONCILING→FAILED`), `architecture/SERVICE-CONTRACTS.md:50`. Still open per `PHASE-5-BACKLOG.md:21-28`: B5-05(1) docs event-name check, B5-11 step-timeout injection, B5-04 spec registry (Phase 7), B5-07 `CANNOT_VERIFY`. The "Independently verified" column is "No" for every row. |
| 002 | Closed | `tools/check-licences.mjs:14,17`: the exception matches by prefix and exact licence. Linux CI run: `CANNOT_VERIFY`. |
| 003 | Closed | `packages/contracts/src/index.ts:88-95`, `contracts.py:85-92`; `engine.ts:396,402` is human-only and office-matched; tested at `engine.test.ts:66`. |
| 004 | Closed | `index.ts:75-79` fails closed when `pausedByKind` is unknown; tested by the B5-06 test. |
| 005 | Closed (contract) | `index.ts:29,47-55`, `contracts.py:59-65`. Residual: the gateway never calls the schema validator (VER-P6-012). |
| 006 | Closed | `packages/db/src/index.ts:24-31` validates UUIDs; GUC names match `DATA-ARCHITECTURE.md:93`. Residual: VER-P6-003. |
| 007 | Closed | `tools/gen-contracts.mjs`; `contracts:check` passes; `pg8000` is used. The generated Pydantic models are never imported at runtime. |
| 008 | Closed | Observed: "Licence gate CONDITIONAL … 3 PENDING CLO REVIEW". |
| 009 | Closed | `environment.ts` uses an allow-list; `cli.py:_require_local`. |
| 010 | Closed | `scan-secrets.mjs:28` (`matchAll`); `--history` at `ci.yml:49`. The CI history run: `CANNOT_VERIFY`. |
| 011 | Closed | `0001` always resets role attributes; `security.test.ts:48`. |
| 012 | Closed | SSC-ARC-007 and the backlog are labelled as maker drafts. |
| 013 | Closed | `http.ts:37,46,48`; aliases in `error-codes.json`. |
| 014 | Closed | `dev-roles.ts` accepts `'[::1]'`; `.env.example` comment fixed. |
| 015 | Closed | `pyproject.toml` force-includes the schemas; Python parity functions exist. |
| 016 | Closed | `integrations/ide/README.md:17` uses `CANNOT_VERIFY`; `human_admin`; envelope `allOf` requires tenant/project. |

## 2. New findings (Phase 6)

| ID | Sev | Label | Location | Description | Required fix |
|---|---|---|---|---|---|
| VER-P6-001 | **Blocker** | CONFIRMED | `orchestrator.ts:61-65`; `0003:28-55,85-88`; `worker.py:107-112` | **Tier 4 can become automation.** Whether a task needs Tier 4 is decided once, at plan time, by a keyword regex over model output. Missed examples: `transfer`, `invoice`, `dns`, `migrate`, `secret`, `sms`, `webhook`. `record_side_effect_intent` accepts any effect type from the leasing worker without checking it against the plan, and `begin_dispatch` only checks `task.requires_tier4`, not the tier of the effect actually recorded. An unrecognised or extra external effect can therefore be dispatched with no Human CEO approval (SSC-GOV-002 rule 3). Only the sandbox connector exists today. | Fail-closed classification: every effect type needs Tier 4 unless an explicit registry says otherwise. Derive the tier from each recorded intent. Reject intents not in the approved plan. Re-check the per-effect tier in `begin_dispatch`. Add negative tests. |
| VER-P6-002 | High | CONFIRMED | `worker.py:48-50,74`; `verifier.py:81`; `api.ts:104-110`; `harness.ts:55` | **Self-review and self-verification are possible.** Every worker holds `SSCORPS_WORKLOAD_KEY` and mints its own credential with any `sub` and any `role`. Local and test environments also give it `SSCORPS_TOKEN_KEY` and the verifier database URL. The separation rests only on convention, with no test and no recorded residual risk. | The control plane issues per-employee credentials; workers do not hold the signing keys or the verifier's database credentials. Add a forged-`sub` negative test. Until then, record it as a risk for the Human CEO. |
| VER-P6-003 | High | CONFIRMED | `db.py`; `0002:19-35`; `0004:10,31` | **Tenant isolation for the runtime, gateway and verifier rests on what the process says about itself.** The process sets `app.tenant_id`, `app.project_ids` and `app.actor_id` itself, while `DATA-ARCHITECTURE.md:93` requires them to be "derived from the verified session/token". A worker can name another tenant or spoof `actor_id`, which defeats the `renew_lease` and `record_side_effect_intent` actor checks and the event actor stamping. | Bind database context to the verified token (for example through a definer function that verifies it), or route runtime writes through the control plane. Add a test where a worker sets another tenant. |
| VER-P6-004 | High | CONFIRMED | `0003:200,215`; `api.ts:177` | **The audit trail can be forged and is shown as telemetry.** `sscorps_runtime` and `sscorps_verifier` can INSERT `audit.audit_event` rows with any `actor_kind` (including `human`), action and decision, and `/v1/audit` labels them all telemetry. | Audit inserts only through a definer function that stamps the actor, or label rows by who wrote them. Add a grant test. |
| VER-P6-005 | Medium | CONFIRMED | `0003:198`; `security.test.ts:75-79`; `PHASE-5-BACKLOG.md:30`; `gateway.py:85-91` | **B5-13 is not met, though the backlog marks it done.** The runtime has INSERT on `exec.idempotency_key` and `exec.outbox`, and the test checks only UPDATE and cross-tenant writes. The gateway replays by `(tenant, key)` without binding to the token's task or attempt, and before its stop check. Step keys are predictable, so a worker can pre-seed another task's model results. | Revoke the INSERTs; bind replay to task and attempt; check stops before replay; fix the test. |
| VER-P6-006 | Medium | CONFIRMED (code path; untested) | `verifier.py:58-62`; `worker.py:96,123-135`; `engine.ts:218,242,248` | **Rework can get stuck.** After changes are requested, verification fails or a clearance is rejected, the task returns to READY. The maker resumes from the old checkpoints with no findings fed back and resubmits the same digest. The verifier skips digests it has already recorded, so the task stays in `IN_VERIFICATION` forever. | Fresh checkpoint lineage per rework cycle, with findings fed in; handle re-verification; add a test. |
| VER-P6-007 | Medium | CONFIRMED | `gateway.py:150-163`; `engine.ts:329-333` | **Crash recovery gap.** A gateway crash after `begin_dispatch` commits but before the result is recorded leaves the effect `DISPATCHED` and the task `EXECUTING_EFFECTS` indefinitely. There is no reconciliation path (SSC-ARC-001 §12.3 step 4). | Detect stale `DISPATCHED` effects, then reconcile them or mark them UNKNOWN and move the task to RECONCILING. Add a crash-injection test. |
| VER-P6-008 | Medium | CONFIRMED | `verifier.py:26-38,103-111` | **Weak claim checks.** The quote is optional and the claim text is never checked. Any event on the task stream supports any claim. Artifact content is not compared with telemetry, and plan steps are not required to have a claim. Telemetry only proves the model said something, not that the claim is true. | Bind each claim to the event for the same step, require the quote, compare artifact outputs with the recorded outputs, and document the limit. |
| VER-P6-009 | Medium | CONFIRMED | `engine.ts:416` | `releaseHold` updates `work.task.state` directly, bypassing `transition()`, the blocked check and the `TaskStateChanged` event. | Route the release through `transition()`. |
| VER-P6-010 | Low | CONFIRMED | `engine.ts:285-288` | Marking a request superseded is rolled back by the error thrown afterwards. | Commit the supersede, then return the error. |
| VER-P6-011 | Low | CONFIRMED | `engine.ts:365-375`; `api.ts:145`; `pdp.ts:47-50` | The hold office is not tied to the placer's role. The Human CEO can decide CISO/CLO/CQO clearances in place of the office, while `AUTHORITY-MATRIX.md:38` describes an independent hard veto. | Bind the office to the placer's role. Get a Human CEO / ADR decision on the CEO-clears-office rule. |
| VER-P6-012 | Low | CONFIRMED | `gateway.py:38-50,82,91-111,133-140` | The gateway ignores project stops and holds, does not check that the attempt is still ACTIVE, does not make the budget check and spend update atomic, and does not validate the token schema (`project_ids[0]` → 500). | Add these checks. |
| VER-P6-013 | Low | CONFIRMED | `0004:8`; `setEmergencyStop` | Claim-forcing relies on the literal `session_user = 'sscorps_runtime'`. `org.runtime_control` is not tenant-scoped, so one tenant's admin can stop every tenant. | Use role membership; decide tenancy for stops. |
| VER-P6-014 | Low | CONFIRMED | `security.test.ts:75`; `engine.test.ts:86`; `e2e.test.ts:92` | **Tests assert less than they claim:** the B5-13 test; the B5-09 test simulates the hold with a raw `UPDATE`; "an AI never approves" never presents an AI or workload credential. There are no tests for a forged `sub` or for extra intents, and the `hallucinate` fault is unused. | Add the negative tests. |

Authority checks the reviewer recorded as passing: the PDP denies AI and system principals on human gates; Tier 4 approval is Human CEO-only with step-up; the plan is held until a human approves that exact digest; clearances are office-matched (CLO→CQO denial tested); `begin_dispatch` re-checks review, verification, clearance, Tier 4 and holds on the current digest under `FOR SHARE`; no real secrets were found.

## 3. Gates (reviewer's run, Windows, at `46b8091`)

`pnpm run check` exit 0: docs (87 files, 0 broken links, 0 duplicate or unresolved IDs), secrets (172 files), contracts, licences **CONDITIONAL** (3 PENDING_CLO), typecheck, ESLint, ruff, madge (0 cycles), jscpd (0 clones), knip, **Vitest 70/70**, **pytest 9/9**. `CANNOT_VERIFY`: GitHub CI on Linux, the CI secret-history scan, a real IdP, vault and model providers.

## 4. Remediation status (maker; not verified)

See §5 of [SSC-ARC-007](../architecture/PHASE-6-IMPLEMENTATION.md) for the fix list. A fresh-context re-review is required before M5 can be put to the Human CEO.
