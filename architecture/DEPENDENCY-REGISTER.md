# SSCorps — Dependency & Licence Register

**Document ID:** SSC-ARC-006  
**Version:** 1.0  
**Date:** 2026-12-18  
**Status:** Maker draft — pending senior review, independent verification and assurance gate (Phase 5 / `M4`, not approved). §3 exceptions accepted by `CLO` on 2026-12-19 (`SSC-VAL-P9-002` D5).  
**Enforced by:** `pnpm licences` ([tools/check-licences.mjs](../tools/check-licences.mjs)), run in CI on every pull request.

This register applies the licence rules of the open-source research ([SSC-RES-001](../research/README.md)) to the code dependencies that Phase 5 introduces. Every direct dependency was checked against registry metadata (`npm view <pkg> license`, PyPI JSON API) on 2026-12-18 before installation. Versions are pinned exactly.

## 1. Policy

- **Allowed without review:** MIT, MIT-0, ISC, Apache-2.0, BSD-2-Clause, BSD-3-Clause, 0BSD, BlueOak-1.0.0, CC0-1.0, CC-BY-4.0, Python-2.0, PSF-2.0, Unlicense, Zlib.
- **Needs a recorded `CLO` exception:** weak copyleft (MPL-2.0, EPL, LGPL), any unknown or custom licence.
- **Rejected:** GPL, AGPL, SSPL, BUSL and other source-available licences in anything SSCorps ships. Sellbird (`AGPL-3.0`) remains an isolated local operator tool under its own `CLO` + `Tier 4` gate (CLAUDE.md).
- A new dependency needs: a reason no existing dependency or the standard library covers it, a licence check, an exact version pin, and an entry here in the same commit.

## 2. Direct dependencies

### 2.1 npm (TypeScript)

| Package | Version | Licence | Where | Why |
|---|---|---|---|---|
| `ajv` | 8.20.0 | MIT | contracts | Validates messages against the shared JSON Schemas |
| `ajv-formats` | 3.0.1 | MIT | contracts | `uuid` / `date-time` formats for ajv |
| `pg` | 8.23.1 | MIT | db | PostgreSQL client |
| `react`, `react-dom` | 19.3.1 | MIT | command-center | Command Center UI (ADR-ARC-001) |
| `vite` | 8.4.4 | MIT | command-center (dev) | Dev server and build |
| `@vitejs/plugin-react` | 6.3.1 | MIT | command-center (dev) | React support for Vite |
| `typescript` | 6.0.3 | Apache-2.0 | dev | Type checking. Pinned to 6.0 because `typescript-eslint` 8.76 supports `<6.1` |
| `eslint`, `@eslint/js` | 10.17.0, 10.0.1 | MIT | dev | Lint gate |
| `typescript-eslint` | 8.76.0 | MIT | dev | TypeScript lint rules |
| `vitest` | 5.1.2 | MIT | dev | Test runner |
| `knip` | 6.56.2 | ISC | dev | Unused files, exports and dependencies gate |
| `jscpd` | 5.4.4 | MIT | dev | Duplication gate |
| `madge` | 8.0.0 | MIT | dev | Circular-import gate |
| `@types/node`, `@types/pg`, `@types/react`, `@types/react-dom` | pinned | MIT | dev | Type definitions |

The control plane HTTP layer uses `node:http` and capability tokens use `node:crypto`; no web framework or JWT library is added.

### 2.2 Python (runtime)

| Package | Version | Licence | Why |
|---|---|---|---|
| `pydantic` | 2.14.4 | MIT | Models generated from the shared JSON Schemas (`sscorps_runtime/generated.py`, ADR-ARC-014) |
| `anthropic` | 2.23.0 | MIT | Claude Messages API client for the gateway's real provider (D6, `SSC-VAL-P9-002`); used only in the gateway process, switched off unless a key is in the secret store. Its transitive packages (`httpx2`, `anyio`, `jiter`, `distro`, `sniffio`, etc.) are all on the allowlist (`pnpm licences`). |
| `pg8000` | 1.31.8 | BSD-3-Clause | Pure-Python PostgreSQL driver for the worker, gateway and verifier (Phase 6) |
| `jsonschema` | 4.26.0 | MIT | Validates messages against the same JSON Schemas as TypeScript |
| `pytest` (dev) | 9.2.0 | MIT | Tests |
| `ruff` (dev) | 0.17.8 | MIT | Lint gate |
| `hatchling` (build) | 1.33.0 | MIT | Build backend |

