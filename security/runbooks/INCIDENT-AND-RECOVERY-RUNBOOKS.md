# SSCorps — Company OS Incident Response & Disaster Recovery Runbooks

**Document ID:** SSC-SEC-RB-005  
**Version:** 1.0  
**Status:** Draft *(Phase 4; pending independent verification)*  
**Extends:** [INCIDENT-RESPONSE-PLAN.md](../INCIDENT-RESPONSE-PLAN.md) (`SSC-SEC-008`), [BACKUP-AND-DISASTER-RECOVERY.md](../BACKUP-AND-DISASTER-RECOVERY.md) (`SSC-SEC-009`) · Legal timelines: [LEGAL-KNOWLEDGE-GOVERNANCE.md](../../knowledge/LEGAL-KNOWLEDGE-GOVERNANCE.md) (`SSC-KNW-006`) · Architecture: `SSC-ARC-001` §12, §17.1, §19; `SSC-ARC-004` §4, §6

---

## RB-12 — Company OS Incident Response

`SSC-SEC-008` defines severities and the eight-phase lifecycle. This runbook adds the Company OS–specific actions.

### Trigger
Alerts from: gateway `DENIED`/egress spikes, budget or loop caps (`TM-06`), `RLS` test failure in production checks, secret scanners, integrity failures (`INTEGRITY_FAILURE`), unauthorized approval attempts, sandbox escape signals, provider/tool advisories, external reports.

### Owner
Incident Commander: `CISO` · `R`: SecOps, DevOps, `CDO` · Legal/notification: `CLO` · External communication: Human CEO.

### Procedure
1. **Declare & preserve:** create an incident record in the private store; set severity; snapshot relevant `exec.events`, `tool_calls`, `model_calls`, `audit` rows and logs to immutable storage **before** changing anything; use out-of-band communication if the Command Center or Git hosting may be compromised.
2. **Contain using Company OS controls** (pick the narrowest effective scope):

| Scenario | First containment actions |
|---|---|
| Runaway agent / spend | `SuspendEmployee`; revoke tokens; lower budget to zero for scope |
| Hijacked or injected agent | `PauseTask` → `SuspendEmployee`; continue in `RB-08` |
| Compromised tool / MCP server | `DisableIntegration`; block its egress; revoke its credentials (`RB-05`) |
| Provider key leak | Revoke at provider; rotate (`RB-05`); review usage records for exposure window |
| Cross-tenant exposure | `ActivateEmergencyStop{scope: project}` for affected projects; block affected query path; preserve evidence |
| Unauthorized approval / control-plane compromise | `ActivateEmergencyStop{scope: global}`; disable affected human accounts; verify approval records against digests |
| Checkpoint/event tampering | Stop affected executions; run hash-chain verification across streams; treat as `SEV-1` until disproved |
| CI / repository compromise | Follow `SSC-SEC-008` CI playbook; freeze releases (`RB-10`) |

3. **Investigate:** blast radius by tenant, project, records and side effects using the side-effect ledger and audit events; label each conclusion `CONFIRMED`/`SUSPECTED`/`CANNOT_VERIFY`.
4. **Notification assessment (`CLO`):** decide applicability of each regime per affected tenant/jurisdiction using `SSC-KNW-006`. Tracks run **in parallel**: CERT-In reporting within **6 hours** of noticing a covered incident (India); GDPR supervisory notice within **72 hours** where applicable (EU; the UK GDPR equivalent is to be confirmed by UK counsel); DPDP Board/user breach notice (`72`-hour rule in the phase effective **2027-05-13**); contractual notices to clients per DPA. Draft notices are `DRAFT PENDING QUALIFIED HUMAN LEGAL COUNSEL REVIEW`.
5. **Send** any external or regulatory notification only after Human CEO + qualified counsel approval (Tier 4, `SSC-GOV-002`).
6. **Eradicate & recover:** fix root cause; rotate exposed credentials; restore or reconcile data (`RB-13` if restore needed); re-verify boundaries (`RB-02`) and tenant isolation (`RB-04`).
7. **Close:** post-incident review within 5 business days (`SSC-SEC-TPL-006`), regression tests added, runbook updates proposed.

### Evidence
Incident record, preserved snapshots, timeline (UTC), containment actions with event IDs, notification decisions and approvals — **private store only**.

### Escalation
Per `SSC-SEC-008` §1: `SEV-1` → `CISO` + `CLO` + Human CEO within 15 minutes; `SEV-2` → within 1 hour.

### Approval
Emergency stop: `human_ceo`, `human_admin` or `CISO` (immediate). External notification and closure of `SEV-1`/`SEV-2`: Human CEO (Tier 4).

### Recovery
Resume via `DeactivateEmergencyStop` (global: Human CEO only) after `CISO` confirms containment and verification evidence; monitor for recurrence for at least 7 days.

---

## RB-13 — Disaster Recovery & Backup Restoration

### Trigger
Scheduled monthly Tier A restore test; semi-annual DR exercise; before major migrations; actual data loss, corruption or region outage.

### Owner
`A`: `COO` + `CDO` · `R`: DevOps / DBA · `V`: `CQO` (restore evidence), `CISO` (secret recovery).

### Procedure — Restore (test or real)
1. **Decide scope and point:** latest consistent point or PITR target before the corruption; for real incidents, record the decision rationale.
2. **Restore into an isolated environment first** (never over production directly): database from snapshot + WAL to target; object storage versions to matching point.
3. **Integrity checks:** checksums, row counts per schema vs. last metrics, `exec.events` hash-chain verification, checkpoint SHA-256 verification, `RLS` enabled/forced on all tenant tables (`RB-04` static check).
4. **Replay the Deletion Tombstone Log** across SQL rows, embeddings, object storage and `Mem0` so erased data does not return (`SSC-SEC-006` §1.3).
5. **Reconcile external side effects:** for every side effect after the restore point, query the external system by idempotency key/reference; record each result only through `ReconcileSideEffect` (the gateway writes the ledger) or, where a human decision is needed, `ResolveSideEffect` — **never by a direct database write**, so committed effects are not repeated; flag mismatches for humans (`SSC-SEC-009` §1.4).
6. **Application smoke test:** synthetic directive end to end in an internal tenant; Command Center loads; approvals and holds intact.
7. **Cut over** (real incident): keep agent activity paused, switch traffic, resume workers so executions continue from checkpoints.
8. Record achieved RPO and RTO against Tier A/B targets (`SSC-SEC-009` §1.2).

### Procedure — Secret & break-glass recovery
Follow `SSC-SEC-009` §1.3: dual-custody break-glass for root cloud, Git org, DNS, KMS and database; rotate every credential used during recovery afterwards (`RB-05`).

### Evidence
Restore log, integrity results, tombstone replay count, reconciliation report, smoke-test result, measured RPO/RTO. A backup without a successful restore test stays `CANNOT_VERIFY`.

### Escalation
Restore test failure → `High` finding, `COO` + `CDO` + `CISO`; missed RPO/RTO target → report to Human CEO.

### Approval
Production cut-over after real restore: Human CEO (Tier 4). Scheduled tests: `COO` (Tier 2).

### Recovery
Normal operation confirmed by post-cut-over checks; DR exercise findings tracked to closure (`SSC-SEC-TPL-009`).
