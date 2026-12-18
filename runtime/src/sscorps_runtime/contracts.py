"""Shared contracts loaded from packages/contracts/schemas (single source, ADR-ARC-014)."""

from __future__ import annotations

import json
from functools import cache
from pathlib import Path
from typing import Any, Literal

from jsonschema import Draft202012Validator, FormatChecker

SCHEMA_DIR = Path(__file__).resolve().parents[3] / "packages" / "contracts" / "schemas"

Actor = Literal["system", "human", "ai"]


@cache
def _load(name: str) -> dict[str, Any]:
    return json.loads((SCHEMA_DIR / name).read_text(encoding="utf-8"))


def state_machine() -> dict[str, Any]:
    return _load("task-state-machine.json")


def error_codes() -> dict[str, str]:
    return _load("error-codes.json")["codes"]


@cache
def _validator(name: str) -> Draft202012Validator:
    return Draft202012Validator(_load(name), format_checker=FormatChecker())


def validate_envelope(message: dict[str, Any]) -> list[str]:
    """Return validation errors for a message envelope (empty list when valid)."""
    errors = _validator("envelope.schema.json").iter_errors(message)
    return [f"{'/'.join(map(str, e.absolute_path)) or '/'} {e.message}" for e in errors]


def allowed_transition(from_state: str, to_state: str, actor: Actor) -> bool:
    """Mirror of the TypeScript allowedTransition (SSC-ARC-001 §11.2); guards are checked by callers."""
    sm = state_machine()
    if from_state in sm["terminal"]:
        return False
    if to_state == "ON_HOLD" and from_state != "ON_HOLD":
        return True
    if to_state == "CANCELLED":
        return True
    return any(
        t["from"] == from_state and t["to"] == to_state and t["actor"] in ("any", actor) for t in sm["transitions"]
    )


def is_error_code(code: str) -> bool:
    return code in error_codes()
