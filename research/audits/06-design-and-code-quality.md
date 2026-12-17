# Phase 1 Audit Cards — Category 6: Design Intelligence, UI Craft & Code Quality Toolchain

**Audit Date:** 2026-12-17  
**Scope:** UI/UX pattern research, design systems, interactive SVG craft, anti-AI-slop enforcement, and automated codebase quality scanners (`CONSTITUTION.md` §§12–13).  
**Decision Taxonomy:** `REUSE` | `ADAPT` | `BUILD` | `REJECT`  

---

## Part A — Design & UI Engineering Candidates

### 1. `mobbin/mobbin-mcp-server` (Mobbin MCP)
1. **Repository & Docs:** https://github.com/mobbin/mobbin-mcp-server · https://docs.mobbin.com/mcp/features
2. **Owner & Release History:** `mobbin` (`Mobbin Pte. Ltd.`) · Created `2026-05-20` · No tagged releases (`pushed_at: 2026-10-27`).
3. **Maintenance & Bus Factor:** `81` stars, `7` forks, `0` open issues — thin setup/documentation repo pointing to Mobbin's hosted commercial server.
4. **Architecture & Stack:** Hosted proprietary SaaS Streamable HTTP MCP server (`https://api.mobbin.com/mcp`) with OAuth client configuration; repository itself contains docs and license only.
5. **Core Features & Limitations:** Queries 600,000+ real product screens/flows for UX benchmarking. **Requires paid Mobbin Pro/Team/Enterprise plan**; currently NOT installed in this local environment.
6. **Code Quality & Tests:** Documentation-only repo (`README.md` + `LICENSE`).
7. **Dependencies:** Streamable HTTP MCP client + OAuth + commercial Mobbin subscription.
8. **License & Commercial Terms:**
   - *Source Code (Repo Docs/Config):* **MIT License** (`Copyright (c) 2026 Mobbin Pte. Ltd.`).
   - *Hosted Service & Assets:* **Commercial Proprietary SaaS** governed by Mobbin Terms of Service.
   - *Commercial Integration:* Use strictly for UX pattern inspiration when a paid Mobbin plan is authorized; never scrape or redistribute Mobbin screenshots/assets inside shipped products.
9. **Security Advisories & CVEs:** No `SECURITY.md` in repo; OAuth tokens scoped to Mobbin API.
10. **Issues & Community:** `0` open issues; official companion repo to Mobbin SaaS.
11. **Historical Evolution:** Launched `2026-05`, updated MCP client setup docs through `2026-10`. *(Verified via commits.)*
12. **SSCorps Decision: `ADAPT`** *(Optional Paid UX Research Reference)* — *Integrate behind an optional UI/UX research adapter only when Human CEO authorizes a Mobbin subscription; keep SSCorps design workflows fully functional without it.*

---

### 2. `21st-dev/magic-mcp` (21st.dev MCP & `@21st-dev/cli`)
1. **Repository & Docs:** https://github.com/21st-dev/magic-mcp · https://21st.dev/mcp
2. **Owner & Release History:** `21st-dev` (Organization) · Created `2025-02-19` · Compatibility proxy `0.2.3` (`2026-09-09`, `pushed_at: 2026-12-09`).
3. **Maintenance & Bus Factor:** Active (`7,086` stars, `610` forks, `11` open issues). *(Installed only as a host-workstation user plugin `21st-dev` `v1.1.0`; zero packages installed in `SSCorps`.)*
4. **Architecture & Stack:** TypeScript (`@21st-dev/magic` is now a legacy compatibility proxy; active architecture uses `npx @21st-dev/cli` + hosted 21st MCP tools `search`, `get_component`, `get_theme`, `get_usage` + `.21st/design.json`).
5. **Core Features & Limitations:** Rapid React/Tailwind component discovery (`init --design-context` & `review` work unauthenticated; hosted AI `generate` requires 21st AI credits/account).
6. **Code Quality & Tests:** TypeScript build (`tsc`), npm trusted publishing CI.
7. **Dependencies:** `@types/node`, `shx`, `typescript` (proxy); CLI pulled via `@21st-dev/cli`.
8. **License & Commercial Terms:**
   - *Source Code (Proxy & CLI Wrapper):* **ISC License** (`LICENSE` & `package.json` verified).
   - *Hosted Service & Registry Snippets:* Hosted 21st MCP is governed by 21st.dev platform terms; **individual community UI components retrieved from the registry may carry their own licenses** and must be verified per import!
   - *Commercial Integration:* Use strictly as an accelerated discovery/scaffolding source via `@21st-dev/cli` / MCP, never locking SSCorps UI architecture to 21st's hosted generation service.
