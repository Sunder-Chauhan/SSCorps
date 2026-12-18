# SSCorps — Phases 2–4 Remediation Record

**Document ID:** SSC-VAL-P24-002  
**Version:** 1.0  
**Date:** 2026-12-18  
**Responds to:** [Phases 2–4 Independent Verification Report](PHASE-2-4-INDEPENDENT-VERIFICATION.md) (`SSC-VAL-P24-001`, HEAD `fe576f7`)  
**Stance:** **Maker remediation record.** These are the maker's changes and self-checks, not independent verification. Each finding stays open until an independent re-verification (fresh context) confirms it closed; `M3` and Phase 4 approval remain Human CEO decisions.

---

## 1. Finding Disposition

| Finding | Sev. | Change made | Where |
|---|---|---|---|
| `VER-P34-001` | High | Split the **capability ceiling** (`min`, narrows only) from the **required approval tier** (`max` of action/tool/PDP tier, never lowered). | `SSC-ARC-001` §17.1 |
| `VER-P34-002` | High | Added the `EXECUTING_EFFECTS` state. Effects are only *proposed* in `RUNNING`, carried in the artifact digest, and dispatched only after review + independent verification + assurance clearance (+ human approval for Tier 4) on the **same digest**. `RecordSideEffectIntent` refuses otherwise. `ArtifactSubmitted` carries `proposed_effects[]`. | `SSC-ARC-001` §9.2, §11.2, §12.3; `SSC-ARC-003` §2, §4.4 |
| `VER-P34-003` | High | `agent-runtime` is now deployed as three process roles (`worker`, `gateway`, `verifier`), each with its own workload identity, vault policy and network policy. Zones split into Z2a/Z2b. Only `gateway` reads the vault and has egress. Updated boundary diagram, hybrid topology, ADRs and the `RB-02` step 3 test. | `SSC-ARC-001` §2, §4–5, §13, §19; `SSC-ARC-002` `ADR-ARC-001`, `ADR-ARC-007`; `RB-01`/`RB-02` |
| `VER-P34-004` | Medium | Tier 3–4/privileged employee registration and expansion is `human_ceo` only; suspension is a safety action; reactivation uses the same approver as registration. | `SSC-ARC-003` §3 |
| `VER-P34-005` | Medium | Gate kinds by tier (`ExecutiveSignoff`, `AssuranceClearance`, `HumanApproval`, `CounselAttestation`) plus an approval policy table mapping `SSC-GOV-002` §2 rows. Removed the generic `approve.tier4`. Added the `RecordCounselAttestation` command. | `SSC-ARC-001` §13, §17.3; `SSC-ARC-003` §3 |
| `VER-P34-006` | Medium | Added hold-from-any-state, cancellation, emergency-stop, effect-reconciliation and post-release re-verification rules. | `SSC-ARC-001` §11.2 |
| `VER-P34-007` | Medium | §6 is now the single complete error catalogue (11 codes added). `FAILED_INTEGRITY` renamed to `INTEGRITY_FAILURE`. `SCHEMA_VIOLATION` retries at step level only. | `SSC-ARC-003` §6; `SSC-ARC-001` §10.3, §19 |
| `VER-P34-008` | Medium | Personal data in insert-only events/audit is kept as opaque references or per-subject-key ciphertext. Erasure destroys the key (crypto-shredding). Added a `privacy` schema. | `SSC-ARC-004` §1, §4, §6 |
| `VER-P34-009` | Medium | Defined `TelemetryAdapter` and consent artifacts (`privacy.consent_artifacts`). | `SSC-ARC-001` §14, §18; `SSC-ARC-004` §1–2 |
| `VER-P34-010` | Medium | Hold release is human-only (accountable human of the office or Human CEO); AI may place holds only. Consistent with `CLAUDE.md`. | `SSC-ARC-001` §17.1; `SSC-ARC-003` §3 |
| `VER-P34-011` | Low | "exactly-once" changed to at-least-once + consumer dedupe; softened the `RLS` "guarantees" and "removes IDOR/BOLA" wording. | `SSC-ARC-001` §12.2; `SSC-ARC-002` `ADR-ARC-006` |
| `VER-P34-012` | Low | Context/boundary diagrams now show Z6, IdP, vault, MCP inside Z4 and gateway-only vault access. The ER diagram adds `EXECUTION`, `CONSENT_ARTIFACT`, and holds/approvals on plans and employees. | `SSC-ARC-001` §4; `SSC-ARC-004` §2 |
| `VER-P34-013` | Low | Added a workload-identity lifecycle (per role, per site, revocation, evidence). | `RB-03` |
| `VER-P34-014` | Low | Past working-tree state relabelled `CANNOT_VERIFY`; fixed the README reference. | `SSC-VAL-P2-001` |
| `VER-P34-015` | Low | Restored "Draft" in the status line pending `M3`. | `SSC-KNW-001`; `knowledge/README.md` |
| `VER-P34-016` | Low | `RB-08` recovery now reconciles side effects committed after the checkpoint first, and needs approval to resume past them. | `RB-08` |
| `VER-P34-017` | Low | Added a `.gitignore` negation for the public `HUMAN-RELEASE-AND-AUDIT-PROTOCOL.md`. | `.gitignore` |
| `VER-P34-018` | Low | Warm MCP processes are single-use per session. | `SSC-ARC-002` `ADR-ARC-008` |

## 2. Maker Self-Checks (not independent)

