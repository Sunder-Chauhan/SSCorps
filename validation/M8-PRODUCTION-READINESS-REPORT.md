# Production-Readiness & Expansion Report (M8)

**Document ID:** SSC-VAL-P9-001  
**Date:** 2026-12-19  
**Phase / milestone:** Phase 9 — Pilot Projects, Expansion & Reusable Packaging (`M8`), per [SSC-PLAN-001](../MASTER-EXECUTION-PLAN.md)  
**Subject:** branch `feat/phase-5-9-mvp` at `17abbc3` (CLI `2b407d2`, pilot fix `17abbc3`). Builds on the M7 evidence in [SSC-VAL-P8-001](M7-MVP-EVALUATION-REPORT.md).  
**Status:** MAKER REPORT. **Human CEO approved 2026-12-19** (SSC-VAL-P9-002 D2). The `CQO` and `CISO` confirmations are still open, and the production gaps in §4 remain. Nothing in this report was published, deployed or released. No client was contacted.

**Verdict in one line:** SSCorps is a working, locally installable MVP that has been piloted internally against a mock model. **It is not production-ready.** §4 lists what stands between it and production; most items need a human decision, not more code.

## 1. M8 exit criteria (SSC-PLAN-001 §M8)

| Criterion | What exists | Status | Label |
|---|---|---|---|
| End-to-end pilot delivered | One **internal** pilot, run by the maker on a local install with the mock provider (§2). No client pilot: it needs client contact, which is not authorised. | Partly met (internal only, mock model) | CONFIRMED (maker run) |
| Installable CLI: `sscorps init` / `install` / `start` | `packages/cli`: `init`, `install`, `start`, `doctor`, `onboard` and `session`, bundled to one file (`dist/sscorps.mjs`). A packed tarball was installed into an empty folder, and `sscorps`, `doctor` and `init` ran from it (§3). | Met locally | CONFIRMED (maker run) |
| `npx sscorps …` from a registry | Not published. Publishing is a `Tier 4` external release; it is not authorised, and it is blocked on the outbound licence and on VER-P8-CLO-005..007. | Not met (by decision) | CANNOT_VERIFY |
| Reusable project onboarding adapters | `sscorps onboard <manifest>`: a strict JSON manifest (name and budget ceiling; unknown fields refused) creates a project and its budget in one transaction, and `start` serves it. There are no repository, ticket-system or document importers yet. | Minimal | CONFIRMED (maker run) |
| Expand departments, integrations, learning loops | Not started. The MVP has engineering, marketing and CQO verifiers, with sandbox connectors only. | Not met | — |

## 2. Pilot

The details are in [SSC-VAL-P8-001 §2.1](M7-MVP-EVALUATION-REPORT.md). In summary:

- **Path:** `sscorps install` → `sscorps onboard packages/cli/examples/project.example.json` → `sscorps start` → the Command Center at `127.0.0.1:5173`.
- **Run:** one directive produced a 3-task AI plan. The tasks went through maker, senior reviewer, independent verifier (3 of 3 pass), a `CQO` clearance, a `CLO` clearance and a Tier 4 approval. Two sandbox effects were committed (`repo.commit`, `content.publish`). Spend was 0.001010 at mock prices.
- **Gates held.** The `human_ceo` session could not clear the CQO gate, and the CLO session could not give the Tier 4 approval.
- **What the pilot proves:** the install path and the governed workflow work end to end on one machine.
- **What it does not prove:** model quality, real cost, multi-user operation and client value. All CANNOT_VERIFY with the mock provider and one operator.
- **Who clicked:** the approvals were the AI maker using local test sessions. They are not governance decisions.

Defects found by the pilot:

| ID | Defect | Status |
|---|---|---|
| PILOT-001 | `sscorps start` read the projects on an unscoped connection. RLS returned none, so it crashed after the control plane and gateway had started, leaving both orphaned. | Discovery fixed in `17abbc3`, with a database test. Cleanup is partial: on Windows a missing shell-launched command is not caught (VER-P8R2-001) |
| PILOT-002 | On Windows, hard-killing the supervisor leaves its 27 children running. Ctrl+C is fine. | Open: needs a job object or PID-file cleanup |
| PILOT-003 | Denied requests are audited with actor `control-plane`, not the human principal who was refused. | Open: folded into VER-P8-CISO-003 (audit log) |

## 3. Packaging

