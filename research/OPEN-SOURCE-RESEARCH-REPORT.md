# SSCorps — Open-Source Technology Research Report

**Document ID:** SSC-RES-001  
**Phase:** Phase 1 — Open-Source Intelligence & Technology Selection (`M2`)  
**Audit Date:** 2026-12-17  
**Canonical Taxonomy:** **`REUSE`** | **`ADAPT`** | **`BUILD`** | **`REJECT`**  
**Scope:** **32 repositories** audited across all 7 categories, plus PostgreSQL Checkpointing & Event-Sourcing patterns and the *Pre-Launch Security Audit v2.0* methodology.  
**Evidence Sources:** Direct inspection of GitHub repository metadata, `LICENSE` texts, dependency manifests (`pyproject.toml`, `package.json`, `go.mod`, `Gemfile`), release & commit feeds, `SECURITY.md` files, local plugin manifests, MITRE CVE API (`cveawg.mitre.org`), and official GitHub Security Advisories (`GHSA`). *(Internet Archive Wayback Machine snapshots were not queried in this pass; historical evolution reflects verified GitHub commits, tags, and license transitions.)*  

---

## 1. Executive Summary

Phase 1 evaluated candidate open-source frameworks, standards, security scanners, design systems, and business tools to establish a modular, vendor-independent architecture for **SSCorps (`Company OS`)**.

