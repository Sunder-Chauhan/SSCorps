# Security Exception Template

**Document ID:** SSC-SEC-TPL-005  
**Standard:** [SECURITY-GOVERNANCE-STANDARD.md](../SECURITY-GOVERNANCE-STANDARD.md) (`SSC-SEC-001` §1.4)  

---

- **Exception ID:** `EXC-<YYYY>-<NNN>` *(Non-Critical / non-blocking temporary deferral only; unresolved Critical/High release blockers require `RA-*` via Human CEO)*
- **Control / Finding ID Deferred:** `<e.g., SEC-STK-HOST-02 (Medium/Low)>`
- **Requestor (`CTO` / Dept Head):** `<ID>` · **Date:** `<YYYY-MM-DD>`
- **Duration Requested:** `<Max 90 days for Medium/Low>` · **Renewal Count:** `<0 | 1 max>` · **Expiration Date:** `<YYYY-MM-DD>`

## 1. Scope & Justification
- **Exact Scope Covered:** `<Specific service, route, or dependency — never organization-wide>`
- **Reason Control Cannot Be Met Before Release:** `<Specific technical blocker>`

## 2. Mandatory Compensating Controls & Remediation Plan
- **Compensating Controls:** `<e.g., IP allowlist, feature flag off, WAF rule, extra logging>`
- **Tracking Issue / Remediation Deadline:** `<REM-... ID + target date>`

## 3. Independent Sign-Off
- **`CISO` Approval / Conditions:** `<Approved / Denied>` — `<CISO ID / UTC>`
- **`CLO` Review (Required if Privacy/Legal/License impact):** `<Approved / N/A>` — `<CLO ID / UTC>`
- **`CQO` Verification Check (Compensating Controls Active):** `<CONFIRMED / BLOCKED>` — `<CQO ID / UTC>`
- **`Human CEO` Approval (Mandatory for >1 renewal or escalated policy exception):** `<Approved / Denied / N/A>` — `<Human CEO Signature / UTC>`
