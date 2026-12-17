# SSCorps — Universal Application Security Checklist

**Document ID:** SSC-SEC-CHK-001  
**Version:** 1.0  
**Scope:** Stack-independent controls applicable across SSCorps applications, APIs, and services.  
**Governing Standards:** [APPLICATION-SECURITY-STANDARD.md](../APPLICATION-SECURITY-STANDARD.md) (`SSC-SEC-003`), [IDENTITY-ACCESS-AND-TENANT-ISOLATION.md](../IDENTITY-ACCESS-AND-TENANT-ISOLATION.md) (`SSC-SEC-004`), [DATA-PRIVACY-AND-PROTECTION.md](../DATA-PRIVACY-AND-PROTECTION.md) (`SSC-SEC-006`).  
**Attribution:** Informed by OWASP ASVS v5.0.0 (`CC-BY-SA-4.0`), OWASP Top 10 (2025), NIST SSDF, and adapted workflow principles from Mayank Shah's *Pre-Launch Security Audit v2.0* (Nov 2026).  

**Evidence Classification:** Mark every item `CONFIRMED` (`PASS` or `FAIL`), `SUSPECTED`, `CANNOT_VERIFY`, or `NOT_APPLICABLE`.

---

## 1. Secrets & Credential Hygiene

| Control ID | Requirement | Expected Evidence | Severity | Reviewer | Verification Method | Applicability |
|---|---|---|---|---|---|---|
| `SEC-UNI-01` | Zero private API keys, DB credentials, JWT secrets, or service-role tokens in client bundles or public env prefixes | Search across frontend source/build + public env prefixes shows publishable keys only | Critical | `AppSec` | Automated Scan (`gitleaks`) + Code Inspection | Mandatory |
| `SEC-UNI-02` | `.env` files gitignored; zero secrets committed to Git history or config files | `.gitignore` verified + full `gitleaks` git-history scan passes with 0 leaks | Critical | `AppSec` | Automated Scan (`gitleaks`) | Mandatory |
| `SEC-UNI-03` | All runtime secrets injected via server secret vaults or isolated env vars; dev/staging/prod keys separated | Env config inspection + `CANNOT_VERIFY` flag if live vault is outside repo | High | `InfraSec` | Code Inspection + Human Live Check | Mandatory |
| `SEC-UNI-04` | Secrets, passwords, session tokens, and raw PII redacted from logs, errors, traces, and analytics | Logger/middleware/error-handler inspection confirms redaction/sanitization | High | `AppSec` | Code Inspection + Dynamic Test | Mandatory |

## 2. Authentication & Session Security

| Control ID | Requirement | Expected Evidence | Severity | Reviewer | Verification Method | Applicability |
|---|---|---|---|---|---|---|
| `SEC-UNI-05` | Every non-public route/RPC/server action verifies caller session/token on the server | Route inventory listed in audit with auth middleware/guard verified per endpoint | Critical | `AppSec` | Code Inspection + Integration Test | Conditional: Apps with auth/private data |
| `SEC-UNI-06` | Self-managed passwords hashed with `Argon2id`/`bcrypt`; zero default/startup hardcoded admin accounts | Password hasher & seed scripts inspected; zero literal credentials found | Critical | `AppSec` | Code Inspection + Automated Scan | Conditional: Apps storing passwords |
| `SEC-UNI-07` | Password reset / OTP / magic links expire quickly, are single-use, high-entropy, and prevent user enumeration | Token lifecycle code + response body comparison across valid/invalid accounts | High | `AppSec` | Code Inspection + Integration Test | Conditional: Password/OTP auth flows |
| `SEC-UNI-08` | Brute-force rate limits or lockouts protect login, signup, OTP, and password reset endpoints | Shared-store rate-limiter config verified on auth routes | High | `AppSec` | Code Inspection + Dynamic Test | Conditional: Apps with auth flows |
| `SEC-UNI-09` | JWT/session tokens verify cryptographic signatures, reject `alg=none`, enforce `exp`/`iss`/`aud`, and invalidate on logout | Auth verification helper & logout revocation store inspected | Critical | `AppSec` | Code Inspection + Unit/Integration Test | Conditional: Token/session auth |
| `SEC-UNI-10` | Browser session tokens use `HttpOnly`, `Secure`, `SameSite` cookies rather than `localStorage`/`sessionStorage` when cookies are supported | Cookie config flags verified; `localStorage` token storage flagged Medium (report-only, plan migration carefully) | Medium | `AppSec` | Code Inspection | Conditional: Browser web apps |
| `SEC-UNI-11` | OAuth callback/redirect URLs enforced against an exact server-side allowlist | OAuth config/handler checks exact URI match (no open redirects/wildcards) | High | `AppSec` | Code Inspection + Negative Test | Conditional: OAuth/SSO logins |

