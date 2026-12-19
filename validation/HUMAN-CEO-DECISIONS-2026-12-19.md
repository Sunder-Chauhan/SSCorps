# SSCorps — Human CEO Decision Record, 2026-12-19

**Document ID:** SSC-VAL-P9-002  
**Date:** 2026-12-19  
**Decision maker:** Human CEO (`Sunder-Chauhan`). In decision D5 the Human CEO also acts as the human holder of the `CLO` office.  
**Source:** the Human CEO's instruction in the working Claude Code conversation on 2026-12-19 ("Approved all"), with its scope confirmed by the CEO's own answers to a scoping question in the same conversation.  
**Recorded by:** AI maker (Claude Code). The AI recorded these decisions and took none of them.  
**Inputs:** [M7-MVP-EVALUATION-REPORT.md](M7-MVP-EVALUATION-REPORT.md) (`SSC-VAL-P8-001`), [M8-PRODUCTION-READINESS-REPORT.md](M8-PRODUCTION-READINESS-REPORT.md) (`SSC-VAL-P9-001`), and the office reviews `SSC-VAL-P8-002`–`004`.

## Decisions

| # | Decision | Status | Effect |
|---|---|---|---|
| D1 | `M4` (Repo & CI Foundation), `M5` (Core Company OS MVP) and `M6` (Command Center) are approved. | **Approved** (Tier 4, 2026-12-19) | Milestone table in [MASTER-EXECUTION-PLAN.md](../MASTER-EXECUTION-PLAN.md) updated. |
| D2 | `M7` (Independent Audit) and `M8` (Pilot & Packaging) are approved **on condition that** the fresh-context check of the maker responses (`4114c55`) recommends "ready". | **Approved**: the condition was met on 2026-12-19 (§1). | `CQO`/`CISO` confirmations still open. |
| D3 | Push of branch `feat/phase-5-9-mvp` to `origin` is approved. This covers no PR, merge, tag, release or publish. | **Approved** | Push only. |
| D4 | `VER-P6-011` ruling: the Human CEO may also clear or release an office gate (`CISO`, `CLO`, `CQO`). | **Ratified by the Human CEO. Not yet in force.** See §2. | Proposed `ADR-ARC-015`. `AUTHORITY-MATRIX.md` and the PDP are unchanged until §2 completes. |
| D5 | `CLO` decision, made by the Human CEO as `CLO`: the MPL-2.0 exceptions for `lightningcss` (and its platform binaries) and `postcss-values-parser` are accepted for use unmodified, at build time or dev time only, never shipped. | **Accepted** | [DEPENDENCY-REGISTER.md](../architecture/DEPENDENCY-REGISTER.md) §3 and `tools/check-licences.mjs` changed from `PENDING_CLO` to `ACCEPTED_CLO`. |

### Not decided

- The outbound licence for SSCorps itself (`CLO-005`–`007`).
- The model provider and spend (`OQ-ARC-04`; citation corrected 2026-12-19, it previously read `OQ-ARC-01`, which is the identity provider).
- The secret store (`OQ-ARC-05`).
- An identity provider.

Each of these needs a specific choice, and none was made.

## 1. D2 condition

**Met.** [SSC-VAL-P8-005](M7-MAKER-RESPONSE-REVERIFICATION.md) reported on 2026-12-19, from a fresh context:

- VER-P8R-001, -003 and -004 are fixed, confirmed by mutation.
- No AI-verification blocker remains.
- M7 is ready to go to the Human CEO.
- New Low findings VER-P8R2-001..005 are open and do not block.

Even when the condition is met, D2 does not clear any `CQO` or `CISO` hold. Under [AUTHORITY-MATRIX.md](../company/AUTHORITY-MATRIX.md) (`SSC-GOV-002`), only those offices can confirm their conditions closed, and D4 is not yet in force.

## 2. D4: proposed authority amendment (`VER-P6-011`)

**Ruling.** The Human CEO may clear or release a `CISO`, `CLO` or `CQO` gate, in addition to the named office.

**Why it is not yet in force.** `AUTHORITY-MATRIX.md` (row "Constitutional or Authority Matrix amendments") makes such an amendment Tier 4, with mandatory Human CEO ratification **and** `CISO` + `CLO` + `CQO` assurance. The ratification is now recorded, but the assurance reviews are not.

This amendment also narrows the "independent hard veto" that the same matrix gives to `CISO`, `CLO` and `CQO`. The offices should review it before it takes effect.

Under D5 the Human CEO also holds `CLO`. A `CLO` assurance given by the same person who ratified the amendment would not be independent. The record keeps this visible.

**Until all three assurances are recorded:**

- `AUTHORITY-MATRIX.md`, `ADR-ARC-015` (status Proposed) and the PDP rule (`apps/control-plane/src/pdp.ts`, tested in `pdp.test.ts`) stay as they are.
- Only the named office clears its own gate.

## 3. What this record does not do

- It does not approve production deployment, package publishing, client contact or spend.
- It does not mark the 12 production gaps in `SSC-VAL-P9-001` §4 as closed.

## 4. Later decisions, 2026-12-19

These were made by the Human CEO in the same conversation, after the request "solve all the paths, ready this for production". The scope was confirmed by the CEO's own answers to a scoping question. They resolve the "Not decided" items above, except where noted.

| # | Decision | Effect |
|---|---|---|
| D6 | Model provider (`OQ-ARC-04`): **Anthropic Claude** (Messages API). | A real provider adapter is built with a hard `max_tokens` cap, so a call's cost can never exceed its reservation (CISO-004). It stays switched off until the Human CEO puts an API key in the secret store. No spend is authorised by this decision. |
| D7 | Secret store (`OQ-ARC-05`): **an encrypted local file** behind `SecretAdapter`, with the key held outside the repository. A cloud vault can be added later. | `sscorps` stores secrets encrypted, not in plaintext `.env`. The supervisor gives each process only the secrets its role needs. |
| D8 | Identity provider (`OQ-ARC-01`): **a generic OIDC adapter**, tested locally against a self-hosted **Keycloak** (Apache-2.0). | Human logins in production use OIDC. HMAC sessions stay development-only. |
| D9 | Outbound licence (`CLO-005`): **Apache-2.0**, decided by the Human CEO as `CLO`. | `LICENSE` (the canonical, unmodified Apache-2.0 text), `NOTICE`, the licence fields in every manifest, and a `THIRD-PARTY-NOTICES.txt` in every build artifact (`CLO-006`). |

Still open:

- `CLO-007`: the `sscorps` name and trademark position, and contributor terms (DCO or CLA) before any npm publish.
- Qualified legal counsel review of D9 and of privacy (`CLO-008`). DRAFT PENDING QUALIFIED HUMAN LEGAL COUNSEL REVIEW.
- Spend authorisation, a production deployment target, and the `CISO`/`CQO` confirmations.

Nothing here deploys, publishes or spends.