### 2.3 CI-only tools (not installed into the repo)

| Tool | Version | Licence | Use |
|---|---|---|---|
| `pip-audit` | 2.10.1 | Apache-2.0 | Python vulnerability audit, run with `uvx` |
| `actions/checkout`, `actions/setup-node`, `pnpm/action-setup`, `astral-sh/setup-uv` | pinned by commit SHA | MIT | CI setup |
| `pgvector/pgvector:pg17` image | 17 | PostgreSQL Licence + pgvector PostgreSQL Licence | Local and CI database |

## 3. Exceptions (accepted by `CLO`, 2026-12-19)

`CLO` decision (`SSC-VAL-P9-002` D5, made by the Human CEO acting as `CLO`): both exceptions are accepted for use unmodified, at build time or dev time only, never shipped. Any change to that use (modification, bundling into a shipped artifact) needs a new `CLO` decision. This is not advice from qualified legal counsel.

| Package | Licence | Pulled in by | Use | Maker assessment |
|---|---|---|---|---|
| `lightningcss` and every platform binary `lightningcss-*` (e.g. `-win32-x64-msvc`, `-linux-x64-gnu`) | MPL-2.0 | `vite` | Build-time CSS processing | Used unmodified, build-time only, not shipped inside SSCorps artifacts. MPL-2.0 obligations attach to modified MPL files only. |
| `postcss-values-parser` | MPL-2.0 | `madge` | Dev-time circular-import scan | Used unmodified, dev-time only, never shipped. |

### 3.1 Pending `CLO` decision (VER-P8-CLO-003, 2026-12-19)

The gate now also checks the Python build backend (`[build-system].requires`, resolved in an isolated environment) and every container image the repository runs (`deploy/compose.yaml`, `.github/workflows/ci.yml`). An image missing from the gate's register fails the gate. These items have **no** `CLO` decision, so the gate reports `CONDITIONAL`:

| Item | Licence (as declared upstream) | Pulled in by | Use | Maker assessment |
|---|---|---|---|---|
| `pathspec` 1.1.1 | MPL-2.0 | `hatchling` 1.33.0 (MIT), the runtime's build backend | Build-time only | Used unmodified to build the runtime wheel; not shipped inside it. |
| `pgvector/pgvector:pg17` (pinned by digest) | PostgreSQL License (PostgreSQL, pgvector); Debian base layers include GPL-licensed packages | `deploy/compose.yaml`, CI service | Local and CI database | Pulled and run, never redistributed. Whether running it is redistribution is SUSPECTED not to be, and needs `CLO`. |
| `quay.io/keycloak/keycloak:26.4` | Apache-2.0 (Keycloak); Red Hat UBI base layers | `deploy/compose.yaml` (opt-in `oidc` profile, D8) | Local identity provider | Pulled and run, never redistributed. Pin by digest after first use. |

Each exception is bound to its package-name prefix **and** to MPL-2.0 exactly, so it can never cover a different licence. While any exception is pending (`PENDING_CLO`), the gate reports **`CONDITIONAL`**, not `PASS`: CI can run, but the licence position is not cleared, and no milestone that relies on these packages can be put forward as licence-clean until `CLO` records a decision. A maker cannot clear a `CLO` decision: if `CLO` rejects an exception, remove it from the gate. The build will then fail until the dependency is replaced (for example, a Vite configuration without `lightningcss`, or a different cycle checker).

## 4. Transitive totals (2026-12-18)

The licence gate checked 302 third-party packages: 280 npm (MIT 226, ISC 17, Apache-2.0 14, BSD-2-Clause 10, BSD-3-Clause 6, BlueOak-1.0.0 3, MPL-2.0 3 (§3), one dual-licensed `BSD-2-Clause OR MIT OR Apache-2.0`) and 22 Python, all allowlisted. `pnpm audit` and `pip-audit` reported no known vulnerabilities on 2026-12-18.