9. **Security Advisories & CVEs:** No `SECURITY.md` in `magic-mcp` repo; validate imported UI code with TypeScript, ESLint, and `CISO`/`CTO` checks (`no blind copy-paste`).
10. **Issues & Community:** `11` open issues; active 2026 transition (`#94` shipped 9 agent skills).
11. **Historical Evolution:** Started as `magic-mcp` (`2025-02`) -> transitioned into **21st MCP & `@21st-dev/cli`** (`2026`). *(Verified via `package.json` & commits.)*
12. **SSCorps Decision: `ADAPT`** — *Use modern `@21st-dev/cli` / MCP (not deprecated `magic-mcp`) as an optional UI component accelerator for React/Tailwind projects, gated by per-snippet license and quality review.*

---

### 3. `meta/astryx` (Astryx Design System)
1. **Repository & Docs:** https://github.com/meta/astryx · https://astryx.atmeta.com
2. **Owner & Release History:** `meta` (`Meta Platforms, Inc.`) · Created `2026-01-09` · Release `v0.7.27` (`2026-12-16`, `pushed_at: 2026-12-17`).
3. **Maintenance & Bus Factor:** Extremely active (`36,511` stars, `2,811` forks, `930` open issues). *(Installed only as a host-workstation user plugin `astryx` `v0.7.27`; zero packages installed in `SSCorps`.)*
4. **Architecture & Stack:** TypeScript pnpm monorepo (`@astryxdesign/core`, `@astryxdesign/cli`, `@astryxdesign/charts`, `richtext`, `vega`, StyleX tokens, React 19) designed specifically for AI-agent composability.
5. **Core Features & Limitations:** 150+ accessible components, StyleX token enforcement (bans raw hex/px overrides), Playwright accessibility (`test:a11y-contract`) & interaction contracts. *Limitation:* Commits UI projects to React 19 + StyleX when chosen (existing Tailwind/CSS stacks should stay consistent unless migrating intentionally).
6. **Code Quality & Tests:** Exceptional — Vitest unit/browser/perf suites, Playwright a11y contracts, palette-engine generation verification, package-boundary checks.
7. **Dependencies:** React 19, StyleX, `@astryxdesign/core` + `@astryxdesign/cli` (exact version pin required between core and CLI).
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` verified, Copyright Meta Platforms, Inc.).
   - *Hosted Service:* None (self-contained npm packages + local CLI/MCP).
   - *Commercial Integration:* Unrestricted permissive MIT reuse.
9. **Security Advisories & CVEs:** `SECURITY.md` present; backed by Meta Open Source security disclosure process.
10. **Issues & Community:** `930` open issues; daily multi-maintainer activity.
11. **Historical Evolution:** Open-sourced `2026-01` from Meta's StyleX design-system work and rapidly iterated to `v0.7.27` (`2026-12`). *(Verified via commits & releases.)*
12. **SSCorps Decision: `REUSE`** — *Primary MIT design system for SSCorps Command Center and greenfield React 19 UI builds (used selectively alongside stack-neutral adapters for non-React/existing Tailwind projects).*

---

### 4. `lucasmarkes/hairline` (Hairline Isometric Figures)
1. **Repository & Docs:** https://github.com/lucasmarkes/hairline · https://hairline.lucasmarkes.com
2. **Owner & Release History:** `lucasmarkes` (Lucas Marques) · Created `2026-10-01` · Release `v0.5.1` (`2026-10-14`, `pushed_at: 2026-11-13`).
3. **Maintenance & Bus Factor:** Single author (`5,054` stars, `333` forks, `7` open issues); low operational risk due to zero runtime dependency footprint. *(Installed only as a host-workstation user plugin `hairline` `v0.1.0`; zero packages installed in `SSCorps`.)*
4. **Architecture & Stack:** TypeScript pnpm/Turborepo monorepo (`Node >=22`, `esbuild`, `ajv`, `typescript`) compiling zero-dependency pointer-reactive isometric SVG figures and standalone HTML artifacts.
5. **Core Features & Limitations:** Distinctive interactive technical visuals for empty states and landing pages; single-purpose illustration scope.
6. **Code Quality & Tests:** Includes `typecheck`, `test`, `test:browser`, `validate.mjs`, and `look.mjs` automated render checks.
7. **Dependencies:** Zero runtime dependencies in generated figures; dev tooling uses `esbuild`, `ajv`, `turbo`, `typescript`.
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` verified, Copyright Lucas Marques).
   - *Hosted Service:* None.
   - *Commercial Integration:* Unrestricted permissive MIT reuse.
