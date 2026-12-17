# Knowledge Record Template

**Document ID:** SSC-KNW-TPL-001  
**Version:** 1.0  
**Standard:** [KNOWLEDGE-OBJECT-SCHEMA.md](../KNOWLEDGE-OBJECT-SCHEMA.md) (`SSC-KNW-002`) · [KNOWLEDGE-LIFECYCLE.md](../KNOWLEDGE-LIFECYCLE.md) (`SSC-KNW-004`)  
**Privacy Rule:** *Never commit populated Layer 4 (`CONFIDENTIAL` / `RESTRICTED_PII`) client records or private security audits into public repositories.*

---

```yaml
knowledge_id: "<UUID>"
knowledge_code: "<SSC-...>"
knowledge_type: "<constitution|policy|standard|adr|research_audit|legal_instrument|project_artifact|cross_project_pattern>"
knowledge_layer: "<L1_company|L2_department|L4_project|L5_cross_project_pattern>"
department_id: "<global|dept-01..dept-18>"
tenant_id: null # Required UUID if L4_project; null otherwise
project_id: null # Required UUID if L4_project; null otherwise
owner_role: "<Executive or Dept Owner>"
author_id: "<Maker Employee ID>"
approver_id: "<Distinct Reviewer / Executive / Human CEO ID>"
source_trust_level: "<T1..T6>"
evidence_classification: "<CONFIRMED|SUSPECTED|CANNOT_VERIFY>"
confidentiality_classification: "<PUBLIC|INTERNAL|CONFIDENTIAL|RESTRICTED_PII>"
status: "<DRAFT|UNDER_REVIEW|APPROVED|ACTIVE>"
version: "1.0.0"
jurisdiction_scope: ["GLOBAL"]
technology_applicability: ["agnostic"]
effective_from_utc: "<ISO-8601>"
effective_until_utc: null
next_review_due_utc: "<ISO-8601>"
expiry_policy: "downgrade_to_cannot_verify"
access_control_ref: "<RLS policy ID>"
independent_verification_ref: "<VER-YYYY-NNN if CONFIRMED>"
```

## 1. Purpose & Scope
- `<State what this knowledge artifact governs, where it applies, and explicit non-goals.>`

## 2. Authoritative Content
- `<Structured, unambiguous technical/domain facts or rules. Separate Verified Facts from Assumptions/Recommendations.>`

## 3. Source & Citation Provenance
| Claim / Anchor | Source Reference (`URL` / `Repo SHA` / `Statute`) | Trust Tier (`T1`–`T6`) | Last Verified (`UTC`) | Evidence Class |
|---|---|---|---|---|
| `<Claim>` | `<Primary Source>` | `<T3>` | `<YYYY-MM-DD>` | `CONFIRMED` / `CANNOT_VERIFY` |

## 4. Promotion / Review Sign-Off (`L4 -> L5` or `L1`–`L3` Approval)
- **Peer Review (`Senior Reviewer`):** `<Reviewer ID / UTC>`
- **CISO Scrub (`Secrets/PII/Isolation` — Required for `L5`):** `<CISO ID / PASS>`
- **CLO License & NDA Clearance (`Required for L5 / Legal`):** `<CLO ID / PASS>`
- **CQO Independent Verification (`SSC-KNW-TPL-003`):** `<CQO ID / VER-...>`
- **Executive / Human CEO Approval (`Tier 2–4`):** `<Approver ID / UTC>`
