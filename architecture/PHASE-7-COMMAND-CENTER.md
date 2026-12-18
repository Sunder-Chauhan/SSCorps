# SSCorps — Phase 7 Implementation Record (Command Center)

**Document ID:** SSC-ARC-008  
**Version:** 1.0  
**Date:** 2026-12-18  
**Status:** Maker draft — pending senior review, independent verification and assurance gate (Phase 7 / `M6`, not approved).  
**Implements:** [SSC-PLAN-001](../MASTER-EXECUTION-PLAN.md) Phase 7; telemetry/claim separation per [SSC-ARC-001](../TECHNICAL-ARCHITECTURE.md) §15.

## 1. Views and their sources

Every view reads the control-plane API (`apps/control-plane/src/api.ts`), which reads PostgreSQL under RLS. The UI (`apps/command-center`) does no calculations on AI text.

| View | API | Source label | Human actions (PDP-checked) |
|---|---|---|---|
| Overview | `/v1/tasks`, `/v1/approvals`, `/v1/holds`, `/v1/runtime-control`, `/v1/directives` | telemetry | — |
| Approvals | `/v1/approvals` | telemetry | Approve, request changes, reject. The decision is bound to the subject digest; step-up is required where the authority matrix says so. |
| Tasks (activity monitor) | `/v1/tasks` | telemetry | Pause, resume, retry (human only), kill (cancel) |
| Activity | `/v1/events` | split view | Telemetry and AI claims appear in separate panels. The database sets `source`, not the AI. |
| SOC | `/v1/soc`, `/v1/holds` | telemetry | Place a hold, release a hold (the placing office or the Human CEO, with step-up) |
| Audit trail | `/v1/audit` | telemetry | — |
| Budget / tokens | `/v1/budget`, `/v1/usage` | telemetry (provider-reported usage) | — |
| AI CEO chat | `/v1/chat` | facts: telemetry; reply: claim | Propose a directive. The plan still needs human approval. |
| Controls | `/v1/runtime-control`, `/v1/side-effects` | telemetry | Activate an emergency stop (any authorized human). Lifting a global stop is Human CEO only, with step-up. Resolve an `UNKNOWN` effect (human with step-up, with evidence). |

## 2. Security notes

- Sessions are kept in `sessionStorage` only and sent as a bearer header, never in a URL. Local sessions are a stub until `OQ-ARC-01` is decided.
- Every request refused with 401, 403 or 423 writes an audit row (`decision = 'denied'`), which the SOC view shows.
- The UI only shows buttons. Every decision is enforced again by the PDP, the engine and the database functions.

## 3. Tests

- `apps/control-plane/src/e2e.test.ts` covers chat fact/claim separation, denial auditing and every read endpoint.
- `apps/command-center/src/api.test.ts` covers session identity, step-up freshness and the telemetry/claim split.
- A visual check of the UI is part of the Phase 9 pilot.
