# Risk Acceptance Template

**Document ID:** SSC-SEC-TPL-004  
**Standard:** [SECURITY-GOVERNANCE-STANDARD.md](../SECURITY-GOVERNANCE-STANDARD.md) (`SSC-SEC-001` §1.4)  

---

- **Risk Acceptance ID:** `RA-<YYYY>-<NNN>`
- **Related Finding / Risk Register ID:** `<VULN-... / RISK-...>`
- **Project / System:** `<name>`
- **Severity:** `Critical` | `High` | `Medium` | `Low`
- **Prohibited Check:** Confirm this does **NOT** involve committed unrevoked secrets, missing AuthN on private endpoints, disabled multi-tenant `RLS`, or intentional security weakening (`SSC-SEC-001` §1.4).

## 1. Risk Summary & Business Justification
- **Unmitigated Risk Description:** `<What remains exposed>`
- **Why Remediation Is Deferred / Not Feasible Now:** `<Concrete engineering or business constraint>`
- **Compensating Controls Active:** `<Monitoring, network restriction, rate limits, manual review>`

## 2. Time Bound & Review Schedule
- **Acceptance Effective Date:** `<YYYY-MM-DD>`
- **Mandatory Expiration / Re-Evaluation Date:** `<YYYY-MM-DD>` *(Max `30` days for High/Critical; max `1` renewal; cannot be permanent)*

## 3. Dual Assurance & Human CEO Sign-Off
- **`CISO` Review Opinion & Conditions:** `<Approve with conditions / Object>` — `<CISO ID / UTC>`
- **`CLO` Review (Required if Privacy/Legal/License impact):** `<Opinion / N/A>` — `<CLO ID / UTC>`
- **`Human CEO` Final Authorization (Mandatory for High/Critical):** `<Approved / Denied>` — `<Human CEO Signature / UTC>`
