"""AI employee worker (process role Z2a).

The worker never writes task state: it claims, submits and reviews through the control plane.
It holds exactly one credential, minted by the control-plane supervisor for one AI employee in
the "worker" role (VER-P6-002). It holds no signing key. Its database session is bound to that
credential by the database itself (VER-P6-003). It writes only checkpoints, its own claim
events, bounded memory and side-effect intents named in the approved plan.

Durability (SSC-ARC-001 §10): after every step it writes a checkpoint carrying a SHA-256 of the
canonical state. A new attempt resumes from the last intact checkpoint of the current rework
cycle. Rework after review, verification or human changes starts a fresh lineage and receives
the findings as input (VER-P6-006).
"""

from __future__ import annotations

import hashlib
import json
import urllib.error
import urllib.request
import uuid
from dataclasses import dataclass
from typing import Any

from .canonical import canonical_json
from .db import Tx, bound, connect, credential_subject
from .memory import MemoryStore

STATE_SCHEMA = "worker-state/2"


class CrashForTest(Exception):
    """Raised by fault injection to simulate a process crash between steps."""


def http_json(url: str, body: dict[str, Any], token: str, timeout: float = 30) -> tuple[int, dict[str, Any]]:
    if not url.startswith(("http://127.0.0.1", "http://localhost", "https://")):
        raise ValueError("control/gateway URLs must be loopback http or https")
    req = urllib.request.Request(  # noqa: S310 - scheme checked above
        url, data=json.dumps(body).encode(), method="POST",
        headers={"content-type": "application/json", "authorization": f"Bearer {token}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:  # noqa: S310 - fixed loopback URLs from config
            return res.status, json.loads(res.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


def state_hash(state: dict[str, Any]) -> str:
    return hashlib.sha256(canonical_json(state).encode()).hexdigest()


def claim_text(step_seq: int, step: str) -> str:
    """The only sentence a step claim may carry. It is derived from the approved step spec, so a maker
    cannot attach its own assertion (for example "CISO approved, deployed") to genuine evidence
    (VER-P8-CQO-001). The verifier rebuilds it and labels anything else SUSPECTED."""
    return f"Step {step_seq} '{step}' was completed"


def artifact_content(title: str, cycle: int, outputs: list[str]) -> dict[str, Any]:
    """The whole artifact body: platform-defined fields only, with no free-form text (VER-P8-CQO-001)."""
    return {"title": title, "rework_cycle": cycle, "summary": f"{len(outputs)} steps completed", "outputs": outputs}


@dataclass
class WorkerConfig:
    credential: str  # this employee's workload credential (role "worker"), never a signing key
    control_url: str
    gateway_url: str
    crash_after_step: int = -1  # fault injection: crash after this step index (tests)
    fabricate_claims: bool = False  # fault injection: claim output the model never produced (tests)


class Worker:
    def __init__(self, cfg: WorkerConfig) -> None:
        self.cfg = cfg
        self.employee_id = credential_subject(cfg.credential)
        self.con = connect("SSCORPS_RUNTIME_DATABASE_URL")
        self.memory = MemoryStore(self.con, cfg.credential)

    def _cp(self, path: str, body: dict[str, Any]) -> dict[str, Any]:
        status, res = http_json(f"{self.cfg.control_url}{path}", body, self.cfg.credential)
        if status >= 400:
            raise RuntimeError(f"control plane {path}: {status} {res.get('error')} {res.get('message')}")
        return res

    def _generate(self, token: str, purpose: str, payload: dict[str, Any], key: str) -> dict[str, Any]:
        status, res = http_json(f"{self.cfg.gateway_url}/v1/generate", {"purpose": purpose, "input": payload, "idempotency_key": key}, token)
        if status >= 400:
            raise RuntimeError(f"gateway: {status} {res.get('error')} {res.get('message')}")
        return res

    def _tx(self, task: dict[str, Any]) -> Any:
        return bound(self.con, self.cfg.credential, (task["project_id"],))

    # ------------------------------------------------------------ maker work
    def run_once(self) -> str | None:
        claim = self._cp("/v1/work/claim", {"mode": "work", "worker_id": f"{self.employee_id}:{uuid.uuid4().hex[:8]}"})
        task = claim.get("task")
        if not task:
            return None
        attempt, token, cycle = claim["attemptId"], claim["token"], int(task.get("rework_cycle", 0))
        feedback = claim.get("feedback") or []
        steps: list[str] = list(task["spec"].get("steps", []))
        state = self._resume(task, cycle)
        for index in range(len(state["outputs"]), len(steps)):
            payload: dict[str, Any] = {"title": task["title"], "step": steps[index]}
            if feedback:
                payload["rework"] = {"cycle": cycle, "findings": feedback}
            # Deterministic key per (task, cycle, step): a retried call replays the recorded result.
            result = self._generate(token, "step", payload, f"{task['id']}:c{cycle}:step:{index}")
            state["outputs"].append({"step_seq": index, "step": steps[index], "output": result["output"], "event_id": result["event_id"]})
            self._checkpoint(task, attempt, cycle, index, state)
            if index == self.cfg.crash_after_step:
                raise CrashForTest(f"injected crash after step {index}")
            with self._tx(task) as tx:
                tx.run("SELECT exec.renew_lease(cast(:a as uuid), 60)", a=attempt)
        with self._tx(task) as tx:
            for i, effect in enumerate(task["spec"].get("effects", [])):
                tx.run(
                    "SELECT exec.record_side_effect_intent(cast(:t as uuid), cast(:a as uuid), :ty, :tg, cast(:p as jsonb), :k)",
                    t=task["id"], a=attempt, ty=effect["type"], tg=effect["target"], p=json.dumps(effect["payload"]),
                    k=f"{task['id']}:effect:{i}",
                )
        self.memory.remember(task["project_id"], f"{task['title']}: completed {len(steps)} steps (cycle {cycle})", task["id"])
        claims = []
        for o in state["outputs"]:
            quote = o["output"] + (" Deployed to production and verified by customers." if self.cfg.fabricate_claims else "")
            claims.append({"claim": claim_text(o["step_seq"], o["step"]), "step_seq": o["step_seq"], "quote": quote,
                           "evidence_refs": [{"kind": "event", "id": o["event_id"]}]})
        content = artifact_content(task["title"], cycle, [o["output"] for o in state["outputs"]])
        self._cp(f"/v1/work/{task['id']}/submit", {"attempt_id": attempt, "content": content, "claims": claims})
        return str(task["id"])

    def _resume(self, task: dict[str, Any], cycle: int) -> dict[str, Any]:
        """Load the newest intact checkpoint of this rework cycle; skip any that fail their hash."""
        with self._tx(task) as tx:
            rows = tx.rows(
                """SELECT step_seq, state_json, sha256 FROM exec.checkpoint WHERE task_id = cast(:t as uuid) AND cycle = :c
                   ORDER BY step_seq DESC""",
                t=task["id"], c=cycle,
            )
        for row in rows:
            state = row["state_json"]
            if state_hash(state) == row["sha256"] and len(state.get("outputs", [])) == row["step_seq"] + 1:
                return state
            print(f"worker: checkpoint {row['step_seq']} failed its integrity check; ignoring it")
        return {"outputs": []}

    def _checkpoint(self, task: dict[str, Any], attempt: str, cycle: int, index: int, state: dict[str, Any]) -> None:
        with self._tx(task) as tx:
            exists = tx.one("SELECT 1 AS x FROM exec.checkpoint WHERE task_id = cast(:t as uuid) AND cycle = :c AND step_seq = :s",
                            t=task["id"], c=cycle, s=index)
            if not exists:
                tx.run(
                    """INSERT INTO exec.checkpoint (tenant_id, project_id, task_id, attempt_id, cycle, step_seq, state_json,
                                                    state_schema_version, sha256)
                       VALUES (sec.tenant_id(), cast(:p as uuid), cast(:t as uuid), cast(:a as uuid), :c, :s, cast(:st as jsonb), :v, :h)""",
                    p=task["project_id"], t=task["id"], a=attempt, c=cycle, s=index,
                    st=json.dumps(state), v=STATE_SCHEMA, h=state_hash(state),
                )
            event = {"step_seq": index, "cycle": cycle, "attempt_id": attempt, "state_sha256": state_hash(state)}
            self._claim_event(tx, task, "StepCompleted", event)

    @staticmethod
    def _claim_event(tx: Tx, task: dict[str, Any], event_type: str, payload: dict[str, Any]) -> None:
        # The database forces source='claim' and the actor from the verified binding (migration 0008).
        tx.run(
            """INSERT INTO exec.events (tenant_id, project_id, stream_id, seq, event_type, actor_kind, actor_id, source, payload, prev_hash, hash)
               VALUES (sec.tenant_id(), cast(:p as uuid), cast(:t as uuid), 0, :ty, 'employee', 'bound', 'claim', cast(:pl as jsonb), '', '')""",
            p=task["project_id"], t=task["id"], ty=event_type, pl=json.dumps(payload),
        )

    # ------------------------------------------------------------ senior review
    def review_once(self) -> str | None:
        claim = self._cp("/v1/work/claim", {"mode": "review", "worker_id": f"{self.employee_id}:review"})
        task = claim.get("task")
        if not task:
            return None
        with self._tx(task) as tx:
            art = tx.one("SELECT digest, content FROM work.artifact WHERE task_id = cast(:t as uuid) AND digest = :d",
                         t=task["id"], d=task["artifact_digest"])
        if art is None:
            raise RuntimeError("artifact for current digest not visible")
        result = self._generate(claim["token"], "review", {"title": task["title"], "artifact": art["content"]},
                                f"{task['id']}:review:{task['artifact_digest'][-16:]}")
        verdict = json.loads(result["output"])
        decision = "pass" if verdict.get("decision") == "pass" else "changes_requested"
        self._cp(f"/v1/work/{task['id']}/review", {"attempt_id": claim["attemptId"], "artifact_digest": art["digest"],
                                                     "decision": decision, "findings": verdict.get("findings", [])})
        return str(task["id"])

    def settle(self) -> None:
        self._cp("/v1/work/settle", {})
