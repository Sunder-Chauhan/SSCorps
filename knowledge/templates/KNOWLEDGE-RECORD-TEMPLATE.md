# Knowledge Record Template

**Document ID:** SSC-KNW-TPL-001  
**Version:** 1.0  
**Status:** Draft Template  
**Standard:** [KNOWLEDGE-OBJECT-SCHEMA.md](../KNOWLEDGE-OBJECT-SCHEMA.md) (`SSC-KNW-002`) · [KNOWLEDGE-LIFECYCLE.md](../KNOWLEDGE-LIFECYCLE.md) (`SSC-KNW-004`)  
**Privacy Rule:** *Never commit populated Layer 4 (`CONFIDENTIAL` / `RESTRICTED_PII`) client records or private security audits into public repositories.*

---

```yaml
knowledge_id: "<UUID>"
knowledge_code: "<SSC-...>"
knowledge_type: "<constitution|policy|standard|sop_playbook|adr|architecture_spec|prd|research_audit|threat_model_ref|legal_instrument|seo_geo_playbook|project_artifact|cross_project_pattern|claim_verification>"
knowledge_layer: "<L1_company|L2_department|L3_playbook|L4_project|L5_cross_project_pattern>"
parent_id: null # UUID of parent document if nested
relationship_links: [] # [{type, target_knowledge_id, note}]
department_id: "<global|dept-01..dept-18>"
tenant_id: null # Mandatory UUID if L4_project; null otherwise
project_id: null # Mandatory UUID if L4_project; null otherwise
owner_role: "<Executive or Dept Owner>"
author_id: "<Maker Employee ID>"
senior_reviewer_id: "<Distinct Domain/Peer Reviewer ID>"
independent_verifier_id: "<Distinct Assurance Verifier ID NOT IN {author_id, senior_reviewer_id}>"
approver_id: "<Distinct Executive / Assurance Owner / Human CEO ID>"
source_references:
  - source_id: "<SRC-YYYY-NNNN>"
    title: "<Primary Source Title>"
    uri: "<Canonical URL or Repo Path>"
    version_or_sha: "<SHA or Version>"
    checked_utc: "<ISO-8601>"
source_trust_level: "<T1_CONSTITUTIONAL|T2_INTERNAL_NORMATIVE|T3_OFFICIAL_PRIMARY_EXTERNAL|T4_APPROVED_OPERATIONAL|T5_SECONDARY_LITERATURE|T6_UNTRUSTED_EXTERNAL>"
evidence_classification: "<CONFIRMED|SUSPECTED|CANNOT_VERIFY>"
confidentiality_classification: "<PUBLIC|INTERNAL|CONFIDENTIAL|RESTRICTED_PII>"
status: "<DRAFT|UNDER_REVIEW|APPROVED|ACTIVE|SUPERSEDED|DEPRECATED|REJECTED|WITHDRAWN|ARCHIVED>"
applicable_roles: ["<explicit-role-id-no-wildcards>"]
version: "1.0.0"
revalidation_status: "CURRENT" # CURRENT | REQUIRED | EXPIRED
jurisdiction_scope: ["GLOBAL"]
locale: "en-US"
technology_applicability: ["agnostic"]
tags: ["<tag>"]
created_at_utc: "<ISO-8601>"
updated_at_utc: "<ISO-8601>"
effective_from_utc: "<ISO-8601>"
effective_until_utc: null
last_reviewed_utc: "<ISO-8601>"
next_review_due_utc: "<ISO-8601>"
expiry_policy: "downgrade_to_cannot_verify"
retention_policy: "<RET-...>"
deletion_status: "active" # active | pending_erasure | tombstoned_deleted
access_control_ref: "<Exact RLS / ABAC policy ID (no wildcards)>"
provenance_audit_trail:
  content_sha256: "<hex-digest>"
  approval_event_id: "<EVT-YYYY-NNNN>"
  independent_verification_ref: "<VER-YYYY-NNN if CONFIRMED/critical>"
private_source_project_ref: null # L4->L5 provenance UUID kept strictly in CDO/CISO restricted sub-table (null in public/exportable artifacts)
domain_metadata: {} # Subtype attributes (e.g., SSC-KNW-002 §3.2 legal fields or SOP preconditions/inputs)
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
