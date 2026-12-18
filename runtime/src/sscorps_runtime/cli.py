"""Entry points for the three process roles. Each role runs with its own workload identity and DB role."""

from __future__ import annotations

import sys


def _not_ready(role: str) -> int:
    print(f"sscorps-{role}: process role scaffolded in Phase 5; implemented in Phase 6.", file=sys.stderr)
    return 2


def worker_main() -> int:
    return _not_ready("worker")


def gateway_main() -> int:
    return _not_ready("gateway")


def verifier_main() -> int:
    return _not_ready("verifier")
