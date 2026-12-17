# SSCorps — Security Risk Register Standard

**Document ID:** SSC-SEC-RISK-001  
**Version:** 1.0  
**Owners:** `CISO` (Risk Ownership) · `CLO` (Legal/Privacy Risk) · `Human CEO` (Final Risk Acceptance)  
**Schema:** [RISK-REGISTER-SCHEMA.md](RISK-REGISTER-SCHEMA.md) (`SSC-SEC-RISK-002`)  

---

## 1. Public vs. Private Repository Boundary

`SSCorps` is currently a **public** repository. Therefore:
- This directory contains ONLY the **reusable risk-register standard and schema** (`SSC-SEC-RISK-001`, `SSC-SEC-RISK-002`).
- Populated project risk registers containing exploitable vulnerability locations, live infrastructure weaknesses, unpatched CVEs, or client details **MUST NOT be committed here**—store populated registers in an encrypted private repository or gitignored local path (`*-private.*` is blocked by `.gitignore`).

---

## 2. Risk Scoring & Decision Rules

### 2.1 Scoring Matrix

| Likelihood \ Impact | Low | Medium | High | Critical |
|---|---|---|---|---|
| **High** | Medium | High | **Critical** | **Critical** |
| **Medium** | Low | Medium | High | **Critical** |
| **Low** | Low | Low | Medium | High |

### 2.2 Likelihood & Impact Rating Rubric
- **Likelihood:**
  - **High:** Unauthenticated or trivial attack path, public exploit available, or zero special preconditions.
  - **Medium:** Requires low-privilege authenticated account, non-default configuration, or chained weakness.
  - **Low:** Requires privileged insider/admin access, physical compromise, or unlikely environmental preconditions.
- **Impact:**
  - **Critical:** Cross-tenant/mass PII or financial loss, admin takeover/RCE, unrevoked master secrets, or statutory breach notification trigger.
  - **High:** Single-tenant sensitive data exposure, within-tenant privilege escalation, service outage exceeding RTO, or material financial discrepancy.
  - **Medium:** Limited metadata leakage, bounded degradation/DoS, or moderate compliance gap with partial mitigations.
  - **Low:** Informational or defense-in-depth hardening opportunity without direct exploitability or data exposure.

### 2.3 Risk Treatment Rules
- **Critical / High Inherent Risks:** Require remediation prior to production release (SLA: `24h` Critical, `7d` High) OR time-bounded `Human CEO` Formal Risk Acceptance (`SSC-SEC-TPL-004`, max `30` days, non-prohibited controls only per `SSC-SEC-001` §1.4).
- **Medium / Low Risks:** Tracked in remediation backlog (`SSC-SEC-TPL-009`, SLA: `30d` Medium, `90d` Low) or covered by a `CISO`-approved Security Exception (`SSC-SEC-TPL-005`, max `90` days) with periodic `CISO` review.
