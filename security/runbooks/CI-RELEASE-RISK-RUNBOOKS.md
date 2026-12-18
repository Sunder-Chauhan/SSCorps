# SSCorps — CI Security Gates, Release & Rollback, Exceptions & Risk Acceptance

**Document ID:** SSC-SEC-RB-004  
**Version:** 1.0  
**Status:** Draft *(Phase 4; pending independent verification)*  
**Extends:** [INFRASTRUCTURE-AND-DEPLOYMENT-SECURITY.md](../INFRASTRUCTURE-AND-DEPLOYMENT-SECURITY.md) (`SSC-SEC-007` §1.2), [RELEASE-ASSURANCE-STANDARD.md](../RELEASE-ASSURANCE-STANDARD.md) (`SSC-SEC-010`), [SECURITY-GOVERNANCE-STANDARD.md](../SECURITY-GOVERNANCE-STANDARD.md) (`SSC-SEC-001` §1.4), [GOVERNANCE-POLICIES.md](../../company/GOVERNANCE-POLICIES.md) (`SSC-GOV-003` Policy 6) · Templates: `SSC-SEC-TPL-004`, `005`, `007`

---

## RB-09 — CI Security Gates

### Trigger
Every pull request and every push to `main`; nightly scheduled run; any change to CI configuration.

### Owner
`A`: `CTO` (pipeline) + `CISO` (gate policy) · `R`: DevOps · `V`: `CQO` (gate telemetry).

### Procedure — Required Gates (Phase 5 implements; all must pass to merge)

| Gate | Tool / method (per `SSC-RES-001`) | Blocks on |
|---|---|---|
| Secret scan | `gitleaks` (full diff + history on `main`) | Any finding not proven false-positive |
| Dependency & image vulnerabilities | `trivy` (itself digest-pinned, `CVE-2026-33634`) | Critical/High without `RA-*` |
| Static analysis | `semgrep` CLI (external invocation), ESLint, TypeScript `tsc --noEmit`; Python linters/type checker chosen in Phase 5 dependency review | Error-level findings |
| License policy | Dependency license inventory vs `SSC-GOV-003` Policy 4.2 | `GPL`/`AGPL`/unknown license without `CLO` + Human CEO approval |
| Code quality | `knip`, `jscpd`, `madge` (interim), bundle visualizer report | Thresholds set by `CTO` in Phase 5 |
| Tests | Vitest (TS), Python unit/integration suite | Any failure; coverage floor per module |
| Migration safety | Apply migrations to empty + previous-version DB; run `RB-04` two-tenant suite | Any `RLS` assertion failure |
| Frontend secret boundary | Scan built bundles for keys/URLs of internal services | Any hit |
| Supply chain pinning | Actions and images referenced by digest/SHA; lockfiles committed | Unpinned reference |
| Docs integrity | Link, Document ID uniqueness and `SSC-*` reference check | Broken link / duplicate ID |

Additional rules:
1. CI uses short-lived **OIDC federation** to clouds; no long-lived cloud keys in CI secrets.
2. Forked-PR workflows receive no secrets.
3. `main` is protected: required reviews (non-author), required gates, no force-push; administrators are not exempt.
4. Gate configuration changes require `CISO` review (they are security controls).

### Evidence
CI run ID, per-gate result, scanner versions/digests; retained with the release evidence bundle.

### Escalation
Gate disabled or bypassed → `SEV-3` minimum, `CISO` notified; secret found on `main` → `RB-05` + `RB-12`.

### Approval
Merging: non-author reviewer (Tier 1) + all gates passing. Gate policy changes: `CISO` (Tier 3).

### Recovery
Fix the cause and rerun the full pipeline; never mark a gate "allowed to fail" without an `EXC-*` (`RB-11`), which is impossible for prohibited controls.

---

## RB-10 — Release and Rollback

### Trigger
Release candidate to staging or production; emergency patch; failed health checks or error-budget breach after release.

### Owner
`A`: `CISO` + `CLO` + `CQO` (release clearance), `CTO` + `COO` (execution) · Production deploy: Human CEO (Tier 4).

