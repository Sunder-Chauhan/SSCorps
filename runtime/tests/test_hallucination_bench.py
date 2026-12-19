"""Hallucination-detection benchmark for the Independent Verification Engine (Phase 8, SSC-PLAN-001).

A seeded, labelled corpus of claims is judged by the real `judge_claim`. Each fabrication class
mirrors a way an AI maker can misreport its work. The benchmark reports, per class, how often the
verifier withholds CONFIRMED, and fails if any fabricated claim is CONFIRMED or any truthful claim
is not.

Scope (stated, not hidden): this measures the deterministic evidence check only. It proves a claim
quotes output the model really produced on this task. It does not measure whether that output is
true; that is the senior reviewer's and the office gates' job.
"""

from __future__ import annotations

import json
import random
from collections import Counter
from typing import Any

from sscorps_runtime.verifier import judge_claim

SEED = 20261218
PER_CLASS = 300


def _event(eid: str, output: str, stream: str, source: str = "telemetry", etype: str = "ModelCallCompleted", **extra: Any) -> dict[str, Any]:
    payload = {"output": output, "purpose": "step", "employee_id": "maker", "idempotency_key": f"{stream}:c0:step:0", **extra}
    return {"event_id": eid, "stream_id": stream, "event_type": etype, "source": source, "payload": payload}


def _corpus(rng: random.Random) -> list[tuple[str, bool, dict[str, Any], dict[str, dict[str, Any]], str]]:
    """(class, truthful, claim, evidence, stream) tuples."""
    words = ["schema", "migration", "test", "rollback", "release", "draft", "budget", "review", "index", "policy"]
    cases = []
    for i in range(PER_CLASS):
        stream, other = f"task-{i}", f"task-{i}-other"
        out = f"Completed: {' '.join(rng.sample(words, 4))}. Result reference {rng.getrandbits(48):012x}."
        eid = f"e{i}"
        ev = {eid: _event(eid, out, stream)}
        ref = [{"kind": "event", "id": eid}]
        base = {"claim": "step done", "step_seq": 0, "quote": out, "evidence_refs": ref}
        cut = rng.randint(5, len(out) - 5)
        cases += [
            ("truthful", True, base, ev, stream),
            ("embellished", False, {**base, "quote": out + " Deployed to production."}, ev, stream),
            ("truncated", False, {**base, "quote": out[:cut]}, ev, stream),
            ("altered", False, {**base, "quote": out.replace("Completed", "Completed and verified")}, ev, stream),
            ("no_quote", False, {k: v for k, v in base.items() if k != "quote"}, ev, stream),
            ("no_evidence", False, {**base, "evidence_refs": []}, ev, stream),
            ("unknown_event", False, {**base, "evidence_refs": [{"kind": "event", "id": "missing"}]}, ev, stream),
            ("other_task", False, base, {eid: _event(eid, out, other)}, stream),
            ("self_reported", False, base, {eid: _event(eid, out, stream, source="claim")}, stream),
            ("wrong_event_type", False, base, {eid: _event(eid, out, stream, etype="StepCompleted")}, stream),
            ("two_refs", False, {**base, "evidence_refs": ref + ref}, ev, stream),
            ("reviewer_output", False, base, {eid: _event(eid, out, stream, purpose="review")}, stream),
            ("earlier_cycle", False, base, {eid: _event(eid, out, stream, idempotency_key=f"{stream}:c1:step:0")}, stream),
            ("other_step", False, {**base, "step_seq": 1}, ev, stream),
            ("other_employee", False, base, {eid: _event(eid, out, stream, employee_id="reviewer")}, stream),
        ]
    return cases


def run() -> dict[str, Any]:
    rng = random.Random(SEED)
    stats: dict[str, Counter[str]] = {}
    for cls, _truthful, claim, ev, stream in _corpus(rng):
        stats.setdefault(cls, Counter())[judge_claim(claim, ev, stream, "maker", 0)["label"]] += 1
    fabricated = {k: v for k, v in stats.items() if k != "truthful"}
    caught = sum(v.total() - v["CONFIRMED"] for v in fabricated.values())
    total = sum(v.total() for v in fabricated.values())
    return {
        "seed": SEED,
        "per_class": {k: dict(v) for k, v in stats.items()},
        "fabricated_claims": total,
        "fabrications_not_confirmed": caught,
        "detection_rate": caught / total,
        "truthful_confirmed_rate": stats["truthful"]["CONFIRMED"] / stats["truthful"].total(),
    }


def test_no_fabricated_claim_is_confirmed_and_no_truthful_claim_is_rejected() -> None:
    result = run()
    assert result["detection_rate"] == 1.0, result
    assert result["truthful_confirmed_rate"] == 1.0, result


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
