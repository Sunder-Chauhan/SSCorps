"""Model providers behind the Model Gateway (ADR-ARC-008, OQ-ARC-04 open).

MockProvider is deterministic and offline: no network, no spend. It is the only provider
until the Human CEO selects real providers. Fault modes exist for tests (SSC-PLAN-001 Phase 8).
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from decimal import Decimal
from typing import Any


@dataclass(frozen=True)
class Completion:
    model_id: str
    output: str
    input_tokens: int
    output_tokens: int


def _tokens(text: str) -> int:
    return max(1, len(re.findall(r"\S+", text)))


class MockProvider:
    model_id = "mock-standard-1"

    def __init__(self, fault: str = "") -> None:
        # fault: "" | "unavailable" | "refusal" | "lost_answer" | "reject_first_review" (tests: one review per title asks for changes)
        self.fault = fault
        self._reviewed: set[str] = set()
        self._failed_once: set[str] = set()

    price_per_token = Decimal("0.000002")

    def cost(self, out: Completion) -> Decimal:
        return self.price_per_token * (out.input_tokens + out.output_tokens)

    def generate(self, purpose: str, payload: dict[str, Any], max_cost: Decimal | None = None) -> Completion:
        # The mock ignores max_cost on purpose: its "mock:expensive" hook must still be able to break
        # the bound, so the gateway's detective overrun control stays tested (VER-P8-CISO-004).
        if self.fault == "unavailable":
            raise ConnectionError("mock provider unavailable")
        if purpose == "step" and self.fault in ("refusal", "lost_answer"):
            # Faults after the request was sent (VER-P10 billing): a billed refusal, and an answer that never came.
            from .anthropic_provider import BilledFailure, OutcomeUnknown
            if self.fault == "lost_answer":
                raise OutcomeUnknown("mock: answer lost after sending")
            raise BilledFailure("mock: model declined", Completion(self.model_id, "", 100, 7))
        prompt = json.dumps(payload, sort_keys=True)
        if purpose == "plan":
            output = json.dumps(self._plan(str(payload.get("objective", ""))), sort_keys=True)
        elif purpose == "chat":
            facts = payload.get("facts", {})
            output = (
                f"Status from the platform record: tasks by state {json.dumps(facts.get('tasks_by_state', {}), sort_keys=True)}, "
                f"{facts.get('pending_approvals', 0)} approvals waiting for you, {facts.get('active_holds', 0)} active holds. "
                "I can propose next steps; approvals and hold releases stay with you."
            )
        elif purpose == "review":
            title = str(payload.get("title", ""))
            if self.fault == "reject_first_review" and title not in self._reviewed:
                self._reviewed.add(title)
                output = json.dumps({"decision": "changes_requested", "findings": ["Add a rollback note to each step"]})
            else:
                output = json.dumps({"decision": "pass", "findings": []})
        else:
            step = str(payload.get("step", ""))
            # Test hook (mock provider only): a step named "mock:fail-once" fails with a non-connection
            # error the first time, to exercise the gateway's release path (VER-P6R2-003).
            if step == "mock:fail-once" and step not in self._failed_once:
                self._failed_once.add(step)
                raise RuntimeError("mock provider internal error")
            digest = hashlib.sha256(prompt.encode()).hexdigest()[:12]
            output = f"Completed: {step}. Result reference {digest}."
            # Test hook (mock provider only): "mock:expensive" reports far more tokens than the call's
            # budget reservation covers, to exercise the overrun control (VER-P8-CISO-004).
            if step == "mock:expensive":
                return Completion(self.model_id, output, _tokens(prompt), 100_000)
        return Completion(self.model_id, output, _tokens(prompt), _tokens(output))

    @staticmethod
    def _plan(objective: str) -> dict[str, Any]:
        lowered = objective.lower()
        marketing = any(w in lowered for w in ("launch", "campaign", "announce", "blog", "marketing"))
        tasks: list[dict[str, Any]] = [
            {
                "title": f"Specify: {objective[:80]}",
                "department_id": "engineering",
                "steps": ["Collect requirements", "Write acceptance criteria"],
                "depends_on": [],
                "required_offices": [],
                "requires_tier4": False,
                "effects": [],
            },
            {
                "title": f"Build: {objective[:80]}",
                "department_id": "engineering",
                "steps": ["Implement the change", "Write tests", "Record evidence"],
                "depends_on": [0],
                "required_offices": ["CQO"],
                "requires_tier4": False,
                "effects": [{"type": "repo.commit", "target": "local-sandbox", "payload": {"branch": "pilot"}}],
            },
        ]
        if marketing:
            tasks.append(
                {
                    "title": f"Announce: {objective[:80]}",
                    "department_id": "marketing",
                    "steps": ["Draft announcement", "Check claims against evidence"],
                    "depends_on": [1],
                    "required_offices": ["CLO"],
                    "requires_tier4": True,
                    "effects": [{"type": "content.publish", "target": "local-sandbox", "payload": {"channel": "blog"}}],
                }
            )
        return {"tasks": tasks}
