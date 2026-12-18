# SSCorps — Phases 2–4 Final Independent Review Report
**Document ID:** SSC-VAL-P24-004  
**Version:** 1.0  
**Date:** 2026-12-18  
**Branch / HEAD:** feat/phase-3-4-architecture-runbooks @ 31a189e7c023199170f67d2a56716a435fcd6008  
**Verifier Stance:** Final independent verifier in a fresh context (separate Claude Code subagent; did not author the reviewed material or any remediation). AI verification only — not Human CEO approval.

**Scope:** open/partial items and new findings of [SSC-VAL-P24-003](PHASE-2-4-REVERIFICATION-REPORT.md), re-checked against files at HEAD and `git diff a7840f5..31a189e` (7 files, +91/−36). The maker's [remediation record](PHASE-2-4-REMEDIATION-RECORD.md) §4 was used only as a pointer. Baselines: [AUTHORITY-MATRIX.md](../company/AUTHORITY-MATRIX.md) §2 (22 rows, lines 29–50) and §4, `CLAUDE.md`. ARC-001 = [TECHNICAL-ARCHITECTURE.md](../TECHNICAL-ARCHITECTURE.md); ARC-003 = [SERVICE-CONTRACTS.md](../architecture/SERVICE-CONTRACTS.md); ARC-004 = [DATA-ARCHITECTURE.md](../architecture/DATA-ARCHITECTURE.md); RB-03 file = [IDENTITY-TENANCY-SECRETS-RUNBOOKS.md](../security/runbooks/IDENTITY-TENANCY-SECRETS-RUNBOOKS.md).

---

## 1. Verdicts

| Deliverable | Verdict | Ready for Human CEO review? |
|---|---|---|
| Phase 2 closeout ([PHASE-2-CLOSEOUT-REPORT.md](PHASE-2-CLOSEOUT-REPORT.md)) + `SSC-KNW-001` status | **APPROVE** | Yes, for `M3`. Unchanged since `SSC-VAL-P24-003`. |
| Phase 3 (ARC-001 + `architecture/`) | **APPROVE WITH CONDITIONS** | Yes, for `M3`, once the two Medium blockers VER-P34F-001/002 are fixed, or the Human CEO explicitly accepts them as `M3` conditions. Both are small text fixes to the core effect gate. No finding weakens an approver, releases a hold through AI, or automates Tier 4. |
| Phase 4 ([security/runbooks/](../security/runbooks/README.md)) | **APPROVE WITH CONDITIONS** | Yes, for Phase 4 review. The only runbook residual is the Low item VER-P34F-005 (RB-03 wording), which can be tracked into Phase 5. |

Counts across the 16 re-checked items: **10 CLOSED · 6 PARTIALLY CLOSED · 0 OPEN**. New findings: 9 (2 Medium, which are `M3` blockers; 7 Low, which can be tracked into Phase 5).

## 2. Closure Table

