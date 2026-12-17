# SSCorps — Application Security Standard

**Document ID:** SSC-SEC-003  
**Version:** 1.0  
**Scope:** All SSCorps web applications, mobile clients, backend APIs, background workers, and third-party webhooks.  
**Owners & Approval:** `CTO` (Implementation Accountability) · `CISO` (Security Verification & Veto) · `CQO` (Test Evidence Audit).  
**Related Policies:** [GOVERNANCE-POLICIES.md](../company/GOVERNANCE-POLICIES.md) (`SSC-GOV-003` Policy 1), [OWASP ASVS v5.0.0](../research/audits/04-security-and-sandboxing.md), [UNIVERSAL-SECURITY-CHECKLIST.md](checklists/UNIVERSAL-SECURITY-CHECKLIST.md).  

---

## 1. Policy Requirements

### 1.1 Authentication & Session Management
- Every non-public route, server action, RPC, GraphQL resolver, and WebSocket message handler must verify caller authentication on the server.
- Passwords (when stored directly instead of OAuth/OIDC/managed Auth) must use `Argon2id` or `bcrypt` with strong work factors; default/hardcoded admin or seed passwords are prohibited.
- JWT/session verification must validate cryptographic signatures, explicitly reject `alg=none`, enforce strict `iss`/`aud`/`exp` checks, use strong server-managed signing secrets, and invalidate sessions on logout and password reset.
- Session tokens belong in `HttpOnly`, `Secure`, `SameSite=Lax|Strict` cookies wherever browser sessions are supported (avoiding `localStorage`/`sessionStorage` when cookies are viable).
- Password-reset and OTP tokens must be high-entropy, single-use, short-lived, rate-limited, and never reveal account existence in responses.
- OAuth redirect URLs must validate against an **exact static allowlist** (no wildcard subdomains or open redirects).

### 1.2 Input Validation, Output Encoding & Injection Prevention
- Validate all incoming request parameters, headers, paths, and bodies on the server using strict schema validation (e.g., Pydantic, Zod, Valibot) rejecting unexpected fields and type coercion abuses (e.g., MongoDB `$ne`/`$gt` operator objects or `$where`).
- Use parameterized SQL queries/ORM bindings strictly; never interpolate untrusted strings into SQL, JSON-filter keys, shell commands, or `eval`.
- Prevent **XSS**: avoid raw HTML sinks (`dangerouslySetInnerHTML`, `innerHTML`, unescaped templates); sanitize rich text/Markdown strictly using allowlist sanitizers.
- Prevent **CSRF**: enforce `SameSite` cookies plus anti-CSRF tokens or strict origin verification on cookie-authenticated state-changing endpoints.
- Prevent **SSRF**: validate user-supplied URLs (`http`/`https` only), resolve DNS, reject loopback/private/link-local/cloud-metadata IPs (`127.0.0.0/8`, `10.0.0.0/8`, `169.254.169.254`, `::1`, RFC1918/ULA), disable or re-validate HTTP redirects, and enforce strict timeouts and response size caps.
- Prevent **Open Redirects**: restrict `?next=`/`?redirect=` parameters to verified relative internal paths.

### 1.3 File Handling & Uploads
- Enforce server-side size limits, strict allowlists of MIME/magic-byte content types, randomized server-assigned storage keys, non-executable private object storage, and short-lived signed download URLs.
- Block or sanitize active content uploads (`SVG`, `HTML`, `JS`) from being served inline on the application's primary origin.

### 1.4 API Abuse Protection, Payments & Business Logic
- Apply persistent, shared-store rate limits (Redis/PostgreSQL—not per-process memory) per IP, per user, and per account on auth, OTP, forms, search, uploads, and AI calls. Read client IP strictly from the trusted platform proxy—never blindly trusting the client-controllable first `X-Forwarded-For` value.
- Enforce explicit `CORS` origin allowlists; never combine `Access-Control-Allow-Origin: *` with `Allow-Credentials: true`.
- Verify incoming webhook signatures (`Stripe`, `Razorpay`, `GitHub`, etc.) cryptographically and enforce idempotent single-processing.
- Compute prices, plan entitlements, trial eligibility, and credit balances exclusively on the server using atomic database updates; reject client-supplied price, role, or balance fields via explicit DTOs.

### 1.5 Secure Logging, Error Handling & Dependencies
- Return generic error payloads to clients; never expose stack traces, SQL errors, filesystem paths, or internal hostnames.
- Redact secrets, tokens, cookies, passwords, and sensitive PII from all logs, traces, and analytics payloads.
- Pin all dependencies with lockfiles, enforce automated `trivy` / `semgrep` / `gitleaks` gates, and prohibit forced auto-upgrades (`npm audit fix --force`) without regression review.

---

## 2. Implementation Guidance

- Separate input DTOs (`CreateUserRequest` excluding `role`, `is_admin`, `credits`) from database models and output response DTOs (`UserResponse` excluding `password_hash`, internal tokens).
- Keep multi-step mutations (e.g., credit deduction + task creation, payment capture + entitlement grant) inside ACID database transactions or idempotent outbox workflows so partial failures roll back cleanly.

---

## 3. Evidence Requirements & Limitations

- Every route/collection audit must explicitly enumerate every checked endpoint and model (`Checked: <route list>`); uninspected routes cannot be declared passing.
- Automated static scans supplement—never replace—dynamic ownership tests, business-logic review, and independent verification.
