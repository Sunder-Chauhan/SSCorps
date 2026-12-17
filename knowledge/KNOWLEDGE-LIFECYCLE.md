# SSCorps — Knowledge Lifecycle, Promotion & Versioning Standard

**Document ID:** SSC-KNW-004  
**Version:** 1.0  
**Status:** Draft Standard *(Pending Independent Review & `M3` Approval)*  
**Owners:** `CDO` (Lifecycle & Index Sync) · `CQO` (Verification Gate) · `CISO` (Sanitization) · `CLO` (IP/Compliance)  
**Parent Spec:** [KNOWLEDGE-ARCHITECTURE.md](../KNOWLEDGE-ARCHITECTURE.md) (`SSC-KNW-001` §§5, 6, 16)  
**Related Policies:** [BACKUP-AND-DISASTER-RECOVERY.md](../security/BACKUP-AND-DISASTER-RECOVERY.md) (`SSC-SEC-009`), [DATA-PRIVACY-AND-PROTECTION.md](../security/DATA-PRIVACY-AND-PROTECTION.md) (`SSC-SEC-006`)  

---

## 1. Authorized Lifecycle Transitions

| From State | Allowed Next States | Required Approvers / Triggers | Index & Retrieval Visibility Effect |
|---|---|---|---|
| *(New)* -> `DRAFT` | `UNDER_REVIEW`, `REJECTED` | `Maker` (Dept/Project role) | Visible to authoring project/dept reviewers only with explicit `[DRAFT]` banner; excluded from default authoritative retrieval. |
| `UNDER_REVIEW` | `APPROVED`, `DRAFT`, `REJECTED` | Peer Senior Reviewer (`Tier 1–2`) + `CISO`/`CLO`/`CQO` (`Tier 3` where applicable) | Read-only during active audit to preserve diff integrity (`SSC-SEC-001` §1.3). |
| `APPROVED` | `ACTIVE`, `DRAFT`, `REJECTED` | Owning Executive / `Human CEO` (`Tier 4` for `L1` / High-Risk `L2`–`L4`) | Staged pending `effective_from_utc`; switches to `ACTIVE` upon publish. |
| `ACTIVE` | `SUPERSEDED`, `DEPRECATED`, `WITHDRAWN`, `ARCHIVED` | Change approval for new version (`SUPERSEDED`/`DEPRECATED`); emergency hold (`CISO`/`CLO`/`CQO`/`CEO` -> `WITHDRAWN`) | Indexed & eligible for default retrieval within authorized ACL/`RLS` scope. |
| `DEPRECATED` | `SUPERSEDED`, `WITHDRAWN`, `ARCHIVED` | Replacement active or scheduled sunset | Retrieved with mandatory deprecation notice & replacement link. |
| `SUPERSEDED` | `WITHDRAWN`, `ARCHIVED` | Automatic `ARCHIVED` upon newer SemVer `ACTIVE`; `WITHDRAWN` if security/legal defect affects historical version | Excluded from default active search; queryable only via `VersionResolutionPort` historical audit (`as_of_utc`). |
| `WITHDRAWN` | `ARCHIVED` *(post-purge metadata only)* | Urgent factual/security/legal invalidation (`CISO`/`CLO`/`CQO`) | **Immediately purged** from live `pgvector` embeddings & retrieval caches; active tasks referencing it alert callers. |
| `REJECTED` | *(Terminal / Scrubbed)* | Failed verification, secret/PII leak, or license block | Never indexed; scrubbed if security/PII defect. |
| `ARCHIVED` | *(Terminal; historical audit only)* | Retention expiry (`RET-*`) triggers final tombstone sweep | Read-only cold audit metadata; excluded from operational semantic/hybrid retrieval. |

> **Three-Way Separation & Bounce-Back Invalidation:** Any `UNDER_REVIEW` -> `APPROVED` transition covering `L1`/`L3`/`L5`, security, privacy, legal, finance, `Tier 2–4`, or `CONFIRMED` scope requires `independent_verifier_id NOT IN {author_id, senior_reviewer_id}` and Assurance-on-Assurance cross-checks (`CISO <-> CQO`, `CLO -> CISO + CQO`, or `Human CEO`). Transitioning `APPROVED -> DRAFT` clears prior `approver_id`, `independent_verifier_id`, and `VER-*` references so stale approvals cannot survive rework.

---

## 2. Semantic Versioning & Downstream Propagation Rules

