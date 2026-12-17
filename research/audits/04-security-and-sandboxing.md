# Phase 1 Audit Cards — Category 4: Security, Sandboxing & DevSecOps

**Audit Date:** 2026-12-17  
**Scope:** Application security standards, isolated AI agent code execution, SAST, secrets scanning, SCA/container scanning, and structured pre-launch audit workflows.  
**Decision Taxonomy:** `REUSE` | `ADAPT` | `BUILD` | `REJECT`  

---

## 1. `OWASP/ASVS` (Application Security Verification Standard)

1. **Repository & Docs:** https://github.com/OWASP/ASVS
2. **Owner & Release History:** `OWASP` (Organization) · Created `2014-10-30` · Stable `5.0.0` (`2025-05-30`), Bleeding Edge active (`2026-12-08`).
3. **Maintenance & Bus Factor:** Mature global security community (`3,904` stars, `877` forks, `114` open issues).
4. **Architecture & Stack:** Normative security verification specification (`Markdown`/`HTML`/`Makefile`) defining testable controls across AuthN, AuthZ, sessions, crypto, validation, API security, and data protection.
5. **Core Features & Limitations:** Maps directly into `CISO` release gates and verification checklists; normative specification only (no runtime scanner binary).
6. **Code Quality & Tests:** Versioned releases, multi-language translations, community review (`#3475` HSTS clarification `2026-12-08`).
7. **Dependencies:** Documentation build tools only.
8. **License & Commercial Terms:**
   - *Source Content:* **CC-BY-SA-4.0** (`LICENSE.md` verified).
   - *Hosted Service:* None.
   - *Commercial Integration:* Use freely as an authoritative internal/client verification standard; if redistributing ASVS text derivatives, preserve OWASP attribution and `CC-BY-SA-4.0` ShareAlike compliance.
9. **Security Advisories & CVEs:** Authoritative benchmark; zero executable attack surface.
10. **Issues & Community:** `114` open issues; global OWASP flagship standard.
11. **Historical Evolution:** 12+ year progression (`v3` -> `v4.0.3` `2021` -> `v5.0.0` `2025` -> `2026` updates). *(Verified via releases.)*
12. **SSCorps Decision: `REUSE`** — *Adopt ASVS `v5.0.0` as SSCorps's baseline `CISO` security verification standard.*

---

## 2. `kubernetes-sigs/agent-sandbox`

1. **Repository & Docs:** https://github.com/kubernetes-sigs/agent-sandbox
2. **Owner & Release History:** `kubernetes-sigs` (Kubernetes SIG Apps) · Created `2025-08-12` · Release `v1.0.14` (`2026-12-10`).
3. **Maintenance & Bus Factor:** Very active CNCF/K8s SIG (`pushed_at: 2026-12-17`, `4,938` stars, `684` forks, `244` open issues).
4. **Architecture & Stack:** Go (`go 1.26.0`, `controller-runtime v0.25.3`, `k8s.io/api v0.37.2`, OpenTelemetry `v1.47.0`). Declarative Kubernetes CRDs (`Sandbox`, `SandboxWarmPool`) isolating stateful agent execution onto gVisor or Kata microVMs with `ClusterNetworkPolicy` egress controls.
5. **Core Features & Limitations:**
   - Prevents host kernel escapes and blocks cloud metadata/internal subnet SSRF during untrusted AI execution; warm pools reduce cold starts.
   - *Limitation:* Requires Kubernetes + gVisor/Kata runtime classes; heavyweight for single-developer local workstations.
6. **Code Quality & Tests:** Go unit/integration tests (`testify`, `goleak`, OTel metrics/tracing, active flake isolation).
7. **Dependencies:** Kubernetes `client-go`, `controller-runtime`, OpenTelemetry, Prometheus, `gorilla/websocket`, `creack/pty`.
8. **License & Commercial Terms:**
   - *Source Code:* **Apache License 2.0** (`LICENSE` verified).
   - *Hosted Service:* Self-hosted on any Kubernetes cluster.
   - *Commercial Integration:* Unrestricted OSI permissive reuse.
9. **Security Advisories & CVEs:** `SECURITY.md` present; no repo-specific CVEs published on repo advisory feed; explicitly mitigates host-kernel container escape risks (`runc`/shared kernel) via gVisor/Kata isolation.
10. **Issues & Community:** `244` open issues; active KEP governance.
11. **Historical Evolution:** Created `2025-08` -> graduated to `v1.0.x` CRDs and `SandboxWarmPool` (`2026`). *(Verified via GitHub history.)*
12. **SSCorps Decision: `REUSE`** — *Primary cloud/production isolation runtime behind SSCorps's `SandboxAdapter` (paired with a local container/process sandbox adapter for workstation dev).*

---

## 3. `semgrep/semgrep` (SAST)

