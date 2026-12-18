"""AI employee worker (process role Z2a).

The worker never writes task state: it claims, submits and reviews through the control plane.
It writes only what its DB role allows — checkpoints, its own claim events, bounded memory and
side-effect *intents* — and calls models only through the gateway with its capability token.

Durability (SSC-ARC-001 §10): after every step it writes a checkpoint with a SHA-256 of the
canonical state. A new attempt resumes from the last checkpoint whose hash still matches, so a
crash never repeats a completed step and a tampered checkpoint is never trusted.
"""

from __future__ import annotations

import hashlib
import json
import time
import urllib.error
import urllib.request
import uuid
from dataclasses import dataclass
from typing import Any

from .canonical import canonical_json, sign_token
from .db import Scope, Tx, connect, scoped
from .memory import MemoryStore

STATE_SCHEMA = "worker-state/1"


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


def workload_token(key: str, employee_id: str, role: str, ttl: int = 600) -> str:
    """Local workload credential (stub for the workload-identity decision, OQ-ARC-01)."""
    return sign_token({"sub": employee_id, "kind": "workload", "role": role, "exp": int(time.time()) + ttl}, key)


def state_hash(state: dict[str, Any]) -> str:
    return hashlib.sha256(canonical_json(state).encode()).hexdigest()


@dataclass
class WorkerConfig:
    employee_id: str
    tenant_id: str
    control_url: str
    gateway_url: str
    workload_key: str
    crash_after_step: int = -1  # fault injection: crash after this step index (tests)