SSCorps applies immutable semantic versioning (`MAJOR.MINOR.PATCH`) to every governed Knowledge Object:
- **`PATCH` (`x.y.Z`):** Typo fixes, clarified cross-links, metadata formatting updates with **zero normative meaning change**. Automatically propagates index refresh once approved.
- **`MINOR` (`x.Y.0`):** Additive playbooks, non-breaking clarifications, new jurisdiction entries. Emits digest notification to subscribed departments.
- **`MAJOR` (`X.0.0`):** Binding security, legal, licensing, authority, or architectural contract changes.

### Strict No-Silent-Project-Mutation Rule
When an authoritative **Layer 1 (`Company`)**, **Layer 2 (`Dept`)**, or **Layer 3 (`Playbook`)** artifact updates (`MINOR` or `MAJOR`):
1. Downstream **Department SOPs**, **AI Employee `knowledge_dependencies`** (`SSC-HR-001`), **active Layer 4 Project ADRs**, and **cached summaries** automatically receive `revalidation_status: REQUIRED` (`CDO` tracker).
2. Active projects **never silently mutate mid-sprint** without explicit acknowledgment from Project Lead (`CTO`/`CPO`) + relevant Assurance Owner (`CISO`/`CLO` for security/legal mandates). Unreviewed cached summaries are invalidated rather than served stale.

---

## 3. Layer 4 -> Layer 5 Cross-Project Pattern Promotion, Rejection & Withdrawal

1. **Extraction (`Candidate Pattern`):** Project contributor extracts generalized architecture, performance fix, UI/UX principle, support pattern, or failure lesson using `SSC-KNW-TPL-001`, recording `private_source_project_ref` strictly inside a **non-exportable `CDO`/`CISO`-restricted provenance audit sub-table** (excluded from `CitationProvenancePort` and invisible to all non-`CDO`/`CISO` principals).
2. **Confidentiality & Secret Scrub (`CISO` + `CDO`):** Verify zero client names, credentials, API keys, endpoints, proprietary formulas, business terms, or PII remain; automated regex/NER DLP + manual inspection pass required.
3. **IP & License Clearance (`CLO`):** Confirm client contract/NDA permits generalized non-confidential pattern reuse AND no `AGPL`/`GPL`/commercial snippet taint enters Layer 5 (`SSC-RES-002`).
4. **Independent Verification (`CQO`):** Verify the pattern actually solved a real problem with reproducible post-edit evidence (`CONFIRMED`), not unverified speculation.
5. **Approval & Publication (`CDO`):** Publish as `ACTIVE` (`v1.0.0`) inside `L5_cross_project_pattern` (`tenant_id: null`).
6. **Rejection, Correction & Withdrawal:**
   - Failed checks move immediately to `REJECTED` (preserving audit reason privately while purging candidate text).
   - Post-publication flaws or discovered NDA/license breaches trigger immediate **`WITHDRAWN`** transition (`purge pgvector & caches` within SLA) + downstream project alerts, followed by either corrected `v2.0.0` publication or permanent retirement.

---

## 4. Nine-Stage Controlled Learning Loop (vs. Autonomous Self-Modification)

`Observe -> Capture (Candidate) -> Verify (Primary Evidence) -> Sanitize (Zero PII/Secrets) -> Review (Non-Author Peer) -> Approve (CDO/CLO/CISO/CQO) -> Publish (Versioned ACTIVE) -> Measure (Telemetry) -> Revalidate (Scheduled Audit)`

- **Anti-Drift Boundary:** Operational incidents, post-mortems, and `Mem0` runtime observations feed stage 1 (`Observe`) only. **No AI agent may self-rewrite policies, KPIs, prompts, or playbooks directly from runtime interactions without passing stages 3–7.**

---

## 5. Archival, Deletion & Index/Backup Reconciliation

1. **Project Closure (`L4`):** Transitions project workspace to `ARCHIVED` (read-only encrypted cold storage) or initiates client-contractual deletion upon expiry.
2. **End-to-End Deletion Execution (`DeletionRevocationPort`):** User/client erasure deletes relational rows, `pgvector` embeddings, semantic `Mem0` entries, object-storage uploads, and retrieval caches transactionally, recording completion SLAs (`SSC-SEC-006` §1.3 target `<= 30` days).
3. **Deletion Tombstone Log (`PITR` Integrity):** Records an irreversible salted/one-way cryptographic hash of erased identifiers across the backup retention window so restoring an older database snapshot (`SSC-SEC-009` §1.4) automatically replays erasures across tables and vector indexes before reopening traffic.
