# SSCorps — Phases 2–4 Independent Re-Verification Report
**Document ID:** SSC-VAL-P24-003  
**Version:** 1.0  
**Date:** 2026-12-18  
**Branch / HEAD:** feat/phase-3-4-architecture-runbooks @ 25f3e41cb6c9116a501f68765c78c44cd6de2249  
**Verifier Stance:** Independent re-verifier in a fresh context (separate Claude Code subagent; did not author the reviewed material or the remediation). AI verification only — not Human CEO approval.

**Scope:** findings of [SSC-VAL-P24-001](PHASE-2-4-INDEPENDENT-VERIFICATION.md) re-checked against the files at HEAD and `git diff 584f163..25f3e41` (14 files, +204/−69). The maker's [remediation record](PHASE-2-4-REMEDIATION-RECORD.md) (`SSC-VAL-P24-002`) was used only as a pointer, not as evidence. Baselines: [AUTHORITY-MATRIX.md](../company/AUTHORITY-MATRIX.md) §2/§4, `CLAUDE.md`, [KNOWLEDGE-ARCHITECTURE.md](../KNOWLEDGE-ARCHITECTURE.md) §22. ARC-001 = [TECHNICAL-ARCHITECTURE.md](../TECHNICAL-ARCHITECTURE.md); ARC-003 = [SERVICE-CONTRACTS.md](../architecture/SERVICE-CONTRACTS.md); ARC-004 = [DATA-ARCHITECTURE.md](../architecture/DATA-ARCHITECTURE.md).

---

## 1. Verdicts

| Deliverable | Verdict | Ready for Human CEO `M3` review? |
|---|---|---|
| Phase 2 closeout ([PHASE-2-CLOSEOUT-REPORT.md](PHASE-2-CLOSEOUT-REPORT.md)) + `SSC-KNW-001` status | **APPROVE** | Yes — VER-P34-014/015 closed. |
| Phase 3 (ARC-001 + `architecture/`) | **APPROVE WITH CONDITIONS** | Yes, with conditions: no High finding remains fully open, but the effect-dispatch fix (VER-P34-002) has gaps in recovery, state-machine and enforcement point (VER-P34R-001/002/003), and the zone split (VER-P34-003) contradicts its own egress rule (VER-P34R-004). Recommend fixing these four Medium items before the `M3` decision. |
| Phase 4 ([security/runbooks/](../security/runbooks/README.md)) | **APPROVE WITH CONDITIONS** | Yes, with conditions: RB-02 step 3 inherits VER-P34R-004; RB-03 list regression (VER-P34R-006); RB-08 approver (VER-P34-016 partial). |

Counts: **11 CLOSED · 7 PARTIALLY CLOSED · 0 OPEN**; 9 new findings (4 Medium, 5 Low; none High).

## 2. Finding Closure (VER-P34-001…018)

