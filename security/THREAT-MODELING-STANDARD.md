# SSCorps — Threat Modeling Standard

**Document ID:** SSC-SEC-002  
**Version:** 1.0  
**Scope:** Mandatory before implementing authentication, multi-tenancy, payments, file ingestion, AI agents/tools, external webhooks, or public APIs.  
**Owners & Approval:** `CISO` (Verification/Approval) · `CTO` & `CAIO` (System Context Authors) · `CQO` (Evidence Completeness Check).  
**Related Policies:** [SECURITY-GOVERNANCE-STANDARD.md](SECURITY-GOVERNANCE-STANDARD.md) (`SSC-SEC-001`), [AI-AGENT-SECURITY-STANDARD.md](AI-AGENT-SECURITY-STANDARD.md) (`SSC-SEC-005`).  

---

## 1. Policy Requirements

1. **Design-Before-Code Mandate:** Any new system, microservice, database tenant boundary, or AI agent capability must complete a documented Threat Model using [THREAT-MODEL-TEMPLATE.md](templates/THREAT-MODEL-TEMPLATE.md) (`SSC-SEC-TPL-001`) before production-bound implementation starts.
2. **Trust-Boundary Explicitness:** Diagrams and text must explicitly demarcate untrusted zones (browsers, mobile clients, external webhooks, untrusted documents/URLs, third-party LLM providers, external MCP servers) from trusted backend enforcement layers.
3. **Methodology:** Use **STRIDE** (`Spoofing`, `Tampering`, `Repudiation`, `Information Disclosure`, `Denial of Service`, `Elevation of Privilege`) paired with **AI/Agent abuse cases** (prompt injection, tool misuse, memory poisoning, unbounded spend) wherever AI capabilities exist.
4. **Living Artifact:** Threat models must be updated whenever architecture changes, payments/auth/uploads/AI tools are added, or relevant CVEs/incidents emerge.

---

## 2. Threat Modeling Process (6 Mandatory Steps)

1. **System & Data Inventory:** Enumerate components, APIs, databases, caches, object stores, queues, LLM providers, MCP tools, and sensitive assets (credentials, PII, financial records, tenant data, prompts).
2. **Trust Boundaries & Entry Points:** Map every boundary crossing—HTTP endpoints, WebSockets, webhooks, file uploads, deep links, OAuth callbacks, crawled URLs, RAG documents, and agent tool arguments.
3. **Threat Actors & Abuse Cases:** Model external unauthenticated attackers, authenticated malicious tenants (horizontal/vertical `IDOR`/`BOLA`), compromised third-party dependencies/MCP servers, abusive bots (cost/rate exhaustion), and indirect prompt-injection authors.
4. **STRIDE + AI Attack-Path Analysis:** Trace concrete multi-step attack paths (e.g., *untrusted web page -> indirect prompt injection -> unvalidated SSRF tool -> cloud metadata `169.254.169.254` credential theft*).
5. **Likelihood, Impact & Mitigations:** Rate inherent risk using [risk-register/README.md](risk-register/README.md) (`SSC-SEC-RISK-001`) and [risk-register/RISK-REGISTER-SCHEMA.md](risk-register/RISK-REGISTER-SCHEMA.md) (`SSC-SEC-RISK-002`), map concrete server/infrastructure mitigations, and verify each control maps to a testable check.
6. **Residual Risk & Independent Review:** Record unresolved residual risk; submit to `CISO` independent reviewer (maker may not self-approve). Unresolved High/Critical blockers require Human CEO Formal Risk Acceptance (`RA-*`), whereas non-blocking Medium/Low deferrals follow `EXC-*` per [SECURITY-GOVERNANCE-STANDARD.md](SECURITY-GOVERNANCE-STANDARD.md) (`SSC-SEC-001` §1.4).

---

## 3. Implementation Guidance — High-Priority Attack Paths to Model

| Surface | Mandatory Attack Scenario to Model | Required Control Reference |
|---|---|---|
| Browser / Mobile Client | User inspects bundle, tampers requests, replays tokens, or edits client role flags | `SSC-SEC-003`, `SSC-SEC-004` |
| Multi-Tenant DB / Vector Store | Authenticated User A queries/modifies Tenant B records or embeddings via ID/prefix collision | `SSC-SEC-004`, `SSC-SEC-005` |
| Web Fetch / Scraping / Webhooks | Attacker supplies internal IP/redirect (`127.0.0.1`, `169.254.169.254`) or replays signed webhook | `SSC-SEC-003` |
| AI Agents & MCP Tools | Untrusted PDF/webpage hijacks tool execution, leaks system prompt secrets, or triggers runaway loop spend | `SSC-SEC-005` |
| Dependency & CI Pipeline | Typosquatted/compromised npm/PyPI package or `postinstall` script exfiltrates `.env` / CI secrets | `SSC-SEC-007` |

---

## 4. Evidence Requirements & Limitations

- A Threat Model is `CONFIRMED` only when every modeled mitigation links to an implemented code/config location or verified test; planned controls remain `SUSPECTED` / open remediation items until tested.
- Threat modeling identifies known architectural risks; it does not discover implementation typos or runtime bugs without static analysis, dynamic testing, and code audits.