## 3. Access Control & Multi-Tenancy

| Control ID | Requirement | Expected Evidence | Severity | Reviewer | Verification Method | Applicability |
|---|---|---|---|---|---|---|
| `SEC-UNI-12` | Every read/update/delete query enforces verified record ownership or tenant scope (never trusting client IDs alone) | Complete list of checked routes/tables + negative cross-account A vs B test proof | Critical | `AppSec` + `DBSec` | Code Inspection + Two-Account Test | Conditional: Apps storing user/tenant data |
| `SEC-UNI-13` | Signup/profile/update DTOs exclude `role`, `is_admin`, `plan`, `credits`, `verified`, or privilege fields (prevent mass assignment) | Strict input DTO schemas verified; raw request bodies never passed straight to DB writes | Critical | `AppSec` | Code Inspection + Integration Test | Mandatory |
| `SEC-UNI-14` | Admin pages, APIs, and internal tools enforce server-side admin role checks | Admin middleware/decorators verified across all admin endpoints | Critical | `AppSec` | Code Inspection + Negative Test | Conditional: Apps with admin roles |
| `SEC-UNI-15` | Subscription tiers, usage quotas, and paid entitlements verified on the server (never UI-only) | Backend entitlement guards verified prior to gated action execution | High | `AppSec` | Code Inspection + Dynamic Test | Conditional: Tiered/paid features |
| `SEC-UNI-16` | Multi-team/multi-workspace data queries scoped strictly using parameterized/UUID tenant boundaries (no delimiter/prefix collisions) | DB queries & cache/vector keys verified free of raw delimiter concatenation | Critical | `DBSec` | Code Inspection + Cross-Tenant Test | Conditional: Multi-tenant/team apps |
| `SEC-UNI-17` | Debug routes, test endpoints, temporary admin scripts, and seed routes disabled in production | Startup/routing inspection confirms dev-only guards or removal | High | `InfraSec` | Code Inspection + Config Audit | Mandatory |

## 4. Database, File Storage & Input/Output Safety

| Control ID | Requirement | Expected Evidence | Severity | Reviewer | Verification Method | Applicability |
|---|---|---|---|---|---|---|
| `SEC-UNI-18` | All DB queries parameterized / schema-typed (blocking SQLi and NoSQL `$ne`/`$where` operator injection) | ORM/query builder & request validator audit confirms zero raw interpolation | Critical | `AppSec` | Code Inspection + SAST (`semgrep`) | Conditional: Apps with database |
| `SEC-UNI-19` | Public-facing IDs use unpredictable UUIDs rather than sequential IDs or predictable ObjectIds where enumeration matters | Schema/API serializer inspection confirms UUID usage on external identifiers | Low | `AppSec` | Code Inspection | Mandatory |
| `SEC-UNI-20` | Uploaded user files stored privately with randomized names, strict server-side type/size validation, non-executable storage, and short-lived signed URLs; SVG/HTML blocked or sanitized | Upload handler & storage bucket/ACL rules verified | High | `AppSec` | Code Inspection + Negative Upload Test | Conditional: File upload features |
| `SEC-UNI-21` | Zero unsafe raw HTML rendering (`dangerouslySetInnerHTML`, `innerHTML`, unescaped templates); Markdown/rich text sanitized | SAST/code search across UI sinks confirms sanitization or safe text binding | High | `AppSec` | Automated Scan + Code Inspection | Mandatory |
| `SEC-UNI-22` | User-supplied URL fetches enforce `http(s)` allowlist, DNS resolution check rejecting loopback/RFC1918/metadata (`169.254.169.254`), redirect re-validation, and size/time limits (SSRF defense) | URL fetch helper inspected and tested against loopback/metadata targets | Critical | `AppSec` | Code Inspection + Negative SSRF Test | Conditional: Webhooks, crawlers, URL fetchers |
| `SEC-UNI-23` | Open redirect query params (`?next=`, `?redirect=`) restricted to verified internal relative paths; client errors return generic messages with transaction rollback on partial failure | Redirect validator & global error handler inspected | Medium | `AppSec` | Code Inspection + Unit Test | Mandatory |

