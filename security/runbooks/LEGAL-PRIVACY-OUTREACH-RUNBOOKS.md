# SSCorps — Licensing, Privacy, Jurisdiction & Outreach Compliance Runbooks

**Document ID:** SSC-SEC-RB-006  
**Version:** 1.0  
**Status:** Draft *(Phase 4; pending independent verification)* — every legal output produced through these runbooks is **`DRAFT PENDING QUALIFIED HUMAN LEGAL COUNSEL REVIEW`**.  
**Extends:** [DATA-PRIVACY-AND-PROTECTION.md](../DATA-PRIVACY-AND-PROTECTION.md) (`SSC-SEC-006`), [GOVERNANCE-POLICIES.md](../../company/GOVERNANCE-POLICIES.md) (`SSC-GOV-003` Policies 4 & 7), [LEGAL-KNOWLEDGE-GOVERNANCE.md](../../knowledge/LEGAL-KNOWLEDGE-GOVERNANCE.md) (`SSC-KNW-006`), [LICENSE-AND-RISK-MATRIX.md](../../research/LICENSE-AND-RISK-MATRIX.md) (`SSC-RES-002`)

**Source rule:** these runbooks introduce **no new legal facts**. Statutory deadlines and obligations are taken from `SSC-KNW-006` (official primary sources checked `2026-12-17`: MeitY, CERT-In, TRAI, EUR-Lex, ICO, CPPA, FTC). Before relying on any of them for a live deployment, `CLO` re-checks the official source and counsel confirms applicability.

---

## RB-14 — Open-Source Licensing & Privacy Workflows

### Trigger
New dependency, tool, model or dataset; version bump changing license; new processing purpose or data category; new sub-processor; DSAR or erasure request; privacy notice change.

### Owner
`A`: `CLO` · `R`: Legal & Compliance + requesting department · `V`: `CISO` (supply chain), `CQO` (citation check), `CDO` (data flows).

### Procedure — Licensing
1. Read the actual `LICENSE` file and any NOTICE/commercial terms at the pinned version; record SPDX ID and source URL.
2. Classify per `SSC-GOV-003` Policy 4.2: permissive (`MIT`, `Apache-2.0`, `ISC`, `BSD`) → allowed with attribution; weak copyleft (`LGPL`) → only as separate process/CLI unless counsel approves linking; strong/network copyleft (`GPL`, `AGPL`) and source-available/non-compete licenses → restricted gate.
3. For restricted licenses, document the isolation model (e.g. Sellbird as unmodified local operator tool) and obtain Human CEO + counsel approval.
4. Maintain the third-party notices inventory (Phase 9 deliverable) from CI license output (`RB-09`).

### Procedure — Privacy workflows
1. **New purpose / data category:** update the data inventory (fields, classification, purpose, lawful basis/consent, retention, sub-processors, transfers); assess need for notice update and DPIA-style assessment where a jurisdiction requires it (`CLO` decides).
2. **Sub-processor (incl. model providers):** due diligence per `SSC-KNW-006` template 8; DPA in place; residency recorded in the model registry (`RB-06`).
3. **DSAR / erasure:** verify requester identity without exposing other tenants' data; collect data via read-only export within the tenant scope; for erasure call `DeletionRevocationPort` and confirm the manifest covers SQL, embeddings, object storage, caches and `Mem0`; respond within the statutory/contractual SLA recorded in `SSC-KNW-006` (default tracker `≤ 30` days unless stricter).
4. **Legal hold:** `CLO` places `legal_hold`; erasure jobs for held subjects pause with a recorded reason.

### Evidence
License records with URLs; approval records; data inventory versions; DSAR tickets with completion manifest and tombstone IDs (private store for personal data).

### Escalation
Unknown or restricted license in a merge → CI block + `CLO`; DSAR SLA at risk → `CLO` + `COO`; disputed erasure → Human CEO + counsel.

### Approval
Permissive licenses: `CLO` (Tier 2–3). Restricted licenses, new jurisdictions, privacy notice publication: Human CEO + counsel (Tier 4).

### Recovery
If a non-compliant dependency shipped: remove or isolate, issue corrected notices, record as `RB-11`/`RB-12` item as severity requires.

---

## RB-15 — India DPDP & International Jurisdiction Procedures

### Trigger
New tenant or project with users/data subjects in a new jurisdiction; scheduled `SSC-KNW-006` review (`90` days for legal entries); a commencement date in `SSC-KNW-006` approaching; incident notification assessment (`RB-12`).

