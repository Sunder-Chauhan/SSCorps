# SSCorps — Knowledge & Intelligence Standards Library

**Document ID:** SSC-KNW-000  
**Version:** 1.1  
**Status:** Approved Architecture Specification *(Merged via PR #3 `84220f7`; Human CEO `M3` approval 2026-12-18 (`SSC-VAL-M3-001`), D1)*  
**Owners:** `CDO` (Institutional Memory & Schema) · `CAIO` (Retrieval, Humanizer & Evals) · `CLO` (Legal Registry) · `CQO` (Verification Standards)  
**Master Architecture:** [KNOWLEDGE-ARCHITECTURE.md](../KNOWLEDGE-ARCHITECTURE.md) (`SSC-KNW-001`)  
**Governing Policies:** [CONSTITUTION.md](../company/CONSTITUTION.md) (`SSC-GOV-001` §§10, 12, 14, 16, 17), [AUTHORITY-MATRIX.md](../company/AUTHORITY-MATRIX.md) (`SSC-GOV-002`), [security/README.md](../security/README.md) (`SSC-SEC-000`–`010`)  

---

## 1. Purpose

This directory contains operational schemas, provenance governance rules, lifecycle workflows, SEO/GEO playbook standards, jurisdiction-indexed legal matrices, and reusable knowledge templates supporting [KNOWLEDGE-ARCHITECTURE.md](../KNOWLEDGE-ARCHITECTURE.md) (`SSC-KNW-001`).

---

## 2. Document Registry

### Master & Operational Standards
| ID | Document | Scope & Operational Value | Primary Owner |
|---|---|---|---|
| `SSC-KNW-001` | [KNOWLEDGE-ARCHITECTURE.md](../KNOWLEDGE-ARCHITECTURE.md) | Master 5-layer knowledge model, retrieval, Humanizer, verification, conceptual interfaces, diagrams & ADRs | `CDO` + `CAIO` |
| `SSC-KNW-002` | [KNOWLEDGE-OBJECT-SCHEMA.md](KNOWLEDGE-OBJECT-SCHEMA.md) | Canonical 26-field Knowledge Object YAML/JSON model, 5 epistemic/authority axes, 9 states & source registry schema | `CDO` |
| `SSC-KNW-003` | [SOURCE-AND-PROVENANCE-STANDARD.md](SOURCE-AND-PROVENANCE-STANDARD.md) | Trust hierarchy (`T1`–`T6`), multi-format acquisition rules, injection screening, citation lineage & copyright gates | `CDO` + `CISO` + `CLO` |
| `SSC-KNW-004` | [KNOWLEDGE-LIFECYCLE.md](KNOWLEDGE-LIFECYCLE.md) | State transitions, conflict escalation, `L4 -> L5` promotion/rejection/withdrawal SOPs, 9-stage learning loop & deletion sync | `CDO` + `CQO` |
| `SSC-KNW-005` | [SEO-GEO-PLAYBOOK-STANDARD.md](SEO-GEO-PLAYBOOK-STANDARD.md) | Reusable SEO + GEO baseline & 8 domain playbook patterns anchored in Google Search Central & primary GEO research | `CMO` + `CQO` |
| `SSC-KNW-006` | [LEGAL-KNOWLEDGE-GOVERNANCE.md](LEGAL-KNOWLEDGE-GOVERNANCE.md) | Jurisdiction registry, India-first (`DPDP 2023/2025`, `CERT-In`, `TRAI`, `CCPA`), `EU`/`UK`/`US` matrices & 12 counsel-gated templates | `CLO` + Human Counsel |

### Reusable Knowledge Templates (`knowledge/templates/`)
| ID | Template | Usage |
|---|---|---|
| `SSC-KNW-TPL-001` | [KNOWLEDGE-RECORD-TEMPLATE.md](templates/KNOWLEDGE-RECORD-TEMPLATE.md) | Authoring Company (`L1`), Department (`L2`), Project (`L4`), and Candidate Pattern (`L5`) entries |
| `SSC-KNW-TPL-002` | [PLAYBOOK-TEMPLATE.md](templates/PLAYBOOK-TEMPLATE.md) | Department SOP & Playbook template (`L3`, `anthropics/skills` `SKILL.md`-compatible progressive header) |
| `SSC-KNW-TPL-003` | [CLAIM-VERIFICATION-TEMPLATE.md](templates/CLAIM-VERIFICATION-TEMPLATE.md) | Atomic Claim-to-Evidence independent verifier artifact (`CONFIRMED` / `SUSPECTED` / `CANNOT_VERIFY` + Abstention) |
| `SSC-KNW-TPL-004` | [ARCHITECTURE-DECISION-RECORD.md](templates/ARCHITECTURE-DECISION-RECORD.md) | Standardized Architecture & Knowledge Decision Record (implementing `SSC-KNW-001` §20) |

---

## 3. Core Invariants Across All `knowledge/` Documents

1. **Public Repo Hygiene:** Populated client `L4` knowledge objects, NDA specs, private risk audits (`AUDIT.md`), and customer PII belong exclusively in isolated project vaults / private repositories—never committed to public `SSCorps` (`.gitignore` enforced per `SSC-SEC-001` §2.2).
2. **Evidence & Separation:** Maker AI employees never approve their own knowledge records, promotions, or legal templates (`SSC-GOV-003` Policy 2.1).
3. **No Premature Phase 3 Coupling:** Schemas here define logical entities and governance contracts; concrete PostgreSQL DDL, SQL migrations, Python/TS adapters, and runtime services are executed in **Phase 3 (`TECHNICAL-ARCHITECTURE.md`)** and **Phase 5+**.
