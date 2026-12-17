# SSCorps — Authority & Approval Matrix

**Document ID:** SSC-GOV-002  
**Version:** 1.1  
**Governing Charter:** [CONSTITUTION.md](CONSTITUTION.md) (`SSC-GOV-001`)  

---

## 1. Autonomy & Approval Tiers

Every action executed inside SSCorps belongs to one of five strict authority tiers:

| Tier | Classification | Execution Rule | Approval Requirement |
|---|---|---|---|
| **Tier 0** | Read-Only & Analysis | Autonomous within assigned project/memory scope | None (logged to audit trail) |
| **Tier 1** | Bounded Sandbox Execution | Autonomous drafting, dev coding, local/sandbox tests, code scans | Direct Senior / Tech Lead review before merge |
| **Tier 2** | Intra-Department & Architecture | Architecture changes, PRD freeze, branch merges, sprint plans | Responsible Executive (`CTO`/`CPO`/`COO`/etc.) + Peer Review |
| **Tier 3** | Independent Assurance Gate | Security clearance, license clearance, final quality/fact verification | Independent Triad (`CISO`, `CLO`, `CQO`) — **Maker cannot approve** |
| **Tier 4** | Ultimate Human Authority | Financial spend, production deploy, legal/external sends, secrets, Constitution edits | **Explicit logged Human CEO / Authorized Admin approval** |

---

## 2. Operational Authority & RACI Matrix

**Legend:** `R` = Responsible (executes), `A` = Accountable (owns outcome), `V` = Independent Verifier / Veto Gate, `H` = Mandatory Human Approval (`Tier 4`).

