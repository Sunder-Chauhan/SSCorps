"""Model + Tool Gateway (process role Z2b): the only component that calls providers or connectors.

* /v1/generate — verifies the capability token (signature, audience, expiry, TTL), refuses work
  under an emergency stop or over budget, calls the provider, then records usage, spend and a
  hash-chained ModelCallCompleted telemetry event. The event is what verifiers check claims against.
* dispatch_pending() — dispatches recorded side-effect intents through exec.begin_dispatch()
  (atomic gate re-check) to a connector, then records the outcome. Only the gateway records results.
"""

from __future__ import annotations

import hashlib
import json
import os
import threading
import time
from dataclasses import dataclass
from decimal import Decimal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from .canonical import canonical_json, verify_token_signature
from .db import Scope, Tx, connect, scoped
from .provider import Completion, MockProvider

MAX_TOKEN_TTL = 900
MAX_BODY = 256 * 1024
COST_PER_TOKEN = Decimal("0.000002")  # mock price; real prices come from the provider contract


class GatewayError(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status, self.code = status, code


def check_token(token: str, key: str, audience: str, now: float | None = None) -> dict[str, Any]:
    claims = verify_token_signature(token, key)
    t = time.time() if now is None else now
    if claims is None:
        raise GatewayError(401, "AUTH_FAILED", "bad token signature")
    iat, exp = claims.get("iat"), claims.get("exp")
    if not isinstance(iat, int) or not isinstance(exp, int) or not 0 < exp - iat <= MAX_TOKEN_TTL:
        raise GatewayError(401, "AUTH_FAILED", "token lifetime invalid")
    if exp <= t or iat > t + 30:
        raise GatewayError(401, "AUTH_FAILED", "token expired or not yet valid")
    if audience not in (claims.get("aud") or []) or claims.get("iss") != "control-plane":
        raise GatewayError(403, "DENIED", "token audience")
    return claims


@dataclass
class GatewayConfig:
    token_key: str
    tenant_id: str
    sandbox_dir: Path
    connector_fault: str = ""  # "" | "unknown" | "fail" (tests)


class Gateway:
    def __init__(self, cfg: GatewayConfig, provider: Any | None = None) -> None:
        self.cfg = cfg
        self.provider = provider or MockProvider(os.environ.get("SSCORPS_MOCK_FAULT", ""))
        self.con = connect("SSCORPS_GATEWAY_DATABASE_URL")
        self.lock = threading.Lock()  # one pg8000 connection; serialize use

    # ------------------------------------------------------------ model calls
    def generate(self, token: str, body: dict[str, Any]) -> dict[str, Any]:
        claims = check_token(token, self.cfg.token_key, "model-gateway")
        if claims["tenant_id"] != self.cfg.tenant_id:
            raise GatewayError(403, "DENIED", "tenant")
        purpose = body.get("purpose")
        if purpose not in ("plan", "step", "review", "chat"):
            raise GatewayError(400, "INVALID_REQUEST", "purpose")
        payload = body.get("input")
        if not isinstance(payload, dict):
            raise GatewayError(400, "INVALID_REQUEST", "input")
        key = str(body.get("idempotency_key", ""))
        if not 8 <= len(key) <= 200:
            raise GatewayError(400, "INVALID_REQUEST", "idempotency_key")
        project = claims["project_ids"][0]
        scope = Scope(self.cfg.tenant_id, "system", "gateway", (project,))
        with self.lock, scoped(self.con, scope) as tx:
            replay = tx.one(
                "SELECT result FROM exec.idempotency_key WHERE tenant_id = cast(:t as uuid) AND scope = 'model' AND key = :k",
                t=self.cfg.tenant_id, k=key,
            )
            if replay:
                return dict(replay["result"])
            self._refuse_if_stopped(tx, claims["sub"])
            budget = tx.one("SELECT ceiling, spent FROM finops.budget WHERE project_id = cast(:p as uuid) FOR UPDATE", p=project)
            if budget is None or Decimal(budget["spent"]) >= Decimal(budget["ceiling"]):
                raise GatewayError(402, "BUDGET_EXCEEDED", "project budget exhausted")
        started = time.monotonic()
        try:
            out: Completion = self.provider.generate(purpose, payload)
        except ConnectionError as e:
            raise GatewayError(503, "PROVIDER_UNAVAILABLE", str(e)) from e
        latency = int((time.monotonic() - started) * 1000)
        cost = COST_PER_TOKEN * (out.input_tokens + out.output_tokens)
        output_digest = "sha256:" + hashlib.sha256(out.output.encode()).hexdigest()
        with self.lock, scoped(self.con, scope) as tx:
            tx.run(
                """INSERT INTO finops.usage_record (tenant_id, project_id, task_id, employee_id, model_id, input_tokens,
                   output_tokens, cost, latency_ms) VALUES (cast(:t as uuid), cast(:p as uuid),
                   (SELECT id FROM work.task WHERE id = cast(:task as uuid)), :e, :m, :i, :o, :c, :l)""",
                t=self.cfg.tenant_id, p=project, task=claims["task_id"], e=claims["sub"], m=out.model_id,
                i=out.input_tokens, o=out.output_tokens, c=str(cost), l=latency,
            )
            tx.run("UPDATE finops.budget SET spent = spent + cast(:c as numeric) WHERE project_id = cast(:p as uuid)", c=str(cost), p=project)
            event = {
                "model_id": out.model_id, "purpose": purpose, "input_tokens": out.input_tokens,
                "output_tokens": out.output_tokens, "cost": str(cost), "latency_ms": latency,
                "output_digest": output_digest, "output": out.output[:20000], "employee_id": claims["sub"],
                "attempt_id": claims["attempt_id"],
            }
            ev = tx.one(
                """INSERT INTO exec.events (tenant_id, project_id, stream_id, seq, event_type, actor_kind, actor_id, source, payload, prev_hash, hash)
                   VALUES (cast(:t as uuid), cast(:p as uuid), cast(:s as uuid), 0, 'ModelCallCompleted', 'system', 'model-gateway',
                   'telemetry', cast(:pl as jsonb), '', '') RETURNING event_id::text AS id""",
                t=self.cfg.tenant_id, p=project, s=claims["task_id"], pl=json.dumps(event),
            )
            result = {"output": out.output, "event_id": ev["id"] if ev else "", "output_digest": output_digest}
            tx.run(
                """INSERT INTO exec.idempotency_key (tenant_id, project_id, scope, key, result_digest, result)
                   VALUES (cast(:t as uuid), cast(:p as uuid), 'model', :k, :d, cast(:r as jsonb))""",
                t=self.cfg.tenant_id, p=project, k=key, d=output_digest, r=json.dumps(result),
            )
        return result

    @staticmethod
    def _refuse_if_stopped(tx: Tx, employee: str) -> None:
        stop = tx.one(
            """SELECT scope FROM org.runtime_control WHERE stopped
               AND (scope = 'global' OR (scope = 'employee' AND scope_id = :e)) LIMIT 1""",
            e=employee,
        )
        if stop:
            raise GatewayError(423, "STOPPED", f"emergency stop ({stop['scope']})")

    # ------------------------------------------------------------ side effects
    def dispatch_pending(self) -> int:
        scope = Scope(self.cfg.tenant_id, "system", "gateway")
        with self.lock, scoped(self.con, scope) as tx:
            pending = tx.rows(
                """SELECT e.id::text AS id FROM exec.side_effect e JOIN work.task t ON t.id = e.task_id
                   WHERE e.status = 'INTENT_RECORDED' AND t.state = 'EXECUTING_EFFECTS' ORDER BY e.created_at LIMIT 20"""
            )
        done = 0
        for row in pending:
            try:
                with self.lock, scoped(self.con, scope) as tx:
                    effect = tx.one("SELECT * FROM exec.begin_dispatch(cast(:id as uuid))", id=row["id"])
            except Exception as e:  # noqa: BLE001 - a refused re-check leaves the intent untouched
                print(f"gateway: dispatch refused for {row['id']}: {e}")
                continue
            if effect is None:
                continue
            outcome, ref = self._connector(effect)
            with self.lock, scoped(self.con, scope) as tx:
                tx.run("SELECT exec.record_side_effect_result(cast(:id as uuid), :o, :r)", id=row["id"], o=outcome, r=ref)
            done += 1
        return done

    def _connector(self, effect: dict[str, Any]) -> tuple[str, str]:
        """Local sandbox connector: appends the effect to a file. No external system is contacted."""
        if self.cfg.connector_fault == "unknown":
            return "UNKNOWN", "connector timeout (injected)"
        if self.cfg.connector_fault == "fail":
            return "FAILED", "connector rejected (injected)"
        self.cfg.sandbox_dir.mkdir(parents=True, exist_ok=True)
        record = {"effect_id": str(effect["id"]), "type": effect["effect_type"], "target": effect["target"],
                  "payload": effect["payload"], "idempotency_key": effect["idempotency_key"]}
        line = canonical_json(record)
        with (self.cfg.sandbox_dir / "effects.jsonl").open("a", encoding="utf-8") as fh:
            fh.write(line + "\n")
        return "COMMITTED", "sandbox:" + hashlib.sha256(line.encode()).hexdigest()[:16]


def _handler(gw: Gateway) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_: Any) -> None:  # no request bodies or tokens in logs
            return

        def _send(self, status: int, body: dict[str, Any]) -> None:
            data = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("content-type", "application/json")
            self.send_header("x-content-type-options", "nosniff")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self) -> None:
            if self.path == "/health":
                self._send(200, {"status": "ok", "service": "gateway", "provider": gw.provider.model_id})
            else:
                self._send(404, {"error": "INVALID_REQUEST", "message": "No such route"})

        def do_POST(self) -> None:
            try:
                if self.path != "/v1/generate":
                    raise GatewayError(404, "INVALID_REQUEST", "No such route")
                length = int(self.headers.get("content-length") or 0)
                if length > MAX_BODY:
                    raise GatewayError(413, "INVALID_REQUEST", "Body too large")
                auth = self.headers.get("authorization", "")
                if not auth.startswith("Bearer "):
                    raise GatewayError(401, "AUTH_FAILED", "missing token")
                try:
                    body = json.loads(self.rfile.read(length) or b"{}")
                except ValueError as e:
                    raise GatewayError(400, "INVALID_REQUEST", "Malformed JSON") from e
                if not isinstance(body, dict):
                    raise GatewayError(400, "INVALID_REQUEST", "JSON object body required")
                self._send(200, gw.generate(auth[7:], body))
            except GatewayError as e:
                self._send(e.status, {"error": e.code, "message": str(e)})
            except Exception as e:  # noqa: BLE001
                print(f"gateway: internal error {type(e).__name__}")
                self._send(500, {"error": "INTERNAL_ERROR", "message": "Internal error"})

    return Handler


def serve(gw: Gateway, port: int, stop: threading.Event | None = None) -> ThreadingHTTPServer:
    server = ThreadingHTTPServer(("127.0.0.1", port), _handler(gw))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    halt = stop or threading.Event()

    def loop() -> None:
        while not halt.wait(1.0):
            try:
                gw.dispatch_pending()
            except Exception as e:  # noqa: BLE001
                print(f"gateway: dispatch loop error {type(e).__name__}: {e}")

    threading.Thread(target=loop, daemon=True).start()
    return server
