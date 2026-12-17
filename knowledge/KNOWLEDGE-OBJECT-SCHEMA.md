# SSCorps — Canonical Knowledge Object Schema

**Document ID:** SSC-KNW-002  
**Version:** 1.0  
**Status:** Draft Specification *(Pending Independent Review & `M3` Approval)*  
**Owner:** `CDO` (Schema Governance) · `CISO` (Access/RLS Alignment) · `CQO` (Evidence Taxonomy)  
**Parent Spec:** [KNOWLEDGE-ARCHITECTURE.md](../KNOWLEDGE-ARCHITECTURE.md) (`SSC-KNW-001` §6)  
**Related Policies:** [DATA-PRIVACY-AND-PROTECTION.md](../security/DATA-PRIVACY-AND-PROTECTION.md) (`SSC-SEC-006`), [RISK-REGISTER-SCHEMA.md](../security/risk-register/RISK-REGISTER-SCHEMA.md) (`SSC-SEC-RISK-002`)  

---

## 1. Canonical Knowledge Object Schema (`Logical YAML/JSON Contract`)

Every governed knowledge record across Layers 1–5 conforms to these 26 required attributes *(Phase 3 maps these attributes into PostgreSQL relational tables, `RLS` predicates, and `pgvector` chunk foreign keys without collapsing their fields)*:

```yaml
knowledge_id: "550e8400-e29b-41d4-a716-446655440000" # Immutable UUID + optional human code (e.g., SSC-KNW-...)
knowledge_code: "SSC-SOP-ENG-001" # Standardized human code (playbooks: SSC-SOP-<DEPT>-<NNN>; ADRs: ADR-<NNN>)
knowledge_type: "sop_playbook" # constitution | policy | standard | sop_playbook | adr | architecture_spec | prd | research_audit | threat_model_ref | legal_instrument | seo_geo_playbook | project_artifact | cross_project_pattern | claim_verification
knowledge_layer: "L3_playbook" # L1_company | L2_department | L3_playbook | L4_project | L5_cross_project_pattern

parent_id: null # UUID of owning hub / parent document if nested
relationship_links:
  - type: "implements" # supersedes | superseded_by | derived_from | implements | contradicts | scoped_to
    target_knowledge_id: "SSC-GOV-003"
    note: "Implements Engineering Code Quality Policy 6"

department_id: "dept-04-software-engineering" # global | dept-01..dept-18 per SSC-ORG-003
tenant_id: null # Mandatory UUID for L4_project; null for shared L1/L2/L3/L5
project_id: null # Mandatory UUID for L4_project; null for L1/L2/L3/L5

owner_role: "CTO" # Executive or Dept Head accountable
author_id: "eng-architect-01" # Maker human or AI employee_id
senior_reviewer_id: "eng-lead-01" # Distinct domain/peer reviewer; required for Tier 2-4 / critical transitions
independent_verifier_id: "cqo-verifier-02" # Mandatory Assurance verifier NOT IN {author_id, senior_reviewer_id}; null only on non-critical drafts
approver_id: "cto-01" # Distinct Executive / Assurance Owner / Human CEO per AUTHORITY-MATRIX.md

source_references:
  - source_id: "SRC-2026-0042"
    title: "SSCorps Governance Policies"
    uri: "company/GOVERNANCE-POLICIES.md"
    version_or_sha: "929ea59"
    checked_utc: "2026-12-17T16:00:00Z"

# Five Distinct Evaluative & Governance Axes (Never collapse into one number)
source_trust_level: "T2_INTERNAL_NORMATIVE" # T1_CONSTITUTIONAL | T2_INTERNAL_NORMATIVE | T3_OFFICIAL_PRIMARY_EXTERNAL | T4_APPROVED_OPERATIONAL | T5_SECONDARY_LITERATURE | T6_UNTRUSTED_EXTERNAL
evidence_classification: "CONFIRMED" # CONFIRMED | SUSPECTED | CANNOT_VERIFY
confidentiality_classification: "INTERNAL" # PUBLIC | INTERNAL | CONFIDENTIAL | RESTRICTED_PII
status: "ACTIVE" # DRAFT | UNDER_REVIEW | APPROVED | ACTIVE | SUPERSEDED | DEPRECATED | REJECTED | WITHDRAWN | ARCHIVED
current_validity:
  effective_from_utc: "2026-12-17T00:00:00Z"
  effective_until_utc: null # Mandatory ISO-8601 timestamp for time-bound policies/exceptions
  last_reviewed_utc: "2026-12-17T16:00:00Z"
  next_review_due_utc: "2027-03-17T00:00:00Z"
  expiry_policy: "downgrade_to_cannot_verify" # hard_stop_block | downgrade_to_cannot_verify | review_alert_only

applicable_roles: ["cto", "eng-architect", "eng-developer", "cqo-verifier"] # Explicit role IDs or ABAC group tokens only; glob/wildcard syntax forbidden
jurisdiction_scope: ["GLOBAL"] # ISO-3166 country/region codes e.g. ["IN"], ["EU", "UK"], ["US-CA"], or ["GLOBAL"]
locale: "en-US"
technology_applicability: ["typescript", "react", "nodejs"] # ["agnostic"] or exact stack markers
tags: ["code-quality", "ci-gate", "knip"]

version: "1.0.0" # Immutable SemVer snapshot
revalidation_status: "CURRENT" # CURRENT | REQUIRED | EXPIRED (set to REQUIRED automatically when parent L1/L2/L3 updates MINOR/MAJOR)
created_at_utc: "2026-12-17T15:30:00Z"
updated_at_utc: "2026-12-17T16:00:00Z"

retention_policy: "RET-GOV-PERMANENT" # Mapped to SSC-SEC-006 §1.3 schedules
deletion_status: "active" # active | pending_erasure | tombstoned_deleted
access_control_ref: "RLS_L3_DEPT_SCOPED" # Explicit RLS / ABAC policy binding (no wildcards/globs)
provenance_audit_trail:
  content_sha256: "<hex-digest>"
  approval_event_id: "EVT-2026-0912"
  independent_verification_ref: "VER-2026-014"
private_source_project_ref: null # Restricted L4->L5 provenance UUID stored ONLY in non-exportable CDO/CISO audit table; never exposed via retrieval/export
domain_metadata:
  # Subtype-specific validated fields (shown for sop_playbook; legal_instrument uses §3.2 fields)
  playbook_id: "SSC-SOP-ENG-001"
  preconditions: ["Repository cloned", "TypeScript compiler available"]
  required_inputs: ["Changed file diff", "knip.json"]
  required_authority_tier: "Tier 1"
```

