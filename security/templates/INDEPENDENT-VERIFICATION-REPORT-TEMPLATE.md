# Independent Verification Report Template

**Document ID:** SSC-SEC-TPL-008  
**Standard:** [SECURITY-GOVERNANCE-STANDARD.md](../SECURITY-GOVERNANCE-STANDARD.md) (`SSC-SEC-001` §1.3), [GOVERNANCE-POLICIES.md](../../company/GOVERNANCE-POLICIES.md) (`SSC-GOV-003` Policy 2)  

---

- **Verification ID:** `VER-<YYYY>-<NNN>`
- **Target Deliverable / Commit SHA:** `<name / branch / commit>`
- **Original Maker(s):** `<Engineer / Author IDs>`
- **Department Senior Reviewer:** `<Reviewer ID>`
- **Independent Verifier (`CQO` / `CISO`):** `<Separate agent/auditor ID — ZERO shared authorship>`
- **Verification Context:** `Fresh isolated verification run after final edit`

## 1. Maker–Reviewer–Verifier Independence Check
- Confirm Verifier != Maker (`CONFIRMED` / `FAIL`)
- Confirm Verifier != Senior Reviewer (`CONFIRMED` / `FAIL`)
- Confirm all cited test/scan commands ran **after** the last mutation (`CONFIRMED` / `FAIL`)

## 2. Claim-by-Claim Cross-Check Matrix

| Claim / Requirement | Maker Assertion | Re-Executed Command / Primary Source Checked | Verifier Classification | Discrepancy Notes |
|---|---|---|---|---|
| `<e.g., AuthZ on /api/projects>` | `<Maker claimed PASS>` | `<Inspected routes + ran cross-tenant test>` | `CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` | `<None or exact gap>` |

## 3. Unverified / Out-of-Scope Disclosures & Final Ruling
- **Items Marked `CANNOT_VERIFY`:** `<Explicitly list every live/untested item>`
- **Independent Verifier Verdict:** `VERIFIED_PASS` | `VERIFIED_WITH_OPEN_CONDITIONS` | `REJECTED_TO_MAKER`
- **Verifier Signature / UTC:** `<ID / timestamp>`
