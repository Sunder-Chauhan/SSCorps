# SSCorps — Phase 1 Research & Evaluation Index

**Document ID:** SSC-RES-000  
**Phase:** Phase 1 — Deep GitHub & Open-Source Intelligence *(Merged to `main` via [PR #1](https://github.com/Sunder-Chauhan/SSCorps/pull/1) — `00b46e8`)*  
**Owner:** Research & OSINT Department (`CTO` + `CQO` + `CLO` + `CISO` oversight)  

---

## 1. Phase 1 Deliverables

- **Master Synthesis:** [OPEN-SOURCE-RESEARCH-REPORT.md](OPEN-SOURCE-RESEARCH-REPORT.md) (`SSC-RES-001`)
- **Legal & Risk Matrix:** [LICENSE-AND-RISK-MATRIX.md](LICENSE-AND-RISK-MATRIX.md) (`SSC-RES-002`)

### Individual Category Audit Cards (`research/audits/`)
1. [01 — Agent Orchestration](audits/01-agent-orchestration.md) (`LangGraph`, `CrewAI`, `Microsoft Agent Framework`, `AutoGPT`)
2. [02 — Memory & Persistence](audits/02-memory-and-persistence.md) (`Mem0`, `pgvector`, PostgreSQL Checkpointing & Event Sourcing)
3. [03 — Observability & Evaluation](audits/03-observability-and-evals.md) (`Langfuse`, `OpenTelemetry JS`, `OpenTelemetry Python`)
4. [04 — Security, Sandboxing & DevSecOps](audits/04-security-and-sandboxing.md) (`OWASP ASVS`, `Kubernetes Agent Sandbox`, `Semgrep`, `Gitleaks`, `Trivy`, plus *Pre-Launch Security Audit v2.0* reference assessment)
5. [05 — Skills & Protocol Integrations](audits/05-skills-and-protocols.md) (`Anthropic Skills`, `MCP Spec`, `MCP TypeScript SDK`, `MCP Python SDK`)
6. [06 — Design Intelligence, UI Craft & Code Quality](audits/06-design-and-code-quality.md) (`Mobbin MCP`, `21st.dev`, `Astryx`, `Hairline`, `Hallmark`, `Unslop`, `Knip`, `jscpd`, `Madge`, `Rollup/Vite Visualizer`, `React Scan`)
7. [07 — Business Operations (Sales & Support)](audits/07-business-operations.md) (`Sellbird`, `Helpy`, `FreeITSM`)

---

## 2. Standard 12-Point Audit Card Schema & Canonical Decision Taxonomy

Every evaluated repository is audited against twelve verifiable criteria:
1. Repository & Official Documentation URL
2. Original Owner / Organization & Release History
3. Current Maintenance Activity & Bus Factor
4. Architecture & Technology Stack
5. Core Features & Known Limitations
6. Code Quality & Automated Test Coverage
7. Dependencies & External Requirements
8. License & Commercial Redistribution Conditions *(distinguishing Source Code, Hosted Services, and Commercial Integration)*
9. Security Advisories, Vulnerability History & Sandbox Posture
10. Open/Closed Issues & Community Health
11. Historical Evolution (Git commit/tag evolution + archive references where queried)
12. Canonical SSCorps Decision (`CONSTITUTION.md` §11): **`REUSE`** | **`ADAPT`** | **`BUILD`** | **`REJECT`**

*(Zero third-party runtime packages or dependencies are installed or committed inside the `SSCorps` repository. Host-workstation IDE plugins referenced in audit cards reside strictly in the user's global workstation profile outside `SSCorps`.)*
