# SSCorps — Data Privacy & Protection Standard

**Document ID:** SSC-SEC-006  
**Version:** 1.0  
**Scope:** All personal data, client business data, AI prompts/telemetry, backups, analytics, and third-party processors across SSCorps and client applications.  
**Owners & Approval:** `CLO` (Legal & Privacy Authority) · `CDO` (Data Architecture & Lifecycle) · `CISO` (Encryption & Access Controls).  
**Related Policies:** [CONSTITUTION.md](../company/CONSTITUTION.md) (`SSC-GOV-001` §16), [GOVERNANCE-POLICIES.md](../company/GOVERNANCE-POLICIES.md) (`SSC-GOV-003` Policies 4, 5, 7).  

---

## 1. Policy Requirements

### 1.1 Data Classification & Minimization
Every data element must be assigned one classification tier before storage or transmission:
- **`PUBLIC`:** Intended for open publication (docs, marketing copy).
- **`INTERNAL`:** Operational artifacts, non-sensitive telemetry, sanitized cross-project architectural patterns.
- **`CONFIDENTIAL`:** Client source code, commercial agreements, non-public business metrics, audit reports (`AUDIT.md`).
- **`RESTRICTED / PII`:** Personal identifiable data, government IDs, payment metadata, auth secrets, health/financial/minor records.

**Minimization Rule:** Collect and retain only fields strictly necessary for a declared, legitimate purpose; prohibit collecting unneeded sensitive records (plain passwords, raw card numbers, copies of national IDs) and block sending unnecessary personal data to external LLM APIs.

### 1.2 Purpose, Consent & Notice Transparency
- Privacy notices and Terms of Service must be linked at signup and site footers, disclosing in plain language: what data is collected, processing purposes, third-party/AI/analytics sub-processors, retention periods, and data-principal contact channels.
- Where required by jurisdiction (e.g., EU/UK GDPR, ePrivacy), non-essential analytics, ad pixels, and session recording must await explicit affirmative opt-in consent, with password, payment, and sensitive fields masked.
- Record an immutable **Consent Artifact** (`UTC timestamp`, `notice version`, `granted/withdrawn purposes`, `jurisdiction/channel`) whenever consent is captured or revoked.
- Marketing emails must include sender identification and working one-click unsubscribe mechanisms; SMS/WhatsApp outreach requires documented prior opt-in consent.

### 1.3 Retention, Access, Export & Deletion Workflows
- Define explicit retention schedules per data class (`logs`, `sessions`, `analytics`, `AI memory`, `user profiles`, `backups`).
- Support verifiable user data access/export and **real end-to-end deletion** under documented DSAR SLAs (target `<= 30` days or stricter statutory window): deleting an account must cascade cleanly across primary databases, vector indexes/AI memory, file storage buckets, and connected third-party tools (subject only to documented statutory retention exceptions).
- Maintain an irreversible anonymized **Deletion Tombstone Log** (keyed by salted/one-way ID hash for the backup retention window) so Point-in-Time backup restores (`SSC-SEC-009`) automatically replay pending deletions instead of resurrecting erased PII.
- Encrypt data in transit (`TLS 1.2+` / `1.3`) and at rest across databases, object storage, and backups; log all administrative access to `RESTRICTED / PII` stores without logging raw PII payloads.

### 1.4 Sub-Processors & Cross-Border Data Governance
- Maintain a verified sub-processor register covering LLM API providers, hosting, databases, payment gateways, and analytics tools—verifying zero-data-retention (ZDR) / non-training contractual settings before routing client PII to AI APIs.
- Identify target user geographies prior to launch and evaluate cross-border transfer requirements before deploying regional infrastructure.

### 1.5 India DPDP Act 2023 & Child-Data Considerations
- For deployments serving users in India, assess applicability of the **Digital Personal Data Protection Act, 2023 (DPDP Act)** and **IT Act** rules:
  - Clear itemized privacy notice and consent mechanisms for specified purposes.
  - Data principal rights workflows (access, correction, erasure, grievance redressal officer contact).
  - Breach notification readiness (supporting rapid CERT-In / Data Protection Board workflows via `SSC-SEC-008`).
  - **Under-18 / Minor Protections:** Where users may be under 18 in India (DPDP Act verifiable parental consent requirements as rules phase in) or under 13 in the US (COPPA), implement age gating/parental verification before onboarding or escalate as a hard launch blocker.
- **No Paper-Compliance Claim:** Having privacy policies or checkboxes in `SSCorps` never establishes legal compliance by itself; legal readiness requires implemented deletion/consent code paths plus **qualified human legal counsel review** for the target jurisdiction.

---

## 2. Implementation Guidance

- Tag schema fields containing PII (`email`, `phone`, `address`, `ip`) in database migrations so automated log scrubbers and deletion jobs cover new columns automatically.
- Disable optional product telemetry in third-party SDKs (e.g., `mem0`'s `posthog` telemetry) unless explicitly disclosed and consented.

---

## 3. Evidence Requirements & Limitations

- Privacy checks are `CONFIRMED` only by inspecting actual consent gates, deletion cascades across DB + vector/file storage, and LLM provider retention configurations.
- Legal sufficiency across jurisdictions (DPDP Act 2023, GDPR, CCPA/CPRA) requires qualified human legal review (`CANNOT_VERIFY` by AI alone).
