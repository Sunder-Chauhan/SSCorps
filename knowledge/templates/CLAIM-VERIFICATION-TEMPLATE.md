# Atomic Claim-to-Evidence & Independent Verification Template

**Document ID:** SSC-KNW-TPL-003  
**Version:** 1.1  
**Status:** Draft Template *(Pending Independent Review & `M3` Approval)*  
**Standards:** [KNOWLEDGE-ARCHITECTURE.md](../../KNOWLEDGE-ARCHITECTURE.md) (`SSC-KNW-001` §13) · [SECURITY-GOVERNANCE-STANDARD.md](../../security/SECURITY-GOVERNANCE-STANDARD.md) (`SSC-SEC-001` §1.3) · [INDEPENDENT-VERIFICATION-REPORT-TEMPLATE.md](../../security/templates/INDEPENDENT-VERIFICATION-REPORT-TEMPLATE.md) (`SSC-SEC-TPL-008`)

---

- **Verification ID:** `VER-<YYYY>-<NNN>`
- **Target Deliverable / Knowledge ID / Commit:** `<ref>`
- **Maker ID:** `<Author ID>` · **Senior Reviewer ID:** `<Peer Reviewer ID>`
- **Independent Verifier ID (`CQO`/`CISO`/`CLO`):** `<Separate Agent/Human — verifier_id NOT IN {maker_id, senior_reviewer_id}>`
- **3-Way Separation Verified (`Verifier != Maker` AND `Verifier != Senior Reviewer`)?** `CONFIRMED` | `FAIL`
- **Raw-Deliverable Independent Claim Decomposition Performed?** `YES (Decomposed independently from raw artifact/sources, never Maker summary alone)` | `FAIL`
- **Isolated Verification Context Confirmed?** `YES (Clean context + raw primary inspection)` | `FAIL`
- **Verification Timestamp (UTC):** `<ISO-8601>`

## 1. Atomic Claim Decomposition & Primary-Evidence Matrix

| Claim ID | Atomic Claim Statement | Claim Type (`Observed Fact` / `Inference` / `Assumption`) | Primary Source (`knowledge_id`+`version` / `file:line` / URL / Post-Edit Cmd) | Verification Method (`1–10`) | Classification (`CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY`) | Discrepancy / Uncertainty Note |
|---|---|---|---|---|---|---|
| `CLM-01` | `<Single atomic assertion>` | `Observed Fact` | `<Verified ref>` | `<e.g., #5 Post-edit cmd>` | `CONFIRMED` | `<None>` |
| `CLM-02` | `<Live prod/legal claim>` | `Assumption` | `<Not executed / requires counsel>` | `<e.g., #7/#10>` | `CANNOT_VERIFY` | `<Abstention required>` |

## 2. Contradiction, Temporal Validity & Abstention Audit
- **Conflicting `ACTIVE` Knowledge Found?** `NONE` | `CONFLICT_HOLD (<IDs escalated>)`
- **Expired / Superseded Citations Detected?** `NONE` | `LISTED`
- **Explicit Abstentions Applied Where Evidence Lacked?** `YES` | `NO (REJECTED)`

## 3. Verification Verdict & Escalation
- **Verifier Verdict:** `APPROVED_VERIFIED` | `APPROVED_WITH_CANNOT_VERIFY_DISCLOSURES` *(Strictly prohibited if any Critical/High claim, security/RLS check, or mandatory gate is `CANNOT_VERIFY`)* | `CONFLICT_HOLD` | `BLOCKED` | `REJECTED_TO_MAKER`
- **Assurance / Human Escalation Required?** `<None / CISO / CLO / Human CEO>`
- **Verifier Signature / UTC:** `<ID / ISO-8601>` *(Never claim `"0% hallucination"` or `"100% accuracy"`)*