9. **Security Advisories & CVEs:** No `SECURITY.md`; minimal attack surface (pure SVG/DOM geometry, zero network or backend footprint).
10. **Issues & Community:** `7` open issues; focused scope.
11. **Historical Evolution:** Launched `2026-10` -> `v0.5.1` adding `hairline-create` and `hairline-adopt` agent skills. *(Verified via commits & releases.)*
12. **SSCorps Decision: `REUSE`** — *Optional MIT visual-craft tool for bespoke technical product and empty-state graphics.*

---

### 5. `Nutlope/hallmark` (Hallmark Design Skill)
1. **Repository & Docs:** https://github.com/Nutlope/hallmark · https://www.usehallmark.com
2. **Owner & Release History:** `Nutlope` (Together AI / Nutlope) · Created `2026-04-27` · Version `2.0.0` (`pushed_at: 2026-11-11`).
3. **Maintenance & Bus Factor:** Active (`70,932` stars, `4,056` forks, `92` open issues). *(Installed only as a host-workstation user plugin `hallmark` `v2.0.0`; zero packages installed in `SSCorps`.)*
4. **Architecture & Stack:** CSS/JS agent skill + 50-theme catalog + `sloplint.mjs` Playwright/browser craft linter enforcing a 16-rule non-waivable Floor (color/font tokens, `:focus-visible`, `prefers-reduced-motion`, zero invented metrics, no AI-tell gradients).
5. **Core Features & Limitations:** Prevents generic AI landing pages on new builds; explicitly restricted to new pages/explicit `/hallmark redesign` (not silent refactoring of existing design systems).
6. **Code Quality & Tests:** CI test runner (`ci: run every test file in one step`) and browser-rendered `sloplint.mjs` validation.
7. **Dependencies:** Minimal Node/Playwright execution for `sloplint.mjs`.
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (verified in GitHub repo and local `hallmark/skills/hallmark/LICENSE`).
   - *Hosted Service:* None (skill runs locally; verify individual photo attribution if pulling bundled openly licensed photography).
   - *Commercial Integration:* Permissive MIT reuse.
9. **Security Advisories & CVEs:** `.github/SECURITY.md` present (`2026-11-11`); dev-time UI craft validator only.
10. **Issues & Community:** `92` open issues, `70k+` stars — widely adopted anti-slop baseline.
11. **Historical Evolution:** Created `2026-04` -> `v2.0` (`2026`) expanded themes to 50 and added browser `sloplint`. *(Verified via README & commits.)*
12. **SSCorps Decision: `REUSE`** — *Embed Hallmark Floor rules and `sloplint` checks into SSCorps UI/UX & `CQO` visual acceptance gates for new web pages.*

