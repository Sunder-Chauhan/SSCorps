# SSCorps — Stack-Conditional Security & Infrastructure Checklist

**Document ID:** SSC-SEC-CHK-003  
**Version:** 1.0  
**Scope:** Technology-specific security controls. **Apply ONLY the sections matching technologies detected during Intake (`SSC-SEC-CHK-004` Step 1). Mark unused stack sections `NOT_APPLICABLE`.**  
**Governing Standard:** [INFRASTRUCTURE-AND-DEPLOYMENT-SECURITY.md](../INFRASTRUCTURE-AND-DEPLOYMENT-SECURITY.md) (`SSC-SEC-007`).  

---

## Module 1 — Next.js & React (Frontend & Full-Stack Meta-Framework)

| Control ID | Requirement | Expected Evidence | Severity | Reviewer | Verification Method | Applicability |
|---|---|---|---|---|---|---|
| `SEC-STK-NEXT-01` | Sensitive keys never placed under `NEXT_PUBLIC_*` or `VITE_*` or imported into Client Components (`"use client"`) | Bundle/env scan + Server vs Client boundary audit | Critical | `AppSec` | Automated Scan + Code Inspection | Conditional: Next.js / React |
| `SEC-STK-NEXT-02` | Every Next.js Server Action and Route Handler (`app/api/**`) independently verifies auth & ownership (never relying solely on `middleware.ts`) | All Server Actions & API routes listed and verified | Critical | `AppSec` | Code Inspection + Integration Test | Conditional: Next.js App Router |
| `SEC-STK-NEXT-03` | `react-scan` dev diagnostics and development source maps excluded from public production builds unless explicitly authorized | `next.config` / `vite.config` & production bundle check | Medium | `InfraSec` | Config Audit + Bundle Check | Conditional: React / Vite / Next.js |

## Module 2 — Node.js & Python Backends (`FastAPI` / `Express` / Workers)

| Control ID | Requirement | Expected Evidence | Severity | Reviewer | Verification Method | Applicability |
|---|---|---|---|---|---|---|
| `SEC-STK-BE-01` | FastAPI `/docs`, `/redoc`, and `/openapi.json` (and GraphQL Playground/introspection) disabled or admin-gated in production | App startup config inspected under `PROD`/`NODE_ENV=production` | Medium | `InfraSec` | Code Inspection + HTTP Check | Conditional: Python/Node APIs |
| `SEC-STK-BE-02` | Reverse-proxy trusted IP headers configured accurately (`proxy_headers` / `trust proxy`); never blindly reading first `X-Forwarded-For` | Proxy trust config & rate-limiter IP extraction verified | High | `InfraSec` | Code Inspection | Conditional: Node.js / Python APIs |
| `SEC-STK-BE-03` | Safe serialization & template handling: zero `pickle`, `yaml.load` (use `safe_load`), `child_process.exec` with unsanitized input, or prototype-pollution merges | SAST (`semgrep`) + code inspection clean | Critical | `AppSec` | Automated Scan + Code Inspection | Conditional: Node.js / Python backends |

## Module 3 — PostgreSQL, Supabase & Firebase (Databases)

| Control ID | Requirement | Expected Evidence | Severity | Reviewer | Verification Method | Applicability |
|---|---|---|---|---|---|---|
| `SEC-STK-DB-01` | PostgreSQL/Supabase `RLS` enabled on **every** user/tenant table; every policy binds to `auth.uid()` or verified session tenant setting; zero blanket `anon` grants (`42501` anti-pattern) | Migration SQL + live `pg_tables` / Supabase Security Advisor check (`CANNOT_VERIFY` if live dashboard uninspected) | Critical | `DBSec` | Code Inspection + Live Advisor Check | Conditional: PostgreSQL / Supabase |
| `SEC-STK-DB-02` | Supabase `service_role` key strictly server-only; database views/functions (`SECURITY DEFINER`) do not bypass `RLS` unintentionally | Repo grep + SQL function security review | Critical | `DBSec` + `AppSec` | Code Inspection + SQL Audit | Conditional: Supabase |
| `SEC-STK-DB-03` | Firebase Firestore, Realtime Database, and Storage rules deny test-mode wildcards (`allow read, write: if true`) and enforce authenticated UID ownership | `firestore.rules` / `storage.rules` + Rules unit tests / console check | Critical | `DBSec` | Code Inspection + Rules Test | Conditional: Firebase |
| `SEC-STK-DB-04` | Database network firewall closed to public internet (`0.0.0.0/0`); least-privilege non-superuser app DB role enforced | Infra config / live managed DB firewall check (`CANNOT_VERIFY` if managed outside IaC) | Critical | `InfraSec` + `DBSec` | IaC Audit + Human Live Check | Conditional: All databases |
| `SEC-STK-DB-05` | MongoDB / NoSQL queries sanitize request inputs against operator injection (`$ne`, `$gt`, `$where`, `$regex`) and enforce verified owner/tenant filter predicates on every read/write | Schema validator + query helper inspection + two-account isolation test | Critical | `DBSec` + `AppSec` | Code Inspection + SAST + Two-Account Test | Conditional: MongoDB / NoSQL |

