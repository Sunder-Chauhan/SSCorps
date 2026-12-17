# Remediation Tracking Template

**Document ID:** SSC-SEC-TPL-009  
**Standard:** [HUMAN-RELEASE-AND-AUDIT-PROTOCOL.md](../checklists/HUMAN-RELEASE-AND-AUDIT-PROTOCOL.md) (`SSC-SEC-CHK-004` Step 3)  

---

- **Project / Release:** `<name>` · **Tracker Owner (`CISO` / `COO`):** `<ID>`
- **Severity SLAs:** `Critical` (`Immediate / Block Release`) · `High` (`Block Release / <= 7 days`) · `Medium` (`<= 30 days`) · `Low` (`<= 90 days`)

| Rem ID | Source Finding (`VULN`/`AUDIT`) | Severity | Summary & Root Fix Required | Maker Assigned | Human Fix Approval? | Live Repeat Needed? | Status (`OPEN` / `FIX_SUBMITTED` / `RE_VERIFIED_PASS` / `BLOCKED`) | Post-Fix Independent Verification Ref | Due Date |
|---|---|---|---|---|---|---|---|---|---|
| `REM-001` | `<VULN-2026-001>` | `<Crit>` | `<Enforce server-side tenant_id RLS>` | `<eng-01>` | `APPROVED` (`Human/UTC`) | `<Yes: apply SQL migration on prod>` | `<OPEN>` | `<VER-...>` | `<YYYY-MM-DD>` |
