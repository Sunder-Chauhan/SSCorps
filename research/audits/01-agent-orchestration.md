# Phase 1 Audit Cards — Category 1: Agent Orchestration

**Audit Date:** 2026-12-17  
**Auditor Role:** Research & OSINT + CISO / CLO / CQO Cross-Check  
**Scope:** Multi-agent orchestration, durable state graphs, delegation, and human-in-the-loop checkpoints.  
**Decision Taxonomy:** `REUSE` | `ADAPT` | `BUILD` | `REJECT`  

---

## 1. `langchain-ai/langgraph`

1. **Repository & Docs:** https://github.com/langchain-ai/langgraph · https://docs.langchain.com/oss/python/langgraph/overview
2. **Owner & Release History:** `langchain-ai` (Organization) · Created `2023-08-09` · Latest release `1.3.4` (`2026-12-16`) · `langgraph-checkpoint-postgres` `3.3.0`.
3. **Maintenance & Bus Factor:** Very active (`pushed_at: 2026-12-16`, `46,429` stars, `8,075` forks, `543` open issues).
4. **Architecture & Stack:** Python (`>=3.11`) cyclic state-machine graph engine separating `langgraph`, `langgraph-checkpoint`, `langgraph-checkpoint-postgres`, `langgraph-sdk`, and `langgraph-prebuilt` (plus JS/TS sibling ecosystem).
5. **Core Features & Limitations:**
   - Explicit shared state schema with super-step checkpointing (`AsyncPostgresSaver`), pause/resume for Human-in-the-Loop (HITL), and time-travel replay.
   - *Limitation:* Couples into `langchain-core>=1.4.7,<2`; higher abstraction complexity; managed LangGraph Server/Studio platform introduces separate commercial hosting considerations beyond the MIT library.