## 5. API Abuse, Payments & Supply Chain

| Control ID | Requirement | Expected Evidence | Severity | Reviewer | Verification Method | Applicability |
|---|---|---|---|---|---|---|
| `SEC-UNI-24` | Shared-store rate limiting (DB/Redis) per user/IP/account using trusted proxy IP headers (not blind first `X-Forwarded-For`); bot protection on public forms | Rate-limiter middleware + proxy header config + CAPTCHA/Turnstile check | High | `AppSec` + `InfraSec` | Code Inspection + Config Audit | Conditional: Public forms / external APIs |
| `SEC-UNI-25` | `CORS` uses explicit domain allowlist (never `*` with `credentials: true`); CSRF protection enforced for cookie-auth endpoints | `CORS` & CSRF middleware verified | High | `AppSec` | Code Inspection + HTTP Header Check | Mandatory |
| `SEC-UNI-26` | API responses use strict output schemas omitting password hashes, tokens, and other users' PII; list endpoints enforce max page size | Response DTO serializers & pagination bounds verified | High | `AppSec` | Code Inspection | Mandatory |
| `SEC-UNI-27` | Payment pricing computed server-side; fulfillment granted only after cryptographic webhook signature verification + idempotent single-event processing; live vs test keys separated | Payment service & webhook handler verified with signature/replay tests | Critical | `AppSec` + `CLO` | Code Inspection + Webhook Test | Conditional: Payments / billing / credits |
| `SEC-UNI-28` | Coupons/trials/credit deductions execute atomically in DB transactions (preventing race-condition double spend); pricing/cancel terms visible pre-checkout | Atomic DB update (`UPDATE ... WHERE balance >= cost` / transaction) + UI checkout check | High | `AppSec` + `CLO` | Code Inspection + Concurrency Test | Conditional: Credits, trials, subscriptions |
| `SEC-UNI-29` | Dependency vulnerability scan (`trivy`), SAST (`semgrep`), pinned lockfiles, and supply-chain inspection of borrowed templates/scripts (`AGENTS.md`, `postinstall`) show zero unapproved Critical/High issues | Post-edit scan outputs & lockfile presence verified | Critical | `CISO` + `CTO` | Automated Scan (`trivy`/`semgrep`) | Mandatory |
| `SEC-UNI-30` | Privacy policy & Terms linked at signup/footer; EU/applicable tracking waits for consent; account deletion cascades across DB, vector store, and files | UI links + consent loader + deletion job/endpoint verified | High | `CLO` + `CDO` | Code Inspection + Integration Test | Mandatory |
| `SEC-UNI-31` | Code health & runaway-cost checks: no hidden-tab polling storms, bounded retries with backoff, and no dead/fallback v1/v2 copies (`knip`, `jscpd`) | Code quality tool logs + polling/retry inspection | Medium | `CTO` + `CQO` | Automated Scan + Code Inspection | Mandatory |
| `SEC-UNI-32` | Production HTTPS enforced and security headers set on HTML page routes (`HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy`, `Permissions-Policy`, `CSP`) | Live/config HTML response header inspection verifies TLS redirect & headers | High | `InfraSec` + `AppSec` | Header Audit (`curl`/config) | Conditional: Web apps & HTTP services |
