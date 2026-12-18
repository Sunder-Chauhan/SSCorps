# SSCorps — Data, Persistence & Recovery Architecture

**Document ID:** SSC-ARC-004  
**Version:** 1.0  
**Status:** Approved *(Conceptual data model; DDL in Phase 6; Human CEO `M3` approval 2026-12-18 (`SSC-VAL-M3-001`), D2)*  
**Parent:** [TECHNICAL-ARCHITECTURE.md](../TECHNICAL-ARCHITECTURE.md) (`SSC-ARC-001`) · Knowledge schema: [KNOWLEDGE-OBJECT-SCHEMA.md](../knowledge/KNOWLEDGE-OBJECT-SCHEMA.md) (`SSC-KNW-002`)

---

## 1. Schemas and Ownership

| Schema | Owner | Holds | Tenant-scoped |
|---|---|---|---|
| `org` | `COO` / `CHRO` | Organization, departments, executive roles, employees, employee spec versions, runtime controls | Registry: no (operator-wide); `runtime_controls`: no |
| `iam` | `CISO` | Humans, memberships, roles, sessions, workload identities, capability tokens, revocations, policy versions | Memberships: yes |
| `work` | `COO` | Tenants, projects, directives, plans, tasks, dependencies, assignments, artifacts | Yes |
| `exec` | `CDO` + `CTO` | Executions, attempts, steps, checkpoints, events, idempotency keys, side effects, outbox | Yes |
| `knowledge` | `CDO` | Knowledge objects/versions, chunks + embeddings, ingestion jobs, runtime memory, promotion candidates, private provenance sub-table | L4 rows yes; L1–L3/L5 `tenant_id NULL` with layer policies |
| `assurance` | `CQO` + `CISO` + `CLO` | Reviews, verification records, holds, approval requests/decisions, risk acceptance & exception **metadata** (content kept privately) | Yes |
| `privacy` | `CLO` + `CDO` | Consent artifacts (immutable grants/withdrawals), notice versions, data-subject registry with per-subject encryption keys, DSAR cases | Yes |
| `finops` | `CFO` | Budgets, reservations, usage records, price versions | Yes |
| `telemetry` | `CAIO` | Spans (redacted), metrics rollups, model/tool call records, eval datasets and runs | Yes |
| `audit` | `CISO` | Immutable audit events, deletion tombstone log, policy decision log | Yes |

## 2. Core Entities and Relationships

```mermaid
erDiagram
    TENANT ||--o{ PROJECT : owns
    PROJECT ||--o{ PROJECT_MEMBERSHIP : grants
    HUMAN ||--o{ PROJECT_MEMBERSHIP : holds
    DEPARTMENT ||--o{ EMPLOYEE : contains
    EMPLOYEE ||--o{ EMPLOYEE_SPEC_VERSION : versions
    EMPLOYEE ||--o| EMPLOYEE : reports_to
    PROJECT ||--o{ DIRECTIVE : receives
    DIRECTIVE ||--o{ PLAN : planned_by
    PLAN ||--o{ TASK : contains
    TASK ||--o{ TASK_DEPENDENCY : depends_on
    TASK ||--|| EXECUTION : tracked_by
    EXECUTION ||--o{ ATTEMPT : executed_as
    ATTEMPT ||--o{ STEP : runs
    STEP ||--o| CHECKPOINT : commits
    STEP ||--o{ MODEL_CALL : makes
    STEP ||--o{ TOOL_CALL : makes
    STEP ||--o{ SIDE_EFFECT : records
    TASK ||--o{ ARTIFACT : produces
    ARTIFACT ||--o{ REVIEW : reviewed_by
    ARTIFACT ||--o{ VERIFICATION_RECORD : verified_by
    APPROVAL_REQUEST }o--o| ARTIFACT : binds_digest_of
    APPROVAL_REQUEST }o--o| PLAN : binds_digest_of
    CONSENT_ARTIFACT }o--|| DATA_SUBJECT : records
    HOLD }o--o| TASK : blocks
    HOLD }o--o| ARTIFACT : blocks
    HOLD }o--o| EMPLOYEE : blocks
    HOLD }o--o| PLAN : blocks
    GATE_RECORD }o--o| ARTIFACT : clears_digest_of
    BUDGET ||--o{ RESERVATION : backs
    MODEL_CALL ||--|| USAGE_RECORD : costs
    KNOWLEDGE_OBJECT ||--o{ KNOWLEDGE_VERSION : versions
    KNOWLEDGE_VERSION ||--o{ CHUNK : split_into
    CHECKPOINT }o--o{ KNOWLEDGE_VERSION : pins
```

