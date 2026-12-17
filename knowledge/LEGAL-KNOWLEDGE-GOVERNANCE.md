# SSCorps — Jurisdiction-Indexed Legal Knowledge & Compliance Standard

**Document ID:** SSC-KNW-006  
**Version:** 1.0  
**Status:** Draft Framework Standard *(Pending Independent Review & Qualified Legal Counsel Verification)*  
**Owners:** `CLO` (Legal & Compliance Authority) · `CDO` (Retention & Schema Alignment) · `CISO` (Security & Breach Rules)  
**Parent Spec:** [KNOWLEDGE-ARCHITECTURE.md](../KNOWLEDGE-ARCHITECTURE.md) (`SSC-KNW-001` §15)  
**Critical Disclaimer:** *SSCorps legal knowledge objects and compliance templates organize primary statutory obligations and engineering checklists ONLY. **Documentation never constitutes formal legal advice or statutory compliance on its own.** Every production privacy notice, contract, DPA, cross-border transfer, and regulatory decision requires **`CLO` plus qualified human legal counsel** sign-off (`SSC-GOV-003` Policy 4.3, `SSC-SEC-006` §1.5).*

---

## 1. Purpose & Legal Knowledge Governance Rules

1. **Primary-Source Discipline:** Never assume statutory wording, commencement dates, penalty caps, or subordinate rules from memory. Every legal record cites the official statute, rule notification, issuing regulator/portal, enactment/commencement date, and **exact last-checked date**.
2. **Temporal & Staggered Commencement Tracking:** Track phased rule effective dates explicitly (`effective_from_utc` vs announced future enforcement milestones) so engineering builds toward upcoming statutory deadlines without misrepresenting future rules as currently enforceable (or vice versa).
3. **Human Counsel Escalation Matrix:** AI employees (`Legal & Compliance` dept) may research, structure drafts, and flag discrepancies (`CONFIRMED` statutory citation vs `CANNOT_VERIFY` interpretation), but may **never** issue final legal opinions, file regulatory disclosures, execute contracts, or waive compliance holds (`SSC-GOV-002`).
4. **Amendment, Repeal, Employment & Sector Coverage:** Legal registry entries monitor enacted amendments, phased commencements, and statutory repeals via scheduled `recheck_interval_days` jobs; adjacent project domains (Employment vs Independent Contractor classification & IP assignment; Sector regimes including PCI-DSS/RBI Fintech, HIPAA/ABDM Healthcare, and Minor/EdTech safeguards) attach as extensible jurisdiction modules under `CLO` + Human Counsel oversight.

---

## 2. India-First Compliance Registry *(Verified `2026-12-17`)*

