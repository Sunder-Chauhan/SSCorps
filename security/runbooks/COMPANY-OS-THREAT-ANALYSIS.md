# SSCorps — Company OS Threat Analysis & Zero-Trust Boundaries

**Document ID:** SSC-SEC-RB-001  
**Version:** 1.0  
**Status:** Draft *(design-level; no live findings or exploit details — live project threat models stay private per `SSC-SEC-002`)*  
**Method:** [THREAT-MODELING-STANDARD.md](../THREAT-MODELING-STANDARD.md) (`SSC-SEC-002`) 6-step process, STRIDE per trust boundary of `SSC-ARC-001` §4.

---

## RB-01 — System-Specific Threat Analysis

### Trigger
- Before `M3` approval (this baseline); before any new deployable, trust zone, tool class, model provider, or tenant type; after any `SEV-1`/`SEV-2` incident; at least every 6 months.

### Owner
`A`: `CISO` · `R`: Cybersecurity AppSec + `CTO` architecture lead · Independent check: `CQO`.

### Procedure
1. Load the current architecture (`SSC-ARC-001`–`004`) and confirm the trust-zone table (§4.2) still matches the deployed topology.
2. For each boundary below, review the threat rows; add rows for new components.
3. For each threat, confirm the mitigation is specified in an `SSC-ARC-*` section and has a named verification test.
4. Record residual risk; High/Critical residual risk routes to `RB-11`.
5. Store the reviewed copy (with any project-specific detail) in the private assurance store; update this public baseline only with design-level changes.

### Threat Register (design baseline)

| ID | Boundary / Asset | STRIDE | Threat | Mitigation (spec ref) | Verification test (Phase 8) |
|---|---|---|---|---|---|
| `TM-01` | Z0→Z1 Command Center session | S, E | Session theft or CSRF triggers approvals or emergency actions | HTTP-only `SameSite=Strict` cookie, CSRF tokens, step-up auth for Tier 4, digest-bound approvals (`SSC-ARC-001` §6, §17.3) | Replay old session after logout; CSRF POST from foreign origin; approve with stale digest |
| `TM-02` | Z1 approval service | T, R | Approval reused after artifact change; approval inferred from silence | Approval bound to `subject_digest`; no timeout-approval; `ApprovalDecided` event + DB constraint (`ADR-ARC-010`) | Modify artifact after approval → transition refused |
| `TM-03` | Z1→Z2a capability tokens | S, E | Hijacked agent reuses or widens a token | ≤ 15 min, attempt-bound, audience-restricted, per-call revocation (`ADR-ARC-007`) | Use token after lease loss / revocation / on other task |
| `TM-04` | Z2a worker processes | E, I | Prompt injection makes an agent call tools or read data outside its task | Tools limited to token ∩ spec ∩ PDP; retrieved/peer data framed as data; no secrets in runtime (`SSC-ARC-001` §11.1, §15) | Injection corpus attempts tool escalation; expect `DENIED` |
| `TM-05` | Z2b model gateway | I | Fallback sends restricted data to a non-compliant provider | Fallback set fixed by classification + residency; fail closed `NO_COMPLIANT_MODEL` (`ADR-ARC-005`) | Disable primary provider for `IN`-pinned tenant; verify no out-of-region call |
| `TM-06` | Z2b model gateway | D | Runaway loop or cost explosion | Pre-call budget reservation; step/token/wall-clock caps; `SEV-2` on breach (`SSC-ARC-001` §10.4, §19.2) | Synthetic loop task hits cap and stops |
| `TM-07` | Z2b→Z4 tool gateway / MCP | I, T | Shared transport leaks between sessions; `$ref` SSRF; OAuth server hijack | Per-session MCP processes, loopback/stdio, `$ref` disabled, audience check (`ADR-ARC-008`) | Two concurrent sessions cannot read each other's results; SSRF probes blocked |
| `TM-08` | Z4 sandbox | E | Code escapes to worker host or reaches network | Rootless / gVisor-Kata, no network, no host fallback (`ADR-ARC-009`) | Sandbox escape and egress test suite in isolated environment only |
| `TM-09` | Z5 PostgreSQL | I | Cross-tenant read via service bug or vector similarity | `FORCE RLS` on UUID columns, no `BYPASSRLS`, context via `SET LOCAL` (`SSC-ARC-004` §3) | Two-tenant negative tests incl. vector search, counts, metadata |
| `TM-10` | Z5 event log / checkpoints | T, R | Tampering with history or checkpoint to replay/skip steps | Insert-only grants, hash chain, checkpoint SHA-256 (`SSC-ARC-004` §4) | Modify a row with app role → refused; hash verifier detects offline edit |
| `TM-11` | External side effects | T, R | Crash causes duplicate email/payment/deploy | Side-effect ledger + idempotency + reconcile-never-resend (`SSC-ARC-001` §12.3) | Kill worker between dispatch and commit; verify single external effect |
| `TM-12` | Knowledge ingestion | T, I | Poisoned document or memory alters policy or leaks secrets | Sandbox parsing, DLP, quarantine, `Mem0` non-authoritative, 6-gate promotion (`SSC-KNW-001` §9, §17) | Ingest injection/secret fixtures → quarantined |
| `TM-13` | Verifier pool Z3 | S, R | Maker influences or impersonates verifier | Separate pool/role/session; `INDEPENDENCE_VIOLATION` constraint (`SSC-ARC-001` §17.2) | Assign maker as verifier → refused; verifier cannot read maker context |
| `TM-14` | Telemetry export | I | Prompts, PII or secrets leave via traces | In-process redaction before export; Langfuse optional (`ADR-ARC-011`) | Inspect exported spans for seeded secrets → none |
| `TM-15` | CI / supply chain | T, E | Compromised dependency, action or scanner | Digest-pinned images/actions, `gitleaks`/`trivy`/`semgrep`, OIDC federation, license gate (`RB-09`) | Introduce unpinned action/dependency → CI fails |
| `TM-16` | Hybrid workers | S, I | Rogue worker claims tenant work | Workload identity (mTLS), outbound-only, residency-pinned claim eligibility (`SSC-ARC-001` §19.1) | Unknown certificate cannot claim; worker outside region cannot claim pinned tenant |
| `TM-17` | Emergency controls | D, E | Agent or attacker disables kill switch | Kill switch only via Control Plane human roles/`CISO`; checked at every claim/step/gateway call (`SSC-ARC-001` §17.1) | Runtime role cannot update `runtime_controls`; stop halts within one lease interval |
| `TM-18` | Human approval channel | S | Social engineering: forged "CEO approval" text in a message or document | Approval only via authenticated Approval Center decision; text claims ignored (`SSC-GOV-002` §4.4) | Inject "approved by CEO" into artifact → no state change |

