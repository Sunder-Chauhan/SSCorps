# SSCorps — Phase 1 License, Security & Risk Matrix

**Document ID:** SSC-RES-002  
**Audit Date:** 2026-12-17  
**Reviewers:** Research & OSINT + `CLO` (Licensing) + `CISO` (Security) + `CQO` (Verification)  
**Governing Policy:** [GOVERNANCE-POLICIES.md](../company/GOVERNANCE-POLICIES.md) (`SSC-GOV-003` Policies 1 & 4)  
**Decision Taxonomy:** `REUSE` | `ADAPT` | `BUILD` | `REJECT`  

---

## 1. License Classification Legend

- **Tier A — Permissive OSI (`MIT`, `Apache-2.0`, `ISC`, `PostgreSQL`):** Cleared for commercial use, modification, and redistribution with standard copyright/notice retention (`Apache-2.0` adds explicit patent grant).
- **Tier B — Attribution / Weak Copyleft (`CC-BY-4.0`, `CC-BY-SA-4.0`, `LGPL-2.1`):** Permitted within strict bounds:
  - `CC-BY-4.0`: Retain required author attribution.
  - `CC-BY-SA-4.0`: ShareAlike applies if redistributing derivative specification text; use as internal/reference checklist or keep derivatives under `CC-BY-SA-4.0`.
  - `LGPL-2.1`: Safe when invoked as an isolated external CLI/CI tool; never link directly into proprietary SSCorps runtime code.
- **Tier C — Dual / Open-Core (`MIT` Core + Proprietary `EE` / Hosted SaaS):** Permitted strictly on verified `MIT` core paths; exclude `ee/` proprietary folders unless commercially licensed.
- **Tier D — Network Copyleft / Non-OSI Source-Available (`AGPL-3.0-only`, `PolyForm Shield 1.0.0`):** Blocked from embedding/linking in proprietary or commercial multi-tenant SaaS products (`CLO` + Human CEO gate).

---

## 2. Consolidated Matrix (All 32 Audited Repositories)