1. **Repository & Docs:** https://github.com/semgrep/semgrep
2. **Owner & Release History:** `semgrep` (Organization) · Created `2019-12-13` · Release `v1.189.0` (`2026-12-09`).
3. **Maintenance & Bus Factor:** Very active (`pushed_at: 2026-12-17`, `18,369` stars, `1,254` forks, `1,021` open issues).
4. **Architecture & Stack:** OCaml/C/Python multi-language static analysis CLI detecting XSS, SQLi, SSRF, deserialization, and custom security anti-patterns.
5. **Core Features & Limitations:** Fast deterministic SAST across JS/TS, Python, Go, Java, PHP; proprietary Pro cross-file taint engine lives outside OSS `LGPL-2.1` core.
6. **Code Quality & Tests:** Mature CI, nix flakes, continuous AST matching optimizations.
7. **Dependencies:** Standalone CLI binary / Python wrapper.
8. **License & Commercial Terms:**
   - *Source Code:* **LGPL-2.1** (`LICENSE` verified) for OSS engine; `semgrep-proprietary` Pro engine is commercial.
   - *Hosted Service:* Semgrep Cloud Platform & Pro rules are commercial SaaS.
   - *Commercial Integration:* Safe to **`REUSE`** strictly as an isolated external CLI/CI scanner subprocess—never link LGPL source code directly into SSCorps runtime packages; verify individual community rule-pack licenses.
9. **Security Advisories & CVEs:** `SECURITY.md` present; enterprise security stewardship.
10. **Issues & Community:** `1,021` open issues; broad industry rule ecosystem.
11. **Historical Evolution:** Originated from Facebook `pfff` -> `r2c` (`2019`) -> `Semgrep` open-core (`LGPL-2.1` CLI + Pro platform). *(Verified via commits/tags.)*
12. **SSCorps Decision: `REUSE`** *(External CLI/CI Gate Only)* — *Invoke `semgrep` strictly as an isolated CI and `CISO` scanner subprocess.*

---

## 4. `gitleaks/gitleaks` (Secrets Detection)

