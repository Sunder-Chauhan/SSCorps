# SSCorps — Risk Register Schema

**Document ID:** SSC-SEC-RISK-002  
**Version:** 1.0  
**Standard:** [risk-register/README.md](README.md) (`SSC-SEC-RISK-001`)  

---

## 1. Canonical YAML / JSON Record Schema

```yaml
risk_id: "RISK-2026-001"
project: "<project-name>"
category: "access_control" # secrets | auth | access_control | database | ai_agent | supply_chain | privacy | infra | availability
title: "<Concise risk statement>"
evidence_classification: "CONFIRMED" # CONFIRMED | SUSPECTED | CANNOT_VERIFY
source_reference: "<THREAT-MODEL / AUDIT / VULN / INC ID>"
likelihood: "medium" # low | medium | high
impact: "high" # low | medium | high | critical
inherent_severity: "high" # low | medium | high | critical
existing_controls:
  - "<Control ID or implemented safeguard>"
residual_severity: "medium"
treatment: "mitigate" # mitigate | accept | transfer | avoid
owner: "<Executive / Engineering Owner ID>"
exception_or_acceptance_id: null # EXC-... or RA-...
due_date: "2026-12-31"
status: "open" # open | in_remediation | accepted_bounded | verified_closed
verified_by: "<Independent CISO / CQO ID>"
last_reviewed_utc: "2026-12-17T00:00:00Z"
```

---

## 2. Markdown Table View Template *(For Private Project Registers)*

| Risk ID | Project | Category | Risk Description | Evidence Class | Inherent Severity | Mitigating / Compensating Controls | Residual Severity | Treatment (`Mitigate`/`Accept`/`Avoid`) | Owner | Exception / Acceptance ID | Status | Due Date |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `RISK-YYYY-001` | `<project>` | `<category>` | `<description>` | `CONFIRMED` | `<High>` | `<controls>` | `<Med>` | `<Mitigate>` | `<owner>` | `<None / RA-...>` | `<Open>` | `<YYYY-MM-DD>` |
