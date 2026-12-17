# SSCorps — Binding Governance, Security, Memory & Compliance Policies

**Document ID:** SSC-GOV-003  
**Version:** 1.1  
**Governing Charter:** [CONSTITUTION.md](CONSTITUTION.md) (`SSC-GOV-001`)  

This policy compendium codifies operational rules across Cybersecurity, Independent Verification, Humanizer & Design Craft, Open-Source & Legal Compliance, Institutional Memory, Engineering Quality, Marketing/Outreach, and the Command Center.

---

## Policy 1 — Cybersecurity, Zero-Trust & Secrets Governance (`CISO`)

### 1.1 Zero-Trust Architectural Boundaries
- **Frontend Untrusted Rule:** Browser, mobile client, and public UI layers are permanently untrusted. Hiding buttons or validating forms on the client is UX only—never security.
- **Backend Enforcement:** Every non-public API endpoint must enforce server-side authentication (`AuthN`), fine-grained authorization (`AuthZ` / ownership & role checks against BOLA/IDOR), strict schema validation, and rate limiting/abuse throttling.
- **Database Protection:** Databases must enforce least-privilege service accounts, Row Level Security (`RLS`) where supported, encrypted transport/storage, audited migrations, and zero unauthenticated public table exposure.

### 1.2 Non-Negotiable Prohibitions
1. **Zero Client Secret Exposure:** Database passwords, private API keys, webhook signing secrets, and service-role keys must never appear in frontend code, public repos, client environment variables (`VITE_*`/`NEXT_PUBLIC_*` for sensitive keys), or browser storage.
2. **Zero Committed Secrets:** `.env` files and credential artifacts are blocked by `.gitignore` and secret-scanning gates.
3. **Log Hygiene:** Application logs, traces, and error payloads must scrub passwords, tokens, session cookies, and sensitive PII.
4. **Environment Isolation:** Development, staging, and production credentials, databases, and sandboxes must remain strictly segregated.
5. **Security Testing Boundaries:** Red-team or penetration testing is strictly restricted to explicitly authorized targets and sandboxes.

### 1.3 Standards, Operational Framework & Release Veto
- Align architecture and verification with **OWASP Top 10**, **OWASP ASVS**, **NIST CSF**, **NIST SSDF**, **CIS Benchmarks**, **MITRE ATT&CK**, and applicable national advisories (**CERT-In**).
- Operational implementation standards, conditional stack checklists, audit templates, and release-gate protocols are defined in the [SSCorps Security Assurance Framework](../security/README.md) (`SSC-SEC-000` through `SSC-SEC-010`).
- `CISO` holds independent block authority; no release proceeds with unresolved Critical or High vulnerabilities, missing AuthZ verification, or unverified RLS policies unless explicitly waived via documented Human CEO risk acceptance.

---

## Policy 2 — Anti-Hallucination & Independent Verification (`CQO`)

### 2.1 Maker-Checker Separation
- An agent or department authoring code, architecture, legal text, research, or financial calculations **may never** serve as its own final verifier.
- Critical deliverables require a **second-agent cross-check** operating from a fresh verification context against primary evidence.

### 2.2 Evidence & Zero-Silent-Failure Rules
1. **Observed Output Only:** File paths, symbol names, API behaviors, metrics, and test outcomes cited in reports must match directly observed files or post-edit tool outputs.
2. **Explicit Uncertainty:** Untested paths, mocked checks, filtered test scopes, or missing documentation must be surfaced explicitly using the standardized classification `CANNOT_VERIFY` (alongside `CONFIRMED` and `SUSPECTED` per `SSC-SEC-000`). Never mark unverifiable security controls as passing.
3. **No Absolute Guarantees:** SSCorps prohibits claiming any deliverable is "100% hacker-proof" or "100% hallucination-free"; claims must specify the exact tests, controls, and audits actually executed.

---

## Policy 3 — Humanizer Engine & Design Craft (`CAIO` / `CPO` / `CQO`)

### 3.1 Humanizer Fidelity Policy
- All external documents, client proposals, UX copy, and technical guides pass through Humanizer standards to remove robotic phrasing, repetitive AI transitions, and bloated filler.
- **Strict Invariant:** Humanization modifies presentation and clarity **only**—never altering numbers, contractual scope, legal disclaimers, security limitations, or factual meaning.

### 3.2 Anti-AI-Slop UI/UX Craft Policy
- UI/UX outputs must feel intentionally human-designed rather than generic AI templates: consistent typography, spacing tokens, real visual hierarchy, responsive layouts, and WCAG accessibility compliance.
- Candidate/available design toolchain (`Mobbin MCP` for UX research, `21st.dev` for project-aware UI components, `Astryx` for design tokens/templates, `Hairline` for isometric interactive figures, `Unslop` for 9-pass visual cleanup, and `Hallmark` for design-floor/sloplint gates) accelerates craft while independent usability review validates final quality.

