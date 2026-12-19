# SSCorps — Architecture Decision Register

**Document ID:** SSC-ARC-002  
**Version:** 1.0  
**Status:** Accepted *(Human CEO `M3` approval 2026-12-18, decision D2 of `SSC-VAL-M3-001`; independent verification `SSC-VAL-P24-001`–`006`)*  
**Parent:** [TECHNICAL-ARCHITECTURE.md](../TECHNICAL-ARCHITECTURE.md) (`SSC-ARC-001`) · Template: [ARCHITECTURE-DECISION-RECORD.md](../knowledge/templates/ARCHITECTURE-DECISION-RECORD.md) (`SSC-KNW-TPL-004`)

---

## 1. Register

| ADR | Title | Status | Review Authority |
|---|---|---|---|
| `ADR-KNW-001`–`008` | Phase 2 knowledge decisions (see `SSC-KNW-001` §20) | Inherited, unchanged | As recorded there |
| `ADR-ARC-001` | Two modular monoliths, no microservices by default | Accepted (Human CEO M3, 2026-12-18) | `CTO` + `CISO` |
| `ADR-ARC-002` | TypeScript control plane, Python agent runtime | Accepted (Human CEO M3, 2026-12-18) | `CTO` + `CAIO` |
| `ADR-ARC-003` | Native durable execution engine on PostgreSQL | Accepted (Human CEO M3, 2026-12-18) | `CTO` + `CDO` + `CQO` |
| `ADR-ARC-004` | PostgreSQL as queue and event bus | Accepted (Human CEO M3, 2026-12-18) | `CTO` + `CDO` |
| `ADR-ARC-005` | Model Gateway with privacy-preserving fallback & budget reservation | Accepted (Human CEO M3, 2026-12-18) | `CAIO` + `CLO` + `CISO` + `CFO` |
| `ADR-ARC-006` | Layered authorization: PDP + `FORCE RLS` | Accepted (Human CEO M3, 2026-12-18) | `CISO` + `CDO` |
| `ADR-ARC-007` | Task-scoped capability tokens; agents hold no secrets | Accepted (Human CEO M3, 2026-12-18) | `CISO` |
| `ADR-ARC-008` | Tool Gateway with per-session MCP isolation and default-deny egress | Accepted (Human CEO M3, 2026-12-18) | `CISO` + `CTO` |
| `ADR-ARC-009` | Fail-closed sandbox, local containers + cloud `agent-sandbox` | Accepted (Human CEO M3, 2026-12-18) | `CISO` + `CTO` |
| `ADR-ARC-010` | Digest-bound approvals and isolated verifier pool | Accepted (Human CEO M3, 2026-12-18) | `CQO` + `CISO` + Human CEO |
| `ADR-ARC-011` | OpenTelemetry to PostgreSQL; ledger-based cost attribution | Accepted (Human CEO M3, 2026-12-18) | `CAIO` + `CFO` + `CQO` |
| `ADR-ARC-012` | Local-first Compose; cloud containers; Kubernetes only for sandbox scale | Accepted (Human CEO M3, 2026-12-18) | `CTO` + `COO` + `CISO` |
| `ADR-ARC-013` | Native policy decision point behind `PolicyAdapter` | Accepted (Human CEO M3, 2026-12-18) | `CISO` + `CTO` |
| `ADR-ARC-014` | JSON Schema as the single source of wire contracts | Accepted (Human CEO M3, 2026-12-18) | `CTO` + `CQO` |
| `ADR-ARC-015` | Human CEO may also clear or release an office gate (`VER-P6-011`) | Proposed: ratified by the Human CEO on 2026-12-19 (`SSC-VAL-P9-002` D4), awaiting `CISO` + `CLO` + `CQO` assurance; PDP unchanged | Human CEO + `CISO` + `CLO` + `CQO` |

Every ADR below records context, options, decision, rationale, trade-offs, and security and licensing implications. "Proposed" becomes "Accepted" only after the listed review authority and the Human CEO `M3` decision are recorded.

---

## 2. Decisions

