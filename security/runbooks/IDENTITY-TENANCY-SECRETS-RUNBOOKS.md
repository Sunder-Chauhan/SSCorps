# SSCorps — Identity, Tenant Isolation & Secrets Runbooks

**Document ID:** SSC-SEC-RB-002  
**Version:** 1.0  
**Status:** Draft *(Phase 4; pending independent verification)*  
**Extends:** [IDENTITY-ACCESS-AND-TENANT-ISOLATION.md](../IDENTITY-ACCESS-AND-TENANT-ISOLATION.md) (`SSC-SEC-004`), [INFRASTRUCTURE-AND-DEPLOYMENT-SECURITY.md](../INFRASTRUCTURE-AND-DEPLOYMENT-SECURITY.md) (`SSC-SEC-007`), [AI-EMPLOYEE-STANDARD.md](../../company/AI-EMPLOYEE-STANDARD.md) (`SSC-HR-001`) · Architecture: `SSC-ARC-001` §9, §13; `SSC-ARC-004` §3

---

## RB-03 — Human and Agent Identity Lifecycle

### Trigger
Human joiner, role change or leaver; project membership grant/revoke; AI employee registration, spec change, suspension or retirement; suspected account compromise.

### Owner
Humans — `A`: `CISO`, `R`: `human_admin`. AI employees — `A`: `CHRO` + `AI CEO`, `R`: HR (AI Talent), `V`: `CISO` (least privilege).

### Procedure
**Human joiner / change**
1. Create or update the identity in the OIDC IdP; enforce phishing-resistant MFA for `human_ceo`/`human_admin`.
2. Grant project membership with role and optional expiry via Command Center (`iam.project_memberships`); never by direct DB edit.
3. Verify by logging in as the user and confirming only granted projects are visible (two-account check).

**Human leaver / revocation**
1. Disable in IdP; revoke memberships (`revoked_at`); terminate sessions; revoke any personal API credentials.
2. Confirm the live revocation check rejects an existing session on next request (`SSC-SEC-004` §1.4).
3. Invalidate retrieval caches for that actor (`SSC-KNW-001` §10.3).

**AI employee registration / change**
1. Submit spec (`SSC-HR-001` §2) with `allowed_tools`, `allowed_model_classes`, `ai_tier`, `memory_scope`, `reporting_manager`.
2. `CISO` reviews least privilege: every tool justified by responsibilities; no wildcard roles; tier ≤ need.
3. Approval per `SSC-GOV-002` (Tier 3; Human CEO for Tier 3–4 or privileged roles). Spec version becomes immutable once approved.
4. Run a smoke task in a sandbox project and confirm the capability token lists exactly the approved tools/models.

**Workload identity (process roles `worker` / `gateway` / `verifier`, incl. hybrid sites — `TM-16`)**
1. Each process role at each site gets its own mTLS client certificate or cloud workload identity, issued by the `DevOps` office with `CISO` approval; never shared between roles or sites. Hybrid-site enrolment is a Tier 4 action (new trust boundary).
2. Certificates are short-lived (target ≤ 30 days) and rotated automatically; vault policy grants secrets to `gateway` identities only.
3. On compromise or site decommission: revoke the certificate at the control plane, revoke all capability tokens minted to that identity, expire its leases (tasks return to `READY`, except tasks in `EXECUTING_EFFECTS` or `RECONCILING`, which keep their state) and verify the next claim from it is rejected.
4. Evidence: issuance/revocation records, a failed-claim test after revocation, and the vault policy diff.

**AI employee suspension**
1. `SuspendEmployee` in Command Center → tokens revoked, leases stop at next boundary (≤ 30 s), queued tasks returned.
2. Confirm no new `model_calls`/`tool_calls` for the employee after suspension timestamp.

### Evidence
IdP change log reference, membership events, approval records, smoke-task token claims, post-suspension activity query — all `CONFIRMED` only when observed.

### Escalation
Suspected compromise → `RB-12` (`SEV-2` minimum). Request for permission expansion beyond spec → `CISO` + Human CEO.

