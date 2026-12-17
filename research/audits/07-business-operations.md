# Phase 1 Audit Cards — Category 7: Business Operations (Sales & Customer Support)

**Audit Date:** 2026-12-17  
**Scope:** Automated B2B lead discovery/outreach (`Sellbird`) and open-source customer support / ITSM platforms (`Helpy`, `FreeITSM`).  
**Decision Taxonomy:** `REUSE` | `ADAPT` | `BUILD` | `REJECT`  

---

## 1. `ethanplusai/sellbird` *(formerly Harvey)*

1. **Repository & Docs:** https://github.com/ethanplusai/sellbird · https://sellbird.ai
2. **Owner & Release History:** `ethanplusai` (User account) · Created `2026-03-12` · Latest release `0.5.0` (`2026-11-25`, `pushed_at: 2026-12-17`).
3. **Maintenance & Bus Factor:** Very active (`11,664` stars, `2,292` forks, `174` open issues); single primary owner (`ethanplusai`, DCO required for contributions). **Workstation vs. Repo State:** Installed strictly as a user-global Antigravity IDE plugin (`~/.gemini/config/plugins/sellbird/` `v0.5.0`) + workstation binary (`~/.local/bin/sellbird.exe`); **zero third-party code or dependencies are installed inside the `SSCorps` repository.**
4. **Architecture & Stack:** Python (`>=3.11`) local-first outreach platform combining `FastAPI`, `uvicorn`, `mcp`, `playwright`, `beautifulsoup4`, `dnspython`, `aiosmtplib`, `aiosqlite`, `keyring`, and `pydantic`. Includes prospect discovery, email verification, BANT/ICP/MEDDIC qualification, LAARC objection playbooks, and local outbox/MCP control.
5. **Core Features & Limitations:**
   - Local-first outbox requiring **explicit manual human approval** before sending emails or resuming campaigns.
   - *Data-Store Limitation:* Uses local `aiosqlite`—not built for multi-tenant PostgreSQL/RLS enterprise SaaS hosting.