---

### 6. `heydamir/unslop` (Unslop UI Auditor)
1. **Repository & Docs:** https://github.com/heydamir/unslop · https://heydamir.design/unslop
2. **Owner & Release History:** `heydamir` (Damir Sokolovsky) · Created `2026-10-29` · Active (`pushed_at: 2026-12-11`).
3. **Maintenance & Bus Factor:** Single author + community PRs (`31,042` stars, `2,087` forks, `20` open issues). *(Installed only as a host-workstation user plugin `unslop` `v0.1.0`; zero packages installed in `SSCorps`.)*
4. **Architecture & Stack:** Skill instructions + visual anti-pattern catalog + `snapshot.mjs` utility guiding a 9-pass redline cleanup (`spacing -> color -> icons -> copy -> type -> layout -> details -> visuals -> motion`) including RTL and CJK typography guidance.
5. **Core Features & Limitations:** Audits and refines *existing* UI screens while preserving existing features and stack; skill-guidance tool rather than a standalone UI library.
6. **Code Quality & Tests:** Markdown specifications + Playwright/DOM snapshot capture script.
7. **Dependencies:** Node/Playwright only when running `snapshot.mjs`.
8. **License & Commercial Terms:**
   - *Source Code & Content:* **CC-BY-4.0** (`LICENSE` verified).
   - *Hosted Service:* None.
   - *Commercial Integration:* Commercial use permitted **with mandatory attribution** to Damir Sokolovsky (`@heydamir`) wherever adapted or copied.
9. **Security Advisories & CVEs:** No `SECURITY.md`; restrict `snapshot.mjs` strictly to authorized local/staging URLs (`CISO` SSRF hygiene).
10. **Issues & Community:** `20` open issues; active RTL/CJK localization PRs (`#60`).
11. **Historical Evolution:** Created `2026-10` from the "Unslopping" series; added CJK & RTL typography references (`2026-12`). *(Verified via commits.)*
12. **SSCorps Decision: `REUSE`** *(With `CC-BY-4.0` Attribution)* — *Standard UI/UX post-build craft & anti-slop audit pass complementing Hallmark.*

---

## Part B — Engineering Code Quality Toolchain (`CONSTITUTION.md` §13)

### 7. `webpro-nl/knip`
1. **Repository & Docs:** https://github.com/webpro-nl/knip · https://knip.dev
2. **Owner & Release History:** `webpro-nl` (Lars Kappert) · Created `2022-10-04` · Release `6.56.2` (`2026-12-16`).
3. **Maintenance & Bus Factor:** Very active (`pushed_at: 2026-12-16`, `12,859` stars, `613` forks, only `19` open issues); ships CLI + `@knip/mcp` (`0.0.42`).
4. **Architecture & Stack:** TypeScript AST + 100+ framework-plugin analyzer detecting unused files, exports, types, and `package.json` dependencies.
5. **Core Features & Limitations:** Eliminates AI-generated dead code and orphaned dependencies; complex monorepos require tuned `knip.json` entrypoints.
6. **Code Quality & Tests:** Comprehensive TypeScript monorepo test suite; compiler-host architecture.
7. **Dependencies:** TypeScript compiler APIs + Node runtime (`packages/knip/package.json` verified).
8. **License & Commercial Terms:**
   - *Source Code:* **ISC License** (`LICENSE` & `package.json` verified).
   - *Hosted Service:* None.
   - *Commercial Integration:* Unrestricted permissive OSI reuse (`devDependencies`/CI).