Key attributes (all IDs are UUIDs; all times UTC):

| Entity | Essential fields & invariants |
|---|---|
| `tenant` | `id`, `kind (internal\|client)`, `residency_policy`, `data_classification_ceiling`, `status` |
| `project` | `id`, `tenant_id`, `name`, `residency_policy` (≤ tenant's), `status (active\|archived\|erasing)` |
| `project_membership` | `human_id`, `project_id`, `tenant_id`, `role`, `granted_by`, `expires_at?`, `revoked_at?` |
| `employee` / `employee_spec_version` | `employee_id` (slug, e.g. `eng-backend-lead-01`), `department_id`, `reporting_manager`, `role_classification`, `ai_tier`, `allowed_tools[]`, `allowed_model_classes[]`, `memory_scope`, `state`; spec versions immutable with `approved_by`, `approval_ref` |
| `directive` | `project_id`, `objective`, `constraints`, `budget_ceiling`, `created_by_human_id`, `status` |
| `plan` | `directive_id`, `version`, `digest`, `proposed_by_employee_id`, `approval_ref?` |
| `task` | `plan_id`, `department_id`, `required_role_class`, `state` (`SSC-ARC-001` §11.2; written only by the control plane), `paused_by? {kind, id}`, `maker_id?`, `senior_reviewer_id?`, `verifier_id?`, `priority`, `not_before`, `deadline`, `evidence_contract` |
| `attempt` | `execution_id`, `task_id` (denormalized), `employee_id`, `spec_version`, `lease_owner`, `lease_expires_at`, `status`, `error_code?` |
| `checkpoint` | `attempt_id`, `step_seq`, `state_json`, `state_schema_version`, `sha256`, `pinned_knowledge[]` |
| `event` | `stream_id`, `seq`, `event_type`, `payload_json`, `prev_hash`, `hash`, `tenant_id`, `created_at` — insert-only |
| `execution` | `task_id`, `status`, `current_attempt_id`, `last_checkpoint_id` — groups the attempt chain of one task |
| `consent_artifact` | `subject_ref`, `notice_version`, `purposes[]`, `channel`, `action (granted\|withdrawn)`, `recorded_at`, `evidence_digest` — insert-only |
| `side_effect` | `attempt_id`, `step_seq`, `effect_type`, `target`, `idempotency_key`, `artifact_digest`, `status (INTENT_RECORDED\|DISPATCHED\|COMMITTED\|FAILED\|UNKNOWN\|CANCELLED_BEFORE_COMMIT)`, `external_ref?` |
| `artifact` | `task_id`, `version`, `digest`, `storage_ref`, `submitted_by`, `evidence_refs[]`, `untested_scope[]` |
| `verification_record` | `artifact_digest`, `verifier_id`, `office`, `per_claim_json`, `overall`, `session_id` |
| `approval_request` / `approval_decision` | `subject_type`, `subject_id`, `subject_digest`, `tier`, `required_roles[]`, `status`; decision: `approver_human_id`, `decision`, `step_up_at`, `decided_at` |
| `gate_record` | `gate_kind (executive_signoff\|assurance_clearance\|human_approval\|counsel_attestation)`, `subject_type`, `subject_id`, `subject_digest`, `office?`, `decided_by`, `decision`, `counsel_reference?`, `decided_at` — insert-only; maker ≠ decider enforced by constraint |
| `hold` | `hold_type`, `subject_type`, `subject_id`, `placed_by_office`, `reason_ref`, `placed_at`, `released_at?`, `released_by?` (must be a human principal) |
| `hold_task` | `hold_id`, `task_id`, `pre_hold_state` (never `ON_HOLD`), `placed_at` — one row per affected task; for overlapping holds the earliest `placed_at` row's state is restored when the last hold is released |
| `usage_record` | `model_call_id`, `model_id`, `price_version`, `input_tokens`, `output_tokens`, `cost`, `task_id`, `project_id`, `employee_id`, `source: provider_reported` |

## 3. Tenant Isolation (`RLS`) Design

1. **Columns, not strings:** isolation keys are typed UUID columns; no `tenant:project` concatenated keys anywhere (`CVE-2026-116575`, `CVE-2026-71433`).
2. **`ENABLE` + `FORCE ROW LEVEL SECURITY`** on every tenant-scoped table; the table owner role is used only by migrations.
3. **Context:** each transaction begins with `SET LOCAL app.tenant_id`, `app.project_ids` (comma-separated UUIDs; empty = all projects of the tenant, human console only), `app.actor_id`, `app.actor_kind` (`human|employee|system`), `app.actor_role`, `app.department_id`, `app.clearance` and, for humans, `app.step_up_at`, derived from the verified session/token (`AuthorizationContextContract`). Missing context ⇒ policies evaluate to no rows (fail closed).
4. **Database roles:**

| Role | Used by | Rights |
|---|---|---|
| `sscorps_migrator` | CI migration job (approved) | DDL only; never used at runtime |
| `sscorps_control` | Control plane | DML on `org`, `iam`, `work`, `assurance` decisions, `finops` budgets; sole `EXECUTE` on `exec.record_side_effect_resolution()` (human `ResolveSideEffect` outcomes only); no other ledger write; subject to `RLS` |
| `sscorps_runtime` | Agent workers | DML on `exec` **except** `exec.side_effect` (intents written only via the SECURITY DEFINER function `exec.record_side_effect_intent()`; **no** `EXECUTE` on `exec.record_side_effect_result()`, which enforce task state and digest records), `knowledge` (proposals, chunks), `telemetry`, insert-only `audit`; **no** access to approval decision tables or `knowledge.private_provenance` |
| `sscorps_gateway` | Model / Tool Gateway (Z2b) | Read task state, `side_effect` and `assurance` gate records needed for the dispatch re-check; sole `EXECUTE` on `exec.record_side_effect_result()`; insert `finops` usage records and `telemetry` call records; no access to maker working state or `knowledge.private_provenance`; subject to `RLS` |
| `sscorps_verifier` | Verifier pool | Read artifacts/evidence; insert `verification_record`; no access to maker working state |
| `sscorps_audit_ro` | Independent auditors, exports | Read-only, still `RLS` bound |

No application role has `BYPASSRLS` or table ownership.

4a. **Trusted records (B5-13).** The gateway's dispatch re-check trusts only rows the worker cannot write: `work.task` (written only by `sscorps_control`) and the `assurance` tables `review`, `verification_record` (written only by `sscorps_verifier`), `gate_record` (insert-only, maker ≠ decider, human gates need a human with step-up), `hold` and `hold_task` (released only by a human). Their columns are listed in §2; the worker has `SELECT` only on its own task and no access to `assurance`. Runtime grants are per table, never schema-wide.

5. **Separation constraints in the database:** `CHECK`/trigger rules ensure `verifier_id NOT IN (maker_id, senior_reviewer_id)`, `approval_decision.approver_human_id <> requester`, and that an `approval_decision.subject_digest` equals the current subject digest at decision time.
6. **Verification:** two-tenant negative tests (tenant A context cannot read, count, or vector-match tenant B rows) run in CI for every migration (`SEC-AI-05`, `SSC-SEC-004` §1.3).

## 4. Checkpoint, Event-Log and Idempotency Engine

### 4.1 Invariants

- A step is **committed** only when its checkpoint, its events and its outbox rows are written in one transaction.
- `exec.events` is insert-only for every app role (no `UPDATE`/`DELETE` grants); each row stores `prev_hash` and `hash = sha256(prev_hash || canonical_json(payload))` per stream.
- **Personal data in immutable logs:** events and audit payloads carry personal data only as (a) opaque references (`subject_ref` UUID) or (b) fields encrypted with a **per-subject key** held in `privacy.subject_keys`, whose key material is wrapped by an external KMS key (`privacy.subject_keys` stores only wrapped keys). The hash chain covers the ciphertext. Erasure destroys the subject key (crypto-shredding), so the chain stays verifiable while the personal data becomes unrecoverable.
- `(scope, idempotency_key)` is unique; the stored `result_digest` (and result reference) is returned on replay.
- Checkpoint state is canonical JSON validated against `state_schema_version`; no language-native serialization.

### 4.2 Recovery Algorithm (worker restart, crash, power loss)

1. Expired leases are detected during claim; the attempt is marked `ABANDONED` and the task returns to `READY` (or `FAILED` if attempts are exhausted) — **unless the task is in `EXECUTING_EFFECTS` or `RECONCILING`, in which case it keeps that state**; `EXECUTING_EFFECTS` is re-claimed only in `ClaimTask` mode `effects`, `RECONCILING` waits for a human (B5-03).
2. A new attempt loads the latest checkpoint whose `sha256` verifies; steps with `seq ≤ checkpoint.step_seq` are skipped.
3. Open side effects for the task are processed **before** any new step. If the task was in `EXECUTING_EFFECTS` it resumes there (never `READY`): `INTENT_RECORDED` → dispatched only after the gateway re-checks task state and digest-bound gate records; `DISPATCHED`/`UNKNOWN` → reconcile via `ReconcileSideEffect`, never blindly resent; unresolved → `RECONCILING` (human); definitively `FAILED` → task `FAILED`. Tasks not yet in `EXECUTING_EFFECTS` have no dispatchable intents.
4. If the latest checkpoint fails integrity: walk back to the previous valid checkpoint **only** if no side effect was committed after it; otherwise stop with `INTEGRITY_FAILURE` + `RECONCILIATION_REQUIRED` and alert `CISO`/`CDO`.
5. The resumed attempt emits `ExecutionResumed{from_checkpoint, reconciled_effects[]}` so the Command Center shows the recovery.

### 4.3 Outbox Relay

Relay processes read `exec.outbox` by `seq` per consumer, deliver (SSE, notifications, OTel), and store the last delivered `seq` per consumer. Delivery is at-least-once; consumers deduplicate by `message_id`.

## 5. Knowledge & Vector Storage

- `knowledge.objects`, `knowledge.versions` implement `SSC-KNW-002`; `knowledge.chunks` holds text, `tsvector`, `embedding` (`vector`/`halfvec`), `embedding_model_id`, `chunk_schema_version`, `contains_instruction_like_text`, lineage tuple (`SSC-KNW-001` §8.3).
- Layer visibility policy: `L4` rows require `tenant_id`/`project_id` match; `L2` rows require department ACL + clearance; `L1`/`L3`/`L5` rows require `status = 'ACTIVE'` and role eligibility (`applicable_roles`, exact match).
- Embedding model changes create new chunk generations; retrieval uses one generation per query; old generations are purged in the same transaction that activates the new one.
- `knowledge.private_provenance` (L5 `private_source_project_ref`) is readable only by `CDO`/`CISO` audit roles.
- `knowledge.runtime_memory` (Mem0 store) carries `tenant_id`/`project_id` or `department_id` (never both null), `source_turn_id`, `provenance_filter_status`; excluded from authoritative retrieval.

## 6. Retention, Deletion and Backups

- Retention per table class follows `SSC-SEC-006` and project contracts; `exec.events`/`audit` retained for the audit period; telemetry rolled up then purged.
- Erasure via `DeletionRevocationPort` deletes rows, embeddings, objects, caches and `Mem0` entries, **destroys the subject's key in `privacy.subject_keys`** (making encrypted fields in insert-only `exec.events`/`audit` unrecoverable), then writes a salted one-way hash to `audit.deletion_tombstones`. A `legal_hold` pauses erasure with `LEGAL_HOLD_ACTIVE`. **Backups:** destroyed keys may persist in backups and PITR for the backup retention window; every restore replays `audit.deletion_tombstones` and re-destroys the listed subject keys before the restored database is opened for use. This residual window is stated in the privacy notice and the DSAR response (`SSC-SEC-006`).
- Backups: continuous WAL/PITR + daily snapshots (Tier A per `SSC-SEC-009` §1.2), encrypted with KMS keys separate from runtime credentials. After any restore, the tombstone log is replayed and external side effects reconciled **before** traffic resumes (`SSC-SEC-009` §1.4).

## 7. Limitations

All volumes, index parameters, retention periods and RPO/RTO achievability are `CANNOT_VERIFY` until Phase 6–8 measurements. Concrete DDL, migrations and seed data are Phase 6 deliverables and must pass the two-tenant negative test suite before merge.
