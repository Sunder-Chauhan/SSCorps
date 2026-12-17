# Phase 1 Audit Cards — Category 5: Skills & Protocol Integrations

**Audit Date:** 2026-12-17  
**Scope:** Reusable agent skill packaging (`SKILL.md` standard) and Model Context Protocol (`MCP`) specification and SDKs.  
**Decision Taxonomy:** `REUSE` | `ADAPT` | `BUILD` | `REJECT`  

---

## 1. `anthropics/skills`

1. **Repository & Docs:** https://github.com/anthropics/skills · https://agentskills.io
2. **Owner & Release History:** `anthropics` (Organization) · Created `2025-09-22` · Continuous `main` updates (`pushed_at: 2026-12-04`, no tagged releases).
3. **Maintenance & Bus Factor:** Very active (`208,867` stars, `24,450` forks, `1,630` open issues).
4. **Architecture & Stack:** Folder-based modular skill format (`SKILL.md` + optional `scripts/`, `references/`) plus `/spec` (Agent Skills specification) and `/template`, covering document creation (`docx`, `pdf`, `pptx`, `xlsx`), design, and enterprise guidance.
5. **Core Features & Limitations:**
   - Progressive-disclosure convention (`SKILL.md` metadata loaded lightly; full instructions & scripts loaded on demand) compatible across Claude Code, Codex, Cursor, OpenCode, and Antigravity.
   - *Limitation:* Demonstration/reference repository; README explicitly warns implementations may vary and skills must be tested before critical use.
6. **Code Quality & Tests:** Python/Markdown helper scripts and document validators (`validate.py`), though no centralized repo test harness covers all third-party/demo skill behaviors.
7. **Dependencies:** Skill-specific (Markdown instructions plus optional Python/Node scripts).
8. **License & Commercial Terms:**
   - *Source Code:* **MIXED / PER-DIRECTORY** — Repo root has `license_spdx: NONE`; inspected skills (`skills/pdf/LICENSE.txt`, `skills/frontend-design/LICENSE.txt`) carry **Apache-2.0**, while others must be checked individually per folder.
   - *Hosted Service:* None (skill files run in client agent harnesses).
   - *Commercial Integration:* Per-directory license audit required before copying any external skill into SSCorps; adopting the open `SKILL.md` organizational convention itself carries no licensing restriction.
9. **Security Advisories & CVEs:**
   - No root `SECURITY.md` detected during inspection.
   - *Prompt/Skill Supply-Chain Risk:* Skills act as executable agent behavior directives and script triggers; unvetted skills can introduce indirect prompt injection or unsafe shell behavior—requiring `CISO` + `CQO` review prior to onboarding.
10. **Issues & Community:** `1,630` open issues, `208k+` stars — industry standard reference for `SKILL.md`.
11. **Historical Evolution:** Published `2025-09` alongside the Agent Skills spec (`agentskills.io`) and expanded through `2026-12` across multiple coding harnesses. *(Verified via GitHub history.)*
12. **SSCorps Decision: `ADAPT`** — *Adapt the portable `SKILL.md` progressive-disclosure folder specification for SSCorps department playbooks across IDEs/agents; selectively reuse verified `Apache-2.0` helpers only after `CISO`/`CLO` per-folder inspection.*

---

## 2. `modelcontextprotocol/modelcontextprotocol` (MCP Specification)

