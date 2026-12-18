"""Scoped PostgreSQL sessions for the runtime roles (pg8000, pure Python).

Every transaction sets the RLS context (SSC-ARC-004 §3.3) with set_config(..., true), so the
settings end with the transaction. A missing tenant makes RLS return no rows (fail closed).
"""

from __future__ import annotations

import base64
import json
import os
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any
from urllib.parse import unquote, urlparse

import pg8000.native


@dataclass(frozen=True)
class Scope:
    tenant_id: str
    actor_kind: str
    actor_id: str
    project_ids: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        for value in (self.tenant_id, *self.project_ids):
            uuid.UUID(value)
        if self.actor_kind not in ("employee", "system"):
            raise ValueError("runtime scopes are employee or system")


def connect(env_name: str) -> pg8000.native.Connection:
    url = os.environ.get(env_name)
    if not url:
        raise RuntimeError(f"{env_name} is not set")
    u = urlparse(url)
    return pg8000.native.Connection(
        user=unquote(u.username or ""),
        password=unquote(u.password or ""),
        host=u.hostname or "127.0.0.1",
        port=u.port or 5432,
        database=(u.path or "/").lstrip("/"),
    )


class Tx:
    """A scoped transaction; rows come back as dicts."""

    def __init__(self, con: pg8000.native.Connection) -> None:
        self._con = con

    def rows(self, sql: str, **params: Any) -> list[dict[str, Any]]:
        result = self._con.run(sql, **params)
        cols = [c["name"] for c in (self._con.columns or [])]
        return [dict(zip(cols, r, strict=True)) for r in (result or [])]

    def one(self, sql: str, **params: Any) -> dict[str, Any] | None:
        rows = self.rows(sql, **params)
        return rows[0] if rows else None

    def run(self, sql: str, **params: Any) -> None:
        self._con.run(sql, **params)


@contextmanager
def scoped(con: pg8000.native.Connection, scope: Scope) -> Iterator[Tx]:
    """Trusted zones only (gateway): the process verified the caller's token and sets the context."""
    con.run("BEGIN")
    try:
        con.run("SELECT set_config('app.tenant_id', :t, true)", t=scope.tenant_id)
        con.run("SELECT set_config('app.project_ids', :p, true)", p=",".join(scope.project_ids))
        con.run("SELECT set_config('app.actor_kind', :k, true)", k=scope.actor_kind)
        con.run("SELECT set_config('app.actor_id', :a, true)", a=scope.actor_id)
        yield Tx(con)
        con.run("COMMIT")
    except BaseException:
        con.run("ROLLBACK")
        raise


@contextmanager
def bound(con: pg8000.native.Connection, credential: str, project_ids: tuple[str, ...] = ()) -> Iterator[Tx]:
    """Worker and verifier sessions: the database verifies the workload credential and derives tenant
    and actor from it (migration 0008, VER-P6-003). The process may only narrow the project scope."""
    for value in project_ids:
        uuid.UUID(value)
    con.run("BEGIN")
    try:
        con.run("SELECT sec.bind_workload(:c)", c=credential)
        con.run("SELECT set_config('app.project_ids', :p, true)", p=",".join(project_ids))
        yield Tx(con)
        con.run("COMMIT")
    except BaseException:
        con.run("ROLLBACK")
        raise


def credential_subject(credential: str) -> str:
    """Read (not verify) the subject of a workload credential; the control plane and DB verify it."""
    body = credential.split(".")[0]
    padded = body + "=" * (-len(body) % 4)
    return str(json.loads(base64.urlsafe_b64decode(padded.encode("ascii")))["sub"])
