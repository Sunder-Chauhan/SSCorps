# SSCorps — Model Provider, Tool/MCP & Prompt-Injection Runbooks

**Document ID:** SSC-SEC-RB-003  
**Version:** 1.0  
**Status:** Draft *(Phase 4; pending independent verification)*  
**Extends:** [AI-AGENT-SECURITY-STANDARD.md](../AI-AGENT-SECURITY-STANDARD.md) (`SSC-SEC-005`), [DATA-PRIVACY-AND-PROTECTION.md](../DATA-PRIVACY-AND-PROTECTION.md) (`SSC-SEC-006`), [AI-AGENT-SECURITY-CHECKLIST.md](../checklists/AI-AGENT-SECURITY-CHECKLIST.md) (`SSC-SEC-CHK-002`, `SEC-AI-01`–`12`) · Architecture: `SSC-ARC-001` §10, §15; `ADR-ARC-005`, `ADR-ARC-008`

---

## RB-06 — Model-Provider Privacy & Data Residency

### Trigger
Request to add a model/provider; provider terms, region or retention change; tenant created or residency policy changed; `NO_COMPLIANT_MODEL` alert; annual review of every active registry row.

### Owner
`A`: `CAIO` · `V`: `CLO` (terms, transfers) + `CISO` (security) · Spend: `CFO` + Human CEO.

### Procedure
**Adding or re-reviewing a model**
1. Collect primary evidence from the provider's official documentation and contract: retention period, training use, zero-data-retention availability, processing/storage regions, sub-processors, security attestations, breach notice terms. Record URLs and retrieval dates.
2. `CLO` classifies: maximum data classification allowed (`PUBLIC` … `RESTRICTED_PII`), allowed residency classes, cross-border transfer basis needed (`SSC-SEC-006` §1.4).
3. `CISO` reviews authentication method, key scoping, logging of prompts by provider, incident history.
4. Create the registry row with status `blocked`; set `active` only after both sign-offs and, if paid, Human CEO spend approval.
5. Run gateway conformance tests (structured output, tool calls, error normalization, usage reporting) in staging with synthetic data.

**Tenant residency setup**
1. Record tenant `residency_policy` (e.g. `IN-only`, `EEA-only`, `any-with-ZDR`) and classification ceiling at project creation.
2. Confirm at least one active model per required capability satisfies it; otherwise tasks needing that capability are blocked (fail closed) and `CAIO` is alerted.

**`NO_COMPLIANT_MODEL` alert**
1. Never relax policy to unblock work.
2. Options: wait for provider recovery; onboard a compliant provider (this runbook); or Human CEO + `CLO` approve a documented policy change for that tenant (contract permitting).

### Evidence
Provider evidence pack with source URLs and dates (`CONFIRMED` only for what documents state; contractual guarantees not yet signed are `CANNOT_VERIFY`), sign-off records, conformance results.

### Escalation
Provider terms change reducing protection → `CLO` sets row `blocked` immediately, notifies affected tenants' owners.

### Approval
Activation: `CAIO` + `CLO` + `CISO` (Tier 3); paid commitments Human CEO (Tier 4); tenant residency relaxation Human CEO + `CLO` (Tier 4).

### Recovery
Unblocked tasks resume via scheduler; confirm in usage records that calls went only to compliant models for the period.

---

## RB-07 — Tool / MCP Onboarding & Security

### Trigger
Request to register a tool or MCP server; new version of a registered tool; tool security advisory; anomalous tool-call pattern.

### Owner
`A`: `CISO` · `R`: AppSec + requesting department · `V`: `CLO` (license), `CQO` (behaviour tests).

### Procedure
**Onboarding**
1. Research card per `SSC-GOV-003` Policy 4.1 (`REUSE/ADAPT/BUILD/REJECT`), including license and advisories.
2. Define the tool record: input/output JSON Schemas, side-effect class, required AI tier, egress destinations, data classification ceiling.
3. Pin the version/digest; build or fetch inside CI; scan (`trivy`, `semgrep`, `gitleaks`).
4. Run in staging sandbox with: schema fuzzing, oversized output, redirect/SSRF probes, cross-session isolation test (two sessions), timeout test.
5. Approve and assign only to employees whose responsibilities require it.

**Version update** — repeat steps 3–4 for the diff; tool stays on the old version until approved.

**Advisory / anomaly**
1. `DisableIntegration` for affected tool (or narrow egress) immediately if exploitable.
2. Review `tool_calls` for the exposure window; open `RB-12` if misuse is found.

### Evidence
Research card, test results, approval record, pinned digest. Anomaly investigations go to the private store.

### Escalation
Exploitable advisory in an active tool → `CISO` within 1 hour; external-effect tool misuse → `SEV-2` minimum.

### Approval
`CISO` + `CLO` (Tier 3); tools with external side effects also require Human CEO approval of the tool class (Tier 4).

### Recovery
Re-enable only after patched version passes step 4; confirm egress allowlist matches the record.

---

## RB-08 — Prompt Injection & Data Exfiltration Response

### Trigger
Ingestion quarantine flag `contains_instruction_like_text`; gateway `DENIED` spikes for one task; tool call to unexpected destination blocked by egress; secret/PII scanner hit in model output or tool output; user report.

### Owner
`A`: `CISO` · `R`: SecOps + `CAIO` · `V`: `CQO`.

### Procedure
1. **Contain:** `PauseTask` (or `SuspendEmployee` if multiple tasks affected); revoke the attempt's capability token.
2. **Scope:** identify the injected source (knowledge chunk, uploaded file, web page, tool output, peer message) via the step's pinned inputs and `tool_calls`.
3. **Check for effect:** query side-effect ledger, tool calls and model calls of the attempt for any action outside the task contract; check egress logs for blocked and allowed destinations.
4. **Quarantine the source:** mark the knowledge version `WITHDRAWN` or quarantine the upload; purge related embeddings and `Mem0` entries for that scope.
5. **Classify:** no effect beyond `DENIED` attempts → `SEV-3`; data left the boundary or an unauthorized side effect committed → `SEV-1`/`SEV-2` and continue in `RB-12`.
6. **Regression:** add the payload (sanitised) to the Phase 8 injection evaluation dataset.

### Evidence
Attempt ID, source reference, denied/allowed call list, classification rationale — private store.

### Escalation
Any confirmed exfiltration → `RB-12` with `CLO` for notification assessment.

### Approval
Closing a `SEV-3` case: `CISO` (Tier 3). Resuming a paused employee: `human_admin`.

### Recovery
1. Before resuming, list every side effect in `exec.side_effect` recorded after the chosen checkpoint. Any `DISPATCHED`, `COMMITTED` or `UNKNOWN` effect is reconciled with the destination first (`SSC-ARC-001` §12.3) and, if harmful, handled as an incident (`RB-12`); it is never re-sent.
2. Resume from the last checkpoint taken **before** the injected input was loaded, with the source removed. If effects were committed after that checkpoint, resumption needs a **human** decision recorded by the accountable human of the owning department or the Human CEO (plus `CISO` office review if any effect left the tenant), consistent with human-only reconciliation in `SSC-ARC-001` §12.3.
3. Verify the regression test now passes.