- **Bundle.** `node packages/cli/build.ts` bundles the CLI with rolldown (MIT, dev-only) into `dist/sscorps.mjs`. It writes `THIRD-PARTY-NOTICES.txt` from the modules actually bundled, and **fails the build** on any licence outside MIT/ISC/BSD/Apache/0BSD. Bundled licences: MIT, ISC and BSD-3-Clause (fast-uri).
- **Package state.** The package stays `private: true` and `UNLICENSED`. `bin`, `files` and `engines` (`node >= 24`) are set for a later publish.
- **Secrets on install.** `init` generates every key, id and database password. A password published in this repository is never kept: `install` rotates an existing database owner away from it, and `db:dev-roles` refuses it (VER-P8-CISO-001).
- **Licence gaps before any publish (CLO, SSC-VAL-P8-004):**
  - no outbound licence or `LICENSE` file (CLO-005);
  - no `NOTICE` (CLO-006);
  - the package name, a CLA and npm's terms are not cleared (CLO-007);
  - the licence gate does not yet cover the Python build backend or the container image (CLO-003).

## 4. Production-readiness gaps

Each item says who must act. "Code" items can be built in a later phase once authorised. The others are decisions.

| # | Gap | Owner |
|---|---|---|
| 1 | Choose a model provider and authorise spend (`OQ-ARC-04`). Until then every quality, hallucination and cost number is the mock's. | Human CEO |
| 2 | A real provider adapter must cap max tokens so cost ≤ reservation (VER-P8-CISO-004 precondition), and size reservations per model. | Code, then CISO |
| 3 | Secret store and per-tenant binding keys (`OQ-ARC-05`). Separate OS service accounts per trust zone; today every process can read `.env`. | Human CEO + CISO |
| 4 | Identity provider for humans (`OQ-ARC-01`). Local HMAC sessions are for development only. | Human CEO + CISO |
| 5 | Tamper-evident audit log with real principals (VER-P8-CISO-003, CISO-005, PILOT-003). | Code, then CISO |
| 6 | PERF-P8-001: the RLS policy rewrite for vector search at scale, under CISO review (SSC-VAL-P8-003 §4). | Code, then CISO + ADR |
| 7 | Privacy: data schema, redaction and counsel review before any real personal data (VER-P8-CLO-008). DRAFT PENDING QUALIFIED HUMAN LEGAL COUNSEL REVIEW. | CLO + counsel |
| 8 | Outbound licence (CLO-005..007). The MPL-2.0 exceptions (CLO-001) were accepted on 2026-12-19 (SSC-VAL-P9-002 D5). | CLO office, Human CEO |
| 9 | VER-P6-011 was ruled by the Human CEO on 2026-12-19 (the CEO may clear an office gate). Proposed `ADR-ARC-015` still awaits `CISO`/`CLO`/`CQO` assurance, and the PDP is unchanged (SSC-VAL-P9-002 D4). | CISO, CLO, CQO |
| 10 | Defence in depth (VER-P8-CISO-008): CSP and `frame-ancestors`, session `kind`/`aud`, credential `jti`, image digest pin (CISO-007). | Code, then CISO |
| 11 | PILOT-002 supervisor cleanup; real connectors (all effects are sandbox-only today); deployment target and backups. | Code + Human CEO |
| 12 | Milestone decisions: `M4`–`M6` were approved on 2026-12-19. `M7` and `M8` were approved on 2026-12-19, once SSC-VAL-P8-005 met the condition (SSC-VAL-P9-002 D1, D2). | Done |

### 4.1 Status after the production-readiness work of 2026-12-19

Built on `feat/phase-5-9-mvp` after decisions D6–D9 (SSC-VAL-P9-002 §4). Every row is the **maker's own check**: tests, the full gate and live local runs. None of it is independent verification, and no `CISO`, `CLO` or `CQO` clearance is claimed.