---

## 2. Field Validation Invariants (Enforced Pre-Publication)

1. **Tenant Isolation & PII Partitioning (`L1`–`L5`):**
   - If `knowledge_layer == "L4_project"`, BOTH `tenant_id` and `project_id` MUST be non-null verified UUIDs, and `confidentiality_classification` defaults to `CONFIDENTIAL` or `RESTRICTED_PII`. Downgrading any `L4_project` artifact below `CONFIDENTIAL` requires joint `CISO` + `CLO` + Client/`Human CEO` explicit approval.
   - Conversely, `L1_company`, `L2_department`, `L3_playbook`, and `L5_cross_project_pattern` MUST keep BOTH `tenant_id: null` and `project_id: null`, and strictly forbid `RESTRICTED_PII`. Non-project corporate personal data (HR personnel files, finance/vendor tax & banking data, customer support requestors) MUST reside in access-controlled operational/HR/CRM tables outside readable `L2_department` knowledge documents; `L1_company`, `L3_playbook`, and `L5_cross_project_pattern` cap at `INTERNAL` (or `PUBLIC` only after publication clearance).
   - For `L5_cross_project_pattern`, `private_source_project_ref` MUST reside strictly in a non-exportable `CDO`/`CISO`-restricted provenance sub-table and NEVER appear in retrieval results or `CitationProvenancePort` outputs.