| ID | Status | Evidence (HEAD) | Label |
|---|---|---|---|
| 001 | CLOSED | ARC-001:514–515 splits capability ceiling (`min`) from required approval tier (`max`, never lowered); decision-table tests required by ADR-REGISTER.md:150. | CONFIRMED |
| 002 | PARTIALLY CLOSED | `EXECUTING_EFFECTS` added; dispatch only after review + verification + clearance (+ Tier 4 human) on same digest (ARC-001:344–351, 364, 400–401; ARC-003:49, 109). Residual: recovery path, `WAITING_APPROVAL` overload and enforcement point — VER-P34R-001/002/003. | CONFIRMED |
| 003 | PARTIALLY CLOSED | Three process roles with own identity/vault/network policy (ARC-001:27, 91–93, 103–159, 170, 440; ADR-REGISTER.md:39, 43, 94; RB-02 step 3 COMPANY-OS-THREAT-ANALYSIS.md:73). Residual: Z2a egress rule contradicts diagrams (VER-P34R-004); Local/Hybrid topology diagram not split (VER-P34R-009). | CONFIRMED |
| 004 | CLOSED | ARC-003:72–75: Tier 3–4/privileged registration and expansion `human_ceo` only; reactivation same approver; out-of-spec tool = spec change. Matches AUTHORITY-MATRIX row "AI employee creation" (line 48). | CONFIRMED |
| 005 | CLOSED | Gate kinds by tier, policy table, `CounselAttestation` (ARC-001:531–553; ARC-003:68–69); `approve.tier4` removed (ARC-001:449). Fidelity gaps in the table → VER-P34R-005. | CONFIRMED |
| 006 | PARTIALLY CLOSED | Holds/cancel/emergency/reconciliation rules added (ARC-001:327–364). Residual: employee lifecycle (ARC-001:229–240) still lacks `ACTIVE → PENDING_APPROVAL` on spec change though ARC-001:242 requires re-approval. | CONFIRMED |
| 007 | PARTIALLY CLOSED | ARC-003:140–170 now single catalogue; scan of ARC-001, `architecture/*`, runbooks finds every error code present except `NOT_FOUND` (ARC-003:100, in original list). `INTEGRITY_FAILURE` unified (ARC-001:608); retry rule aligned (ARC-001:299, ARC-003:152). | CONFIRMED |
| 008 | CLOSED | ID-only refs or per-subject-key ciphertext; chain hashes ciphertext; erasure destroys key (ARC-004:20, 111, 138). Consistent with `hash = sha256(prev_hash ‖ payload)` (ARC-004:110). Backup residual → VER-P34R-007. | CONFIRMED |
| 009 | PARTIALLY CLOSED | `TelemetryAdapter` defined (ARC-001:562); `privacy.consent_artifacts` entity (ARC-004:20, 51, 77). Residual: `ConsentRecorded` event (ARC-001:477) is absent from the ARC-003 §2 event table. | CONFIRMED |
| 010 | CLOSED | Release human-only, AI may only place (ARC-001:516; ARC-003:70–71); consistent with `CLAUDE.md`. | CONFIRMED |
| 011 | CLOSED | At-least-once + dedupe (ARC-001:396; ARC-004:125); `RLS` wording softened (ADR-REGISTER.md:86, 88). No "guarantee"/"exactly-once" left in scope. | CONFIRMED |
| 012 | PARTIALLY CLOSED | Boundary diagram adds Z6/IdP/Vault/egress (ARC-001:98–157); ER adds `EXECUTION`, `CONSENT_ARTIFACT`, holds on artifact/employee (ARC-004:39–54). Residual: no hold on `PLAN` (ARC-001:516 says plans can be held); OTel export and hybrid workers still not in boundary diagram. | CONFIRMED |
| 013 | CLOSED | Workload-identity lifecycle added (IDENTITY-TENANCY-SECRETS-RUNBOOKS.md:34–38). Insertion broke adjacent list → VER-P34R-006. | CONFIRMED |
| 014 | CLOSED | Relabelled `CANNOT_VERIFY`; README reference fixed (PHASE-2-CLOSEOUT-REPORT.md:18, 41). | CONFIRMED |
| 015 | CLOSED | "Draft" restored (KNOWLEDGE-ARCHITECTURE.md:10; knowledge/README.md:5). | CONFIRMED |
| 016 | PARTIALLY CLOSED | Reconcile-first step added (AI-MODEL-TOOL-RUNBOOKS.md:110–112), but resuming past committed effects needs only the "owning executive" (may be AI), weaker than "human reconciliation" in ARC-001:608 and ARC-004:120. | CONFIRMED |
| 017 | CLOSED | Negation at `.gitignore:50`; `git check-ignore` exit 1 for the protocol file. | CONFIRMED |
| 018 | CLOSED | Warm MCP processes single-use per session (ADR-REGISTER.md:105). | CONFIRMED |

## 3. New Findings