### Headline Architectural Conclusions
1. **Build the Governance Core; Adapt Modular Ecosystem Pillars:** No single open-source framework satisfies SSCorps's non-negotiable architecture: 18-department orchestration, independent `CISO`/`CLO`/`CQO` veto separation, idempotent PostgreSQL checkpoint recovery, and Human Command Center controls. SSCorps will **`BUILD`** its core organizational state machine and Command Center natively while **`REUSE`ing** and **`ADAPT`ing** audited components strictly behind provider-independent adapters (`OrchestrationAdapter`, `MemoryAdapter`, `TelemetryAdapter`, `SandboxAdapter`, `ToolAdapter`, `DesignSystemAdapter`, `OutreachAdapter`).
2. **Orchestration (`ADAPT` LangGraph & Microsoft Agent Framework; `REJECT` CrewAI & AutoGPT):** **`langchain-ai/langgraph`** (`MIT`) and **`microsoft/agent-framework`** (`MIT`) provide strong graph-checkpointing, middleware, and OpenTelemetry design blueprints to **`ADAPT`** behind `OrchestrationAdapter`. **`crewAIInc/crewAI`** is **`REJECT`ed** as a runtime dependency due to heavy bundled dependencies and severe tool/sandbox/SQL advisories (`GHSA-wp6h-6xxh-g8fp`, `GHSA-r7cq-p8qg-7h3w`, `CVE-2026-2275`, `CVE-2026-62240`). **`Significant-Gravitas/AutoGPT`** is **`REJECT`ed** due to **PolyForm Shield 1.0.0** non-compete restrictions on `autogpt_platform/` and excluded security maintenance on `classic/`.
3. **Memory & Persistence (`REUSE` pgvector/PostgreSQL; `BUILD` Checkpoint Engine; `ADAPT` Mem0):** **`pgvector/pgvector`** (`v1.0.0`, OSI PostgreSQL license, 11 open issues) on PostgreSQL is **`REUSE`d** as SSCorps's single ACID data + vector foundation with `RLS` tenant isolation, powering a **`BUILD`** native Checkpoint, Idempotency & Event-Log engine. **`mem0ai/mem0`** (`Apache-2.0`) is **`ADAPT`ed** solely as a bounded semantic extraction adapter—hardened against tenant delimiter collisions (`GHSA-5324-3w58-qpp2` / `CVE-2026-116575`), memory poisoning, and default `posthog` telemetry.
4. **Observability (`REUSE` OpenTelemetry; `ADAPT` Langfuse MIT Core):** **`open-telemetry/opentelemetry-js`** and **`opentelemetry-python`** (`Apache-2.0`) are **`REUSE`d** as SSCorps's telemetry spine. **`langfuse/langfuse`** is **`ADAPT`ed** strictly as an optional OTLP sink on its **MIT Core** (excluding ClickHouse/Langfuse **`ee/`** Enterprise License modules).
5. **Security, Sandboxing & Assurance (`REUSE` ASVS, Agent Sandbox, Semgrep CLI, Gitleaks, Trivy; `ADAPT` Pre-Launch Audit v2.0):** **`OWASP/ASVS`** (`v5.0.0`, `CC-BY-SA-4.0`), **`kubernetes-sigs/agent-sandbox`** (`Apache-2.0`, `v1.0.14`), **`semgrep/semgrep`** (`LGPL-2.1` invoked strictly as external CLI/CI scanner), **`gitleaks/gitleaks`** (`MIT`), and **`aquasecurity/trivy`** (`Apache-2.0`, pinned by SHA-256 digest due to `CVE-2026-33634`) are **`REUSE`d**. Mayank Shah's ***Pre-Launch Security Audit v2.0* (Nov 2026)** methodology is **`ADAPT`ed** as a stack-agnostic, maker-reviewer-CISO-separated SSCorps Security Assurance Framework (`SSCorps/security/` in follow-up Phase 1/4 work).
6. **Skills, Protocols, Design & Code Quality:** **`modelcontextprotocol`** (`Spec`, `typescript-sdk`, `python-sdk`) is **`REUSE`d** behind hardened adapters; **`anthropics/skills`** (`SKILL.md` spec) is **`ADAPT`ed**. **`meta/astryx`** (`MIT`), **`Nutlope/hallmark`** (`MIT`), **`heydamir/unslop`** (`CC-BY-4.0`, attribution required), **`lucasmarkes/hairline`** (`MIT`), **`webpro-nl/knip`** (`ISC`), **`kucherenko/jscpd`** v5 Rust (`MIT`), **`btd/rollup-plugin-visualizer`** (`MIT`), and **`aidenybai/react-scan`** (`MIT`, dev-only) are **`REUSE`d**. **`21st-dev`** (`@21st-dev/cli`/MCP) and **`mobbin/mobbin-mcp-server`** (optional paid SaaS) and **`pahen/madge`** (interim dev-only circular check) are **`ADAPT`ed**.
7. **Business Operations:** **`helpyio/helpy`** (stalled since 2021 on EOL Rails `4.2.11.1`) and **`edmozley/freeitsm`** (PHP/MySQL stack mismatch + solo-maintainer risk) are **`REJECT`ed**. **`ethanplusai/sellbird`** (**`AGPL-3.0-only`** from `0.4.0+`) is **`ADAPT`ed** strictly as an unmodified, isolated local operator MCP tool (`CLO` + Tier 4 human gate)—never linked or hosted inside multi-tenant SaaS (`BUILD` clean MIT/Apache outreach module if SaaS hosting is needed).

---

## 2. Category Synthesis & Provider-Independent Alignment

### 2.1 Agent Orchestration ([Audit Cards](audits/01-agent-orchestration.md))
- **Blueprint:** Decouple SSCorps's department hierarchy, `Tier 0–4` approval gates, and verification locks from any third-party SDK via `OrchestrationAdapter`. Adapt LangGraph's super-step state graph semantics and Microsoft Agent Framework's lightweight middleware/OTel patterns (`agent-framework-core` uses only `msgspec`, `pydantic`, `opentelemetry-api`, `pyyaml`, `regex`), while avoiding framework-specific lock-in.

### 2.2 Memory & Persistence ([Audit Cards](audits/02-memory-and-persistence.md))
- **Blueprint:** Consolidate relational task checkpoints, `idempotency_key` deduplication, append-only audit logs, and `pgvector` semantic embeddings inside PostgreSQL with database-enforced `RLS`. Wrap `mem0ai/mem0` (`Apache-2.0`) behind `MemoryAdapter` only where automated conversational memory extraction adds value, blocking default `posthog` egress and `/configure` endpoints (`CVE-2026-59706`, `CVE-2026-49948`).