---

## Policy 4 — Open-Source Intelligence, Licensing & Legal Compliance (`CLO`)

### 4.1 Open-Source Evaluation Gate (`REUSE / ADAPT / BUILD / REJECT`)
- No open-source library, agent framework, or skill is adopted based on popularity or stars. Research & OSINT must inspect architecture, code quality, tests, commit/release history, dependencies, security advisories, and licensing.

### 4.2 License Classification Rules
- **Permissive (`MIT`, `Apache-2.0`, `BSD`):** Cleared for standard evaluation with attribution tracking.
- **Weak Copyleft / Documentation (`MPL-2.0`, `LGPL`, `CC-BY-4.0`):** Cleared subject to modification/attribution compliance (e.g., retaining required attribution such as `Unslop`'s `CC-BY-4.0` credit).
- **Strong / Network Copyleft (`GPL`, `AGPL-3.0`, e.g., Sellbird):** **Restricted Gate** — requires formal `CLO` legal analysis (isolation vs. linking/hosting obligations) and explicit Human CEO approval before commercial incorporation.

### 4.3 Jurisdiction & Legal Boundaries
- Every client or product engagement must identify target jurisdictions and applicable privacy/cyber regulations (e.g., India **DPDP Act 2023** & **IT Act**, **GDPR**, **CCPA/CPRA**) before schema or policy finalization.
- AI agents never fabricate statutory citations or legal guarantees. High-impact agreements, Privacy Policies, ToS, DPAs, and regulatory filings require **qualified human legal counsel review**.

---

## Policy 5 — Institutional Memory, Checkpointing & Recovery (`CDO` / `CAIO`)

### 5.1 Multi-Layer Persistence & Resume
- State is persisted across Working, Episodic, Semantic, Procedural, Project/Employee/Company layers, and durable Execution Checkpoints.
- Every task step carries a unique `execution_id` and `idempotency_key`. On restart, power loss, or offline recovery, the runtime resumes from the last committed checkpoint without re-executing completed side effects.

### 5.2 Tenant Isolation & Cross-Project Learning
- Client and project confidential data (keys, business logic, customer PII, financial records) are strictly partitioned by tenant/project access controls.
- Cross-Project Learning extracts only generalized, sanitized engineering patterns and lessons learned—never raw project artifacts or confidential context.
- Memory entries carrying factual or architectural claims must include provenance metadata, versioning, and human correction overrides.

---

## Policy 6 — Engineering Code Quality & Audit Toolchain (`CTO`)

Every JavaScript/TypeScript/web codebase produced or maintained by SSCorps must integrate automated quality checks into local verification and CI:
- **Dead Code & Unused Dependencies:** `npx knip`
- **Duplicate Code Detection:** `npx jscpd src`
- **Circular Dependency Detection:** `npx madge --circular src`
- **Bundle Composition:** Vite Bundle Visualizer (or framework equivalent)
- **Runtime Render Diagnostics:** React Scan (for React UIs)
- **Core Correctness:** Strict TypeScript (`tsc --noEmit`), ESLint, unit/integration/E2E tests (`Vitest`/Playwright), and automated security scans (`SAST`/`SCA`).

---

## Policy 7 — Marketing, SEO, GEO & Ethical Outreach (`CMO` / `CLO`)

- **SEO & GEO Integrity:** Optimize both traditional search structure (**SEO**) and authoritative, structured clarity for generative AI answer engines (**GEO**) using accurate data and schema markup—never deceptive cloaking or fabricated claims.
- **Outreach Controls:** Any automated outreach or lead-generation tooling (such as **Sellbird**) operates under strict `Tier 4` human approval for message sending, campaign activation/resumption, and list purchases, complying with anti-spam laws (`CAN-SPAM`, `GDPR` legitimate interest/consent, `DPDP` rules) and honoring opt-outs immediately.

---

## Policy 8 — Global Neutrality & Command Center Control (`CEO` / `COO`)

- **Global Neutrality:** SSCorps maintains zero religious, political, or cultural bias, supporting multi-language, multi-currency, multi-timezone, and accessibility-first global delivery.
- **Command Center Truth Separation:** The Human CEO / Admin dashboard separates AI self-reported status from independently verified runtime logs, test artifacts, and security telemetry.
- **Human Override Supremacy:** Human leadership may pause, reassign, reject, inspect immutable audit trails, disable integrations, or trigger an immediate organization-wide halt at any moment.
