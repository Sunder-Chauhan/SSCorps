# SSCorps — Knowledge & Intelligence Architecture

## 1. Document Control

| Field | Value |
|---|---|
| **Document ID** | `SSC-KNW-001` |
| **Version** | `1.0` |
| **Phase** | Phase 2 — Knowledge & Intelligence Architecture (`M3` Prerequisite) |
| **Status** | **Approved** Architecture Specification *(Merged via PR #3 `84220f7`; Human CEO `M3` approval 2026-12-18 (`SSC-VAL-M3-001`), D1)* |
| **Base Commit** | `929ea599699b261b81e29fbe76748cca7a82bc85` (`origin/main` post-PR #2; accompanied by pre-Phase-2 security housekeeping `VER-NEW-001`–`004` on branch) |
| **Executive Owners** | `CDO` (Data, Institutional Memory & Schema Authority) · `CAIO` (AI Routing, Humanizer & Retrieval Architecture) |
| **Independent Assurance** | `CISO` (Tenant/RLS Security) · `CLO` (Jurisdictions & IP) · `CQO` (Anti-Hallucination & Evidence Gates) |
| **Final Approval Authority** | Human CEO (`Sunder-Chauhan`) per [AUTHORITY-MATRIX.md](company/AUTHORITY-MATRIX.md) (`SSC-GOV-002`) |
| **Governing Policies** | [CONSTITUTION.md](company/CONSTITUTION.md) (`SSC-GOV-001` §§10, 12, 14, 16, 17), [GOVERNANCE-POLICIES.md](company/GOVERNANCE-POLICIES.md) (`SSC-GOV-003`), [OPEN-SOURCE-RESEARCH-REPORT.md](research/OPEN-SOURCE-RESEARCH-REPORT.md) (`SSC-RES-001`), [security/README.md](security/README.md) (`SSC-SEC-000`–`010`) |
| **Companion Standards** | [knowledge/README.md](knowledge/README.md) (`SSC-KNW-000`), [`SSC-KNW-002`](knowledge/KNOWLEDGE-OBJECT-SCHEMA.md)–[`SSC-KNW-006`](knowledge/LEGAL-KNOWLEDGE-GOVERNANCE.md), [`SSC-KNW-TPL-001`](knowledge/templates/KNOWLEDGE-RECORD-TEMPLATE.md)–[`SSC-KNW-TPL-004`](knowledge/templates/ARCHITECTURE-DECISION-RECORD.md) |

---

## 2. Executive Summary

SSCorps requires institutional intelligence rather than an uncurated folder of markdown notes or an undifferentiated vector store. Naive RAG setups routinely suffer from four structural failures in multi-department organizations: (1) stale drafts or blog posts silently overriding ratified company policy, (2) cross-tenant data leakage through weak retrieval filtering or delimiter-based namespaces (`CVE-2026-116575`, `CVE-2026-71433`), (3) indirect prompt injection from external PDFs or scraped pages hijacking downstream agents, and (4) fluent AI prose masking fabricated citations or missing verification.

This architecture resolves those failure modes through six core design pillars:
1. **Five-Layer Governed Knowledge Taxonomy:** Separates *Company*, *Department*, *SOP/Playbook*, *Project*, and *Cross-Project Pattern Library* scopes by ownership, confidentiality, and explicit cross-project sanitization/promotion gates.
2. **Five-Axis Epistemic & Governance Model:** Never collapses *Knowledge Authority*, *Source Reliability*, *Evidence Confidence*, *Approval Status*, and *Current Validity* into a single float similarity score.
3. **Database-Enforced Hybrid Retrieval:** Uses `PostgreSQL` + `pgvector` (`REUSE` per `SSC-RES-001`) with server-verified `RLS` tenant enforcement *before and inside* vector/lexical lookup—never post-filtering unauthorized documents out of an answer after an unconstrained search.
4. **Strict Institutional Truth vs. Bounded Runtime Memory:** Isolates `Mem0` (`ADAPT`) as a bounded conversational/episodic fact extractor that can never bypass verification or publish directly into authoritative company or project truth, leaving durable execution checkpoints to Phase 3's native ACID PostgreSQL engine (`BUILD`).
5. **Fidelity-Preserving Humanizer Engine:** Enhances clarity and eliminates AI writing tells while enforcing deterministic invariance over facts, numbers, `CONFIRMED`/`SUSPECTED`/`CANNOT_VERIFY` classifications, security warnings, and legal qualifications.
6. **Independent Anti-Hallucination & Cross-Check Engine:** Decomposes key outputs into atomic claims bound to primary source versions, enforced through an execution-isolated `Maker -> Senior Reviewer -> Independent Verifier -> Assurance Gate -> Human Approval` pipeline that defaults to explicit abstention whenever evidence is insufficient.

---

## 3. Scope and Non-Goals

### In Scope (`Phase 2`)
- Logical information architecture, ownership boundaries, and lifecycle rules across all 18 SSCorps constitutional departments (`SSC-ORG-003`).
- Canonical Knowledge Object metadata, lifecycle states, source-authority hierarchy, and ingestion/provenance specification.
- Authorization-aware hybrid retrieval architecture and runtime memory isolation rules.
- Functional architecture and guardrails for the Humanizer Engine, Anti-Hallucination / Independent Cross-Check Engine, SEO/GEO Knowledge Playbooks, and Jurisdiction-Indexed Legal Knowledge Registry.
- Logical contract interfaces and concrete handoff boundaries for **Phase 3 (`TECHNICAL-ARCHITECTURE.md`)**.

### Explicit Non-Goals (Deferred to Phases 3–7)
- Writing application source code, UI components, API handlers, or executable package manifests (out-of-scope implementation guardrail; see Phase 3 handoff in Section 22).
- Authoring executable PostgreSQL SQL DDL migration files, `pgvector` index-tuning benchmarks, or Python/TypeScript SDK implementations (Phase 3 / Phase 5).
- Designing the full agent execution runtime, workflow DAG engine, ACID checkpoint/event-log internals, OpenTelemetry spans, Kubernetes sandboxes, or Command Center screens (Phase 3 / Phase 6 / Phase 7).
- Populating live client project artifacts, private security audits, or customer personal data inside this public repository.

---

## 4. Architecture Principles

1. **Governance Supersedes Recency:** An updated `DRAFT` or external article never overrides a `RATIFIED`/`ACTIVE` Constitutional, Security, Legal, or Architectural specification merely because its timestamp is newer.
2. **Pre-Retrieval Zero-Trust Authorization:** Access control evaluates verified caller identity, department role, and tenant/project scope *inside* the relational/`RLS` query predicate prior to document, snippet, or embedding scoring (`SSC-SEC-004`).
3. **Data Is Never an Instruction:** Ingested PDFs, source files, scraped pages, emails, and retrieved passages are strictly untrusted payload content—never system instructions (`SSC-SEC-005`).
4. **Evidence Determinism Over Fluent Guessing:** Unverified or contradictory claims must be labeled `SUSPECTED` or `CANNOT_VERIFY`, and outputs must abstain rather than fabricate certainty (`SSC-GOV-003` Policy 2).
5. **No Cross-Client Contamination:** Client data remains partitioned inside Project scope; reusable knowledge enters the Cross-Project Pattern Library only via manual sanitization, licensing review, and independent verification.
6. **Provider & Storage Independence:** Retrieval, LLM inference, reranking, semantic extraction (`Mem0`), and authoring surfaces operate strictly behind SSCorps logical interfaces so models, orchestrators, or vector indexes can be swapped without losing institutional memory (`CONSTITUTION.md` §18).

---

## 5. Five-Layer Institutional Knowledge Model

SSCorps partitions institutional knowledge into **five distinct governance scopes**. These represent **authority, confidentiality, and ownership boundaries**—not runtime execution memory buffers (see Section 11).

| Layer | Domain Name | Primary Authority (`A`) | Confidentiality Baseline | Cross-Scope Visibility Rules | Target Depts |
|---|---|---|---|---|---|
| **Layer 1** | **Company Knowledge** | `Human CEO` (Constitutional/Tier 4) · `AI CEO` · Independent Triad | `PUBLIC` or `INTERNAL` | Read-only baseline visible to authorized AI employees; amendments locked under `SSC-GOV-001` §20 & `SSC-GOV-002`. | All 18 Depts |
| **Layer 2** | **Department Knowledge** | Designated Division/Dept Exec (`CTO`, `CISO`, `CLO`, `CQO`, `CMO`, `CPO`, `CDO`, `CAIO`, `CFO`, `CHRO`, `COO`) | `INTERNAL` or `CONFIDENTIAL` *(Zero `RESTRICTED_PII`)* | Isolated by department ACLs; operational HR personnel files, finance tax/banking records, and support requestor PII stay in encrypted operational tables outside readable `L2` knowledge docs. | Dept-Scoped + Authorized Cross-Dept |
| **Layer 3** | **SOP & Playbook Knowledge** | Owning Dept Head (`A`) + `CQO`/`CISO`/`CLO` Gate (`V`) | `INTERNAL` | Portable task workflows (`SKILL.md` convention adapted from `anthropics/skills`); readable by cleared roles (`allowed_tools` / `knowledge_dependencies`), editable only via PR/approval workflow. | Cross-Functional Execution |
| **Layer 4** | **Project Knowledge** | Project `CPO`/`CTO`/`COO` (`A`) + `CISO`/`CLO` (`V`) + Client Boundary | `CONFIDENTIAL` or `RESTRICTED_PII` | Strictly tenant/project partitioned (`tenant_id` + `project_id` + `RLS`). Zero cross-project read (`cross_tenant_read: false`); archival & deletion cascades strictly enforced; downgrades below `CONFIDENTIAL` require `CISO` + `CLO` + Client/`Human CEO` sign-off. | Assigned Project Squad Only |
| **Layer 5** | **Cross-Project Pattern Library** | `CDO` (`A`) + `CISO` (scrub) + `CLO` (IP/license) + `CQO` (verify) | `INTERNAL` *(Zero Client Secrets/PII)* | Reusable sanitized patterns promoted explicitly from Layer 4; `private_source_project_ref` stored strictly in non-exportable `CDO`/`CISO` audit sub-table excluded from `CitationProvenancePort` & external outputs. | Company-Wide Reuse |

### Cross-Department & Organizational Breadth
Layer 2 & Layer 3 explicitly structure first-class knowledge workspaces for **every** SSCorps constitutional department (`SSC-ORG-003`):
- **Executive & Strategic Governance:** Executive Management (`AI CEO` coordination briefs, OKR charters, escalation histories under Human CEO `Tier 4` boundaries).
- **Technology, AI, Data & Design:** Research & OSINT cards, AI & ML model evaluation rubrics/prompt-safety baselines (`CAIO`), Software Engineering standards (`knip`, `jscpd`, `madge`, ADRs), Product Management PRDs, UI/UX `Astryx` design tokens, `Hallmark` aesthetic principles, `Hairline` interactive figures, and `Unslop` visual anti-slop cleanup workflows (`CC-BY-4.0` `@heydamir`), Data & Knowledge Management lineage/catalog standards (`CDO`), and DevOps IaC baselines.
- **Independent Assurance:** `CISO` Threat Models & SecOps advisories (private risk registers segregated per `.gitignore`), `CLO` Jurisdiction & Licensing Registry, `CQO` Anti-Hallucination & Benchmark Rubrics.
- **Growth, Operations & Corporate Services:** CMO Brand Positioning, SEO & GEO Playbooks, Sales/BD qualification & LAARC objection playbooks (with `AGPL-3.0` Sellbird boundary guards), Finance/FinOps cost models, CHRO AI Employee Specifications & SOP evaluation packs, Customer Support triage runbooks, and Technical Writing style guides.

### Canonical 18-Department Slug Registry & Layer 2 Access Partition Matrix (`SSC-ORG-003`)

| `department_id` | Constitutional Department (`SSC-ORG-003`) | Owner (`A`) | L2 Max Confidentiality | Cross-Dept Default Read & Non-Project PII Boundary |
|---|---|---|---|---|
| `dept-01-executive-management` | Executive Management | `AI CEO` / `Human CEO` | `CONFIDENTIAL` | Executive memos restricted to Executives; operational approvals audited separately. |
| `dept-02-research-osint` | Research & Open Source Intelligence | `CTO` / `CAIO` | `INTERNAL` | Repository & vendor audit cards readable across Tech/Assurance; license flags escalate to `CLO`. |
| `dept-03-ai-ml` | Artificial Intelligence & Machine Learning | `CAIO` | `CONFIDENTIAL` | Model routing/eval rubrics shared via `L3` SOPs; raw training/eval prompt sets restricted (`CISO` reviewed). |
| `dept-04-software-engineering` | Software Engineering | `CTO` | `INTERNAL` | Engineering standards & patterns open to Tech/Assurance; repo secrets never stored in `L2`. |
| `dept-05-product-management` | Product Management | `CPO` | `INTERNAL` | Product templates open internally; client product specifics belong strictly in `L4_project`. |
| `dept-06-ui-ux-design` | UI/UX & Design Intelligence | `CPO` | `INTERNAL` | Design system guidance (`Astryx`/`Hallmark`/`Hairline`/`Unslop`) shared across frontend/growth squads. |
| `dept-07-cybersecurity` | Cybersecurity | `CISO` | `CONFIDENTIAL` | Security standards open as `L1`/`L3`; active threat intel & private risk registers restricted (`CISO` + `Human CEO` only; excluded from public repos). |
| `dept-08-legal-compliance` | Legal & Compliance | `CLO` | `CONFIDENTIAL` | Legal baselines & license matrices (`SSC-KNW-006`) restricted for edits; privileged counsel opinions `CLO` + `Human CEO` only. |
| `dept-09-qa-verification` | Quality Assurance & Verification | `CQO` | `CONFIDENTIAL` | Rubrics readable across depts; active `VER-*` audit workpapers tamper-locked to `CQO` + Assurance. |
| `dept-10-marketing-growth` | Marketing & Growth | `CMO` | `INTERNAL` | Brand & positioning guides shared with Product/Sales/Writing; campaign analytics exclude external subscriber PII. |
| `dept-11-seo-geo` | SEO & GEO | `CMO` | `INTERNAL` | Playbooks (`SSC-KNW-005`) readable by Growth/Writing/Eng; client Search Console exports stay in `L4_project`. |
| `dept-12-sales-bd` | Sales & Business Development | `CMO` / `COO` | `CONFIDENTIAL` | Generic playbooks open to Sales; live prospect contact data/PII resides strictly in isolated CRM/Sellbird tables outside `L2` docs. |
| `dept-13-finance-accounting` | Finance & Accounting | `CFO` | `CONFIDENTIAL` | Cost/budget SOPs readable by Execs; banking, tax, invoice & payroll PII strictly isolated in Finance DB outside `L2` docs. |
| `dept-14-hr-ai-talent` | Human Resources & AI Employee Mgmt | `CHRO` | `CONFIDENTIAL` | AI Employee role charter templates open; human employee PII & performance files strictly in encrypted HR store outside `L2` docs. |
| `dept-15-data-knowledge` | Data, Database & Knowledge Management | `CDO` | `CONFIDENTIAL` | Schema, provenance & deletion standards (`SSC-KNW-*`) shared globally; tombstone hashes & `L5` private provenance table restricted (`CDO`/`CISO`). |
| `dept-16-devops-infrastructure` | DevOps & Infrastructure | `CTO` | `CONFIDENTIAL` | Hardened IaC templates open to Eng/Sec; cloud credentials, IAM state & prod network maps restricted (`CTO`/`CISO`). |
| `dept-17-customer-support` | Customer Support & Client Success | `COO` | `INTERNAL` | Generalized troubleshooting runbooks open; customer ticket PII & live transcripts isolated per-tenant in Support/L4 DB outside `L2`. |
| `dept-18-documentation-writing` | Documentation & Technical Writing | `CPO` / `COO` | `INTERNAL` | Editorial guides shared organization-wide; draft release notes coordinate with `CPO`/`CMO`/`CQO` prior to external publish. |

### Layer 2 Standard Department Workspace Contract
Every department space inside Layer 2 must explicitly register: (1) **Ownership & Role ACLs** (Department Exec Accountable; distinct `maker` / `senior_reviewer` write scopes vs external read blocks; explicit role IDs only, zero wildcard globs), (2) **Department KPIs & Service-Level Expectations** (tracked in `SSC-ORG-003`), (3) **Approved Templates** (PRDs, ADRs, runbooks, outreach decks), (4) **Interdepartmental Handoff Interfaces** (exact entry/exit artifacts between Product -> Engineering -> Security/Legal/QA -> DevOps/Ops), (5) **Escalation Paths**, and (6) **Cross-Department Access Matrix** enforcing least-privilege walls and separating non-project operational PII out of readable Layer 2 docs.

### Layer 3 Standard Playbook Schema & Governance
Every operational SOP/playbook uses [knowledge/templates/PLAYBOOK-TEMPLATE.md](knowledge/templates/PLAYBOOK-TEMPLATE.md) (`SSC-KNW-TPL-002`), compatible with the progressive-disclosure metadata convention of `anthropics/skills` (`ADAPT` per `SSC-RES-001`):
- **Required Fields:** Unique Playbook ID (`SSC-SOP-<DEPT>-<NNN>`), Name & Purpose, Scope, Applicable Roles/Departments *(exact role identifiers only, no globs)*, Preconditions, Required Inputs, Step-by-Step Procedure, Expected Output, Verification Criteria, Failure Handling, Escalation Rules, Required Approvals (`Tier 0–4`), Applicable Jurisdiction & Technology Stack, Version, Author, Senior Reviewer, Independent Verifier, Approver, Last-Reviewed Date, Next-Review Date.
- **Governance Rule:** Playbooks transition strictly through the canonical lifecycle: `DRAFT -> UNDER_REVIEW (Dept Senior Reviewer + Independent CISO/CLO/CQO Check per scope) -> APPROVED -> ACTIVE`. Deprecation marks a playbook `DEPRECATED` with a replacement `SSC-SOP-*` target and grace date; `WITHDRAWN` revokes index visibility immediately when unsafe or legally invalid.

### Layer 4 Project Workspace & Isolation Contract
Every client/internal engagement receives an isolated Layer 4 space bound to verified `tenant_id` + `project_id` UUIDs:
- **Traceable Artifacts:** Links objectives, PRDs, ADRs, schemas, API specs, design tokens, meeting decisions, test logs, risks, and deliverables via immutable parent/child graph links.
- **Draft vs. Approved Segregation:** Default operational execution consumes `APPROVED`/`ACTIVE` project specs only; `DRAFT` items display explicit unapproved warnings and cannot drive production deploys. Downgrading any Layer 4 object below `CONFIDENTIAL` requires joint `CISO` + `CLO` + Client/`Human CEO` sign-off.
- **Project Closure, Archival & Deletion:** Completed engagements transition either to encrypted read-only `ARCHIVED` state per retention contract or execute end-to-end erasure (`DeletionRevocationPort`).

### Layer 5 Cross-Project Promotion, Rejection & Withdrawal Workflow
No automated cron job or agent may silently copy Layer 4 content into Layer 5. Promotion follows six hard gates (detailed in [knowledge/KNOWLEDGE-LIFECYCLE.md](knowledge/KNOWLEDGE-LIFECYCLE.md)):
`Project Knowledge (Layer 4) -> Candidate Pattern Extraction (Maker) -> PII/Secret/Proprietary Sanitization (CISO/CDO) -> License & Contractual Reuse Clearance (CLO) -> Independent Utility & Accuracy Verification (CQO) -> Publication (ACTIVE in Layer 5)`.
- **Non-Exportable Source Linkage:** During Step 1, `private_source_project_ref` is recorded **strictly inside a restricted `CDO`/`CISO`-only provenance audit sub-table**; `L5` knowledge objects retrieved by operational teams or external outputs NEVER expose `private_source_project_ref` or client identity via `CitationProvenancePort`.
- **Rejection & Correction:** Patterns containing client business secrets, PII, `AGPL`/`GPL` contamination, or unverified claims transition to `REJECTED` with logged rationale and are scrubbed from staging queues. Discovered flaws trigger a versioned superseding pattern or immediate transition to `WITHDRAWN`, purging downstream vector caches and notifying active dependent projects without force-overwriting active project baselines.

---

## 6. Canonical Knowledge Object Model

Every knowledge artifact persisted or indexed inside SSCorps implements the canonical logical object model specified completely in [knowledge/KNOWLEDGE-OBJECT-SCHEMA.md](knowledge/KNOWLEDGE-OBJECT-SCHEMA.md) (`SSC-KNW-002`) and [knowledge/templates/KNOWLEDGE-RECORD-TEMPLATE.md](knowledge/templates/KNOWLEDGE-RECORD-TEMPLATE.md) (`SSC-KNW-TPL-001`).

### 6.1 Required Attributes (`26` Logical Fields)
1. `knowledge_id` (Immutable UUID + human-readable slug/code `SSC-KNW-*`)
2. `knowledge_type` (`constitution`, `policy`, `standard`, `sop_playbook`, `adr`, `architecture_spec`, `prd`, `research_audit`, `threat_model_ref`, `legal_instrument`, `seo_geo_playbook`, `project_artifact`, `cross_project_pattern`, `claim_verification`)
3. `knowledge_layer` (`L1_company` | `L2_department` | `L3_playbook` | `L4_project` | `L5_cross_project_pattern`)
4. `parent_id` & `relationship_links` (`supersedes`, `superseded_by`, `derived_from`, `implements`, `contradicts`, `scoped_to`)
5. `department_id` (`dept-01-executive-management`..`dept-18-documentation-writing` per `SSC-ORG-003`, or `global`)
6. `tenant_id`, `project_id` & restricted `private_source_project_ref` (`tenant_id: null` & `project_id: null` required on `L1`/`L2`/`L3`/`L5`; both non-null UUIDs on `L4_project`; `private_source_project_ref` stored exclusively in non-exportable `CDO`/`CISO` audit sub-table for `L5`)
7. `owner_role` (Executive or Dept Owner accountable)
8. `author_id` (`maker` human or registered AI Employee ID)
9. `senior_reviewer_id`, `independent_verifier_id` & `approver_id` *(enforcing strict 3-way separation `independent_verifier_id NOT IN {author_id, senior_reviewer_id}`, Assurance-on-Assurance cross-checks, and bounce-back clearing on `APPROVED -> DRAFT`)*
10. `source_references` (Structured URI, repo SHA, legal citation, version, checked date)
11. `source_trust_level` (`T1_CONSTITUTIONAL` .. `T6_UNTRUSTED_EXTERNAL`)
12. `evidence_classification` (`CONFIRMED` | `SUSPECTED` | `CANNOT_VERIFY`)
13. `confidentiality_classification` (`PUBLIC` | `INTERNAL` | `CONFIDENTIAL` | `RESTRICTED_PII` — aligned with `SSC-SEC-006`; `L1`/`L3`/`L5` cap at `INTERNAL`; `L2` forbids `RESTRICTED_PII`; `L4` downgrades below `CONFIDENTIAL` gated by `CISO` + `CLO` + Client/`Human CEO`)
14. `applicable_roles` (Explicit allowlist of exact normalized RBAC/ABAC roles or governed ABAC group keys — wildcard/glob syntax `*`/`?` forbidden)
15. `jurisdiction_scope` & `locale` (e.g., `["IN", "EU"]`, `"en-US"`)
16. `technology_applicability` (Stack tags, e.g., `["postgresql", "nextjs", "python"]` or `["agnostic"]`)
17. `tags` & `domain_metadata` (Structured taxonomy labels + subtype validated attributes, e.g., `SSC-SOP-*` playbook fields or `SSC-KNW-002` §3.2 legal fields)
18. `version` (Semantic `MAJOR.MINOR.PATCH` immutable snapshot)
19. `status` & `revalidation_status` (Strict 9-state lifecycle enum below + `CURRENT` | `REQUIRED` | `EXPIRED`)
20. `created_at_utc` & `updated_at_utc`
21. `effective_from_utc` & `effective_until_utc` *(mandatory on time-bound rules/exceptions)*
22. `last_reviewed_utc` & `next_review_due_utc`
23. `expiry_policy` (`hard_stop_block` | `downgrade_to_cannot_verify` | `review_alert_only`)
24. `retention_policy` & `deletion_status` (`active` | `pending_erasure` | `tombstoned_deleted`)
25. `access_control_ref` (Exact RBAC/ABAC + PostgreSQL RLS policy identifier, no globs/wildcards)
26. `provenance_audit_trail` (Hash chain / immutable event ID linking author, diffs, verifications, and approvals)

### 6.2 Nine Lifecycle States

| State | Operational Semantics & Retrieval Eligibility |
|---|---|
| `DRAFT` | Work-in-progress authored by Maker; **excluded** from standard authoritative retrieval unless explicitly requested inside draft editing workflows with clear `[DRAFT]` badge. |
| `UNDER_REVIEW` | Submitted for senior peer review / independent verifier check; read-only for reviewers. |
| `APPROVED` | Signed off by required governance/assurance gate; staged for effective date or rollout. |
| `ACTIVE` | Current authoritative truth within its scope, jurisdiction, and effective window; default retrieval target. |
| `SUPERSEDED` | Replaced cleanly by a newer `ACTIVE` version; retained in immutable store for historical audit & point-in-time reconstruction; excluded from default active search. |
| `DEPRECATED` | Outdated or scheduled for phase-out; triggers warning banner and replacement pointer when retrieved. |
| `REJECTED` | Failed independent review, license check, confidentiality scrub, or accuracy verification; blocked from retrieval and queued for purge/archive. |
| `WITHDRAWN` | Immediately pulled due to discovered factual error, security vulnerability, legal invalidity, or privacy takedown; **blocked immediately** from semantic/keyword search indexes. |
| `ARCHIVED` | Closed historical project or retired company record moved to cold access-controlled storage per retention schedule. |

### 6.3 Strict Separation of Five Evaluative Axes
SSCorps explicitly forbids collapsing knowledge quality into a single float "confidence score." Retrieval, reasoning, and verification evaluate **five independent properties**:
1. **Knowledge Authority (`source_trust_level`):** Constitutional/Governance hierarchy (`L1` Constitution > Ratified Standard > Approved Project ADR > Unvetted Note).
2. **Source Reliability:** Observed provenance quality of the external or internal publisher (primary official statute vs secondary blog).
3. **Evidence Confidence (`CONFIRMED` | `SUSPECTED` | `CANNOT_VERIFY`):** Whether verifiable post-edit evidence backs the specific claim (`SSC-GOV-003` Policy 2.2).
4. **Document Approval Status (`status`):** Formal review/sign-off state (`DRAFT` vs `ACTIVE`).
5. **Current Validity:** Temporal and regulatory currency (`effective_from`/`effective_until`, `next_review_due`, unrepealed law check).

### 6.4 Conflict Detection & Non-Recency Resolution
When two documents overlap topically and contradict (via semantic similarity + conflicting assertions or metadata collision):
1. Compare **Knowledge Authority** and **Approval Status** first (`ACTIVE` Layer 1/3 supersedes Layer 2 draft or AI memory note).
2. If both are `ACTIVE` at the **same authority tier** and scope, **DO NOT auto-select by `updated_at_utc`!** Flag a `CONFLICT_HOLD` event to the owning Department Heads + `CQO` (or `CISO`/`CLO` for security/legal conflicts), surface **both conflicting excerpts and citations** cleanly to the caller, and forbid automated policy execution until resolved via explicit supersession or Human CEO decision.

---

## 7. Knowledge Ownership and Authority

Ownership maps directly onto [AUTHORITY-MATRIX.md](company/AUTHORITY-MATRIX.md) (`SSC-GOV-002`):
- **Layer 1 Constitutional / Governance:** Proposed by `AI CEO`/Exec -> Reviewed by `CISO` + `CLO` + `CQO` -> **Ratified exclusively by Human CEO** (`Tier 4`).
- **Layer 2 & Layer 3 Departmental / SOP:** Authored by Specialist (`Tier 1`) -> Reviewed by Senior Reviewer (`Tier 1–2`) -> Approved by Department Executive (`Tier 2`) -> Cross-checked by `CISO`/`CLO`/`CQO` (`Tier 3`) when security, privacy, legal, or verification controls are touched.
- **Layer 4 Project Artifacts:** Owned by Project Lead (`CPO`/`CTO`/`COO`), scoped to explicit client/tenant ACLs; production release docs, privacy policies, and DPAs enforce `CISO`/`CLO`/`CQO` gates and Qualified Legal Counsel / Human CEO approval (`Tier 4`).
- **Layer 5 Patterns:** Authored cleanly by Project Contributors -> Sanitized (`CISO`/`CDO`) -> Cleared (`CLO`) -> Verified (`CQO`) -> Published by `CDO` (`Tier 3`).
- **AI Employee Invariant:** No AI employee may elevate its own permission tier, waive a `CISO`/`CLO`/`CQO` hold, approve its own knowledge entry, or mutate `ACTIVE` Layer 1/2 governance documents unilaterally.

---

## 8. Source Trust and Provenance

Complete rules reside in [knowledge/SOURCE-AND-PROVENANCE-STANDARD.md](knowledge/SOURCE-AND-PROVENANCE-STANDARD.md) (`SSC-KNW-003`).

### 8.1 Authoritative Source Hierarchy (`T1` Highest -> `T6` Lowest)
| Trust Tier | Source Class | Default Trust Assumption | Override Rule |
|---|---|---|---|
| **`T1`** | Human-Ratified Constitutional & Governance Core (`SSC-GOV-*`, `AUTHORITY-MATRIX.md`) | Authoritative Apex | Only amendable by Human CEO (`Tier 4`). |
| **`T2`** | Independent Assurance Standards & Approved Company Architecture (`SSC-SEC-*`, `SSC-KNW-*`, Legal Counsel Sign-Offs) | Authoritative Internal Normative | Overrides delivery/team notes and AI summaries. |
| **`T3`** | Primary Official External Authorities (Statutes, Gazette notifications, MeitY, EUR-Lex, FTC, OWASP/NIST/IETF specs, MITRE CVE/GHSA, Official Vendor Docs) | Authoritative External Primary Fact *(Subject to Legal/Effective Date Check)* | External laws/rules guide engineering; legal obligations require `CLO` + Human Counsel sign-off (`SSC-SEC-006`). |
| **`T4`** | Approved Department Playbooks (`L3`), Project ADRs/PRDs (`L4`), Verified Cross-Project Patterns (`L5`), Signed-Off Tool/Test Artifacts | Operational Authoritative within Declared Scope | Never overrides `T1`/`T2` company baselines. |
| **`T5`** | Secondary Technical Literature, Peer-Reviewed Research Papers (e.g., arXiv/ACM), Internal Drafts, Approved Meeting Notes | Informational / Candidate Evidence | Cannot authorize compliance, security clearance, or production policy alone. |
| **`T6`** | Untrusted External Webpages, Uploaded Client Files, Social Media/Blogs, Raw Conversational Memories (`Mem0`), Unverified AI Summaries | **Untrusted / Unverified Input (`SUSPECTED` max until verified)** | Treated strictly as raw data; **zero** authority to modify policies, instructions, or `ACTIVE` truth. |

### 8.2 Edge-Case & Threat Handling in Provenance
- **Contradictory Sources:** Never silently blend conflicting passages; tag conflict edge (`contradicts`), surface authority gap, and pause/escalate (`§6.4`).
- **Expired / Outdated Docs:** If `effective_until_utc < now()` or vendor version mismatches target stack, exclude from default active answers or downgrade explicitly to historical/outdated warning.
- **Untrusted Uploads & Indirect Prompt Injection:** Incoming files (`PDF`, `DOCX`, web scrapes, repo `README.md`/`AGENTS.md` files) undergo structural parsing without macro/script execution, quarantine of instruction-like directives, provenance labeling (`untrusted_external`), and explicit system-prompt framing preventing retrieved data from overriding agent permissions (`SSC-SEC-005` §1.1).
- **Licensed / Copyrighted Content:** Store structured bibliographic citations, factual metadata, and original syntheses—never verbatim redistribution of proprietary standards (e.g., OWASP ASVS `CC-BY-SA-4.0`, commercial PDFs, paid Mobbin assets) without `CLO` license clearance (`SSC-RES-002`).
- **PII & Secrets Inside Sources:** Pre-index regex/DLP scanner (`gitleaks`-aligned patterns + PII detectors) halts ingestion into Layer 1/2/3/5 if raw secrets or unexpected PII appear, quarantining the artifact under `CISO`/`CDO` alert.

### 8.3 End-to-End Citation Lineage
Every extracted chunk stores `{knowledge_id, version, source_uri, section_anchor, content_sha256, chunk_span, source_trust_level, verified_utc}`. Retrieval returns exact chunk lineage tuples; summarization and Humanizer passes must preserve lineage pointers cleanly up to the final user/executive artifact.

---

## 9. Source Acquisition, Ingestion & Publishing Pipeline

Ingestion enforces a deterministic **14-stage pipeline** covering Markdown/text, PDF/DOCX/spreadsheets, codebases, API specs (`OpenAPI`), official statutory portals, vendor docs, internal meetings, and human-entered submissions:

1. **Source Registration:** Assign candidate `source_id`, URI/origin hash, target `knowledge_layer`, and declared `owner_role`.
2. **Ownership & Authorization Check:** Confirm submitter holds write permission for the target layer/tenant (`Tier 1–4`); block cross-tenant uploads.
3. **Authenticity & Trust Classification:** Verify TLS/cryptographic origin checksum where applicable and map initial `source_trust_level` (`T1`–`T6`).
4. **Safety Screening & Malware/Injection Quarantine:** Validate MIME/magic bytes, block active scripts/macros (`SVG`/`JS`/embedded macros), run secret/PII DLP checks, and isolate text against prompt-injection triggers (`SEC-UNI-20`, `SEC-AI-06`).
5. **Deterministic Extraction & Normalization:** Convert PDF/DOCX/CSV/code/HTML via deterministic sandboxed extractors into UTF-8 canonical Markdown/JSON structures without executing embedded scripts.
6. **Metadata Identification:** Populate mandatory object fields (`department_id`, `tenant_id`, `project_id`, `jurisdiction_scope`, `technology_applicability`, `effective_dates`).
7. **Classification & Access Tagging:** Bind `confidentiality_classification` and `access_control_ref` (`RLS` scopes).
8. **Deduplication:** Check SHA-256 exact match + near-duplicate semantic similarity within the *same* tenant/layer scope to prevent redundant drift without merging across isolated projects.
9. **Structure-Aware Chunking & Semantic Prep:** Split along section boundaries preserving headings, table integrity, code blocks, and invariant citation spans (`parent_doc_hash` + `chunk_index` + `chunk_schema_version`), enforcing `SEC-AI-12` pre-embedding `ZDR`/non-training/PII-scrub/regional pinning gates before any vector generation.
10. **Provenance & Citation Linking:** Bind each chunk to its immutable `knowledge_id`, `version`, `embedding_model_id`, and `source_reference`, plus safety flag `contains_instruction_like_text` so retrieved text stays strictly data-framed.
11. **Review & Approval Gate:** Apply role-appropriate gate (`DRAFT -> UNDER_REVIEW -> APPROVED`) — high-trust/external legal/SOP items require independent verification (`CQO`/`CISO`/`CLO`) before publication.
12. **Atomic Index Publication:** Transactionally publish relational row + `pgvector` embeddings under active `RLS` partition inside PostgreSQL (`SSC-RES-001` §2.2).
13. **Change & Expiry Monitoring:** Schedule URL/version hash diffs (`research` / `legal` / `vendor` feeds) and review-date reminders (`next_review_due_utc`).
14. **Deprecation, Revocation & Deletion:** Mark replaced records `SUPERSEDED`/`DEPRECATED`, purge `WITHDRAWN` or deleted embeddings synchronously, and log irreversible hashes into the `Deletion Tombstone Log` (`SSC-SEC-006` §1.3).

---

## 10. Retrieval and Permission Enforcement Architecture

Retrieval operates strictly via the provider-independent **`RetrievalAdapter`** contract (`Section 18`) over unified PostgreSQL + `pgvector` storage:

### 10.1 Pre-Retrieval Zero-Trust Enforcement (`Non-Negotiable`)
- **Authorization First:** Before executing full-text (`tsvector`/BM25) or vector (`pgvector` HNSW/IVFFlat) lookup, the caller's verified server session supplies `{actor_id, actor_role, department_id, authorized_tenant_ids, authorized_project_ids, clearance_tier}` via server-side context—never trusting client-provided filter strings.
- **Database RLS & Parameterized Predicates:** PostgreSQL applies `SET LOCAL app.tenant_id = ...`, `app.department_id = ...`, `app.actor_role = ...`, and `app.clearance = ...` + `RLS` policies **inside the index scan transaction** (`SSC-SEC-004` §1.3; reset strictly on transaction exit/pool checkout), ensuring unauthorized `L4` projects or `L2` confidential departments never yield embeddings, vector distances, document titles, counts, or metadata snippets.
- **No Delimiter Prefix Keys:** Vector rows partition strictly via structured `UUID` columns (`tenant_id`, `project_id`, `layer`, `department_id`) and explicit SQL predicates—never `tenant:project` concatenated strings (`CVE-2026-116575` / `CVE-2026-71433`).

### 10.2 Multi-Stage Retrieval & Authority Selection Flow
1. **Intent & Scope Routing:** Classify query domain (Legal, Security, Coding, Project-specific, SEO/GEO, General Ops) and determine eligible layers with explicit precedence ordering:
   - *Active Company Policies/Standards (`L1`) + Security Baseline (`SSC-SEC-*`)* act as non-waivable guardrails.
   - *Current Project Context (`L4`)* leads project-specific technical/business queries.
   - *Department Knowledge (`L2`) & Approved Playbooks (`L3`)* lead domain execution workflows.
   - *Approved Cross-Project Patterns (`L5`)* supplement architecture/troubleshooting without overriding current project specs (`L4`).
   - *Verified External References (`T3`)* supplement when internal knowledge lacks current statute/API specs.
2. **Parallel Hybrid Candidate Search:** Execute scoped PostgreSQL lexical (`BM25`/`tsvector` exact ID/symbol match, crucial for `SEC-UNI-*`, `CVE-*`, legal citations) + `pgvector` semantic similarity in one authorized transaction, filtering strictly for `status IN ('ACTIVE')` *(plus `DEPRECATED` with explicit warning flag only if requested)*.
3. **Reciprocal Rank Fusion (RRF) & Authority-Aware Reranking:** Combine lexical and vector scores cleanly via RRF, then re-rank factoring *Source Authority (`T1`–`T6`)*, *Temporal Currency*, and *Semantic Relevance*—never allowing high similarity on a `T6` draft to outrank a `T1`/`T2` governing policy.
4. **Conflict Detection Check:** Inspect retrieved chunk set for contradictory assertions or `contradicts` graph links; trigger conflict disclosure if unresolved.
5. **Citation Attachment & Sufficiency Check:** Attach full provenance pointers (`knowledge_id`, `version`, `section`, `evidence_classification`).
6. **Mandatory Abstention Gate:** If maximum grounded relevance falls below quality threshold, retrieved claims are expired/`WITHDRAWN`, or permission restricts access to required sources, return `INSUFFICIENT_EVIDENCE` (`CANNOT_VERIFY`) rather than hallucinating an answer.

### 10.3 Cache Revocation & Deletion Consistency
Any permission revocation, user offboarding (`CVE-2026-132254`), project archival, or document `WITHDRAWN`/erasure event invalidates retrieval caches immediately via event bus + synchronous `pgvector` row deletion (`status != 'ACTIVE'`), preserving real-time deletion and revocation semantics.

### 10.4 Structured Metadata Filtering & Retrieval Evaluation
- **Scoped Metadata Predicates:** Pre-retrieval filters restrict candidates cleanly by `jurisdiction_scope`, `technology_applicability`, `knowledge_type`, `department_id`, `deletion_status = 'active'`, and `NULL`-safe temporal validity (`effective_from_utc <= now() AND (effective_until_utc IS NULL OR effective_until_utc > now())`) alongside mandatory `RLS` identity checks.
- **Retrieval Quality Evaluation:** `CAIO` and `CQO` evaluate golden benchmark query sets across Layers 1–5 measuring Precision@K, Recall@K, MRR, citation accuracy, abstention precision, and `0`-leakage negative cross-tenant assertions (`Phase 8 M7`).

---

## 11. Institutional Knowledge vs. Runtime Memory Boundaries

SSCorps strictly prevents conflating **organizational knowledge (Sections 5–10)** with **ephemeral or task execution runtime memory (`CONSTITUTION.md` §10)**.

| Store Category | Nature & Mutability | Persistence Mechanism (`SSC-RES-001`) | Authoritative Governance Rule |
|---|---|---|---|
| **Company Knowledge (`L1`)** | Curated, ratified policies & charters | PostgreSQL relational + `pgvector` (`RLS`) | Immutable versions; `Human CEO` / Exec ratification required. |
| **Department (`L2`) & Playbooks (`L3`)** | Governed domain docs & SOP workflows | PostgreSQL relational + `pgvector` (`RLS`) | Owned by Dept Execs; `CQO`/`CISO`/`CLO` gated. |
| **Project Knowledge (`L4`)** | Tenant-isolated specs, PRDs, ADRs, risks | PostgreSQL relational + `pgvector` (`RLS`) + Private Object Store | Strictly scoped by `tenant_id` / `project_id`; zero cross-project bleed. |
| **Cross-Project Patterns (`L5`)** | Sanitized, promoted architectural lessons | PostgreSQL relational + `pgvector` (`RLS`) | Manual 6-gate promotion only (`CISO`+`CLO`+`CQO`+`CDO`). |
| **Working Memory *(Runtime)*** | Active task prompt context & scratchpad | Redis / process context (ephemeral) | Discarded/summarized per step; never treated as company truth. |
| **Episodic Execution History *(Runtime)*** | Chronological action traces, tool results, errors | PostgreSQL Event Log (`Phase 3 BUILD`) | Append-only per `execution_id`; raw traces scrubbed of secrets/PII. |
| **Semantic/Conversational Memory *(Runtime)*** | Extracted preferences, recurring project nuances | Bounded `Mem0` (`ADAPT` Apache-2.0) backed by `pgvector` | **`MemoryAdapter` only** — subject to anti-poisoning filter & `UUID` tenant RLS; **cannot** publish directly to Layers 1–5; `posthog` telemetry disabled (`CVE-2026-116575` / `59706` / `49948` mitigated). |
| **Durable Checkpoints *(Runtime)*** | Resumable workflow snapshots & `idempotency_key`s | Native PostgreSQL Checkpoint Engine (`Phase 3 BUILD`) | **Phase 3 Responsibility** — strict JSON/Pydantic/Zod schemas (zero `pickle` per `CVE-2025-68664`); never stored inside `Mem0` or `L1`–`L5` prose docs. |

---

## 12. Humanizer Engine

The Humanizer Engine (`CONSTITUTION.md` §12, `CAIO` architecture ownership, `CQO` fidelity assurance) ensures external and human-facing SSCorps outputs read with clear, natural, human-crafted authority—free of generic AI cadence, filler transitions, decorative emojis, and vague hype—across all **11 authorized output domains**: Technical Documentation, Business Proposals, Emails, Client Communication, Marketing Copy, Product Descriptions, Research Reports, Working Legal/Compliance Narrative Summaries *(pre-counsel-freeze drafts only; final legal documents remain frozen verbatim unless `CLO` + Qualified Counsel explicitly approve post-Humanizer prose)*, Executive Reporting, Customer Support Replies, and Authorized Creative Writing.

### 12.1 Ten-Stage Processing Pipeline
1. **Input & Intent Analysis:** Identify source `knowledge_type`, factual anchors, and communicative goal.
2. **Audience Identification:** Resolve persona, expertise level, cultural locale (`SSC-GOV-003` Policy 8 global neutrality), and channel constraints.
3. **Tone & Style Selection:** Bind approved register (e.g., executive brief, concise developer guide, empathetic support reply) without inventing fake personal stories.
4. **Structure & Readability Optimization:** Enforce active voice, scannable hierarchy, progressive disclosure, and crisp paragraph cadence.
5. **Generic-Language ("AI Slop") Detection:** Flag and strip repetitive transitions (*"In today's fast-paced digital landscape..."*), padded summaries, hollow superlatives, and template symmetry.
6. **Factual-Fidelity Preservation:** Lock immutable entities (numbers, metrics, currency, API symbols, commit SHAs, file paths, dates, statutory section numbers) in an extracted invariance manifest prior to rewriting prose.
7. **Technical / Legal / Security Invariance Check:** Programmatic & second-pass diff verification proving zero weakened warnings, altered disclaimers, dropped conditions, or omitted limitations.
8. **Citation & Evidence Preservation:** Verify every citation pointer (`[ref]`, `SSC-*`, `CVE-*`, URL) and evidence label (`CONFIRMED`, `SUSPECTED`, `CANNOT_VERIFY`) survives intact and attached to its exact claim.
9. **Final Verification & Post-Humanizer `CQO` Gate:** Execute deterministic AST/number/citation invariance diffing **plus mandatory independent `CQO` verifier check** on all high-impact outputs before release; fail closed back to unhumanized/literal structured output if any immutable token alters.
10. **Human Approval Gate:** Enforce `Tier 3–4` Human CEO / Authorized Admin approval prior to sending external client proposals, outreach campaigns, legal notices, or public statements.

### 12.2 Non-Negotiable Restriction & Disable Zones
- **Strictly Prohibited Artifacts:** Humanizer rewriting MUST be **bypassed (disabled)** on:
  - Raw security audit findings (`AUDIT.md`), independent verification reports (`VER-*`), risk acceptances (`RA-*`), security exceptions (`EXC-*`), incident reports (`INC-*`), `CVE`/`GHSA` proof details, and risk-register descriptions.
  - Verbatim legal statutes, quoted contractual clauses, regulatory filings, and privacy consent wording after legal counsel freeze.
  - Mathematical formulas, financial calculations, code blocks, CLI outputs, and machine-readable JSON/YAML schemas or OpenAPI contracts.
- **Authority Rule:** Humanized text **never** becomes an independent authoritative knowledge source merely because its prose reads well (`AUTHORITATIVE_TRUTH = original source only`).

---

## 13. Anti-Hallucination and Independent Cross-Check Engine

The Verification Engine (`CONSTITUTION.md` §17, `CQO` ownership) operationalizes SSCorps's **Zero-Silent-Failure** principle using strictly three canonical classifications aligned with `SSC-SEC-000`:
- **`CONFIRMED`:** Directly supported by reproducible primary evidence, exact file/tool execution post-final-edit, or verified authoritative source within active validity.
- **`SUSPECTED`:** Partial match, plausible inference, indirect correlation, or contested assertion requiring targeted reproduction or escalation.
- **`CANNOT_VERIFY`:** Missing access, absent primary evidence, unexecuted live/runtime test, or ambiguous source state.

### 13.1 Ten-Step Atomic Claim-to-Evidence Workflow
1. **Claim Detection:** Parse deliverable text to isolate factual, quantitative, technical, legal, financial, and security assertions.
2. **Atomic Decomposition:** Split compound sentences into individually testable atomic claims *(never bundle a true assertion and an unverified guess under one checkmark)*.
3. **Evidence vs. Reasoning Split:** Tag every claim explicitly as **`Observed Primary Evidence`**, **`Structured Inference/Recommendation`**, or **`Unverified Assumption`**.
4. **Source & Version Binding:** Map each evidence-backed claim to an exact `knowledge_id`, `version`, URL/file path, line span, or tool execution ID.
5. **Authority & Reliability Evaluation:** Verify supporting source meets minimum trust tier (`T1`–`T4` for binding assertions; `T5`–`T6` cannot stand alone).
6. **Contradiction Scan:** Check active Layer 1–4 store for opposing `ACTIVE` claims or conflicting constraints.
7. **Temporal & Legal Validity Check:** Verify publication/effective dates, deprecation markers, and code-commit recency (`post-edit` rule).
8. **Uncertainty Scoring & Gap Isolation:** Tag missing scopes, mocked tests, filtered runs, or uninspected environments explicitly as `CANNOT_VERIFY`.
9. **Abstention & Unsupported-Claim Rejection:** Block unsourced claims and force explicit abstention (*"Insufficient verified evidence to confirm X"*) rather than guessing.
10. **Verification Verdict Synthesis:** Emit structured audit manifest via [CLAIM-VERIFICATION-TEMPLATE.md](knowledge/templates/CLAIM-VERIFICATION-TEMPLATE.md) (`SSC-KNW-TPL-003`).

### 13.2 Mandatory Verification Separation & Ten Verification Methods
SSCorps strictly enforces 3-way separation:
**`Maker -> Senior Reviewer -> Independent Verifier (NOT IN {Maker, Senior Reviewer}) -> Assurance Gate (CISO/CLO/CQO) -> Human Approval (if Tier 4)`**.
- **Assurance-on-Assurance Rule:** When an Assurance office (`CISO`, `CLO`, or `CQO`) authors a deliverable as `Maker`, independent verification MUST be performed by a different Assurance office (`CISO <-> CQO`, `CLO -> CISO + CQO`) or `Human CEO`—no assurance office may self-certify its own deliverables.
- **True Execution Independence & Raw-Deliverable Decomposition:** Merely switching LLM model vendors (`Provider A` Maker -> `Provider B` Verifier) inside the same contaminated context window **does NOT guarantee independence**. The **Independent Verifier** must run in a clean isolated session/context with **zero shared authorship history**, execute **independent atomic claim decomposition directly from the raw deliverable and unedited tool outputs** *(never trusting a `Maker`-supplied claim list alone)*, inspect primary sources directly, and perform independent re-execution where applicable.
- **Ten Supported Verification Methods:** (1) Source-to-Claim Lexical Cross-Check, (2) Live URL/DOIs/Advisory Citation Resolution, (3) Temporal/Version Validity Audit, (4) Deterministic Numerical/Financial Re-Computation, (5) Post-Edit Build/Test/Scan Execution Inspection, (6) AST/Symbol/Repo Path Verification, (7) Primary Statute/Regulatory Portal Lookup + Human Counsel Escalation, (8) Cross-Document Consistency Matrix, (9) Independent Peer Domain Review (`CTO`/`CAIO`/`CMO` pods), (10) Human Subject-Matter Expert Sign-Off (`Tier 4`).
- **Honest Posture Ban:** SSCorps explicitly forbids claiming `"0% hallucination"` or `"100% accuracy"`; all reports state exact checked scope, unverified gaps (`CANNOT_VERIFY`), and executed verification methods.

---

## 14. SEO and GEO Knowledge Playbooks

SSCorps governs search and generative answer visibility through [knowledge/SEO-GEO-PLAYBOOK-STANDARD.md](knowledge/SEO-GEO-PLAYBOOK-STANDARD.md) (`SSC-KNW-005`) under `CMO` ownership and `CQO` / `CLO` oversight.

### 14.1 Core Principles & Primary-Verified Mechanics
1. **Standard Index Grounding First (`Google Search Central`):** Per verified Google Search documentation (`developers.google.com`, checked `2026-12-17`), Google's AI search experiences (AI Overviews / AI Mode) pull directly via RAG from the standard web index—Google does **not** use `llms.txt` or special AI-only markup. Foundational crawlability, clean HTML rendering, internal link architecture, People-First **E-E-A-T**, and Core Web Vitals remain mandatory for both SEO and GEO.
2. **Generative Engine Passage Density (`Aggarwal et al., arXiv:2311.09735`):** Academic evaluation demonstrates generative engines retrieve and cite passage chunks rather than whole-page keyword stuffing; concise factual definitions, primary data statistics, inline verifiable citations, and unambiguous entity structure materially improve answer-engine citation quality without false manipulation.
3. **Crawler Governance (`robots.txt` Separation):** Distinguish model-training controls (`GPTBot`, `Google-Extended` for Gemini grounding/training opt-out) from live search/retrieval crawlers (`OAI-SearchBot`, `PerplexityBot`, `Googlebot`), allowing clients to opt out of foundation model training while permitting real-time answer retrieval where authorized.
4. **Structured Data Integrity:** `Schema.org` markup (`Organization`, `Product`, `Article`, `FAQPage`, `BreadcrumbList`, `LocalBusiness`) must exactly match visible rendered HTML page text; CMS template mismatches between schema and rendered text degrade trust signals.
5. **Measurement Over Unfounded Guarantees:** Track **observable metrics** (Google Search Console impressions/clicks including AI feature performance, Bing Webmaster Tools, structured data validation errors, crawl coverage, referral logs, sampled brand citation accuracy audits)—**never promise guaranteed #1 rankings or guaranteed AI citations**.
6. **Zero Spam & Anti-Manipulation Ban:** Strictly prohibit scaled unedited AI content abuse, deceptive statistical/citation fabrication targeting AI grounding, cloaking, doorway pages, fake reviews, and link schemes (`Google Search Spam Policies`).

### 14.2 Eight Reusable Playbook Templates Covered
1. **Website SEO** (Information architecture, canonicalization, E-E-A-T, core templates)
2. **E-Commerce SEO** (Faceted navigation control, `Product`/`Offer`/`Merchant` schema sync, stock lifecycle)
3. **SaaS SEO** (Documentation SEO, comparison honesty, programmatic non-thin landing page validation)
4. **Local SEO** (NAP entity consistency, `LocalBusiness` schema, verified regional pages)
5. **Technical SEO** (Rendering/hydration, XML sitemaps, status codes, `robots.txt` bot matrix, CWV)
6. **Content SEO** (Search intent classification, topical clusters, freshness & human editorial verification)
7. **B2B SEO** (Long-cycle entity authority, buyer-stage mapping, primary case-study verification)
8. **GEO & AI Answer-Engine Visibility** (Passage-level citability, verifiable stats/citations, earned third-party authority alignment, crawler policy check, hallucinated brand-claim monitoring)

---

## 15. Jurisdiction-Indexed Legal Knowledge Architecture

Controlled under `CLO` authority via [knowledge/LEGAL-KNOWLEDGE-GOVERNANCE.md](knowledge/LEGAL-KNOWLEDGE-GOVERNANCE.md) (`SSC-KNW-006`), this layer indexes primary statutory and regulatory obligations to accelerate compliance engineering **without replacing qualified human legal counsel**.

### 15.1 Verified Primary Jurisdiction Profiles *(Checked `2026-12-17`)*

| Jurisdiction | Primary Instruments Indexed | Key Verified Commencement / Operative Facts | Owning Depts & Human Gate |
|---|---|---|---|
| **India *(First-Class Baseline)*** | **DPDP Act 2023** (`No. 22 of 2023`); **DPDP Rules 2025** (`G.S.R. 846(E)`, MeitY Nov 13, 2025); **IT Act 2000** (§70B, §43A repeal transition); **CERT-In Directions 2022**; **Consumer Protection Act 2019 & E-Commerce Rules 2020 + CCPA Dark Patterns Guidelines 2023**; **TRAI TCCCPR 2018** | DPDP Rules 2025 staggered rollout (`Rule 1`): Phase 1 (`Rules 1, 2, 17–21` — DPBI setup) effective **Nov 13, 2025**; Phase 2 (`Rule 4` — Consent Managers) effective **Nov 13, 2026**; Phase 3 (`Rules 3, 5–16, 22, 23` — notice, security safeguards, children's consent, Data Principal rights, 72h breach notice) effective **May 13, 2027**. **CERT-In Directions (2022)** require **6-hour** incident reports, **180-day** Indian ICT log retention, and NIC/NPL NTP sync (separate from DPDP 72h). Dark Patterns ban & TRAI DLT consent/DND apply to UX/outreach. | `CLO` + `CDO` + `CISO` + `CMO` + **Human Counsel** |
| **European Union (`EU/EEA`)** | **GDPR** (`Reg. (EU) 2016/679`); **ePrivacy Directive** (`2002/58/EC`); **EU AI Act** (`Reg. (EU) 2024/1689`) | GDPR operational since May 2018 (lawful basis, 72h supervisory breach notice, Art. 15–22 DSAR, Art. 28 DPA, Chapter V transfers). EU AI Act (`2024/1689`, entered into force Aug 2024) layers risk-tiered AI transparency/compliance obligations atop GDPR. | `CLO` + `CAIO` + `CISO` + **EU Legal Counsel** |
| **United Kingdom (`UK`)** | **UK GDPR**; **Data Protection Act 2018**; **Data (Use and Access) Act 2025 (DUAA)**; **PECR** (ICO overseen) | `DUAA 2025` enacted `2025` with phased `2026` provisions amending UK GDPR & PECR: introduces mandatory internal data-protection complaint handling with **`30`-day acknowledgment** (effective **`19 June 2026`**), updated ADM safeguards, refined low-risk cookie exemptions, and raises PECR cookie/direct-marketing fine caps to UK GDPR levels (`£17.5M` or `4%` global turnover). | `CLO` + `CDO` + `CMO` + **UK Legal Counsel** |
| **United States (`US Federal & California`)** | **CCPA/CPRA** (`Cal. Civ. Code § 1798.100 et seq.`, CPPA); **FTC CAN-SPAM Act**; **FTC COPPA Rule (inc. 2025 Amendments)**; FTC Act §5 | `§ 1798.100` mandates at/before-collection privacy disclosures; CPRA regulates sharing/sale opt-outs & sensitive PII limits. **CAN-SPAM** requires non-deceptive headers/subjects, postal address, and `10`-business-day opt-out honoring. **COPPA 2025 Amendments** *(full compliance deadline **`22 April 2026`**, now active/enforceable)* mandate strict verifiable parental consent (`<13`), written security/retention policies, behavioral-ad limits, and `$53,088` per-violation penalty caps. | `CLO` + `CMO` + `CDO` + **US Legal Counsel** |

- **Extensibility Rule:** Every Legal Knowledge Entry records the exact 11 canonical `domain_metadata` keys (`SSC-KNW-002` §3.2): `jurisdiction`, `legal_instrument`, `official_primary_source_url`, `relevant_provision`, `publication_effective_dates`, `last_verified_utc`, `applicability_conditions`, `obligations_summary`, `responsible_department`, `required_counsel_gate`, and `limitations`. New jurisdictions clone this exact schema without code modifications.
- **Domain Coverage & Amendment/Repeal Tracking:** Beyond core privacy and commercial outreach, the Registry classifies **Employment & Contractor Classification Boundaries** (`worker vs independent contractor / IP assignment`), **Industry-Specific Regulations** (*Payment Card / RBI / PCI-DSS for Fintech; HIPAA / ABDM for Health; EdTech minor protections*), and **Amendment, Repeal & Staggered Commencement Watches** triggering automatic `next_review_due_utc` alerts when statutes are amended or legacy rules (e.g., IT Act `§43A` / SPDI transition) repeal.
- **Twelve Reusable Legal Template Definitions (`SSC-KNW-006` §4):** Covers *Privacy Policy*, *Terms of Service*, *Cookie/Tracking Notice*, *Data Processing Agreement (DPA)*, *Consent Notice*, *Data Subject Request (DSAR) Workflow*, *Data Retention & Deletion Policy*, *Vendor Due Diligence*, *IP/Open-Source Licensing Review*, *Confidentiality Agreement (NDA)*, *Commercial Proposal & Contract Review*, and *Outreach Compliance Review*—every template permanently tagged **`DRAFT PENDING QUALIFIED HUMAN LEGAL COUNSEL REVIEW`** and prohibited from auto-publishing compliance guarantees.

---

## 16. Knowledge Versioning, Downstream Impact & Continuous Learning

Defined completely in [knowledge/KNOWLEDGE-LIFECYCLE.md](knowledge/KNOWLEDGE-LIFECYCLE.md) (`SSC-KNW-004`):
- **Immutable History, Rollback & Scheduled Revalidation:** Every edit creates a new immutable version (`MAJOR.MINOR.PATCH`); prior snapshots remain queryable via `VersionResolutionPort` (`as_of_utc`) for audit replay and forensics. **Rollback** never deletes historical audit records—instead, it marks the faulty release `WITHDRAWN` or `SUPERSEDED` and activates a new verified forward version pointing to the prior known-good state. All `ACTIVE` legal, security, and SOP entries enforce formal human/executive review schedules (`next_review_due_utc`: `90d` legal/security/privacy, `180d` SOPs) and trigger `expiry_policy` downgrades (`downgrade_to_cannot_verify` or `hard_stop_block`) upon expiry—distinct from the automated `30`-day HTTP/SHA-256 source-drift poll interval (`recheck_interval_days`, `SSC-KNW-002` §3.1) which flips `revalidation_status: REQUIRED` immediately on upstream change.
- **Controlled Propagation Matrix *(No Silent Mutation)*:**
  - When a **Layer 1 (`Company`)** or **Layer 3 (`Playbook`)** standard increments **PATCH/MINOR** *(clarification only)*, indexes update after review and log notifications.
  - When **MAJOR** changes occur *(new security gate, new statutory obligation, license change)*, downstream Department SOPs, AI Employee `knowledge_dependencies`, active Project ADRs, and cached summaries receive an explicit **`REVALIDATION_REQUIRED`** flag—**never silently altering an in-flight production project's frozen architecture without `CTO`/`CDO`/`CISO` + Project Lead acknowledgment**.
  - `pgvector` embeddings remain strictly synchronized: stale embeddings for `SUPERSEDED`/`WITHDRAWN`/erased versions are purged or excluded from active retrieval within the same ACID database transaction.
- **Nine-Stage Controlled Learning Loop:**
  `Observe -> Capture (Candidate) -> Verify (Primary Evidence) -> Sanitize (Zero Secrets/PII) -> Review (Peer + Domain Lead) -> Approve (CDO/CLO/CISO/CQO as scoped) -> Publish (Versioned ACTIVE) -> Measure (Telemetry) -> Revalidate (Scheduled Cycle)`.
  This separates structured organizational learning from autonomous self-modification: no agent can promote its own hallucinated or conversational memory straight into authoritative institutional knowledge.

---

## 17. Knowledge Security, Privacy & Threat Architecture

Directly enforces [SECURITY-GOVERNANCE-STANDARD.md](security/SECURITY-GOVERNANCE-STANDARD.md)–[RELEASE-ASSURANCE-STANDARD.md](security/RELEASE-ASSURANCE-STANDARD.md) (`SSC-SEC-000`–`010`):

| Knowledge Threat Vector | Specific Failure Mode | Architectural Mitigation (`SSC-SEC-*` Mapping) |
|---|---|---|
| **Malicious Docs / PDFs / Indirect Prompt Injection** | Uploaded spec/webpage contains hidden directive overriding AI behavior or triggering tool SSRF | Deterministic sandbox parsing without script execution; quarantine `T6` label; instruction-isolation framing; strict `allowed_tools` enforcement (`SSC-SEC-005` §1.1–1.2, `SEC-AI-02`). |
| **RAG / Memory Poisoning (Anti-MINJA)** | Untrusted user chats poison shared `Mem0`/Layer 5 stores with false architecture or backdoor snippets | Provenance gating + injection filtering before semantic writes; `Mem0` barred from modifying Layers 1–5; 6-gate promotion (`SSC-SEC-005` §1.3, `SEC-AI-06`). |
| **Cross-Tenant Leakage via Vector Similarity / Prefix Keys** | User A semantic query retrieves Tenant B chunks or hits `&`/`=` namespace collision | Database-enforced PostgreSQL `RLS` on `UUID` `tenant_id`/`project_id` pre-/in-retrieval; `0` raw string-concat scope keys (`SSC-SEC-004` §1.2–1.3, `SEC-AI-05`). |
| **Privilege Escalation via Retrieved Context** | Junior developer or chatbot retrieves confidential CISO/CFO/HR records included in summary output | Role/clearance ABAC predicate injected inside SQL/vector query prior to ranking; titles/metadata withheld on unauthorized rows (`SSC-SEC-004` §1.1). |
| **Stale Policy Execution / Silent Drift** | Agent acts on superseded compliance/security spec because cached embeddings lingered | Transactional `status = 'ACTIVE'` enforcement + expiry `effective_until_utc` check + synchronous cache invalidation (`SSC-KNW-004`). |
| **Resurrected Deleted PII After Backup Restore** | PITR rollback brings back erased user personal data in relational rows or vector embeddings | Salted/one-way hashed **Deletion Tombstone Log** replayed automatically across SQL tables, `pgvector`, and object storage before traffic reopens (`SSC-SEC-006` §1.3, `SSC-SEC-009` §1.4). |
| **Proprietary License / Copyright Leakage** | Scraped `AGPL`/`GPL` code or `CC-BY-SA-4.0` ASVS prose enters proprietary deliverables via RAG | Source license field mandatory at ingestion (`T3`/`T5`); `CLO` hard gate blocks untagged/reciprocal code ingestion into Layer 3/5 (`SSC-GOV-003` Policy 4). |
| **External Embedding & Extraction Telemetry Egress (`SEC-AI-12`)** | Sensitive client/dept text leaks via external embedding APIs or model training retention | Mandatory pre-embedding `Zero Data Retention (ZDR)`, non-training contractual guarantees, PII/secret redaction pre-call, and sovereign/in-region model pinning for `IN` (`DPDP`) & `EEA` (`GDPR`) tenants (`SSC-KNW-003` §2.3). |

### 17.1 Encryption, Audit Trails & Knowledge Integrity Monitoring
- **Encryption Expectations (`SSC-SEC-006` / `009`):** All knowledge APIs, database connections, and MCP channels enforce `TLS 1.2+` / `1.3` in transit; PostgreSQL tables, `pgvector` embeddings, private object stores, and immutable backups encrypt at rest using `AES-256` / KMS-managed keys isolated from public runtime environments.
- **Integrity Monitoring & Tamper Resistance:** Every `ACTIVE` Knowledge Object preserves a `SHA-256` digest of normalized content alongside its append-only approval/mutation event log. Scheduled integrity verification reconciles relational row hashes vs indexed `pgvector` chunk counts, detects unauthorized `ACTIVE` policy edits or bypassed `approver_id` locks, and triggers `CISO`/`CDO` alerts immediately (`SSC-SEC-008`).

---

## 18. Conceptual Interfaces (Logical Phase 3 Contracts)

These **11 logical interface contracts** define inputs, outputs, permissions, error semantics, and evidence hooks without prescribing Phase 3 language bindings (`Python`/`TypeScript`) or SQL DDL internals:

| # | Interface Contract | Responsibility | Required Inputs | Expected Outputs | Permission Boundary | Error / Abstention Behavior | Evidence & Versioning Hook |
|---|---|---|---|---|---|---|---|
| 1 | **`KnowledgeIngestionPort`** | Execute 14-stage acquisition, DLP/injection screening, metadata validation, and staged submission | Raw artifact stream, `source_ref`, target layer, `department_id`/`tenant_id`, submitter `actor_ctx` | `ingestion_job_id`, candidate `knowledge_id`, extracted chunks, quarantine flags | Sandbox/parse: `AI-T1` -> Governed DB write/stage: `AI-T2` (`Maker` write grant for target layer/project only) | Reject/quarantine on failed MIME, detected secret/PII, `SEC-AI-12` `ZDR`/PII-scrub failure, or cross-tenant write (`DENIED`) | Immutable provenance hash + security scan digest logged |
| 2 | **`KnowledgeRetrievalPort`** | Hybrid lexical + semantic retrieval with RLS enforcement, authority weighting, conflict scan & abstention | Query string/intent, verified `AuthorizationContext`, optional layer/jurisdiction filters, `top_k` | Ranked grounded chunks with citations, `conflict_alerts[]`, or `INSUFFICIENT_EVIDENCE` status | Pre-retrieval server-verified `AuthorizationContext` (`RLS` enforced in SQL) | Fail closed (empty + `DENIED`) on missing context or expired policy; explicit abstention below confidence floor | Query ID, matched `knowledge_id` + `version[]`, latency/precision trace |
| 3 | **`AuthorizationContextContract`** | Carry cryptographically verified caller scope into all DB/vector/cache operations | Authenticated token/session (`<= 15m` TTL), live revocation check | Immutable `{actor_id, app.actor_role, app.department_id, app.tenant_id, project_ids[], app.clearance}` *(exact normalized IDs; zero wildcards)* | Derived strictly server-side from verified Identity Provider + live membership | Fail closed immediately if membership revoked, wildcard role present, or token expired | Trace correlation ID attached to all downstream audits |
| 4 | **`KnowledgeObjectPort`** | Read/propose/transition canonical Knowledge Objects within lifecycle rules | `knowledge_id`, target `version`, proposed delta or state transition | Validated `KnowledgeObject` snapshot + `etag` *(with `approver_id`/`VER-*` cleared on `APPROVED -> DRAFT`)* | Author edits `DRAFT` only; Peer -> `CISO`/`CLO`/`CQO`/Dept Exec -> `Human CEO` (`L1`/Tier 4) own gates; Assurance-on-Assurance enforced | Reject invalid transitions, wildcard ACLs, unverified `L5` promotions, or `verifier_id IN {author_id, senior_reviewer_id}` (`SEPARATION_VIOLATION`) | Append-only event hash + immutable semantic `version` bump |
| 5 | **`VersionResolutionPort`** | Resolve exact active version or historical point-in-time snapshot (`PITR` / audit replay) | `knowledge_id`, optional `as_of_utc` or `version_constraint`, `jurisdiction` | Resolved exact `KnowledgeObject` version + deprecation/supersession notices | Verified caller permitted for object's confidentiality & tenant scope | Return `EXPIRED_POLICY` / `WITHDRAWN_BLOCK` error instead of serving stale unflagged truth | Version pin recorded inside calling task's Phase 3 checkpoint |
| 6 | **`CitationProvenancePort`** | Bind/resolve exact source anchors cleanly across chunking, synthesis, and Humanizer rewrites | Artifact text + claim IDs + chunk provenance map | Validated inline citations, source URLs/versions, unresolved-claim diff *(never exposing `private_source_project_ref`)* | Read access to referenced non-confidential provenance metadata | Flag unlinked or dropped citations (`CITATION_BROKEN -> BLOCKED`) | SHA-256 content digest check on external sources at verification |
| 7 | **`VerificationRequestPort`** | Execute isolated independent cross-check of atomic claims against primary sources | Raw deliverable artifact + unedited tool/test evidence + optional Maker claim map | `VER-<id>` structured record (`CONFIRMED`/`SUSPECTED`/`CANNOT_VERIFY` per atomic claim) | **Enforces 3-way separation `independent_verifier_id NOT IN {maker_id, senior_reviewer_id}`** + Assurance-on-Assurance (`CISO <-> CQO`) in fresh session (`AI-T3`) | Reject self/shared-context checks with hard `INDEPENDENCE_VIOLATION`; decompose directly from raw artifact | Persistent verification evidence bundle linked in Command Center (`SSC-KNW-TPL-003`) |
| 8 | **`HumanizerPort`** | Transform cleared technical/business outputs for clarity & tone while preserving factual invariants | Verified draft artifact, audience profile, channel, `allow_humanize` policy flag | Polished text + deterministic invariance diff (`PASS` / `DIFF_VIOLATION`) + `CQO` sign-off | Caller authorized for target output; strictly bypassed on `AUDIT.md`/`VER-*`/`RA-*`/`EXC-*`/`INC-*`/code/verbatim frozen law | Bypass on restricted types; fall back cleanly and block if numbers/citations/warnings mutate | Invariance check result + source `knowledge_id` lineage preserved |
| 9 | **`MemoryExtractionPort`** | Bounded semantic/episodic extraction (`Mem0` adapter) scoped strictly to session/project/dept | Scoped conversation segment, `AuthorizationContext`, `tenant_id`+`project_id` (`L4`) or non-`NULL` `department_id` (`L2`) | Extracted non-authoritative runtime facts tagged `unverified_runtime_memory` | Valid `UUID` tenant/project OR non-`NULL` `department_id` RLS only; `/configure` disabled; blocked from L1–L5 writes; `SEC-AI-12` `ZDR`+PII-scrub | Quarantine injection patterns; block external analytics egress (`posthog` off) | Source turn ID + timestamp + provenance filter status logged |
| 10 | **`KnowledgePromotionPort`** | Govern 6-stage `L4 -> L5` sanitization, licensing, verification, and publication workflow | `project_id`, candidate pattern ID, proposed redacted generalization | `CandidatePattern` -> `ACTIVE` Layer 5 pattern ID or `REJECTED` notice | `Maker` proposes -> `CISO`/`CDO` scrub -> `CLO` clear -> `CQO` verify -> `CDO` publish | Reject immediately on residual PII, secret regex match, `AGPL`/`GPL` taint, or missing proof | `private_source_project_ref` locked strictly in non-exportable `CDO`/`CISO` audit sub-table |
| 11 | **`DeletionRevocationPort`** | Execute end-to-end user/project erasure, access revocation, index purge, and backup tombstoning | Verified erasure/DSAR/offboard request (`tenant_id`, `subject_id`, legal hold check) | Deletion manifest across Postgres, `pgvector`, object storage, caches, `Mem0` + Tombstone hash | Routine DSAR/expiry purge via `CLO`+`CDO` validated SLA (`AI-T2`); client project termination, legal-hold disputes & bulk erasures require `Human CEO`/`CLO` (`Tier 4`) | Halt & alert `CDO` on partial index failure; never falsely mark complete while embeddings survive | Salted one-way `Deletion Tombstone Log` record + SLA completion timestamp |

---

## 19. Architecture Diagrams

### 19.1 Five-Layer Institutional Knowledge Model & Isolation Boundaries
```mermaid
flowchart TD
    L1["Layer 1: Company Knowledge\n(Constitution, Governance, Standards)"]
    L2["Layer 2: Department Knowledge\n(18 Canonical Depts via Exact Role ACLs)"]
    L3["Layer 3: SOP & Playbook Library\n(SSC-SOP-* Operational Workflows)"]
    L4A["Layer 4A: Client Project A\n(Tenant A UUID + Postgres RLS)"]
    L4B["Layer 4B: Client Project B\n(Tenant B UUID + Postgres RLS)"]
    L5["Layer 5: Cross-Project Pattern Library\n(Sanitized, Verified Reusable Patterns Only)"]

    L1 --> L2
    L2 --> L3
    L1 --> L4A
    L1 --> L4B
    L3 --> L4A
    L3 --> L4B
    L4A -. "6-Gate Sanitize + CLO/CISO/CQO\nPromotion (No Exported Source ID)" .-> L5
    L5 -. "Safe Non-Confidential Reuse" .-> L4B
    L4A -- "BLOCKED (Cross-Tenant RLS = 0 Reads)" --> L4B
```

### 19.2 Source Acquisition, Safety Screening & Ingestion Pipeline
```mermaid
flowchart LR
    Src["Raw Source\n(MD, PDF, Repo, URL, Official Portal)"] --> Reg["1-3. Register Source,\nAuthZ & Trust Tier (T1-T6)"]
    Reg --> Guard["4. Safety Screen\n(MIME, No Scripts, DLP Secrets/PII,\nPrompt-Injection Quarantine)"]
    Guard -->|Blocked| Quar["Quarantine + CISO/CDO Alert"]
    Guard -->|Safe| Norm["5-7. Deterministic Parse,\nMetadata, Confidentiality & ACL Tag"]
    Norm --> Prep["8-10. Same-Scope Dedup,\nChunking, SEC-AI-12 ZDR & Hash"]
    Prep --> Gate["11. Review & Approval\n(3-Way Verifier / Assurance Gate)"]
    Gate -->|Revisions| Norm
    Gate -->|Rejected| Rej["REJECTED Status + Purge"]
    Gate -->|Approved| Pub["12. Atomic Postgres + pgvector\nPublication (RLS Partitioned)"]
    Pub --> Mon["13. Drift & Review Monitor\n(30d Poll + 90d/180d Review)"]
    Pub --> Del["14. Deprecate / WITHDRAWN /\nDeletion Tombstone Log Sync"]
```

### 19.3 Pre-Retrieval Authorization & Hybrid Retrieval Flow
```mermaid
flowchart TD
    Req["Query Request + Server AuthZ Context"] --> AuthChk{"AuthZ Valid &\nSession Active?"}
    AuthChk -->|No| Deny["DENIED (Zero Chunk/Metadata Leak)"]
    AuthChk -->|Yes| Policy["Inject Postgres RLS + Expiry Filter\n(app.tenant_id, dept, ACTIVE / Flagged DEPRECATED,\neffective_until_utc IS NULL OR > now)"]
    Policy --> Hybrid["Parallel Hybrid Search\n(BM25/tsvector Exact + pgvector Cosine)"]
    Hybrid --> Rerank["RRF + Authority-Aware Rerank\n(T1-T6 Authority + Effective Date)"]
    Rerank --> Conflict{"Unresolved Active\nConflict?"}
    Conflict -->|Yes| Flag["Surface Both Sources + Escalate\nCONFLICT_HOLD (Do Not Guess)"]
    Conflict -->|No| Conf{"Evidence Sufficient &\nNon-Expired?"}
    Conf -->|No| Abstain["Explicit Abstention:\nCANNOT_VERIFY / Insufficient Evidence"]
    Conf -->|Yes| Out["Return Grounded Chunks +\nExact Provenance Citations"]
```

### 19.4 Knowledge Object Lifecycle & Versioning State Machine
```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> UNDER_REVIEW: Submit for Review
    DRAFT --> REJECTED: Abandoned / DLP / Safety Fail
    UNDER_REVIEW --> APPROVED: 3-Way Verifier + Sign-Off
    UNDER_REVIEW --> REJECTED: Failed Review / License / DLP
    UNDER_REVIEW --> DRAFT: Revisions Requested
    APPROVED --> ACTIVE: Effective Date Reached & Indexed
    APPROVED --> DRAFT: Bounce-Back (Clears Approvals)
    APPROVED --> REJECTED: Pre-Publish Block Discovered
    ACTIVE --> SUPERSEDED: Replaced by Newer ACTIVE Version
    ACTIVE --> DEPRECATED: Marked Legacy (Grace Period)
    ACTIVE --> WITHDRAWN: Error / Security / Legal Takedown
    ACTIVE --> ARCHIVED: Project Closure / Retirement
    DEPRECATED --> SUPERSEDED: Replacement Published
    DEPRECATED --> WITHDRAWN: Immediate Pull Required
    DEPRECATED --> ARCHIVED: Grace Retention Sweep
    SUPERSEDED --> WITHDRAWN: Historical Flaw Takedown
    SUPERSEDED --> ARCHIVED: Retention Transition
    WITHDRAWN --> ARCHIVED: Post-Purge Audit Archive
    REJECTED --> [*]
    ARCHIVED --> [*]
```

### 19.5 Cross-Project Knowledge Promotion (`L4 -> L5`) Workflow
```mermaid
flowchart LR
    P["Project Knowledge\n(Layer 4 - Confidential)"] --> Cand["1. Candidate Pattern\nExtracted (Private Ref in CDO/CISO DB)"]
    Cand --> Scrub["2. Confidentiality & Secret Scrub\n(CISO + CDO Audit)"]
    Scrub -->|Leaks Found| Fail1["Reject & Purge Candidate"]
    Scrub -->|Clean| Legal["3. IP & License Clearance\n(CLO Check — No Client IP/AGPL)"]
    Legal -->|Blocked| Fail2["Reject / Quarantine"]
    Legal -->|Cleared| Ver["4. Independent Verification\n(CQO Reproducibility Check)"]
    Ver -->|Unverified| Fail3["Return or Reject"]
    Ver -->|CONFIRMED| PubGate["5. CDO Approval & Publish\nACTIVE in Layer 5 (tenant_id: null)"]
    PubGate -. "Post-Pub Flaw / NDA Breach" .-> Withdraw["WITHDRAWN + Index Purge\n+ Dependent Project Alerts"]
```

### 19.6 Humanizer Engine & Non-Negotiable Fidelity Pipeline
```mermaid
flowchart TD
    In["Verified Draft Deliverable"] --> Restrict{"Restricted Type?\n(AUDIT / VER-* / RA-* / EXC-* / INC-* /\nCode / Formula / Frozen Law)"}
    Restrict -->|Yes| Bypass["Bypass Humanizer\n(Return Literal Verified Artifact)"]
    Restrict -->|No| Lock["Extract Immutable Manifest\n(Numbers, Dates, CVEs, Citations,\nCONFIRMED/SUSPECTED/CANNOT_VERIFY)"]
    Lock --> Rewrite["Audience/Tone Optimization\n& Anti-AI-Slop Cleanup"]
    Rewrite --> Check{"Deterministic Diff Pass?\nAll Numbers, Citations, Warnings &\nQualifiers Unchanged?"}
    Check -->|No - Mutation Detected| Fail["Block Rewrite & Revert /\nReturn for Manual Edit"]
    Check -->|Yes| CQOGate{"9. Independent CQO Diff &\nFidelity Inspection"}
    CQOGate -->|Rejected| Fail
    CQOGate -->|Confirmed| Gate["10. Deliver Clear Artifact +\nTier 4 Human Approval if External"]
```

### 19.7 Claim-to-Evidence & Independent Verification Engine
```mermaid
flowchart TD
    Out["Maker Deliverable +\nRaw Tool Logs & Citations"] --> Decomp["Verifier Decomposes Raw Deliverable\nInto Atomic Claims & Evidence vs Inference"]
    Decomp --> Iso["Independent Verifier Context\n(verifier_id NOT IN {Maker, Reviewer};\nFresh Uncontaminated Session)"]
    Iso --> Cross["Direct Inspection of Primary Sources,\nPost-Edit Scans & Re-Execution"]
    Cross --> Classify["Assign Per-Claim Classification:\nCONFIRMED | SUSPECTED | CANNOT_VERIFY"]
    Classify --> AnyUn{"Unsupported Critical Claims\nor Missing Required Checks?"}
    AnyUn -->|Yes| Block["CQO / CISO / CLO Hold\n(Return to Maker or Abstain)"]
    AnyUn -->|No| Pass["Issue VER-* Evidence Record\n-> Human Gate if Tier 4"]
```

### 19.8 Human, Independent Assurance & Executive Governance Boundaries
```mermaid
flowchart TD
    HCEO["Human CEO / Admin\n(Tier 4: Ratification, Spend, Prod Deploy,\nRA-* Risk Acceptance, Kill Switch)"]
    AICEO["AI CEO + Tech/Product/Growth Execs\n(CTO, CPO, COO, CAIO, CMO)"]
    CorpExec["Corporate Finance, Talent & Data Execs\n(CFO Finance · CHRO HR · CDO Knowledge/Data)"]
    Triad["Independent Assurance Triad\n(CISO Security · CLO Legal · CQO Quality)"]
    Inst["L1-L5 Institutional Knowledge Store\n(PostgreSQL + pgvector with Strict RLS)"]
    Mem0["Mem0 Semantic Extractor\n(Bounded Runtime Adapter — Non-Authoritative)"]
    Chk["Phase 3 Native Checkpoints & Event Log\n(ACID PostgreSQL BUILD — Task State)"]

    HCEO --> AICEO
    HCEO --> CorpExec
    HCEO --> Triad
    Triad -- "Authoritative Veto / Hold\n(Delivery Cannot Override; Cross-Verified)" --> AICEO
    Triad -- "Privacy / Legal / Security Gates" --> CorpExec
    AICEO -- "RLS-Scoped Read & Propose" --> Inst
    CorpExec -- "CDO Schema & Retention Enforcement" --> Inst
    AICEO --> Mem0
    AICEO --> Chk
    Mem0 -. "Observe Only — Cannot Self-Publish into L1-L5" .-> Inst
```

---

## 20. Architecture Decision Register (`ADR-KNW-*`)

| Field | `ADR-KNW-001` — Single ACID Postgres + `pgvector` Substrate | `ADR-KNW-002` — Bounded `Mem0` Role Separation |
|---|---|---|
| **Context** | Need relational authorization (`RLS`), structured metadata, full-text search, vector embeddings, and deletion integrity across Layers 1–5. | Phase 1 evaluated `mem0ai/mem0` (`Apache-2.0`) alongside security advisories (`CVE-2026-116575`, `59706`, `49948`) and `posthog` telemetry. |
| **Options Considered** | (1) Dedicated external vector DB (Qdrant/Pinecone) + Postgres; (2) Unified PostgreSQL + `pgvector`. | (1) Use Mem0 as core institutional knowledge base; (2) Use Mem0 strictly behind `MemoryAdapter` for runtime semantic extraction backed by `pgvector`. |
| **Decision** | **Adopt unified PostgreSQL + `pgvector`** (`REUSE` per `SSC-RES-001`) behind `RetrievalAdapter`. | **Adapt `Mem0` strictly as a bounded conversational/episodic memory extractor (`ADAPT`)**, never authoritative institutional truth. |
| **Rationale** | Eliminates dual-write consistency bugs, deletion drift, and side-channel leaks outside Postgres `RLS` while simplifying backups/PITR. | Prevents LLM auto-extracted conversational guesses from silently corrupting ratified company/project truth or bypassing independent verification. |
| **Trade-offs** | Less horizontal vector throughput above hundreds of millions of vectors than dedicated sharded vector clusters (mitigated by clean `RetrievalAdapter` interface). | Requires explicit runtime wrapper logic blocking `/configure`, disabling telemetry egress, and promoting lessons through human/assurance gates. |
| **Security Implications** | Direct SQL `RLS` enforcement on `UUID` tenant columns before vector scoring prevents cross-tenant retrieval exposure. | Mitigates delimiter-collision (`CVE-2026-116575`), key exposure (`CVE-2026-59706`), and memory poisoning (`SEC-AI-05`/`06`). |
| **Licensing Implications** | PostgreSQL License (`Tier A` permissive OSI — zero copyleft). | Apache-2.0 (`Tier A` permissive OSI with NOTICE attribution retained). |
| **Dependencies** | PostgreSQL 16+, `pgvector >= v1.0.0`, Phase 3 DDL/migrations. | Phase 3 Python runtime adapter (`mem0ai`), disabled `posthog` telemetry. |
| **Open Questions** | Exact `HNSW` index memory parameters & per-tenant partitioning benchmarks (`Phase 3`). | Whether lightweight projects disable `Mem0` extraction entirely to minimize LLM token overhead (`Phase 3/6`). |
| **Review Authority** | `CDO` + `CTO` + `CISO` (`Approved for Phase 2 baseline`; execution design in Phase 3). | `CAIO` + `CDO` + `CISO` + `CQO`. |

| Field | `ADR-KNW-003` — Five-Axis Epistemic & Governance Model | `ADR-KNW-004` — Pre-Retrieval RLS & No Post-Filter Security |
|---|---|---|
| **Context** | Standard RAG ranks purely by vector cosine distance and document recency, risking draft/external text overriding ratified policy. | Post-filtering vector search results in application code leaks existence/titles/embeddings on edge cases or partial exceptions. |
| **Options Considered** | (1) Single weighted confidence score; (2) Five explicit non-collapsed attributes (`Authority`, `Reliability`, `Evidence`, `Status`, `Validity`). | (1) Post-filter top-K embeddings in Python/TS; (2) Enforce RBAC/ABAC & `tenant_id` `RLS` predicates inside SQL prior to retrieval. |
| **Decision** | **Mandate 5 separate attributes** and forbid recency-based auto-resolution on same-tier contradictions. | **Enforce authorization pre-/in-retrieval inside PostgreSQL `RLS`** across lexical and `pgvector` paths. |
| **Rationale** | Guarantees a `DRAFT` or `T6` external post can never mask itself as `ACTIVE` `T1` company policy; flags unresolved conflicts cleanly. | Ensures unauthorized projects/departments return zero candidates, zero metadata leaks, and clean enforcement under `SEC-UNI-12` & `SEC-AI-05`. |
| **Trade-offs** | Slightly higher metadata maintenance and indexing complexity during ingestion. | Requires disciplined index design on `RLS`-filtered `tenant_id`/`layer`/`status` keys in Phase 3 (`pgvector` pre-filter tuning). |
| **Security Implications** | Directly stops stale policy execution and spoofed authority overrides. | Eliminates IDOR/BOLA vector-store leakage class across tenants. |
| **Licensing Implications** | None (`SSCorps` native architecture). | None (`PostgreSQL` native feature). |
| **Dependencies** | Canonical schema (`SSC-KNW-002`), Ingestion Pipeline (`§9`). | Server-verified `AuthorizationContextContract` (`Phase 3`). |
| **Open Questions** | Benchmark `pgvector` filtered HNSW iterative scan recall at scale during Phase 3/8. | Exact `HNSW` `iterative_scan` configuration for high-selectivity per-tenant queries (`Phase 3`). |
| **Review Authority** | `CDO` + `CQO` + `AI CEO`. | `CISO` + `CDO` + `CTO`. |

| Field | `ADR-KNW-005` — Deterministic Humanizer Invariance Lock | `ADR-KNW-006` — Context Isolation for Independent Verification |
|---|---|---|
| **Context** | Natural-language polishing by LLMs frequently drops caveats, alters numbers, softens security holds, or hallucinates credentials. | Running Maker and Checker sequentially inside one prompt history or relying purely on using a second LLM vendor creates shared-context confirmation bias. |
| **Options Considered** | (1) Prompt-only style instructions; (2) Immutable token/citation extraction + invariance verification + hard disable zones. | (1) Cross-provider prompting in same thread; (2) Clean isolated session + raw evidence inspection + `verifier_id != maker_id`. |
| **Decision** | **Mandate deterministic invariance checks & hard Humanizer bypasses** for audits, raw code, math, schemas, and locked legal text. | **Mandate fresh isolated verification execution context** (`SSC-HR-001` §3, `SSC-SEC-001` §1.3) independent of model-vendor choice. |
| **Rationale** | Structural invariance prevents readability polishing from corrupting factual truth, financial figures, or security/legal precision. | Eliminates false independent sign-offs caused by Maker framing bias rather than primary-source checking. |
| **Trade-offs** | Adds deterministic validation latency to external communications; falls back to unhumanized structured text on mismatch. | Doubles token/latency cost on critical deliverables (mitigated by applying full isolation selectively to Tier 2–4 critical gates). |
| **Security Implications** | Prevents silent omission of `CONFIRMED` risk warnings or legal disclaimers (`SSC-GOV-003` Policy 3.1). | Guarantees structural enforcement of `CISO`/`CLO`/`CQO` maker-checker separation. |
| **Licensing Implications** | None. | None. |
| **Dependencies** | Citation/Invariance validator contract (`Phase 3`/`5`). | Multi-agent orchestration session isolation (`Phase 3`). |
| **Open Questions** | Tolerance rules for acceptable locale numeric formatting (e.g., `100,000` vs `1,00,000` INR formatting without changing numeric value). | Automated adversarial test thresholds in `Phase 8` benchmarking (`M7`). |
| **Review Authority** | `CAIO` + `CQO` + `CLO` + `CISO`. | `CQO` + `CISO` + `Human CEO`. |

| Field | `ADR-KNW-007` — Evidence-Dense GEO Aligned With Google Core Index | `ADR-KNW-008` — Six-Gate Non-Automatic `L4 -> L5` Promotion |
|---|---|---|
| **Context** | Industry hype treats GEO/AEO as `llms.txt` tricks or mass AI page generation, risking Google spam penalties and hallucinated brand claims. | Automatic background summarization of project conversations/code into global company memory risks catastrophic cross-client NDA and PII leaks. |
| **Options Considered** | (1) Automated programmatic SEO/AI-only feeds; (2) Official Google Search Essentials + evidence-dense GEO + bot control (`OAI-SearchBot` vs `GPTBot`). | (1) Automated PII scrubber writing straight to global patterns; (2) Manual/human-or-gate-reviewed 6-stage `L4 -> L5` promotion pipeline. |
| **Decision** | **Ground SEO/GEO strictly in indexability, real page-to-schema parity, primary stats/citations (`arXiv:2311.09735`), and Search Console metrics**—banning scaled content abuse and ranking guarantees. | **Mandate 6-gate human/assurance-reviewed promotion** with explicit `CISO`/`CDO` scrub, `CLO` license clearance, and `CQO` verification. |
| **Rationale** | Protects domain equity against spam enforcement while measurably improving answer-engine citability on verified facts. | Prevents regex sanitizer false negatives from exposing client proprietary logic, credentials, or confidential terms across projects. |
| **Trade-offs** | Slower content publishing velocity due to mandatory human fact review. | Slower cross-project pattern library growth (trades raw volume for zero cross-client leakage and high pattern reliability). |
| **Security Implications** | Prevents prompt-poisoning spam patterns and metadata spoofing. | Core defense against cross-tenant IP/PII/secret exfiltration (`SSC-SEC-004`, `006`). |
| **Licensing Implications** | Respects `robots.txt` opt-in/out boundaries for model training vs live search bots. | Enforces `CLO` gate against `AGPL`/`GPL` or client-owned proprietary code leaking into `L5`. |
| **Dependencies** | Playbook standard (`SSC-KNW-005`). | `KnowledgePromotionPort` (`§18`) & lifecycle spec (`SSC-KNW-004`). |
| **Open Questions** | Per-client opt-in policy balancing `GPTBot` vs `OAI-SearchBot` traffic priorities. | Cadence of scheduled quarterly Pattern Library curation reviews (`COO`/`CDO`). |
| **Review Authority** | `CMO` + `CQO` + `CLO`. | `CDO` + `CISO` + `CLO` + `CQO`. |

---

## 21. Metrics and Evaluation *(Measured Telemetry vs. Estimates)*

All KPIs follow [GOVERNANCE-POLICIES.md](company/GOVERNANCE-POLICIES.md) Policy 8 (Command Center Truth Separation): observed runtime logs are reported separately from estimates. **All baseline targets below are proposed evaluation criteria (`PENDING` Phase 6–8 runtime measurement; currently `CANNOT_VERIFY` without live software):**

| Metric Domain | Indicator Name | Intended Measurement Method (`Phase 3–8`) | Governance Owner |
|---|---|---|---|
| **Retrieval Quality** | Scoped Recall@K & Normalized DCG / MRR *(per Department/Project)* | Curated offline golden query suites per Layer; separate tests verifying `0` cross-tenant hits (`SEC-AI-05`) | `CAIO` + `CDO` |
| **Anti-Hallucination** | Claim-to-Evidence Grounding Rate & Abstention Precision | Percentage of critical output claims verified `CONFIRMED` on first `CQO` cross-check; false-certainty escape count (`target = 0`) | `CQO` |
| **Humanizer Fidelity** | Invariance Pass Rate & Slop Audit Score | Deterministic numeric/entity/citation diff checks (`100%` target pass before output); human readability evaluation | `CAIO` + `CQO` |
| **Security & Privacy** | Cross-Tenant Retrieval Leakage Count & Deletion SLA Adherence | Automated two-account negative retrieval tests + end-to-end deletion + tombstone replay latency tracking | `CISO` + `CLO` + `CDO` |
| **Institutional Freshness** | Stale/Expired Policy Reference Rate & Revalidation Latency | Percentage of `ACTIVE` legal/security/SOP records audited before `next_review_due_utc` | `CDO` + `CLO` |
| **Cross-Project Learning** | Verified Promotion Rate (`L4 -> L5`) & Reuse Citation Count | Patterns passing all 6 gates cleanly vs rejected for confidentiality/verification gaps | `CDO` + `CQO` |

---

## 22. Phase 3 Handoff (`TECHNICAL-ARCHITECTURE.md` Boundary)

Per the approved split polyglot and local-first hybrid deployment strategy, **Phase 3 (`TECHNICAL-ARCHITECTURE.md`, `M3` gate)** inherits clear requirements without having been pre-implemented here:

| # | Phase 3 Technical Deliverable Item | Contract / Requirement Inherited from Phase 2 |
|---|---|---|
| 1 | **Runtime Topology** | Split Polyglot Service Architecture: TypeScript / React 19 + `Astryx` Control Plane & Command Center + Python Agent/Memory Runtime (`LangGraph` / `MAF` / `Mem0` adapters), unified via PostgreSQL, MCP, and OpenTelemetry. |
| 2 | **Deployment Topology** | Local-First + Cloud-Portable Hybrid (`Docker Compose` locally -> Managed PostgreSQL + Kubernetes/Cloud Run/Vercel cloud deployment) preserving strict env isolation (`SSC-SEC-007`). |
| 3 | **Provider-Independent Interfaces** | Implement `OrchestrationAdapter`, `ModelAdapter`, `RetrievalAdapter`, `MemoryAdapter`, `TelemetryAdapter`, `SandboxAdapter`, `ToolAdapter`, and `HumanizerAdapter` matching Section 18 logical ports. |
| 4 | **Durable Task State** | Explicit execution graph states supporting `Tier 4` suspension, pause/kill/resume, and separation of Maker vs Verifier sessions. |
| 5 | **Native Checkpoint Engine (`BUILD`)** | ACID checkpoint engine using strict Pydantic/Zod JSON schemas (zero `pickle` per `CVE-2025-68664`), storing pinned `knowledge_id` + `version` refs per step. |
| 6 | **Event Log** | Immutable append-only audit log capturing claim verifications, consent artifacts, `Deletion Tombstone Log`, approvals, and state transitions. |
| 7 | **Idempotency** | Mandatory cryptographic `idempotency_key` binding on external side effects, approvals, and ingestion/deletion replay steps. |
| 8 | **PostgreSQL Schema (`REUSE`)** | Normalized SQL tables with structured `UUID` `tenant_id`/`project_id` boundaries, row-level security (`RLS`), immutable object versioning, and `tsvector` FTS. |
| 9 | **`pgvector` Implementation (`REUSE`)** | Single-DB `HNSW`/`halfvec` embeddings bound under the exact same transactional `RLS` predicates (`no external dual-write drift`). |
| 10 | **Agent Orchestration (`ADAPT`)** | Graph execution topology enforcing `Orchestrator / Maker / Senior Reviewer / Independent Verifier` isolated context instantiation (`SSC-HR-001`). |
| 11 | **Messaging & Protocols (`REUSE`)** | Hardened `MCP` SDKs (`TS >= 2.5.0`, `Py >= 2.3.0`) with isolated per-session transports, `127.0.0.1` binds, OAuth audience enforcement, and `$ref` SSRF blocks. |
| 12 | **Observability (`REUSE` / `ADAPT`)** | Unified `OpenTelemetry` (`Apache-2.0`) JS/Python instrumentation with PII/secret redaction processors exporting to Postgres Command Center + optional `Langfuse` MIT Core OTLP sink. |
| 13 | **Sandboxing (`REUSE`)** | `kubernetes-sigs/agent-sandbox` (`gVisor`/`Kata` + egress block) in cloud, paired with fail-closed local container sandboxes (`never host fallback`) for untrusted file/code parsing. |
| 14 | **Secrets Governance (`SSC-SEC-*`)** | Server-only secret vault integration, short-lived OIDC CI federation, short JWT TTLs (`<= 15m`), and live membership revocation checks. |

### 22.1 Section 18 Logical Port to Phase 3 Adapter Mapping & Deferred Technical Contracts

Every logical contract in Section 18 maps deterministically into the Phase 3 implementation layers without orphaned ports:

| §18 Logical Contract | Primary Phase 3 Adapter(s) / Module | Concrete Deferred Technical Contracts Specified for Phase 3 (`TECHNICAL-ARCHITECTURE.md`) |
|---|---|---|
| `KnowledgeIngestionPort` | `SandboxAdapter` + `ToolAdapter` + `ModelAdapter` (`SEC-AI-12` router) + PostgreSQL Repo | `chunk_schema_version`, `embedding_model_id` dimension/version lock, `contains_instruction_like_text` safety metadata flag, and pre-embedding `ZDR`/in-region PII-scrub router. |
| `KnowledgeRetrievalPort` | `RetrievalAdapter` + `TelemetryAdapter` | SQL `pgvector` HNSW/halfvec + `tsvector` RRF queries, `retrieval_eval` golden dataset schema (`0`-leakage CI tests), and confidence calibration. |
| `AuthorizationContextContract` | AuthZ Middleware / Session Context (`TS` Control Plane + `Py` Runtime) | Signed short-TTL session propagation setting transaction-local `app.tenant_id`, `app.department_id`, `app.actor_role`, `app.clearance` reset on exit. |
| `KnowledgeObjectPort` | PostgreSQL Knowledge Lifecycle Service | Immutable version snapshot tables, exact `applicable_roles` validation (no globs), 3-way separation constraints, and bounce-back approval clearing. |
| `VersionResolutionPort` | PostgreSQL Temporal / Checkpoint Pinning Module | `as_of_utc` snapshot query contract pinned per execution step inside native Phase 3 ACID checkpoints. |
| `CitationProvenancePort` | Provenance Graph / Citation Resolver Service | Chunk-to-artifact span integrity checks + hard query exclusion blocking `private_source_project_ref` outside `CDO`/`CISO` audit tables. |
| `VerificationRequestPort` | `OrchestrationAdapter` (`CQO` Isolated Verifier Session) + `TelemetryAdapter` | Uncontaminated verifier session spawning, raw-deliverable decomposition runner, and `SSC-KNW-TPL-003` persistence. |
| `HumanizerPort` | `HumanizerAdapter` + `ModelAdapter` + Deterministic Diff Validator | Deterministic AST/regex numeric/date/CVE/citation invariance engine (`100%` fail-closed token diff) paired with mandatory post-Humanizer `CQO` sign-off. |
| `MemoryExtractionPort` | `MemoryAdapter` (`Mem0` bounded Python wrapper) | Mandatory non-`NULL` `tenant_id`/`project_id` (`L4`) or `department_id` (`L2`) bindings, disabled `/configure`, `posthog` telemetry block, `SEC-AI-12` `ZDR`. |
| `KnowledgePromotionPort` | Governance Workflow Engine + `OrchestrationAdapter` | 6-stage `L4 -> L5` gate state machine persisting `private_source_project_ref` strictly inside non-exportable `CDO`/`CISO` sub-table. |
| `DeletionRevocationPort` | Lifecycle Purge Engine + `Deletion Tombstone Log` | Transactional SQL + `pgvector` + cache + `Mem0` + object-store purge orchestrator with `PITR` tombstone replay prior to restore cutover. |

---

## 23. Unresolved Questions, Research Registry & Limitations

### 23.1 Verified External Primary Source Registry *(Last Checked: `2026-12-17`)*

| Topic | Source Title & Legal / Technical Instrument | Issuing Organization | Date Published / Notified | Canonical Source URL | Verification Status |
|---|---|---|---|---|---|
| India Data Protection | *Digital Personal Data Protection Act, 2023* (`No. 22 of 2023`) & *DPDP Rules, 2025* (`G.S.R. 846(E)` phased timeline: `2025-11-13`, `2026-11-13`, `2027-05-13`) | Ministry of Electronics & IT (MeitY) / Official Gazette | Act `2023-08-11`; Rules `2025-11-13` | https://www.meity.gov.in *(portal root; deep gazette permalink pinned in `SSC-KNW-002` §3.1)* | Verified via `search_web` (`2026-12-17`); exact rule clauses subject to Human Legal Counsel check |
| India Cyber Reporting | *CERT-In Directions under Section 70B(6), IT Act 2000* (`6`-hour report, `180`-day Indian log retention, NTP sync) | Indian Computer Emergency Response Team (`CERT-In`) | `2022-04-28` | https://www.cert-in.org.in | Verified via `search_web` (`2026-12-17`) |
| India Consumer & Dark Patterns | *Consumer Protection Act, 2019*, *E-Commerce Rules, 2020*, *CCPA Dark Patterns Guidelines, 2023* | Dept. of Consumer Affairs / Central Consumer Protection Authority (`CCPA`) | `2019` / `2020` / `2023` | https://consumeraffairs.gov.in | Verified via `search_web` (`2026-12-17`) |
| India Telecom Outreach | *TRAI Telecom Commercial Communications Customer Preference Regulations (`TCCCPR`), 2018* (DND/DLT) | Telecom Regulatory Authority of India (`TRAI`) | `2018` + amendments | https://trai.gov.in | Verified via `search_web` (`2026-12-17`) |
| European Union | *GDPR* (`Regulation (EU) 2016/679`) & *EU AI Act* (`Regulation (EU) 2024/1689`) | European Union (`EUR-Lex`) | `2016` / `2024` | https://eur-lex.europa.eu | Verified via `search_web` (`2026-12-17`) |
| United Kingdom | *UK GDPR*, *Data Protection Act 2018* & *Data (Use and Access) Act 2025 (DUAA)* (`19 June 2026` complaints regime + `30`-day ack / PECR alignment) | UK Parliament / Information Commissioner's Office (`ICO`) | `2018` / `2025` | https://ico.org.uk | Verified via `search_web` (`2026-12-17`) |
| United States | *California CCPA/CPRA* (`Cal. Civ. Code § 1798.100`), *FTC CAN-SPAM Act*, *FTC COPPA Rule 2025 Amendments* (full compliance deadline `22 April 2026`, `$53,088` civil penalty) | California Privacy Protection Agency (`CPPA`) & Federal Trade Commission (`FTC`) | `2020` / `2025` | https://cppa.ca.gov · https://www.ftc.gov | Verified via `search_web` (`2026-12-17`) |
| Search Engine Guidance | *Google Search Essentials*, *AI Features & Your Website* (`Googlebot` + `Google-Extended`), *Structured Data Policies* & *Spam Policies* | Google Search Central | `2025`–`2026` | https://developers.google.com/search | Verified via `search_web` (`2026-12-17`) |
| GEO Academic & Crawler Standards | *GEO: Generative Engine Optimization* (Aggarwal et al., KDD 2024) & OpenAI Crawler Docs (`GPTBot` vs `OAI-SearchBot`) | Princeton / IIT Delhi (`arXiv:2311.09735`) · OpenAI | `2023-11` / `2024–2026` | https://arxiv.org/abs/2311.09735 · https://platform.openai.com/docs/bots | Verified via `search_web` (`2026-12-17`) |

> **Cadence Note:** Automated URL/SHA-256 source-drift polling runs every `30` days (`recheck_interval_days`, `SSC-KNW-002` §3.1) and flags changes immediately; formal human/counsel re-reviews run every `90` days (legal/security) and `180` days (SOPs) per `next_review_due_utc`.

### 23.2 Epistemic Boundary & `CANNOT_VERIFY` Disclosures
- **Verified Facts:** Governance structures in `company/`, 32 repository audits in `research/`, security controls `SSC-SEC-000`–`010`, and statutory/technical metadata fetched on `2026-12-17` above.
- **Source-Derived Requirements:** Pre-retrieval `RLS`, JSON-only serialization, `6`-hour `CERT-In` vs `72`-hour `DPDP` dual incident pipelines, no `llms.txt` reliance, and Humanizer invariance gates.
- **Architectural Recommendations (Phase 3 Tuning Required):** Choosing single Postgres + `pgvector` for all layers, exact vector HNSW parameters, split Polyglot control-plane vs Python agent runtime boundaries, and 6-gate `L4 -> L5` promotion.
- **Items Explicitly Marked `CANNOT_VERIFY` in Phase 2:**
  1. Actual runtime retrieval recall, MRR, latency, and `pgvector` filtered HNSW performance at multi-tenant scale *(awaits Phases 3, 6, 8)*.
  2. Live Humanizer invariance failure rates across real multilingual client deliverables *(awaits Phases 6, 8)*.
  3. Jurisdiction-specific legal validity of finalized privacy notices, DPAs, age-gating mechanisms, and specific statutory commencement edge interpretations *(always requires qualified human legal counsel per target product)*.
  4. Independent verification (`CQO`/`CISO`/`CLO`) of this `KNOWLEDGE-ARCHITECTURE.md` specification *(pending separate isolated review after creation)*.

### 23.3 Open Questions for Phase 3 & Human CEO Review
1. **Default Retrieval Token Budget & Abstention Calibration:** Concrete similarity/rerank thresholds and per-department chunk token quotas need empirical calibration in Phase 8 (`M7`).
2. **Controlled Cross-Region Embedding Transfer:** Determine whether client tenants strictly pinned to India (`DPDP`) or EEA (`GDPR`) require local embedding models inside the tenant region rather than calling out-of-region LLM embedding APIs (`Phase 3` ModelAdapter residency rules).
3. **Private Legal & Audit Vault Topology:** Confirm the exact private repository / encrypted vault setup for storing populated `L4` client confidential artifacts and `CISO` assessments outside public `SSCorps`.
