# M4 Independent Review (Phase 5)

**Document ID:** SSC-VAL-P5-001  
**Date:** 2026-12-18  
**Reviewer:** Independent verifier (fresh context, not the maker)  
**Subject:** commit d7c0797  
**Verdict:** M4 not ready: blockers listed. Only the Human CEO can approve M4.

> Recorded by the maker without edits to findings. The full report text (findings VER-P5-001 to VER-P5-016, gate results, CANNOT_VERIFY items) was returned by the reviewer in-session on 2026-12-18; the findings table is reproduced below.

| ID | Severity | Label | Finding (summary) |
|---|---|---|---|
| VER-P5-001 | Blocker | CONFIRMED | T5 backlog items (B5-02, 03, 04, 05, 07, 09, 11, 13, 14, 17) still open; D4 requires their tests to pass before M4. `StepCompleted` and `RECONCILING→FAILED` used in code but not yet in SSC-ARC-003 §2.1 / SSC-ARC-001 §11.2. |
| VER-P5-002 | High | CONFIRMED (gap); CI failure SUSPECTED | MPL-2.0 exception lists only the win32 `lightningcss` binary; Linux CI installs `lightningcss-linux-x64-gnu`. |
| VER-P5-003 | High | CONFIRMED | `holdReleaseTarget` has no actor; human-only hold release not enforced in contracts; no Python equivalent. |
| VER-P5-004 | Medium | CONFIRMED | `PAUSED→READY` actor `any`; B5-06 human-pause protection only a guard string. |
| VER-P5-005 | Medium | CONFIRMED | Capability-token schema diverges from SSC-ARC-003 §4.1; exp ≤ 15 min not enforced; no Python validator. |
| VER-P5-006 | Medium | CONFIRMED | RLS GUC names differ from SSC-ARC-004 §3.3; scope IDs not validated as UUIDs. |
| VER-P5-007 | Medium | CONFIRMED | ADR-ARC-014 type generation not implemented; `pydantic`/`pg8000` declared but unused. |
| VER-P5-008 | Medium | CONFIRMED | Licence gate prints "passed" while CLO exceptions are pending — effectively a provisional maker clearance. |
| VER-P5-009 | Medium | CONFIRMED | Local adapters' production refusal fails open (only exact `'production'` blocked). |
| VER-P5-010 | Medium | CONFIRMED | Secret scanner: one match per pattern per line, misses some token formats, no history scan. |
| VER-P5-011 | Medium | CONFIRMED | Roles created only IF NOT EXISTS (pre-existing BYPASSRLS kept); no DB tests at d7c0797. |
| VER-P5-012 | Medium | CONFIRMED | Deliverables say "ready for Human CEO approval" before review/verification/assurance. |
| VER-P5-013 | Low | CONFIRMED | Missing error aliases; HTTP 500/404 mapped to wrong catalogue codes; malformed URI → 500. |
| VER-P5-014 | Low | CONFIRMED | `.env.example` comment wrong; `'::1'` guard never matches `[::1]`. |
| VER-P5-015 | Low | CONFIRMED | Python schema path breaks in a wheel; Python lacks hold-release/retry-policy parity. |
| VER-P5-016 | Low | CONFIRMED | Antigravity labelled SUSPECTED should be CANNOT_VERIFY; `admin` vs `human_admin`; envelope does not require tenant/project IDs. |

**Gate results at d7c0797:** `pnpm run check` exit 0 on Windows (docs, secrets, licences, tsc, ESLint, ruff, madge, jscpd, knip, Vitest 19/19, pytest 3/3). CANNOT_VERIFY: GitHub CI run, action SHA/tag match, network audits.

## Remediation status (maker, not verified)
All 16 findings are **open**. Partial progress after d7c0797: migrations 0002–0003 and 12 database security tests (RLS isolation, role grants, definer ownership, PUBLIC EXECUTE, step-up resolution, event chain) now exist and pass locally — relevant to VER-P5-011, B5-09, B5-12, B5-13, B5-14, B5-18, pending independent re-verification.