### `ADR-ARC-001` — Two Modular Monoliths, No Microservices by Default
- **Context:** The system needs clear internal boundaries (18 departments, assurance offices, gateways) but is built by a small team, with one database as the source of truth.
- **Options:** (1) one service per department / capability; (2) single monolith in one language; (3) two modular monoliths split by language/runtime concern.
- **Decision:** Option 3 — `control-plane` (TS) and `agent-runtime` (Python), each with enforced module boundaries (no cross-module DB writes outside a module's schema; module APIs only). `agent-runtime` is one codebase deployed as **three separate process roles** — `worker`, `gateway`, `verifier` — each with its own workload identity, vault policy and network policy (`SSC-ARC-001` §4.2–4.3).
- **Rationale:** Avoids distributed transactions and network trust boundaries with no measured need; keeps a path to extraction.
- **Trade-offs:** A bad module can affect its whole deployable; mitigated by module-level tests, per-module DB grants and dependency rules (`madge`/import linting).
- **Extraction triggers:** a module needs independent scaling, a stronger isolation boundary, or a different release cadence — each needs a new ADR.
- **Security:** Fewer services and secrets. A modular monolith is a code-organization choice, not a trust boundary: LLM-directed `worker` processes never share a process, identity or vault policy with the `gateway` (secrets, egress) or the `verifier` pool; the sandbox is separate again.
- **Licensing:** None.

### `ADR-ARC-002` — TypeScript Control Plane, Python Agent Runtime
- **Context:** Phase 1/2 selected React 19 + `Astryx` for UI, and Python-first components (`Mem0`, MCP Python SDK, MAF/LangGraph patterns).
- **Options:** (1) TS only; (2) Python only; (3) TS control plane + Python runtime.
- **Decision:** Option 3 with generated shared contracts (`ADR-ARC-014`).
- **Rationale:** Each side uses its strongest ecosystem; the boundary (database + typed messages) already exists for security reasons.
- **Trade-offs:** Two toolchains and dependency trees; duplicated DB access layers. Mitigated by one schema, generated types, one OTel convention and parallel CI gates.
- **Security:** The UI stack never shares a process with LLM-directed code.
- **Licensing:** Each dependency tree passes the `CLO` gate separately (Phase 5).

### `ADR-ARC-003` — Native Durable Execution Engine on PostgreSQL (`BUILD`)
- **Context:** `SSC-RES-001` set checkpointing to `BUILD`; Phase 1 found deserialization and cross-boundary issues in framework checkpointers (`CVE-2025-68664`, `CVE-2026-71433`, `CVE-2025-67644`).
- **Options:** (1) LangGraph/MAF checkpointers; (2) external workflow engine; (3) native engine on PostgreSQL tables (executions, steps, JSON checkpoints, hash-chained events, idempotency keys, side-effect ledger, outbox).
- **Decision:** Option 3. Framework libraries may run *inside* a step but their state is never authoritative.
- **Rationale:** One transactional store with `RLS`; full control of serialization (JSON only), side-effect reconciliation and approval binding.
- **Trade-offs:** We own correctness of leases, replay and reconciliation; requires strong tests (Phase 8 crash/replay suites). An external workflow engine was not audited in Phase 1 and would add an unaudited dependency.
- **Security:** No `pickle`; tamper-evident event chain; tenant isolation by `RLS`.
- **Licensing:** None (native).

### `ADR-ARC-004` — PostgreSQL as Queue and Event Bus
- **Context:** Work distribution and live updates are needed; volume is moderate.
- **Options:** (1) Kafka/NATS/RabbitMQ; (2) Redis streams; (3) PostgreSQL `FOR UPDATE SKIP LOCKED` queue + transactional outbox + `LISTEN/NOTIFY` wake-ups.
- **Decision:** Option 3.
- **Rationale:** State change and message emission commit atomically (no dual write); one fewer system to secure, back up and isolate per tenant.
- **Trade-offs:** Throughput ceiling lower than dedicated brokers; `NOTIFY` is a hint only (consumers always read by sequence). Revisit on measured queue latency or volume.
- **Security:** Messages inherit `RLS` and backup/PITR coverage.
- **Licensing:** PostgreSQL License.

### `ADR-ARC-005` — Model Gateway with Privacy-Preserving Fallback and Budget Reservation
- **Context:** Provider independence (`CONSTITUTION.md` §18), `SEC-AI-12` (ZDR, no training, residency), and budget control (`SSC-GOV-002` spend rows).
- **Options:** (1) agents call provider SDKs directly; (2) third-party LLM proxy; (3) native gateway module with capability registry, router, adapters, budget guard.
- **Decision:** Option 3. Fallback candidates are computed once from the request's privacy/residency/classification constraints and never widened.
- **Rationale:** Single egress point for policy, redaction, cost and audit; registry makes provider choice data.
- **Trade-offs:** We maintain adapters per provider family. A third-party proxy was not audited in Phase 1 and would see all prompts.
- **Security:** Provider keys stay in the gateway's vault access; prompts with `RESTRICTED_PII` only go to models whose profile allows it.
- **Licensing / Legal:** Provider terms (retention, training, region) recorded per registry row and gated by `CLO`.

### `ADR-ARC-006` — Layered Authorization: PDP + `FORCE RLS`
- **Context:** `SSC-SEC-004` requires DB-level isolation; `ADR-KNW-004` requires pre-retrieval enforcement.
- **Options:** (1) application checks only; (2) `RLS` only; (3) PDP in services + `ENABLE`/`FORCE RLS` with transaction-local context and no `BYPASSRLS` app roles.
- **Decision:** Option 3.
- **Rationale:** PDP expresses rich ABAC/approval logic; `RLS` keeps tenant isolation enforced in the database even if a service-layer bug occurs (defence in depth; still to be proven by `RB-04` tests).
- **Trade-offs:** Policies exist in two places; mitigated by generated `RLS` policy definitions from the same tenancy model and two-account negative tests in CI.
- **Security:** Greatly reduces the cross-tenant IDOR/BOLA class at the data layer; same-tenant object authorization still depends on the PDP.
- **Licensing:** None.

### `ADR-ARC-007` — Task-Scoped Capability Tokens; Agents Hold No Secrets
- **Context:** Agents run LLM-directed logic and are exposed to prompt injection (`SSC-SEC-005`).
- **Options:** (1) shared service credentials in workers; (2) per-employee long-lived keys; (3) short-lived (≤ 15 min), attempt-bound, audience-restricted capability tokens minted by the control plane, with secrets resolved inside gateways.
- **Decision:** Option 3, with central revocation checked on every gateway call. Secrets are resolved only inside the separately deployed `gateway` process role, whose workload identity is the only one granted vault read; the `worker` identity has no vault access and no direct egress.
- **Rationale:** Limits blast radius of a hijacked agent to one task attempt's declared tools, data scope and budget.
- **Trade-offs:** Token minting/renewal adds latency and a control-plane dependency; workers pause if the control plane is unreachable.
- **Security:** Kill switch and suspension become immediate through revocation.
- **Licensing:** None.

### `ADR-ARC-008` — Tool Gateway with Per-Session MCP Isolation and Default-Deny Egress
- **Context:** MCP is `REUSE`; Phase 1 found shared-transport leaks, OAuth server-choice hijack and `$ref` SSRF (`CVE-2026-111770`, `CVE-2026-104850`, `CVE-2026-116686`).
- **Options:** (1) agents connect to MCP servers directly; (2) shared long-running MCP servers; (3) gateway-mediated calls, per-session server processes, loopback/stdio only, schema validation both ways, default-deny egress.
- **Decision:** Option 3.
- **Rationale:** Every tool call becomes a policy decision with audit, budget and side-effect handling.
- **Trade-offs:** Process start-up cost per session; mitigated by pre-started warm processes that are **single-use**: each is bound to exactly one session on first use and destroyed when it ends (never reused across sessions or tenants).
- **Security:** Prevents cross-session leakage and uncontrolled network reach.
- **Licensing:** MCP SDKs under their recorded licenses (`SSC-RES-002`).

### `ADR-ARC-009` — Fail-Closed Sandbox
- **Context:** `CVE-2026-2275` showed unsafe host fallback; `kubernetes-sigs/agent-sandbox` is `REUSE`.
- **Options:** (1) run code on worker host; (2) container sandbox with host fallback; (3) rootless containers locally / gVisor-Kata pods in cloud, no fallback.
- **Decision:** Option 3.
- **Rationale:** Untrusted code never shares a kernel namespace with workers holding tokens.
- **Trade-offs:** Local users need a container runtime; execution is unavailable when no sandbox is healthy.
- **Security:** No network by default, digest-pinned images, resource caps.
- **Licensing:** `agent-sandbox` Apache-2.0.

### `ADR-ARC-010` — Digest-Bound Approvals and Isolated Verifier Pool
- **Context:** `ADR-KNW-006` requires independent verification in a clean context; `SSC-SEC-001` forbids approval by silence.
- **Options:** (1) approvals on task IDs; (2) approvals on artifact versions without digest; (3) approvals and verdicts bound to the SHA-256 digest of the exact artifact/plan, verifier in separate pool, queue and DB role.
- **Decision:** Option 3.
- **Rationale:** Any post-approval change automatically invalidates the approval; verifiers cannot see maker context.
- **Trade-offs:** Small edits require re-approval; mitigated by showing diffs in the Approval Center.
- **Security:** Prevents bait-and-switch after approval.
- **Licensing:** None.

### `ADR-ARC-011` — OpenTelemetry to PostgreSQL; Ledger-Based Cost Attribution
- **Context:** OTel is `REUSE`; Langfuse MIT core `ADAPT` as optional sink; Command Center must separate observed from estimated values.
- **Options:** (1) external observability SaaS as truth; (2) Langfuse as truth; (3) PostgreSQL telemetry tables + `finops.usage_records` ledger as truth, optional OTLP export.
- **Decision:** Option 3.
- **Rationale:** Cost and activity reports join cleanly with tasks under `RLS`; no third party holds authoritative records.
- **Trade-offs:** Telemetry volume in PostgreSQL needs partitioning and retention; external tools remain optional.
- **Security:** Redaction before export; tenant isolation preserved.
- **Licensing:** OTel Apache-2.0; Langfuse MIT core only (no `ee/`).

### `ADR-ARC-012` — Deployment Topology
- **Context:** Local-first + cloud-portable hybrid required (`SSC-KNW-001` §22).
- **Options:** (1) Kubernetes everywhere; (2) serverless functions; (3) Docker Compose locally, containers + managed PostgreSQL in cloud, Kubernetes only for sandbox scale; hybrid outbound-only workers.
- **Decision:** Option 3.
- **Rationale:** Lowest operational burden that still supports isolation and residency.
- **Trade-offs:** Two deployment descriptors to maintain; cloud provider selection remains a Human CEO spend decision.
- **Security:** Private DB networking, environment separation, outbound-only hybrid workers.
- **Licensing:** None (provider contracts are `Tier 4`).

### `ADR-ARC-013` — Native Policy Decision Point Behind `PolicyAdapter`
- **Context:** Policy engines (OPA, Cedar) were not audited in Phase 1.
- **Options:** (1) adopt an external engine now; (2) native PDP over versioned policy tables behind an adapter.
- **Decision:** Option 2 for MVP; re-evaluate after a Phase 1-style audit (`OQ-ARC-02`).
- **Rationale:** Avoids adopting unaudited dependencies; policies stay data with version history.
- **Trade-offs:** Less expressive than a dedicated policy language; must be covered by decision-table tests.
- **Security:** Every decision logs `policy_version`; deny by default.
- **Licensing:** None.

### `ADR-ARC-014` — JSON Schema as Single Source of Wire Contracts
- **Context:** Two languages share messages, artifacts and checkpoints; checkpoints must not use language-native serialization.
- **Options:** (1) hand-written types per language; (2) Protobuf; (3) JSON Schema (draft 2020-12) → generated Zod + Pydantic.
- **Decision:** Option 3, with `schema_version` on every message and checkpoint.
- **Rationale:** Human-readable, matches JSON storage in PostgreSQL, works for LLM structured output.
- **Trade-offs:** Less compact than Protobuf; generator tooling choice deferred to Phase 5 dependency review.
- **Security:** Strict validation on every boundary; unknown fields rejected for commands.
- **Licensing:** Generator tools pass the `CLO` gate in Phase 5.
