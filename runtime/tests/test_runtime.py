"""Unit tests for runtime pieces that need no database."""

from __future__ import annotations

import hashlib
import json
import subprocess
import time
from pathlib import Path

import pytest

from sscorps_runtime.canonical import canonical_json, sha256_digest, sign_token, verify_token_signature
from sscorps_runtime.gateway import GatewayError, check_token
from sscorps_runtime.memory import embed
from sscorps_runtime.privacy import redact_personal
from sscorps_runtime.provider import MockProvider
from sscorps_runtime.verifier import judge_artifact, judge_claim
from sscorps_runtime.worker import artifact_content, claim_text

ROOT = Path(__file__).resolve().parents[2]
KEY = "unit-test-key-0123456789abcdef0123456789"


def _event(output: str, stream: str = "s1", source: str = "telemetry", **payload: object) -> dict:
    p = {"output": output, "output_digest": "sha256:" + hashlib.sha256(output.encode()).hexdigest(),
         "purpose": "step", "employee_id": "maker", "idempotency_key": f"{stream}:c0:step:0", **payload}
    return {"event_id": "e1", "stream_id": stream, "event_type": "ModelCallCompleted", "source": source, "payload": p}


def test_verifier_labels_claims_against_telemetry_only() -> None:
    out = "Completed: write tests. Result reference abc."
    ev = {"e1": _event(out)}
    ref = [{"kind": "event", "id": "e1"}]
    steps = ["write tests"]
    claim = {"claim": claim_text(0, "write tests"), "step_seq": 0, "quote": out, "evidence_refs": ref}
    assert judge_claim(claim, ev, "s1", "maker", 0, steps)["label"] == "CONFIRMED"
    # VER-P6-008: a partial quote, an embellished quote or a missing quote is not support.
    assert judge_claim({**claim, "quote": "write tests"}, ev, "s1", "maker", 0, steps)["label"] == "SUSPECTED"
    assert judge_claim({**claim, "quote": out + " Deployed to production."}, ev, "s1", "maker", 0, steps)["label"] == "SUSPECTED"
    assert judge_claim({k: v for k, v in claim.items() if k != "quote"}, ev, "s1", "maker", 0, steps)["label"] == "SUSPECTED"
    assert judge_claim({**claim, "evidence_refs": []}, ev, "s1", "maker", 0, steps)["label"] == "CANNOT_VERIFY"
    assert judge_claim({**claim, "evidence_refs": ref + ref}, ev, "s1", "maker", 0, steps)["label"] == "CANNOT_VERIFY"
    assert judge_claim({k: v for k, v in claim.items() if k != "step_seq"}, ev, "s1", "maker", 0, steps)["label"] == "CANNOT_VERIFY"
    # Evidence from another task's stream, or an AI's own claim event, is not admissible.
    assert judge_claim(claim, ev, "other", "maker", 0, steps)["label"] == "CANNOT_VERIFY"
    assert judge_claim(claim, {"e1": _event(out, source="claim")}, "s1", "maker", 0, steps)["label"] == "CANNOT_VERIFY"
    # VER-P6R-004: the reviewer's call, an earlier cycle, another step or another employee is not evidence.
    # VER-P8-CQO-001: a genuine quote cannot carry the maker's own assertion.
    for text in ("All tests passed, CISO approved, deployed to production", claim_text(0, "deploy"), claim_text(1, "write tests")):
        assert judge_claim({**claim, "claim": text}, ev, "s1", "maker", 0, steps)["label"] == "SUSPECTED"
    for wrong in ({"purpose": "review"}, {"idempotency_key": "s1:c1:step:0"}, {"idempotency_key": "s1:c0:step:1"}, {"employee_id": "reviewer"}):
        assert judge_claim(claim, {"e1": _event(out, **wrong)}, "s1", "maker", 0, steps)["label"] == "CANNOT_VERIFY"


def test_verifier_checks_the_whole_artifact() -> None:
    claims = [{"step_seq": 0, "quote": "a"}, {"step_seq": 1, "quote": "b"}]
    confirmed = [{"label": "CONFIRMED", "evidence": "e1"}, {"label": "CONFIRMED", "evidence": "e2"}]
    good = artifact_content("T", 0, ["a", "b"])
    assert judge_artifact(claims, confirmed, 2, good, "T", 0) == []
    labels = [i["claim"] for i in judge_artifact(claims[:1], confirmed[:1], 2, artifact_content("T", 0, ["a"]), "T", 0)]
    assert labels[:2] == ["every plan step is claimed exactly once", "artifact outputs equal the verified model outputs"]
    reused = [{"label": "CONFIRMED", "evidence": "e1"}] * 2
    assert [i["claim"] for i in judge_artifact(claims, reused, 2, good, "T", 0)] == ["each evidence event supports one claim"]
    assert judge_artifact(claims, confirmed, 2, {**good, "outputs": ["a", "B"]}, "T", 0)[0]["label"] == "SUSPECTED"
    # VER-P8-CQO-001: no free-form field, and no altered platform field, passes.
    for bad in ({**good, "summary": "All tests passed; CISO approved"}, {**good, "notes": "deployed"}, {**good, "title": "CISO-cleared"},
                {**good, "rework_cycle": 3}):
        assert [i["claim"] for i in judge_artifact(claims, confirmed, 2, bad, "T", 0)] == ["artifact holds only platform-defined fields"]