6. **Code Quality & Tests:** `pyproject.toml`, Docker Compose setup, structured sales/outreach markdown playbooks (`references/*.md`), DCO governance.
7. **Dependencies:** `fastapi`, `uvicorn`, `mcp>=2.3,<3`, `playwright`, `beautifulsoup4`, `dnspython`, `aiosmtplib`, `aiosqlite`, `keyring`, `pydantic`.
8. **License & Commercial Terms:**
   - *Source Code:* **`AGPL-3.0-only`** (`LICENSE` & `pyproject.toml` verified for `0.4.0+`; earlier `0.3.x` releases under `Harvey` were `MIT`).
   - *Hosted Service:* None required (runs locally with user's LLM/email infrastructure; check `sellbird.ai` terms if managed offerings appear).
   - *Commercial Integration (`CLO` Hard Gate):* **Do NOT link, import, or bundle Sellbird source code into SSCorps core runtime or hosted multi-tenant SaaS offerings**, as `AGPL-3.0` triggers full network-service source disclosure obligations. Permitted ONLY as an **unmodified, isolated local operator tool invoked via `sellbird_mcp`** under `CLO` + Human CEO approval; otherwise **`BUILD`** a clean `MIT`/`Apache-2.0` outreach adapter natively inside SSCorps.
9. **Security Advisories & CVEs:**
   - `SECURITY.md` present; `0` published repo security advisories on GitHub feed (`2026-12-17`).
   - Local threat model binds dashboard/MCP tokens to loopback (`127.0.0.1`), stores creds in OS `keyring`, and enforces manual outbox approval.
   - *Regulatory Mandate:* All outbound use must comply with anti-spam, consent, and privacy laws (`CAN-SPAM`, `GDPR`, India `DPDP Act 2023`, opt-out lists).
10. **Issues & Community:** `174` open issues, active PR activity (`#361` `2026-12-11`).
11. **Historical Evolution:** Created `2026-03` as `Harvey` (`MIT`, `0.3.0`) -> rebranded to `Sellbird` at `0.4.0` (`2026-11-18`) and **relicensed to `AGPL-3.0-only`** -> `0.5.0` added MCP/UI dock. *(Verified via releases & `LICENSE`.)*
12. **SSCorps Decision: `ADAPT`** *(Strictly Isolated Local Operator MCP Adapter Only — Subject to `CLO` & Human CEO Approval; `BUILD` Native Module for Multi-Tenant SaaS)* — *Never embed `AGPL-3.0` Sellbird code into SSCorps runtime or hosted services.*

---

## 2. `helpyio/helpy`

1. **Repository & Docs:** https://github.com/helpyio/helpy
2. **Owner & Release History:** `helpyio` (Organization) · Created `2015-04-01` · Last release `2.8.0` (`2020-02-28`).
3. **Maintenance & Bus Factor:** **STALLED / UNMAINTAINED** — Last commit `2021-10-20`, last push `2023-03-08` (`2,466` stars, `490` forks, `229` open issues).
4. **Architecture & Stack:** Ruby on Rails **`4.2.11.1`** (End-of-Life Rails 4), PostgreSQL (`pg ~> 0.20.0`), jQuery, Turbolinks, Summernote, Docker Compose (`Gemfile` verified).
5. **Core Features & Limitations:** Email ticketing, forums, and knowledge base built on obsolete web/Rails patterns without AI-agent or multi-tenant `RLS` readiness.
6. **Code Quality & Tests:** Legacy Rails 4 gems (`nokogiri >= 1.10.4`, `rails 4.2.11.1`).
7. **Dependencies:** Outdated EOL Ruby/Rails 4 gem tree.
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` verified).
   - *Hosted Service:* None.
   - *Commercial Integration:* Legally permissive, technically disqualified.
9. **Security Advisories & CVEs:** Historical `SECURITY.md` present, but **EOL Rails `4.2.11.1` carries unpatched framework CVE exposure** and legacy attachment/XSS surfaces.
10. **Issues & Community:** `229` unresolved issues; dormant since `2021`.
11. **Historical Evolution:** Active (`2015–2020`) -> abandoned after `2021-10`. *(Verified via `Gemfile` & commits.)*
12. **SSCorps Decision: `REJECT`** — *Unmaintained EOL Rails `4.2.11.1` stack poses an unacceptable `CISO` risk. Do not install or fork.*

---

## 3. `edmozley/freeitsm`

1. **Repository & Docs:** https://github.com/edmozley/freeitsm · https://freeitsm.co.uk
2. **Owner & Release History:** `edmozley` (Individual user) · Created `2026-02-07` · Release `6.7.0` (`2026-12-14`).
3. **Maintenance & Bus Factor:** High single-maintainer velocity (`pushed_at: 2026-12-14`, `149` stars, `48` forks, `24` open issues); **high solo-maintainer bus-factor risk**.
4. **Architecture & Stack:** Plain PHP (`8.1–8.4`) + MySQL `8.0+` + Docker (`docker-compose.yml`), 24 monolithic ITSM modules (tickets, CMDB, changes, LMS, multi-channel email/WhatsApp/Telegram/Slack/Teams, BYOK AI chat widget).
5. **Core Features & Limitations:** Broad standalone ITSM feature set, but **stack mismatch** with SSCorps's TypeScript/Python + PostgreSQL core and lacks standardized multi-maintainer enterprise governance.
6. **Code Quality & Tests:** Rapid feature cadence; underwent an independent external security audit (Erlend Volden) identifying multi-tenant portal scoping issues that were subsequently patched and documented.
7. **Dependencies:** PHP `8.1–8.4`, MySQL `8.0+`, Docker (no root `composer.json` manifest present).
8. **License & Commercial Terms:**
   - *Source Code:* **MIT License** (`LICENSE` verified, Copyright 2026 Ed Mozley).
   - *Hosted Service:* None (self-hosted).
   - *Commercial Integration:* Permissive MIT, but incompatible stack and bus-factor profile.
9. **Security Advisories & CVEs:** `SECURITY.md` present; independent audit findings around multi-company portal mailbox scoping reinforce SSCorps's strict `RLS` and tenant-isolation requirements.
10. **Issues & Community:** Small community (`149` stars, `24` open issues).
11. **Historical Evolution:** Created `2026-02` -> reached `6.7.0` (`2026-12`) across 10 months of rapid solo releases. *(Verified via releases & commits.)*
12. **SSCorps Decision: `REJECT`** *(Core Stack)* — *Reject integrating the PHP/MySQL monolith; reference its MIT ticket/SLA/multi-channel routing UX conceptually while **`BUILD`ing** SSCorps Client Support on our unified PostgreSQL + TypeScript/Python stack (or evaluating modern TS/Postgres MIT alternatives in Phase 2–3 if needed).*
