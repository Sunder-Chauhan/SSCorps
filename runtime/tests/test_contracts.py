import uuid
from datetime import UTC, datetime

from sscorps_runtime.contracts import allowed_transition, is_error_code, state_machine, validate_envelope


def _envelope() -> dict:
    return {
        "message_id": str(uuid.uuid4()),
        "message_type": "TaskAssigned",
        "schema_version": "1.0.0",
        "correlation_id": str(uuid.uuid4()),
        "sender": {"kind": "system", "id": "scheduler"},
        "recipient": {"kind": "employee", "id": "eng-backend-01"},
        "payload": {},
        "evidence_refs": [],
        "idempotency_key": "task-assign-0001",
        "created_at": datetime.now(UTC).isoformat(),
    }


def test_envelope_valid_and_invalid() -> None:
    assert validate_envelope(_envelope()) == []
    bad = _envelope() | {"recipient": {"kind": "email", "id": "x"}}
    assert validate_envelope(bad)


def test_state_machine_parity_with_typescript_rules() -> None:
    assert not allowed_transition("FAILED", "READY", "ai")
    assert allowed_transition("FAILED", "READY", "human")
    assert not allowed_transition("RUNNING", "EXECUTING_EFFECTS", "system")
    assert not allowed_transition("COMPLETED", "READY", "human")
    for to in state_machine()["states"]:
        if to in ("CANCELLED", "ON_HOLD"):
            continue
        assert not allowed_transition("AWAITING_HUMAN", to, "ai")


def test_error_catalogue() -> None:
    assert is_error_code("GATE_RECHECK_FAILED")
    assert not is_error_code("MADE_UP")
