# SSCorps — Security Governance Standard

**Document ID:** SSC-SEC-001  
**Version:** 1.0  
**Scope:** All SSCorps divisions, internal platforms, client projects, AI employees, and third-party integrations.  
**Owners & Approval:** `CISO` (Primary Author/Authority) · `CLO` (Legal/Privacy Co-Owner) · `CQO` (Independent Verification) · `Human CEO` (Ultimate Risk Acceptance).  
**Related Policies:** [CONSTITUTION.md](../company/CONSTITUTION.md) (`SSC-GOV-001` §§5, 6, 15, 17), [AUTHORITY-MATRIX.md](../company/AUTHORITY-MATRIX.md) (`SSC-GOV-002`), [GOVERNANCE-POLICIES.md](../company/GOVERNANCE-POLICIES.md) (`SSC-GOV-003` Policies 1 & 2).  

---

## 1. Policy Requirements

### 1.1 Ownership & Accountability
- **`CISO`** owns enterprise cybersecurity strategy, threat-modeling standards, vulnerability severity definitions, security gates, and independent release clearance/veto.
- **`CTO`** and engineering teams own implementing secure architectures and remediating vulnerabilities—they never self-approve security clearance.
- **`CLO`** owns privacy law, regulatory obligations, contractual security terms, and open-source licensing risk.
- **`CQO`** independently verifies evidence completeness and blocks unverified or fabricated security claims.
- **`Human CEO / Authorized Admin`** retains ultimate accountability for production releases, financial security investments, and formal risk acceptance.

### 1.2 Independent Security Authority & Release Veto
- `CISO` reports directly to the `Human CEO` and operates independently of `CTO` and delivery timelines.
- Neither the `AI CEO`, `CTO`, `COO`, nor `CMO` may waive, downgrade, or bypass a `CISO`, `CLO`, or `CQO` hold.
- Any unresolved **Critical** or **High** finding, missing server-side `AuthZ`/`RLS` proof, or exposed secret automatically blocks release.

### 1.3 Maker–Reviewer–Independent-Verifier Separation
1. **Maker:** Implements code/infra/remediation in an isolated branch/sandbox.
2. **Senior Reviewer:** Checks code quality, maintainability, and requirement fit inside Engineering.
3. **Independent Verifier (`CISO` / `CQO`):** Uses a separate verification context to re-run checks, inspect diffs/logs, and verify claims (`CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY`).
4. **Silence Is Never Approval:** Missing sign-offs or timed-out checks default to `BLOCKED`.

### 1.4 Risk Acceptance, Exceptions & Escalation
- **Time-Bounded Security Exceptions (`EXC-*`):** No security control may be permanently waived informally. A [Security Exception](templates/SECURITY-EXCEPTION-TEMPLATE.md) (`SSC-SEC-TPL-005`) permits only temporary deferral of a **Medium or Low** (or non-blocking) control with documented compensating controls and an explicit expiration date (max `90` days, approved by `CISO` + `CLO` when legal/privacy scope applies; max `1` renewal before mandatory `Human CEO` escalation). A Security Exception **cannot** bypass an unresolved **High** or **Critical** release blocker.
- **Formal Risk Acceptance (`RA-*`):** Accepting residual **High** or **Critical** risk—or granting a time-bounded release deferral for a **High** or **Critical** finding (max `30` days; max `1` renewal)—requires a signed [Risk Acceptance](templates/RISK-ACCEPTANCE-TEMPLATE.md) (`SSC-SEC-TPL-004`) reviewed by `CISO` (+ `CLO` if privacy/regulatory impact exists) and explicitly approved in writing by the **Human CEO**.
- **Prohibited Exceptions:** SSCorps strictly prohibits waiving or accepting unrevoked committed secrets, missing server-side authentication on private endpoints, disabled database `RLS` exposing cross-tenant PII, or intentional security degradation to bypass errors. Disputes escalate `AI CEO -> CISO/CLO/CQO -> Human CEO`.

---

## 2. Implementation Guidance

### 2.1 Security Cadence Across Project Lifecycle
| Lifecycle Gate | Mandatory Security Activity | Responsible Role |
|---|---|---|
| **Project Kickoff / PRD** | Classify data sensitivity, target jurisdictions, and multi-tenancy model | `CPO` + `CDO` + `CLO` |
| **Architecture Design** | Complete initial Threat Model (`SSC-SEC-002`) before coding critical paths | `CTO` (Maker) -> `CISO` (Verify) |
| **Every Pull Request** | Automated `gitleaks`, `trivy`, `semgrep`, tests, and non-author review | Engineering + CI + `CISO` gates |
| **Pre-Release / Launch** | Full stack-aware audit checklist (`SSC-SEC-CHK-001..004`) + independent release review | `AppSec`/`AISec`/`InfraSec` -> `CISO`/`CQO` -> `Human CEO` |
| **Post-Launch Operations** | Quarterly re-audit, immediate re-audit after payment/auth/AI/integration changes | `CISO` + `COO` |

### 2.2 Public vs. Private Security Artifact Handling
- Reusable policies, generic checklists, and empty templates belong in `SSCorps/security/`.
- Project-specific `AUDIT.md` files, live vulnerability reports, secret-leak locations, and active risk registers belong exclusively in private storage or private client repositories—never committed to public `SSCorps`.

---

## 3. Evidence Requirements & Limitations

- **Evidence Standard:** Every audit, assessment, and exception relies exclusively on `CONFIRMED`, `SUSPECTED`, or `CANNOT_VERIFY` records tied to file/line paths, commands, and timestamps.
- **Limitations:** Governance rules ensure accountability and repeatability; actual protection depends on executing technical verification, runtime monitoring, and independent human penetration testing for high-impact systems.
