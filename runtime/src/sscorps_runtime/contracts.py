"""Shared contracts loaded from packages/contracts/schemas (single source, ADR-ARC-014).

Mirror of packages/contracts/src/index.ts; runtime/tests/test_contracts.py checks parity.
"""

from __future__ import annotations

import json
from functools import cache
from pathlib import Path
from typing import Any, Literal

from jsonschema import Draft202012Validator, FormatChecker

Actor = Literal["system", "human", "ai"]
MAX_TOKEN_TTL_SECONDS = 900


def _schema_dir() -> Path:
    """Schemas bundled in the wheel (sscorps_runtime/schemas) or, in a checkout, packages/contracts/schemas."""
    bundled = Path(__file__).resolve().parent / "schemas"
    if bundled.is_dir():
        return bundled
    for parent in Path(__file__).resolve().parents:
        candidate = parent / "packages" / "contracts" / "schemas"
        if candidate.is_dir():
            return candidate
    raise FileNotFoundError("contract schemas not found")


@cache
def _load(name: str) -> dict[str, Any]:
    return json.loads((_schema_dir() / name).read_text(encoding="utf-8"))


def state_machine() -> dict[str, Any]:
    return _load("task-state-machine.json")


def error_codes() -> dict[str, str]:
    return _load("error-codes.json")["codes"]


@cache
def _validator(name: str) -> Draft202012Validator:
    return Draft202012Validator(_load(name), format_checker=FormatChecker())


def _errors(name: str, value: dict[str, Any]) -> list[str]:
    found = _validator(name).iter_errors(value)
    return [f"{'/'.join(map(str, e.absolute_path)) or '/'} {e.message}" for e in found]


def check_envelope(message: dict[str, Any]) -> list[str]:
    """Return validation errors for a message envelope (empty list when valid)."""
    return _errors("envelope.schema.json", message)


def check_token_claims(claims: dict[str, Any]) -> list[str]:
    errors = _errors("capability-token.schema.json", claims)
    if not errors:
        ttl = claims["exp"] - claims["iat"]
        if ttl <= 0 or ttl > MAX_TOKEN_TTL_SECONDS:
            errors.append(f"/exp must be within {MAX_TOKEN_TTL_SECONDS}s after iat")
    return errors


def allowed_transition(from_state: str, to_state: str, actor: Actor, paused_by_kind: str | None = None) -> bool:
    """Mirror of the TypeScript allowedTransition (SSC-ARC-001 §11.2)."""
    sm = state_machine()
    if from_state in sm["terminal"]:
        return False
    if to_state == "ON_HOLD" and from_state != "ON_HOLD":
        return True
    if to_state == "CANCELLED":
        return True
    if from_state == "PAUSED" and to_state == "READY":
        human_only = sm["rules"]["resumeRequiresHumanWhenPausedBy"]
        if (paused_by_kind is None or paused_by_kind in human_only) and actor != "human":
            return False
    return any(
        t["from"] == from_state and t["to"] == to_state and t["actor"] in ("any", actor) for t in sm["transitions"]
    )


def hold_release_target(pre_hold_state: str, any_effect_dispatched: bool, actor: Actor) -> str | None:
    sm = state_machine()
    if actor != sm["rules"]["holdReleaseActor"]:
        return None
    target = sm["holdReleaseMapping"].get(pre_hold_state)
    if target is None or (any_effect_dispatched and target in sm["rules"]["noReturnAfterDispatch"]):
        return None
    return target


def canonical_error_code(code: str) -> str | None:
    catalogue = _load("error-codes.json")
    canonical = catalogue["aliases"].get(code, code)
    return canonical if canonical in catalogue["codes"] else None


def error_retry_policy(code: str) -> str:
    return error_codes()[code]
