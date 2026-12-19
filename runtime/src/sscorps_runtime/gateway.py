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

import anthropic
from pydantic import ValidationError

from .anthropic_provider import BilledFailure, BudgetTooSmallError, OutcomeUnknown
from .canonical import canonical_json, verify_token_signature
from .db import Scope, Tx, connect, scoped
from .generated import CapabilityToken
from .privacy import redact_personal
from .provider import Completion, MockProvider

MAX_TOKEN_TTL = 900
MAX_BODY = 256 * 1024
RESERVATION = Decimal("0.05")  # per-call budget reservation (upper bound for the mock provider)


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
    try:  # the full claim set must match the contract schema (VER-P6-012)
        CapabilityToken.model_validate(claims)
    except ValidationError as e:
        raise GatewayError(401, "AUTH_FAILED", "token claims do not match the contract") from e
    if not claims["project_ids"]:
        raise GatewayError(403, "DENIED", "token has no project scope")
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
        if purpose not in claims["purposes"]:  # a token allows only the calls its claim mode needs (VER-P6R-004)
            raise GatewayError(403, "DENIED", f"token does not allow purpose {purpose}")
        project = claims["project_ids"][0]
        scope = Scope(self.cfg.tenant_id, "system", "gateway", (project,))
        replay_scope = f"model:{claims['task_id']}"  # a replay is bound to the token's task (VER-P6-005)
        with self.lock, scoped(self.con, scope) as tx:
            # Stops, holds and lease come before any replay or provider call (VER-P6-005, VER-P6-012).
            self._refuse_if_stopped(tx, claims["sub"], project)
            if purpose in ("step", "review"):
                self._require_active_attempt(tx, claims)
            else:
                self._refuse_if_project_held(tx, project)
            # Claim the key before the provider call, so two concurrent requests never both call it (VER-P6R-007).
            # A pending claim older than any request can live was left by a crashed gateway: take it over.
            tx.run("""DELETE FROM exec.idempotency_key WHERE tenant_id = cast(:t as uuid) AND scope = :s AND key = :k
                      AND result_digest = 'pending' AND created_at < now() - interval '5 minutes'""",
                   t=self.cfg.tenant_id, s=replay_scope, k=key)
            claimed = tx.one(
                """INSERT INTO exec.idempotency_key (tenant_id, project_id, scope, key, result_digest, result)
                   VALUES (cast(:t as uuid), cast(:p as uuid), :s, :k, 'pending', '{"pending": true}')
                   ON CONFLICT (tenant_id, scope, key) DO NOTHING RETURNING key""",
                t=self.cfg.tenant_id, p=project, s=replay_scope, k=key,
            )
            if claimed is None:
                replay = tx.one(
                    "SELECT result FROM exec.idempotency_key WHERE tenant_id = cast(:t as uuid) AND scope = :s AND key = :k",
                    t=self.cfg.tenant_id, s=replay_scope, k=key,
                )
                if replay is None or replay["result"].get("pending"):
                    raise GatewayError(409, "IN_PROGRESS", "the same request is already being processed")
                # Replays are visible: a resumed worker that repeats a finished step shows up here, which
                # is how the recovery test tells checkpoint resume from replay (VER-P8-CQO-002).
                tx.run(
                    """INSERT INTO exec.events (tenant_id, project_id, stream_id, seq, event_type, actor_kind, actor_id, source, payload,
                       prev_hash, hash) VALUES (cast(:t as uuid), cast(:p as uuid), cast(:s as uuid), 0, 'ModelCallReplayed', 'system',
                       'model-gateway', 'telemetry', cast(:pl as jsonb), '', '')""",
                    t=self.cfg.tenant_id, p=project, s=claims["task_id"],
                    pl=json.dumps({"idempotency_key": key, "purpose": purpose, "employee_id": claims["sub"], "attempt_id": claims["attempt_id"]}),
                )
                return dict(replay["result"])
            # Atomic reservation of the maximum cost; trued up after the call.
            reserved = tx.one(
                """UPDATE finops.budget SET spent = spent + cast(:r as numeric)
                   WHERE project_id = cast(:p as uuid) AND spent + cast(:r as numeric) <= ceiling RETURNING spent""",
                r=str(RESERVATION), p=project,
            )
            if reserved is None:
                tx.run("DELETE FROM exec.idempotency_key WHERE tenant_id = cast(:t as uuid) AND scope = :s AND key = :k",
                       t=self.cfg.tenant_id, s=replay_scope, k=key)
                raise GatewayError(402, "BUDGET_EXCEEDED", "project budget exhausted")
        # Any failure between claiming the key and recording the result releases both the key and the
        # budget reservation, so a retry is possible and nothing is charged twice (VER-P6R2-003).
        try:
            started = time.monotonic()
            # The reservation is the provider's hard cost cap: a real provider sizes max_tokens so the
            # call cannot cost more (anthropic_provider.py); the overrun record below is the backstop.
            out: Completion = self.provider.generate(purpose, payload, RESERVATION)
            latency = int((time.monotonic() - started) * 1000)
            cost = self.provider.cost(out)
            output_digest = "sha256:" + hashlib.sha256(out.output.encode()).hexdigest()
            with self.lock, scoped(self.con, scope) as tx:
                tx.run(
                    """INSERT INTO finops.usage_record (tenant_id, project_id, task_id, employee_id, model_id, input_tokens,
                       output_tokens, cost, latency_ms) VALUES (cast(:t as uuid), cast(:p as uuid),
                       (SELECT id FROM work.task WHERE id = cast(:task as uuid)), :e, :m, :i, :o, :c, :l)""",
                    t=self.cfg.tenant_id, p=project, task=claims["task_id"], e=claims["sub"], m=out.model_id,
                    i=out.input_tokens, o=out.output_tokens, c=str(cost), l=latency,
                )
                # The actual cost is always charged: the money is spent, so the record must say so. A call
                # that cost more than its reservation broke the provider contract (a real adapter must cap
                # max tokens so cost <= RESERVATION); it is recorded as an overrun, and once spent passes the
                # ceiling the reservation check refuses every further call (VER-P8-CISO-004 / CQO-003).
                budget = tx.one("""UPDATE finops.budget SET spent = greatest(spent - cast(:r as numeric) + cast(:c as numeric), 0)
                          WHERE project_id = cast(:p as uuid) RETURNING spent, ceiling""",
                       r=str(RESERVATION), c=str(cost), p=project)
                if cost > RESERVATION:
                    tx.run(
                        """INSERT INTO exec.events (tenant_id, project_id, stream_id, seq, event_type, actor_kind, actor_id, source,
                           payload, prev_hash, hash) VALUES (cast(:t as uuid), cast(:p as uuid), cast(:s as uuid), 0, 'BudgetOverrun',
                           'system', 'model-gateway', 'telemetry', cast(:pl as jsonb), '', '')""",
                        t=self.cfg.tenant_id, p=project, s=claims["task_id"],
                        pl=json.dumps({"idempotency_key": key, "cost": str(cost), "reservation": str(RESERVATION),
                                       "spent": str(budget["spent"]) if budget else None,
                                       "ceiling": str(budget["ceiling"]) if budget else None}),
                    )
                event = {
                    "model_id": out.model_id, "purpose": purpose, "input_tokens": out.input_tokens,
                    "output_tokens": out.output_tokens, "cost": str(cost), "latency_ms": latency,
                    "output_digest": output_digest, "employee_id": claims["sub"],
                    # Insert-only log: keep a redacted copy for people; the digest still binds the exact output
                    # (VER-P8-CLO-008). The unredacted result lives only in the erasable idempotency record.
                    "output": redact_personal(out.output)[:20000], "output_redacted": True,
                    "attempt_id": claims["attempt_id"], "idempotency_key": key,
                }
                ev = tx.one(
                    """INSERT INTO exec.events (tenant_id, project_id, stream_id, seq, event_type,
                       actor_kind, actor_id, source, payload, prev_hash, hash)
                       VALUES (cast(:t as uuid), cast(:p as uuid), cast(:s as uuid), 0, 'ModelCallCompleted', 'system', 'model-gateway',
                       'telemetry', cast(:pl as jsonb), '', '') RETURNING event_id::text AS id""",
                    t=self.cfg.tenant_id, p=project, s=claims["task_id"], pl=json.dumps(event),
                )
                result = {"output": out.output, "event_id": ev["id"] if ev else "", "output_digest": output_digest}
                tx.run(
                    """UPDATE exec.idempotency_key SET result_digest = :d, result = cast(:r as jsonb)
                       WHERE tenant_id = cast(:t as uuid) AND scope = :s AND key = :k""",
                    t=self.cfg.tenant_id, s=replay_scope, k=key, d=output_digest, r=json.dumps(result),
                )
            return result
        except Exception as e:
            # Money spent on a failed call is still spent. A billed failure is charged its real cost; a lost
            # answer is charged the whole reservation (the most it can have cost). Only a call that certainly
            # cost nothing gives the reservation back.
            charged: tuple[str, int, int, Decimal] | None = None
            if isinstance(e, BilledFailure):
                c = e.completion
                charged = (c.model_id, c.input_tokens, c.output_tokens, self.provider.cost(c))
            elif isinstance(e, OutcomeUnknown):
                charged = (getattr(self.provider, "model_id", "unknown"), 0, 0, RESERVATION)
            with self.lock, scoped(self.con, scope) as tx:
                if charged is None:
                    tx.run("UPDATE finops.budget SET spent = greatest(spent - cast(:r as numeric), 0) WHERE project_id = cast(:p as uuid)",
                           r=str(RESERVATION), p=project)
                else:
                    model_id, tokens_in, tokens_out, cost = charged
                    tx.run(
                        """INSERT INTO finops.usage_record (tenant_id, project_id, task_id, employee_id, model_id, input_tokens,
                           output_tokens, cost, latency_ms) VALUES (cast(:t as uuid), cast(:p as uuid),
                           (SELECT id FROM work.task WHERE id = cast(:task as uuid)), :e, :m, :i, :o, :c, 0)""",
                        t=self.cfg.tenant_id, p=project, task=claims["task_id"], e=claims["sub"], m=model_id,
                        i=tokens_in, o=tokens_out, c=str(cost),
                    )
                    tx.run("""UPDATE finops.budget SET spent = greatest(spent - cast(:r as numeric) + cast(:c as numeric), 0)
                              WHERE project_id = cast(:p as uuid)""", r=str(RESERVATION), c=str(cost), p=project)
                tx.run("DELETE FROM exec.idempotency_key WHERE tenant_id = cast(:t as uuid) AND scope = :s AND key = :k",
                       t=self.cfg.tenant_id, s=replay_scope, k=key)
            if isinstance(e, BudgetTooSmallError):
                raise GatewayError(402, "BUDGET_EXCEEDED", "reservation too small for this prompt") from e
            if isinstance(e, ConnectionError | anthropic.APIConnectionError | anthropic.RateLimitError):
                raise GatewayError(503, "PROVIDER_UNAVAILABLE", str(e)) from e
            raise GatewayError(502, "PROVIDER_FAILED", type(e).__name__) from e

    @staticmethod
    def _refuse_if_stopped(tx: Tx, employee: str, project: str) -> None:
        stop = tx.one(
            """SELECT scope FROM org.runtime_control WHERE stopped
               AND (scope = 'global' OR (scope = 'employee' AND scope_id = :e) OR (scope = 'project' AND scope_id = :p)) LIMIT 1""",
            e=employee, p=project,
        )
        if stop:
            raise GatewayError(423, "STOPPED", f"emergency stop ({stop['scope']})")

    @staticmethod
    def _refuse_if_project_held(tx: Tx, project: str) -> None:
        held = tx.one("""SELECT 1 AS x FROM assurance.hold WHERE released_at IS NULL AND subject_type = 'project'
                         AND subject_id = cast(:p as uuid) LIMIT 1""", p=project)
        if held:
            raise GatewayError(423, "HELD", "project is on hold")

    @staticmethod
    def _require_active_attempt(tx: Tx, claims: dict[str, Any]) -> None:
        row = tx.one(
            """SELECT sec.task_blocked(a.task_id) AS blocked FROM exec.attempt a
               WHERE a.id = cast(:a as uuid) AND a.task_id = cast(:t as uuid) AND a.employee_id = :e
                 AND a.status = 'ACTIVE' AND a.lease_expires_at > now()""",
            a=claims["attempt_id"], t=claims["task_id"], e=claims["sub"],
        )
        if row is None:
            raise GatewayError(409, "LEASE_LOST", "attempt is not an active lease")
        if row["blocked"]:
            raise GatewayError(423, str(row["blocked"]), "task is held or stopped")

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


class _GatewayServer(ThreadingHTTPServer):
    # The stdlib default listen backlog is 5; on Windows a burst beyond it is refused outright
    # (found by the Phase 8 load test: 40 concurrent model calls -> ECONNREFUSED).
    request_queue_size = 128
    daemon_threads = True


def serve(gw: Gateway, port: int, stop: threading.Event | None = None) -> ThreadingHTTPServer:
    server = _GatewayServer(("127.0.0.1", port), _handler(gw))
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