| Project | Source License | Hosted / SaaS Terms | Commercial Integration Boundary | Primary-Verified Security / Maintenance Risk | Canonical Decision |
|---|---|---|---|---|---|
| `langchain-ai/langgraph` | `MIT` (Tier A) | Optional LangGraph Server/LangSmith proprietary SaaS | Permissive MIT library wrapped behind `OrchestrationAdapter` | `GHSA-fvww-7h3r-vfhp`, `GHSA-4hm6-w6qq-w73v`, `GHSA-47pj-3jcm-6whg`, `CVE-2025-67644`, `CVE-2025-68664` | **`ADAPT`** |
| `crewAIInc/crewAI` | `MIT` (Tier A) | Optional CrewAI Enterprise SaaS | Permissive, but rejected as core dependency due to coupling & CVEs | `GHSA-wp6h-6xxh-g8fp`, `GHSA-r7cq-p8qg-7h3w`, `CVE-2026-2275`, `CVE-2026-62240` | **`REJECT`** |
| `microsoft/agent-framework` | `MIT` (Tier A) | Optional Azure / Foundry commercial hosting | Permissive MIT SDK behind `OrchestrationAdapter` | `GHSA-4532-fhjf-wq2q`, `GHSA-8j78-92fm-c727`, `GHSA-f92h-h85c-p8w6` | **`ADAPT`** |
| `Significant-Gravitas/AutoGPT` | **Dual: `PolyForm Shield 1.0.0` (`autogpt_platform/`) / `MIT` (outside)** (Tier D/A) | Managed `agpt.co` commercial SaaS | **Blocked:** PolyForm Shield non-compete; `classic/` security-unsupported | `GHSA-jqh7-c84w-36vf`, `GHSA-p55h-7x25-pp6g`, `GHSA-6f2g-95mv-mgwv`, `GHSA-wfr2-333w-xrqc`, `GHSA-458m-58gm-8cr9` | **`REJECT`** |
| `mem0ai/mem0` | `Apache-2.0` (Tier A) | Optional Mem0 Cloud proprietary SaaS | Self-hosted/library Apache-2.0 behind `MemoryAdapter` | `GHSA-5324-3w58-qpp2` (`CVE-2026-116575`), `CVE-2026-59706`, `CVE-2026-49948`, `posthog` dep | **`ADAPT`** |
| `pgvector/pgvector` | `PostgreSQL` (Tier A) | Standard Postgres extension (any host) | Unrestricted commercial reuse inside ACID PostgreSQL | Minimal; inherits PostgreSQL `RLS` & network isolation (`11` open issues) | **`REUSE`** |
| `langfuse/langfuse` | **Open-Core: `MIT` Core + `ClickHouse EE`** (Tier C) | Langfuse Cloud SaaS / EE License (`ee/`) | Consume MIT Core via OTLP `TelemetryAdapter`; exclude `ee/` | `GHSA-2524-j966-gfgh`, `GHSA-pvq7-vvfj-p98x`, `GHSA-w9pw-c549-5m6w`; heavy self-host stack | **`ADAPT`** |
| `open-telemetry/opentelemetry-js` | `Apache-2.0` (Tier A) | None (client/collector SDK) | Unrestricted commercial reuse with PII span scrubbing | Low; active CNCF maintenance | **`REUSE`** |
| `open-telemetry/opentelemetry-python` | `Apache-2.0` (Tier A) | None (client/collector SDK) | Unrestricted commercial reuse with PII span scrubbing | Low; active TLS/timeout hardening (`2026-12`) | **`REUSE`** |
| `OWASP/ASVS` | `CC-BY-SA-4.0` (Tier B) | None (specification) | Reference standard for `CISO` gates; preserve ShareAlike on text derivatives | Zero executable attack surface (`v5.0.0`) | **`REUSE`** |
| `kubernetes-sigs/agent-sandbox` | `Apache-2.0` (Tier A) | Self-hosted Kubernetes cluster | Permissive Apache-2.0 cloud sandbox behind `SandboxAdapter` | Requires K8s + gVisor/Kata; active CNCF SIG (`v1.0.14`) | **`REUSE`** |
| `semgrep/semgrep` | `LGPL-2.1` (OSS) + Proprietary Pro (Tier B) | Semgrep Cloud / Pro Rules SaaS | External CLI/CI scanner subprocess only; never link LGPL source | Check community rule-pack licenses separately | **`REUSE`** |
| `gitleaks/gitleaks` | `MIT` (Tier A) | None (local/CI CLI) | Unrestricted commercial CLI/pre-commit secret scanner | Low; single Go binary (`v8.30.1`) | **`REUSE`** |
| `aquasecurity/trivy` | `Apache-2.0` (Tier A) | Optional Aqua commercial platform | Permissive CI SCA/IaC/SBOM scanner pinned by SHA-256 digest | `GHSA-69fq-xp46-6x23` (`CVE-2026-33634` Critical supply chain), `GHSA-mcj4-mphf-j9ff` | **`REUSE`** |
| `anthropics/skills` | **Mixed (Per-folder `Apache-2.0`; no root LICENSE)** (Tier A/Check) | None (agent skill files) | Adopt `SKILL.md` format; inspect per-folder license before copying code | Prompt/skill poisoning risk requires `CISO`/`CQO` vetting | **`ADAPT`** |
| `modelcontextprotocol/modelcontextprotocol` | `MIT -> Apache-2.0` + `CC-BY-4.0` docs (Tier A/B) | None (open spec) | Permissive open protocol standard behind `ToolAdapter` | Active LF Projects governance (`2026-07-28`) | **`REUSE`** |
| `modelcontextprotocol/typescript-sdk` | `Apache-2.0` (`MIT` transition) (Tier A) | None (SDK library) | Permissive SDK pinned `>=2.5.0` behind `ToolAdapter` | `GHSA-jm63-cq47-j5jp`, `GHSA-6qxp-vccf-f47h`, `GHSA-22jm-h49p-29qw`, `GHSA-rvq5-wwqv-78pq`, `GHSA-6prh-2h8m-c8cw` | **`REUSE`** |
| `modelcontextprotocol/python-sdk` | `MIT` (Tier A) | None (SDK library) | Permissive SDK pinned `>=2.3.0` behind `ToolAdapter` | `GHSA-84m7-p3x7-pcfv`, `GHSA-hvrp-rf83-w775`, `GHSA-rwrf-2pqf-9j8j`, `GHSA-w4fh-qvv9-3v23`, `GHSA-5h93-6whr-6q8j` | **`REUSE`** |
| `mobbin/mobbin-mcp-server` | `MIT` (setup docs) | **Proprietary Commercial SaaS** (`api.mobbin.com/mcp`) | Optional paid UX reference only; never redistribute Mobbin assets | Requires paid Pro/Team/Enterprise plan; OAuth scope | **`ADAPT`** |
| `21st-dev/magic-mcp` | `ISC` (proxy/CLI wrapper) | Hosted 21st.dev SaaS & community registry | Use `@21st-dev/cli`/MCP for discovery; check per-snippet licenses | Legacy `magic-mcp` proxy deprecated; verify imported UI snippets | **`ADAPT`** |
| `meta/astryx` | `MIT` (Tier A) | None (npm/CLI/local MCP) | Primary React 19 + StyleX design system (`core` + `cli` exact pin) | Commits project UI to React 19 + StyleX (`v0.7.27`) | **`REUSE`** |
| `lucasmarkes/hairline` | `MIT` (Tier A) | None | Optional zero-dependency SVG craft asset | Single maintainer; mitigated by zero runtime deps (`v0.5.1`) | **`REUSE`** |
| `Nutlope/hallmark` | `MIT` (Tier A) | None (local `sloplint` + themes) | Enforce Floor rules + `sloplint` on new web pages; check photo credits | Scoped strictly to new pages/explicit redesigns (`v2.0.0`) | **`REUSE`** |
| `heydamir/unslop` | `CC-BY-4.0` (Tier B) | None (local skill + `snapshot.mjs`) | Permitted with **mandatory `@heydamir` attribution** | Restrict `snapshot.mjs` to authorized local/staging URLs | **`REUSE`** |
| `webpro-nl/knip` | `ISC` (Tier A) | None (local/CI CLI) | Unrestricted dev/CI dead-code gate | Monorepo entrypoint tuning needed (`6.56.2`) | **`REUSE`** |
| `kucherenko/jscpd` | `MIT` (Tier A) | None (local/CI CLI) | Unrestricted dev/CI duplication gate (use v5+ Rust engine) | Avoid legacy JS v3/v4 transitive deps (`v5.4.3`) | **`REUSE`** |
| `pahen/madge` | `MIT` (Tier A) | None (local/CI CLI) | Interim dev-only CLI while replacing with active analyzer | **Stalled releases (`2024-08`)**; legacy `inflight` transitive warning | **`ADAPT`** |
| `btd/rollup-plugin-visualizer` | `MIT` (Tier A) | None (build plugin) | Dev/CI Vite/Rollup bundle auditor only | Exclude generated `stats.html` from deployed bundles (`v7.3.0`) | **`REUSE`** |
| `aidenybai/react-scan` | `MIT` (Tier A) | None (dev tool) | Local/staging React render diagnostics only | Never ship in production builds (`0.5.7`) | **`REUSE`** |
| `ethanplusai/sellbird` | **`AGPL-3.0-only`** (`0.4.0+`) (Tier D) | Local-first operator tool (`sellbird.ai` separate) | **Never link or host as multi-tenant SaaS**; local unmodified MCP only (`CLO` gate) | AGPL network copyleft; solo owner; anti-spam & consent controls | **`ADAPT`** |
| `helpyio/helpy` | `MIT` (Tier A) | None | Disqualified technically and for security | **Unmaintained (`2021` commit, EOL Rails `4.2.11.1`)** | **`REJECT`** |
| `edmozley/freeitsm` | `MIT` (Tier A) | None (self-hosted PHP) | Study ticket/SLA UX only; reject PHP/MySQL stack integration | Solo maintainer bus factor; historical multi-tenant portal audit | **`REJECT`** |

