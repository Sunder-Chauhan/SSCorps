"""Independent Verification Engine (process role Z3).

Fresh context by construction: the verifier's DB role cannot read the maker's checkpoints or
memory, and it is never the maker or senior reviewer of the task (DB CHECK + PDP). It checks
each claim against platform telemetry — never against the AI's own words:

* every evidence reference must be a ModelCallCompleted event recorded by the gateway
  (source = 'telemetry') on this task's stream;
* a quoted output must appear verbatim in that event's recorded output;
* every proposed effect in the artifact must match a recorded intent exactly.

Labels follow SSC-GOV: CONFIRMED (supported by telemetry), SUSPECTED (evidence exists but does
not support the claim), CANNOT_VERIFY (no admissible evidence). Any non-CONFIRMED claim fails.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from typing import Any

from .db import Tx, bound, connect, credential_subject
from .privacy import redact_personal
from .worker import artifact_content, claim_text, http_json


def judge_claim(claim: dict[str, Any], evidence: dict[str, dict[str, Any]], stream: str, maker: str, cycle: int,
                steps: list[str]) -> dict[str, Any]:
    """One claim, one recorded model output (VER-P6-008): the quote is required and must equal the
    output the gateway recorded for this task. Telemetry proves what the model produced, not that the
    produced content is true; content correctness is the senior reviewer's and the office gates' job."""
    refs = [r for r in (claim.get("evidence_refs") or []) if isinstance(r, dict) and r.get("kind") == "event"]
    base = {"claim": claim.get("claim"), "step_seq": claim.get("step_seq")}
    if len(refs) != 1 or not isinstance(claim.get("step_seq"), int):
        return {**base, "label": "CANNOT_VERIFY", "reason": "each claim needs one step number and one evidence event"}
    e = evidence.get(str(refs[0].get("id")))
    if not e or e["source"] != "telemetry" or e["event_type"] != "ModelCallCompleted" or e["stream_id"] != stream:
        return {**base, "label": "CANNOT_VERIFY", "reason": "no admissible telemetry evidence"}
    # The evidence must be the maker's own step call for this step in the current rework cycle (VER-P6R-004):
    # not the reviewer's output, not an earlier cycle, not another step.
    p = e["payload"]
    if p.get("purpose") != "step" or p.get("employee_id") != maker or p.get("idempotency_key") != f"{stream}:c{cycle}:step:{claim['step_seq']}":
        return {**base, "label": "CANNOT_VERIFY", "reason": "evidence is not the maker's call for this step and cycle"}
    quote = claim.get("quote")
    if not isinstance(quote, str) or not quote_matches(quote, p):
        return {**base, "label": "SUSPECTED", "reason": "quoted output differs from the recorded model output"}
    seq = claim["step_seq"]
    if not 0 <= seq < len(steps) or claim.get("claim") != claim_text(seq, steps[seq]):
        return {**base, "label": "SUSPECTED", "reason": "claim text is not the platform sentence for this step"}
    return {**base, "label": "CONFIRMED", "evidence": e["event_id"]}


def quote_matches(quote: str, payload: dict[str, Any]) -> bool:
    """The quote is exactly the recorded output: its digest equals the gateway's output_digest, and the
    event's human-readable copy is the quote as the gateway stores it (redacted since VER-P8-CLO-008)."""
    if payload.get("output_digest") != "sha256:" + hashlib.sha256(quote.encode()).hexdigest():
        return False
    stored = (redact_personal(quote) if payload.get("output_redacted") else quote)[:20000]
    return stored == str(payload.get("output", ""))


def judge_artifact(claims: list[dict[str, Any]], per_claim: list[dict[str, Any]], steps: int, content: dict[str, Any],
                   title: str, cycle: int) -> list[dict[str, Any]]:
    """Whole-artifact checks: every plan step claimed exactly once, each evidence event used once, the
    artifact's outputs are exactly the verified quotes in step order, and the body holds nothing but
    the platform-defined fields (no free-form text, VER-P8-CQO-001)."""
    issues: list[dict[str, Any]] = []
    seqs = [c.get("step_seq") for c in claims]
    if sorted(s for s in seqs if isinstance(s, int)) != list(range(steps)) or len(seqs) != steps:
        issues.append({"claim": "every plan step is claimed exactly once", "label": "SUSPECTED", "reason": f"steps {seqs} vs {steps}"})
    used = [c.get("evidence") for c in per_claim if c.get("label") == "CONFIRMED"]
    if len(used) != len(set(used)):
        issues.append({"claim": "each evidence event supports one claim", "label": "SUSPECTED", "reason": "evidence reused"})
    by_step = {c.get("step_seq"): c.get("quote") for c in claims}
    if content.get("outputs") != [by_step.get(i) for i in range(steps)]:
        issues.append({"claim": "artifact outputs equal the verified model outputs", "label": "SUSPECTED", "reason": "content differs"})
    expected = artifact_content(title, cycle, [str(by_step.get(i)) for i in range(steps)])
    odd = sorted(k for k in set(content) | set(expected) if k != "outputs" and content.get(k) != expected.get(k))
    if odd:
        issues.append({"claim": "artifact holds only platform-defined fields", "label": "SUSPECTED", "reason": f"unexpected or altered: {odd}"})
    return issues


