# SSCorps — Service Contracts & Message Schemas

**Document ID:** SSC-ARC-003  
**Version:** 1.0  
**Status:** Approved *(Conceptual contracts; Human CEO `M3` approval 2026-12-18 (`SSC-VAL-M3-001`), D2)*  
**Parent:** [TECHNICAL-ARCHITECTURE.md](../TECHNICAL-ARCHITECTURE.md) (`SSC-ARC-001`)

These are **conceptual** contracts: field names, meaning, invariants and errors. Concrete JSON Schema files, generated Zod/Pydantic types and API routes are Phase 5–6 deliverables (`ADR-ARC-014`). Types: `uuid`, `ts` (UTC RFC 3339), `digest` (`sha256:<hex>`), `money` (`{amount: decimal string, currency: ISO 4217}`).

---

## 1. Contract Rules

1. Every payload has `schema_version` (`MAJOR.MINOR`). Readers reject unknown MAJOR versions; commands reject unknown fields.
2. Every command and every external side effect carries an `idempotency_key` (≤ 128 chars, unique per scope).
3. Identity fields (`actor`, `sender`) are set by the receiving gateway from the verified session or capability token — never trusted from the payload.
4. All tenant-scoped payloads carry `tenant_id` (and `project_id` where applicable); the receiver checks them against the authorization context and fails closed on mismatch.
5. Errors use the normalized catalogue in §6.

---

## 2. Message Envelope (Multi-Agent Protocol)

| Field | Type | Rule |
|---|---|---|
| `message_id` | uuid | Unique; also the event ID in `exec.events`. |
| `message_type` | enum | §2.1 list. |
| `schema_version` | string | Version of `payload` schema. |
| `tenant_id`, `project_id` | uuid | Required for project work; checked against token. |
| `directive_id`, `task_id` | uuid? | Correlation to work items. |
| `correlation_id` | uuid | Same for all messages of one directive. |
| `causation_id` | uuid? | `message_id` that caused this message. |
| `sender` | `{kind: human\|employee\|system, id, spec_version?}` | Stamped by gateway. |
| `recipient` | `{kind: employee\|role\|department\|human_queue\|system, id}` | Routing target; never a free-text address. |
| `payload` | object | Validated against `message_type` schema. Treated as untrusted data by recipients. |
| `evidence_refs` | array of `{kind: event\|artifact\|tool_call\|knowledge, id, digest?}` | Pointers, not inline evidence. |
| `idempotency_key` | string | Duplicate keys return the original result. |
| `capability_token_id` | uuid? | Token used (agents only). |
| `created_at` | ts | Server time. |

### 2.1 Message Types and Payloads

This table is the **single event catalogue** for SSCorps (B5-05); other documents link here instead of listing event types. Machine-readable source: `packages/contracts/schemas/envelope.schema.json`.