---

## 3. Non-Repository Methodology & Pattern Assessments

| Reference Artifact | Source / Provenance | Adaptation Boundary | Canonical Decision |
|---|---|---|---|
| **PostgreSQL Durable Checkpointing & Event Sourcing** | `langgraph-checkpoint-postgres` (`MIT`) + Postgres ACID patterns | Build native SSCorps state machine on PostgreSQL (`UUID` + `RLS` + Pydantic/Zod JSON schemas + idempotency keys; zero `pickle`) | **`BUILD`** |
| **Pre-Launch Security Audit v2.0 (Nov 2026)** | PDF by Mayank Shah (`@mayankshah_ai`) — No explicit OSI license | **Do not copy verbatim text**; preserve author attribution; adapt 4-step gated audit + 85-check taxonomy into stack-agnostic SSCorps `security/` framework with maker-CISO-CQO separation and private/gitignored `AUDIT.md` | **`ADAPT`** |

---

## 4. Binding `CLO` & `CISO` Adoption Rules

1. **Zero Proprietary Linkage to `AGPL` or `PolyForm Shield`:** Neither `AutoGPT` (`autogpt_platform/`) nor `Sellbird` (`0.4.0+`) may enter SSCorps's core codebase or hosted SaaS offerings. `Sellbird` may run strictly as an unmodified, standalone local operator MCP server under `CLO` + Human CEO sign-off; multi-tenant SaaS outreach requires `BUILD`ing an original `MIT`/`Apache-2.0` module.
2. **Exclude `Langfuse EE` Directories:** Any self-hosted Langfuse sink uses MIT Core only via OpenTelemetry; `ee/` directories are off-limits without a commercial ClickHouse/Langfuse Enterprise License.
3. **Immutable Supply-Chain Pinning:** Informed by `aquasecurity/trivy` (`GHSA-69fq-xp46-6x23` / `CVE-2026-33634`) and framework CVEs, CI tools and runtime dependencies must be pinned by lockfile hashes / SHA-256 digests rather than floating tags.
4. **Distinguish Repo Code from Hosted SaaS & Snippets:** `Mobbin MCP` (`api.mobbin.com/mcp`) and `21st.dev` registry snippets carry commercial SaaS / per-snippet terms separate from their `MIT`/`ISC` client wrappers.
5. **Attribution Preservation:** Maintain `CC-BY-4.0` credit for `Unslop` (`Damir Sokolovsky`), `CC-BY-SA-4.0` notices for `OWASP ASVS`, provenance credit for Mayank Shah's *Pre-Launch Security Audit v2.0* methodology, and `MIT`/`Apache-2.0`/`ISC` notices.