| ID | Sev. | File:Line | Issue | Fix |
|---|---|---|---|---|
| VER-P34R-001 | Medium | architecture/DATA-ARCHITECTURE.md:117, 119; TECHNICAL-ARCHITECTURE.md:400 | Recovery not updated for `EXECUTING_EFFECTS`: lease expiry sends the task to `READY` and the next attempt "may dispatch" `INTENT_RECORDED` effects. That either dispatches from `RUNNING` (forbidden by ARC-001:400) or re-runs the whole maker pipeline after effects were partly committed. | Tasks in `EXECUTING_EFFECTS` recover in `EXECUTING_EFFECTS` (new attempt, same digest); dispatch re-checks state + digest-bound records; add this branch to ARC-004 §4.2. |
| VER-P34R-002 | Medium | TECHNICAL-ARCHITECTURE.md:330, 337, 349–351 | `WAITING_APPROVAL` is overloaded (budget/scope requests from `RUNNING` and effect reconciliation from `EXECUTING_EFFECTS`). The diagram allows `WAITING_APPROVAL → EXECUTING_EFFECTS` whatever the origin, and `→ READY` after effects committed. A definitively `FAILED` effect has no exit from `EXECUTING_EFFECTS`. | Add a distinct `RECONCILING` state (only `EXECUTING_EFFECTS ↔ RECONCILING`) and an `EXECUTING_EFFECTS → FAILED` (escalation) transition. |
| VER-P34R-003 | Medium | TECHNICAL-ARCHITECTURE.md:170, 401–402; architecture/DATA-ARCHITECTURE.md:96; architecture/SERVICE-CONTRACTS.md:99 | The gate "engine refuses the intent" lives in the `execution` module of the semi-trusted Z2a `worker`, whose DB role has DML on `exec`. The Z2b gateway's `InvokeTool` dispatch does not re-check state or digest records. A hijacked worker could write an intent row directly (`SUSPECTED`; the text does not name an enforcement point outside Z2a). | Enforce at dispatch in the Z2b gateway **and** in the DB (constraint/trigger or a `SECURITY DEFINER` function); no direct `INSERT` on `exec.side_effects` for `sscorps_runtime`. |
| VER-P34R-004 | Medium | TECHNICAL-ARCHITECTURE.md:91, 159 vs 78, 80, 156; security/runbooks/COMPANY-OS-THREAT-ANALYSIS.md:73 | Z2a egress is "only gateway, control plane, PostgreSQL", yet workers write to object storage and the OTel collector in both diagrams. RB-02 step 3 cannot pass as written. | List object storage and OTel collector (private endpoints) in the Z2a allowlist and RB-02 step 3, or route them through Z2b. |
| VER-P34R-005 | Low | TECHNICAL-ARCHITECTURE.md:538–551 vs company/AUTHORITY-MATRIX.md:37, 39, 40, 29, 31, 47 | The policy table says it "maps every row" but lists "key rows". It drops the `CQO` independent gate for `RA-*` and for external incident notification, and has no rows for production secrets/key rotation (Human Admin/CEO), paid SaaS adoption, production infra/vendor commitments or pattern promotion. No row names a weaker approver than the matrix. Notes (stricter, acceptable): human-only hold release; `human_admin` gate for Tier 0–2 employee specs. | Add the `CQO` gates and the missing rows, or state where the full table lives. |
| VER-P34R-006 | Low | security/runbooks/IDENTITY-TENANCY-SECRETS-RUNBOOKS.md:34–39 | The workload-identity block was inserted inside the "AI employee registration" list, so its step 4 (smoke task) now appears as a duplicate "4." under workload identity. | Move the block after line 39. |
| VER-P34R-007 | Low | architecture/DATA-ARCHITECTURE.md:20, 111, 138–139 | `privacy.subject_keys` sits in the same PostgreSQL, so WAL/PITR and snapshots retain the destroyed keys. A restore brings them back, and tombstone replay (salted hash) is not said to re-destroy them. The hash-chain logic itself is consistent. | Hold subject keys in KMS/a store excluded from DB backups, or make tombstone replay destroy keys by `subject_ref`. State the backup-retention residual window. |
| VER-P34R-008 | Low | architecture/DATA-ARCHITECTURE.md:19, 40 vs 73, 78; TECHNICAL-ARCHITECTURE.md:372 vs 395 | Data model lags the new contracts: there are no entities for `ExecutiveSignoff`/`AssuranceClearance`/`CounselAttestation`; `attempt` is still keyed by `task_id` while the ER diagram has `EXECUTION ||--o{ ATTEMPT`; `side_effect.approval_ref?` is not the new `artifact_digest`; `CANCELLED_BEFORE_COMMIT` is missing from the ledger status set. | Align the ARC-004 attribute table and ledger statuses. |
| VER-P34R-009 | Low | TECHNICAL-ARCHITECTURE.md:575, 579–593 | The Local row ("`agent-runtime` (N workers)") and the topology diagram still show one runtime box, not the `worker`/`gateway`/`verifier` containers that RB-02 requires. | Show the three roles in the Local/Cloud/Hybrid rows and diagram. |

**Regression checks:** (a) §11.2 state machine — every state reachable, terminals `COMPLETED`/`CANCELLED` correct, and no diagram path reaches `EXECUTING_EFFECTS` without verification + clearance (+ Tier 4 human). Exceptions are the R-002 overload and the R-001 recovery path. (b) §17.3 — no weaker approver; omissions in R-005. (c) Zone naming — no bare `Z2` remains; ARC-001, ADR-REGISTER and runbooks use `Z2a`/`Z2b`/`Z3` consistently (`CONFIRMED`). (d) Error catalogue — complete except `NOT_FOUND` (VER-P34-007). (e) Crypto-shredding consistent with the hash chain; backup gap R-007. (f) Mermaid — `erDiagram` cardinalities (`}o--o|`, `||--||`) and `stateDiagram-v2` labels are syntactically valid by inspection.

**Reference check (node script, 72 `.md` files):** 64 Document IDs including this report, 0 duplicates, 0 broken relative links, 16 Mermaid blocks. All `ADR-ARC-*`, `TM-*`, `RB-*` and `OQ-ARC-*` references resolve. The only unresolved `SSC-*` reference is the pre-existing example `SSC-SOP-ENG-001` (knowledge/KNOWLEDGE-OBJECT-SCHEMA.md). `git check-ignore` does not ignore this report.

## 4. CANNOT_VERIFY

1. Mermaid rendering: inspected for syntax only; no renderer was run (no installs before Phase 5).
2. The 17 private `VER-P2-*` findings, and GitHub-side PR/branch-protection state.
3. Runtime behaviour (egress policy, vault policy, `RLS`, recovery, crypto-shredding): no system exists before Phases 5–8.
4. Currency of legal facts. The remediation changed no legal content, and none was re-checked against official sources.
