# SSCorps — Company OS Operational Runbooks (Index)

**Document ID:** SSC-SEC-RB-000  
**Version:** 1.0  
**Status:** Approved with conditions *(Phase 4; Human CEO approval 2026-12-18, D3 of `SSC-VAL-M3-001`; residual risks in its §4)*  
**Extends:** [Security Assurance Framework](../README.md) (`SSC-SEC-000`–`010`) — these runbooks apply those standards to the Company OS defined in [TECHNICAL-ARCHITECTURE.md](../../TECHNICAL-ARCHITECTURE.md) (`SSC-ARC-001`). They do **not** restate the standards; where a rule already exists, the runbook links to it.

---

## 1. Runbook Format (mandatory for every runbook)

| Field | Meaning |
|---|---|
| **Trigger** | Exact events, alerts, schedules or requests that start the runbook |
| **Owner** | Accountable office (`A`) and executing role (`R`) |
| **Procedure** | Numbered steps, each producing a recorded event or artifact |
| **Evidence** | What must be stored, where, with which classification (`CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY`) |
| **Escalation** | Who is informed, by when, on which condition |
| **Approval** | Tier and approver required to close or to take gated actions (`SSC-GOV-002`) |
| **Recovery** | How normal operation resumes and how the system proves it is safe |

**Evidence storage rule:** procedures, checklists and design-level threat analysis are public in this folder. **Live** findings, incident records (`INC-*`), exceptions (`EXC-*`), risk acceptances (`RA-*`), vulnerability reports and project threat models go to the private assurance store only (`SSC-SEC-001` §2.2; open item `OQ-ARC-03`).

## 2. Runbook Catalogue

| Runbook | Title | File | Owner |
|---|---|---|---|
| `RB-01` | System-specific threat analysis | [COMPANY-OS-THREAT-ANALYSIS.md](COMPANY-OS-THREAT-ANALYSIS.md) (`SSC-SEC-RB-001`) | `CISO` |
| `RB-02` | Zero-trust boundary verification | same file | `CISO` |
| `RB-03` | Human and agent identity lifecycle | [IDENTITY-TENANCY-SECRETS-RUNBOOKS.md](IDENTITY-TENANCY-SECRETS-RUNBOOKS.md) (`SSC-SEC-RB-002`) | `CISO` + `CHRO` |
| `RB-04` | Tenant isolation & `RLS` verification | same file | `CISO` + `CDO` |
| `RB-05` | Secrets management | same file | `CISO` + `CTO` |
| `RB-06` | Model-provider privacy & data residency | [AI-MODEL-TOOL-RUNBOOKS.md](AI-MODEL-TOOL-RUNBOOKS.md) (`SSC-SEC-RB-003`) | `CAIO` + `CLO` + `CISO` |
| `RB-07` | Tool / MCP onboarding and security | same file | `CISO` |
| `RB-08` | Prompt injection & data exfiltration response | same file | `CISO` + `CAIO` |
| `RB-09` | CI security gates | [CI-RELEASE-RISK-RUNBOOKS.md](CI-RELEASE-RISK-RUNBOOKS.md) (`SSC-SEC-RB-004`) | `CTO` + `CISO` |
| `RB-10` | Release and rollback | same file | `CISO` + `CLO` + `CQO` |
| `RB-11` | Security exceptions & risk acceptance | same file | `CISO` |
| `RB-12` | Company OS incident response | [INCIDENT-AND-RECOVERY-RUNBOOKS.md](INCIDENT-AND-RECOVERY-RUNBOOKS.md) (`SSC-SEC-RB-005`) | `CISO` + `CLO` |
| `RB-13` | Disaster recovery & backup restoration | same file | `COO` + `CDO` |
| `RB-14` | Open-source licensing & privacy workflows | [LEGAL-PRIVACY-OUTREACH-RUNBOOKS.md](LEGAL-PRIVACY-OUTREACH-RUNBOOKS.md) (`SSC-SEC-RB-006`) | `CLO` |
| `RB-15` | India DPDP & international jurisdiction procedures | same file | `CLO` + `CDO` |
| `RB-16` | Outreach consent & anti-spam compliance | same file | `CLO` + `CMO` |

## 3. Shared Definitions

- **Command Center actions** referenced here (`ActivateEmergencyStop`, `PlaceHold`, `RevokeCredential`, `DisableIntegration`, `SuspendEmployee`) are defined in [SERVICE-CONTRACTS.md](../../architecture/SERVICE-CONTRACTS.md) (`SSC-ARC-003`) §3.
- **Severity** follows [INCIDENT-RESPONSE-PLAN.md](../INCIDENT-RESPONSE-PLAN.md) (`SSC-SEC-008`) §1 (`SEV-1`–`SEV-4`).
- **Exercise cadence:** every runbook is exercised at least once before `M5` (MVP) acceptance and then per the cadence stated in it; untested runbooks are reported as `CANNOT_VERIFY`.

## 4. Limitations

Runbooks describe intended operation of software that does not exist yet (Phases 5–7). Each step that depends on a runtime capability is `CANNOT_VERIFY` until exercised. Legal procedures structure work for counsel; they are not legal advice and every output is `DRAFT PENDING QUALIFIED HUMAN LEGAL COUNSEL REVIEW`.