### Owner
`A`: `CLO` · `R`: Legal & Compliance + `CDO` · `V`: `CISO` (security safeguards), `CQO` (citation verification) · Counsel: qualified local counsel per jurisdiction.

### Procedure
1. **Applicability:** record which regimes apply to the project using the `SSC-KNW-006` registry (India: DPDP Act 2023 + DPDP Rules 2025, IT Act/CERT-In Directions, consumer/dark-pattern rules, TRAI TCCCPR; EU: GDPR, ePrivacy, AI Act; UK: UK GDPR, DPA 2018, DUAA 2025, PECR; US: CCPA/CPRA, CAN-SPAM, COPPA).
2. **India-first baseline (per `SSC-KNW-006`):**
   - Track DPDP Rules staged commencement: Consent Manager rule effective `2026-11-13`; notice, safeguards, children's consent, Data Principal rights and `72`-hour breach notice rules effective `2027-05-13`. Build readiness before the date, not after.
   - CERT-In: `6`-hour incident reporting readiness, `180`-day ICT log retention in Indian jurisdiction, NTP synchronisation to NIC/NPL, designated point of contact — confirm applicability with counsel for the deployment model.
   - Children: age gating / verifiable parental consent before onboarding minors, or treat as launch blocker (`SSC-SEC-006` §1.5).
3. **Map obligations to controls:** each obligation links to an implemented control (consent artifact, notice version, DSAR workflow, retention job, breach clock, log retention) with evidence; unimplemented obligations are launch blockers for that jurisdiction.
4. **Residency:** set tenant `residency_policy` and check model/tool/storage regions (`RB-06`).
5. **Counsel review:** package obligations, mappings and open questions for counsel; record counsel's decision and date; nothing is described as "compliant" without it.
6. **Review cadence:** every `90` days or on amendment, re-check official sources; update `SSC-KNW-006` through its lifecycle (`SSC-KNW-004`).

### Evidence
Applicability record, obligation-to-control matrix, counsel sign-off reference, official source URLs with check dates.

### Escalation
Commencement date within 90 days with unimplemented controls → `CLO` to Human CEO; conflicting obligations between jurisdictions → counsel + Human CEO.

### Approval
Entering a new jurisdiction or launching to its users: Human CEO + counsel (Tier 4).

### Recovery
On discovered non-compliance: pause the affected processing (`legal_hold` / feature disable), remediate, and assess notification via `RB-12`.

---

## RB-16 — Outreach Consent & Anti-Spam Compliance

### Trigger
Any proposed outbound campaign, sequence, list import, purchased list, SMS/voice outreach, or resumption of a paused campaign — including via Sellbird or any future outreach module.

### Owner
`A`: `CMO` · `V`: `CLO` (anti-spam/privacy), `CQO` (content accuracy) · Send/resume: Human (Tier 4, `SSC-GOV-002`).

### Procedure
1. **Source check:** every contact has a recorded source and lawful basis/consent appropriate to the recipient's jurisdiction; purchased or scraped lists require `CLO` review and Human CEO approval before import.
2. **Suppression:** apply global unsubscribe/suppression list, DND/NCPR preferences for India SMS/voice, and prior opt-outs **before** scheduling.
3. **Channel rules (from `SSC-KNW-006`):** India SMS/voice — DLT entity, header and template registration and DND enforcement (TRAI TCCCPR); US email — accurate headers/subject, postal address, ad disclosure, opt-out honoured within `10` business days (CAN-SPAM); EU/UK — lawful basis/consent per GDPR/ePrivacy/PECR as determined by `CLO`.
4. **Content review:** claims verified (`CQO`), no deceptive subject lines or fabricated statistics; Humanizer allowed but invariance-locked.
5. **Approval:** create an approval request bound to the campaign digest (audience definition, content, schedule, sending identity); Human approves in the Approval Center.
6. **Send through the side-effect ledger** with per-message idempotency keys; rate limits per channel.
7. **Monitor:** bounces, complaints, unsubscribes; process opt-outs immediately into suppression; pause automatically on complaint-rate threshold set by `CMO` + `CLO`.

### Evidence
Consent/source records, suppression snapshot hash, approval record, send ledger, opt-out processing log.

### Escalation
Complaint spike, regulator contact or misdirected send → pause campaign, `CLO` + Human CEO; possible personal-data breach → `RB-12`.

### Approval
Every live send, campaign activation/resumption and list purchase: Human (Tier 4).

### Recovery
Resume only with a new approval after root cause and suppression fixes are verified.
