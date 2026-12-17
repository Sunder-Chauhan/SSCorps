# Release Security Review Template

**Document ID:** SSC-SEC-TPL-007  
**Standard:** [RELEASE-ASSURANCE-STANDARD.md](../RELEASE-ASSURANCE-STANDARD.md) (`SSC-SEC-010`)  

---

- **Release ID / Tag / Commit SHA:** `<project-vX.Y.Z / sha>`
- **Target Environment:** `Staging` | `Production`
- **Delivery Owner (`CTO`/`COO`):** `<ID>` · **Release Date:** `<YYYY-MM-DD>`

## 1. Gate Evidence Checklist

| Gate Item | Status | Evidence Classification | Link / Command Output (Post-Final-Edit) | Owner |
|---|---|---|---|---|
| Threat Model (`SSC-SEC-002`) updated | `<PASS/FAIL>` | `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` | `<ref>` | `CISO` |
| Universal & Stack Checklists (`SSC-SEC-CHK-001..003`) | `<PASS/FAIL>` | `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` | `<private AUDIT ref>` | `AppSec` / `InfraSec` |
| AI Security Checklist (`SSC-SEC-CHK-002`) | `<PASS/FAIL/N/A>` | `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` / `N/A` | `<ref>` | `AISec` |
| Scanners (`gitleaks`, `trivy`, `semgrep`) | `<PASS/FAIL>` | `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` | `<CI run + timestamp>` | `CISO` |
| Tests, Typecheck & Engineering (`knip`, `jscpd`, cycle check) | `<PASS/FAIL>` | `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` | `<CI run + timestamp>` | `CTO` / `CQO` |
| Two-Account Isolation / `RLS` Negative Test | `<PASS/FAIL>` | `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` | `<test log>` | `DBSec` |
| Privacy, Consent, Deletion & OSS Licenses (`CLO`) | `<PASS/FAIL>` | `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` | `<CLO review>` | `CLO` |
| Rollback & Backup Restore Test (`SSC-SEC-009`) | `<PASS/FAIL>` | `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` | `<restore log>` | `COO` / `CDO` |
| Active Exceptions & Risk Acceptances (`TPL-004`/`005`) | `<NONE / LISTED>` | `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` | `<IDs + expiry>` | `CISO` / `Human CEO` |

## 2. Live Human Pre-Launch Actions Required (`Do This On Live`)
- `<List all config/secret/env/allowlist/DNS/billing steps from SSC-SEC-CHK-004 that must be repeated or verified on live>`

## 3. Independent Gate Sign-Offs & Verdict
- **`CISO` Security Gate:** `PASS` | `BLOCKED` (`<CISO ID / UTC>`)
- **`CLO` Legal/Privacy Gate:** `PASS` | `BLOCKED` (`<CLO ID / UTC>`)
- **`Qualified Human Legal Counsel` Sign-Off (If DPDP/GDPR/AGPL-GPL/Contract Scope Applies):** `APPROVED` | `N/A` (`<Counsel Ref / UTC>`)
- **`CQO` Independent Verification Gate:** `PASS` | `BLOCKED` (`<CQO ID / UTC>`) — Link [INDEPENDENT-VERIFICATION-REPORT-TEMPLATE.md](INDEPENDENT-VERIFICATION-REPORT-TEMPLATE.md)
- **`Human CEO` Production Release Authorization:** `APPROVED` | `DENIED` (`<Human CEO / UTC>`)
- **Final Release Verdict:** `APPROVED FOR RELEASE` | `CONDITIONAL RELEASE (WITH HUMAN ACTION)` | `BLOCKED` *(Never claim "100% secure")*
