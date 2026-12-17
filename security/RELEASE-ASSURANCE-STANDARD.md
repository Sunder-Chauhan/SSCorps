# SSCorps — Release Assurance Standard

**Document ID:** SSC-SEC-010  
**Version:** 1.0  
**Scope:** Mandatory release gating for every SSCorps platform, client application, API, AI agent capability, and major infrastructure change.  
**Owners & Approval:** `CISO` (Security Gate) · `CLO` (Privacy/License Gate) · `CQO` (Quality/Verification Gate) · `Human CEO` (Production Release Authority).  
**Related Templates:** [RELEASE-SECURITY-REVIEW-TEMPLATE.md](templates/RELEASE-SECURITY-REVIEW-TEMPLATE.md) (`SSC-SEC-TPL-007`), [INDEPENDENT-VERIFICATION-REPORT-TEMPLATE.md](templates/INDEPENDENT-VERIFICATION-REPORT-TEMPLATE.md) (`SSC-SEC-TPL-008`).  

---

## 1. Policy Requirements

### 1.1 Mandatory Release Evidence Bundle
No production release may proceed unless all applicable artifacts below are present, fresh (generated **after** the final code/config edit), and independently verified:
1. **Threat Model Review:** Up-to-date Threat Model (`SSC-SEC-002`) covering new surfaces, auth, multi-tenancy, payments, or AI features.
2. **Code & Infrastructure Audit:** Applicable checklists (`SSC-SEC-CHK-001`–`003`) executed with zero unapproved `Critical` or `High` findings (`CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` accurately recorded).
3. **Automated Quality & Security Scans:** Passing `gitleaks`, `trivy` (SCA/IaC/containers), `semgrep`, tests, typecheck, and engineering toolchain (`knip`, `jscpd`, `madge`/cycle check).
4. **Two-Account Ownership & Isolation Proof:** Demonstrated negative test proving Account A cannot read, update, or delete Account B's records or AI memory (`SSC-SEC-004`).
5. **Privacy & Open-Source License Clearance (`CLO`):** Privacy notice, consent/deletion workflows, sub-processor disclosures, and verified OSS license compliance (`SSC-SEC-006`, `SSC-RES-002`).
6. **Exception & Risk Acceptance Approvals:** Any open Medium/Low exceptions or formal Human CEO risk acceptances documented and unexpired.
7. **Rollback & Recovery Readiness:** Tested rollback path and verified backup/restore capability (`SSC-SEC-009`).
8. **Human Live-Environment Checklist:** Completed human checks (`SSC-SEC-CHK-004`) confirming live secrets, 2FA, spending caps, DNS `SPF/DKIM/DMARC`, and public-repo hygiene.

### 1.2 Independent Release Veto Power
- **`CISO` Block:** Blocks release on any unresolved Critical/High vulnerability, leaked secret, broken AuthZ/`RLS`, or uncontained AI/sandbox gap.
- **`CLO` Block:** Blocks release on unresolved `AGPL`/`GPL`/license conflict, missing privacy/consent disclosures, or unreviewed statutory compliance risk.
- **`CQO` Block:** Blocks release on missing post-edit test/scan evidence, self-approved reviews, skipped/mocked checks masquerading as full passes, or unresolved hallucinations.
- **No Override by Delivery:** `CTO`, `COO`, `CMO`, `CPO`, and `AI CEO` cannot override any `CISO`, `CLO`, or `CQO` block. Only the **Human CEO** may approve documented formal risk acceptance where legally permissible.

### 1.3 Preview vs. Production Separation & Audit Artifact Security
- Passing checks in a preview/staging environment **never** proves production config, production secrets, CORS allowlists, OAuth redirects, or database `RLS` rules are valid on live. Every live config change must be verified directly against production targets without destructive testing.
- **Private Audit Protection:** Completed `AUDIT.md` files and detailed vulnerability reports contain exploitable weakness details—they must be `.gitignore`d, kept out of public frontend assets, excluded from public GitHub repos, and purged or archived privately once remediation is verified.

---

## 2. Final Release Verdict Categories

Every release review must output exactly one verdict (never claiming `"100% secure"`):
- **`APPROVED FOR RELEASE`** — All mandatory gates `PASS`; all conditional live human items verified; zero unapproved Critical/High risks.
- **`CONDITIONAL RELEASE (WITH HUMAN ACTION)`** — Code/staging gates `PASS`; specific live-environment human verification steps (`H1`–`H18`) required immediately prior to/at cutover.
- **`BLOCKED`** — One or more Critical/High findings, missing `AuthZ`/`RLS` proof, unresolved `CISO`/`CLO`/`CQO` hold, or failed tests.
