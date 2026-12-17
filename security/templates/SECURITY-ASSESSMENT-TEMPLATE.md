# Security Assessment Template (`AUDIT.md` Standard Format)

**Document ID:** SSC-SEC-TPL-002  
**Standard:** [HUMAN-RELEASE-AND-AUDIT-PROTOCOL.md](../checklists/HUMAN-RELEASE-AND-AUDIT-PROTOCOL.md) (`SSC-SEC-CHK-004`)  
**CRITICAL PRIVACY RULE:** *Completed assessments list system weaknesses. Add `AUDIT.md` / output files to `.gitignore`, never place in public `public/` web folders, and NEVER commit sensitive findings to public GitHub repositories.*  

---

## 1. Intake & Scope
- **Project / Target Repo:** `<name>` · **Environment:** `<Local / Preview / Staging / Prod>`
- **Detected Stack (From Code):** `<Frontend, Backend, DB, Auth, Payments, AI, Hosting>`
- **Intake Clarifications (Asked Only If Indeterminable From Code):** `<Deploy stage, live Auth config, payment/webhook mode, external AI/SaaS processors, target jurisdictions>`
- **Skipped Controls & Reason:** `<e.g., Mobile module NOT_APPLICABLE — web-only app>`
- **Auditor (`AppSec`/`AISec`/`InfraSec`):** `<ID>` (Distinct from Maker)
- **Audit Summary:** `<X CONFIRMED PASS · Y FAIL (Critical: _, High: _, Med: _, Low: _) · Z SUSPECTED · W CANNOT_VERIFY · N NOT_APPLICABLE>`

## 2. Control Findings Log

| Control ID | Result | Evidence Classification | Severity (if FAIL) | Evidence (`file:line` / masked secret `sk-e••••` / command output) | Checked Scope (Every route/table/file covered) | Risk & Recommended Root Fix | Status After Fix |
|---|---|---|---|---|---|---|---|
| `SEC-UNI-01` | `<PASS/FAIL/N/A>` | `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` | `<Crit/High/Med/Low/->` | `<exact file:line or cmd>` | `<files/routes>` | `<plain-language impact + fix>` | `<OPEN / FIXED & RE-VERIFIED>` |

## 3. Live-Environment Checks (`CANNOT_VERIFY` From Code)
- `<List live settings requiring Human Admin inspection, e.g., Supabase Security Advisor, prod CORS, billing caps, registrar 2FA>`

## 4. Limitations & Honest Verdict
- **Checks Not Executed / Out of Scope:** `<Explicitly list what was not tested>`
- **Assessment Verdict:** `<READY FOR FIX APPROVAL | READY FOR RELEASE REVIEW | BLOCKED>` *(Never claim "100% secure")*
