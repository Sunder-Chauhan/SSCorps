# Phase 1 Audit Cards — Category 2: Memory & Persistence

**Audit Date:** 2026-12-17  
**Scope:** Long-term semantic/episodic memory, vector indexing, durable task checkpoints, idempotency, and crash recovery.  
**Decision Taxonomy:** `REUSE` | `ADAPT` | `BUILD` | `REJECT`  

---

## 1. `mem0ai/mem0`

1. **Repository & Docs:** https://github.com/mem0ai/mem0
2. **Owner & Release History:** `mem0ai` (Organization) · Created `2023-06-20` · Releases `Python SDK v2.2.1` & `Node SDK v3.3.1` (`2026-09-25`).
3. **Maintenance & Bus Factor:** Very active (`pushed_at: 2026-12-16`, `70,611` stars, `8,456` forks, `1,204` open issues).
4. **Architecture & Stack:** Python (`>=3.10`) and TypeScript SDK + optional self-hosted server extracting, deduplicating, updating, and retrieving semantic/episodic facts scoped by `user_id`, `agent_id`, or `run_id` across 20+ vector/graph stores (`pgvector`, Qdrant, Redis, Neo4j, etc.).
5. **Core Features & Limitations:**
   - Automatic LLM-assisted fact extraction and superseding conflict resolution.
   - *Limitation:* Mem0 is a **semantic/episodic fact store**, NOT a deterministic ACID workflow state machine or execution checkpointer—it cannot replace PostgreSQL task state/idempotency logs.
   - *Privacy/Telemetry Caution:* Core `pyproject.toml` lists **`posthog>=7.14.0`** in default `dependencies` alongside `qdrant-client>=1.12.0`—outbound telemetry must be explicitly disabled/firewalled.
6. **Code Quality & Tests:** Dual Python + TS packages (`Makefile`, active resource cleanup fixes such as `Memory.close()` `#8333`).
7. **Dependencies:** Core requires `qdrant-client>=1.12.0`, `pydantic>=2.7.3`, `openai>=1.90.0`, `httpx>=0.28.0`, `posthog>=7.14.0`, `pytz`, `sqlalchemy>=2.0.31`, `protobuf`. Optional `vector-stores` includes `psycopg>=3.2.8` / `vecs`.
8. **License & Commercial Terms:**
   - *Source Code:* **Apache License 2.0** (`LICENSE` verified).
   - *Hosted Service:* Managed Mem0 Platform cloud API is proprietary SaaS with commercial pricing/data-residency terms.
   - *Commercial Integration:* Permissive Apache-2.0 for self-hosted/library use; isolate behind SSCorps's `MemoryAdapter` so semantic backends remain swappable.
9. **Security Advisories & CVEs (Primary Verified via MITRE CVE & GitHub Advisories):**
   - `SECURITY.md` present.
   - **Verified Repo Advisory (`mem0ai/mem0` GHSA / MITRE):**
     - `GHSA-5324-3w58-qpp2` / `CVE-2026-116575` (Medium, `2026-10-20`): Cross-tenant conversation leak via unescaped `&`/`=` delimiter collision in `_build_session_scope()` (`< Python 2.0.18`, `< TS 3.1.6`).
   - **Verified CVEs (MITRE CVE):**
     - `CVE-2026-59706`: Unauthenticated config API exposure (plaintext LLM API keys) and SSRF via attacker-controlled `ollama_base_url`.
     - `CVE-2026-49948` (`<= 0.2.8`, fixed `ae7f406`): Missing authorization on self-hosted `POST /configure` endpoint.
   - *Note:* Commit `2026-11-27` referenced `zod CVE-2023-54404`, which MITRE lists as `state=REJECTED` (omitted as an active vulnerability).
   - *Threat Pattern:* Susceptible to memory poisoning if untrusted prompts/docs are written straight into long-term memory without provenance validation.