## Module 4 — Vercel, Cloudflare & Edge Hosting

| Control ID | Requirement | Expected Evidence | Severity | Reviewer | Verification Method | Applicability |
|---|---|---|---|---|---|---|
| `SEC-STK-HOST-01` | Preview and Production environment variables separated; sensitive keys use server-only Secret storage and never leak via preview deployments | Vercel/hosting env scope audit (`CANNOT_VERIFY` if dashboard uninspected) | High | `InfraSec` | IaC Audit + Human Live Check | Conditional: Vercel / Serverless Hosts |
| `SEC-STK-HOST-02` | Hosting/framework header config (`next.config`, `vercel.json`, Cloudflare Transform Rules) enforces `SEC-UNI-32` security headers across HTML routes without unsafe wildcard `CSP` | Live page response header inspection or edge config check | High | `InfraSec` | Header Audit (`curl`/edge config) | Conditional: Web apps & edge hosts |
| `SEC-STK-HOST-03` | Cloudflare SSL/TLS set to `Full (Strict)`, WAF/rate-limiting rules active, origin IP hidden behind proxy, and Turnstile bot protection enabled on public forms | Edge config / live verification (`CANNOT_VERIFY` if dashboard-only) | High | `InfraSec` | Human Live Check + Config Audit | Conditional: Cloudflare deployments |

## Module 5 — Docker, Kubernetes & CI/CD

| Control ID | Requirement | Expected Evidence | Severity | Reviewer | Verification Method | Applicability |
|---|---|---|---|---|---|---|
| `SEC-STK-INFRA-01` | Containers run as non-root `USER`, minimal pinned base images (digest-pinned where critical), scanned via `trivy` with zero unresolved Critical/High OS CVEs | `Dockerfile` inspection + `trivy image` output | High | `InfraSec` | Code Inspection + Automated Scan | Conditional: Docker / Containers |
| `SEC-STK-INFRA-02` | Kubernetes pods apply restricted Pod Security (`runAsNonRoot`, `allowPrivilegeEscalation: false`, dropped caps), minimal RBAC, and `NetworkPolicy` egress restrictions | K8s manifests + `trivy config` output | Critical | `InfraSec` | Manifest Audit + Automated Scan | Conditional: Kubernetes |
| `SEC-STK-INFRA-03` | CI/CD pipelines use short-lived OIDC federation (not static cloud keys), SHA-pinned third-party GitHub Actions, protected `main` branch, and required status checks | `.github/workflows/*.yml` + branch-protection verification | High | `InfraSec` + `CISO` | Workflow Audit + Human Live Check | Conditional: Repos with CI/CD pipelines |
| `SEC-STK-INFRA-04` | Cloud object buckets (`S3`/`GCS`/`R2`) block public listing/ACL access on private data; IAM roles enforce least privilege with isolated KMS keys | Bucket policy + IAM audit (`CANNOT_VERIFY` if console-managed outside IaC) | High | `InfraSec` + `CDO` | IaC Audit + Human Live Check | Conditional: Cloud Object Storage / IAM |

## Module 6 — Mobile Applications (`Expo` / React Native)

| Control ID | Requirement | Expected Evidence | Severity | Reviewer | Verification Method | Applicability |
|---|---|---|---|---|---|---|
| `SEC-STK-MOB-01` | Auth tokens stored in hardware-backed storage (`expo-secure-store` / Keychain / Keystore), never `AsyncStorage` or plaintext files | Mobile storage audit confirms `SecureStore` usage | Critical | `AppSec` | Code Inspection | Conditional: Mobile / Expo |
| `SEC-STK-MOB-02` | All network calls enforce HTTPS/TLS; Android disables cleartext traffic and iOS `ATS` avoids broad exceptions | `app.json` / `AndroidManifest.xml` / `Info.plist` inspection | High | `AppSec` | Config Audit | Conditional: Mobile / Expo |
| `SEC-STK-MOB-03` | Deep links validate parameters and never execute payments, account mutations, or deletions without fresh auth/confirmation; WebViews restrict to trusted origin URLs and minimal JS bridges | Deep-link router + WebView config audit | High | `AppSec` | Code Inspection | Conditional: Mobile / Expo |
| `SEC-STK-MOB-04` | Permissions minimal; in-app account deletion implemented (App Store / Play Store requirement); store privacy labels match telemetry; release build strips debug screens/verbose logs and sensitive push payload data | Store config + deletion endpoint + release build audit | High | `AppSec` + `CLO` | Code Inspection + Human Store Check | Conditional: Mobile / Expo |