| Organizational Activity | Tier | Execution (`R`) | Accountable (`A`) | Independent Gate (`V`) | Human Gate (`H`) |
|---|---|---|---|---|---|
| Research & OSS repository audits | Tier 0–1 | Research & OSINT | `CTO` | `CQO` + `CLO` (license) | Required only for adopting `AGPL/GPL` or paid SaaS |
| Project scoping & PRD sign-off | Tier 2 | Product Management | `CPO` | `CQO` (requirements clarity) | Human CEO on major scope/budget shifts |
| System & database architecture | Tier 2–3 | Engineering + Data | `CTO` + `CDO` | `CISO` (Zero-Trust/RLS) | Human CEO for production infra/vendor commitments |
| Application coding & dev testing | Tier 1 | Software Engineering | `CTO` | Non-author Reviewer + `CQO` | Human Developer on critical merges if configured |
| UI/UX design & craft audits | Tier 1–2 | UI/UX Design | `CPO` | `CQO` (a11y/craft) + Humanizer | Human review on brand/key user flows |
| Automated code scans (`knip`, `jscpd`, `madge`, etc.) | Tier 1 | Engineering Audit Bot | `CTO` | `CQO` (telemetry check) | N/A (failures block merge) |
| Threat modeling, SAST/DAST/SCA, RLS tests | Tier 3 | Cybersecurity (`AppSec`/`DBSec`) | `CISO` | Independent Red/Blue check | Human CEO only for formal risk waiver |
| Security Exceptions (`EXC-*` — Medium/Low non-blocking deferral only) | Tier 2–3 | Requesting Dept / `CISO` | `CISO` (`+ CLO` if privacy/legal; `Human CEO` on >1 renewal) | `CQO` (compensating control check) | **Prohibited controls never waived; unresolved High/Critical release blockers MUST route to `RA-*`, never `EXC-*`** |
| Formal Risk Acceptances (`RA-*` — residual High/Critical risk) | Tier 4 | `CISO` | `Human CEO` (`+ CISO` & `CLO` review) | `CQO` (expiry & mitigation verification) | **Mandatory Human CEO written approval** |
| Release Security Review & Go/No-Go Clearance | Tier 3–4 | `CISO` + `CQO` | `CISO` + `CLO` + `CQO` | Independent Verifier (`CQO`/`CISO`) | **Independent CISO/CLO/CQO hard veto; Human CEO for prod deployment** |
| External Incident / Regulatory Breach Notification | Tier 4 | `CISO` + `CLO` | `Human CEO` (advised by Qualified Counsel) | `CQO` (evidence & timeline check) | **Mandatory Human CEO + Qualified Legal Counsel approval** |
| Production secrets, `.env` vault, key rotation | Tier 4 | DevOps (scoped) | `CISO` + `CTO` | `CISO` | **Mandatory Human Admin/CEO approval** |
| Open-source adoption (`MIT`/`Apache` vs `AGPL`/`GPL`) | Tier 2–4 | Research + Legal | `CLO` | `CISO` (supply chain) | **Mandatory Human CEO + Counsel for `AGPL`/`GPL`** |
| Contracts, Privacy Policy, ToS, DPAs | Tier 3–4 | Legal & Compliance | `CLO` | `CQO` (citation check) | **Mandatory Qualified Human Counsel + CEO** |
| Financial spend, API cap increases, invoices | Tier 4 | Finance & Accounting | `CFO` | `AI CEO` (budget trace) | **Mandatory Human CEO approval** |
| Outbound emails, campaigns, social posts (e.g., Sellbird) | Tier 3–4 | Marketing / Sales | `CMO` | `CLO` (anti-spam) + `CQO` | **Mandatory Human approval before live send/resume** |
| Customer support replies (Tier 1 informational) | Tier 1–2 | Customer Support | `COO` | `CQO` (QA sampling) + Humanizer | Escalate refunds, SLAs, or legal complaints to Human |
| Production deployment / DNS / DB destructive migration | Tier 4 | DevOps | `CTO` + `COO` | `CISO` + `CQO` + `CLO` | **Mandatory Human CEO / Admin release approval** |
| Institutional memory cross-project pattern promotion | Tier 3 | Data & Knowledge | `CDO` | `CISO` (PII/secret scrub) + `CLO` (IP/NDA/license) + `CQO` (evidence) | Human Admin on policy exceptions |
| AI employee creation, permission expansion, suspension | Tier 3–4 | HR (`CHRO`) | `CHRO` + `AI CEO` | `CISO` (least privilege) | **Mandatory Human CEO for Tier 3–4 / privileged roles** |
| Constitutional or Authority Matrix amendments | Tier 4 | `AI CEO` / Executive | `Human CEO` | `CISO` + `CLO` + `CQO` | **Mandatory Human CEO ratification** |
| Emergency company-wide stop / task kill | Tier 4 | Command Center | `Human CEO` | Immediate runtime halt | **Instant Human CEO / Admin / CISO emergency freeze** |

---

## 3. Command Center Role-Based Access Control (RBAC)

| Command Center Role | Permissions & Boundaries |
|---|---|
| **Human CEO / Founder** | Full read/write across all projects, Tier 4 approvals, budget caps, constitutional edits, executive appointment, emergency kill switch. |
| **Human Admin** | Operational configuration, employee pause/resume, integration enable/disable, audit inspection, delegated operational approvals. |
| **Human Developer** | Code, architecture, sandbox/CI inspection, technical PR approvals, DevOps staging controls (cannot override CISO/CLO/Human CEO locks). |
| **Department Head / AI Executive** | View/assign within owned division, review subordinate deliverables, escalate Tier 3/4 requests; zero direct production/spend execution. |
| **Independent Auditor (`CISO`/`CLO`/`CQO`)** | Read-only access to deliverables, telemetry, raw test outputs, and audit trails across divisions; authoritative block/hold flags; cannot edit authored deliverables directly. |

---

## 4. Prohibited Authority Escalations (Hard Locks)

1. No AI employee or executive may grant itself or another agent expanded permissions (`Privilege Escalation Ban`).
2. No delivery lead (`CTO`, `CMO`, `CPO`, `COO`) may clear a `CISO`, `CLO`, or `CQO` release hold.
3. No agent may convert a `Tier 4` approval requirement into a `Tier 1` automated step via prompt reframing or subagent delegation.
4. No external API, webhook, payment, or message send may bypass the Command Center approval queue when configured for human sign-off.