- Docs checker (relative links, Document IDs, `SSC-*` references, Mermaid block count): 0 broken links, 62 unique IDs, 0 duplicates, 16 Mermaid blocks; the only unresolved reference is the pre-existing example `SSC-SOP-ENG-001` in `knowledge/KNOWLEDGE-OBJECT-SCHEMA.md`.
- Searched for the old wording (`FAILED_INTEGRITY`, `approve.tier4`, `exactly-once`, bare `Z2`): none remain outside `SSC-VAL-P24-001`.
- Policy table rows were compared against `SSC-GOV-002` §2 rows 36–49.
- `git check-ignore` confirms the protocol file is no longer matched.
- Mermaid rendering: `CANNOT_VERIFY` (no renderer installed, by design: no package installs before Phase 5).

## 3. Still Open (not fixable by remediation)

- 17 `VER-P2-*` findings whose text is only in the private record — `CANNOT_VERIFY` here.
- `OQ-ARC-01`–`06` (IdP, OPA/Cedar audit, private vault, model providers, secret vault, `pgvector` tuning).
- Human CEO `M3` decision (Phase 2 + Phase 3) and Phase 4 approval.

---

## 4. Round 2 — Response to Re-Verification (`SSC-VAL-P24-003`, HEAD `25f3e41`)

**Stance:** these are maker changes, not yet independently re-verified.

| Finding | Change made | Where |
|---|---|---|
| `VER-P34R-001` | A task in `EXECUTING_EFFECTS` resumes there after a lost lease, never in `READY`/`RUNNING`. Intents dispatch only after the gateway re-check. | `SSC-ARC-001` §11.2, §12.3; `SSC-ARC-004` §4.2 |
| `VER-P34R-002` | Separate `RECONCILING` state (only for effects whose state is `UNKNOWN`); added `EXECUTING_EFFECTS → FAILED`. `WAITING_APPROVAL` is limited to budget, scope and tool requests. | `SSC-ARC-001` §11.2 |
| `VER-P34R-003` | Intents and results are written only through SECURITY DEFINER functions that enforce task state and digest records; `sscorps_runtime` has no direct DML on `exec.side_effect`. The gateway re-checks before dispatch; new `GATE_RECHECK_FAILED` code. | `SSC-ARC-001` §12.3; `SSC-ARC-004` §3; `SSC-ARC-003` §6 |
| `VER-P34R-004` | Z2a egress now explicitly includes the OTel collector and object storage (pre-signed, task-scoped URLs only); diagrams and the `RB-02` step 3 test updated. | `SSC-ARC-001` §4; `RB-02` |
| `VER-P34R-005` | The approval policy table now maps all 21 `SSC-GOV-002` §2 rows, including the `CQO` gates for `RA-*` and incident notification, production secrets, vendor commitments and pattern promotion. | `SSC-ARC-001` §17.3 |
| `VER-P34R-006` | Workload-identity block moved after registration step 4. | `RB-03` |
| `VER-P34R-007` | Subject keys are wrapped by an external KMS key. Every restore replays the deletion tombstones and destroys those keys again; the residual backup window is stated. | `SSC-ARC-004` §4, §6 |
| `VER-P34R-008` | Added the `gate_record` entity; `attempt` keyed by `execution_id`; `side_effect` carries `artifact_digest` and the full status list including `CANCELLED_BEFORE_COMMIT`. | `SSC-ARC-004` §2 |
| `VER-P34R-009` | Local, cloud and hybrid topology now show separate `worker`, `gateway` and `verifier` containers. | `SSC-ARC-001` §19 |
| Partials 006/007/009/012/016 | Spec-change arrow in the employee lifecycle; `NOT_FOUND` added to the catalogue; `ConsentRecorded` and `ExecutionResumed` events added; `PLAN` hold, gate-record relation and OTel in the diagrams; `RB-08` resumption past committed effects is now a human decision. | `SSC-ARC-001` §4, §9.1; `SSC-ARC-003` §2.1, §6; `SSC-ARC-004` §2; `RB-08` |

Maker self-check: docs checker reports 0 broken links, 64 unique IDs, 16 Mermaid blocks; the only unresolved reference is still the example `SSC-SOP-ENG-001`. Mermaid rendering is `CANNOT_VERIFY`.

---

## 5. Round 3 — Response to Final Review (`SSC-VAL-P24-004`, HEAD `31a189e`)

**Stance:** maker changes for the two M3 blockers; not independently re-verified. The seven Low findings are **tracked into Phase 5** without change, as the final review recommended.

| Finding | Change made | Where |
|---|---|---|
| `VER-P34F-001` | Hold release returns the task to its pre-hold state. A task held in `EXECUTING_EFFECTS`/`RECONCILING` goes back there with a gateway re-check, never to `READY`. `ON_HOLD → CANCELLED` if the hold is upheld. `FAILED → READY` is a human decision allowed only if no effect was ever dispatched; otherwise the task is cancelled and any retry is a new task. | `SSC-ARC-001` §11.2 |
| `VER-P34F-002` | New `sscorps_gateway` DB role, the sole writer of side-effect results; `sscorps_runtime` loses `EXECUTE` on `exec.record_side_effect_result()`. `InvokeTool` now specifies the dispatch re-check and `GATE_RECHECK_FAILED`. Gateway→PostgreSQL edges added to the boundary diagram. | `SSC-ARC-004` §3; `SSC-ARC-003` §4.3; `SSC-ARC-001` §4, §12.3 |

**Tracked into Phase 5 (unchanged):** `VER-P34F-003` (emergency-stop row in the approval table), `-004` (one ledger table name and status set), `-005` (lease-expiry wording and claim path for `EXECUTING_EFFECTS`), `-006` (spec-version state machine), `-007` (`StepCompleted` event catalogue), `-008` (human-placed pause needs a human to resume), `-009` (hybrid boundary in the §4.3 diagram).