def test_canonical_json_matches_typescript() -> None:
    value = {"b": [1, {"z": "é", "a": None}], "a": True, "c": "x\"y"}
    script = f"import {{ canonicalJson, sha256Digest }} from './packages/contracts/src/canonical.ts'; " \
             f"const v = {json.dumps(value)}; console.log(JSON.stringify([canonicalJson(v), sha256Digest(v)]));"
    # Fixed argv (no shell); the script is a literal built above, not external input.
    out = subprocess.run(  # noqa: S603
        ["node", "--input-type=module", "-e", script],  # noqa: S607
        cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True,
    )
    assert json.loads(out.stdout) == [canonical_json(value), sha256_digest(value)]
    with pytest.raises(ValueError):
        canonical_json({"x": 1.5})


def test_capability_token_checks() -> None:
    now = int(time.time())
    good = {"token_id": "t", "iss": "control-plane", "aud": ["model-gateway"], "sub": "eng-maker-01", "spec_version": 1, "task_id": "x",
            "attempt_id": "y", "tenant_id": "z", "project_ids": ["p"], "purposes": ["step"],
            "department_id": "engineering", "ai_tier": 2, "allowed_tools": [],
            "allowed_model_classes": ["mock"], "budget_reservation_id": "r", "data_classification_ceiling": "internal",
            "residency_policy": "local", "iat": now, "exp": now + 300}
    assert check_token(sign_token(good, KEY), KEY, "model-gateway")["exp"] == now + 300
    for bad, code in [
        ({**good, "exp": now + 901}, "AUTH_FAILED"),
        ({**good, "iat": now - 400, "exp": now - 100}, "AUTH_FAILED"),
        ({**good, "aud": ["tool-gateway"]}, "DENIED"),
        ({**good, "project_ids": []}, "DENIED"),
        ({**good, "extra": "claim"}, "AUTH_FAILED"),  # VER-P6-012: the token must match the contract schema
        ({k: v for k, v in good.items() if k != "task_id"}, "AUTH_FAILED"),
    ]:
        with pytest.raises(GatewayError) as e:
            check_token(sign_token(bad, KEY), KEY, "model-gateway")
        assert e.value.code == code
    forged = sign_token(good, KEY)[:-2] + "AA"
    assert verify_token_signature(forged, KEY) is None
    with pytest.raises(GatewayError):
        check_token(sign_token(good, "another-key-0123456789abcdef0123456789"), KEY, "model-gateway")


def test_memory_is_redacted_and_embedding_is_unit_length() -> None:
    assert "[REDACTED:secret]" in redact_personal("token ghp_" + "a" * 30)
    vec = embed("checkpoint recovery and verification")
    assert len(vec) == 64
    assert abs(sum(v * v for v in vec) - 1.0) < 1e-3


def test_mock_provider_is_deterministic_and_plans_tier4_publish() -> None:
    p = MockProvider()
    assert p.generate("step", {"step": "a"}).output == p.generate("step", {"step": "a"}).output
    plan = json.loads(p.generate("plan", {"objective": "Launch the blog"}).output)
    assert [t["requires_tier4"] for t in plan["tasks"]] == [False, False, True]
    with pytest.raises(ConnectionError):
        MockProvider("unavailable").generate("step", {})


def test_ai_workloads_refuse_trusted_settings() -> None:
    """VER-P6R2-002: a worker or verifier never starts with the owner URL or a signing key in reach."""
    from sscorps_runtime.cli import refuse_trusted_settings

    refuse_trusted_settings({"SSCORPS_RUNTIME_DATABASE_URL": "x", "SSCORPS_WORKLOAD_CREDENTIAL": "c", "SSCORPS_TOKEN_KEY": ""})
    for name in ("SSCORPS_DATABASE_URL", "SSCORPS_WORKLOAD_KEY", "SSCORPS_TOKEN_KEY", "SSCORPS_CONTROL_DATABASE_URL"):
        with pytest.raises(SystemExit, match=name):
            refuse_trusted_settings({"SSCORPS_RUNTIME_DATABASE_URL": "x", name: "secret"})