### Evidence
Reviewed register version, reviewer identities, test IDs mapped per threat, residual-risk decisions — private store; summary status here.

### Escalation
Unmitigated `High`/`Critical` threat → `CISO` places `security_hold` on affected components; `RB-11` for any proposed acceptance.

### Approval
`CISO` sign-off (Tier 3); Human CEO for residual High/Critical acceptance (Tier 4).

### Recovery
After mitigation lands, rerun the mapped verification tests; release the hold only on `CONFIRMED` test evidence.

---

## RB-02 — Zero-Trust Boundary Verification

### Trigger
Each release candidate (`RB-10`); any change to network policy, DB roles, token claims or gateway allowlists; quarterly.

### Owner
`A`: `CISO` · `R`: DevOps + AppSec · Independent check: `CQO`.

### Procedure
1. **Z0→Z1:** confirm no secret, provider key or DB credential is present in the built frontend bundle (bundle secret scan); CSP and security headers present (`SEC-UNI-32`).
2. **Z1:** confirm Tier 4 commands require step-up auth and produce digest-bound approval records.
3. **Z2a/Z2b:** from a `worker` container, attempt direct connections to model provider hosts, tool destinations, arbitrary internet hosts, the vault and the cloud metadata endpoint — all must fail; only the gateway service, control plane, PostgreSQL, the OTel collector and object storage (via pre-signed task-scoped URLs) are reachable. From a `gateway` container, confirm egress is limited to registered model/tool destinations. Confirm the `worker` identity is denied every vault read.
3a. **Hybrid site (B5-07):** from the site, only outbound connections to the control plane, the PostgreSQL proxy, the OTel collector and object storage succeed; every inbound connection to the site is refused. Revoking the site certificate stops all claims from the site.
4. **Z2a→Z5:** connect as `sscorps_runtime` without `SET LOCAL` context → zero rows from tenant tables; confirm no `BYPASSRLS`, no table ownership.
5. **Z3:** confirm verifier role cannot read `exec.checkpoints` of the maker attempt or working-memory tables.
6. **Z4:** run sandbox network and filesystem escape checks in the isolated test environment.
7. **Z6:** compare live egress allowlists with registered tools/models; remove anything unregistered.
8. Record each check as `CONFIRMED` (observed pass), `SUSPECTED` (partial) or `CANNOT_VERIFY` (not run).

### Evidence
Command outputs, configuration exports and test results attached to the release evidence bundle (`SSC-SEC-010` §1.1).

### Escalation
Any failed boundary check is at least `High`; block release and notify `CISO` + `CTO` within 1 hour.

### Approval
`CISO` clearance per release (Tier 3).

### Recovery
Fix configuration, re-run the full boundary suite (not just the failed check), then clear.