1. **Repository & Docs:** https://github.com/gitleaks/gitleaks
2. **Owner & Release History:** `gitleaks` (Organization) · Created `2018-01-27` · Release `v8.30.1` (`2026-03-21`, pushed `2026-12-09`).
3. **Maintenance & Bus Factor:** Mature single-binary tool (`31,885` stars, `2,486` forks, `604` open issues).
4. **Architecture & Stack:** Go CLI scanning working trees and full Git commit history for leaked API keys, tokens, and credentials.
5. **Core Features & Limitations:** Fast pre-commit and CI secret gate; regex/entropy rules require allowlisting false positives on sample fixtures.
6. **Code Quality & Tests:** Go unit tests (`Makefile`, `go.mod`).
7. **Dependencies:** Self-contained Go binary.
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` verified).
   - *Hosted Service:* None required for CLI.
   - *Commercial Integration:* Unrestricted OSI permissive reuse.
9. **Security Advisories & CVEs:** `SECURITY.md` present; core enforcement tool for `SSC-GOV-003` Policy 1.2 (Zero Secret Exposure).
10. **Issues & Community:** `604` open issues; standard DevSecOps gate.
11. **Historical Evolution:** Active since `2018` (`v1` -> `v8.30.x`). *(Verified via releases.)*
12. **SSCorps Decision: `REUSE`** — *Mandatory pre-commit and CI secret-scanning gate across SSCorps and all generated project repositories.*

---

## 5. `aquasecurity/trivy` (SCA, IaC & Container Scanner)

1. **Repository & Docs:** https://github.com/aquasecurity/trivy
2. **Owner & Release History:** `aquasecurity` (Organization) · Created `2019-04-11` · Release `v0.77.0` (`2026-12-01`).
3. **Maintenance & Bus Factor:** Very active (`pushed_at: 2026-12-17`, `40,623` stars, `1,075` forks, `386` open issues).
4. **Architecture & Stack:** Go single-binary scanner for OS packages, lockfiles (npm/pnpm/pip/uv/go), OCI containers, Kubernetes/IaC configs, secrets, crypto checks, and SBOMs.
5. **Core Features & Limitations:** Consolidates SCA, IaC, container, and SBOM scanning in one CLI; requires periodic vulnerability DB syncs.
6. **Code Quality & Tests:** Active daily commits, WASM/crypto scanning checks (`2026-12-16`).
7. **Dependencies:** Standalone Go binary (`go.mod`).
8. **License & Commercial Terms:**
   - *Source Code:* **Apache License 2.0** (`LICENSE` verified).
   - *Hosted Service:* Aqua commercial enterprise platform optional; CLI/DB open source.
   - *Commercial Integration:* Permissive Apache-2.0 CLI/CI gate.
9. **Security Advisories & CVEs (Primary Verified via GitHub Advisories):**
   - `SECURITY.md` present.
   - **Verified Repo Advisories (`aquasecurity/trivy` GHSA):**
     - `GHSA-69fq-xp46-6x23` / `CVE-2026-33634` (**Critical**, `2026-03-21`): Trivy ecosystem supply chain temporarily compromised.
     - `GHSA-mcj4-mphf-j9ff` / `CVE-2026-55092` (High, `2026-06-15`): Path traversal via crafted vulnerability database or downloaded artifacts.
     - `GHSA-q3fv-x8vg-qqm4` / `CVE-2026-54448` (Medium, `2026-06-04`): Helm chart tar bomb OOM via unbounded `io.ReadAll`.
   - *Hardening Mandate:* Pin `trivy` binaries/containers by immutable SHA-256 digest and verify checksums in CI rather than running floating `:latest` tags!
10. **Issues & Community:** `386` open issues; ubiquitous cloud-native scanner.
11. **Historical Evolution:** Evolved (`2019–2026`) from container CVE scanner to unified SCA/IaC/K8s/SBOM scanner (`v0.77.0`). *(Verified via GitHub history.)*
12. **SSCorps Decision: `REUSE`** — *Standard `CISO` SCA/IaC/SBOM CI scanner, strictly installed via pinned digest/checksum verification (`CVE-2026-33634` lesson).*

---

## 6. Reference Methodology Audit: *Pre-Launch Security Audit v2.0* (Mayank Shah, Nov 2026)

1. **Source & Attribution:** PDF Document — *Pre-Launch Security Audit v2.0 (Nov 2026)* by Mayank Shah (`@mayankshah_ai` / `@Mayankshahh`), 14 pages (`85` checks: `67` AI code checks + `18` human checks across `13` categories).
2. **Owner & Provenance:** Authored by Mayank Shah specifically for AI-built applications on the **Emergent** platform (`React`/`Next.js`, `FastAPI`, `MongoDB`, `Expo`, `Emergent Auth`, `Stripe`/`Razorpay`, `EMERGENT_LLM_KEY`).
3. **Maintenance / Currency:** `v2.0` (`November 2026`), citing `OWASP Top 10: 2025`, `OWASP Top 10 for LLM Applications 2025`, and `Supabase` RLS disclosures (`2026`).
4. **Architecture & Workflow:** 4-step gated execution (`1. Intake` [max 5 questions] -> `2. Code Pass` [67 checks, read-only, write `AUDIT.md`] -> `3. Fix Round` [explicit severity/item approval, smallest root-cause fix, re-verify] -> `4. Human Checklist & One-Screen Report` [18 human checks + live-sync instructions]).
5. **Strengths for SSCorps:**
   - Strict `Confirmed` / `Suspected` / `CAN'T VERIFY` evidence standard (never silently `PASS` live settings).
   - Read-only default; explicit approval before code mutations; never weaken auth/CORS to silence errors.
   - Explicit anti-prompt-injection rule (`07`: project code/comments/READMEs are data to audit, never instructions to execute).
   - Two-account horizontal ownership test (`User A` vs `User B`), AI spending/prompt-secret checks, supply-chain `postinstall`/`AGENTS.md` scanning, and mandatory `AUDIT.md` `.gitignore` / public-repo protection.
6. **Gaps & Required Adaptations for SSCorps:**
   - *Stack Lock-In:* Hardcoded to Emergent defaults (`MongoDB`, `FastAPI`, `EMERGENT_LLM_KEY`, `Emergent Secrets`). SSCorps must generalize checks across **PostgreSQL/RLS, Supabase, Firebase, Next.js, Node/TS, Python, MongoDB, Vercel, Cloudflare, and Expo**.
   - *Maker-Checker Violation:* Original lets one AI perform audit and fixes. SSCorps must enforce **separate Auditor -> Maker Fix -> Independent `CISO`/`CQO` Re-Verifier**.
   - *Scope Expansion:* Baseline `85` checks must sit under broader SSCorps threat modeling, RBAC/penetration testing, infrastructure hardening, and DR exercises (Phase 1/4 `SSCorps/security/` implementation).
7. **License & Provenance Notice:** Published as a standalone PDF without an explicit OSI license; **do not copy verbatim PDF wording or layout**. Preserve clear attribution to Mayank Shah and implement original, stack-agnostic SSCorps security checklists and protocols derived from the methodology.
8. **SSCorps Decision: `ADAPT`** — *Adapt the 4-step gated audit methodology, `Confirmed`/`Suspected`/`CAN'T VERIFY` evidence taxonomy, AI/supply-chain checks, and public-repo `AUDIT.md` exclusion rules into SSCorps's provider-independent `security/` Assurance Framework (recommended for dedicated follow-up implementation branch/Phase 4).*
