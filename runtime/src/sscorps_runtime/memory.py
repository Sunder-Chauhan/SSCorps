"""MemoryAdapter (ADR-ARC-005): bounded, non-authoritative semantic memory.

Memory is a hint store only. It never holds task state, approvals or evidence, and nothing
reads it to decide a gate. Entries are capped per employee and redacted of secret-like text.
The embedding is a local feature hash (64 dims) until an embedding provider is chosen (OQ-ARC-04).
"""

from __future__ import annotations

import hashlib
import math
import re
from typing import Any

from .db import bound

DIMS = 64
MAX_ENTRIES_PER_EMPLOYEE = 200
_SECRET = re.compile(r"(sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|://[^/\s:]+:[^@\s]+@)")


def embed(text: str) -> list[float]:
    vec = [0.0] * DIMS
    for word in re.findall(r"[a-z0-9]+", text.lower()):
        h = int.from_bytes(hashlib.sha256(word.encode()).digest()[:4], "big")
        vec[h % DIMS] += 1.0 if (h >> 8) & 1 else -1.0
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 6) for v in vec]


def _vector(values: list[float]) -> str:
    return "[" + ",".join(f"{v:.6f}" for v in values) + "]"


class MemoryStore:
    def __init__(self, con: Any, credential: str) -> None:
        self.con = con
        self.credential = credential

    def remember(self, project: str, content: str, source_task: str | None = None) -> None:
        # Tenant and employee come from the verified credential binding, never from the caller.
        text = _SECRET.sub("[REDACTED]", content)[:4000]
        with bound(self.con, self.credential, (project,)) as tx:
            tx.run(
                """INSERT INTO knowledge.runtime_memory (tenant_id, project_id, employee_id, content, embedding, source_task_id)
                   VALUES (sec.tenant_id(), cast(:p as uuid), sec.actor_id(), :c, cast(:v as public.vector), cast(:s as uuid))""",
                p=project, c=text, v=_vector(embed(text)), s=source_task,
            )
            tx.run(
                """DELETE FROM knowledge.runtime_memory WHERE id IN (
                     SELECT id FROM knowledge.runtime_memory WHERE employee_id = sec.actor_id() AND project_id = cast(:p as uuid)
                     ORDER BY created_at DESC OFFSET :n)""",
                p=project, n=MAX_ENTRIES_PER_EMPLOYEE,
            )

    def recall(self, project: str, query: str, k: int = 5) -> list[str]:
        with bound(self.con, self.credential, (project,)) as tx:
            rows = tx.rows(
                """SELECT content FROM knowledge.runtime_memory WHERE employee_id = sec.actor_id()
                   ORDER BY embedding OPERATOR(public.<=>) cast(:v as public.vector) LIMIT :k""",
                v=_vector(embed(query)), k=max(1, min(k, 20)),
            )
        return [r["content"] for r in rows]