| Type | Key payload fields | Emitted by → consumed by |
|---|---|---|
| `TaskAssigned` | `task_spec_ref`, `assignee_employee_id`, `role_class`, `deadline` | Scheduler → employee |
| `TaskAccepted` | `attempt_id`, `lease_expires_at` | Employee → scheduler |
| `ProgressReported` | `step_seq`, `summary` *(agent-reported)*, `percent?` | Employee → AI CEO / Command Center |
| `StepCompleted` | `attempt_id`, `step_seq`, `checkpoint_id`, `output_refs[]` | Runtime → AI CEO / Command Center (platform-recorded telemetry, B5-05) |
| `TaskStateChanged` | `from`, `to`, `guard`, `actor` | Control Plane → Command Center, audit (telemetry; the control plane is the sole task-state writer) |
| `ModelCallCompleted` | `model_id`, `input_tokens`, `output_tokens`, `cost`, `latency_ms`, `output_digest`, `output` | Model Gateway → verifier evidence, finops (telemetry) |
| `PlanProposed` | `directive_id`, `plan_digest`, `tasks[]` | AI CEO → human approval queue |
| `ClarificationRequested` | `question`, `blocking: bool`, `options[]` | Employee → owner / human queue |
| `ArtifactSubmitted` | `artifact_id`, `artifact_digest`, `evidence_refs[]`, `claim_map_ref?`, `proposed_effects[]` (type, target, full content — covered by the digest), `open_risks[]`, `untested_scope[]` | Maker → scheduler |
| `ReviewRequested` / `ReviewVerdict` | `artifact_digest`; verdict `{decision: pass\|changes_requested, findings[]}` | Scheduler ↔ senior reviewer |
| `VerificationRequested` / `VerificationVerdict` | `artifact_digest`, `required_office`; verdict `{per_claim[{claim, classification, method, evidence_ref}], overall: pass\|fail, verification_record_id}` | Scheduler ↔ verifier pool |
| `EscalationRaised` | `reason_code`, `severity`, `context_refs[]`, `target_role` | Any → owner / human queue |
| `ApprovalRequested` / `ApprovalDecided` | `approval_request_id`, `subject_digest`, `tier`; decision `{approved\|rejected\|changes_requested, approver_id, step_up_at}` | Policy → human queue / Control Plane → runtime |
| `HoldPlaced` / `HoldReleased` | `hold_type: security\|legal\|quality`, `subject`, `reason_ref` | Assurance office → all |
| `CancelRequested`, `PauseRequested`, `ResumeRequested` | `subject`, `reason` | Human / owner → runtime |
| `EmergencyStopActivated` | `scope: global\|employee\|integration\|project`, `activated_by`, `reason` | Control Plane → all |
| `ConsentRecorded` | `subject_ref`, `notice_version`, `purposes[]`, `channel`, `action: granted\|withdrawn`, `evidence_digest` | Control Plane → outreach / processing checks, audit |
| `ExecutionResumed` | `from_checkpoint`, `reconciled_effects[]`, `resumed_state` | Runtime → Command Center |

---

## 3. Control Plane Commands (Human-Facing API)

Commands are POST operations evaluated by the PDP; all return `{command_id, status, resulting_event_ids[]}` or a normalized error.

| Command | Required role / tier | Notes |
|---|---|---|
| `CreateProject{tenant_id, name, residency_policy, data_classification_ceiling, budget}` | `human_ceo` / `human_admin` | Creates `project` + default budgets. |
| `SubmitDirective{project_id, objective, constraints, budget_ceiling, deadline?}` | `human_ceo` / `human_admin` / `human_developer` (project member) | Starts AI CEO planning. |
| `DecideApproval{approval_request_id, subject_digest, decision, comment}` | Role in `required_roles` per the approval policy table (`SSC-ARC-001` §17.3); step-up auth for Tier 4 | Digest must match current subject; decider ≠ maker/requester. |
| `RecordCounselAttestation{approval_request_id, counsel_reference, scope}` | `human_ceo` / `human_admin` | Records qualified counsel's written sign-off; does not approve by itself. |
| `PlaceHold` | `CISO`/`CLO`/`CQO` office — its accountable human or an authorized AI assurance employee | |
| `ReleaseHold` | Accountable **human** of the placing office, or `human_ceo` — never an AI employee | |
| `ResolveSideEffect{side_effect_id, outcome: COMMITTED\|NOT_COMMITTED, external_ref?, evidence_ref, comment}` | Accountable **human** of the owning department, or `human_ceo`; step-up auth; never an AI employee | Only for effects in `UNKNOWN` or after `NOT_FOUND`; audited; never re-sends. |
| `RetryTask{task_id}` | **Human** only (`human_ceo` / `human_admin` / accountable department human) | `FAILED → READY` only if no effect of the task was ever dispatched; otherwise refused with `DENIED`. |
| `RegisterEmployee{spec}` / `ChangeEmployeeSpec` | Tier 0–2, non-privileged specs: `human_admin` after `CHRO` + `CISO` review. **Tier 3–4 or privileged specs, and any permission expansion into them: `human_ceo` only** (`SSC-GOV-002`) | Spec validated against `SSC-HR-001` §2; old version stays active until the new one is approved. |
| `SuspendEmployee` / `RetireEmployee` | `human_admin`, `human_ceo` or `CISO` office | Suspension is a safety action and never needs prior approval. |
| `ReactivateEmployee` | Same approver as registration for that spec's tier | |
| `AssignModelClass` / `AssignTool{employee_id, tool_id}` | Within the approved spec: `human_admin`. Outside the spec: treated as `ChangeEmployeeSpec` | New tools need a `CISO` (+`CLO`) tool approval record (`RB-07`). |
| `SetBudget{scope, limit, soft_threshold}` | `human_ceo` (Tier 4 for increases) | |
| `PauseTask` / `CancelTask` | `human_admin` / `human_ceo` / owning executive (AI or human) | Cancel needs typed confirmation. Every pause records `paused_by {kind, id}`. |
| `ResumeTask` | A pause placed by a **human** or an emergency stop: a human of the pausing role level or above, or `human_ceo` — never an AI. A pause placed by an AI executive for its own scope: that executive or a human. **Never** valid from `FAILED` (use `RetryTask`) | PDP checks `paused_by`; refused with `DENIED`. |
| `ReassignTask` | Human only when the task is `FAILED`, `ON_HOLD` or human-paused; otherwise `human_admin` or the owning executive | Typed confirmation; never moves a task out of `EXECUTING_EFFECTS`/`RECONCILING`. |
| `ActivateEmergencyStop{scope, reason}` / `DeactivateEmergencyStop` | `human_ceo`, `human_admin`, `CISO` office | Deactivation of a global stop: `human_ceo` only. |
| `RevokeCredential{credential_ref}` / `DisableIntegration{integration_id}` | `human_admin` / `CISO` | |

