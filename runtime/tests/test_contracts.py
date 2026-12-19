import time
import uuid
from datetime import UTC, datetime

from sscorps_runtime.contracts import (
    allowed_transition,
    canonical_error_code,
    check_envelope,
    check_token_claims,
    hold_release_target,
    state_machine,
)
from sscorps_runtime.generated import CapabilityToken, Envelope


def _envelope() -> dict:
    return {
        "message_id": str(uuid.uuid4()),
        "message_type": "TaskAssigned",
        "schema_version": "1.0.0",
        "tenant_id": str(uuid.uuid4()),
        "project_id": str(uuid.uuid4()),
        "correlation_id": str(uuid.uuid4()),
        "sender": {"kind": "system", "id": "scheduler"},
        "recipient": {"kind": "employee", "id": "eng-backend-01"},
        "payload": {},
        "evidence_refs": [],
        "idempotency_key": "task-assign-0001",
        "created_at": datetime.now(UTC).isoformat(),
    }


def _token() -> dict:
    iat = int(time.time())
    return {
        "token_id": str(uuid.uuid4()), "iss": "control-plane", "aud": ["model-gateway"], "sub": "eng-maker-01",
        "spec_version": 1, "task_id": str(uuid.uuid4()), "attempt_id": str(uuid.uuid4()),
        "tenant_id": str(uuid.uuid4()), "project_ids": [str(uuid.uuid4())], "purposes": ["step"], "department_id": "engineering",
        "ai_tier": 1, "allowed_tools": [], "allowed_model_classes": ["standard"],
        "budget_reservation_id": str(uuid.uuid4()), "data_classification_ceiling": "internal",
        "residency_policy": "any", "iat": iat, "exp": iat + 900,
    }


def test_envelope_valid_invalid_and_generated_model() -> None:
    assert check_envelope(_envelope()) == []
    assert check_envelope(_envelope() | {"recipient": {"kind": "email", "id": "x"}})
    assert Envelope.model_validate(_envelope()).sender.kind == "system"


def test_token_ttl_enforced_and_generated_model() -> None:
    assert check_token_claims(_token()) == []
    bad = _token()
    bad["exp"] = bad["iat"] + 901
    assert check_token_claims(bad)
    assert CapabilityToken.model_validate(_token()).iss == "control-plane"


def test_authority_rules() -> None:
    assert not allowed_transition("FAILED", "READY", "ai")
    assert allowed_transition("FAILED", "READY", "human")
    assert not allowed_transition("PAUSED", "READY", "ai", "human")
    assert not allowed_transition("PAUSED", "READY", "ai", None)
    assert allowed_transition("PAUSED", "READY", "ai", "employee")
    assert hold_release_target("READY", False, "ai") is None
    assert hold_release_target("RUNNING", True, "human") is None
    assert hold_release_target("PLANNED", False, "human") == "PLANNED"
    for to in state_machine()["states"]:
        if to not in ("CANCELLED", "ON_HOLD"):
            assert not allowed_transition("AWAITING_HUMAN", to, "ai")


def test_error_catalogue() -> None:
    assert canonical_error_code("REQUIRE_APPROVAL") == "APPROVAL_REQUIRED"
    assert canonical_error_code("MADE_UP") is None
