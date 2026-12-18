# Evaluations

**Document ID:** SSC-EVL-001  
**Version:** 1.0  
**Date:** 2026-12-18  
**Status:** Maker draft — pending senior review, independent verification and assurance gate (Phase 5 / `M4`, not approved)

Evaluation suites measure SSCorps behaviour rather than code correctness: hallucination rate against claim maps, checkpoint-recovery success, permission-boundary refusals, cost per task and latency. Unit and integration tests stay beside the code they test (`*.test.ts`, `runtime/tests`).

Each suite is a folder `evals/<suite>/` with a dataset, a runner and a thresholds file. Results are written as evidence files with a run ID; a suite never marks itself passed — thresholds are compared by the runner and the report is reviewed independently ([MASTER-EXECUTION-PLAN.md](../MASTER-EXECUTION-PLAN.md) Phase 8).

Phase 5 creates the structure only; suites arrive in Phase 8.
