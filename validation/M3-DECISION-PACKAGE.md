# SSCorps — M3 Decision Package (Phases 2–4)

**Document ID:** SSC-VAL-M3-001  
**Version:** 1.0  
**Date:** 2026-12-18  
**Decision owner:** Human CEO (`Sunder-Chauhan`) — `Tier 4`  
**Repository state:** `main` @ `1d55440` (merge of PR #4, head `66466d3`)  
**Stance:** Decision support prepared by the maker. Verdicts below are quoted from independent fresh-context verifier reports. This document **recommends**; it does not approve anything.

---

## 1. Decisions Requested

| # | Decision | Recommendation |
|---|---|---|
| D1 | Approve Phase 2 (`SSC-KNW-001` + `knowledge/`) | **Approve** |
| D2 | Approve Phase 3 (`SSC-ARC-001`–`004`, `ADR-ARC-001`–`014` → Accepted) | **Approve**. M3 architecture blockers are closed (`SSC-VAL-P24-006`); the residual Low items are bound into `SSC-ARC-005` |
| D3 | Approve Phase 4 runbooks (`SSC-SEC-RB-000`–`006`) with residual risks | **Approve with conditions** (§4) |
| D4 | Accept the Phase 5 backlog (`SSC-ARC-005`, 7 carried-forward items + 6 from `SSC-VAL-P24-005` + 5 from `SSC-VAL-P24-006`) as binding Phase 5 entry/exit conditions | **Accept** |
| D5 | Decide or delegate the six open architecture choices (§5) | See §5 |
| D6 | Record a retrospective decision on the PR #4 merge (§7) | **Record** |

## 2. Phase 2 — Knowledge & Intelligence Architecture

- PR #3 merged (`84220f7`). Closeout report: `SSC-VAL-P2-001`.
- Final independent review (`SSC-VAL-P24-004`): **APPROVE**, ready for M3.
- **Residual:** 17 of the 20 `VER-P2-*` findings are recorded only in the private record. They are `CANNOT_VERIFY` from this public repository until the private vault exists (`OQ-ARC-03`).

## 3. Phase 3 — Technical Architecture: Independent Verification Trail

| Report | Scope | Result |
|---|---|---|
| `SSC-VAL-P24-001` | Full Phases 2–4 | 18 findings (3 High) |
| `SSC-VAL-P24-003` | Round-1 fixes | 11 closed / 7 partial; 9 new (4 Medium) |
| `SSC-VAL-P24-004` | Round-2 fixes | Phase 3 APPROVE WITH CONDITIONS; 2 Medium M3 blockers (`VER-P34F-001`/`002`), 7 Low |
| `SSC-VAL-P24-005` | Blocker fixes in `66466d3` | Neither blocker fully closed: `VER-P34F-001` and `-002` **PARTIALLY CLOSED**; 2 new Medium M3 blockers, 1 Medium Phase 6 DDL gate, 5 Low |
| `SSC-VAL-P24-006` | Fixes in `75e44c5` | **Both M3 blockers CLOSED** (`CONFIRMED`); 5 new Low, none blocking, added to `SSC-ARC-005` as `B5-14`–`B5-18` |

**Result for `66466d3` (`SSC-VAL-P24-005`):** both fixes point the right way, and nothing in them lets an AI release a hold, approve its own work or automate a `Tier 4` step. Each leaves one Medium gap:

- **`VER-P34M-001` (M3 blocker):** the crash-recovery sequence diagram (`SSC-ARC-001` §12.3) still has the worker mark effects `COMMITTED`. No writer is defined for reconciliation results or for human reconciliation outcomes.
- **`VER-P34M-002` (M3 blocker):** no release target is defined for a task held while `FAILED` after a dispatch, or while `PAUSED`. Sending it to `READY` would reopen the F-001 path or lose a human pause.
- **`VER-P34M-007` (Medium, Phase 6 DDL gate):** the hardening of the privileged database functions is unspecified: `REVOKE … FROM PUBLIC`, a pinned `search_path`, a non-login owner and caller checks. PostgreSQL grants `EXECUTE` to `PUBLIC` by default, so "runtime has no EXECUTE" is not enforced as written.
- **Low:** `VER-P34M-003`–`006` and `-008`. No field records the pre-hold state. The dispatch re-check omits review and holds and is not atomic with the `DISPATCHED` mark. There is no human-only retry command. Timeouts still send tasks to `READY`. The worker's `exec` grants are too broad. All of these are added to `SSC-ARC-005` §4.

**Fixes for the two blockers (`75e44c5`), independently re-verified in `SSC-VAL-P24-006`:**
- **Outcomes:** the gateway records every automated outcome, including reconciliation results. Human reconciliation goes only through the human-only, audited `ResolveSideEffect`, which never re-sends.
- **Hold release:** it restores the recorded `hold.pre_hold_state`. `FAILED` and `PAUSED` tasks stay in that state, and no task with a dispatched effect returns to `READY`, `RUNNING` or `IN_REVIEW`. A human-only `RetryTask` command was added.

Both blockers are **CLOSED**. Runtime enforcement remains `CANNOT_VERIFY` until the Phase 5–6 DDL, PDP and tests exist.

Under the checks you asked for, the results are: hold position **PARTIAL**, gateway-only outcomes **PARTIAL**, re-check before dispatch **PARTIAL**, human-only retry **PARTIAL**, no database-role bypass **PARTIAL** (design not yet enforceable, no DDL exists).

**Overall:** no reviewer found an approver weaker than `SSC-GOV-002`, an AI hold release, or a `Tier 4` step turned into automation. Mermaid rendering and all runtime behaviour are `CANNOT_VERIFY`; there is no code yet.

## 4. Phase 4 — Runbooks: Approval and Residual Risks

Final review: **APPROVE WITH CONDITIONS**, ready for Phase 4 review. Residual risks:

| Risk | Treatment |
|---|---|
| Runbooks are procedures that have never been executed; no drill evidence yet | First `RB-12` tabletop and `RB-13` restore drill in Phase 6, before any live tenant |
| Lease-expiry wording in `RB-03` (`B5-03`) | Phase 5 backlog |
| Hybrid-site boundary test missing from `RB-02` (`B5-07`) | Phase 5 backlog; required before the first hybrid site |
| Legal content is `DRAFT PENDING QUALIFIED HUMAN LEGAL COUNSEL REVIEW`; it was checked only against `SSC-KNW-006` and was not re-checked for currency | Counsel review before any outreach, privacy notice or regulated processing goes live |
| Private assurance records have no home (`OQ-ARC-03`) | Human CEO action before the first live assessment |

## 5. Six Unresolved Architecture Choices

None of these has had the Phase 1-style `REUSE/ADAPT/BUILD/REJECT` audit. The candidates named below are **audit shortlists, not decisions**; licences must be confirmed by `CLO` in each audit.

| ID | Choice | Due | Recommendation | Trade-off |
|---|---|---|---|---|
| `OQ-ARC-01` | OIDC identity provider | Before Phase 5 auth work | Audit one self-hosted open-source OIDC provider (e.g. Keycloak) against one managed OIDC service. Stay standards-only (OIDC + PKCE + phishing-resistant MFA) so the system can change provider; never build a password system. | Self-hosted: local-first and residency control, but more operational and patching load. Managed: less to run, but a vendor dependency and data-residency questions. |
| `OQ-ARC-02` | External policy engine (OPA / Cedar) vs native PDP | Phase 6 | Keep the native PDP behind `PolicyAdapter` for the MVP. Audit OPA and Cedar in Phase 6, once real policies exist to test them against. | Native: simplest, no new language. External: proven policy tooling and analysis, but a second language and service to run. |
| `OQ-ARC-03` | Private assurance repository / vault | **Before Phase 5** (needed now) | Create a separate **private** GitHub repository for live findings, `RA-*`/`EXC-*` content and incidents, with access limited to the Human CEO and assurance offices. Use encrypted per-tenant object storage later for runtime evidence. | Without it, the 17 `VER-P2-*` findings stay unverifiable and live findings have nowhere compliant to go. Human CEO action only. |
| `OQ-ARC-04` | Initial model providers | Phase 6 | Choose at least **two** providers that pass the `CLO`/`CISO` data-handling profile: no training on customer data, stated retention, a DPA, and region options covering the `IN`/`EU` residency pins. Two are needed so the privacy-preserving fallback has a real alternative. | One provider is simpler, but then `NO_COMPLIANT_MODEL` outages are certain. |
| `OQ-ARC-05` | Secret vault (local + cloud) | Before Phase 5 | Prefer one product for both local and cloud. Audit an open-source vault (e.g. OpenBao) against the cloud provider's managed secret store with KMS. If HashiCorp Vault is considered, `CLO` must review its current licence. The vault also holds the KMS wrapping key for crypto-shredding (`SSC-ARC-004`). | One product: one runbook and one set of policies. Managed: less to run, but local development needs a stand-in. |
| `OQ-ARC-06` | `pgvector` index parameters under `RLS` at scale | Phase 8 | Defer, but require a benchmark at target scale with `RLS` enabled (recall and latency per tenant) before Phase 8 sign-off. No performance claims until then. | Tuning early wastes effort on guesses; tuning late risks a late redesign if `RLS` filtering hurts recall. |

## 6. Phase 5 Backlog (`SSC-ARC-005`)

Seven Low findings are carried forward explicitly; none is waived.

| ID | Item | Gate |
|---|---|---|
| `B5-01` | Emergency stop missing from the approval table | `E5`: fix before Phase 5 starts |
| `B5-02` | Side-effect ledger name and status inconsistent | `T5`: tests before `M4` |
| `B5-03` | Lease-expiry recovery during external actions | `T5` |
| `B5-04` | AI employee lifecycle ambiguity | `T5` |
| `B5-05` | Missing `StepCompleted` event | `T5` |
| `B5-06` | AI executive can resume a human-paused task | `E5` |
| `B5-07` | Hybrid-site trust boundary missing | `T5` |

`B5-01` and `B5-06` are raised to `E5` because they touch human authority.

## 7. Governance Finding — PR #4 Merge

PR #4 was created at 11:48:38 UTC and merged 13 seconds later by the Human CEO. It had no description, no recorded review and no CI checks; the repository has no CI workflows. `66466d3` was not yet independently verified at the time of merge. `CLAUDE.md` and `SSC-GOV-002` require M3 approval **before** a phase is treated as approved.

The merge is the Human CEO's authority and is **not** treated here as an M3 approval. Recommendations:
- Record D1–D3 explicitly, with a date, in `MASTER-EXECUTION-PLAN.md`.
- Before Phase 5 adds code, enable branch protection on `main`: require one review, and require the docs-check workflow that is the first Phase 5 CI job.

## 8. Evidence Required Before M3 Is Declared Complete

1. Written Human CEO decisions on D1–D3, recorded with a date in `MASTER-EXECUTION-PLAN.md` (Phase 2/3 headings) and `SSC-ARC-002` (ADRs Proposed → Accepted).
2. ✅ `VER-P34M-001` and `-002` fixed (`75e44c5`) and independently re-verified as closed (`SSC-VAL-P24-006`).
3. `SSC-ARC-005` accepted (D4), with owners for `B5-01` and `B5-06` and their `E5` fixes scheduled before Phase 5 starts.
4. `OQ-ARC-03` private repository created, or a dated Human CEO decision deferring it, with the consequence (17 `VER-P2-*` findings stay `CANNOT_VERIFY`) accepted.
5. Owners and dates for `OQ-ARC-01` and `OQ-ARC-05` audits, since both are due before Phase 5 auth and secrets work.
6. The PR #4 retrospective record (D6).

---

## 9. Decision Record

| Decision | Outcome | Recorded |
|---|---|---|
| D1 Phase 2 | **Approved** | Human CEO `Sunder-Chauhan`, 2026-12-18, in-session decision |
| D2 Phase 3 | **Approved**; `ADR-ARC-001`–`014` Accepted | Same |
| D3 Phase 4 | **Approved with conditions** (§4 residual risks) | Same |
| D4 Phase 5 backlog | **Accepted as binding** | Same |
| D5 Open architecture choices | **Open.** Phase 5 proceeds behind the `IdentityAdapter`/`SecretAdapter` with local-development implementations only; production selection waits for the `OQ-ARC-01`/`05` audits | — |
| D6 PR #4 retrospective | **Open** | — |

**M3: approved on 2026-12-18.** Same session, the Human CEO also decided for the later gates:
- **M4–M8:** build Phases 5–8 continuously; each milestone is marked *ready for approval* only, and the Human CEO approves at the end.
- **M8:** prepare, don't publish (no npm publish, client contact, deploy or spend).
- **Dependencies:** installing development dependencies is allowed, each after a licence check.