6. **Code Quality & Tests:** Strong conformance test suite (`pytest`, `pytest-cov`, `pytest-xdist`, `langgraph-checkpoint-conformance`, `ruff`, `ty`); commit `135904e` (`2026-12-16`) tightened `allowed_json_modules` serialization checks.
7. **Dependencies:** `langchain-core>=1.4.7,<2`, `langgraph-checkpoint>=4.4.1,<5`, `langgraph-sdk>=0.4.16,<0.5`, `langgraph-prebuilt>=1.1.3,<1.2`, `xxhash>=3.5.0`, `pydantic>=2.7.4`; Postgres saver adds `psycopg>=3.2.0`, `psycopg-pool>=3.2.0`.
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` verified).
   - *Hosted / Enterprise Service:* Optional managed LangGraph Platform / LangSmith services are proprietary commercial SaaS outside the MIT library.
   - *Commercial Integration:* Permissive MIT library usage; isolate behind an SSCorps `OrchestrationAdapter` to preserve provider independence.
9. **Security Advisories & CVEs (Primary Verified via MITRE CVE & GitHub Advisories):**
   - No root `SECURITY.md` detected during inspection.
   - **Verified Repo Advisories (`langchain-ai/langgraph` GHSA):**
     - `GHSA-fvww-7h3r-vfhp` / `CVE-2026-104873` (High, `2026-08-28`): `langgraph-sdk` Python (`0.1.45`–`<0.4.4`) custom auth silently ignores `actions=` on resource decorators.
     - `GHSA-4hm6-w6qq-w73v` / `CVE-2026-118668` (High, `2026-09-28`): LangGraph JS custom auth may permit cross-user Store access.
     - `GHSA-47pj-3jcm-6whg` / `CVE-2026-71433` (Medium, `2026-07-30`): Namespace prefix matching crosses segment boundaries in Postgres and SQLite stores.
     - `GHSA-3fx2-cqw9-xr3c` / `CVE-2026-118667` (Medium, `2026-10-07`): Unencoded identifiers in SDK v3 streaming can redirect authenticated GET requests.
     - `GHSA-8prr-f582-jqq3` / `CVE-2026-115885` (Medium, `2026-10-19`): `langgraph deploy --verbose` prints registry push tokens.
   - **Verified Sibling/Upstream Advisories (MITRE CVE):**
     - `CVE-2025-67644` (`langgraph-checkpoint-sqlite <= 3.0.0`): SQL injection via metadata filter key in checkpointer `list()`.
     - `CVE-2026-55236` (`langgraph-api < 0.10.0`): Incomplete assistant authorization in run creation.
     - `CVE-2025-68664` (`langchain-core < 0.3.81 / < 1.2.5`) & `CVE-2026-34070` (`langchain-core < 1.2.22`): Serialization injection in `dumps()`/`dumpd()` and path traversal in legacy `load_prompt()`.
10. **Issues & Community:** `543` open issues; high enterprise adoption and rapid patch cadence.
11. **Historical Evolution:** Evolved from linear LangChain chains (`2023`) into explicit cyclic state graphs with Postgres/SQLite checkpointers and conformance test suites (`2024–2026`). *(GitHub history verified; Wayback snapshot not queried.)*
12. **SSCorps Decision: `ADAPT`** — *Adapt LangGraph's MIT state-graph and Postgres checkpoint concepts behind SSCorps's provider-independent `OrchestrationAdapter`. Enforce strict JSON-only serialization, avoid `SQLite` checkpoint metadata filters, enforce PostgreSQL `RLS` rather than store prefix matching, and pin patched versions.*

---

## 2. `crewAIInc/crewAI`

1. **Repository & Docs:** https://github.com/crewAIInc/crewAI
2. **Owner & Release History:** `crewAIInc` (Organization) · Created `2023-10-27` · Latest release `1.15.52` (`2026-12-11`).
3. **Maintenance & Bus Factor:** Very active (`pushed_at: 2026-12-17`, `61,977` stars, `9,554` forks, `1,292` open issues).
4. **Architecture & Stack:** Python (`>=3.10,<3.14`) monorepo (`lib/crewai`, `lib/crewai-tools`, `lib/cli`). Combines role/goal/task-based `Crew` orchestration with decorator-driven event `Flows` (`@start`, `@listen`, `@router`).
5. **Core Features & Limitations:**
   - Intuitive role-based agent modeling and sequential/hierarchical manager patterns; native OpenTelemetry and MCP client integration.
   - *Limitation:* Heavy core dependency bundle (`pdfplumber`, `qdrant-client`, `lancedb`, `openai`, `instructor`, `aiosqlite`, `cel-python`); Flows state persistence lacks the transactional multi-tenant depth needed for SSCorps governance.
6. **Code Quality & Tests:** Uses `ruff` (with `S` bandit rules), `mypy`, `bandit==1.9.2`, `pip-audit==2.9.0`, `pytest`, `vcrpy`.
7. **Dependencies:** `crewai-core`, `crewai-cli`, `pydantic`, `openai`, `instructor`, `opentelemetry-api/sdk`, `qdrant-client`, `lancedb`, `mcp`, `pyjwt`, `httpx`, `aiosqlite`, `pdfplumber`, `openpyxl`.
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` verified, Copyright 2025 crewAI, Inc.).
   - *Hosted Service:* Optional CrewAI Enterprise / AOP cloud platform is commercial SaaS.
   - *Commercial Integration:* Permissive MIT library, though heavy runtime coupling limits portability.
9. **Security Advisories & CVEs (Primary Verified via MITRE CVE & GitHub Advisories):**
   - No root `SECURITY.md` detected during inspection.
   - **Verified Repo Advisories (`crewAIInc/crewAI` GHSA):**
     - `GHSA-wp6h-6xxh-g8fp` (High, `2026-11-19`): `CREWAI_DESERIALIZE_CALLBACKS` guard bypass in `BaseTool` deserialization, `NL2SQLTool` read-only SQL bypasses, and `FilePath` symlink containment bypasses.
     - `GHSA-r7cq-p8qg-7h3w` (High, `2026-11-23`): SQL filter injection in the default LanceDB memory backend.
   - **Verified CVEs (MITRE CVE):**
     - `CVE-2026-2275`: `CodeInterpreter` tool falls back to `SandboxPython` when Docker is unreachable, enabling RCE via arbitrary C calls.
     - `CVE-2026-62240` (`CrewAI < 1.15.1`): SSRF filter bypass via HTTP redirect in `validate_url` across scrape tools.
   - *Positive remediation:* Commit `fix(training): replace pickle artifacts with JSON (#8227)` (`2026-12-16`).