10. **Issues & Community:** `1,204` open issues; active adoption and patching.
11. **Historical Evolution:** Evolved from `Embedchain` (`2023`) into `mem0` multi-SDK memory platform (`v1.x` -> `v2.2.1` Python / `v3.3.1` Node `2026`). *(Verified via repo history.)*
12. **SSCorps Decision: `ADAPT`** *(Bounded Semantic Layer Only)* — *Adapt behind SSCorps's `MemoryAdapter` (backed by `pgvector` rather than separate vector SaaS), strictly enforcing UUID tenant/project partitioning, disabling `posthog` telemetry, blocking self-hosted `/configure` surfaces, and gating memory writes via provenance/sanitization checks.*

---

## 2. `pgvector/pgvector`

1. **Repository & Docs:** https://github.com/pgvector/pgvector
2. **Owner & Release History:** `pgvector` (Organization) · Created `2021-04-20` · Release `v1.0.0` (`2026-12-08`).
3. **Maintenance & Bus Factor:** Highly disciplined (`pushed_at: 2026-12-16`, `24,047` stars, `1,443` forks, only `11` open issues).
4. **Architecture & Stack:** Native C extension for PostgreSQL supporting `HNSW`, `IVFFlat`, `halfvec`, `sparsevec`, and `bit` similarity search inside standard ACID transactions alongside relational tables and Row Level Security (`RLS`).
5. **Core Features & Limitations:**
   - Keeps structured task checkpoints, audit trails, tenant `RLS` policies, and semantic vectors inside **one database engine**—eliminating dual-write drift between relational DBs and external vector stores.
   - *Limitation:* Extreme multi-billion-vector search clusters are better served by dedicated engines—beyond SSCorps's per-tenant operational scale.
6. **Code Quality & Tests:** Minimalist C codebase (`Makefile`, regression CI), `v1.0.0` stability milestone (`2026-12-08`).
7. **Dependencies:** PostgreSQL server runtime only; zero third-party runtime dependency tree.
8. **License & Commercial Terms:**
   - *Source Code:* **PostgreSQL License** (`LICENSE` verified — OSI-approved permissive license).
   - *Hosted Service:* Standard extension supported by self-hosted Postgres, RDS, Cloud SQL, Neon, and Supabase.
   - *Commercial Integration:* Unrestricted commercial reuse.
9. **Security Advisories & CVEs:** No standalone `SECURITY.md` (no separate network daemon; operates inside PostgreSQL's authentication, privilege, and `RLS` perimeter).
10. **Issues & Community:** `11` open issues, `24k+` stars — industry standard.
11. **Historical Evolution:** Matured steadily (`2021` -> HNSW `v0.5` -> `halfvec`/`sparsevec` `v0.7` -> `v1.0.0` `2026-12-08`). *(Verified via releases.)*
12. **SSCorps Decision: `REUSE`** — *Primary semantic vector engine on PostgreSQL behind SSCorps's database-agnostic `MemoryAdapter`.*

---

## 3. Architectural Pattern Audit: Durable Checkpointing & Event Sourcing *(Non-Repo Pattern Assessment)*

- **Evaluated Approach:** Adapting `langgraph-checkpoint-postgres` (`MIT`, `3.3.0`) schema concepts vs. building SSCorps's native **PostgreSQL Durable Checkpoint, Idempotency & Event-Log Engine**.
- **Findings:**
  1. SSCorps requires cross-department task graphs, `Tier 4` human-approval suspension, strict `idempotency_key` enforcement across external side effects, immutable audit trails, and independent verifier linkage (`maker` != `verifier`).
  2. Primary-source CVEs demonstrate that naive checkpointing fails via unsafe deserialization (`CVE-2025-68664`), dynamic SQL filter keys (`CVE-2025-67644`), and prefix boundary leaks (`GHSA-47pj-3jcm-6whg` / `CVE-2026-71433`).
- **SSCorps Decision: `BUILD`** *(on `REUSE`d PostgreSQL + `ADAPT`ed LangGraph checkpoint semantics)* — *Build SSCorps's native Institutional Memory & State Recovery Engine using PostgreSQL ACID tables, strict Pydantic/Zod JSON schemas (no `pickle`), parameterized `UUID` tenant/project `RLS` boundaries, and idempotency keys.*