class Worker:
    def __init__(self, cfg: WorkerConfig) -> None:
        self.cfg = cfg
        self.con = connect("SSCORPS_RUNTIME_DATABASE_URL")
        self.memory = MemoryStore(self.con)

    def _cp(self, path: str, body: dict[str, Any]) -> dict[str, Any]:
        status, res = http_json(f"{self.cfg.control_url}{path}", body, workload_token(self.cfg.workload_key, self.cfg.employee_id, "worker"))
        if status >= 400:
            raise RuntimeError(f"control plane {path}: {status} {res.get('error')} {res.get('message')}")
        return res

    def _generate(self, token: str, purpose: str, payload: dict[str, Any], key: str) -> dict[str, Any]:
        status, res = http_json(f"{self.cfg.gateway_url}/v1/generate", {"purpose": purpose, "input": payload, "idempotency_key": key}, token)
        if status >= 400:
            raise RuntimeError(f"gateway: {status} {res.get('error')} {res.get('message')}")
        return res

    def _scope(self, task: dict[str, Any]) -> Scope:
        return Scope(self.cfg.tenant_id, "employee", self.cfg.employee_id, (task["project_id"],))

    # ------------------------------------------------------------ maker work
    def run_once(self) -> str | None:
        claim = self._cp("/v1/work/claim", {"mode": "work", "worker_id": f"{self.cfg.employee_id}:{uuid.uuid4().hex[:8]}"})
        task = claim.get("task")
        if not task:
            return None
        attempt, token = claim["attemptId"], claim["token"]
        steps: list[str] = list(task["spec"].get("steps", []))
        state = self._resume(task)
        for index in range(len(state["outputs"]), len(steps)):
            # Deterministic idempotency key per (task, step): a retried step replays the recorded result.
            result = self._generate(token, "step", {"title": task["title"], "step": steps[index]}, f"{task['id']}:step:{index}")
            state["outputs"].append({"step": steps[index], "output": result["output"], "event_id": result["event_id"]})
            self._checkpoint(task, attempt, index, state)
            if index == self.cfg.crash_after_step:
                raise CrashForTest(f"injected crash after step {index}")
            with scoped(self.con, self._scope(task)) as tx:
                tx.run("SELECT exec.renew_lease(cast(:a as uuid), 60)", a=attempt)
        with scoped(self.con, self._scope(task)) as tx:
            for i, effect in enumerate(task["spec"].get("effects", [])):
                tx.run(
                    "SELECT exec.record_side_effect_intent(cast(:t as uuid), cast(:a as uuid), :ty, :tg, cast(:p as jsonb), :k)",
                    t=task["id"], a=attempt, ty=effect["type"], tg=effect["target"], p=json.dumps(effect["payload"]),
                    k=f"{task['id']}:effect:{i}",
                )
        self.memory.remember(self.cfg.tenant_id, task["project_id"], self.cfg.employee_id,
                             f"{task['title']}: completed {len(steps)} steps", task["id"])
        claims = [
            {"claim": f"Step '{o['step']}' was completed", "quote": o["output"], "evidence_refs": [{"kind": "event", "id": o["event_id"]}]}
            for o in state["outputs"]
        ]
        content = {"title": task["title"], "summary": f"{len(steps)} steps completed", "outputs": [o["output"] for o in state["outputs"]]}
        self._cp(f"/v1/work/{task['id']}/submit", {"attempt_id": attempt, "content": content, "claims": claims})
        return task["id"]

    def _resume(self, task: dict[str, Any]) -> dict[str, Any]:
        """Load the newest checkpoint whose hash verifies; fall back step by step if one is corrupt."""
        with scoped(self.con, self._scope(task)) as tx:
            rows = tx.rows(
                "SELECT step_seq, state_json, sha256 FROM exec.checkpoint WHERE task_id = cast(:t as uuid) ORDER BY step_seq DESC",
                t=task["id"],
            )
        for row in rows:
            state = row["state_json"]
            if state_hash(state) == row["sha256"] and len(state.get("outputs", [])) == row["step_seq"] + 1:
                return state
            print(f"worker: checkpoint {row['step_seq']} failed its integrity check; ignoring it")
        return {"outputs": []}

    def _checkpoint(self, task: dict[str, Any], attempt: str, index: int, state: dict[str, Any]) -> None:
        with scoped(self.con, self._scope(task)) as tx:
            exists = tx.one("SELECT 1 AS x FROM exec.checkpoint WHERE task_id = cast(:t as uuid) AND step_seq = :s", t=task["id"], s=index)
            if not exists:
                tx.run(
                    """INSERT INTO exec.checkpoint (tenant_id, project_id, task_id, attempt_id, step_seq, state_json, state_schema_version, sha256)
                       VALUES (cast(:tn as uuid), cast(:p as uuid), cast(:t as uuid), cast(:a as uuid), :s, cast(:st as jsonb), :v, :h)""",
                    tn=self.cfg.tenant_id, p=task["project_id"], t=task["id"], a=attempt, s=index,
                    st=json.dumps(state), v=STATE_SCHEMA, h=state_hash(state),
                )
            self._claim_event(tx, task, "StepCompleted", {"step_seq": index, "attempt_id": attempt, "state_sha256": state_hash(state)})

    def _claim_event(self, tx: Tx, task: dict[str, Any], event_type: str, payload: dict[str, Any]) -> None:
        # The database forces source='claim' and the actor id for worker sessions (migration 0004).
        tx.run(
            """INSERT INTO exec.events (tenant_id, project_id, stream_id, seq, event_type, actor_kind, actor_id, source, payload, prev_hash, hash)
               VALUES (cast(:tn as uuid), cast(:p as uuid), cast(:t as uuid), 0, :ty, 'employee', :e, 'claim', cast(:pl as jsonb), '', '')""",
            tn=self.cfg.tenant_id, p=task["project_id"], t=task["id"], ty=event_type, e=self.cfg.employee_id, pl=json.dumps(payload),
        )

    # ------------------------------------------------------------ senior review
    def review_once(self) -> str | None:
        claim = self._cp("/v1/work/claim", {"mode": "review", "worker_id": f"{self.cfg.employee_id}:review"})
        task = claim.get("task")
        if not task:
            return None
        with scoped(self.con, self._scope(task)) as tx:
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
        return task["id"]

    def settle(self) -> None:
        self._cp("/v1/work/settle", {})