| ID | Status | Evidence (HEAD) | Label |
|---|---|---|---|
| VER-P34R-001 | PARTIALLY CLOSED | A crash in `EXECUTING_EFFECTS` now resumes there (ARC-001:360, 414; ARC-004:122). Residual: hold release and `FAILED` retry still lead back to `READY` (VER-P34F-001), and old "returns to `READY`" wording remains (VER-P34F-005). | CONFIRMED |
| VER-P34R-002 | CLOSED | `RECONCILING` state (ARC-001:356–358), `EXECUTING_EFFECTS → FAILED` (359); `WAITING_APPROVAL` is restricted to budget/scope/tool requests (373). | CONFIRMED |
| VER-P34R-003 | PARTIALLY CLOSED | `SECURITY DEFINER` intent function, and no direct DML on the ledger for `sscorps_runtime` (ARC-001:411; ARC-004:99). Gateway re-check (ARC-001:412) and `GATE_RECHECK_FAILED` (ARC-003:172). Residual: no gateway DB role, the result function is callable by workers, and the `InvokeTool` contract was not updated (VER-P34F-002). | CONFIRMED |
| VER-P34R-004 | CLOSED | The Z2a egress rule (ARC-001:91, 164), the diagrams (78, 157–161) and RB-02 step 3 ([COMPANY-OS-THREAT-ANALYSIS.md](../security/runbooks/COMPANY-OS-THREAT-ANALYSIS.md):73) all list the OTel collector and object storage (pre-signed URLs). | CONFIRMED |
| VER-P34R-005 | PARTIALLY CLOSED | The table is now row-by-row (ARC-001:550–572), the `CQO` gates for `RA-*` and incident notification are present, and no approver is weaker than the matrix. It has 21 rows against 22 in the matrix: "Emergency company-wide stop / task kill" (AUTHORITY-MATRIX.md:50) is missing, although line 548 says the table covers "every" row (VER-P34F-003). | CONFIRMED |
| VER-P34R-006 | CLOSED | Registration step 4 restored at RB-03 file:33; workload-identity block follows (35–39). | CONFIRMED |
| VER-P34R-007 | CLOSED | Every restore replays the tombstones and destroys the subject keys again; the residual window is stated (ARC-004:141). Note: the KMS wrap alone (ARC-004:114) does not stop a restored key from being unwrapped, so the replay step is the effective control. | CONFIRMED |
| VER-P34R-008 | PARTIALLY CLOSED | `gate_record` (ARC-004:84), `attempt.execution_id` (75) and `side_effect.artifact_digest` plus statuses (80) added. Residual: the ledger status set and table name differ between ARC-001 and ARC-004 (VER-P34F-004). | CONFIRMED |
| VER-P34R-009 | CLOSED | The Local, Hybrid and topology diagram show separate `worker`/`gateway`/`verifier` roles (ARC-001:596, 598, 602–620). | CONFIRMED |
| VER-P34-002 | PARTIALLY CLOSED | Still partial for the same reasons as R-001 and R-003 (VER-P34F-001/002). No diagram path dispatches without review, verification and clearance (plus a Tier 4 human). | CONFIRMED |
| VER-P34-003 | CLOSED | R-004 and R-009 are closed; zone names Z0–Z6 and Z2a/Z2b are consistent across ARC-001, ADR-REGISTER and RB-02. | CONFIRMED |
| VER-P34-006 | CLOSED | `ACTIVE → PENDING_APPROVAL` on spec change (ARC-001:242). The modelling flaw this introduces is tracked as VER-P34F-006. | CONFIRMED |
| VER-P34-007 | CLOSED | `NOT_FOUND` is catalogued (ARC-003:171). A node scan found no other uncatalogued error code in ARC-001, `architecture/*` or the runbooks. | CONFIRMED |
| VER-P34-009 | CLOSED | `ConsentRecorded` / `ExecutionResumed` in ARC-003 §2.1 (57–58). | CONFIRMED |
| VER-P34-012 | PARTIALLY CLOSED | `HOLD → PLAN` and `GATE_RECORD` added (ARC-004:55–56), and OTel in the boundary diagram (ARC-001:130, 158–161). Residual (Low): the §4.3 boundary diagram still has no hybrid-site boundary, no worker→control-plane edge and no gateway→PostgreSQL edge. | CONFIRMED |
| VER-P34-016 | CLOSED | RB-08 resumption past committed effects needs a human decision ([AI-MODEL-TOOL-RUNBOOKS.md](../security/runbooks/AI-MODEL-TOOL-RUNBOOKS.md):111). | CONFIRMED |

## 3. New Findings

