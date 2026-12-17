# SSCorps — AI & Agent Security Checklist

**Document ID:** SSC-SEC-CHK-002  
**Version:** 1.0  
**Scope:** Conditional mandatory controls for any project incorporating LLMs, autonomous agents, RAG/vector stores, persistent AI memory, or MCP tool integrations.  
**Governing Standard:** [AI-AGENT-SECURITY-STANDARD.md](../AI-AGENT-SECURITY-STANDARD.md) (`SSC-SEC-005`).  
**Attribution:** Informed by OWASP Top 10 for LLM Applications (2025), Phase 1 primary CVE/GHSA audits (`SSC-RES-001` §3), and Mayank Shah's *Pre-Launch Security Audit v2.0* AI checks.  

---

## AI & Agent Security Controls

| Control ID | Requirement | Expected Evidence | Severity | Reviewer | Verification Method | Applicability |
|---|---|---|---|---|---|---|
| `SEC-AI-01` | Per-user/per-tenant quotas, token limits, max input/output bounds, recursion depth caps, and provider spending caps enforced server-side | Quota middleware, recursion-cap config, and provider budget-cap confirmation (`CANNOT_VERIFY` if console-only) | Critical | `AISec` + `CFO` | Code Inspection + Human Live Check | Conditional: Apps using LLMs / AI |
| `SEC-AI-02` | All non-admin text (user prompts, web scrapes, uploaded docs, repo comments, tool responses) isolated as untrusted data; tools restricted to least-privilege scope for active user/tenant | Prompt framing, tool permission registry, and adversarial prompt-injection test output | Critical | `AISec` | Code Inspection + Adversarial Test | Conditional: Apps using LLMs / AI |
| `SEC-AI-03` | Raw LLM output escaped before UI rendering and never passed directly to `eval`, shell execution, SQL strings, or dynamic file paths | Output sanitizer + tool parameter schema validators verified | Critical | `AISec` + `AppSec` | Code Inspection + SAST | Conditional: Apps using LLMs / AI |
| `SEC-AI-04` | System prompts, skill instructions, and few-shot examples contain zero API keys, DB strings, internal URLs, or cross-tenant confidential data | Prompt template scan confirms zero secrets/internal endpoints | Critical | `AISec` | Automated Scan + Code Inspection | Conditional: Apps using LLMs / AI |
| `SEC-AI-05` | Vector indexes, RAG stores, conversational memory (`pgvector`/`Mem0`), and checkpoints enforce strict tenant/user isolation without delimiter/prefix collisions (`CVE-2026-116575` / `CVE-2026-71433`) | Schema/RLS rules + two-account RAG/memory isolation test passes | Critical | `AISec` + `DBSec` | Code Inspection + Two-Account Test | Conditional: AI memory / RAG apps |
| `SEC-AI-06` | Untrusted user/external content undergoes provenance tagging and injection filtering prior to long-term/procedural memory persistence (anti-memory poisoning) | Memory write pipeline & sanitization gate inspected | High | `AISec` | Code Inspection + Negative Test | Conditional: Persistent AI memory |
| `SEC-AI-07` | Checkpoints and inter-agent messages serialize exclusively via strict JSON/Pydantic/Zod schemas (zero `pickle` or arbitrary class deserialization — `CVE-2025-68664`) | Serializer module inspection + static search confirms zero `pickle`/`yaml.load` | Critical | `AISec` + `AppSec` | Code Inspection + SAST | Conditional: Checkpointed / multi-agent systems |
| `SEC-AI-08` | Untrusted agent code execution runs strictly inside isolated sandboxes (`gVisor`/`Kata`/container) with egress blocking RFC1918 & `169.254.169.254`, failing closed (never host fallback — `CVE-2026-2275`) | Sandbox config + `ClusterNetworkPolicy` + failure-mode test verifying fail-closed behavior | Critical | `AISec` + `InfraSec` | Config Audit + Negative Sandbox Test | Conditional: Code-executing agents |
| `SEC-AI-09` | MCP servers/clients enforce per-session isolated transports (`CVE-2026-111770`), `127.0.0.1` local bind, strict OAuth audience validation (`CVE-2026-104850`), no cross-origin credential redirects, and blocked external `$ref` schema fetches | MCP transport/auth config & SDK pinned version verified (`>=2.5.0` TS / `>=2.3.0` Py) | High | `AISec` + `InfraSec` | Code Inspection + Dependency Audit | Conditional: MCP integrations |
| `SEC-AI-10` | High-impact AI actions (`Tier 4`: spend, live emails/social posts, production deploys, secret edits, deletions) require explicit authenticated human approval bound to action payload (`idempotency_key`) | Approval queue gate & audit-log entry verified; zero bypass paths | Critical | `CISO` + `CQO` | Code Inspection + Integration Test | Conditional: Action-taking agents |
| `SEC-AI-11` | Agent identity/role claims cannot be spoofed across multi-agent messages; maker agents cannot self-approve deliverables (`SSC-HR-001`) | Orchestrator role-enforcement check + distinct verifier instance verification | High | `CQO` + `AISec` | Architecture & Code Inspection | Conditional: Multi-agent workflows |
| `SEC-AI-12` | External LLM gateways enforce non-training / Zero-Data-Retention (`ZDR`) config, strip unneeded PII prior to inference, pin allowed regions, and treat multimodal inputs (images/audio/PDFs) as untrusted prompt surfaces | LLM gateway config + PII redactor + multimodal upload pipeline inspected | High | `AISec` + `CLO` | Code Inspection + Config Audit | Conditional: External LLM APIs / Multimodal |