@dataclass
class VerifierConfig:
    credential: str  # this verifier's workload credential (role "verifier"); no signing key
    control_url: str


class Verifier:
    def __init__(self, cfg: VerifierConfig) -> None:
        self.cfg = cfg
        self.employee_id = credential_subject(cfg.credential)
        self.con = connect("SSCORPS_VERIFIER_DATABASE_URL")

    def run_once(self) -> str | None:
        with bound(self.con, self.cfg.credential) as tx:
            task = tx.one(
                """SELECT id::text AS id, project_id::text AS project_id, artifact_digest, maker_id, senior_reviewer_id, rework_cycle, title,
                          coalesce(spec->'steps', '[]'::jsonb) AS steps FROM work.task
                   WHERE state = 'IN_VERIFICATION' AND verifier_id = :v
                     AND NOT EXISTS (SELECT 1 FROM assurance.verification_record r WHERE r.task_id = work.task.id
                                     AND r.artifact_digest = work.task.artifact_digest AND r.verifier_id = :v)
                   ORDER BY updated_at LIMIT 1""",
                v=self.employee_id,
            )
            if task is None:
                return None
            if self.employee_id in (task["maker_id"], task["senior_reviewer_id"]):
                raise RuntimeError("independence violation: verifier is maker or reviewer")
            per_claim, overall = self._verify(tx, task)
            tx.run(
                """INSERT INTO assurance.verification_record (tenant_id, project_id, task_id, artifact_digest, verifier_id, per_claim, overall)
                   VALUES (sec.tenant_id(), cast(:p as uuid), cast(:id as uuid), :d, sec.actor_id(), cast(:pc as jsonb), :o)""",
                p=task["project_id"], id=task["id"], d=task["artifact_digest"],
                pc=json.dumps(per_claim), o=overall,
            )
            # The control plane audits the verdict when it is notified (untrusted zones cannot write audit rows).
        status, res = http_json(f"{self.cfg.control_url}/v1/verification/{task['id']}/completed", {}, self.cfg.credential)
        if status >= 400:
            raise RuntimeError(f"control plane: {status} {res.get('error')}")
        return task["id"]

    @staticmethod
    def _verify(tx: Tx, task: dict[str, Any]) -> tuple[list[dict[str, Any]], str]:
        art = tx.one("SELECT claims, proposed_effects, content FROM work.artifact WHERE task_id = cast(:t as uuid) AND digest = :d",
                     t=task["id"], d=task["artifact_digest"])
        if art is None:
            return [{"claim": "artifact", "label": "CANNOT_VERIFY", "reason": "artifact not found"}], "fail"
        claims: list[dict[str, Any]] = art["claims"] or []
        ids = sorted({str(r.get("id")) for c in claims for r in (c.get("evidence_refs") or []) if isinstance(r, dict)})
        evidence: dict[str, dict[str, Any]] = {}
        if ids:
            rows = tx.rows(
                """SELECT event_id::text AS event_id, stream_id::text AS stream_id, event_type, source, payload FROM exec.events
                   WHERE event_id::text = ANY (cast(:ids as text[]))""",
                ids="{" + ",".join(i for i in ids if all(ch in "0123456789abcdef-" for ch in i)) + "}",
            )
            evidence = {r["event_id"]: r for r in rows}
        steps = [str(s) for s in (task["steps"] or [])]
        cycle = int(task["rework_cycle"])
        per_claim = [judge_claim(c, evidence, task["id"], task["maker_id"], cycle, steps) for c in claims]
        per_claim += judge_artifact(claims, per_claim, len(steps), art["content"] or {}, str(task["title"]), cycle)
        intents = tx.rows(
            "SELECT idempotency_key, payload_digest FROM exec.side_effect WHERE task_id = cast(:t as uuid) AND status = 'INTENT_RECORDED'",
            t=task["id"],
        )
        proposed = {(e["idempotency_key"], e["payload_digest"]) for e in (art["proposed_effects"] or [])}
        if proposed != {(i["idempotency_key"], i["payload_digest"]) for i in intents}:
            per_claim.append({"claim": "proposed effects match recorded intents", "label": "SUSPECTED", "reason": "mismatch"})
        overall = "pass" if per_claim and all(c["label"] == "CONFIRMED" for c in per_claim) else "fail"
        return per_claim, overall
