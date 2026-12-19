"""Anthropic Claude provider behind the Model Gateway (Human CEO decision D6, OQ-ARC-04).

Cost is bounded *before* the call, never discovered after it (VER-P8-CISO-004):
  1. count the prompt's input tokens (free endpoint);
  2. give the call only the output tokens that still fit in the reservation:
       max_tokens = floor((max_cost - input_tokens * input_price) / output_price)
     max_tokens caps all output, thinking included, so cost <= max_cost by construction;
  3. if fewer than MIN_OUTPUT_TOKENS fit, refuse without calling the model.
count_tokens is an estimate, so the bound adds a 5% + 32 token margin on input. Server-side refusal
fallbacks are deliberately off: a declined attempt is billed as well as the rescue, which could double
the output cost and break the bound. A refusal or a truncated structured answer fails the call, but it
was billed: BilledFailure carries the usage so the gateway charges it. The SDK never retries (a lost
answer may already be billed); a timeout or dropped connection after sending is OutcomeUnknown and the
gateway charges the whole reservation, the most the call could have cost.

The provider is off unless the gateway's secret store holds ANTHROPIC_API_KEY. Spend needs
separate Human CEO authorisation; this module only makes it impossible to exceed a reservation.
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

import anthropic

from .provider import Completion


@dataclass(frozen=True)
class Price:
    input_per_token: Decimal
    output_per_token: Decimal


# First-party list prices (USD per token). A model without a price here cannot be used.
PRICES: dict[str, Price] = {
    "claude-sonnet-5-5": Price(Decimal("2") / 1_000_000, Decimal("10") / 1_000_000),
    "claude-sonnet-5": Price(Decimal("2") / 1_000_000, Decimal("10") / 1_000_000),
    "claude-opus-5-5": Price(Decimal("4") / 1_000_000, Decimal("20") / 1_000_000),
    "claude-haiku-5-5": Price(Decimal("0.10") / 1_000_000, Decimal("0.50") / 1_000_000),
}
MIN_OUTPUT_TOKENS = 256
MAX_OUTPUT_TOKENS = 16_000  # non-streaming ceiling

SYSTEM = {
    "plan": (
        "You are the AI CEO planner of SSCorps, a human-governed company OS. Break the objective into 1-6 tasks. "
        "Use only departments: engineering, marketing, product, operations, legal, finance. Each task lists concrete steps, "
        "the indices of tasks it depends on, any assurance offices it needs (CQO, CLO, CISO), whether it needs Human CEO "
        "Tier 4 approval, and any external effects. Any task that publishes, sends, pays, deploys or contacts anyone needs "
        "Tier 4. Effects target local-sandbox only."
    ),
    "review": (
        "You are a senior reviewer. Judge whether the work record meets the task's steps. Return pass only when every step "
        "is evidenced; otherwise changes_requested with specific findings. Do not invent evidence."
    ),
    "step": (
        "You are an SSCorps employee performing one step of a task. Do the step and report what you did in a few sentences. "
        "State only what you did; never claim approvals, payments, publications or results you did not produce."
    ),
    "chat": (
        "You are the AI CEO of SSCorps reporting to the Human CEO. Answer only from the platform facts given. "
        "You may propose next steps; approvals and hold releases stay with the Human CEO."
    ),
}

_EFFECT = {
    "type": "object",
    "properties": {"type": {"type": "string"}, "target": {"type": "string", "enum": ["local-sandbox"]},
                   "payload": {"type": "object", "additionalProperties": {"type": "string"}}},
    "required": ["type", "target", "payload"], "additionalProperties": False,
}
SCHEMAS: dict[str, dict[str, Any]] = {
    "plan": {
        "type": "object",
        "properties": {"tasks": {"type": "array", "items": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "department_id": {"type": "string", "enum": ["engineering", "marketing", "product", "operations", "legal", "finance"]},
                "steps": {"type": "array", "items": {"type": "string"}},
                "depends_on": {"type": "array", "items": {"type": "integer"}},
                "required_offices": {"type": "array", "items": {"type": "string", "enum": ["CQO", "CLO", "CISO"]}},
                "requires_tier4": {"type": "boolean"},
                "effects": {"type": "array", "items": _EFFECT},
            },
            "required": ["title", "department_id", "steps", "depends_on", "required_offices", "requires_tier4", "effects"],
            "additionalProperties": False,
        }}},
        "required": ["tasks"], "additionalProperties": False,
    },
    "review": {
        "type": "object",
        "properties": {"decision": {"type": "string", "enum": ["pass", "changes_requested"]},
                       "findings": {"type": "array", "items": {"type": "string"}}},
        "required": ["decision", "findings"], "additionalProperties": False,
    },
}


class BudgetTooSmallError(Exception):
    """The reservation cannot pay for the prompt plus a useful answer; no call was made."""


class BilledFailure(RuntimeError):
    """The call was made and billed, but its answer is unusable (refused, or structured output cut off)."""

    def __init__(self, message: str, completion: Completion) -> None:
        super().__init__(message)
        self.completion = completion


class OutcomeUnknown(RuntimeError):
    """The request was sent but no answer arrived (timeout, dropped connection): it may have been billed."""


def output_token_limit(input_tokens: int, max_cost: Decimal, price: Price) -> int:
    """Largest max_tokens such that input_tokens*in + max_tokens*out <= max_cost (never rounds up)."""
    remaining = max_cost - price.input_per_token * input_bound(input_tokens)
    if remaining <= 0:
        return 0
    return min(MAX_OUTPUT_TOKENS, math.floor(remaining / price.output_per_token))


def input_bound(counted: int) -> int:
    """Upper bound on billed input tokens for a prompt that count_tokens measured at `counted`."""
    return math.ceil(counted * 1.05) + 32


def worst_case_cost(counted_input: int, max_tokens: int, price: Price) -> Decimal:
    return price.input_per_token * input_bound(counted_input) + price.output_per_token * max_tokens


class AnthropicProvider:
    def __init__(self, api_key: str, model_id: str = "claude-sonnet-5-5", client: Any | None = None) -> None:
        if model_id not in PRICES:
            raise ValueError(f"no price on record for {model_id}; refusing to run an unbounded model")
        self.model_id = model_id
        self.price = PRICES[model_id]
        self.client = client or anthropic.Anthropic(api_key=api_key, max_retries=0, timeout=120.0)

    def cost(self, out: Completion) -> Decimal:
        return self.price.input_per_token * out.input_tokens + self.price.output_per_token * out.output_tokens

    def generate(self, purpose: str, payload: dict[str, Any], max_cost: Decimal) -> Completion:
        system = SYSTEM.get(purpose, SYSTEM["step"])
        messages = [{"role": "user", "content": json.dumps(payload, sort_keys=True)}]
        counted = self.client.messages.count_tokens(model=self.model_id, system=system, messages=messages)
        limit = output_token_limit(counted.input_tokens, max_cost, self.price)
        if limit < MIN_OUTPUT_TOKENS:
            raise BudgetTooSmallError(f"reservation {max_cost} leaves {limit} output tokens")
        request: dict[str, Any] = {
            "model": self.model_id, "max_tokens": limit, "system": system, "messages": messages,
            "output_config": {"effort": "medium"},
        }
        if purpose in SCHEMAS:
            request["output_config"]["format"] = {"type": "json_schema", "schema": SCHEMAS[purpose]}
        try:
            response = self.client.messages.create(**request)
        except (anthropic.APITimeoutError, anthropic.APIConnectionError) as e:
            raise OutcomeUnknown(type(e).__name__) from e
        text = "".join(b.text for b in response.content if getattr(b, "type", "") == "text")
        done = Completion(response.model, text, response.usage.input_tokens, response.usage.output_tokens)
        if response.stop_reason == "refusal":
            raise BilledFailure("model declined the request", done)
        if response.stop_reason == "max_tokens" and purpose in SCHEMAS:
            raise BilledFailure("structured output truncated by the budget cap", done)
        return done
