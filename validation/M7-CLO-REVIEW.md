# M7 Independent CLO Review — Licences and Legal

**Document ID:** SSC-VAL-P8-004  
**Date:** 2026-12-19  
**Subject:** commit `83f8ce7` on `feat/phase-5-9-mvp`, covering [SSC-VAL-P8-001](M7-MVP-EVALUATION-REPORT.md) and the tree behind it  
**Reviewer:** independent CLO auditor subagent with fresh context (not the maker)  
**Status:** `DRAFT PENDING QUALIFIED HUMAN LEGAL COUNSEL REVIEW`. Nothing here is approved. The `M7` decision is `Tier 4` and belongs to the Human CEO (`SSC-GOV-002`).  
**Verdict (reviewer's words):** "CLO: conditional — decide listed items first." The reviewer also says it "found no licence or legal issue that would justify a veto".

The report is condensed below without changing its findings. Method: read-only `git show`, `pnpm -s licences`, `pnpm licenses list [--prod]`, `pnpm why`, and `runtime/uv.lock`. Limit: the licence gate reads the installed working tree, which also contains uncommitted Phase 9 CLI work; that work was not covered. Licence texts cited: MPL-2.0 <https://www.mozilla.org/en-US/MPL/2.0/>, Apache-2.0 <https://www.apache.org/licenses/LICENSE-2.0>, MIT <https://opensource.org/license/mit>, AGPL-3.0 <https://www.gnu.org/licenses/agpl-3.0.html>, GDPR <https://eur-lex.europa.eu/eli/reg/2016/679/oj>, EU AI Act <https://eur-lex.europa.eu/eli/reg/2024/1689/oj>. The reviewer did not re-fetch these texts in this session; counsel must confirm the section references.

## Findings

| ID | Severity | Finding | Label |
|---|---|---|---|
| VER-P8-CLO-001 | Medium (blocks a "licence-clean" claim) | Three MPL-2.0 exceptions are `PENDING_CLO`: `lightningcss` ×2 (via `vite`, a dev dependency of the Command Center) and `postcss-values-parser` (via `madge`, root dev-only). None is in the production tree (`--prod` shows MIT, BSD-3-Clause and ISC only). None is modified, patched or vendored. Draft analysis: MPL duties (§3.1/§3.2) arise on distribution, and SSCorps does not distribute these files, so the duties are SUSPECTED not to be triggered. Recommended CLO decision: **ACCEPT with conditions** (a) dev/build use only and never in a published package's `dependencies`; (b) used unmodified; (c) never bundled into a distributed artifact; (d) re-reviewed if (a)–(c) change, or before the first public release. | CONFIRMED |
| VER-P8-CLO-002 | Info | No AGPL, GPL, LGPL, SSPL, BUSL or unknown licence. npm: 280 packages. Python: 22 (`uv.lock`), all on the allowlist. | CONFIRMED (working tree) |
| VER-P8-CLO-003 | Low | The gate misses the Python build backend (`hatchling`), the container image `pgvector/pgvector:pg17` (base OS layers include GPL packages; running it locally is SUSPECTED not to be redistribution), and platform binaries that are not installed on this machine. | CONFIRMED gap |
| VER-P8-CLO-004 | Info | Sellbird (AGPL-3.0) is not imported, bundled or linked; it is mentioned only in governance and research Markdown. | CONFIRMED |
| VER-P8-CLO-005 | High for Phase 9 (not an `M7` blocker) | There is no outbound licence: no `LICENSE` file, `"license": "UNLICENSED"` in `package.json`, and `LicenseRef-Proprietary` in `pyproject.toml` with no licence text. The repository is public, so visitors get no grant and inbound contribution terms are undefined. `"private": true` blocks an accidental publish and must stay until a `Tier 4` decision. | CONFIRMED |
| VER-P8-CLO-006 | Medium for Phase 9 | There is no third-party attribution file. Any bundled artifact (a Command Center `dist`, or a CLI bundle) needs one, because MIT, ISC and BSD require the notice to go with copies. Apache-2.0 §4(d) applies if Python dependencies are redistributed. | CONFIRMED absent; obligation SUSPECTED |
| VER-P8-CLO-007 | Medium for Phase 9 | Open before any npm publish: availability of the `sscorps` name and trademark position, DCO or CLA, the npm registry terms, counsel's view on authorship of AI-assisted code, and whether the published package contains the `rolldown`-built bundle. | CANNOT_VERIFY |
| VER-P8-CLO-008 | Medium | Privacy controls are designed but not built. There is no OpenTelemetry redaction. `memory.py` redacts only secret-like patterns, not personal data. The `privacy` schema (consent, subject keys, crypto-shredding) from `DATA-ARCHITECTURE.md` is not migrated. Because the audit and event tables are insert-only, an erasure request (GDPR Art. 17) could not be met for personal data written there. **Condition: no real personal data until these controls exist and counsel has reviewed them.** | CONFIRMED |
| VER-P8-CLO-009 | Low | No affirmative compliance claims were found. Keep describing Tier 4 approval, the audit trail and capability tokens as engineering controls, not as evidence of compliance. Statutory dates and penalty figures in `knowledge/LEGAL-KNOWLEDGE-GOVERNANCE.md` were not checked (CANNOT_VERIFY). That file's disclaimer differs from the exact string CLAUDE.md requires; fix by amendment. | CONFIRMED / CANNOT_VERIFY |

## Items for decision before `M7` goes to the Human CEO

1. **CLO office:** record the MPL-2.0 decision in `DEPENDENCY-REGISTER.md` §3. The reviewer recommends ACCEPT with conditions (a)–(d). The decision belongs to the CLO office, not to this auditor or the maker.
2. **Maker:** add VER-P8-CLO-008 to the known limits in SSC-VAL-P8-001 §5.
3. **Phase 9, before any publish (`Tier 4`, not authorised):** CLO-005, CLO-006 and CLO-007, and extend the gate per CLO-003. Keep `"private": true`.

## Maker response (not independently verified)

See [SSC-VAL-P8-001 §6](M7-MVP-EVALUATION-REPORT.md) for what the maker changed in response to this review.

*DRAFT PENDING QUALIFIED HUMAN LEGAL COUNSEL REVIEW. This is not legal advice.*
