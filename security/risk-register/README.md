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

| Likelihood \ Impact | Low | Medium | High | Critical |
|---|---|---|---|---|
| **High** | Medium | High | **Critical** | **Critical** |
| **Medium** | Low | Medium | High | **Critical** |
| **Low** | Low | Low | Medium | High |

- **Critical / High Inherent Risks:** Require remediation prior to production release OR time-bounded `Human CEO` Risk Acceptance (`SSC-SEC-TPL-004`) where legally permissible and non-prohibited (`SSC-SEC-001` §1.4).
- **Medium / Low Risks:** Tracked in remediation backlog (`SSC-SEC-TPL-009`) with assigned owners, SLAs, and periodic `CISO` review.