10. **Issues & Community:** `1,292` open issues; high community velocity.
11. **Historical Evolution:** Grew from role-playing `Crew` abstractions (`2023`) to `Flows` (`2024–2026`) with OTel and MCP support. *(Verified via GitHub history.)*
12. **SSCorps Decision: `REJECT`** *(Runtime Dependency)* — *Reject adopting the `crewai` package into SSCorps's runtime due to bloated core dependencies (`lancedb`, `qdrant`, `openai` coupling), weak transactional checkpointing, and severe tool/sandbox/deserialization advisories. Only its high-level conceptual role-delegation pattern is reflected natively in SSCorps's `AI-EMPLOYEE-STANDARD.md`.*

---

## 3. `microsoft/agent-framework`

1. **Repository & Docs:** https://github.com/microsoft/agent-framework · https://learn.microsoft.com/en-us/agent-framework/
2. **Owner & Release History:** `microsoft` (Organization) · Created `2025-04-28` · Releases `python-1.28.0` (`2026-12-15`), `dotnet-1.29.0` (`2026-12-08`).
3. **Maintenance & Bus Factor:** Very active Microsoft-backed team (`pushed_at: 2026-12-17`, `393` stars, `2,700` forks, `855` open issues — fork/commit volume reflects unified migration from AutoGen/SK).
4. **Architecture & Stack:** Polyglot Python (`>=3.11`) and `.NET` (plus sibling Go repo `microsoft/agent-framework-go`). Provides graph workflows (sequential, concurrent, handoff, group collaboration), middleware pipelines, checkpointing, time-travel, declarative YAML agents, A2A/AG-UI/MCP support, and native OpenTelemetry.
5. **Core Features & Limitations:**
   - Minimal core Python dependencies (`msgspec`, `pydantic`, `opentelemetry-api`, `pyyaml`, `regex`), provider adapters, middleware filters, and HITL checkpointing.
   - *Limitation:* Several extension packages (`agent-framework-a2a`, `agent-framework-anthropic`, `agent-framework-azure-*`) remain in beta (`1.0.0b*`); deepest hosting integration targets Microsoft Foundry/Azure.
