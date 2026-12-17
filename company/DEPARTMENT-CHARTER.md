# SSCorps — Department Charters

**Document ID:** SSC-ORG-003  
**Version:** 1.1  
**Governing Charter:** [CONSTITUTION.md](CONSTITUTION.md) (`SSC-GOV-001`)  

This charter defines all eighteen constitutional departments established under Section 7 of `SSC-GOV-001`, including their mandates, internal specialist roles, entry/exit gates, audited/candidate toolchains (`SSC-RES-001`), and cross-department handoffs.

---

## 1. Executive Management
- **Executive Owner:** AI CEO (Accountable to Human CEO).
- **Mandate:** Program orchestration, strategic decomposition, cross-executive conflict resolution, Command Center reporting, and Human CEO escalation management.
- **Specialist Roles:** Chief of Staff AI, Program Coordinator, Portfolio Dependency Analyst.
- **Entry/Exit Gate:** Entry = Human CEO objective; Exit = Approved multi-department execution plan with assigned owners, budgets, and risk register.

## 2. Research & Open-Source Intelligence (OSINT)
- **Executive Owner:** CTO (Cross-checked by CQO).
- **Mandate:** Discover, source-audit, and benchmark existing GitHub repositories, historical commits/archives (Git history & Internet Archive Wayback Machine), academic/industry standards, and competitor landscapes before building custom solutions.
- **Specialist Roles:** OSS Code Auditor, License & Dependency Researcher, Archive & Evolution Analyst, Market/Tech Intelligence Researcher.
- **Outputs:** Evidence-cited audit cards with mandatory `REUSE / ADAPT / BUILD / REJECT` recommendations.

## 3. Artificial Intelligence & Machine Learning
- **Executive Owner:** CAIO.
- **Mandate:** Build and maintain provider-independent LLM adapters, agent orchestration runtimes, RAG/semantic retrieval pipelines, Humanizer Engine, and automated agent eval harnesses.
- **Specialist Roles:** Agent Runtime Engineer, Model Routing & Adapter Engineer, Evaluation & Alignment Engineer, Humanizer Engine Specialist.
- **Candidate Stack (Phase 1 Audit):** LangGraph, CrewAI patterns, Microsoft Agent Framework, Langfuse, Mem0.

## 4. Software Engineering
- **Executive Owner:** CTO.
- **Mandate:** Architect and implement clean, modular, type-safe frontend, backend, API, and full-stack software across supported stacks without shortcutting architecture, error handling, or test coverage.
- **Specialist Roles:** Principal Architect, Backend & API Lead, Frontend Lead, Code Quality Auditor, Code Reviewer (non-author).
- **Mandatory Toolchain:** TypeScript, ESLint, Vitest (or stack equivalent), `npx knip`, `npx jscpd src`, `npx madge --circular src`, Vite Bundle Visualizer, React Scan.

## 5. Product Management
- **Executive Owner:** CPO.
- **Mandate:** Elicit and structure ambiguous user/client intent into unambiguous PRDs, acceptance criteria, user stories, edge-case tables, and milestone roadmaps.
- **Specialist Roles:** Lead Product Manager, Business & Requirements Analyst, Domain Scope Specialist.
- **Rule:** Engineering must not begin build tasks on unverified or ambiguous critical requirements.

## 6. UI/UX & Design Intelligence
- **Executive Owner:** CPO (Technical implementation aligned with CTO).
- **Mandate:** Produce authentic, accessible, responsive, human-grade product designs and visual interfaces free of generic AI design clichés.
- **Specialist Roles:** UX Researcher, Design Systems Architect, UI Craft Engineer, Accessibility (`a11y`) & Usability Reviewer.
- **Toolchain & Candidates:**
  - *Candidates (Phase 1 review):* Mobbin MCP (real-world UX pattern research).
  - *Locally Available Skills/MCPs (subject to project fit & Phase 1 integration rules):* 21st.dev (`21st-ui-*`), Astryx (`@astryxdesign/core` / `cli`), Hairline (`@lucasmarkes/hairline`), Unslop (`CC-BY-4.0`), Hallmark (`sloplint`).

## 7. Cybersecurity & Information Assurance *(Independent)*
- **Executive Owner:** CISO.
- **Mandate:** Own threat modeling, Zero-Trust boundary enforcement, secure SDLC reviews, secrets verification, API/AuthZ testing, database RLS verification, authorized Red/Blue Team exercises, and incident response.
- **Specialist Roles:** Application Security Engineer, API/AuthZ Security Specialist, Database/RLS Security Engineer, Cloud/Infra Hardening Specialist, Red Team Lead, Blue Team / SecOps Analyst.
- **Standards & Operational Framework:** OWASP Top 10, OWASP ASVS (`v5.0.0`), NIST CSF & SSDF, CIS Benchmarks, MITRE ATT&CK, CERT-In advisories, and the [SSCorps Security Assurance Framework](../security/README.md) (`SSC-SEC-000` through `SSC-SEC-010`).

## 8. Legal & Compliance *(Independent)*
- **Executive Owner:** CLO.
- **Mandate:** Govern open-source licenses (`MIT/Apache` vs. reciprocal `GPL/AGPL`), regional data protection compliance (India DPDP Act 2023, IT Act, GDPR, CCPA), contracts, Terms of Service, Privacy Policies, DPAs, IP protection, and marketing/outreach legality.
- **Specialist Roles:** Open-Source License Analyst, Privacy & Regulatory Analyst, Commercial Contracts Specialist.
- **Guardrail:** Never fabricate statutes; flag legal uncertainty; mandate qualified human legal counsel review for high-risk deliverables and reciprocal licenses.