### Approval
Human privileged roles and AI Tier 3–4 roles: Human CEO (Tier 4). Others: `CISO` + `CHRO` (Tier 3).

### Recovery
Reactivation requires a new approval record; compromised humans re-enrol MFA; compromised AI employees get a new spec version after root-cause review.

---

## RB-04 — Tenant Isolation & `RLS` Verification

### Trigger
Every migration PR; every release candidate; new tenant-scoped table; new retrieval/query path; any cross-tenant alert; monthly scheduled run in staging.

### Owner
`A`: `CISO` · `R`: DBSec + `CDO` data engineering · `V`: `CQO`.

### Procedure
1. **Static check:** list all tables in tenant-scoped schemas; each must have `ENABLE` + `FORCE ROW LEVEL SECURITY` and at least one policy referencing `app.tenant_id` (or layer rules for `knowledge`). Any missing → fail.
2. **Role check:** confirm app roles lack `BYPASSRLS`, superuser and table ownership.
3. **Context check:** run representative queries as `sscorps_runtime` and `sscorps_control` without `SET LOCAL` context → expect zero rows.
4. **Two-tenant negative suite** with synthetic tenants A and B:
   - A cannot `SELECT`, `COUNT`, `UPDATE`, `DELETE` B rows in every tenant-scoped table.
   - A's vector search with B's exact text returns no B chunks, distances or titles.
   - A's lexical search on B identifiers returns nothing.
   - A cannot reference B UUIDs in foreign keys or approvals.
5. **Pool check:** after a transaction for tenant A, the next pooled transaction for tenant B sees only B (no context bleed).
6. **Layer checks:** `L2` confidential department rows hidden from other departments; `private_provenance` unreadable by runtime role.
7. Record pass/fail per assertion.

### Evidence
Test run ID, migration version, per-assertion results; CI artifact retained for the release.

### Escalation
Any cross-tenant read = `High` minimum; confirmed exposure of real data = `SEV-1` → `RB-12`. Disabled `RLS` on a table with PII is a **prohibited exception** (`SSC-SEC-001` §1.4) — cannot be waived.

### Approval
`CISO` clearance (Tier 3) per release; merge of a migration requires passing suite.

### Recovery
Fix policy, re-run the **entire** suite, and (if real data was exposed) complete `RB-12` notification assessment before release.

---

## RB-05 — Secrets Management

### Trigger
New secret needed; scheduled rotation; personnel/role change; secret detected by `gitleaks` or runtime scanner; provider key exposure report; vault access anomaly.

### Owner
`A`: `CISO` + `CTO` · `R`: DevOps (scoped) · Production secret changes: Tier 4 (`SSC-GOV-002`).

### Procedure
**Provisioning**
1. Secret stored only in the vault (choice `OQ-ARC-05`), path per environment (`dev`/`staging`/`prod`) and per tenant where tenant-specific.
2. Grant read to the **gateway or service identity** that needs it — never to agent workers (`ADR-ARC-007`), never to the frontend.
3. Record owner, purpose, scope, rotation period in the secret inventory (private).

**Rotation (scheduled or forced)**
1. Create the new version; deploy consumers to read it; verify health.
2. Revoke the old version at the provider; confirm old credential is rejected.
3. Record rotation event.

**Leak response (any secret seen outside the vault)**
1. Treat as compromised regardless of exposure time; open `RB-12` (`SEV-1` if production).
2. Revoke/regenerate at the source first, then update vault and redeploy (key-leak protocol, `SSC-SEC-008` §2.3).
3. Purge from Git history only after revocation; history rewriting does not replace revocation.
4. Audit provider usage/billing and access logs for the exposure window.

### Evidence
Inventory entry, rotation events, revocation confirmation (old key rejected), scanner output — stored privately; no secret values in any record.

### Escalation
Production secret leak → Human CEO + `CISO` immediately. Committed secret in public repo → `SEV-1`.

### Approval
Production secret creation/rotation/revocation: Human Admin/CEO (Tier 4). Non-production: `CISO` (Tier 3).

### Recovery
Service health checks green with the new secret; scanner clean; incident closed per `RB-12`.