| Legal Instrument | Official Authority | Verified Legislative / Commencement Timeline | Mandatory SSCorps Engineering & Ops Obligations | Owning Depts & Human Gate |
|---|---|---|---|---|
| **Digital Personal Data Protection Act, 2023 (`No. 22 of 2023`)** & **DPDP Rules, 2025 (`G.S.R. 846(E)`)** | Ministry of Electronics & IT (`MeitY`) · `https://www.meity.gov.in` | **Act enacted:** `2023-08-11`. **Rules notified:** `2025-11-13` (`G.S.R. 846(E)`). **Staggered commencement (`Rule 1`):** Phase 1 (`Rules 1, 2, 17–21` — definitions & Data Protection Board setup) effective **`2025-11-13`**; Phase 2 (`Rule 4` — Consent Managers) effective **`2026-11-13`**; Phase 3 (`Rules 3, 5–16, 22, 23` — notice, security safeguards, children `<18` verifiable parental consent, Data Principal rights, erasure, `72`-hour DPBI/user breach notice) effective **`2027-05-13`**. | Clear itemized notice before/at consent (`Rule 3`); immutable Consent Artifacts; security safeguards (access controls, encryption, monitoring, backups); Data Principal access/correction/erasure workflows + Deletion Tombstones; underage (`<18`) parental verification gate when onboarding minors; synchronized `72h` DPDP breach notice readiness ahead of May 2027 enforcement. | `CLO` + `CDO` + `CISO` + **Qualified India Legal Counsel** |
| **CERT-In Cyber Security Directions (under IT Act 2000 §70B(6))** | `CERT-In` (`MeitY`) · `https://www.cert-in.org.in` | Issued `2022-04-28`; active. | Report covered cyber incidents within **`6 hours`** of noticing/notification; maintain rolling **`180-day` ICT system logs** inside Indian jurisdiction; synchronize infrastructure clocks to `NIC`/`NPL` `NTP` servers; appoint designated `CERT-In` PoC. *(Separate parallel track from DPDP `72h` reporting!)* | `CISO` + `CLO` + `COO` + **Human CEO** (external report) |
| **Information Technology Act, 2000 (`§43A` Transition / `IT Rules`)** | `MeitY` / Official Gazette | IT Act `2000` active (`§79` intermediary rules etc.); note DPDP Act 2023 explicitly provides for **repeal of §43A** (legacy `SPDI Rules 2011` transition context — confirm exact active date alongside Counsel during transition). | Preserve intermediary due-diligence & takedown workflows where hosting third-party/UGC platforms; confirm active statutory baseline with India counsel. | `CLO` + **Qualified India Counsel** |
| **Consumer Protection Act, 2019**, **E-Commerce Rules, 2020** & **CCPA Dark Patterns Guidelines, 2023** | Dept. of Consumer Affairs / `CCPA` · `https://consumeraffairs.gov.in` | Act `2019`; E-Commerce Rules `2020`; Dark Patterns Guidelines `2023`. | Ban dark patterns (false urgency, confirm-shaming, basket sneaking, drip pricing, subscription traps) in UI/checkout flows; mandatory grievance officer & seller/refund disclosures on commercial apps. | `CPO` + `CMO` + `CLO` |
| **TRAI TCCCPR, 2018 (Commercial Communication / DND / DLT)** | Telecom Regulatory Authority of India (`TRAI`) · `https://trai.gov.in` | `2018` + subsequent enforcement amendments. | SMS/voice commercial outreach in India requires DLT Principal Entity/header/template registration, explicit verifiable consent acquisition, and immediate `DND`/`NCPR` preference enforcement. | `CMO` + `CLO` |

---

## 3. International Jurisdiction Profiles *(Verified `2026-12-17`)*

| Region | Key Primary Instruments | Key Operative Requirements | Source URL | Counsel Gate |
|---|---|---|---|---|
| **European Union (`EU/EEA`)** | **GDPR (`Reg. (EU) 2016/679`)** · **ePrivacy Directive (`2002/58/EC`)** · **EU AI Act (`Reg. (EU) 2024/1689`)** | Lawful basis before processing (`Art. 6`); opt-in consent for non-essential cookies/trackers; Data Processing Agreements (`Art. 28`); `72`-hour supervisory breach alert; full `Art. 15–22` DSAR + cross-border safeguards (`SCCs`/adequacy); **EU AI Act** risk-classification & transparency duties alongside GDPR. | https://eur-lex.europa.eu | `CLO` + **EU Counsel** |
| **United Kingdom (`UK`)** | **UK GDPR** · **Data Protection Act 2018** · **Data (Use and Access) Act 2025 (`DUAA`)** · **PECR** | `DUAA 2025` (enacted `2025`, phased `2026` rollout under **ICO**) requires formal internal data-protection complaint handling procedures with **`30`-day acknowledgment** (effective **`19 June 2026`**), updates ADM transparency safeguards, refines low-risk cookie exemptions, and aligns PECR direct-marketing/cookie fine ceilings up to UK GDPR levels (`£17.5M` / `4%` global turnover). | https://ico.org.uk | `CLO` + **UK Counsel** |
| **United States (`Federal & CA`)** | **California CCPA/CPRA** (`Cal. Civ. Code § 1798.100 et seq.`) · **FTC CAN-SPAM Act** · **FTC COPPA Rule (2025 Amendments)** · **FTC Act §5** | **CCPA/CPRA:** At/before-collection notices (`§1798.100`), "Do Not Sell/Share" opt-out signals, sensitive-data limits (`CPPA`). **CAN-SPAM:** Accurate headers/subjects, physical postal address, ad disclosure, `10`-business-day opt-out fulfillment. **COPPA (`2025` Amendments — full compliance deadline `22 April 2026`, now active):** Strict verifiable parental consent (`<13`), written retention/security program, behavioral ad bans (`$53,088` civil penalty per violation). | https://cppa.ca.gov · https://www.ftc.gov | `CLO` + **US Counsel** |

