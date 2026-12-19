"""AnthropicProvider cost bound (D6, VER-P8-CISO-004). A fake client: no network, no spend."""

from __future__ import annotations

from decimal import Decimal
from types import SimpleNamespace

import pytest

from sscorps_runtime.anthropic_provider import (
    MIN_OUTPUT_TOKENS,
    PRICES,
    AnthropicProvider,
    BilledFailure,
    BudgetTooSmallError,
    OutcomeUnknown,
    input_bound,
    output_token_limit,
    worst_case_cost,
)

RESERVATION = Decimal("0.05")


class FakeMessages:
    def __init__(self, counted: int, billed_out: int | None = None, stop: str = "end_turn") -> None:
        self.counted, self.billed_out, self.stop = counted, billed_out, stop
        self.requests: list[dict] = []

    def count_tokens(self, **kw):
        return SimpleNamespace(input_tokens=self.counted)

    def create(self, **kw):
        self.requests.append(kw)
        out = kw["max_tokens"] if self.billed_out is None else self.billed_out
        text = '{"decision": "pass", "findings": []}'
        return SimpleNamespace(model=kw["model"], stop_reason=self.stop, content=[SimpleNamespace(type="text", text=text)],
                               usage=SimpleNamespace(input_tokens=input_bound(self.counted), output_tokens=out))


def provider(fake: FakeMessages) -> AnthropicProvider:
    return AnthropicProvider("test-key", "claude-sonnet-5-5", client=SimpleNamespace(messages=fake))


@pytest.mark.parametrize("counted", [1, 10, 500, 2_000, 4_000, 4_500])
def test_worst_case_never_exceeds_reservation(counted: int) -> None:
    price = PRICES["claude-sonnet-5-5"]
    limit = output_token_limit(counted, RESERVATION, price)
    if limit >= MIN_OUTPUT_TOKENS:
        assert worst_case_cost(counted, limit, price) <= RESERVATION
        assert worst_case_cost(counted, limit + 1, price) > RESERVATION or limit == 16_000


def test_call_uses_the_cap_and_billed_cost_fits() -> None:
    fake = FakeMessages(counted=1_000)
    p = provider(fake)
    out = p.generate("review", {"title": "t"}, RESERVATION)
    sent = fake.requests[0]
    assert sent["max_tokens"] == output_token_limit(1_000, RESERVATION, p.price)
    assert sent["output_config"]["format"]["type"] == "json_schema"
    assert "fallbacks" not in sent  # a billed decline plus a rescue could double the cost
    assert p.cost(out) <= RESERVATION  # the model used every token it was allowed


def test_prompt_too_large_for_reservation_is_refused_without_a_call() -> None:
    fake = FakeMessages(counted=24_000)  # 24k input tokens at $2/M is 0.0504 > 0.05
    with pytest.raises(BudgetTooSmallError):
        provider(fake).generate("step", {"step": "x"}, RESERVATION)
    assert fake.requests == []


def test_refusal_and_truncated_json_fail_but_carry_the_billed_usage() -> None:
    for stop, purpose in [("refusal", "step"), ("max_tokens", "plan")]:
        with pytest.raises(BilledFailure) as info:
            provider(FakeMessages(counted=10, billed_out=40, stop=stop)).generate(purpose, {}, RESERVATION)
        assert info.value.completion.output_tokens == 40  # the gateway charges this, not zero


def test_lost_answer_is_outcome_unknown_and_never_retried() -> None:
    import anthropic
    import httpx2

    class Lost(FakeMessages):
        def create(self, **kw):
            self.requests.append(kw)
            raise anthropic.APITimeoutError(request=httpx2.Request("POST", "https://example.invalid"))

    fake = Lost(counted=10)
    with pytest.raises(OutcomeUnknown):
        provider(fake).generate("step", {}, RESERVATION)
    assert len(fake.requests) == 1
    assert AnthropicProvider("test-key").client.max_retries == 0


def test_unpriced_model_is_rejected() -> None:
    with pytest.raises(ValueError):
        AnthropicProvider("k", "claude-unknown", client=SimpleNamespace())
