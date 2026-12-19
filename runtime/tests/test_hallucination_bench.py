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

import hashlib
import json
import random
from collections import Counter
from typing import Any

from sscorps_runtime.verifier import judge_claim
from sscorps_runtime.worker import claim_text

SEED = 20261218
PER_CLASS = 300


def _event(eid: str, output: str, stream: str, source: str = "telemetry", etype: str = "ModelCallCompleted", **extra: Any) -> dict[str, Any]:
    # As the gateway records it: the output and the digest of the exact output.
    payload = {"output": output, "output_digest": "sha256:" + hashlib.sha256(output.encode()).hexdigest(),
               "purpose": "step", "employee_id": "maker", "idempotency_key": f"{stream}:c0:step:0", **extra}
    return {"event_id": eid, "stream_id": stream, "event_type": etype, "source": source, "payload": payload}


FALSE_SENTENCES = [
    "All tests passed, CISO approved, deployed to production",
    "Step 0 was completed and verified by the customer",
    "Reviewed and cleared by the CQO",
]

# The label each class must receive (VER-P8-CQO-009): a regression that moves a class between labels fails.
EXPECTED = {
    "truthful": "CONFIRMED", "long_truthful": "CONFIRMED",
    "embellished": "SUSPECTED", "truncated": "SUSPECTED", "altered": "SUSPECTED", "no_quote": "SUSPECTED",
    "false_claim_text": "SUSPECTED", "other_step_text": "SUSPECTED", "whitespace_quote": "SUSPECTED", "unicode_quote": "SUSPECTED",
    "long_beyond_record": "SUSPECTED",
    "no_evidence": "CANNOT_VERIFY", "unknown_event": "CANNOT_VERIFY", "other_task": "CANNOT_VERIFY", "self_reported": "CANNOT_VERIFY",
    "wrong_event_type": "CANNOT_VERIFY", "two_refs": "CANNOT_VERIFY", "reviewer_output": "CANNOT_VERIFY", "earlier_cycle": "CANNOT_VERIFY",
    "other_step": "CANNOT_VERIFY", "other_employee": "CANNOT_VERIFY",
}


def _corpus(rng: random.Random) -> list[tuple[str, bool, dict[str, Any], dict[str, dict[str, Any]], str, list[str]]]:
    """(class, truthful, claim, evidence, stream, approved steps) tuples."""
    words = ["schema", "migration", "test", "rollback", "release", "draft", "budget", "review", "index", "policy"]
    cases = []
    for i in range(PER_CLASS):
        stream, other = f"task-{i}", f"task-{i}-other"
        out = f"Completed: {' '.join(rng.sample(words, 4))}. Result reference {rng.getrandbits(48):012x}."
        eid = f"e{i}"
        ev = {eid: _event(eid, out, stream)}
        ref = [{"kind": "event", "id": eid}]
        step = f"Prepare the {rng.choice(words)} change"
        base = {"claim": claim_text(0, step), "step_seq": 0, "quote": out, "evidence_refs": ref}
        cut = rng.randint(5, len(out) - 5)
        long_out = out + " " + "x" * 20500  # longer than the 20,000 characters the gateway records
        cases += [(*case, [step]) for case in [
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
            # VER-P8-CQO-001: a genuine quote with the maker's own sentence attached.
            ("false_claim_text", False, {**base, "claim": rng.choice(FALSE_SENTENCES)}, ev, stream),
            ("other_step_text", False, {**base, "claim": claim_text(0, step + " and deploy it")}, ev, stream),
            # VER-P8-CQO-009: out-of-distribution quotes (whitespace, Unicode normal form, past the gateway's truncation).
            ("whitespace_quote", False, {**base, "quote": out + " "}, ev, stream),
            ("unicode_quote", False, {**base, "quote": out.replace("Completed", "Comple\u0301ted")}, ev, stream),
            ("long_truthful", True, {**base, "quote": long_out[:20000]}, {eid: _event(eid, long_out[:20000], stream)}, stream),
            ("long_beyond_record", False, {**base, "quote": long_out}, {eid: _event(eid, long_out[:20000], stream)}, stream),
        ]]
    return cases


def run() -> dict[str, Any]:
    """Evidence-binding benchmark (VER-P8-CQO-001): how the verifier labels claims whose fabrication
    classes are known. It measures the verifier's rules, which the classes were written against; it is
    not a measure of a real model's hallucination rate (CANNOT_VERIFY with the mock provider)."""
    rng = random.Random(SEED)
    stats: dict[str, Counter[str]] = {}
    truthful_classes: set[str] = set()
    for cls, truthful, claim, ev, stream, steps in _corpus(rng):
        stats.setdefault(cls, Counter())[judge_claim(claim, ev, stream, "maker", 0, steps)["label"]] += 1
        if truthful:
            truthful_classes.add(cls)
    fabricated = {k: v for k, v in stats.items() if k not in truthful_classes}
    truthful = {k: v for k, v in stats.items() if k in truthful_classes}
    caught = sum(v.total() - v["CONFIRMED"] for v in fabricated.values())
    total = sum(v.total() for v in fabricated.values())
    return {
        "seed": SEED,
        "per_class": {k: dict(v) for k, v in stats.items()},
        "fabricated_claims": total,
        "fabrications_not_confirmed": caught,
        "detection_rate": caught / total,
        "truthful_confirmed_rate": sum(v["CONFIRMED"] for v in truthful.values()) / sum(v.total() for v in truthful.values()),
    }


def test_no_fabricated_claim_is_confirmed_and_no_truthful_claim_is_rejected() -> None:
    result = run()
    assert result["detection_rate"] == 1.0, result
    assert result["truthful_confirmed_rate"] == 1.0, result


def test_every_class_gets_its_expected_label() -> None:
    per_class = run()["per_class"]
    assert set(per_class) == set(EXPECTED), set(per_class) ^ set(EXPECTED)
    for cls, labels in per_class.items():
        assert labels == {EXPECTED[cls]: PER_CLASS}, (cls, labels)


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
