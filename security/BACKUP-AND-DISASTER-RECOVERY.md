# SSCorps — Backup & Disaster Recovery Standard

**Document ID:** SSC-SEC-009  
**Version:** 1.0  
**Scope:** Databases (`PostgreSQL`/`pgvector`, Supabase, MongoDB, etc.), Institutional Memory checkpoints, object storage, secrets vaults, Git repositories, and Command Center availability.  
**Owners & Approval:** `COO` (Continuity Operations) · `CDO` (Database/Memory Recovery) · `CISO` (Backup Encryption & Key Recovery) · `Human CEO` (Tier-0 Continuity Sign-Off).  
**Related Policies:** [CONSTITUTION.md](../company/CONSTITUTION.md) (`SSC-GOV-001` §10), [INCIDENT-RESPONSE-PLAN.md](INCIDENT-RESPONSE-PLAN.md) (`SSC-SEC-008`).  

---

## 1. Policy Requirements

### 1.1 Backup Coverage & Encryption
- Automated encrypted backups (`AES-256` / KMS-managed keys) must cover all primary databases, Institutional Memory & Checkpoint stores, user/client object storage, IaC configurations, and encrypted secret-vault recovery exports.
- Backup encryption keys and storage permissions must be **isolated from primary production workloads** (so a compromised app server or ransomware session cannot delete or encrypt backups — enforce immutable/object-lock retention where supported).
- Maintain at least one off-region / off-account immutable backup replica (`3-2-1` principle).

### 1.2 Recovery Objectives (`RTO` / `RPO` Baseline Tiers)

| Service Tier | Examples | Max RPO (Data Loss) | Max RTO (Restore Time) | Minimum Backup Cadence |
|---|---|---|---|---|
| **Tier A (Mission-Critical)** | Production auth/billing DBs, SSCorps Command Center & Checkpoint state | `<= 5–15 min` (PITR/WAL) | `<= 1–2 hours` | Continuous WAL/PITR + daily snapshots |
| **Tier B (Standard Prod)** | SaaS web apps, semantic vector indexes, client support data | `<= 1 hour` | `<= 4 hours` | Hourly incremental + daily full |
| **Tier C (Dev / Non-Critical)** | Staging environments, reproducible build artifacts | `<= 24 hours` | `<= 24 hours` | Daily snapshot |

*(Actual project RTO/RPO targets must be documented per deployment and approved by `COO` + `Human CEO`.)*

### 1.3 Secret & Credential Recovery
- Never store plaintext backups in Git or unencrypted files.
- Maintain documented Human-accessible break-glass recovery procedures for root cloud accounts, GitHub org ownership, DNS registrars, KMS master keys, and database credentials—protected by hardware MFA (`2FA`) and dual-custody where feasible.

### 1.4 Mandatory Restoration Testing & DR Exercises
- **An Untested Backup Does Not Count:** Automated backups remain `CANNOT_VERIFY` until a clean restore into an isolated staging/recovery environment succeeds and passes checksum + row-count + app-smoke tests.
- Execute database restoration tests at least **monthly** for Tier A systems (and before major migrations), and conduct cross-team Disaster Recovery tabletop/failover drills at least **semi-annually**, verifying AI Checkpoint/Idempotency recovery without duplicate external side effects (`SSC-GOV-003` Policy 5).
- **Post-PITR Reconciliation:** After any Point-in-Time Recovery (`PITR`) rollback, reconcile restored database state against external immutable ledgers (payment/Stripe webhooks, invoices, transactional email logs) **and** replay the `SSC-SEC-006` Deletion Tombstone Log before reopening user traffic.

---

## 2. Implementation Guidance

- For PostgreSQL + `pgvector` systems, enable continuous Write-Ahead Log (`WAL`) archiving with Point-in-Time Recovery (`PITR`) and verify `pgvector` index integrity post-restore.
- Verify rollback procedures (app release tags, container digests, DNS revert, schema down-migrations or forward-fix playbooks) before any production change.

---

## 3. Evidence Requirements & Limitations

- Backup readiness is `CONFIRMED` only by timestamped restoration logs showing successful recovery, data integrity validation, and clean RTO measurement inside an isolated target.
- Cloud-managed backup settings configured outside repository IaC must be verified directly by an authorized human operator before launch.
