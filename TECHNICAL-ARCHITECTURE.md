# SSCorps — Technical Architecture

## 1. Document Control

| Field | Value |
|---|---|
| **Document ID** | `SSC-ARC-001` |
| **Version** | `1.0` |
| **Phase** | Phase 3 — Complete Technical Architecture (`M3` with `SSC-KNW-001`) |
| **Status** | **Approved** Architecture Specification *(Human CEO `M3` approval 2026-12-18 (`SSC-VAL-M3-001`), D2; independently verified `SSC-VAL-P24-001`–`006`)* |
| **Base Commit** | `84220f7` (`main` after PR #3) |
| **Executive Owners** | `CTO` (system & runtime) · `CDO` (data, memory, persistence) · `CAIO` (model gateway, agents, evaluation) |
| **Independent Assurance** | `CISO` (trust boundaries, identity, sandbox) · `CLO` (licensing, residency) · `CQO` (verification, evidence) |
| **Final Approval Authority** | Human CEO (`Sunder-Chauhan`) per [AUTHORITY-MATRIX.md](company/AUTHORITY-MATRIX.md) (`SSC-GOV-002`) |
| **Supporting Specifications** | [ADR Register](architecture/ADR-REGISTER.md) (`SSC-ARC-002`) · [Service Contracts & Message Schemas](architecture/SERVICE-CONTRACTS.md) (`SSC-ARC-003`) · [Data, Persistence & Recovery Architecture](architecture/DATA-ARCHITECTURE.md) (`SSC-ARC-004`) |
| **Binding Inputs** | [CONSTITUTION.md](company/CONSTITUTION.md) (`SSC-GOV-001`), [GOVERNANCE-POLICIES.md](company/GOVERNANCE-POLICIES.md) (`SSC-GOV-003`), [AI-EMPLOYEE-STANDARD.md](company/AI-EMPLOYEE-STANDARD.md) (`SSC-HR-001`), [OPEN-SOURCE-RESEARCH-REPORT.md](research/OPEN-SOURCE-RESEARCH-REPORT.md) (`SSC-RES-001`), [security/](security/README.md) (`SSC-SEC-000`–`010`), [KNOWLEDGE-ARCHITECTURE.md](KNOWLEDGE-ARCHITECTURE.md) (`SSC-KNW-001`) |

**Scope guardrail:** this document defines architecture, conceptual contracts, data relationships and decisions. It contains **no application code and no SQL migrations** (Phase 5–6 work).

---

## 2. Executive Summary

SSCorps runs as **two modular-monolith deployables over one PostgreSQL database**:

1. **Control Plane** (TypeScript) — Human Command Center UI, its backend API, identity/session handling, the Policy Decision Point, approval and hold services, the organization registry and the scheduler that hands work to agents.
2. **Agent Runtime** (Python) — one codebase/image run as **three separately deployed process roles**, each with its own workload identity, vault policy and network policy: `worker` (LLM-directed AI employees; no secrets, no direct egress), `gateway` (Model Gateway + Tool Gateway; the only holder of provider/tool credentials and the only egress path) and `verifier` (independent verifier pool).
3. **PostgreSQL 16+ with `pgvector`** — the only source of truth: relational state, `RLS` tenant isolation, knowledge and embeddings, the native checkpoint / event-log / idempotency engine, the work queue and the transactional outbox.

Supporting, optional components: an OpenTelemetry Collector, sandbox executors (local rootless containers or `kubernetes-sigs/agent-sandbox` in cloud), MCP server processes started per session, a secret vault, and object storage for large artifacts.

Ten decisions shape the design (full ADRs in `SSC-ARC-002`):

| # | Decision | ADR |
|---|---|---|
| 1 | Modular monolith per language; no microservice split until a measured trigger | `ADR-ARC-001` |
| 2 | TypeScript for control plane & UI, Python for agent runtime; shared JSON-Schema contracts | `ADR-ARC-002` |
| 3 | Native durable execution engine on PostgreSQL (checkpoints, events, idempotency, side-effect ledger) | `ADR-ARC-003` |
| 4 | PostgreSQL as queue and event bus (`SKIP LOCKED` + outbox + `LISTEN/NOTIFY`); no Kafka/Redis dependency | `ADR-ARC-004` |
| 5 | Single provider-independent Model Gateway with capability registry, privacy-preserving fallback and pre-call budget reservation | `ADR-ARC-005` |
| 6 | Defence in depth for authorization: PDP (RBAC + ABAC) in services **and** `FORCE RLS` in PostgreSQL | `ADR-ARC-006` |
| 7 | Agents hold no long-lived credentials: short-lived, task-scoped capability tokens minted by the control plane | `ADR-ARC-007` |
| 8 | All tool use through the Tool Gateway; MCP servers isolated per session; agents have no direct network egress | `ADR-ARC-008` |
| 9 | Verification and approval bound to an immutable artifact digest; verifier runs in a separate pool, session and DB role | `ADR-ARC-010` |
| 10 | Local-first Docker Compose; cloud = containers + managed PostgreSQL; Kubernetes only for sandbox scale | `ADR-ARC-012` |

---

## 3. Architecture Principles

1. **Human authority is enforced in code paths, not prompts.** Every `Tier 4` action is a state the runtime cannot leave without a recorded human decision.
2. **The database is the last line of defence.** Service checks can have bugs; `RLS` on UUID `tenant_id`/`project_id` still blocks cross-tenant reads (`SSC-SEC-004` §1.3, `ADR-KNW-004`).
3. **Agents are untrusted workloads.** They hold no secrets, reach no network directly and can only act through gateways that check policy, budget and approvals.
4. **Everything important is durable and idempotent.** A crash or restart resumes from the last committed checkpoint and never repeats a committed side effect (`SSC-GOV-003` Policy 5).
5. **Evidence over claims.** Completion, verification and cost come from recorded system events and provider usage data, never from an agent's own statement.
6. **Provider independence through adapters.** Models, tools, memory, retrieval, sandbox, telemetry, identity and orchestration libraries sit behind interfaces (`CONSTITUTION.md` §18).
7. **Fewest moving parts that meet the requirements.** Two deployables and one database until measured load or isolation needs justify more.

---

## 4. System Context & Trust Boundaries

### 4.1 System Context

```mermaid
flowchart LR
    Human["Human CEO / Admin / Developer"] -->|"HTTPS + OIDC session"| CC["Command Center UI\n(untrusted browser)"]
    CC -->|"REST + SSE, CSRF-protected"| CP["Control Plane API\n(TypeScript)"]
    CP <--> DB[("PostgreSQL 16+\n+ pgvector\n(FORCE RLS)")]
    RT["Agent Runtime\n(Python workers)"] <--> DB
    CP -->|"capability token mint"| RT
    RT -->|"model calls only via gateway"| LLM["Model Providers\n(external, per registry)"]
    RT -->|"tool calls only via gateway"| MCP["MCP Servers\n(per-session, inside Z4 sandbox)"]
    RT -->|"untrusted code/files"| SBX["Sandbox Executors\n(no egress by default)"]
    CP --> IdP["OIDC Identity Provider"]
    CP --> Vault["Secret Vault"]
    RT -->|"gateway process only"| Vault
    RT -->|"pre-signed, task-scoped URLs"| OBJ["Object Storage\n(encrypted artifacts)"]
    CP --> OTel["OTel Collector"]
    RT --> OTel
    OTel --> DB
    OTel -.->|"optional OTLP"| LF["Langfuse MIT core"]
```

### 4.2 Trust Zones

| Zone | Contents | Trust Level | Crossing Rule |
|---|---|---|---|
| **Z0 — Public / Browser** | Command Center SPA, any user device | Untrusted | Only authenticated HTTPS to the Control Plane; no secrets, no direct DB/model/tool access; CSP + CSRF tokens (`SSC-SEC-003`). |
| **Z1 — Control Plane** | TS API, PDP, approval/hold services, scheduler, registry | Trusted service | Authenticates humans via OIDC; mints capability tokens; only zone allowed to record human approvals. |
| **Z2a — Worker processes** | `worker` role: LLM-directed AI employees, memory/retrieval/Humanizer adapters | **Semi-trusted** (runs LLM-directed logic) | Own workload identity; acts only with a capability token; DB role `sscorps_runtime` without `BYPASSRLS`; **no vault access; network egress only to the gateway service, control plane, PostgreSQL, the OTel collector (OTLP) and object storage via pre-signed task-scoped URLs**. |
| **Z2b — Gateway processes** | `gateway` role: Model Gateway, Tool Gateway, MCP client manager | Trusted service (deterministic code, no LLM-directed control flow) | Separate process/container and workload identity; sole holder of vault read for provider/tool credentials; sole egress to model providers and registered tool destinations; DB role `sscorps_gateway` (sole writer of side-effect results); verifies capability token on every call. |
| **Z3 — Verifier Pool** | `verifier` role: independent verifier workers | Trusted for verdicts only | Separate process, workload identity, queue and DB role `sscorps_verifier`; calls models/tools only through Z2b with verifier tokens; cannot read maker working memory or checkpoints; cannot write maker artifacts. |
| **Z4 — Sandbox** | Code execution, file parsing, MCP servers with filesystem/shell | **Untrusted** | No network by default; ephemeral filesystem; resource caps; **fail closed — never host fallback** (`CVE-2026-2275` lesson). |
| **Z5 — Data** | PostgreSQL, object storage, backups | Crown jewels | Private network only; TLS; encryption at rest; app roles subject to `FORCE RLS`; migration role used only by CI with approval. |
| **Z6 — External** | Model providers, MCP-reached SaaS, IdP, email/outreach systems | Untrusted / contractual | Reached only via gateways with egress allowlists, residency checks and approvals for side effects. |

### 4.3 Boundary Diagram

```mermaid
flowchart TB
    subgraph Z0["Z0 Public - untrusted"]
        UI["Command Center SPA"]
    end
    subgraph Z1["Z1 Control Plane - trusted"]
        API["API + BFF"]
        PDP["Policy Decision Point"]
        APR["Approval & Hold Service"]
        SCH["Scheduler"]
        TOK["Capability Token Issuer"]
    end
    subgraph Z2a["Z2a Worker processes - semi-trusted, no secrets"]
        WRK["Employee Workers\n+ memory / retrieval / humanizer adapters"]
    end
    subgraph Z2b["Z2b Gateway processes - trusted, sole egress"]
        MGW["Model Gateway"]
        TGW["Tool Gateway"]
    end
    subgraph Z3["Z3 Verifier Pool"]
        VER["Independent Verifier Workers"]
    end
    subgraph Z4["Z4 Sandbox - untrusted"]
        SBX["Containers / gVisor pods"]
        MCPS["Per-session MCP servers"]
    end
    subgraph Z5["Z5 Data"]
        PG[("PostgreSQL + pgvector")]
        OBJ[("Object storage")]
        VLT["Secret Vault"]
        OTC["OTel Collector\n(redacted spans)"]
    end
    subgraph Z6["Z6 External"]
        LLM["Model Providers"]
        EXT["Tool destinations / SaaS"]
        IDP["OIDC IdP"]
    end
    subgraph HYB["Hybrid operator site - own trust boundary, outbound-only mTLS"]
        HWRK["Site worker\n(own workload identity)"]
        HGW["Site gateway\n(own workload identity)"]
        HVER["Site verifier (optional)"]
    end
    UI -->|"session cookie, CSRF"| API
    WRK -->|"ClaimTask / SubmitArtifact"| API
    HWRK -->|"outbound mTLS only"| API
    HWRK -->|"outbound mTLS via DB proxy"| PG
    HWRK -->|"token"| HGW
    HGW -->|"outbound mTLS only"| API
    HVER -->|"outbound mTLS only"| API
    API --> PDP
    API --> APR
    API --> IDP
    SCH --> TOK
    TOK -->|"task-scoped token"| WRK
    TOK -->|"verifier token"| VER
    WRK -->|"token"| MGW
    WRK -->|"token"| TGW
    VER -->|"token"| MGW
    VER -->|"token"| TGW
    MGW -->|"vault read"| VLT
    TGW -->|"vault read"| VLT
    MGW -->|"egress allowlist"| LLM
    TGW --> SBX
    TGW --> MCPS
    TGW -->|"egress allowlist"| EXT
    API --> PG
    WRK -->|"role sscorps_runtime, RLS"| PG
    VER -->|"role sscorps_verifier, RLS"| PG
    WRK -->|"pre-signed URL"| OBJ
    WRK -->|"OTLP"| OTC
    MGW -->|"OTLP"| OTC
    MGW -->|"role sscorps_gateway, RLS"| PG
    TGW -->|"role sscorps_gateway, RLS"| PG
    VER -->|"OTLP"| OTC
    OTC --> PG
```

The **only** network paths out of Z2a are to Z2b gateways, the control plane, PostgreSQL, the OTel collector and object storage (pre-signed, task-scoped URLs only); no internet, provider, tool-destination, vault or metadata-endpoint access. This is what `RB-02` step 3 tests.

---

## 5. Logical Architecture

### 5.1 Deployables and Modules

| Deployable | Language | Modules (internal boundaries, separately testable) |
|---|---|---|
| **`control-plane`** | TypeScript (Node.js LTS), React 19 UI | `identity` (OIDC, sessions), `authz` (PDP, policy store), `org-registry` (departments, executives, employees), `projects` (tenants, projects, membership), `directives` (human objectives), `tasks-api` (read models, commands), `approvals` (approval queue, holds, risk acceptances), `budgets`, `emergency` (kill switch), `audit-query`, `command-center` UI, `token-issuer` |
| **`agent-runtime`** | Python — one image, three process roles deployed separately: **`worker`** (modules `worker`, `orchestration`, `execution`, `knowledge`, `memory`, `humanizer`), **`gateway`** (`model-gateway`, `tool-gateway`), **`verifier`** (`verification`) | `worker` (claim/lease loop), `orchestration` (AI CEO planner, `OrchestrationAdapter`), `execution` (step runner, checkpoint engine client), `model-gateway` (`ModelAdapter`s, registry, router, budget), `tool-gateway` (`ToolAdapter`, MCP client manager, schema validation, egress), `knowledge` (`RetrievalAdapter`, ingestion), `memory` (`MemoryAdapter`, `Mem0` wrapper), `humanizer` (`HumanizerAdapter` + invariance diff), `verification` (verifier worker, claim decomposition), `telemetry` |
| **`postgres`** | SQL | Schemas `org`, `iam`, `work`, `exec` (checkpoint/event/idempotency), `knowledge`, `assurance`, `finops`, `telemetry`, `audit` (see `SSC-ARC-004`) |

**Shared contracts:** a `contracts/` package holds JSON Schema (draft 2020-12) definitions for every message, artifact, policy decision and API payload. TypeScript (Zod) and Python (Pydantic) types are generated from it; neither side hand-writes wire types (`ADR-ARC-014`).

### 5.2 Why a Polyglot Split (and Only Two Deployables)

| Concern | TypeScript control plane | Python agent runtime |
|---|---|---|
| Strength used | One language for React 19 UI and its backend; strong typing for the authorization-heavy API surface | Mature AI ecosystem: `Mem0` (Python), MCP Python SDK, Pydantic, LangGraph / Microsoft Agent Framework patterns, evaluation tooling |
| Risk accepted | Two toolchains, two dependency trees to govern | Same |
| Mitigation | Generated contracts; one database; one OTel schema; CI gates for both (`Policy 6`) | Same |

Rejected alternatives: **TypeScript-only** (weaker `Mem0`/eval ecosystem; would force re-implementing Python-first components), **Python-only** (would split UI from its backend or force a Python web UI stack the design toolchain — `Astryx`, `Hallmark`, `react-scan` — does not target), **microservices per department** (18+ services, distributed transactions and network trust boundaries with no measured need). Extraction triggers are listed in `ADR-ARC-001`.

---

## 6. Human Command Center & Control Plane

- **Pattern:** Backend-for-frontend. The SPA holds only an HTTP-only, `SameSite=Strict` session cookie; all data comes from the Control Plane API; live updates stream over Server-Sent Events fed by the outbox.
- **Read vs. command separation:** UI views read projections (`task_board`, `employee_activity`, `cost_rollups`); every mutation is a typed command (`SSC-ARC-003` §3) evaluated by the PDP and written with an audit event in the same transaction.
- **Truth separation (`SSC-GOV-003` Policy 8):** each panel labels data as *Observed* (events, provider usage, test results) or *Agent-reported* (summaries). The two are stored in different columns and never merged.
- **Destructive operations** (emergency stop, credential revocation, cancel, permission expansion) require: role permission → step-up re-authentication (fresh OIDC `auth_time` ≤ 5 min) → typed confirmation → idempotency key → durable audit event.
- **Human roles** mirror `SSC-GOV-002` §3: `human_ceo`, `human_admin`, `human_developer`, `independent_auditor_view`. AI executives have no Command Center login.

---

## 7. AI CEO Orchestration

The AI CEO is a registered employee (`role_classification: orchestrator`, `AI-T2` maximum) running in the agent runtime. It never holds approval rights.

| Step | Mechanism | Guardrail |
|---|---|---|
| 1. Directive intake | Human submits `Directive` (objective, project, constraints, budget ceiling) through the Control Plane | Only authenticated humans create directives; stored with `created_by_human_id`. |
| 2. Decomposition | AI CEO produces a `Plan` artifact: a DAG of `TaskSpec`s with department, required role class, inputs, acceptance criteria, evidence contract, estimated cost, autonomy tier | Plan validated against JSON Schema and the org registry; unknown departments/roles rejected. |
| 3. Plan approval | PDP evaluates the plan: budget above threshold, any `Tier 3–4` task, external side effects or new tools ⇒ `REQUIRE_APPROVAL` | Human approval bound to the plan digest; any later edit invalidates it. |
| 4. Assignment | Scheduler maps each `TaskSpec` to an eligible employee (department, role class, tools, clearance, availability) | Maker, senior reviewer and verifier for one task are distinct identities (DB constraint, `SSC-ARC-004` §4). |
| 5. Dependency management | Tasks become `READY` only when all upstream tasks are `COMPLETED` and their artifacts verified | Upstream rejection re-plans downstream tasks; never silently proceeds. |
| 6. Progress aggregation | AI CEO consumes `ProgressReported` and `StepCompleted` events into a directive status report | Report cites event IDs; numbers come from projections, not model text. |
| 7. Escalation | Blocked, failed-twice, over-budget, held or ambiguous tasks raise `EscalationRaised` to the owning executive, then the Human CEO | Escalations cannot be closed by the agent that raised them. |
| 8. Verified reporting | Final directive report = verified artifacts + verification records + actual cost + timeline, assembled from the database | Report goes through `HumanizerPort` only for prose; numbers and evidence labels are invariant-locked. |

**Orchestration library stance:** the planner and step graph are native (`BUILD`) on the durable execution engine. LangGraph and Microsoft Agent Framework are design references behind `OrchestrationAdapter` (`ADAPT`), used — if at all — only *inside* a single step, so their own checkpointers never become the source of truth (`ADR-ARC-003`).

---

## 8. Executive and Department Hierarchy

- The registry stores the 18 departments using the canonical slugs `dept-01-executive-management` … `dept-18-documentation-writing` (`SSC-KNW-001` §5), the executive roles of `SSC-ORG-002`, and each department's owning executive.
- Hierarchy is data, not code: `department → executive owner → employees (reporting_manager)`. Routing, escalation and Layer 2 knowledge ACLs all read the same registry.
- Independent offices (`CISO`, `CLO`, `CQO`) are flagged `independent_assurance = true`. The PDP refuses any registry change that would make an assurance office report to a delivery executive (`SSC-SEC-001` §1.2).
- Registry changes are governed objects: proposals → `CHRO` + `CISO` review → Human CEO for `Tier 3–4` or privileged roles (`SSC-GOV-002` row "AI employee creation").

---

## 9. AI Employee Lifecycle & Execution

### 9.1 Lifecycle

```mermaid
stateDiagram-v2
    state "Employee" as EMP {
        [*] --> PROVISIONING
        PROVISIONING --> ACTIVE: First spec version APPROVED
        ACTIVE --> SUSPENDED: Human/CISO action, KPI breach, incident
        SUSPENDED --> ACTIVE: Re-approval recorded
        ACTIVE --> RETIRED: Decommissioned
        SUSPENDED --> RETIRED: Decommissioned
    }
    state "Spec version" as SPEC {
        [*] --> DRAFT
        DRAFT --> PENDING_APPROVAL: Submitted (SSC-HR-001 schema)
        PENDING_APPROVAL --> APPROVED: CHRO + CISO review, Human CEO if Tier 3-4
        PENDING_APPROVAL --> REJECTED: Changes requested
        APPROVED --> SUPERSEDED: Newer version approved
    }
```

- **Two state machines (B5-04).** The employee and its spec versions are separate. An employee always runs exactly one `APPROVED` spec version. Submitting or rejecting a new version never changes the employee's state; approval switches over atomically at the next lease boundary, and the previous version becomes `SUPERSEDED`. Tokens minted after switch-over carry only the new version's tools; earlier tokens expire, or are revoked when permissions shrank.

- An employee **spec** (the `SSC-HR-001` §2 YAML) is versioned and immutable once approved; any change to `allowed_tools`, `authority_tier`, model assignment or memory scope creates a new version that needs approval again.
- Suspension takes effect at the next lease check (≤ lease interval, default 30 s): running steps stop at the next checkpoint boundary, open capability tokens are revoked, queued tasks are returned to the scheduler — **unless a task is in `EXECUTING_EFFECTS` or `RECONCILING`, in which case it keeps that state** (B5-03).

### 9.2 Execution Loop (one task attempt)

1. **Claim** a `READY` task via `SELECT … FOR UPDATE SKIP LOCKED`, create an `attempt` with a lease (default 30 s, renewed by heartbeat).
2. **Obtain capability token** from the Control Plane: bound to `employee_id`, `employee_spec_version`, `task_id`, `attempt_id`, `tenant_id`, `project_id`, allowed tools, model classes, budget reservation, expiry ≤ 15 min, renewable while the lease is held.
3. **Ground & recover** (`SSC-HR-001` §4): load the latest checkpoint for this task; skip completed steps.
4. **Build context:** retrieval through `KnowledgeRetrievalPort` with the token's `AuthorizationContext`; pin every `knowledge_id@version` used into the step checkpoint.
5. **Run steps:** each step = model call(s) via Model Gateway and/or tool call(s) via Tool Gateway, followed by a checkpoint write. External side effects are only *proposed* here; they are dispatched later in `EXECUTING_EFFECTS` through the side-effect ledger (§12.3).
6. **Self-checks** after the final edit (build/test/scan where applicable) recorded as tool-execution evidence.
7. **Submit** an `Artifact` (content digest, evidence refs, claim map, open risks) → task moves to review.
8. **Release** lease and token. On any failure the attempt is recorded with a normalized error; retry policy decides the next state.

### 9.3 Structured Outputs

Every employee output that changes state is a JSON object validated against a registered schema (`ArtifactSubmission`, `PlanProposal`, `ReviewVerdict`, `VerificationVerdict`, …). Free text is allowed only inside typed fields. Schema validation failure is a retryable step error, never a silent pass.

---

## 10. Provider-Independent Model Gateway

### 10.1 Components

| Component | Responsibility |
|---|---|
| **Capability Registry** | Rows per `model_id`: provider, version, capabilities (`text`, `json_schema`, `tool_calls`, `streaming`, `vision`, `embeddings`), context window, max output, price per input/output token (dated), **data-handling profile** (`zero_data_retention`, `no_training`, processing regions), maximum data classification allowed, status (`active`/`deprecated`/`blocked`), approval record. |
| **`ModelAdapter`s** | One per provider API family; translate a canonical request into provider calls; normalize responses, usage and errors. |
| **Router** | Selects a model for a request from required capabilities + data classification + tenant residency policy + employee's allowed model classes + budget + health. |
| **Budget Guard** | Reserves the maximum possible cost before the call; reconciles with actual usage afterwards; hard-stops at limits. |
| **Policy Hooks** | Pre-call redaction of secrets/PII where the profile requires it (`SEC-AI-12`); post-call output schema validation; prompt-injection framing of retrieved content. |

### 10.2 Canonical Request / Response (conceptual)

Request: `{request_id, idempotency_key, capability_token, purpose, required_capabilities[], data_classification, residency_constraint, messages[], tools[], response_schema?, max_output_tokens, timeout_ms, stream}`.
Response: `{request_id, model_id, provider, output | tool_calls[], finish_reason, usage{input_tokens, output_tokens, cached_tokens}, cost{amount, currency, price_version}, latency_ms, error?}`.

### 10.3 Routing, Fallback and Privacy

```mermaid
flowchart TD
    Req["Model request + capability token"] --> Auth{"Token valid,\nmodel class allowed?"}
    Auth -->|No| Deny["DENIED"]
    Auth -->|Yes| Filter["Candidates = registry models with\nall required capabilities AND\nclassification ceiling >= request AND\nregions within tenant residency AND\nstatus active"]
    Filter --> Empty{"Any candidate?"}
    Empty -->|No| Fail["FAIL CLOSED: NO_COMPLIANT_MODEL\n(escalate, never relax policy)"]
    Empty -->|Yes| Budget{"Budget reservation\nsucceeds?"}
    Budget -->|No| Stop["BUDGET_EXHAUSTED -> task WAITING_APPROVAL"]
    Budget -->|Yes| Call["Call preferred candidate"]
    Call --> OK{"Success?"}
    OK -->|Yes| Rec["Record usage + cost + span"]
    OK -->|"Retryable error"| Next["Next candidate from the SAME\nfiltered set (same or stricter privacy)"]
    Next --> Call
    OK -->|"Non-retryable"| Err["Normalized error to step"]
```

- **Fallback never widens privacy or residency.** The fallback set is computed once from the request's constraints; a provider outside the tenant's residency or below the classification ceiling is never eligible, even during an outage (`SSC-KNW-001` §23.3 Q2 resolution, `ADR-ARC-005`).
- **Error normalization:** `RATE_LIMITED`, `TIMEOUT`, `PROVIDER_UNAVAILABLE`, `CONTEXT_TOO_LONG`, `CONTENT_FILTERED`, `INVALID_REQUEST`, `AUTH_FAILED`, `SCHEMA_VIOLATION`, `BUDGET_EXHAUSTED`, `NO_COMPLIANT_MODEL`. Only the first three are retried by the gateway; `SCHEMA_VIOLATION` is retried at the step level (§9.3), not by the gateway (catalogue: `SSC-ARC-003` §6).
- **Timeouts and retries:** per-request timeout; exponential backoff with jitter; max attempts per request (default 3) and per step; circuit breaker per provider/model.
- **Streaming:** streamed tokens are forwarded to the Command Center as *agent-reported* progress; the stored output is the final assembled response.
- **Initial providers:** chosen in Phase 6 from those with documented zero-retention/no-training terms acceptable to `CLO`; the registry makes the choice data, not code. Until a provider passes the `CLO`/`CISO` profile check its status is `blocked` (`CANNOT_VERIFY` today).

### 10.4 Budget Enforcement

Budgets exist at **organization → project → directive → task → employee** levels (`finops` schema). A call proceeds only if a reservation succeeds at every level in one transaction. Actual cost replaces the reservation on completion; unreconciled reservations expire with the lease. Exceeding a soft threshold raises an alert; reaching a hard limit moves the task to `WAITING_APPROVAL` with a `budget_increase` approval request (`Tier 4` per `SSC-GOV-002` "Financial spend, API cap increases").

---

## 11. Multi-Agent Communication, Scheduling & Delegation

### 11.1 Communication Protocol

Agents never talk directly. All coordination is **typed, persisted messages** on the event log, routed by the scheduler. Every message uses one envelope (`SSC-ARC-003` §2):

`{message_id, message_type, schema_version, tenant_id, project_id, directive_id, task_id, correlation_id, causation_id, sender{kind, id, spec_version}, recipient{kind: employee|role|department|human_queue, id}, payload, evidence_refs[], idempotency_key, capability_token_id, created_at}`

- **Peer output is data.** A message payload from another agent is placed in the recipient's context inside a delimited untrusted-data frame and cannot grant tools, change tiers or approve anything (`SSC-SEC-005` §1.4).
- **Sender identity is asserted by the gateway, not the payload.** The runtime stamps `sender` from the capability token; payload claims of identity are ignored.
- **Message types:** the single event catalogue is `SSC-ARC-003` §2.1 (B5-05); this document does not list them separately.

### 11.2 Task State Machine

```mermaid
stateDiagram-v2
    [*] --> PLANNED
    PLANNED --> READY: Plan approved & dependencies met
    READY --> RUNNING: Claimed with lease
    RUNNING --> WAITING_DEPENDENCY: Needs upstream output
    RUNNING --> WAITING_APPROVAL: Budget limit / scope or tool request
    RUNNING --> PAUSED: Human pause or emergency stop
    READY --> PAUSED: Human pause or emergency stop
    RUNNING --> SUBMITTED: Artifact (incl. proposed effects) submitted
    RUNNING --> READY: Lease lost / retryable failure
    RUNNING --> FAILED: Retries exhausted
    WAITING_DEPENDENCY --> READY
    WAITING_APPROVAL --> READY: Approved
    PAUSED --> READY: Resumed (global stop lifted by Human CEO)
    SUBMITTED --> IN_REVIEW: Senior reviewer assigned
    IN_REVIEW --> READY: Changes requested
    IN_REVIEW --> IN_VERIFICATION: Review passed
    IN_VERIFICATION --> READY: Verification failed
    IN_VERIFICATION --> AWAITING_HUMAN: Verified + assurance cleared, Tier 4 required
    IN_VERIFICATION --> EXECUTING_EFFECTS: Verified + cleared, effects below Tier 4
    IN_VERIFICATION --> COMPLETED: Verified + cleared, no effects
    AWAITING_HUMAN --> EXECUTING_EFFECTS: Human approved (digest-bound), effects pending
    AWAITING_HUMAN --> COMPLETED: Human approved, no effects
    AWAITING_HUMAN --> READY: Human requested changes
    EXECUTING_EFFECTS --> COMPLETED: All effects COMMITTED / reconciled
    EXECUTING_EFFECTS --> RECONCILING: Effect state UNKNOWN
    RECONCILING --> EXECUTING_EFFECTS: Human reconciled, remaining effects pending
    RECONCILING --> COMPLETED: Human reconciled, all effects settled
    RECONCILING --> FAILED: Human resolved NOT_COMMITTED
    EXECUTING_EFFECTS --> FAILED: Effect definitively FAILED - no auto-retry
    EXECUTING_EFFECTS --> EXECUTING_EFFECTS: Lease lost - new attempt resumes here
    IN_VERIFICATION --> ON_HOLD: CISO / CLO / CQO hold (any non-terminal state)
    ON_HOLD --> PLANNED: Released (human), pre-hold PLANNED
    ON_HOLD --> READY: Released (human), pre-hold READY or RUNNING
    ON_HOLD --> IN_REVIEW: Released (human), pre-hold SUBMITTED/IN_REVIEW/IN_VERIFICATION/AWAITING_HUMAN - re-review
    ON_HOLD --> EXECUTING_EFFECTS: Released (human), pre-hold EXECUTING_EFFECTS - gateway re-check
    ON_HOLD --> RECONCILING: Released (human), pre-hold RECONCILING
    ON_HOLD --> PAUSED: Released (human), pre-hold PAUSED
    ON_HOLD --> FAILED: Released (human), pre-hold FAILED
    ON_HOLD --> WAITING_APPROVAL: Released (human), pre-hold WAITING_APPROVAL
    ON_HOLD --> WAITING_DEPENDENCY: Released (human), pre-hold WAITING_DEPENDENCY
    ON_HOLD --> CANCELLED: Hold upheld
    FAILED --> READY: Human retry, only if no effect was ever dispatched
    FAILED --> CANCELLED
    COMPLETED --> [*]
    CANCELLED --> [*]
```

Rules not drawn as arrows (to keep the diagram readable):
- **Holds:** any non-terminal state → `ON_HOLD` when a `CISO`/`CLO`/`CQO` hold is placed (a `RUNNING` attempt stops at its next checkpoint boundary first). The task's state at that moment is stored in `hold_task.pre_hold_state` (`SSC-ARC-004` §2). If several holds overlap, the earliest hold's `pre_hold_state` is kept, and release happens only when the **last** active hold is released. **Release (human-only) always restores exactly the recorded pre-hold state**, with these mappings:
  - `PLANNED` → `PLANNED` (plan approval still required).
  - `READY` or `RUNNING` → `READY` (a new attempt resumes from its checkpoint).
  - `SUBMITTED`, `IN_REVIEW`, `IN_VERIFICATION` or `AWAITING_HUMAN` → `IN_REVIEW`. Senior review, verification, clearance and approvals are re-run; approvals already given stay valid only if the digest is unchanged and no hold finding touches them.
  - `EXECUTING_EFFECTS` → `EXECUTING_EFFECTS`; every remaining dispatch passes the gateway re-check (§12.3).
  - `RECONCILING`, `PAUSED`, `FAILED`, `WAITING_APPROVAL` and `WAITING_DEPENDENCY` → the same state. A released `FAILED` task stays `FAILED`, and a released `PAUSED` task stays `PAUSED` until its pausing authority resumes it.
  - `ON_HOLD` is never stored as a pre-hold state.
  - A release never moves a task that had any effect `DISPATCHED` or later back to `READY`, `RUNNING` or `IN_REVIEW`.
  - The PDP refuses any release whose target differs from the target **mapped** from `pre_hold_state` by this list.
  - A hold on an artifact, plan, project, employee or integration puts every affected non-terminal task on `ON_HOLD` by the same rules.
  - `FAILED → READY` is a human decision through `RetryTask`, allowed only when no effect of the task was ever dispatched; otherwise the task is `CANCELLED` and any retry is a new, separately approved task.
- **Cancellation:** any non-terminal state → `CANCELLED` on `CancelTask` or rejection (human or owning executive per `SSC-GOV-002`). In `EXECUTING_EFFECTS`, already `COMMITTED` effects are not undone automatically; compensation needs its own approved task.
- **Emergency stop:** `global_state = PAUSED/STOPPED` moves `READY`/`RUNNING` tasks to `PAUSED`; lifting a global stop is Human CEO only.
- **`RECONCILING`** is used only for effects in state `UNKNOWN` (or a `NOT_FOUND` lookup) and is resolved only via `ResolveSideEffect` (§12.3 step 3a); `WAITING_APPROVAL` is used only for budget, scope and tool requests raised in `RUNNING`. Resolution is human-only in both.
- `COMPLETED` is reachable only through review + independent verification + assurance clearance; external effects only from `EXECUTING_EFFECTS` (§12.3).

### 11.3 Scheduling and Delegation

- **Queue:** `work.tasks` rows in `READY` with priority, `not_before`, required role class and department. Workers claim with `FOR UPDATE SKIP LOCKED`; `LISTEN/NOTIFY` wakes idle workers (`ADR-ARC-004`).
- **Fairness and limits:** per-project and per-employee concurrency caps; per-provider rate budgets feed back into claim eligibility.
- **Delegation:** an employee may request subtasks only by emitting a `PlanProposal` fragment; the AI CEO/owning executive accepts it and the scheduler creates the subtasks. No employee creates or assigns tasks for itself directly.
- **Timeouts:** step timeout, attempt timeout and task deadline; expiry moves the task to `READY` (retry) or `FAILED` and raises an escalation — **except** in `EXECUTING_EFFECTS` or `RECONCILING`, where the task keeps its state and only the escalation is raised (B5-11).
- **Cancellation:** cooperative at the next checkpoint boundary; in-flight tool calls get a cancel signal; pending side-effect intents are marked `CANCELLED_BEFORE_COMMIT` or reconciled (§12.3).

---

## 12. Persistence: PostgreSQL, `pgvector`, Checkpoints, Events, Idempotency

Full entity model, relationships, `RLS` design and recovery algorithms are in [DATA-ARCHITECTURE.md](architecture/DATA-ARCHITECTURE.md) (`SSC-ARC-004`). Summary:

### 12.1 Relational Core

- One PostgreSQL 16+ cluster; logical schemas `org`, `iam`, `work`, `exec`, `knowledge`, `assurance`, `finops`, `telemetry`, `audit`.
- Every tenant-scoped table carries `tenant_id UUID NOT NULL` (and `project_id UUID` where project-scoped) with `ENABLE` + `FORCE ROW LEVEL SECURITY`. Policies read transaction-local settings `app.tenant_id`, `app.project_ids`, `app.actor_id`, `app.actor_role`, `app.department_id`, `app.clearance` set with `SET LOCAL` at transaction start and reset on pool checkout (`SSC-KNW-001` §10.1).
- `pgvector` embeddings live in `knowledge.chunks` beside the relational row, under the same `RLS` policy, written in the same transaction (`ADR-KNW-001`). Index type (`HNSW`/`halfvec`) and filtered-scan parameters are tuned in Phase 6–8 (`CANNOT_VERIFY` until measured).

### 12.2 Native Durable Execution Engine (`BUILD`)

| Element | Purpose |
|---|---|
| `exec.executions` | One per task attempt chain; status, current step, lease owner, lease expiry. |
| `exec.steps` | Ordered step records with input digest, output digest, status, error. |
| `exec.checkpoints` | JSON state snapshot per committed step (`schema_version`, `sha256`), pinned knowledge versions, model/tool call IDs. **JSON only — no `pickle` or language-native serialization** (`CVE-2025-68664`). |
| `exec.events` | Append-only event log per stream (`stream_id`, `seq`), hash-chained (`prev_hash`), never updated or deleted by app roles. |
| `exec.idempotency_keys` | Unique `(scope, key)` with stored result digest; a repeated request returns the stored result. |
| `exec.side_effect` | Ledger of external effects (one name and one status set everywhere, B5-02): `INTENT_RECORDED → DISPATCHED → COMMITTED \| FAILED \| UNKNOWN`; `UNKNOWN → COMMITTED \| FAILED` (gateway reconcile or human resolution, `NOT_COMMITTED` = `FAILED`); `INTENT_RECORDED → CANCELLED_BEFORE_COMMIT`; `COMMITTED → COMPENSATED` only by a separately approved compensation task. No status returns to `INTENT_RECORDED`, and nothing reaches `COMMITTED` without `DISPATCHED`. |
| `exec.outbox` | Rows written in the same transaction as state changes; relayed to SSE, notifications and telemetry at-least-once by sequence; consumers deduplicate by `message_id` (effectively once per consumer). |

### 12.3 External Side Effects & Recovery

0. **External effects are never dispatched from `RUNNING`.** During `RUNNING` an employee may only *propose* effects: each proposed effect (type, target, full content, schedule) is part of the submitted artifact and therefore covered by its digest. Dispatch happens only in state `EXECUTING_EFFECTS`, which is reachable solely after senior review, a passing independent verification record, the required `CISO`/`CLO`/`CQO` assurance clearance **and** (for Tier 4) human approval — all bound to the **same** artifact digest. Internal writes (`write_internal` tools) are not external effects.
1. Before any external effect (send, deploy, payment request, ticket creation, webhook) the step writes an `INTENT_RECORDED` row with an idempotency key **derived from task + step + effect**; the intent is written only through the SECURITY DEFINER function `exec.record_side_effect_intent()` (the `sscorps_runtime` role has no direct `INSERT`/`UPDATE` on `exec.side_effect`), which refuses it unless the task is in `EXECUTING_EFFECTS` and the verification, clearance and approval records match the current artifact digest.
2. The Tool Gateway (Z2b) **re-checks** task state and the digest-bound verification, clearance and approval records itself before dispatch (it never trusts the worker's claim), then dispatches the effect passing the idempotency key to the external system where supported. The re-check covers task state, the passing senior review, the passing independent verification, every required `CISO`/`CLO`/`CQO` clearance, the Tier 4 human approval where required, every active hold on the task or its project and every emergency stop — all bound to the current artifact digest — and it runs in **the same transaction** that marks the effect `DISPATCHED` (`exec.begin_dispatch()`, `FOR SHARE` on the task; hold placement takes `FOR UPDATE` on the task, so a hold and a dispatch are strictly ordered). An external-effect call without an intent id is refused (B5-09).
3. The **gateway** (role `sscorps_gateway`, never the worker) records every automated outcome through `exec.record_side_effect_result()`: the dispatch result (`COMMITTED` with external reference, `FAILED` or `UNKNOWN`) **and** every `ReconcileSideEffect` result. Workers only receive the result read-only.
3a. **Human reconciliation** (task in `RECONCILING`, or a `NOT_FOUND` lookup) is recorded only through the control-plane command `ResolveSideEffect{side_effect_id, outcome: COMMITTED | NOT_COMMITTED, external_ref?, evidence_ref, comment}`. It is decided by an authenticated human (the accountable human of the owning department, or `human_ceo`) with step-up auth. The control plane writes it through `exec.record_side_effect_resolution()` (role `sscorps_control`, sole `EXECUTE`), in the same transaction as an audit event. `NOT_FOUND` is never turned into `NOT_COMMITTED` automatically. A `NOT_COMMITTED` outcome does **not** re-send: any new attempt needs a new intent on a newly approved artifact digest.
4. **After a crash**, a task already in `EXECUTING_EFFECTS` is resumed **in `EXECUTING_EFFECTS`** by a new attempt; it never returns to `READY`/`RUNNING`, so the maker pipeline is not re-run after effects were committed. `INTENT_RECORDED` effects may be dispatched only after the gateway re-check in step 2. For a side effect left in `DISPATCHED`/`UNKNOWN`, the runtime **does not resend**; it runs the integration's reconciliation query (look up by idempotency key / external reference). If the integration cannot be queried, the task goes to `RECONCILING` for a human; a definitively `FAILED` effect moves the task to `FAILED` (a retry is a new, separately approved task).

```mermaid
sequenceDiagram
    participant W as Worker
    participant DB as PostgreSQL
    participant TG as Tool Gateway
    participant X as External System
    W->>DB: Checkpoint step N-1 (committed)
    W->>DB: record_side_effect_intent() - INTENT_RECORDED (key K)
    W->>TG: InvokeTool(intent K)
    TG->>DB: Re-check gates, mark DISPATCHED (one transaction)
    TG->>X: Request with key K
    Note over W: Worker crashes here
    participant R as Recovery Worker
    R->>DB: Lease expired - claim execution
    R->>DB: Load checkpoint N-1, find effect K = DISPATCHED
    R->>TG: Reconcile(K) - query, never resend
    TG->>X: Lookup by key K
    X-->>TG: Found (external ref)
    TG->>DB: record_side_effect_result(K, COMMITTED, ref) - gateway role only
    TG-->>R: COMMITTED (read-only result)
    R->>DB: Checkpoint step N (no ledger write)
    R->>R: Continue at step N+1
```

---

## 13. Authentication, Authorization (RBAC / ABAC) and `RLS`

### 13.1 Human Identity

- **OIDC** against an external or self-hosted Identity Provider behind an `IdentityAdapter`. Phishing-resistant MFA required for `human_ceo` and `human_admin`.
- **IdP selection is open:** no identity provider was audited in Phase 1. Selecting one requires a `REUSE/ADAPT/BUILD/REJECT` audit before Phase 5 (open item `OQ-ARC-01`, §20). Building a password system in-house is **not** the default.
- Sessions: server-side, HTTP-only cookie, idle timeout and absolute lifetime; access context re-derived on each request; live membership/revocation check (`SSC-SEC-004` §1.4, `CVE-2026-132254` lesson).

### 13.2 Agent (Workload) Identity

- Each process role (`worker`, `gateway`, `verifier`) authenticates with its **own** workload credential (mTLS client certificate or cloud workload identity) — this identifies the process role and site, not an employee. Vault policies grant secrets to the `gateway` identity only; the `worker` identity can request capability tokens and claim work but read no secrets. Lifecycle of these credentials: `RB-03`.
- Per task attempt the Control Plane mints a **capability token**: signed, audience-restricted, ≤ 15 min, bound to the attempt lease, listing tools, model classes, budget reservation and data scope. Gateways and the DB session setup verify it; revocation is a row in `iam.revoked_tokens` checked on every gateway call.
- Agents never receive provider API keys, database passwords or OAuth refresh tokens. Gateways fetch those from the vault server-side (`ADR-ARC-007`).

### 13.3 Authorization Layers

| Layer | Where | What it decides |
|---|---|---|
| **RBAC** | PDP (Control Plane), mirrored in token claims | Role → permitted actions; approval rights are per gate kind and per `SSC-GOV-002` row (§17.3), never a generic "approve Tier 4" permission. |
| **ABAC** | PDP | Attributes: authority tier, AI tier (`AI-T0`–`T4`), tenant/project membership, department, clearance, data classification, residency, hold status, artifact digest match. |
| **Separation-of-duty** | PDP **and** DB constraints | `verifier ∉ {maker, senior_reviewer}`; approver ≠ requester; assurance-on-assurance routing (`SSC-KNW-001` §13.2). |
| **`RLS`** | PostgreSQL | Tenant/project/department/clearance visibility on every tenant-scoped row, including vectors. Backstop if service code is wrong. |

PDP decisions are `ALLOW`, `DENY`, `REQUIRE_APPROVAL{tier, approver_roles}`, `HOLD{office}` with obligations (`audit`, `redact`, `step_up_auth`). Every decision is logged with the policy version used.

---

## 14. Knowledge, Memory & Retrieval Adapters

All 11 Phase 2 logical interfaces (`SSC-KNW-001` §18) are implemented as named modules; their operations, payloads and errors are specified in `SSC-ARC-003` §5.

| # | Logical Interface (`SSC-KNW-001` §18) | Technical Adapter / Module | Deployable | Data Owner (schema) |
|---|---|---|---|---|
| 1 | `KnowledgeIngestionPort` | `knowledge.ingestion` pipeline using `SandboxAdapter` (parsing), `ModelAdapter` (embeddings via residency router), DLP scanner | agent-runtime (+ sandbox) | `knowledge` |
| 2 | `KnowledgeRetrievalPort` | `RetrievalAdapter` (PostgreSQL `tsvector` + `pgvector`, RRF, authority rerank, abstention) | agent-runtime | `knowledge` |
| 3 | `AuthorizationContextContract` | Capability token + `DbSessionContext` (`SET LOCAL app.*`) in both deployables | both | `iam` |
| 4 | `KnowledgeObjectPort` | `knowledge.lifecycle` service (versioned objects, state machine, separation constraints) | control-plane (commands) / runtime (proposals) | `knowledge` |
| 5 | `VersionResolutionPort` | `knowledge.versions` resolver (`as_of_utc`), pin recorded in `exec.checkpoints` | agent-runtime | `knowledge`, `exec` |
| 6 | `CitationProvenancePort` | `knowledge.provenance` resolver; excludes `private_source_project_ref` by view + column privilege | agent-runtime | `knowledge` |
| 7 | `VerificationRequestPort` | `verification` service + verifier worker pool (`Z3`) | control-plane (assignment) / verifier pool | `assurance` |
| 8 | `HumanizerPort` | `HumanizerAdapter` + deterministic invariance diff + `CQO` gate | agent-runtime | `assurance` (results) |
| 9 | `MemoryExtractionPort` | `MemoryAdapter` wrapping `Mem0` (telemetry off, `/configure` off, UUID scope, non-authoritative) | agent-runtime | `knowledge.runtime_memory` |
| 10 | `KnowledgePromotionPort` | `knowledge.promotion` workflow on the durable execution engine (6 gates as tasks with approvals) | both | `knowledge`, `assurance` |
| 11 | `DeletionRevocationPort` | `lifecycle.purge` orchestrator (SQL + `pgvector` + object store + caches + `Mem0` + tombstone log) | agent-runtime (executor) / control-plane (approval) | `knowledge`, `audit` |

**Runtime memory mapping (`CONSTITUTION.md` §10):** working memory = in-process step context, persisted only via checkpoints; episodic = `exec.events`; semantic = bounded `Mem0` over `pgvector`; procedural = Layer 3 playbooks; project/employee/company = Layers 4/2/1; execution state = checkpoints. Redis is **not** required; an optional cache may be added later behind an adapter without becoming a source of truth.

**Consent artifacts (`SSC-KNW-001` §22 item 6, `SSC-SEC-006`):** every consent grant or withdrawal is an immutable `privacy.consent_artifacts` row (subject reference, notice version, purposes, channel, granted/withdrawn, timestamp, evidence digest) plus a `ConsentRecorded` event; outreach and processing checks read the latest artifact per subject and purpose (`SSC-ARC-004` §2).

---

## 15. MCP Tool Gateway

| Concern | Design |
|---|---|
| **Registration** | Tools are registry rows: `tool_id`, version, provider (`mcp`/`native`), JSON input/output schemas, side-effect class (`read`, `write_internal`, `external_effect`), required AI tier, egress destinations, data classification ceiling, `CLO`/`CISO` approval record. Unapproved tools cannot be assigned. |
| **Permission** | Call allowed only if the tool is in the capability token **and** the employee spec **and** the PDP allows it for the current tenant/project/tier. `external_effect` tools always pass through the side-effect ledger and approval check. |
| **MCP integration** | MCP SDKs (`TS >= 2.5.0`, `Py >= 2.3.0` per `SSC-KNW-001` §22) used by the gateway as client. Each agent session gets its **own** MCP server process/transport (no shared transports, `CVE-2026-111770`); stdio or loopback-only binds; OAuth audience checked (`CVE-2026-104850`); remote `$ref` resolution disabled (`CVE-2026-116686`). |
| **Schema validation** | Inputs validated before dispatch; outputs validated after; oversized or non-conforming output is rejected, never passed to the model raw. |
| **Session isolation** | MCP servers with filesystem/shell/network capability run inside `Z4` sandboxes with a per-session ephemeral workspace. |
| **Timeouts** | Per-tool timeout and output size cap; cancel propagated on task cancellation. |
| **Output handling** | Tool output is untrusted data: wrapped in a data frame, scanned for secrets/PII before entering model context or storage. |
| **Egress policy** | Default deny. Each tool declares destinations; the gateway (and sandbox network policy) allows only those; redirects re-checked (`CVE-2026-62240`). |
| **Audit** | Every call writes `tool_calls` row + span: tool, version, token, tenant, input digest, output digest, duration, decision, side-effect ref. |

---

## 16. Agent Sandbox & Code Execution

- **`SandboxAdapter`** with two backends: **local** rootless container runtime (no network by default, read-only base image, per-session tmpfs workspace, CPU/memory/pids/time limits, seccomp default profile, no host mounts) and **cloud** `kubernetes-sigs/agent-sandbox` with gVisor/Kata runtime class and default-deny network policy (`REUSE`, `SSC-RES-001`).
- **Fail closed:** if no sandbox backend is healthy, code execution and untrusted parsing are refused. There is no "run on host" fallback.
- **Inputs/outputs:** files copied in by digest; outputs copied out, size-capped and scanned (secrets, malware signatures where available) before storage.
- **Images:** pinned by digest; built in CI; scanned by `trivy` (digest-pinned itself, `CVE-2026-33634`).
- **Uses:** running tests/builds for engineering tasks, parsing uploaded documents (`KnowledgeIngestionPort` stage 5), hosting MCP servers that need shell/filesystem access.

---

## 17. Security Policy Engine, Verification & Approval Services

### 17.1 Policy Engine

- **Native PDP (`BUILD`)** over versioned policy tables (roles, permissions, tier rules, approval thresholds, residency rules, holds). Policies are data reviewed through the same governed-object workflow; every decision records `policy_version`.
- **External engines** (e.g. OPA, Cedar) were not audited in Phase 1; the PDP sits behind a `PolicyAdapter` so one can replace it after a Phase 1-style audit (`OQ-ARC-02`).
- **Autonomy tiers:** `SSC-GOV-002` Tier 0–4 for actions; `SSC-SEC-005` `AI-T0`–`T4` for agent capability ceilings. Two separate computations, never mixed:
  - **Capability ceiling** (what the agent may attempt) = `min(spec ai_tier, tool required tier, token tier)` — can only *narrow* what an agent can do.
  - **Required approval tier** (who must sign off) = `max(action tier from SSC-GOV-002, tool side-effect tier, PDP-computed tier)` — can only *raise* the gate; no spec, tool or token setting can lower it. Tier 4 always yields `REQUIRE_APPROVAL` with human approvers.
- **Holds:** `security_hold` (`CISO`), `legal_hold` (`CLO`), `quality_hold` (`CQO`) attach to tasks, artifacts, plans, projects, employees or integrations and can be placed on any non-terminal state. A hold blocks all forward state transitions and related side effects. AI assurance employees may **place** holds; **release** requires the human accountable for that office (designated in the registry) or the Human CEO — no AI employee releases a hold (`CLAUDE.md` authority rule; stricter than `SSC-GOV-002` §4 item 2, which bars delivery leads).
- **Kill & emergency stop:** a single `org.runtime_controls` row (`global_state ∈ {RUNNING, PAUSED, STOPPED}`) plus per-employee/per-integration switches. Workers check it at claim, at every step boundary and gateways check it on every call; `STOPPED` also revokes all capability tokens. Triggerable by `human_ceo`, `human_admin` or `CISO` office (`SSC-GOV-002` "Emergency company-wide stop").

### 17.2 Verification Service

- Assignment picks a verifier from the `independent_verifier` pool of the required office (`CQO`, `CISO`, `CLO`), enforcing `verifier ∉ {maker, senior_reviewer}` and assurance-on-assurance routing.
- The verifier runs in a **fresh session** in pool `Z3`: it receives the raw artifact, unedited tool outputs and sources; it does **not** receive the maker's conversation or working memory (`ADR-KNW-006`). It decomposes claims itself; a maker-supplied claim map is optional input only.
- Output: `VerificationVerdict` with per-claim `CONFIRMED`/`SUSPECTED`/`CANNOT_VERIFY`, methods used, and pass/fail against the task's evidence contract (`SSC-KNW-TPL-003`).

### 17.3 Approval Service

- `ApprovalRequest{subject_type, subject_id, subject_digest, tier, required_roles[], reason, risk_summary, expires_at}`.
- An approval is valid only for the exact `subject_digest`; any change to the artifact, plan, budget or target environment invalidates it.
- Decisions are written to `assurance.approvals` + an `ApprovalDecided` event in one transaction. Approval is never inferred from silence or timeout; expired requests close as `EXPIRED`.
- **Gate kinds by tier** (approver must never be the maker or requester):

| Tier | Gate record | Who may decide |
|---|---|---|
| 2 | `ExecutiveSignoff` | Owning executive (AI or human) + peer review record |
| 3 | `AssuranceClearance` | Independent `CISO`/`CLO`/`CQO` office verifier (AI or human) per scope |
| 4 | `HumanApproval` | Named human roles only, step-up auth; plus `CounselAttestation` where required |

- **Approval policy table** (versioned data, read by the PDP) maps **every** `SSC-GOV-002` §2 row (22 rows) to its gates; this table is the initial content and must be kept row-for-row in sync with the matrix (a mismatch is a release blocker). Gates are listed in order; all records bind to the same subject digest. Where this table is stricter than the matrix (e.g. human-only hold release) the stricter rule applies.

| `SSC-GOV-002` §2 activity | Required gate records |
|---|---|
| Research & OSS repository audits | `AssuranceClearance` (`CQO` + `CLO` license); `AGPL`/`GPL` adoption or paid SaaS → `CounselAttestation` (AGPL/GPL) + `HumanApproval` (`human_ceo`) |
| Project scoping & PRD sign-off | `ExecutiveSignoff` (`CPO`) + `AssuranceClearance` (`CQO`); major scope/budget shift → `HumanApproval` (`human_ceo`) |
| System & database architecture | `ExecutiveSignoff` (`CTO` + `CDO`) + `AssuranceClearance` (`CISO`); production infra / vendor commitment → `HumanApproval` (`human_ceo`) |
| Application coding & dev testing | Non-author review + `AssuranceClearance` (`CQO`); critical merge → `HumanApproval` (`human_developer`) if configured |
| UI/UX design & craft audits | `AssuranceClearance` (`CQO`) + Humanizer check; brand/key flows → human review |
| Automated code scans | CI gate result (failures block merge); `CQO` telemetry check |
| Threat modeling, SAST/DAST/SCA, `RLS` tests | `AssuranceClearance` (`CISO` + independent red/blue check); formal waiver → `RA-*` row |
| Security exception `EXC-*` (Medium/Low) | `AssuranceClearance` (`CISO`, +`CLO` if privacy/legal) + `AssuranceClearance` (`CQO` compensating control); renewal > 1 → `HumanApproval` (`human_ceo`) |
| Formal risk acceptance `RA-*` | `CISO` + `CLO` review → `AssuranceClearance` (`CQO` expiry & mitigation) → `HumanApproval` (`human_ceo` only, written) |
| Release security review & go/no-go | `AssuranceClearance` (`CISO` + `CLO` + `CQO`, independent verifier); production deploy → "Production deployment" row |
| External incident / regulatory notification | `CISO` + `CLO` drafts → `AssuranceClearance` (`CQO` evidence & timeline) → `CounselAttestation` → `HumanApproval` (`human_ceo`) |
| Production secrets, vault, key rotation | `ExecutiveSignoff` (`CISO` + `CTO`) + `AssuranceClearance` (`CISO`) → `HumanApproval` (`human_ceo` or authorized `human_admin`) |
| Open-source adoption (`MIT`/`Apache` vs `AGPL`/`GPL`) | `ExecutiveSignoff` (`CLO`) + `AssuranceClearance` (`CISO` supply chain); `AGPL`/`GPL` → `CounselAttestation` + `HumanApproval` (`human_ceo`) |
| Contracts, privacy policy, ToS, DPAs | `ExecutiveSignoff` (`CLO`) + `AssuranceClearance` (`CQO` citation) → `CounselAttestation` → `HumanApproval` (`human_ceo`) |
| Financial spend, API cap increases, invoices | `ExecutiveSignoff` (`CFO`) + AI CEO budget trace → `HumanApproval` (`human_ceo`) |
| Outbound emails, campaigns, social posts | `ExecutiveSignoff` (`CMO`) + `AssuranceClearance` (`CLO` anti-spam + `CQO`) → `HumanApproval` before live send/resume |
| Customer support replies | `AssuranceClearance` (`CQO` sampling) + Humanizer; refunds, SLAs, legal complaints → escalate to a human |
| Production deployment / DNS / destructive migration | `ExecutiveSignoff` (`CTO` + `COO`) + `AssuranceClearance` (`CISO` + `CQO` + `CLO`) → `HumanApproval` (`human_ceo` or authorized `human_admin`) |
| Cross-project pattern promotion | `ExecutiveSignoff` (`CDO`) + `AssuranceClearance` (`CISO` + `CLO` + `CQO`); policy exception → `HumanApproval` (`human_admin`) |
| AI employee creation, expansion, suspension | `ExecutiveSignoff` (`CHRO` + AI CEO) + `AssuranceClearance` (`CISO`); Tier 3–4 / privileged → `HumanApproval` (`human_ceo` only); suspension is a safety action (§9.1) |
| Emergency company-wide stop / task kill | Activate: `human_ceo`, `human_admin` or `CISO` office (safety action, no prior approval). Lift global stop: `HumanApproval` (`human_ceo` only). Lift employee / integration / project stop: `HumanApproval` (`human_ceo` or authorized `human_admin`) |
| Constitution / Authority Matrix amendment | `AssuranceClearance` (`CISO` + `CLO` + `CQO`) → `HumanApproval` (`human_ceo` only, ratification) |

- **`CounselAttestation`** is recorded by a `human_admin` or `human_ceo` with a reference to qualified counsel's written sign-off (counsel are not system users); it never replaces the `HumanApproval`.
- Risk acceptances (`RA-*`) and security exceptions (`EXC-*`) are approval subtypes with the limits of `SSC-SEC-001` §1.4; their **content** is stored in the private store (not this public repo).

---

## 18. Observability, Evaluation & Cost Attribution

- **OpenTelemetry** (`REUSE`) SDKs in both deployables; one semantic convention set: `sscorps.tenant_id` (UUID), `sscorps.project_id`, `sscorps.directive_id`, `sscorps.task_id`, `sscorps.attempt_id`, `sscorps.employee_id`, `sscorps.model_id`, `sscorps.tool_id`, `sscorps.cost.amount`.
- **Redaction processor** runs in-process before export: removes secrets, tokens, raw prompts/outputs for `CONFIDENTIAL`/`RESTRICTED_PII` data; only digests and sizes are exported.
- **`TelemetryAdapter`** (both deployables) wraps the OTel SDK setup, the redaction processor, the semantic conventions above and exporter selection, so the backend (PostgreSQL via Collector, optional Langfuse OTLP sink, or a future backend) changes by configuration, not code (`SSC-KNW-001` §22 item 3).
- **Collector** writes to `telemetry` tables in PostgreSQL (authoritative for the Command Center) and optionally to Langfuse MIT core over OTLP (`ADAPT`, no `ee/` modules).
- **Cost attribution** uses `finops.usage_records` written by the Model Gateway from provider-returned usage (observed), joined to task/directive/project/employee. Telemetry cost attributes are for correlation only; the ledger is the source for reports. Estimates (pre-call reservations, forecasts) are stored and labelled separately.
- **Evaluation:** versioned datasets in `telemetry.eval_datasets` (retrieval golden sets, claim-grounding sets, Humanizer invariance sets, tool-call correctness sets); runs record dataset version, model/registry version and results. Phase 8 executes them; all targets in `SSC-KNW-001` §21 remain `CANNOT_VERIFY` until then.

---

## 19. Deployment, Reliability & Scalability

### 19.1 Deployment Topologies

| Topology | Shape | Use |
|---|---|---|
| **Local** | Docker Compose: `control-plane`, `agent-runtime` as separate `worker` (×N), `gateway` and `verifier` containers, `postgres` (+`pgvector`), `otel-collector`, local sandbox runtime; secrets from a local vault/`.env` outside Git | Development, single-operator use, offline-capable work with local models |
| **Cloud** | Container platform for both deployables; managed PostgreSQL with `pgvector`, PITR and private networking; managed secret vault/KMS; object storage; Kubernetes with `agent-sandbox` **only** when sandbox volume or isolation needs exceed single-host containers | Multi-tenant or team deployments |
| **Hybrid** | Control plane + database in cloud; `worker`, `gateway` (and optionally `verifier`) processes on operator hardware as **separate containers with separate identities**, connecting **outbound only** (mTLS); the site gateway holds region-local provider credentials; tenants whose residency requires it are pinned to that site's workers + gateway + in-region models | Data-residency or cost-sensitive tenants |

```mermaid
flowchart LR
    subgraph Local["Local - Docker Compose"]
        lcp["control-plane"] --- lpg[("postgres + pgvector")]
        lrt["worker xN"] --- lpg
        lrt --> lgw["gateway"]
        lvr["verifier"] --- lpg
        lvr --> lgw
        lgw --- lsb["rootless sandbox"]
    end
    subgraph Cloud["Cloud"]
        ccp["control-plane (containers)"] --- cpg[("managed postgres\nPITR, private net")]
        crt["worker pool"] --- cpg
        crt --> cgw["gateway pool"]
        cvr["verifier pool"] --- cpg
        cvr --> cgw
        cgw --- k8s["agent-sandbox\n(gVisor/Kata)"]
    end
    subgraph Hybrid["Hybrid"]
        hcp["cloud control-plane + DB"]
        hrt["on-prem worker + gateway (+ verifier)\nseparate containers + identities"] -->|"outbound mTLS only"| hcp
    end
```

Environments (`dev`, `staging`, `prod`) are fully separated: different databases, vault paths, provider keys and IdP clients (`SSC-SEC-007` §1.1). Production deploys are `Tier 4`.

### 19.2 Reliability & Failure Handling

| Failure | Detection | Behaviour |
|---|---|---|
| Worker crash | Lease expiry | Another worker resumes from last checkpoint; side effects reconciled, not repeated (§12.3). |
| Model provider outage | Error class + circuit breaker | Fallback within the same privacy/residency set; if empty → task `WAITING_APPROVAL` / escalation, never policy relaxation. |
| Tool / MCP outage | Timeout / error | Step retry with backoff; then escalation; external effects reconciled. |
| Database unavailable | Connection errors | Workers stop claiming and pause at checkpoint boundary; control plane read-only error state; no local buffering of state changes. |
| Duplicate message/event | Idempotency key / `(stream, seq)` uniqueness | Second delivery returns stored result; no state change. |
| Corrupt checkpoint | SHA-256 mismatch or schema failure | Execution stops with `INTEGRITY_FAILURE`; fall back to previous valid checkpoint only if no side effect committed after it; else human reconciliation. Security alert raised. |
| Budget exhaustion | Reservation failure | Task `WAITING_APPROVAL` with budget request; nothing executes. |
| Runaway agent loop | Step count / token / wall-clock caps per task | Task stopped, `SEV-2` signal (`SSC-SEC-008` "AI runaway spend/loop"). |
| Network partition (hybrid) | Lease heartbeats fail | Worker abandons attempt after lease expiry; control plane reassigns — a task in `EXECUTING_EFFECTS` keeps that state and is claimed again only in `effects` mode; `RECONCILING` waits for a human (B5-03). |

Recovery objectives follow `SSC-SEC-009` §1.2: Command Center and checkpoint state are **Tier A** (RPO ≤ 5–15 min, RTO ≤ 1–2 h); vector indexes Tier B.

### 19.3 Scalability Path (measure first)

1. Vertical PostgreSQL scaling + connection pooling (transaction mode, with `SET LOCAL` context per transaction).
2. Horizontal agent-runtime workers (stateless; leases coordinate).
3. Read replicas for Command Center projections (never for `RLS`-sensitive writes).
4. Time-partitioned `exec.events`, `telemetry` and `tool_calls`.
5. Extract a module into a service only on a recorded trigger (`ADR-ARC-001`): independent scaling need, separate isolation requirement, or different release cadence — each via a new ADR.

---

## 20. Answers to Phase 2 Open Questions & New Open Items

| Ref | Question | Resolution in this spec |
|---|---|---|
| `SSC-KNW-001` §23.3 Q1 | Retrieval token budget & abstention thresholds | Deferred to Phase 8 measurement; stored as per-department policy rows so tuning needs no code change. |
| `SSC-KNW-001` §23.3 Q2 | In-region embeddings for `IN`/`EEA` tenants | Tenant `residency_policy` is a hard router constraint (§10.3). If no compliant embedding model exists, ingestion for that tenant **fails closed**. |
| `SSC-KNW-001` §23.3 Q3 | Private vault topology | Recommended: separate private Git repository for assurance records + encrypted object storage per tenant. **Human CEO decision required** (`OQ-ARC-03`). |

| ID | Open item | Owner | Needed by |
|---|---|---|---|
| `OQ-ARC-01` | Audit and select OIDC identity provider (self-hosted vs managed) | `CTO` + `CISO` + `CLO` | Phase 5 |
| `OQ-ARC-02` | Audit external policy engines (OPA / Cedar) vs native PDP | `CISO` + `CTO` | Phase 6 (native PDP suffices for MVP) |
| `OQ-ARC-03` | Create private assurance repository / vault | Human CEO | Before first live assessment |
| `OQ-ARC-04` | Select initial model providers that pass `CLO`/`CISO` data-handling profile | `CAIO` + `CLO` + `CISO` | Phase 6 |
| `OQ-ARC-05` | Choose secret vault for local and cloud | `CISO` + `CTO` | Phase 5 |
| `OQ-ARC-06` | `pgvector` index parameters under `RLS` at target scale | `CDO` | Phase 8 |

---

## 21. Traceability & Limitations

- **Decisions preserved:** Phase 1 (`SSC-RES-001`) and Phase 2 (`ADR-KNW-001`–`008`) selections are unchanged. New decisions are `ADR-ARC-001`–`014` in `SSC-ARC-002`.
- **Security mapping:** trust zones and controls map to `SSC-SEC-003`–`010`; system-specific runbooks are in [security/runbooks/](security/runbooks/README.md) (`SSC-SEC-RB-000`).
- **`CANNOT_VERIFY` in Phase 3:** all performance, scaling, latency, cost and recovery-time figures (no running system); suitability of specific providers, IdP, vault and policy engine (not yet audited); legal sufficiency of residency handling (needs counsel).
- **Not in scope:** application code, SQL DDL, CI configuration (Phase 5–6).
