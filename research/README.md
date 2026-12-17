# SSCorps — Phase 1 Research & Evaluation Guide

**Document ID:** SSC-RES-000  
**Phase:** Phase 1 — Deep GitHub & Open-Source Intelligence *(Queued Next)*  
**Owner:** Research & OSINT Department (`CTO` + `CQO` + `CLO` oversight)  

---

## 1. Research Objective

Before writing SSCorps runtime code or selecting third-party dependencies, Phase 1 conducts evidence-backed source audits of existing open-source projects, standards, and historical archives. No repository is adopted based on star count or marketing claims alone.

---

## 2. Standard 12-Point Audit Card Schema

Every evaluated project must produce a documented audit card covering:

1. **Repository & Official Documentation URL**
2. **Original Owner / Organization & Release History**
3. **Current Maintenance Activity & Bus Factor**
4. **Architecture & Technology Stack**
5. **Core Features & Known Limitations**
6. **Code Quality & Automated Test Coverage**
7. **Dependencies & External Requirements**
8. **License & Commercial Redistribution Conditions** (`MIT`/`Apache` vs `GPL`/`AGPL`)
9. **Security Advisories, Vulnerability History & Sandbox Posture**
10. **Open/Closed Issues & Community Health**
11. **Historical Evolution** (Git commit/tag evolution + Internet Archive Wayback references where applicable)
12. **SSCorps Decision & Integration Role:** **`REUSE`** | **`ADAPT`** | **`BUILD`** | **`REJECT`**

---

## 3. Initial Primary Audit Shortlist (10–15 Core Candidates)

| Category | Candidate Projects | Primary Evaluation Focus |
|---|---|---|
| **Agent Orchestration** | `langchain-ai/langgraph`, `crewAIInc/crewAI`, `microsoft/agent-framework`, `Significant-Gravitas/AutoGPT` | Stateful graphs, checkpoints, hierarchical delegation, human-in-the-loop |
| **Observability & Evals** | `langfuse/langfuse` | Execution tracing, token/cost telemetry, eval pipelines, self-hosting |
| **Institutional Memory** | `mem0ai/mem0`, PostgreSQL + `pgvector` patterns | Cross-session memory, tenant isolation, checkpoint persistence vs. semantic recall |
| **Skills & Standards** | `anthropics/skills`, Agent Skills ecosystem | Modular skill definitions, portability across IDEs/agents |
| **Security & Sandboxing** | `OWASP/ASVS`, `kubernetes-sigs/agent-sandbox` | Testable security controls, isolated stateful agent execution |
| **Design & UI Craft** | Mobbin MCP, 21st.dev MCP/CLI, Astryx, Hairline, Unslop, Hallmark | Licenses, design workflow integration, token/component compatibility |
| **Marketing & Sales** | `ethanplusai/sellbird` | Lead/outreach workflows, AGPL-3.0 legal isolation options, human send gates |
| **Customer Operations** | `helpyio/helpy`, `edmozley/freeitsm` | Ticketing, knowledge base, SLA/ITSM workflows |

*(Expanded to 50–100 repositories selectively where primary candidates expose gaps.)*
