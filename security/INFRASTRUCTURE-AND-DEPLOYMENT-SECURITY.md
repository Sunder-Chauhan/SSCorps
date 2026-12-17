# SSCorps — Infrastructure & Deployment Security Standard

**Document ID:** SSC-SEC-007  
**Version:** 1.0  
**Scope:** Environments, secrets management, CI/CD supply chain, network/TLS/headers, containers, Kubernetes, serverless hosting, and database infrastructure.  
**Owners & Approval:** `CISO` (Hardening Authority) · `CTO` (Infra Architecture) · `COO` (Runtime Operations).  
**Related Policies:** [GOVERNANCE-POLICIES.md](../company/GOVERNANCE-POLICIES.md) (`SSC-GOV-003` Policies 1 & 6), [STACK-AND-INFRA-CHECKLIST.md](checklists/STACK-AND-INFRA-CHECKLIST.md) (`SSC-SEC-CHK-003`).  

---

## 1. Policy Requirements

### 1.1 Environment & Secret Segregation
- Strictly isolate `development`, `preview/staging`, and `production` accounts, databases, encryption keys, webhook endpoints, and LLM API keys—test accounts and test payment data must never touch production.
- Secrets reside solely in secure platform secret vaults or server-only environment variables (`Tier 4` human approval for production vault edits), never hardcoded in source, Dockerfiles, or public client env prefixes (`NEXT_PUBLIC_*`, `VITE_*`, `REACT_APP_*`, `EXPO_PUBLIC_*`).
- Keep `.env`, `.git`, database dumps, config backups, Swagger/OpenAPI endpoints (`/docs`, `/redoc`, `/openapi.json`), and directory listings unreachable on public production endpoints (or locked behind server-verified admin authentication).

### 1.2 Software Supply Chain & CI/CD Security
- Commit deterministic lockfiles (`pnpm-lock.yaml`, `uv.lock`, `requirements.txt` with pinned versions/hashes). Avoid blindly adopting newly published dependencies within days of release without review.
- Scan imported templates, skills, and packages for hidden AI instructions (`AGENTS.md`, hidden Markdown comments) and risky lifecycle scripts (`postinstall`).
- Run `gitleaks`, `trivy` (digest-pinned per `CVE-2026-33634`), and `semgrep` in CI before merge; require signed/protected `main` branch merges and two-factor authentication (`2FA`) on GitHub, DNS registrars, cloud hosts, and payment consoles.

### 1.3 Network, Egress & HTTP Security Headers
- Disable direct public internet database access wherever private VPC peering, private endpoints, or platform proxy tunnels are supported.
- Configure explicit HTTP security headers on page responses (not only `/api` routes): `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options` or `CSP frame-ancestors`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy` (roll out strict `CSP` via `Report-Only` first to verify script integrity).
- Enforce `SPF`, `DKIM`, and `DMARC` on custom email-sending domains (`CMO` + `CISO`).

### 1.4 Containers, Kubernetes & Agent Sandboxes
- Run containers as non-root users with read-only root filesystems where practical, dropped Linux capabilities, minimal base images scanned by `trivy`, and explicit CPU/memory/disk quotas.
- Isolate untrusted AI execution via `kubernetes-sigs/agent-sandbox` (`gVisor` or `Kata`) with `ClusterNetworkPolicy` blocking RFC1918 private networks and cloud metadata endpoints (`169.254.169.254`).

---

## 2. Conditional Technology-Stack Rules (Apply Only Matching Modules)

Detailed verifiable controls for each supported stack live in [STACK-AND-INFRA-CHECKLIST.md](checklists/STACK-AND-INFRA-CHECKLIST.md) (`SSC-SEC-CHK-003`):
- **Frontend / Meta-Frameworks:** `Next.js` (Server Actions vs Client Components, `NEXT_PUBLIC_*` hygiene, SSR/middleware auth bypass prevention), `React` (XSS sinks, dev diagnostics stripped in prod), `Mobile / Expo` (`expo-secure-store`, HTTPS/ATS, deep links, WebViews, store privacy labels).
- **Backend Runtimes:** `Node.js` (prototype pollution, strict lockfiles, `helmet`/headers, ESM/process safety), `Python` (`FastAPI` docs disabled in prod, Pydantic strict models, `uvicorn` proxy header trust, zero `pickle`).
- **Databases:** `PostgreSQL` (`RLS`, least-privilege app roles, parameterized queries), `Supabase` (`RLS` enabled on every table, `auth.uid()` checks, `service_role` server-only, safe views/RPCs), `MongoDB / NoSQL` (input sanitization against operator injection, strict verified tenant/owner query filters), `Firebase` (non-permissive Firestore/RTDB/Storage rules, App Check/Auth enforcement).
- **Hosting, Edge, Storage & Orchestration:** `Vercel` (preview vs prod env segregation, server-only secrets, trusted proxy headers), `Cloudflare` (WAF/Turnstile bot protection, SSL Strict, Zero-Trust tunnels), `Cloud Object Storage & IAM` (`S3`/`GCS`/`R2` private bucket ACLs, least-privilege IAM, isolated KMS keys), `Docker`, `Kubernetes` (RBAC, `NetworkPolicy`, pod security standards), `CI/CD` (OIDC short-lived deploy credentials instead of static long-lived cloud keys).

---

## 3. Evidence Requirements & Limitations

- Code checks verify Dockerfiles, `vercel.json`, `next.config`, `RLS` SQL migrations, and workflow YAMLs (`CONFIRMED` from repo).
- Cloud console settings (Supabase live advisors, Cloudflare SSL mode, Vercel production env vars, registrar 2FA, live DB firewall rules) cannot be verified purely from Git and **must be marked `CANNOT_VERIFY`** until inspected in the live environment by an authorized human operator.