Queries (GET) return projections with an `observed` vs `agent_reported` split and the `as_of` event sequence.

---

## 4. Runtime Service Contracts

### 4.1 Capability Token (claims)

`{token_id, iss: control-plane, aud: [model-gateway, tool-gateway, db-session], sub: employee_id, spec_version, task_id, attempt_id, tenant_id, project_ids[], department_id, ai_tier, allowed_tools[], allowed_model_classes[], budget_reservation_id, data_classification_ceiling, residency_policy, iat, exp (≤ 15 min)}` — signed by the control plane key held in the vault; verified by every gateway; revocation checked per call.

### 4.2 Model Gateway

- `Generate(request) → response` and `Stream(request) → events` with the canonical shapes in `SSC-ARC-001` §10.2.
- `Embed{inputs[], purpose, data_classification, residency_constraint} → {vectors[], model_id, dimensions, usage, cost}` — `model_id` + `dimensions` recorded as `embedding_model_id` on chunks (`SSC-KNW-001` §22.1).
- `ReserveBudget{scopes[], max_cost} → reservation_id | BUDGET_EXHAUSTED`; `SettleBudget{reservation_id, actual_cost}`.
- Registry admin: `RegisterModel`, `ChangeModelStatus` (control plane, `CAIO` + `CLO` + `CISO` approval).

### 4.3 Tool Gateway

- `InvokeTool{tool_id, tool_version, arguments, idempotency_key, side_effect_intent_id?} → {result | error, output_digest, duration_ms}`. When `side_effect_intent_id` is set, the gateway first re-checks task state (`EXECUTING_EFFECTS`), the intent and the digest-bound review, verification, clearance and approval records, failing with `GATE_RECHECK_FAILED` otherwise; it alone records the result (`COMMITTED`/`FAILED`/`UNKNOWN`) via `exec.record_side_effect_result()` — workers cannot.
- `ReconcileSideEffect{side_effect_id} → COMMITTED{external_ref} | NOT_FOUND | UNKNOWN` — executed by the gateway, which records the result itself via `exec.record_side_effect_result()`. The caller receives it read-only. `NOT_FOUND`/`UNKNOWN` move the task to `RECONCILING`.
- `RegisterTool{definition}` (control plane only; `CISO`/`CLO` approval recorded).

