# SSCorps — Identity, Access & Multi-Tenant Isolation Standard

**Document ID:** SSC-SEC-004  
**Version:** 1.0  
**Scope:** All user accounts, administrative planes, service-to-service identities, multi-tenant databases, vector stores, and AI employee identities.  
**Owners & Approval:** `CISO` (Access Control Authority) · `CDO` (Database/Tenant Schema & `RLS`) · `CHRO` (AI Employee Permissions).  
**Related Policies:** [AUTHORITY-MATRIX.md](../company/AUTHORITY-MATRIX.md) (`SSC-GOV-002`), [AI-EMPLOYEE-STANDARD.md](../company/AI-EMPLOYEE-STANDARD.md) (`SSC-HR-001`), [GOVERNANCE-POLICIES.md](../company/GOVERNANCE-POLICIES.md) (`SSC-GOV-003` Policies 1 & 5).  

---

## 1. Policy Requirements

### 1.1 Least Privilege & Role Architecture (`RBAC` / `ABAC`)
- Deny by default: every user, admin, API key, and AI employee begins with zero permissions and receives only the minimum scoped capabilities required for its role.
- **Frontend Checks Are Never Authorization:** Hiding UI navigation, buttons, or tabs is strictly cosmetic. Every server endpoint, RPC, and database query must independently verify role/attribute authorization.
- Admin routes and internal dashboards require explicit server-side role verification plus hardware/TOTP MFA (`2FA`) for human administrators—obscure URLs are never protection.
- Public resource identifiers exposed in URLs or APIs should use unpredictable random `UUID`s (avoiding sequential integers or timestamp-predictable MongoDB `ObjectId`s where enumeration risk exists).

### 1.2 Mandatory Multi-Tenant Isolation
- Every tenant-scoped record (relational rows, files, cache keys, vector embeddings, memory episodes, background jobs) must carry an authoritative `tenant_id` / `organization_id` / `user_id` derived from the verified server session—never from request bodies or query parameters.
- Every read, update, and delete operation must filter by both record ID **and** verified owner/tenant scope.
- **Realtime, WebSocket & GraphQL Channel Isolation:** WebSocket, SSE, GraphQL subscription, and pub-sub channels must verify caller authentication at handshake **and** authorize exact tenant/channel ownership on every subscribe/publish event—never trusting client-supplied channel strings.
- **No Delimiter or Prefix Collisions:** Informed by `GHSA-5324-3w58-qpp2` (`CVE-2026-116575` in Mem0) and `GHSA-47pj-3jcm-6whg` (`CVE-2026-71433` in LangGraph stores), never compose tenant/namespace isolation keys by string-concatenating raw identifiers with delimiters (`&`, `=`, `:`, `/`) or using unanchored prefix matching. Use structured UUID columns, parameterized composite keys, or length-prefixed/cryptographic key hashing.

### 1.3 Database-Level Authorization & `RLS` Verification
- **PostgreSQL / Supabase:** Enable Row Level Security (`RLS`) on every tenant- or user-owned table. Every policy must explicitly check verified caller identity (`auth.uid()` / session `app.current_tenant_id`). Never disable `RLS`, grant blanket `anon` access to silence `42501` errors, or create `SECURITY DEFINER` functions/views that silently bypass `RLS` without explicit `CISO` review.
- **Document / NoSQL Stores (MongoDB, Firestore):** Enforce strict ownership predicates on every server query (MongoDB) or explicit authenticated owner rules (Firestore/Realtime DB—prohibiting `allow read, write: if true`).
- **Two-Account Horizontal Verification:** Multi-tenant isolation is `SUSPECTED` until an automated or preview test proves **Account A cannot read, list, modify, or delete Account B's records, files, or AI memory**.

### 1.4 Service Identity, Rotation & Revocation
- Assign separate scoped service identities per environment (`dev`, `staging`, `prod`) and per service boundary.
- Immediately revoke API keys, OAuth tokens, and workspace credentials when a human team member leaves an organization (`GHSA-458m-58gm-8cr9` / `CVE-2026-132254` lesson) or when an AI employee is suspended.
- **Short Token TTL & Revocation Re-Check:** Keep stateless access tokens short-lived (`<= 15 min`), and force live membership/revocation checks on sensitive mutations, role changes, and persistent realtime connections rather than relying solely on stale JWT claims until `exp`.
- Rotate signing keys, database credentials, and webhook secrets on a defined schedule and immediately upon suspected exposure.

---

## 2. Implementation Guidance

- Inject verified tenant context via PostgreSQL transaction-local settings (`SET LOCAL app.tenant_id = ...`) enforced by `RLS` policies so even a missed ORM `WHERE` clause cannot leak cross-tenant rows.
- Maintain separate read-only database roles for analytics/reporting vs. scoped write roles for application backends; never grant application services superuser/migration privileges at runtime.

---

## 3. Evidence Requirements & Limitations

- Authorization and `RLS` controls achieve `CONFIRMED` status only with: (1) inspected policy/route definitions covering every table/endpoint, and (2) negative cross-tenant test output proving `403`/`404`/empty return across Accounts A and B.
- If managed database rules or live IAM roles cannot be inspected from repository code, mark them **`CANNOT_VERIFY`** and assign them to the human release checklist.