1. **Repository & Docs:** https://github.com/modelcontextprotocol/modelcontextprotocol · https://modelcontextprotocol.io
2. **Owner & Release History:** `modelcontextprotocol` (a Series of **LF Projects, LLC**, Linux Foundation) · Created `2024-09-24` · Spec releases `2025-11-25`, `2026-07-28` (`pushed_at: 2026-12-17`).
3. **Maintenance & Bus Factor:** Very active multi-vendor Linux Foundation governance (`9,945` stars, `1,970` forks, `116` open issues).
4. **Architecture & Stack:** JSON-RPC 2.0 protocol schema (`TypeScript` schema/docs build) defining `stdio` and `Streamable HTTP` transports, tools, resources, prompts, `ToolAnnotations`, and OAuth 2.1 authorization flows.
5. **Core Features & Limitations:** Open vendor-neutral standard decoupling SSCorps tools from specific AI clients; rapid `SEP` evolution requires schema version pinning.
6. **Code Quality & Tests:** Schema generation checks, Inspector docs alignment, structured SEP RFC workflow.
7. **Dependencies:** Documentation & schema build tooling (`package.json`, `3154b`).
8. **License & Commercial Terms:**
   - *Source Code:* **Transitioning `MIT` -> `Apache-2.0`** (`LICENSE` verified: new code/spec contributions under `Apache-2.0`, documentation under `CC-BY-4.0`, legacy non-relicensed contributions under `MIT`).
   - *Hosted Service:* None (open protocol standard).
   - *Commercial Integration:* Permissive under `MIT`/`Apache-2.0` (+ `CC-BY-4.0` doc attribution if redistributing docs).
9. **Security Advisories & CVEs:** `SECURITY.md` present; protocol documentation defines mandatory security guidance against OAuth misbinding, SSRF, and origin/redirect bypasses.
10. **Issues & Community:** `116` open issues; active multi-vendor working groups (Anthropic, Microsoft, OpenAI, Google, community).
11. **Historical Evolution:** Open-sourced by Anthropic (`2024-09`) -> transferred to Linux Foundation (`LF Projects, LLC`) with formal `2025`/`2026` protocol revisions. *(Verified via `LICENSE` & releases.)*
12. **SSCorps Decision: `REUSE`** — *Standardize SSCorps's external tool connectivity protocol on the MCP specification behind provider-independent `ToolAdapter` wrappers.*

---

## 3. `modelcontextprotocol/typescript-sdk`

1. **Repository & Docs:** https://github.com/modelcontextprotocol/typescript-sdk · https://modelcontextprotocol.io
2. **Owner & Release History:** `modelcontextprotocol` (`LF Projects, LLC`) · Created `2024-09-24` · Releases `2.5.0` (`2026-12-08`) / `2.0.0-alpha.0` (`pushed_at: 2026-12-17`).
3. **Maintenance & Bus Factor:** Very active (`13,934` stars, `2,518` forks, `801` open issues).
4. **Architecture & Stack:** TypeScript (`Node >=20`, `pnpm 10.26`) pnpm workspace implementing MCP client, server, Streamable HTTP, stdio, and OAuth helpers.
5. **Core Features & Limitations:** Primary TS/Node MCP implementation; `v2.x` API changes and shared-instance transport nuances require careful session isolation.
6. **Code Quality & Tests:** `typecheck`, `sync:snippets --check`, `check:skills`, `docs:check`, `lefthook`, Vitest/unit suites.
7. **Dependencies:** Node `>=20`, schema/validation twins, OAuth/HTTP transport utilities.
8. **License & Commercial Terms:**
   - *Source Code:* **`Apache-2.0`** in `package.json` (`LICENSE` reflects `MIT -> Apache-2.0` transition under LF Projects, LLC).
   - *Hosted Service:* None (SDK library).
   - *Commercial Integration:* Permissive `MIT`/`Apache-2.0` commercial usage; insulate behind SSCorps's `ToolAdapter`.
9. **Security Advisories & CVEs (Primary Verified via GitHub Advisories & MITRE):**
   - `SECURITY.md` present.
   - **Verified Repo Advisories (`modelcontextprotocol/typescript-sdk` GHSA):**
     - `GHSA-jm63-cq47-j5jp` / `CVE-2026-111770` (High, `2026-10-15`): Shared transport/server instances delivered one HTTP client's messages to another.
     - `GHSA-6qxp-vccf-f47h` / `CVE-2026-104850` (High, `2026-09-30`): OAuth client could send credentials to an authorization server chosen by the MCP server.
     - `GHSA-22jm-h49p-29qw` / `CVE-2026-111767` (High, `2026-10-02`): Experimental tasks not tied to creating session.
     - `GHSA-rvq5-wwqv-78pq` / `CVE-2026-111771` (Medium, `2026-10-05`) & `GHSA-6prh-2h8m-c8cw` / `CVE-2026-111769` (Medium, `2026-10-02`): Cross-service bearer token acceptance & cross-origin redirect credential forwarding.
   - **Related Ecosystem Advisories (Correct Attribution):** `CVE-2025-54073` occurred in third-party server `mcp-package-docs` (shell injection), and `CVE-2026-119025` occurred in npm dependency `open` (`7.2.0`–`<11.0.0`, PowerShell URL injection on Windows/WSL)—highlighting why downstream MCP servers/dependencies need strict `CISO` vetting.
