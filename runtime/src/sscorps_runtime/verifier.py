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

import json
from dataclasses import dataclass
from typing import Any

from .db import Scope, Tx, connect, scoped
from .worker import http_json, workload_token


def judge_claim(claim: dict[str, Any], evidence: dict[str, dict[str, Any]], stream: str) -> dict[str, Any]:
    refs = claim.get("evidence_refs") or []
    events = [evidence.get(str(r.get("id"))) for r in refs if isinstance(r, dict) and r.get("kind") == "event"]
    admissible = [
        e for e in events
        if e and e["source"] == "telemetry" and e["event_type"] == "ModelCallCompleted" and e["stream_id"] == stream
    ]
    if not admissible:
        return {"claim": claim.get("claim"), "label": "CANNOT_VERIFY", "reason": "no admissible telemetry evidence"}
    quote = claim.get("quote")
    if isinstance(quote, str) and quote and not any(quote in str(e["payload"].get("output", "")) for e in admissible):
        return {"claim": claim.get("claim"), "label": "SUSPECTED", "reason": "quoted output not found in recorded model output"}
    return {"claim": claim.get("claim"), "label": "CONFIRMED", "evidence": [e["event_id"] for e in admissible]}


@dataclass
class VerifierConfig:
    employee_id: str
    tenant_id: str
    control_url: str
    workload_key: str


class Verifier:
    def __init__(self, cfg: VerifierConfig) -> None:
        self.cfg = cfg
        self.con = connect("SSCORPS_VERIFIER_DATABASE_URL")

    def run_once(self) -> str | None:
        scope = Scope(self.cfg.tenant_id, "employee", self.cfg.employee_id)
        with scoped(self.con, scope) as tx:
            task = tx.one(
                """SELECT id::text AS id, project_id::text AS project_id, artifact_digest, maker_id, senior_reviewer_id FROM work.task
                   WHERE state = 'IN_VERIFICATION' AND verifier_id = :v
                     AND NOT EXISTS (SELECT 1 FROM assurance.verification_record r WHERE r.task_id = work.task.id
                                     AND r.artifact_digest = work.task.artifact_digest AND r.verifier_id = :v)
                   ORDER BY updated_at LIMIT 1""",
                v=self.cfg.employee_id,
            )
            if task is None:
                return None
            if self.cfg.employee_id in (task["maker_id"], task["senior_reviewer_id"]):
                raise RuntimeError("independence violation: verifier is maker or reviewer")
            per_claim, overall = self._verify(tx, task)
            tx.run(
                """INSERT INTO assurance.verification_record (tenant_id, project_id, task_id, artifact_digest, verifier_id, per_claim, overall)
                   VALUES (cast(:t as uuid), cast(:p as uuid), cast(:id as uuid), :d, :v, cast(:pc as jsonb), :o)""",
                t=self.cfg.tenant_id, p=task["project_id"], id=task["id"], d=task["artifact_digest"], v=self.cfg.employee_id,
                pc=json.dumps(per_claim), o=overall,
            )
            tx.run(
                """INSERT INTO audit.audit_event (tenant_id, project_id, actor_kind, actor_id, action, subject_type, subject_id, decision)
                   VALUES (cast(:t as uuid), cast(:p as uuid), 'employee', :v, 'VerificationVerdict', 'task', :id, :o)""",
                t=self.cfg.tenant_id, p=task["project_id"], v=self.cfg.employee_id, id=task["id"], o=overall,
            )
        token = workload_token(self.cfg.workload_key, self.cfg.employee_id, "verifier")
        status, res = http_json(f"{self.cfg.control_url}/v1/verification/{task['id']}/completed", {}, token)
        if status >= 400:
            raise RuntimeError(f"control plane: {status} {res.get('error')}")
        return task["id"]

    @staticmethod
    def _verify(tx: Tx, task: dict[str, Any]) -> tuple[list[dict[str, Any]], str]:
        art = tx.one("SELECT claims, proposed_effects FROM work.artifact WHERE task_id = cast(:t as uuid) AND digest = :d",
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
        per_claim = [judge_claim(c, evidence, task["id"]) for c in claims]
        intents = tx.rows(
            "SELECT idempotency_key, payload_digest FROM exec.side_effect WHERE task_id = cast(:t as uuid) AND status = 'INTENT_RECORDED'",
            t=task["id"],
        )
        proposed = {(e["idempotency_key"], e["payload_digest"]) for e in (art["proposed_effects"] or [])}
        if proposed != {(i["idempotency_key"], i["payload_digest"]) for i in intents}:
            per_claim.append({"claim": "proposed effects match recorded intents", "label": "SUSPECTED", "reason": "mismatch"})
        overall = "pass" if per_claim and all(c["label"] == "CONFIRMED" for c in per_claim) else "fail"
        return per_claim, overall