### 2.3 Observability & Evaluation ([Audit Cards](audits/03-observability-and-evals.md))
- **Blueprint:** Instrument all TypeScript and Python agents with OpenTelemetry (`Apache-2.0`) + PII/secret scrubbing span processors. Route telemetry both to SSCorps's PostgreSQL-backed Command Center (authoritative truth) and optionally to Langfuse MIT Core via OTLP (`TelemetryAdapter`), enforcing strict exclusion of ClickHouse/Langfuse `ee/` code unless commercially licensed.

### 2.4 Security, Sandboxing & Pre-Launch Assurance ([Audit Cards](audits/04-security-and-sandboxing.md))
- **Blueprint:** Enforce `OWASP ASVS v5.0.0` controls (`REUSE`), run untrusted agent code in `kubernetes-sigs/agent-sandbox` gVisor/Kata pods (`REUSE` cloud) or local container sandboxes (`SandboxAdapter`), and gate CI with `gitleaks` (`REUSE`), `trivy` (`REUSE`, digest-pinned), and `semgrep` (`REUSE` external CLI).
- **Pre-Launch Security Audit v2.0 (`ADAPT`):** Generalize Mayank Shah's 4-step (`Intake -> Code Pass -> Fix Round -> Checklist & Report`) and 85-check (`67` AI + `18` human) methodology across all SSCorps stacks (`Next.js`, `FastAPI`, `PostgreSQL/RLS`, `Supabase`, `Firebase`, `MongoDB`, `Vercel`, `Cloudflare`, `Expo`), enforcing maker-reviewer-CISO-CQO separation and strictly keeping `AUDIT.md` reports private/gitignored outside public GitHub repositories.

### 2.5 Skills & Protocols ([Audit Cards](audits/05-skills-and-protocols.md))
- **Blueprint:** Standardize tool adapters on `MCP` (`Spec`, `typescript-sdk`, `python-sdk` — `REUSE`) with isolated per-session transports, loopback binds, OAuth audience enforcement, and zero `$ref` SSRF. Standardize department playbooks on the `SKILL.md` convention (`ADAPT` from `anthropics/skills`) with mandatory `CISO`/`CLO` vetting per imported skill folder.

### 2.6 Design Intelligence & Engineering Quality ([Audit Cards](audits/06-design-and-code-quality.md))
- **Blueprint:** Build greenfield React 19 UIs (including SSCorps Command Center) with `meta/astryx` (`REUSE`), enforce new-page visual craft via `Nutlope/hallmark` (`REUSE`), audit/polish screens via `heydamir/unslop` (`REUSE` with `CC-BY-4.0` credit), enrich technical visuals with `lucasmarkes/hairline` (`REUSE`), and leverage `@21st-dev/cli`/MCP & optional `Mobbin MCP` (`ADAPT`) behind per-snippet license checks. Enforce `knip`, `jscpd` v5, `rollup-plugin-visualizer`, `react-scan` (dev-only), and interim `madge` across CI/QA gates.

### 2.7 Business Operations ([Audit Cards](audits/07-business-operations.md))
- **Blueprint:** Reject `Helpy` (EOL Rails 4) and `FreeITSM` (PHP/MySQL stack mismatch). Keep `Sellbird` (`AGPL-3.0-only`) strictly isolated behind an optional local operator MCP adapter (`ADAPT`, `CLO` gated) and plan an original `MIT`/`Apache-2.0` CRM/Support implementation (`BUILD`) on PostgreSQL + TypeScript/Python for multi-tenant SaaS use.

---

## 3. Primary-Verified Security Hardening Mandates (Derived from Observed CVEs & GHSAs)

Every engineering & security control below is traced directly to verified MITRE CVEs and GitHub Security Advisories inspected in Phase 1:

1. **JSON-Only Checkpoints (Ban `pickle` & Arbitrary Deserialization):** Driven by `CVE-2025-68664` (`langchain-core` deserialization ACE) and `GHSA-wp6h-6xxh-g8fp` (`crewAI` `BaseTool` callback deserialization bypass).
2. **Database-Enforced `RLS` & UUID Isolation (No Delimiter/Prefix Scope Keys):** Driven by `GHSA-5324-3w58-qpp2` / `CVE-2026-116575` (`Mem0` delimiter collision), `GHSA-47pj-3jcm-6whg` / `CVE-2026-71433` (`LangGraph` store prefix matching across boundaries), `GHSA-4hm6-w6qq-w73v` / `CVE-2026-118668`, `CVE-2025-67644` (SQLite checkpoint SQLi), and `GHSA-8j78-92fm-c727` (`microsoft/agent-framework` cross-session state leak).
3. **Fail-Closed Sandboxing & Egress SSRF Filtering:** Driven by `CVE-2026-2275` (`CrewAI` unsafe `SandboxPython` host fallback), `CVE-2026-62240` (`CrewAI` HTTP redirect SSRF), `GHSA-rwrf-2pqf-9j8j` / `CVE-2026-116686` (`MCP Python SDK` `$ref` SSRF), and `CVE-2026-59706` (`Mem0` `ollama_base_url` SSRF).
4. **Per-Session Transport, OAuth Audience & Webhook Replay Controls:** Driven by `GHSA-jm63-cq47-j5jp` / `CVE-2026-111770` (`MCP TS SDK` shared-transport cross-client leak), `GHSA-6qxp-vccf-f47h` / `CVE-2026-104850` (OAuth server-choice hijacking), `GHSA-84m7-p3x7-pcfv` / `CVE-2026-59951`, and `GHSA-wfr2-333w-xrqc` / `CVE-2026-154661` (`AutoGPT` webhook replay).
5. **Digest-Pinned Supply Chain & Log Redaction:** Driven by `GHSA-69fq-xp46-6x23` / `CVE-2026-33634` (`Trivy` supply-chain compromise), `GHSA-8prr-f582-jqq3` / `CVE-2026-115885` (`LangGraph CLI` token printing), and `GHSA-4532-fhjf-wq2q` / `GHSA-f92h-h85c-p8w6` (`microsoft/agent-framework` env/error secret leaks).

---

## 4. Next Phase Readiness (`M2` Review -> Phase 2 & Phase 3)

- **Audit Coverage:** **32 repositories** audited across all 7 categories plus PostgreSQL Checkpointing/Event-Sourcing and *Pre-Launch Security Audit v2.0* methodology ([audits/](audits/01-agent-orchestration.md) & [LICENSE-AND-RISK-MATRIX.md](LICENSE-AND-RISK-MATRIX.md)).
- **Installation State Clarification:** Zero third-party libraries, `package.json`, `pyproject.toml`, or vendor dependencies are installed or committed inside the `SSCorps` repository. References in [06-design-and-code-quality.md](audits/06-design-and-code-quality.md) and [07-business-operations.md](audits/07-business-operations.md) to `sellbird`, `21st-dev`, `astryx`, `hairline`, `hallmark`, and `unslop` being "installed locally" reflect pre-existing host workstation user-global IDE plugins (`~/.gemini/config/plugins/`) and user-local binaries (`~/.local/bin/sellbird.exe`) on the evaluation workstation—not `SSCorps` repository dependencies.
- **Phase 1 Completion & Next Steps:**
  1. Phase 1 (`M2`) merged cleanly into `main` via [PR #1](https://github.com/Sunder-Chauhan/SSCorps/pull/1) (`00b46e8c9e65118c61da5840367bc5536d36eedc`).
  2. The stack-agnostic **[SSCorps Security Assurance Framework](../security/README.md)** (`SSC-SEC-000` through `SSC-SEC-010`) is established under `security/`.
  3. Proceed to **Phase 2 (`KNOWLEDGE-ARCHITECTURE.md`)** and **Phase 3 (`TECHNICAL-ARCHITECTURE.md`)** using the verified `REUSE` / `ADAPT` / `BUILD` selections above.