### Procedure — Release
1. Freeze the candidate (commit SHA, image digests, migration versions); compute the release digest.
2. Assemble the evidence bundle (`SSC-SEC-010` §1.1): `RB-09` results, `RB-02` boundary checks, `RB-04` suite, Phase 8 test results relevant to the change, open risks, untested scope.
3. Complete [RELEASE-SECURITY-REVIEW-TEMPLATE.md](../templates/RELEASE-SECURITY-REVIEW-TEMPLATE.md) (`SSC-SEC-TPL-007`); independent verifier (`CQO`/`CISO`) checks raw evidence.
4. Verdict: `APPROVED FOR RELEASE`, `CONDITIONAL RELEASE (WITH HUMAN ACTION)` or `BLOCKED` (`SSC-SEC-010` §2).
5. Production: create an approval request bound to the release digest; Human CEO approves in the Approval Center (step-up auth).
6. Deploy: **expand-then-contract** migrations (additive first; destructive steps in a later release with their own Tier 4 approval); deploy control plane and runtime; drain workers at checkpoint boundaries before switching versions.
7. Post-deploy checks: health, `RB-02` smoke subset, error rates, queue latency, a synthetic end-to-end task in an internal tenant.

### Procedure — Rollback
1. **Triggers:** failed post-deploy checks; `SEV-1`/`SEV-2` linked to the release; Human CEO or assurance office order.
2. Pause agent activity (`ActivateEmergencyStop{scope: global}` or per-integration) if data integrity is at risk.
3. Redeploy the previous image digests; because migrations are expand-first, the previous version runs on the expanded schema. Never run a destructive down-migration without Tier 4 approval and a fresh backup.
4. Reconcile in-flight executions: tasks resume from checkpoints; side effects reconciled (`SSC-ARC-001` §12.3); checkpoints with an unknown newer `schema_version` are held, not discarded.
5. Record the rollback and open a post-incident review.

### Evidence
Release digest, evidence bundle, verdict, approval record, deploy logs, post-deploy check results, rollback record.

### Escalation
`BLOCKED` verdict disputes: `AI CEO → CISO/CLO/CQO → Human CEO` (`SSC-SEC-001` §1.4). Delivery executives cannot override.

### Approval
Staging: `CISO` + `CQO` (Tier 3). Production deploy, destructive migration, DNS: Human CEO (Tier 4).

### Recovery
Service healthy on previous version; root cause fixed; new candidate goes through the full release procedure.

---

## RB-11 — Security Exceptions & Risk Acceptance

### Trigger
A control cannot be met before a deadline; a finding cannot be remediated before release; renewal or expiry of an existing `EXC-*`/`RA-*`.

### Owner
`A`: `CISO` (`+ CLO` for privacy/legal scope) · `V`: `CQO` (compensating controls, expiry) · `RA-*`: Human CEO.

### Procedure
1. **Classify** the gap's severity using `SSC-SEC-001` rubrics.
2. **Check prohibitions first:** unrevoked committed secrets, missing server-side authentication on private endpoints, disabled `RLS` exposing cross-tenant PII, or intentional security degradation **cannot** be excepted or accepted — the only path is remediation or not releasing.
3. **Medium/Low (non-blocking)** → Security Exception (`SSC-SEC-TPL-005`): compensating controls, owner, expiry ≤ 90 days, max 1 renewal then Human CEO.
4. **High/Critical** → Risk Acceptance (`SSC-SEC-TPL-004`): residual risk statement, mitigations, deferral ≤ 30 days, max 1 renewal; `CISO` (+`CLO`) review; Human CEO written approval.
5. Record content in the private store; record metadata (ID, subject, expiry, approver, digest) as an approval subtype in the Command Center so gates and the PDP can see it.
6. On expiry: the linked control or finding becomes blocking again automatically (PDP reads expiry); renewal requires a new request.

### Evidence
Signed template in private store; approval record; compensating-control verification by `CQO`.

### Escalation
Request to exceed limits or except a prohibited control → refuse and notify Human CEO.

### Approval
`EXC-*`: `CISO` (+`CLO`) Tier 2–3; `RA-*`: Human CEO Tier 4 (`SSC-GOV-002`).

### Recovery
Close the exception/acceptance when the control is implemented and verified; record the closing evidence.