10. **Issues & Community:** `801` open issues; very active TypeScript maintainer team.
11. **Historical Evolution:** Evolved from `v1.x` (`2024–2025`) to `v2.5.0` (`2026-12`) with SEP-3415 events and session hardening. *(Verified via releases & commits.)*
12. **SSCorps Decision: `REUSE`** — *Primary TypeScript MCP SDK behind SSCorps's `ToolAdapter`, strictly enforcing isolated per-session transport instances, pinned patched versions (`>=2.5.0`), loopback binds, and OAuth audience validation.*

---

## 4. `modelcontextprotocol/python-sdk`

1. **Repository & Docs:** https://github.com/modelcontextprotocol/python-sdk · https://modelcontextprotocol.io
2. **Owner & Release History:** `modelcontextprotocol` (`LF Projects, LLC` / initial Anthropic copyright) · Created `2024-09-24` · Release `v2.3.0` (`2026-10-02`, `pushed_at: 2026-12-15`).
3. **Maintenance & Bus Factor:** Very active (`25,184` stars, `4,255` forks, `189` open issues).
4. **Architecture & Stack:** Python (`>=3.11`) MCP client/server SDK with `uv` build constraints, Starlette/Uvicorn HTTP transport, `httpx`, and `typer` CLI.
5. **Core Features & Limitations:** Clean Python parity for MCP servers/clients used by orchestration workers; requires explicit session timeouts/reclamation and `$ref` SSRF hardening.
6. **Code Quality & Tests:** Strong `uv` constraint pinning, `pytest`, doc-sync checks.
7. **Dependencies:** Starlette, Uvicorn, `httpx`, `pydantic`, optional `rich` & `typer`.
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` & `pyproject.toml` verified).
   - *Hosted Service:* None (SDK library).
   - *Commercial Integration:* Unrestricted permissive MIT reuse behind SSCorps's `ToolAdapter`.
9. **Security Advisories & CVEs (Primary Verified via GitHub Advisories):**
   - `SECURITY.md` present.
   - **Verified Repo Advisories (`modelcontextprotocol/python-sdk` GHSA):**
     - `GHSA-84m7-p3x7-pcfv` / `CVE-2026-59951` (High, `2026-09-30`): Streamable HTTP sessions never reclaimed by default, retaining initialize payloads.
     - `GHSA-hvrp-rf83-w775` / `CVE-2026-52870` (High, `2026-06-05`): Experimental task handlers allowed any client to access/cancel other clients' tasks.
     - `GHSA-rwrf-2pqf-9j8j` / `CVE-2026-116686` (Medium, `2026-09-28`): Client fetched server-chosen `$ref` URLs during output-schema validation (SSRF vector).
     - `GHSA-w4fh-qvv9-3v23` / `CVE-2026-116684` (Medium, `2026-10-05`) & `GHSA-5h93-6whr-6q8j` / `CVE-2026-116685` (Medium, `2026-10-02`): Bearer token cross-service acceptance and cross-origin redirect header/body leakage.
10. **Issues & Community:** `189` open issues; widely used across Python AI frameworks (`crewai`, `agent-framework`, `sellbird`).
11. **Historical Evolution:** Progressed from `v1.x` (`2024–2025`) to `v2.3.0` (`2026-10`) with resilience fixes (`keep_open_on_network_error`, session event-store safeguards `2026-12`). *(Verified via commits & releases.)*
12. **SSCorps Decision: `REUSE`** — *Primary Python MCP SDK behind SSCorps's `ToolAdapter`, pinning `>=2.3.0`+, enforcing session expiration/reclamation, blocking remote schema `$ref` fetches, and disabling cross-origin credential redirects.*