2. **Three-Way Separation & Assurance Independence:**
   - If `status` transitions to `APPROVED` or `ACTIVE`, `approver_id` MUST NOT equal `author_id`. Whenever Assurance Review is required (`L1_company`, `L3_playbook`, `L5_cross_project_pattern`, security/privacy/legal/financial knowledge, `Tier 2–4` operational scope, or any artifact asserting `evidence_classification == "CONFIRMED"`), the system MUST enforce 3-way separation: `independent_verifier_id NOT IN {author_id, senior_reviewer_id}` with a non-null `independent_verification_ref` (`VER-*` per `SSC-KNW-TPL-003`).
   - Assurance-on-Assurance Rule: When `author_id` belongs to an Assurance office (`CISO`, `CLO`, or `CQO`), `independent_verifier_id` MUST belong to a different Assurance office (`CISO <-> CQO`, `CLO -> CISO + CQO`) or the `Human CEO`.
   - Bounce-Back Invalidation: Transitioning `APPROVED -> DRAFT` clears prior `approver_id`, `independent_verifier_id`, and `independent_verification_ref` so stale approvals cannot survive post-review edits.
3. **Never Override With Recency:** When multiple records share a `knowledge_code` or overlapping topic, retrieval orders strictly by `status == ACTIVE` -> `source_trust_level` (`T1` -> `T6`) -> `evidence_classification` -> `effective_from_utc`, surfacing ties as `CONFLICT_HOLD`.
4. **No Untrusted Promotion:** Records sourced from `Mem0` (`Mem0 semantic runtime`) carry `source_trust_level: T6_UNTRUSTED_EXTERNAL` (or runtime unverified tag) and fail schema validation if submitted directly into `L1`, `L2`, `L3`, or `L5` without passing `SSC-KNW-004` promotion gates.
5. **Explicit Role & ACL Identifiers (Zero Wildcards):** `applicable_roles` and `access_control_ref` MUST list exact normalized role identifiers or governed ABAC group keys only; glob/wildcard syntax (`*`, `?`) fails pre-publication schema validation.

---

## 3. Source Registry & Indexed Legal Entry Extensions

### 3.1 Source Registry Sub-Record
```yaml
source_id: "SRC-2026-0088"
title: "Digital Personal Data Protection Rules, 2025 (G.S.R. 846(E))"
organization: "Ministry of Electronics and Information Technology (MeitY), India"
canonical_url: "https://www.meity.gov.in" # Example publisher root; indexed legal_instrument objects MUST pin the exact verified statutory/gazette deep permalink in domain_metadata.official_primary_source_url
source_format: "official_gazette_notification"
license_status: "public_statutory_instrument"
trust_tier: "T3_OFFICIAL_PRIMARY_EXTERNAL"
published_date: "2025-11-13"
last_checked_utc: "2026-12-17T10:15:00Z"
content_sha256: "<hex-digest>"
recheck_interval_days: 30 # Automated HTTP/hash drift poll interval only (distinct from 90d legal/security & 180d SOP formal next_review_due_utc cadence)
```

> **Dual Cadence Rule:** `recheck_interval_days: 30` governs automated external URL/SHA-256 change detection (immediately setting `revalidation_status: REQUIRED` upon source drift); formal human executive/counsel review cadence remains governed by `current_validity.next_review_due_utc` (`90` days for legal/security/privacy, `180` days for SOPs).

### 3.2 Jurisdiction-Indexed Legal Extension Fields (Required when `knowledge_type == "legal_instrument"`)
Additional mandatory attributes stored under `domain_metadata` and linked directly from [LEGAL-KNOWLEDGE-GOVERNANCE.md](LEGAL-KNOWLEDGE-GOVERNANCE.md) (`SSC-KNW-006`):
- `jurisdiction`: Primary legal territory (`IN`, `EU`, `UK`, `US-FED`, `US-CA`, etc.)
- `legal_instrument`: Statute, regulation, or binding directive name + number
- `official_primary_source_url`: Exact official statutory/gazette deep permalink (`URI`)
- `relevant_provision`: Exact section, rule, or article citations
- `publication_effective_dates`: Enactment date + staggered rule commencement schedule
- `applicability_conditions`: Thresholds (e.g., digital personal data in India, UK controller PECR scope, `<13` COPPA, `<18` DPDP)
- `obligations_summary`: Engineering, notice, consent, security, DSAR, breach-SLA actions
- `responsible_department`: Lead engineering/ops/privacy owner
- `required_counsel_gate`: Mandatory qualified human legal counsel sign-off checkpoint (`CLO` + External Counsel)
- `limitations`: Explicit statement of non-verified sub-rules or jurisdictional edge boundaries (`CANNOT_VERIFY` where rules/interpretations are evolving)
- `last_verified_utc`: `ISO-8601` UTC timestamp of last verified primary-source check
