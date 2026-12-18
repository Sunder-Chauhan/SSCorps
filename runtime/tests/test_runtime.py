"""Unit tests for runtime pieces that need no database."""

from __future__ import annotations

import json
import subprocess
import time
from pathlib import Path

import pytest

from sscorps_runtime.canonical import canonical_json, sha256_digest, sign_token, verify_token_signature
from sscorps_runtime.gateway import GatewayError, check_token
from sscorps_runtime.memory import _SECRET, embed
from sscorps_runtime.provider import MockProvider
from sscorps_runtime.verifier import judge_claim

ROOT = Path(__file__).resolve().parents[2]
KEY = "unit-test-key-0123456789abcdef0123456789"


def _event(output: str, stream: str = "s1", source: str = "telemetry") -> dict:
    return {"event_id": "e1", "stream_id": stream, "event_type": "ModelCallCompleted", "source": source, "payload": {"output": output}}


def test_verifier_labels_claims_against_telemetry_only() -> None:
    ev = {"e1": _event("Completed: write tests. Result reference abc.")}
    ref = [{"kind": "event", "id": "e1"}]
    assert judge_claim({"claim": "c", "quote": "write tests", "evidence_refs": ref}, ev, "s1")["label"] == "CONFIRMED"
    assert judge_claim({"claim": "c", "quote": "deployed to prod", "evidence_refs": ref}, ev, "s1")["label"] == "SUSPECTED"
    assert judge_claim({"claim": "c", "evidence_refs": []}, ev, "s1")["label"] == "CANNOT_VERIFY"
    # Evidence from another task's stream, or an AI's own claim event, is not admissible.
    assert judge_claim({"claim": "c", "evidence_refs": ref}, ev, "other")["label"] == "CANNOT_VERIFY"
    claim_ev = {"e1": _event("x", source="claim")}
    assert judge_claim({"claim": "c", "evidence_refs": ref}, claim_ev, "s1")["label"] == "CANNOT_VERIFY"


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
    good = {"iss": "control-plane", "aud": ["model-gateway"], "iat": now, "exp": now + 300}
    assert check_token(sign_token(good, KEY), KEY, "model-gateway")["exp"] == now + 300
    for bad, code in [
        ({**good, "exp": now + 901}, "AUTH_FAILED"),
        ({**good, "iat": now - 400, "exp": now - 100}, "AUTH_FAILED"),
        ({**good, "aud": ["tool-gateway"]}, "DENIED"),
    ]:
        with pytest.raises(GatewayError) as e:
            check_token(sign_token(bad, KEY), KEY, "model-gateway")
        assert e.value.code == code
    forged = sign_token(good, KEY)[:-2] + "AA"
    assert verify_token_signature(forged, KEY) is None
    with pytest.raises(GatewayError):
        check_token(sign_token(good, "another-key-0123456789abcdef0123456789"), KEY, "model-gateway")


def test_memory_is_redacted_and_embedding_is_unit_length() -> None:
    assert "[REDACTED]" in _SECRET.sub("[REDACTED]", "token ghp_" + "a" * 30)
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