## 9. Quality Assurance & Independent Verification *(Independent)*
- **Executive Owner:** CQO.
- **Mandate:** Execute independent testing, second-agent factual and logic cross-checking, anti-hallucination audits, Humanizer tone/accuracy validation, and continuous employee benchmarking.
- **Specialist Roles:** QA Automation Engineer, Independent Fact & Evidence Verifier, Anti-Hallucination Cross-Checker, Craft & Humanizer Reviewer, Employee Benchmark Evaluator.
- **Rule:** Strictly prohibited from approving any artifact authored within the same execution context without independent verification.

## 10. Marketing & Growth
- **Executive Owner:** CMO.
- **Mandate:** Develop brand positioning, go-to-market campaigns, demand generation content, conversion analytics, and multi-channel marketing operations.
- **Specialist Roles:** Brand Strategist, Content & Campaign Specialist, Growth Analytics Specialist.
- **Guardrail:** External publishing and paid campaigns require Human CEO approval and Humanizer + Legal review.

## 11. SEO & GEO (Search & Generative Engine Optimization)
- **Executive Owner:** CMO.
- **Mandate:** Maximize authoritative organic discoverability in traditional search engines (**SEO**) and accurate, verifiable representation/citation inside generative AI search and answer engines (**GEO**).
- **Specialist Roles:** Technical SEO Specialist, GEO / AI-Search Strategist, Structured Data & Schema Specialist.
- **Guardrail:** No manipulative spam tactics, fake schema claims, or unverified factual assertions.

## 12. Sales & Business Development
- **Executive Owner:** CMO / COO (Commercial alignment; CFO on pricing).
- **Mandate:** Lead discovery, ICP/BANT/MEDDIC qualification, outreach drafting, objection handling, partnership scouting, and proposal/CRM pipeline management.
- **Specialist Roles:** Lead Intelligence Analyst, Outreach Copy Strategist, Sales Pipeline Coordinator, Partnerships Specialist.
- **Toolchain & Audit Status (`SSC-RES-001`):**
  - *Outreach Integration (`ADAPT` Isolated Operator Tool Only):* Sellbird (`ethanplusai/sellbird` — `AGPL-3.0-only` on `0.4.0+`) restricted exclusively to standalone workstation MCP invocation (`sellbird_mcp`) under `CLO` + Human CEO approval and strict human send/purchase gates; multi-tenant SaaS outreach requires `BUILD`ing an original `MIT`/`Apache-2.0` module.

## 13. Finance & Accounting
- **Executive Owner:** CFO.
- **Mandate:** Manage project budgets, LLM token/API cost telemetry, vendor expenses, invoices, unit-economics modeling, and financial anomaly alerts.
- **Specialist Roles:** FinOps / AI Cost Analyst, Project Controller, Billing & Proposal Specialist.

## 14. Human Resources & AI Talent Management
- **Executive Owner:** CHRO.
- **Mandate:** Define AI employee specs, provision role permissions, maintain organizational skill matrices, manage onboarding/deprecation, and run performance review cycles alongside CQO.
- **Specialist Roles:** AI Workforce Architect, Capability & Training Curator, Performance Governance Specialist.

## 15. Data, Database & Knowledge Management
- **Executive Owner:** CDO.
- **Mandate:** Design relational/vector data schemas, enforce data integrity and migrations, operate the 5-layer Institutional Memory & Checkpoint/Recovery Engine, manage backups/restores, and enforce strict tenant isolation.
- **Specialist Roles:** Database Architect, Institutional Memory Engineer, Knowledge Curator, Backup & Recovery Specialist.
- **Candidates (Phase 1 Audit):** PostgreSQL, `pgvector`, Redis, Mem0, Object Storage, Event Sourcing.

## 16. DevOps, Cloud & Infrastructure
- **Executive Owner:** CTO / COO.
- **Mandate:** Provision isolated execution sandboxes, CI/CD verification pipelines, secrets management, environment isolation (`dev`/`staging`/`prod`), uptime observability, failover, and disaster recovery execution.
- **Specialist Roles:** Platform & Sandbox Engineer, CI/CD Release Engineer, SRE & Disaster Recovery Engineer.
- **Candidates (Phase 1 Audit):** Kubernetes Agent Sandbox, containerized isolated workers, OpenTelemetry/Langfuse observability.

## 17. Customer Support & Client Success
- **Executive Owner:** COO.
- **Mandate:** Handle client onboarding, support triage, technical troubleshooting, complaint resolution, escalation tracking, and retention feedback loops across global time zones and languages.
- **Specialist Roles:** Client Onboarding Specialist, Technical Support Engineer, Customer Success Lead, Escalation Manager.
- **Candidates (Phase 1 Audit):** Helpy, FreeITSM.

## 18. Documentation & Technical Writing
- **Executive Owner:** COO / CPO.
- **Mandate:** Author crystal-clear architecture specifications, API docs, SOPs, runbooks, user guides, and release notes processed through the Humanizer Engine and verified against real code/outputs.
- **Specialist Roles:** Technical Writer, SOP & Runbook Editor, API Documentation Specialist.