> **Source Citation Rule:** Root portal URLs (`https://www.meity.gov.in`, `https://eur-lex.europa.eu`, `https://ico.org.uk`, etc.) denote authoritative publisher domains only; every indexed `legal_instrument` record MUST store the exact statutory/gazette deep permalink in `official_primary_source_url` (`SSC-KNW-002` §3.1–§3.2) alongside `content_sha256`.

---

## 4. Twelve Reusable Jurisdiction-Aware Legal Template Blueprints

Every client project selects applicable templates **strictly as internal working drafts** (`status: DRAFT PENDING HUMAN LEGAL COUNSEL REVIEW`):

1. **Privacy Policy Draft:** Discloses entity identity, collected fields, processing purposes, legal bases/consent, sub-processors (hosting/LLM/analytics), cross-border transfers, retention, grievance contact, and regional rights notices.
2. **Terms of Service Draft:** Covers acceptable use, IP ownership, AI-output liability boundaries, billing/refunds, suspension/termination, dispute resolution, and disclaimers.
3. **Cookie & Tracking Notice Blueprint:** Categorizes strictly necessary vs analytics/marketing tags, enforces pre-consent script blocking (`EU`/`UK`), honors opt-out preferences (`CPRA`/`DUAA`), and excludes password/payment masks.
4. **Data Processing Agreement (`DPA`) Checklist & Outline:** Defines Controller/Processor roles, technical safeguards (`SSC-SEC-000`–`010`), sub-processor change notice, `72h`/`6h` incident assistance, and post-termination deletion/return.
5. **Itemized Consent Notice Template:** Plain-language notice (`DPDP Rule 3` aligned), granular opt-in toggles (no pre-ticked boxes), withdrawal link parity, and `Consent Artifact` logging contract.
6. **Data Subject Access / Erasure (`DSAR`) Workflow SOP:** Identity verification gate (`never expose Tenant B data`), `<= 30`-day (or stricter local statutory) SLA tracker, JSON/CSV export bundle, and cascade erasure + `Deletion Tombstone Log` hook (`SSC-SEC-006`).
7. **Data Retention & Deletion Schedule:** Maps logs (`CERT-In` `180d` where applicable), sessions, analytics, `Mem0` semantic facts, checkpoints, files, and PITR backups cleanly to automatic purge windows.
8. **Third-Party Vendor & LLM Sub-Processor Due Diligence Template:** Evaluates SOC 2 / ISO 27001 evidence, LLM Zero-Data-Retention / non-training settings (`SEC-AI-12`), DPA terms, regional residency, and breach SLA commitments.
9. **Open-Source IP & License Review Worksheet (`SSC-RES-002` Aligned):** Audits dependency trees, distinguishes OSI permissive (`MIT`/`Apache`/`BSD`) vs `CC-BY-SA`/`LGPL` boundaries vs `AGPL`/`GPL`/`PolyForm` blocks (`Sellbird` local-only gate).
10. **Confidentiality / Mutual NDA Review Checklist:** Protects client source code, business plans, AI training/context isolation rules (`L4` never enters `L5`), exception clauses, and return/destruction obligations.
11. **Commercial Proposal & SOW Review Gate:** Separates binding deliverables from estimates, enforces `Tier 4` pricing/CEO sign-off, verifies assumption/acceptance criteria, and blocks unlicensed or misleading promises (`Humanizer` invariance locked).
12. **Outreach Compliance Review (`Marketing/Sales`):** Enforces pre-send verification across `DPDP`, `TRAI DND/DLT` (India SMS/voice), `GDPR`/`PECR`, `CAN-SPAM`, suppression lists, and mandatory `Tier 4` Human approval before launching `Sellbird` or email campaigns.
