# Threat Model Template

**Document ID:** SSC-SEC-TPL-001  
**Standard:** [THREAT-MODELING-STANDARD.md](../THREAT-MODELING-STANDARD.md) (`SSC-SEC-002`)  
**Classification Notice:** *Keep completed project threat models private when they disclose sensitive infrastructure or unmitigated attack paths.*  

---

## 1. Metadata
- **Project / Service Name:** `<name>`
- **Author (Maker):** `<CTO / Architect ID>`
- **Independent Reviewer (`CISO`):** `<CISO AppSec/AISec ID>`
- **Date / Commit / Architecture Version:** `<YYYY-MM-DD / ref>`
- **Approval Status:** `DRAFT` | `UNDER_REVIEW` | `APPROVED` | `REVISION_REQUIRED`

## 2. System Scope, Assets & Trust Boundaries
- **Stack Summary:** `<Frontend, Backend, DB, Auth, AI/MCP, Hosting>`
- **Sensitive Assets:** `<Credentials, PII, tenant data, billing state, prompts/memory>`
- **Trust Boundaries:**
  1. `<Browser / Mobile Client -> API Gateway>`
  2. `<API Backend -> Database / RLS / Vector Store>`
  3. `<Untrusted Docs / URLs -> LLM / Agent Sandbox / MCP Tools>`

## 3. STRIDE & AI Attack-Path Analysis

| Threat ID | Boundary / Entry Point | STRIDE / AI Category | Threat Actor & Attack Scenario | Likelihood | Impact | Inherent Severity | Planned / Implemented Mitigation | Verification Control ID | Evidence Status |
|---|---|---|---|---|---|---|---|---|---|
| `TM-01` | `<e.g., GET /api/items/:id>` | `<Info Disclosure / IDOR>` | `<User A enumerates UUIDs to read Tenant B data>` | `<Low/Med/High>` | `<High/Crit>` | `<Crit>` | `<Server-side AuthZ + PostgreSQL RLS>` | `SEC-UNI-12`, `SEC-STK-DB-01` | `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` |

## 4. Residual Risk & Sign-Off
- **Unresolved / Residual Risks:** `<List or None>`
- **CISO Reviewer Verdict:** `APPROVED` | `BLOCKED`
- **CISO Signature / Timestamp:** `<ID / UTC>`