| ID | Sev. | Blocker for `M3`? | File:Line | Issue | Fix |
|---|---|---|---|---|---|
| VER-P34F-001 | Medium | **Yes** | ARC-001:362–363, 370 vs 414 | A hold can be placed on `EXECUTING_EFFECTS` or `RECONCILING`, and its release returns the task to `READY`. That re-enters `RUNNING`, so the maker pipeline re-runs after effects were committed, which §12.3 step 4 forbids. Also, `FAILED → READY: Human/owner retry` (where the owner may be an AI) contradicts "a retry is a new, separately approved task" (414). | After hold release, return the task to its pre-hold state, or to `EXECUTING_EFFECTS`/`RECONCILING` with a gateway re-check, whenever ledger rows exist. Allow `FAILED → READY` only if no effect was dispatched; otherwise allow only `CANCELLED` plus a new task. |
| VER-P34F-002 | Medium | **Yes** | ARC-004:96–102, 99; ARC-001:412, 585, 150–161; ARC-003:102 | The Z2b gateway must read task state and gate/approval records, and write effect results and `finops.usage_records`. No gateway DB role exists, and `sscorps_runtime` explicitly has no approval-table access, so the re-check has no specified data path. `exec.record_side_effect_result()` is granted to workers, so a hijacked worker could mark effects `COMMITTED`/`FAILED` (`SUSPECTED`). `InvokeTool` does not mention the re-check or `GATE_RECHECK_FAILED`. | Add an `sscorps_gateway` role with read access to task state and gate records, and grant the result function and usage writes to it only. Revoke the result function from `sscorps_runtime`. Update `InvokeTool` and add the gateway→PostgreSQL edge to §4.3. |
| VER-P34F-003 | Low | No (Phase 5) | ARC-001:548–572 vs AUTHORITY-MATRIX.md:50 | The policy table has 21 rows against 22 in the matrix; the "Emergency stop / task kill" row is missing. Its approvers are present elsewhere (ARC-001:527; ARC-003:80). | Add the row (`human_ceo` / `human_admin` / `CISO` office; lifting a global stop: `human_ceo` only). |
| VER-P34F-004 | Low | No | ARC-001:405 vs 411; ARC-004:80, 99 | The ledger is named `exec.side_effects` with `COMPENSATED`, while the grant and status list use `exec.side_effect` with `CANCELLED_BEFORE_COMMIT` (used at ARC-001:382). Neither status set is complete, and the grant exclusion names a table other than the ledger. | Use one table name and one status set in both documents. |
| VER-P34F-005 | Low | No | ARC-004:120; RB-03 file:38; ARC-001:253; ARC-003:108 | Leftover wording says expired leases or revoked identities return tasks to `READY`. `ClaimTask` and §9.2 only claim `READY` tasks, so no claim path exists for resuming in `EXECUTING_EFFECTS`. | Add an "unless in `EXECUTING_EFFECTS`/`RECONCILING`" clause, and add a claim path for effect-execution attempts. |
| VER-P34F-006 | Low | No | ARC-001:242 | `ACTIVE → PENDING_APPROVAL` "(old version stays active)" contradicts the state semantics: the employee is no longer `ACTIVE`, and `PENDING_APPROVAL → DRAFT` would demote a live employee. | Model the spec-version approval as a separate state machine; the employee stays `ACTIVE`. |
| VER-P34F-007 | Low | No | ARC-001:213, 326 vs ARC-003:41–58 | The `StepCompleted` event is used but not in the §2.1 table, and ARC-001 §11.1 omits `ConsentRecorded`/`ExecutionResumed`. | Add `StepCompleted` to ARC-003 §2.1 and align the §11.1 list. |
| VER-P34F-008 | Low | No | ARC-003:79 | `ResumeTask` through the "owning executive approval queue" lets an AI executive resume a task that a human paused (a weaker form of the matrix row "task kill", AUTHORITY-MATRIX.md:50). | Resuming a human-placed pause requires a human. |
| VER-P34F-009 | Low | No | ARC-001:130–161 | (VER-P34-012 residual) The §4.3 boundary diagram has no hybrid-site boundary and no worker→control-plane edge, although the egress rule allows that path (164). | Add the hybrid site subgraph and the edge. |

**Regression sweep:**
- **(a) State machine.** Every §11.2 state is reachable and has an exit. The terminals (`COMPLETED`, `CANCELLED`) are correct. Every arrow into `EXECUTING_EFFECTS` comes after review, verification and clearance (plus a Tier 4 human); the only exception is F-001. ARC-004 §4.2 and ARC-003 §4.4 are consistent except for F-005.
- **(b) Approval table.** 21 of 22 matrix rows are mapped, and none names a weaker approver (F-003).
- **(c) Authority.** No AI self-approval, AI hold release or Tier 4 automation (ARC-001:526; ARC-003:73). F-008 is a minor pause-control gap.
- **(d) Codes and events.** All error codes are in the §6 catalogue; the only uncatalogued event is F-007.
- **(e) Zones.** Z0–Z6 and Z2a/Z2b are consistent.
- **(f) Mermaid.** By inspection, the self-transition (ARC-001:360), the new `erDiagram` relations and the flowchart labels are valid syntax.
- **(g) Overclaims.** No "guarantee", "exactly-once" or compliance overclaims were found.

**Reference check** (node script, 73 `.md` files):
- 64 Document IDs (62 declared in the `**Document ID:**` form plus 2 in the table form), 0 duplicates.
- 0 broken relative links, 16 Mermaid blocks.
- All `ADR-ARC-*`, `ADR-KNW-*`, `RB-*`, `TM-*` and `OQ-ARC-*` references resolve.
- The only unresolved `SSC-*` reference is the pre-existing example `SSC-SOP-ENG-001`.
- `git check-ignore` does not ignore this report.

## 4. CANNOT_VERIFY

1. Mermaid rendering: syntax was inspected only; no renderer was run (no installs before Phase 5).
2. The 17 private `VER-P2-*` findings, and GitHub-side PR and branch-protection state.
3. Runtime behaviour (egress, vault policy, `RLS`, `SECURITY DEFINER` enforcement, recovery, crypto-shredding): no system exists before Phases 5–8.
4. Which DB role writes `work.tasks.state`. `sscorps_runtime` has no `work` DML (ARC-004:99), so the transitions are presumably made by the control plane, but this is not stated.
5. Currency of legal facts: no legal content changed in this round.
