# Phase 1 Audit Cards — Category 3: Observability & Evaluation

**Audit Date:** 2026-12-17  
**Scope:** Agent execution tracing, token/cost monitoring, evaluations, and Command Center telemetry spine.  
**Decision Taxonomy:** `REUSE` | `ADAPT` | `BUILD` | `REJECT`  

---

## 1. `langfuse/langfuse`

1. **Repository & Docs:** https://github.com/langfuse/langfuse
2. **Owner & Release History:** `langfuse` (Copyright 2023–2026 **ClickHouse, Inc.**) · Created `2023-05-18` · Release `v4.99.0` (`2026-12-15`).
3. **Maintenance & Bus Factor:** Very active (`pushed_at: 2026-12-17`, `38,734` stars, `4,488` forks, `1,382` open issues).
4. **Architecture & Stack:** TypeScript pnpm monorepo (`Node 26`, `pnpm 12.23`, Next.js web UI, async worker, PostgreSQL + ClickHouse + Redis + S3/Blob via `docker-compose.yml`), built natively on OpenTelemetry (`OTel`). Provides tracing, evals, prompt management, and AI Gateway.
5. **Core Features & Limitations:**
   - Rich LLM trace visualization, token/cost analytics, dataset evals, and OTLP ingestion.
   - *Operational Weight:* Self-hosting v3/v4 requires ClickHouse + PostgreSQL + Redis + Object Storage—heavy for lightweight local-first setups.
   - *License Boundary:* `ee/` directories are proprietary commercial code, not MIT.
6. **Code Quality & Tests:** Strong monorepo tooling (`turbo`, `typecheck`, `scan:client-bundle` script, worker/web tests).
7. **Dependencies:** Full-stack Next.js, ClickHouse, PostgreSQL, Redis, OpenTelemetry.
8. **License & Commercial Terms:**
   - *Source Code:* **OPEN-CORE (`MIT` Core + `Langfuse Enterprise License` — `NOASSERTION`)** (`LICENSE` & `ee/LICENSE` verified directly).
     - Core platform outside `ee/`, `web/src/ee/`, `worker/src/ee/`, `packages/shared/src/server/ee/` is **MIT Expat**.
     - Modules inside `ee/` directories require a valid commercial **Langfuse Enterprise License** with ClickHouse, Inc. / Langfuse GmbH for non-dev/production use.
   - *Hosted Service:* Langfuse Cloud is commercial SaaS.
   - *Commercial Integration:* Safe only when consuming MIT Core or OTLP export without relying on `ee/` modules or locking Command Center state into Langfuse.
9. **Security Advisories & CVEs (Primary Verified via GitHub Advisories):**
   - `SECURITY.md` present; active bundle security scanning in CI.
   - **Verified Repo Advisories (`langfuse/langfuse` GHSA):**
     - `GHSA-2524-j966-gfgh` / `CVE-2026-41487` (Low, `2026-04-17`): Improper RBAC in LLM connection management allowed `member` users to retrieve stored LLM provider API keys.
     - `GHSA-pvq7-vvfj-p98x` / `CVE-2026-24055` (Medium, `2026-01-21`): Unauthenticated Slack OAuth install allowed linking Slack to an arbitrary project.
     - `GHSA-w9pw-c549-5m6w` / `CVE-2025-65107` (Medium, `2025-11-19`): SSO account takeover via CSRF/phishing.
10. **Issues & Community:** `1,382` open issues; rapid development backed by ClickHouse.
11. **Historical Evolution:** Started (`2023`) as lightweight MIT Postgres tracing -> v3 migrated to ClickHouse -> v4 (`2026`) expanded into AI Gateway + OTel ingestion under ClickHouse, Inc. *(Verified via repo files & releases.)*
12. **SSCorps Decision: `ADAPT`** — *Connect as an optional OTLP trace/eval backend (`TelemetryAdapter`) strictly using MIT Core (zero `ee/` dependencies), while building SSCorps's authoritative Command Center telemetry & approval plane natively on PostgreSQL + OpenTelemetry.*

---

## 2. `open-telemetry/opentelemetry-js`