9. **Security Advisories & CVEs:** No root `SECURITY.md` detected; runs strictly offline as a static dev/CI analyzer.
10. **Issues & Community:** `19` open issues; widely adopted across modern TS monorepos.
11. **Historical Evolution:** Evolved (`2022–2026`) into a plugin-rich TS v5+ compiler-host analyzer (`v6.56.2`) adding `@knip/mcp` (`2026`). *(Verified via releases & commits.)*
12. **SSCorps Decision: `REUSE`** — *Mandatory `npx knip` CI/local dead-code gate on all JavaScript/TypeScript projects.*

---

### 8. `kucherenko/jscpd`
1. **Repository & Docs:** https://github.com/kucherenko/jscpd · https://jscpd.dev
2. **Owner & Release History:** `kucherenko` (Andrey Kucherenko) · Created `2013-05-29` · Release `v5.4.3` (`2026-11-08`, `pushed_at: 2026-12-17`).
3. **Maintenance & Bus Factor:** Very active (`6,705` stars, `288` forks, `75` open issues; OpenSSF Scorecard & Best Practices badges).
4. **Architecture & Stack:** **v5+ Rust engine** supporting 224 languages/formats using rolling Rabin-Karp token hashing, SARIF/JSON/HTML reporters, complexity/dead-code flags, git-history trends, and an MCP server.
5. **Core Features & Limitations:** Catches AI copy-paste duplication across 220+ languages; threshold tuning (`min-tokens`) required to avoid test-fixture noise.
6. **Code Quality & Tests:** Rust CI workflows, coverage tracking, SARIF schema compliance.
7. **Dependencies:** Self-contained v5 Rust binary / npm wrapper (note: avoid unpinned legacy v3/v4 JS versions that carried old transitive dependency flags).
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` verified).
   - *Hosted Service:* None.
   - *Commercial Integration:* Unrestricted permissive MIT reuse (`devDependencies`/CI).
9. **Security Advisories & CVEs:** `SECURITY.md` present; OpenSSF Best Practices verified; pin v5+ Rust engine (`>=5.4.3`).
10. **Issues & Community:** `75` open issues; active 2026 Rust maintenance (`#1392` `2026-12-17`).
11. **Historical Evolution:** 13-year evolution (`2013` JS token analyzer -> `2026` v5 Rust engine rewrite + MCP server). *(Verified via README & releases.)*
12. **SSCorps Decision: `REUSE`** — *Mandatory `npx jscpd src` (v5+) CI/review duplication gate.*

---

### 9. `pahen/madge`
1. **Repository & Docs:** https://github.com/pahen/madge
2. **Owner & Release History:** `pahen` (Patrik Henningsson) · Created `2012-05-20` · Release `v8.0.0` (`2024-08-05`, last code commit `2024-08-05`, `pushed_at: 2026-01-21`).
3. **Maintenance & Bus Factor:** **Slow / Stalled maintenance** (`10,193` stars, `355` forks, `130` open issues — no releases in 2+ years; single maintainer).
4. **Architecture & Stack:** JavaScript (`Node >=18`) module dependency graph builder and `--circular` detector for CJS/AMD/ES6/TypeScript (`lib/api`, `bin/cli.js`).
5. **Core Features & Limitations:** Simple `npx madge --circular src` CLI; lags behind newest TypeScript syntax and relies on aging transitive packages.
6. **Code Quality & Tests:** ESLint + Mocha test suite (`package.json` verified).
7. **Dependencies:** Legacy JS AST traversal tree (community audits note deprecated transitive `inflight` dependency warnings).
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` & `package.json` verified).
   - *Hosted Service:* None.
   - *Commercial Integration:* Permissive MIT dev-only CLI (never bundle in production dependencies).
9. **Security Advisories & CVEs:** No `SECURITY.md` detected; aging transitive dev-dependency surface—run strictly as an ephemeral CI/local dev check.
10. **Issues & Community:** `130` open issues; lagging TS compatibility reports.
11. **Historical Evolution:** Active (`2012–2024` up to `v8.0.0`) -> minimal activity post-`2024-08`. *(Verified via commits & releases.)*
12. **SSCorps Decision: `ADAPT`** *(Interim Dev-Only CLI — Replaceable)* — *Use `npx madge --circular src` behind SSCorps's quality-check adapter while evaluating actively maintained circular-dependency replacements (`oxlint`, `dpdm`, or ESLint `import/no-cycle`) during Phase 3–5.*

---

### 10. `btd/rollup-plugin-visualizer` (Vite Bundle Visualizer)
1. **Repository & Docs:** https://github.com/btd/rollup-plugin-visualizer
2. **Owner & Release History:** `btd` (Denis Bardadym) · Created `2016-10-25` · Release `v7.3.0` (`2026-11-24`).
3. **Maintenance & Bus Factor:** Active (`2,428` stars, `81` forks, only `7` open issues, pushed `2026-11-24`).
4. **Architecture & Stack:** TypeScript plugin + CLI generating treemap/sunburst/network HTML/JSON bundle-size reports across Vite, Rollup, and Rolldown.
5. **Core Features & Limitations:** Visualizes bloated client dependencies and code-splitting effectiveness; specific to Rollup/Vite/Rolldown bundlers (use webpack/Turbopack equivalents for non-Vite apps).
6. **Code Quality & Tests:** `oxlint`, `prettier`, `tsc`, unit + consumer compatibility test matrix (`package.json` verified).
7. **Dependencies:** Minimal build-time TypeScript/Rollup peer plugin dependencies.
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` & `package.json` verified).
   - *Hosted Service:* None.
   - *Commercial Integration:* Unrestricted permissive MIT reuse (`devDependencies`).
