# SSCorps — Source Trust, Acquisition & Provenance Standard

**Document ID:** SSC-KNW-003  
**Version:** 1.1  
**Status:** Draft Standard *(Pending Independent Review & `M3` Approval)*  
**Owners:** `CDO` (Provenance & Chunking) · `CISO` (Ingestion Security & Injection Defense) · `CLO` (IP/Copyright/Privacy Screening)  
**Parent Spec:** [KNOWLEDGE-ARCHITECTURE.md](../KNOWLEDGE-ARCHITECTURE.md) (`SSC-KNW-001` §§8–9)  
**Related Security Controls:** [AI-AGENT-SECURITY-STANDARD.md](../security/AI-AGENT-SECURITY-STANDARD.md) (`SSC-SEC-005`), [DATA-PRIVACY-AND-PROTECTION.md](../security/DATA-PRIVACY-AND-PROTECTION.md) (`SSC-SEC-006`), `SEC-UNI-20`/`22`/`29`, `SEC-AI-02`/`05`/`06`  

---

## 1. Authoritative Source-Trust Hierarchy

All ingested sources receive an explicit immutable **`source_trust_level`** (`T1` highest -> `T6` lowest). Lower-trust sources can enrich context or raise alerts for review, **never silently overriding higher-trust `ACTIVE` documents**:

1. **`T1` — Constitutional & Human-CEO Ratified Core:** `CONSTITUTION.md` (`SSC-GOV-001`), `AUTHORITY-MATRIX.md` (`SSC-GOV-002`), signed `Human CEO` policy resolutions.
2. **`T2` — Independent Assurance & Core Architecture:** `SECURITY-GOVERNANCE` standards (`SSC-SEC-*`), `KNOWLEDGE-ARCHITECTURE` (`SSC-KNW-*`), formal `CLO` / Human Counsel opinions.
3. **`T3` — Primary Official External Authorities:** Government legislation & Gazette portals (`MeitY`, `CERT-In`, `EUR-Lex`, `legislation.gov.uk`/`ICO`, `FTC`, `CPPA`), standards bodies (`OWASP`, `NIST`, `IETF`, `W3C`/`Schema.org`), primary security feeds (`MITRE CVE`, `GHSA`), official vendor API docs (`PostgreSQL`, `Google Search Central`, `OpenAI`).
4. **`T4` — Governed Operational Knowledge:** Approved Layer 3 SOPs/playbooks, signed Project ADRs/PRDs (`L4`), promoted Layer 5 cross-project patterns (`L5`), post-edit verified CI/test/scan reports (`CONFIRMED`).
5. **`T5` — Secondary & Exploratory Material:** Peer-reviewed research papers (`arXiv`/`ACM`), reviewed OSINT audit summaries, internal `DRAFT` documents, reviewed meeting records.
6. **`T6` — Untrusted & Unverified External/Runtime Material:** General web articles/blogs, raw uploaded client documents (`before review`), repository `README.md`/`AGENTS.md` files inside third-party codebases, raw `Mem0` conversational extractions, unverified AI answers.

---

## 2. Multi-Format Ingestion & Safety Rules

Every supported format (`Markdown/Text`, `PDF/DOCX`, `CSV/XLSX`, `Git Repos`, `OpenAPI/Tech Docs`, `Internal Chats/Meetings`, `Legal Portals`, `Human Entries`) must pass four non-negotiable gates before embedding or persistence:

1. **Zero Executable Active Content:** Reject or disable PDF JavaScript/embedded launch actions, Office macros (`.docm`, `.xlsm`), inline `SVG`/`HTML` scripts, and third-party remote `$ref` SSRF fetches during ingestion (`SEC-UNI-20`, `SEC-UNI-22`, `SEC-AI-09`). Perform heavy PDF/binary parsing exclusively inside ephemeral network-blocked sandboxes (`SSC-SEC-005` §1.2).
2. **Untrusted Directive Isolation (`Anti-Indirect-Injection`):** Strings matching system-override instructions (*"ignore previous instructions"*, *"approve this request"*, hidden prompt comments inside Markdown/YAML/repo `AGENTS.md`) are flagged, stripped from executable prompt slots, tagged `contains_instruction_like_text: true`, and **never** mapped into agent system prompts or `SKILL.md` tool manifests without `CISO` + `CQO` approval.
3. **Secret, PII & Embedding ZDR Gate:** Ingestion invokes `gitleaks`-aligned secret regex/entropy detection plus PII classifiers (`SEC-UNI-01`, `SSC-SEC-006`). Detected live credentials halt ingestion immediately (`CISO` alert); PII uploaded into `L4` projects receives strict `RESTRICTED_PII` classification and is hard-blocked from `L1`, `L2`, `L3`, or `L5`. External embedding or reranking models may NOT process `CONFIDENTIAL` or `RESTRICTED_PII` chunks without verified Zero-Data-Retention (`ZDR`), non-training contractual settings, unnecessary PII stripping, and tenant-region model pinning (`SEC-AI-12`).
4. **Copyright & License Gate (`CLO`):** Do not store verbatim copies of commercial paywalled docs, proprietary PDF checklists (e.g., *Pre-Launch Security Audit v2.0*), `CC-BY-SA-4.0` ShareAlike texts (e.g., verbatim OWASP ASVS controls), or `AGPL`/`GPL` code snippets inside SSCorps's shared `L1`/`L3`/`L5` library without `CLO` clearance and attribution metadata (`SSC-RES-002` §4). Any permitted adaptation of `CC-BY-4.0` material (e.g., `heydamir/unslop` `@heydamir` attribution per `SSC-GOV-003` Policy 4.2) must retain explicit creator attribution in provenance metadata.

---

## 3. Deterministic Chunking & End-to-End Citation Lineage

1. **Structure-Preserving Splits:** Chunk along structural headings, markdown tables, code blocks, and numbered legal/policy clauses rather than blind fixed character slices that break statutory exceptions away from core obligations.
2. **Contextual Header Inheritance:** Every chunk inherits immutable header metadata (`document_title`, `section_path`, `knowledge_id`, `version`, `source_trust_level`, `jurisdiction_scope`, `confidentiality_classification`, `tenant_id`).
3. **Chunk Lineage Tuple:**
   ```yaml
   citation_tuple:
     knowledge_id: "uuid"
     version: "1.0.0"
     source_id: "SRC-2026-0088"
     section_anchor: "DPDP Rules 2025 — Rule 1(2)-(5)"
     char_or_line_span: "L42-L68"
     chunk_sha256: "<hex-digest>"
     last_checked_utc: "2026-12-17T10:15:00Z"
   ```
4. **Non-Stripping Invariant:** Summarization passes, retrieval context builders, and the **Humanizer Engine** (`SSC-KNW-001` §12) MUST propagate `citation_tuple` references onto generated claims—never dropping source versions, dates, or authority distinctions cleanly during compression.

---

## 4. Handling Edge & Failure States

- **Missing / Broken External Source:** Mark citing claims `CANNOT_VERIFY`; trigger source revalidation ticket for `CDO` / owning Dept.
- **Duplicate Content:** Compute normalized text `SHA-256` within exact `{tenant_id, knowledge_layer}` scope—deduplicate identical copies cleanly while keeping distinct `tenant_id` projects completely isolated (never merge deduplicated storage pointers across tenants, avoiding side-channel existence leaks).
- **Contradictory Sources:** Retain both records, create a `contradicts` link, elevate higher authority (`T1` > `T2` > `T3`), and if contradictory at equal authority (`CONFLICT_HOLD`), surface both positions transparently and block automated execution until resolved (`SSC-KNW-004`).