1. **Repository & Docs:** https://github.com/open-telemetry/opentelemetry-js · https://opentelemetry.io
2. **Owner & Release History:** `open-telemetry` (CNCF Organization) · Created `2019-05-10` · Releases `v3.2.0` / `v2.12.2` (`2026-12-16`).
3. **Maintenance & Bus Factor:** High multi-vendor CNCF maintenance (`pushed_at: 2026-12-17`, `3,558` stars, `1,234` forks, `265` open issues).
4. **Architecture & Stack:** Modular TypeScript SDKs (`@opentelemetry/api`, SDK, OTLP exporters) for Node.js and browsers implementing OpenTelemetry distributed tracing, metrics, and context propagation.
5. **Core Features & Limitations:**
   - Vendor-neutral telemetry export across SSCorps Command Center, PostgreSQL collectors, Langfuse, Grafana, or Jaeger.
   - *Limitation:* Instrumentation plumbing only; requires custom redaction processors and a collector/UI backend.
6. **Code Quality & Tests:** Mature CI, strict API/SDK SemVer contracts, security hardening commits (`fix(core): limit the depth of nested attribute values (#7499)` `2026-12-16`).
7. **Dependencies:** Clean modular `@opentelemetry/*` packages (`package.json` verified).
8. **License & Commercial Terms:**
   - *Source Code:* **Apache License 2.0** (`LICENSE` verified).
   - *Hosted Service:* None (client/collector SDK).
   - *Commercial Integration:* Unrestricted OSI permissive reuse with patent grant.
9. **Security Advisories & CVEs:** No root `SECURITY.md` in repo (CNCF OpenTelemetry org security policy). Requires custom span processors to strip secrets, tokens, and PII before OTLP export.
10. **Issues & Community:** `265` open issues; CNCF industry standard.
11. **Historical Evolution:** Merged OpenTracing + OpenCensus (`2019`) -> v1/v2/v3 modular JS SDKs (`2021–2026`). *(Verified via GitHub history.)*
12. **SSCorps Decision: `REUSE`** — *Mandatory telemetry SDK for all SSCorps TypeScript/Node services and Command Center instrumentation.*

---

## 3. `open-telemetry/opentelemetry-python`

1. **Repository & Docs:** https://github.com/open-telemetry/opentelemetry-python · https://opentelemetry.io
2. **Owner & Release History:** `open-telemetry` (CNCF Organization) · Created `2019-05-07` · Release `1.46.1/0.67b1` (`2026-12-04`).
3. **Maintenance & Bus Factor:** High multi-vendor CNCF maintenance (`pushed_at: 2026-12-17`, `2,757` stars, `1,127` forks, `452` open issues).
4. **Architecture & Stack:** Python API and SDK (`opentelemetry-api`, `opentelemetry-sdk`, OTLP gRPC/HTTP exporters) with broad agent-framework adoption (`microsoft/agent-framework`, `crewAI`).
5. **Core Features & Limitations:**
   - Unified traces/metrics/logs matching TS runtime via OTLP; supports GenAI semantic conventions.
   - *Limitation:* Must configure exporter timeouts and custom PII/secret redaction processors.
6. **Code Quality & Tests:** `pyproject.toml`, automated release pipelines, active security/timeout hardening (`fix(otlp-grpc): fail closed for grpcs/tls endpoints` `2026-12-16`).
7. **Dependencies:** Clean core Python packaging with optional OTLP gRPC/HTTP extras.
8. **License & Commercial Terms:**
   - *Source Code:* **Apache License 2.0** (`LICENSE` verified).
   - *Hosted Service:* None.
   - *Commercial Integration:* Unrestricted OSI permissive reuse.
9. **Security Advisories & CVEs:** No root `SECURITY.md` in repo (CNCF org policy); `2026-12-16` commit specifically hardened fail-closed TLS verification for `otlp-grpc`.
10. **Issues & Community:** `452` open issues; CNCF flagship Python observability SDK.
11. **Historical Evolution:** Established `2019` -> mature v1.46+ API/SDK (`2026`). *(Verified via GitHub history.)*
12. **SSCorps Decision: `REUSE`** — *Mandatory telemetry SDK for all SSCorps Python agents, orchestration workers, and verification pipelines.*
