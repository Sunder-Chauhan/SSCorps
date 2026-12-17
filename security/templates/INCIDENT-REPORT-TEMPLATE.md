# Security Incident Report Template

**Document ID:** SSC-SEC-TPL-006  
**Standard:** [INCIDENT-RESPONSE-PLAN.md](../INCIDENT-RESPONSE-PLAN.md) (`SSC-SEC-008`)  
**Privacy Notice:** *Keep active incident logs, affected user lists, and forensic payloads strictly in private storage.*  

---

- **Incident ID:** `INC-<YYYY>-<NNN>`
- **Severity:** `SEV-1` | `SEV-2` | `SEV-3` | `SEV-4`
- **Incident Commander (`CISO`):** `<ID>` · **Legal Lead (`CLO`):** `<ID>` · **Ops Lead (`COO`):** `<ID>`
- **Status:** `DETECTED` | `CONTAINED` | `ERADICATED` | `RECOVERED` | `CLOSED`

## 1. Timeline (All Timestamps UTC)
- **Detected At:** `<timestamp>` via `<alert/report>`
- **Containment Executed At:** `<timestamp>` (`<keys revoked / agent halted / service isolated>`)
- **Resolved / Recovered At:** `<timestamp>`

## 2. Scope, Root Cause & Evidence Classification
- **Affected Systems & Tenants:** `<list>` (`CONFIRMED` vs `SUSPECTED`)
- **Initial Access Vector & Root Cause:** `<description>`
- **Data / Secret Exposure Assessment:** `<Whether PII, credentials, or funds were exposed — mark CANNOT_VERIFY if logs are missing>`
- **Preserved Forensic Artifacts:** `<immutable log/snapshot locations>`

## 3. Regulatory & External Communications (`CLO` + `Human CEO` Gate)
- **Statutory Notifications Evaluated (CERT-In / DPDP Act 2023 / GDPR):** `<Assessment by CLO + Human Counsel>`
- **Human CEO Communication Sign-Off:** `<Approved / Not Required>` — `<Human CEO / UTC>`

## 4. Post-Incident Actions & Preventive Controls
- **Action Items:** `<Link to REM-... tracking items, updated threat models, new regression checks>`