### 4.4 Durable Execution Engine

- `ClaimTask{worker_id, eligible_roles[], departments[], mode: work | effects} → {task, attempt_id, lease_expires_at} | NONE`. `work` claims `READY` tasks. `effects` claims only `EXECUTING_EFFECTS` tasks, is served only to workers whose role allows effect execution, and every dispatch still passes the gateway re-check. `RECONCILING` tasks are never claimed (B5-03). An expired lease or a revoked workload identity returns a task to `READY` **unless** it is in `EXECUTING_EFFECTS` or `RECONCILING`, which it keeps.
- `Heartbeat{attempt_id} → lease_expires_at | LEASE_LOST`.
- `CommitStep{attempt_id, step_seq, state_json, state_schema_version, output_refs[], pinned_knowledge[]} → checkpoint_id` (atomic with events + outbox).
- `RecordSideEffectIntent{attempt_id, step_seq, effect_type, target, idempotency_key, artifact_digest} → side_effect_id` — refused unless the task is in `EXECUTING_EFFECTS` and passing review, independent verification, required assurance clearance and (Tier 4) human approval records all match `artifact_digest` (`APPROVAL_REQUIRED` / `DENIED`). The effect must appear verbatim in the approved artifact's proposed effects.
- `LoadLatestCheckpoint{task_id} → {checkpoint, completed_steps[], open_side_effects[]}`.

### 4.5 Verification & Approval

- `RequestVerification{artifact_id, artifact_digest, required_office, evidence_contract_ref}` → assigns verifier satisfying separation rules or returns `NO_ELIGIBLE_VERIFIER`.
- `SubmitVerificationVerdict{verification_id, artifact_digest, per_claim[], overall}` — rejected with `INDEPENDENCE_VIOLATION` if verifier identity overlaps maker/reviewer or if the verifier session shares context IDs with the maker.
- `CreateApprovalRequest{subject_type, subject_id, subject_digest, tier, required_roles[], reason, expires_at}`.

---

## 5. Phase 2 Logical Interfaces — Technical Operations

Each row realises a `SSC-KNW-001` §18 contract; inputs/outputs/permissions there remain binding.

| # | Interface | Operations (conceptual) | Implementation notes |
|---|---|---|---|
| 1 | `KnowledgeIngestionPort` | `SubmitSource`, `GetIngestionJob`, `ReleaseQuarantine` (CISO/CDO only) | Runs as a durable execution; parsing in sandbox; embeddings via `Embed` with residency constraint; chunk rows carry `chunk_schema_version`, `embedding_model_id`, `contains_instruction_like_text`. |
| 2 | `KnowledgeRetrievalPort` | `Search{query, intent, filters, top_k}` → `{chunks[], conflicts[], status: OK\|INSUFFICIENT_EVIDENCE\|DENIED}` | Single SQL transaction with `SET LOCAL app.*`; lexical + vector CTEs; RRF; authority rerank in runtime; abstention threshold from policy rows. |
| 3 | `AuthorizationContextContract` | `DeriveContext(session\|token)`, `ApplyToTransaction(ctx)` | Implemented in both deployables; resets on pool checkout; wildcard roles rejected. |
| 4 | `KnowledgeObjectPort` | `Get`, `ProposeChange`, `Transition{to_state}` | Transitions validated by DB constraints + PDP; `APPROVED → DRAFT` clears approvals. |
| 5 | `VersionResolutionPort` | `Resolve{knowledge_id, as_of_utc? , version_constraint?}` | Result pinned into `exec.checkpoints.pinned_knowledge`. |
| 6 | `CitationProvenancePort` | `Bind{artifact, claims, chunk_map}`, `Validate{artifact}` | Reads via a view that omits `private_source_project_ref`; column privilege revoked for runtime role. |
| 7 | `VerificationRequestPort` | `RequestVerification`, `SubmitVerificationVerdict` (§4.5) | Verifier pool `Z3`, DB role `sscorps_verifier`. |
| 8 | `HumanizerPort` | `Humanize{artifact, audience, channel}` → `{text, invariance: PASS\|DIFF_VIOLATION}` | Bypass list enforced before any model call; fail closed to original text. |
| 9 | `MemoryExtractionPort` | `Extract{segment, scope}`, `Recall{query, scope}` | `Mem0` wrapper; scope must be non-null project or department; results tagged `unverified_runtime_memory`; never written to L1–L5. |
| 10 | `KnowledgePromotionPort` | `ProposePattern`, gate tasks (scrub, license, verify, publish) | Each gate is a task requiring its office's approval record. |
| 11 | `DeletionRevocationPort` | `RequestErasure{subject, scope, legal_basis}`, `GetErasureManifest` | Purge executes across all stores; completion only when every store confirms; tombstone written. |