| # | Status | Evidence (commit; maker check) | Still needed |
|---|---|---|---|
| 1 | Provider chosen (D6). No spend authorised. | — | Human CEO stores a key (`sscorps secrets set ANTHROPIC_API_KEY`) and authorises spend. All quality and cost figures are still the mock's. |
| 2 | Code done; corrected after independent verification. | `135d76b`, `05a894c`: hard `max_tokens` from the reservation. Billed refusals and truncated answers are now charged at real cost, a lost answer is charged the whole reservation, and the SDK never retries. Before `05a894c` that spend went unrecorded and one call could cost up to 3× its reservation. | CISO review. The server-side refusal fallback is deliberately not used: a declined attempt and its rescue are both billed, which would break the bound. |
| 3 | Code done. | `65ba856`: AES-256-GCM store, key outside the repo (owner-only ACL), per-zone injection. | CISO review. Separate OS service accounts per zone are not built. |
| 4 | Code done; live sign-in passed locally. | `209d8e9`, `1db99c1`, `2dc5d54` (production needs an https issuer; discovery must match it; algorithm bound to key type): OIDC (RS256/ES256, JWKS, exact issuer, audience, PKCE S256, step-up via `auth_time`). Local Keycloak: sign-in, then 16 of 16 API calls 200. | CISO review; a production IdP and its users. |
| 5 | Code done. | `eea203b`: keyed hash chain, writer recorded by the database, denied requests audited with the human principal; `sscorps audit verify`. | CISO review. The database owner can still rebuild the chain, so the head must be anchored outside the database (the backup prints it). |
| 6 | Not started. | — | Code, then CISO and an ADR. |
| 7 | Redaction code done (maker-checked). | `1f686f8`: secrets, email, international phone, Luhn cards, mod-97 IBANs, US SSN, UK NINO, Indian PAN, Verhoeff Aadhaar, applied before memory and the event log (`2dc5d54` widened card and IBAN matching). | Raw model output is still kept in the insert-only `exec.checkpoint` (`worker.py`), and directive objectives in insert-only audit detail (`orchestrator.ts`); it cannot be erased. No name detection, no privacy schema (consent, subject keys, erasure). The CLO condition "no real personal data" stands. DRAFT PENDING QUALIFIED HUMAN LEGAL COUNSEL REVIEW. |
| 8 | Licence adopted (D9). | `0c539e8`, `4891d09`: Apache-2.0, notices in every build; the licence gate now also covers the build backend and container images. | CLO: three exceptions PENDING (pathspec MPL-2.0 in the build backend; pgvector and Keycloak images), CLO-007, counsel review. |
| 9 | Unchanged. | — | CISO, CLO, CQO assurance on proposed `ADR-ARC-015`. |
| 10 | Code done. | `877f731`, `209d8e9`: API CSP `default-src 'none'`, `frame-ancestors 'none'`, session `kind`/`aud`, credential `jti`, Postgres and Keycloak pinned by digest. | CISO review. |
| 11 | Supervisor cleanup and backups done; connectors and deployment not started. | `877f731`: every child watches the supervisor (only the Python watcher on Windows is safe against PID reuse; the Node and Vite watchers poll the PID); after a hard kill of the supervisor alone, all ports were free within 6 s. `030dff5`: encrypted backup, verified before it is kept; a test restore into a separate database matched row counts and its audit chain verified. | Real connectors; a deployment target (Human CEO). |

### 4.2 Independent verification of §4.1 (2026-12-19)

A fresh-context verifier (not the maker) checked §4.1 against the code. CONFIRMED: secret store, OIDC checks, audit chain for non-owner roles, backup/restore input handling, API headers, `quote_matches`. It reported nine SUSPECTED defects.

- Fixed by the maker (`05a894c`, `2dc5d54`), each with a test: defects 1 and 2 (billed failures dropped from the budget; SDK retries), and 4–7 and 9 (plain-http issuer, `--into` without a name, backup over a broken chain, redaction formats, GCM tag length). These fixes have **not** been re-verified independently.
- Open: defect 3 (raw output in insert-only tables, row 7) and defect 8 (PID reuse in the Node and Vite watchers, row 11).
- CANNOT_VERIFY: the `PRICES` table against Anthropic's published prices.

## 5. Expansion plan (proposed, not started)

1. **Real-model evaluation.** Once item 1 is decided, re-run the M7 suites against the chosen provider with a small authorised budget. Publish real hallucination, cost and latency numbers with their own labels.
2. **Client pilot.** One client project, only after items 1–5 and 7, with a written agreement (CLO) and Human CEO authorisation for the contact.
3. **Onboarding adapters.** Import repository, ticket and document sources into a project behind the existing adapter interfaces, read-only first.
4. **Departments and integrations.** Add departments as data (employees, verifiers, gates), and add real connectors one at a time, each with its own CISO and CLO review.
5. **Learning loops.** Feed verified outcomes (never unverified claims) into bounded `Mem0` memory behind `MemoryAdapter`, per the binding architecture decisions.

## 6. Independent verification

The M7 remediation, the CLI and the pilot fix were re-verified in a fresh context. The verifier found them mostly fixed and recommended "not ready" pending VER-P8R-001..005; the maker's responses are not yet re-verified. See [SSC-VAL-P8-001 §6.1](M7-MVP-EVALUATION-REPORT.md#61-independent-re-verification-of-the-remediation). This M8 report itself is maker evidence. The pilot has not been repeated by anyone other than the maker.

## 7. Decision requested

The Human CEO decides on `M8`. The maker's view is that `M8` is **ready for the Human CEO as an MVP milestone with the gaps in §1 and §4 stated**. It is not a claim of production readiness. The decisions with the most leverage are §4 items 1, 3, 4, 8 and 12.