6. **Code Quality & Tests:** Typed (`Typing :: Typed`), Windows/Linux CI matrix, formal Architecture Decision Records (`docs/decisions/0030-agent-skills-design.md`).
7. **Dependencies:** Core `agent-framework-core`: `msgspec`, `pydantic`, `opentelemetry-api`, `python-dotenv`, `pyyaml`, `regex`; optional `mcp>=2.2.0,<3`, `tenacity`.
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` verified, Copyright Microsoft Corporation).
   - *Hosted Service:* Optional Azure / Microsoft Foundry hosting is commercial cloud SaaS.
   - *Commercial Integration:* Clean MIT SDK with minimal core lock-in when used behind SSCorps's provider-independent `OrchestrationAdapter`.
9. **Security Advisories & CVEs (Primary Verified via GitHub Advisories):**
   - Root `SECURITY.md` present.
   - **Verified Repo Advisories (`microsoft/agent-framework` GHSA):**
     - `GHSA-4532-fhjf-wq2q` (Medium, `2026-10-23`): Protected environment values can be disclosed through declarative workflow control flow.
     - `GHSA-8j78-92fm-c727` (Medium, `2026-10-23`): Cross-session state and chat-message disclosure in reused `.NET` workflow executors.
     - `GHSA-f92h-h85c-p8w6` (Medium, `2026-10-23`): Sensitive configuration values can appear in `.NET` declarative workflow expression errors.
   - *(Note: Earlier external web-search references to PyPI lookalike `agent-framework` meta-package impersonation were not independently reproduced in PyPI API queries here and remain noted only as general ecosystem lockfile motivation.)*
10. **Issues & Community:** `855` open issues, `2,700` forks; backed by official Microsoft Learn documentation.
11. **Historical Evolution:** Official convergence of Microsoft's **AutoGen** and **Semantic Kernel** into a single production SDK (`2025–2026`). *(Verified via README & Microsoft documentation.)*
12. **SSCorps Decision: `ADAPT`** — *Adapt its lightweight core dependency discipline, middleware pattern, declarative YAML skill design (`0030-agent-skills-design.md`), and native OpenTelemetry hooks behind SSCorps's `OrchestrationAdapter`, strictly isolating workflow state per session (`GHSA-8j78-92fm-c727`) and filtering expression errors/env vars.*

---

## 4. `Significant-Gravitas/AutoGPT`

1. **Repository & Docs:** https://github.com/Significant-Gravitas/AutoGPT · https://agpt.co
2. **Owner & Release History:** `Significant-Gravitas` (Organization) · Created `2023-03-16` · Release `AutoGPT Platform v0.12.4` (`2026-12-16`).
3. **Maintenance & Bus Factor:** Very active (`pushed_at: 2026-12-17`, `188,556` stars, `45,777` forks, `804` open issues).
4. **Architecture & Stack:** Full-stack Python backend + Next.js/TypeScript web platform (`autogpt_platform/`) providing block-based workflow builders, agent marketplaces, and expert templates, plus legacy `classic/` folder.
5. **Core Features & Limitations:**
   - Complete visual workflow builder and "AI Experts" concept.
   - *Disqualifying Barrier:* `autogpt_platform/` is source-available under **PolyForm Shield 1.0.0**, NOT OSI open-source.
6. **Code Quality & Tests:** Active platform CI; legacy `classic/` explicitly excluded from security maintenance.
7. **Dependencies:** Heavy full-stack platform services (backend workers, web UI, auth, DB, marketplace).
8. **License & Commercial Terms:**
   - *Source Code:* **DUAL / RESTRICTED (`NOASSERTION`)** — Everything inside `autogpt_platform/` is **PolyForm Shield License 1.0.0**; code outside `autogpt_platform/` (`classic/*`) is **MIT**.
   - *Hosted Service:* Managed `agpt.co` platform is commercial SaaS.
   - *Commercial Integration:* **Blocked (`CLO` Veto)** — PolyForm Shield prohibits competing commercial agent-platform offerings; `classic/` is unmaintained for security.
9. **Security Advisories & CVEs (Primary Verified via GitHub Advisories):**
   - `SECURITY.md` present, explicitly marking `classic/` out of scope for patching.
   - **Verified Repo Advisories (`Significant-Gravitas/AutoGPT` GHSA):**
     - `GHSA-jqh7-c84w-36vf` / `CVE-2026-133451` (Medium, `2026-11-17`): Unbounded media file accumulation on executor disk (DoS).
     - `GHSA-p55h-7x25-pp6g` / `CVE-2026-133454` (Medium, `2026-11-17`): Recursive sub-workflow worker exhaustion (DoS).
     - `GHSA-6f2g-95mv-mgwv` / `CVE-2026-129984` (Medium, `2026-11-16`): Billing-manager-only members able to read other team runs.
     - `GHSA-wfr2-333w-xrqc` / `CVE-2026-154661` (Medium, `2026-11-17`): Captured webhook deliveries replayable indefinitely.
     - `GHSA-458m-58gm-8cr9` / `CVE-2026-132254` (Medium, `2026-11-17`): Removed organization member retains API key workflow creation rights.
10. **Issues & Community:** `188.5k` stars (from 2023 surge), `804` open issues.
11. **Historical Evolution:** Pivoted from single-loop CLI (`2023`) -> Forge agent protocol -> PolyForm Shield `autogpt_platform` (`2024–2026`). *(Verified via `LICENSE` & commits.)*
12. **SSCorps Decision: `REJECT`** — *Non-OSI PolyForm Shield license restrictions on `autogpt_platform/` and excluded security maintenance on `classic/` disqualify AutoGPT for SSCorps reuse or adaptation. Retain its webhook-replay/RBAC/disk-quota advisories purely as negative test cases for SSCorps's own runtime.*