---

## 6. Normalized Error Catalogue

| Code | Meaning | Retryable |
|---|---|---|
| `DENIED` | PDP or `RLS` refused | No |
| `REQUIRE_APPROVAL` / `APPROVAL_REQUIRED` | Needs a digest-bound human/office approval | No (wait) |
| `HELD` | Subject under security/legal/quality hold | No (wait) |
| `EMERGENCY_STOPPED` | Runtime control state forbids action | No |
| `SEPARATION_VIOLATION` / `INDEPENDENCE_VIOLATION` | Maker/reviewer/verifier/approver overlap | No |
| `BUDGET_EXHAUSTED` | Reservation failed | No (approval) |
| `NO_COMPLIANT_MODEL` | No model meets privacy/residency/capability | No (escalate) |
| `RATE_LIMITED`, `TIMEOUT`, `PROVIDER_UNAVAILABLE` | Transient provider/tool failure | Yes |
| `SCHEMA_VIOLATION` | Input/output failed schema | Yes — at step level only (re-prompt/repair); gateways do not retry it |
| `LEASE_LOST` | Attempt lease expired | No (attempt ends) |
| `IDEMPOTENT_REPLAY` | Key already used; original result returned | n/a |
| `INSUFFICIENT_EVIDENCE` | Retrieval/verification abstained | No |
| `INTEGRITY_FAILURE` | Checkpoint/event hash mismatch | No (alert) |
| `RECONCILIATION_REQUIRED` | Side effect state unknown | No (human) |
| `CONTEXT_TOO_LONG` | Request exceeds model context | No (step must reduce context) |
| `CONTENT_FILTERED` | Provider safety filter blocked output | No (escalate if repeated) |
| `INVALID_REQUEST` | Malformed request to provider/tool | No |
| `AUTH_FAILED` | Gateway credential rejected by provider/tool | No (alert `CISO`/DevOps) |
| `NO_ELIGIBLE_VERIFIER` | No verifier satisfies separation rules | No (escalate to `CQO`) |
| `EXPIRED_POLICY` | Resolved knowledge past `effective_until_utc` / review date | No |
| `WITHDRAWN_BLOCK` | Resolved knowledge is `WITHDRAWN` | No |
| `CITATION_BROKEN` | Citation missing or no longer resolves | No (blocks release of artifact) |
| `DIFF_VIOLATION` | Humanizer changed an invariant token | No (fall back to original text) |
| `CONFLICT_HOLD` | Unresolved same-tier knowledge conflict | No (owner decision) |
| `LEGAL_HOLD_ACTIVE` | Erasure or processing paused by `legal_hold` | No |
| `NOT_FOUND` | Reconciliation lookup found no record at the destination (effect treated as not committed only after human confirmation) | No (human) |
| `GATE_RECHECK_FAILED` | Gateway re-check at dispatch found state or digest records not matching | No (alert `CISO`) |
| `INTERNAL_ERROR` | Unexpected server fault; details only in logs, never in the response | No (alert DevOps) |

This table is the **single complete catalogue**; any code used in `SSC-ARC-001`, `SSC-ARC-004`, `SSC-KNW-001` §18 or the runbooks must appear here. Task/execution **states** (e.g. `FAILED`, `ON_HOLD`) are not error codes.