9. **Security Advisories & CVEs:** No `SECURITY.md` detected; clean supply-chain record; build-time artifact generator only (ensure generated `stats.html` reports remain excluded from deployed `dist/` bundles).
10. **Issues & Community:** `7` open issues; active Vite/Rolldown support (`2026-11`).
11. **Historical Evolution:** Maintained since `2016` across Rollup -> Vite -> Rolldown (`v7.3.0`). *(Verified via commits & releases.)*
12. **SSCorps Decision: `REUSE`** — *Standard bundle-size audit tool for Vite/Rollup/Rolldown frontends.*

---

### 11. `aidenybai/react-scan`
1. **Repository & Docs:** https://github.com/aidenybai/react-scan · https://react-scan.million.dev
2. **Owner & Release History:** `aidenybai` (Million Software, Inc.) · Created `2024-09-02` · Tag `v0.4.3` / package `0.5.7` (`pushed_at: 2026-12-11`).
3. **Maintenance & Bus Factor:** Active (`21,880` stars, `393` forks, `77` open issues).
4. **Architecture & Stack:** TypeScript runtime React fiber profiler highlighting unnecessary re-renders via UI overlays (`npx react-scan`).
5. **Core Features & Limitations:** Rapidly exposes expensive React re-renders during QA; strictly a **development/staging diagnostic tool** (production CSP legitimately blocks runtime script injection, and recent commit `#470` also points users to `React Doctor`).
6. **Code Quality & Tests:** Playwright E2E overlay tests (`#459`), dead-code cleanup (`#457`).
7. **Dependencies:** React fiber instrumentation & overlay UI packages (`packages/scan/package.json`).
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` verified, Million Software, Inc.).
   - *Hosted Service:* None required for CLI/package.
   - *Commercial Integration:* Permissive MIT reuse **strictly in local development and QA profiling** (excluded from production builds).
9. **Security Advisories & CVEs:** `SECURITY.md` added `2026-12-11`; never ship `react-scan` scripts into production builds.
10. **Issues & Community:** `77` open issues; strong React ecosystem adoption.
11. **Historical Evolution:** Released `2024-09` -> matured to `0.5.x` with Playwright overlay tests and security policy (`2026-12`). *(Verified via commits.)*
12. **SSCorps Decision: `REUSE`** *(Development & QA Profiling Only)* — *Integrate into local/staging React performance audits; verify stripped from production bundles.*
